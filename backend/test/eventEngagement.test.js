import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Booking, Event, Flag, Rating, Ticket, TicketType, User } from '../src/models/index.js';
import { signToken } from '../src/utils/auth.js';

const jwtSecret = 'engagement-test-secret-at-least-32-characters';
const app = request(createApp({ jwtSecret }));
const prefix = '/api/event-engagement';

test('Event engagement routes require authentication and configuration rejects a bad window', async () => {
  const oid = new mongoose.Types.ObjectId();
  await app.get(`${prefix}/organizer/events`).expect(401);
  await app.post(`${prefix}/organizer/events/${oid}/check-in`).send({}).expect(401);
  await app.get(`${prefix}/attendee/events`).expect(401);
  await app.put(`${prefix}/attendee/events/${oid}/rating`).send({ score: 5 }).expect(401);
  assert.throws(() => createApp({ jwtSecret, checkInWindowMinutes: -1 }), /CHECK_IN_WINDOW_MINUTES/);
});

test('Event engagement integration with MongoDB transactions', { skip: !process.env.TEST_MONGODB_URI }, async t => {
  await mongoose.connect(process.env.TEST_MONGODB_URI, {
    dbName: `eventline_engagement_test_${randomUUID().replaceAll('-', '')}`
  });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await Promise.all([Booking, Event, Flag, Rating, Ticket, TicketType, User].map(model => model.init()));
  const users = await User.create([
    { name: 'Host', role: 'organizer', email: 'host@example.test', passwordHash: 'fixture' },
    { name: 'Other Host', role: 'organizer', email: 'other-host@example.test', passwordHash: 'fixture' },
    { name: 'Attendee', role: 'attendee', email: 'attendee@example.test', passwordHash: 'fixture' },
    { name: 'Second Attendee', role: 'attendee', email: 'second@example.test', passwordHash: 'fixture' }
  ]);
  const [host, otherHost, attendee, second] = users;
  const authenticated = (query, user) => query.set('Authorization', `Bearer ${signToken(user, jwtSecret)}`);

  async function event(owner, title, minutes, status = 'published') {
    const row = await Event.create({
      organizerId: owner._id, title, description: 'Fixture', category: 'test', venue: 'Test hall',
      imageUrl: 'https://example.test/image.png', startsAt: new Date(Date.now() + 86_400_000), status,
      ...(status === 'cancelled' ? { cancelledAt: new Date() } : {})
    });
    const startsAt = new Date(Date.now() + minutes * 60_000);
    await Event.updateOne({ _id: row._id }, { $set: { startsAt } });
    row.startsAt = startsAt;
    return row;
  }

  async function issue(eventRow, person, statuses = ['valid'], bookingStatus = 'confirmed') {
    const type = await TicketType.create({
      eventId: eventRow._id, name: randomUUID(), priceMinor: 500, capacity: 10,
      remainingQuantity: bookingStatus === 'cancelled' ? 10 : 10 - statuses.length
    });
    const booking = await Booking.create({
      eventId: eventRow._id, attendeeId: person._id, status: bookingStatus,
      idempotencyKey: randomUUID(), requestHash: 'a'.repeat(64),
      ...(bookingStatus === 'cancelled' ? { cancelledAt: new Date() } : {}),
      items: [{ ticketTypeId: type._id, name: type.name, quantity: statuses.length, unitPriceMinor: 500 }],
      totalMinor: statuses.length * 500
    });
    const tickets = await Ticket.create(statuses.map(status => ({
      bookingId: booking._id, ticketTypeId: type._id, status,
      ...(status === 'used' ? { checkedInAt: new Date(), checkedInBy: host._id } : {})
    })));
    return { booking, tickets, type };
  }

  const live = await event(host, 'Live event', -10);
  const future = await event(host, 'Future event', 60);
  const old = await event(host, 'Past event', -180);
  const foreign = await event(otherHost, 'Other event', -10);
  const cancelled = await event(host, 'Cancelled event', -180, 'cancelled');
  const liveOrder = await issue(live, attendee);
  const foreignOrder = await issue(foreign, second);
  const oldOrder = await issue(old, attendee);
  const partial = await issue(old, second, ['valid', 'used']);
  const unusedSecondBooking = await issue(old, second, ['valid']);
  const cancelledOrder = await issue(cancelled, attendee, ['cancelled'], 'cancelled');
  const liveCancelled = await issue(live, attendee, ['cancelled'], 'cancelled');

  const organize = eventRow => `${prefix}/organizer/events/${eventRow._id}`;
  const attend = eventRow => `${prefix}/attendee/events/${eventRow._id}`;
  const check = (eventRow, code, person = host) =>
    authenticated(app.post(`${organize(eventRow)}/check-in`), person).send({ code });
  const rate = (eventRow, score, person = attendee) =>
    authenticated(app.put(`${attend(eventRow)}/rating`), person).send({ score });
  const noShow = (eventRow, order) =>
    authenticated(app.post(`${organize(eventRow)}/no-shows/${order.booking._id}`), host)
      .send({ details: 'Not checked in' });
  const flag = (eventRow, reason, person = attendee) =>
    authenticated(app.post(`${attend(eventRow)}/flags`), person).send({ reason, details: 'A private report' });

  await t.test('role, event ownership, eligibility and input checks', async () => {
    await authenticated(app.get(`${prefix}/organizer/events`), attendee).expect(403);
    await authenticated(app.get(`${prefix}/attendee/events`), host).expect(403);
    await authenticated(app.get(`${prefix}/organizer/events`), host).expect(200).expect(({ body }) => {
      assert.equal(body.events.length, 3);
      assert.deepEqual(body.pagination, { page: 1, limit: 20, hasMore: false });
      assert(!body.events.some(item => item.id === String(foreign._id)));
    });
    await authenticated(app.get(`${prefix}/organizer/events?limit=1`), host).expect(200).expect(({body}) => { assert.equal(body.events.length, 1); assert.equal(body.pagination.hasMore, true); });
    await authenticated(app.get(`${prefix}/attendee/events?limit=101`), attendee).expect(400);
    await check(live, 'invalid').expect(400);
    await check(live, liveOrder.tickets[0].code, otherHost).expect(404);
    await check(live, foreignOrder.tickets[0].code).expect(404);
    await check(future, liveOrder.tickets[0].code).expect(409);
    await check(old, oldOrder.tickets[0].code).expect(409);
    await check(live, liveCancelled.tickets[0].code).expect(409);
    await rate(live, 5).expect(403);
    await rate(live, 4.5).expect(400);
    await rate(live, '5').expect(400);
    await authenticated(app.post(`${organize(live)}/check-in`), host)
      .send({ code: liveOrder.tickets[0].code, organizerId: String(otherHost._id) }).expect(400);
  });

  await t.test('only one concurrent check-in changes state, with no inventory or booking-status change', async () => {
    const { code, _id } = liveOrder.tickets[0];
    const before = await Event.findById(live._id);
    const results = await Promise.all([check(live, code), check(live, code)]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    const success = results.find(result => result.status === 200).body;
    assert.deepEqual(Object.keys(success).sort(), ['checkedInAt', 'status']);
    assert.equal(success.status, 'used');
    const stored = await Ticket.findById(_id);
    assert.equal(stored.status, 'used');
    assert.equal(String(stored.checkedInBy), String(host._id));
    assert.equal(stored.checkedInAt.toISOString(), success.checkedInAt);
    const bookingAfter = await Booking.findById(liveOrder.booking._id);
    assert.equal(bookingAfter.status, 'confirmed');
    assert.equal(+bookingAfter.updatedAt, +liveOrder.booking.updatedAt);
    assert.equal(+(await Event.findById(live._id)).updatedAt, +before.updatedAt);
    assert.equal((await TicketType.findById(liveOrder.type._id)).remainingQuantity, 9);
  });

  await t.test('check-in serializes with a competing cancellation using the shared guard order', async () => {
    const order = await issue(live, second);
    const bookingId = order.booking._id;
    const cancel = mongoose.connection.transaction(async session => {
      await Event.updateOne({ _id: live._id }, { $inc: { inventoryVersion: 1 } }, { session });
      await Booking.updateOne({ _id: bookingId }, { $inc: { stateVersion: 1 } }, { session });
      if (await Ticket.exists({ bookingId, status: 'used' }).session(session)) return false;
      await Booking.updateOne({ _id: bookingId }, { $set: { status: 'cancelled', cancelledAt: new Date() } }, { session });
      await Ticket.updateOne({ bookingId, status: 'valid' }, { $set: { status: 'cancelled' } }, { session });
      await TicketType.updateOne({ _id: order.type._id, remainingQuantity: { $lt: order.type.capacity } }, { $inc: { remainingQuantity: 1 } }, { session });
      return true;
    });
    const [cancelledFirst, result] = await Promise.all([cancel, check(live, order.tickets[0].code)]);
    assert.equal(result.status, cancelledFirst ? 409 : 200);
    const stored = await Ticket.findById(order.tickets[0]._id);
    assert.equal(stored.status, cancelledFirst ? 'cancelled' : 'used');
    assert.equal((await Booking.findById(bookingId)).status, cancelledFirst ? 'cancelled' : 'confirmed');
    const type = await TicketType.findById(order.type._id);
    const allocated = await Ticket.countDocuments({ ticketTypeId: type._id, status: { $in: ['valid', 'used'] } });
    assert.equal(type.remainingQuantity + allocated, type.capacity);
  });

  await t.test('attendee sees own bookings and can create and edit one rating', async () => {
    await rate(live, 5).expect(200, { score: 5, ratings: { average: 5, count: 1 } });
    await rate(live, 3).expect(200, { score: 3, ratings: { average: 3, count: 1 } });
    assert.equal(await Rating.countDocuments({ eventId: live._id }), 1);
    await authenticated(app.get(`${prefix}/attendee/events`), attendee).expect(200).expect(({ body }) => {
      assert(!body.events.some(item => item.id === String(foreign._id)));
      const feedback = body.events.find(item => item.id === String(live._id));
      assert.equal(feedback.ownScore, 3);
      assert.equal(feedback.canRate, true);
      assert(!JSON.stringify(body).includes(liveOrder.tickets[0].code));
    });
  });

  await t.test('no-show cutoff, booking scope, partial attendance and duplicates', async () => {
    const candidates = eventRow => authenticated(app.get(`${organize(eventRow)}/no-shows`), host);
    await candidates(live).expect(409);
    await candidates(foreign).expect(404);
    await candidates(old).expect(200, { bookings: [{ id: String(oldOrder.booking._id), attendeeName: attendee.name }], pagination: { page: 1, limit: 20, hasMore: false } });
    await noShow(old, partial).expect(409);
    await noShow(old, unusedSecondBooking).expect(409); // attended another booking for this same event
    await noShow(old, cancelledOrder).expect(404);
    await noShow(live, liveOrder).expect(409);
    await noShow(old, oldOrder).expect(201);
    await noShow(old, oldOrder).expect(409);
    await candidates(old).expect(200, { bookings: [], pagination: { page: 1, limit: 20, hasMore: false } });
    const stored = await Flag.findOne({ reason: 'no_show' });
    assert.equal(String(stored.targetId), String(attendee._id));
    assert.equal(String(stored.bookingId), String(oldOrder.booking._id));
  });

  await t.test('organizer reports need relevant booking and preserve privacy', async () => {
    await flag(foreign, 'misrepresentation').expect(403);
    await flag(live, 'cancelled_without_notice').expect(409);
    await flag(old, 'no_show').expect(400);
    await flag(cancelled, 'cancelled_without_notice').expect(201);
    await flag(live, 'misrepresentation').expect(201).expect(({ body }) => {
      assert.deepEqual(Object.keys(body).sort(), ['id', 'reason']);
    });
    await flag(live, 'misrepresentation').expect(409);
    assert.equal(await Flag.countDocuments(), 3);
    assert.equal(await User.countDocuments(), 4);
    assert.equal(String((await Flag.findOne({ reason: 'misrepresentation' })).targetId), String(host._id));
  });
});
