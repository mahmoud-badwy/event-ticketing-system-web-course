// booking — Booking tests (A5, A6, O5 and the capacity rule).
// The database test needs TEST_MONGODB_URI pointing to a TEST replica set
// (transactions need a replica set; Atlas clusters are replica sets).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { models, Event, TicketType, Ticket, Booking } from '../src/models/index.js';
import { hashRequest } from '../src/services/bookings.js';

const secret = 'test-only-secret-at-least-32-characters';
const app = createApp({ jwtSecret: secret, origins: [] });
const fakeId = '0123456789abcdef01234567';

test('booking routes require login', async () => {
  await request(app).post('/api/bookings').send({}).expect(401);
  await request(app).get('/api/bookings/mine').expect(401);
  await request(app).get('/api/bookings/organizer/events').expect(401);
});

test('request hash ignores item order but not quantities', () => {
  const a = hashRequest(fakeId, [{ ticketTypeId: 'a', quantity: 1 }, { ticketTypeId: 'b', quantity: 2 }]);
  const b = hashRequest(fakeId, [{ ticketTypeId: 'b', quantity: 2 }, { ticketTypeId: 'a', quantity: 1 }]);
  const c = hashRequest(fakeId, [{ ticketTypeId: 'a', quantity: 2 }, { ticketTypeId: 'b', quantity: 2 }]);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[a-f0-9]{64}$/);
});

test('real MongoDB: booking, capacity, retries, cancellation and organizer list', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName: `eventline_bookings_test_${randomUUID().replaceAll('-', '')}` });
  try {
    for (const model of models) await model.init();
    const signup = async (role, email) => {
      const res = await request(app).post(`/api/auth/${role}/register`).send({ name: email, email, password: 'password123' }).expect(201);
      return { auth: `Bearer ${res.body.token}`, user: res.body.user };
    };
    const organizer = await signup('organizer', 'org@example.com');
    const otherOrganizer = await signup('organizer', 'org2@example.com');
    const alice = await signup('attendee', 'alice@example.com');
    const bob = await signup('attendee', 'bob@example.com');

    // Events and ticket types are created through event management's real API.
    const future = () => new Date(Date.now() + 86400000).toISOString();
    const createEvent = async (title, types, publish = true) => {
      const res = await request(app).post('/api/events').set('Authorization', organizer.auth)
        .send({ title, description: 'Live music', category: 'music', startsAt: future(), venue: 'Hall A', imageUrl: 'https://example.com/a.jpg' }).expect(201);
      const created = [];
      for (const [name, priceMinor, capacity] of types) {
        await request(app).post(`/api/events/${res.body.event._id}/ticket-types`).set('Authorization', organizer.auth).send({ name, priceMinor, capacity }).expect(201);
        created.push(await TicketType.findOne({ eventId: res.body.event._id, name }));
      }
      if (publish) await request(app).post(`/api/events/${res.body.event._id}/publish`).set('Authorization', organizer.auth).expect(200);
      return { event: await Event.findById(res.body.event._id), types: created };
    };
    const { event, types: [general, vip] } = await createEvent('Concert', [['General', 10000, 10], ['VIP', 50000, 2]]);
    const eventId = String(event._id);
    const book = (who, items, key) => request(app).post('/api/bookings').set('Authorization', who.auth).send({ eventId, items, idempotencyKey: key });
    const remaining = async type => (await TicketType.findById(type._id)).remainingQuantity;

    // Roles and validation
    await request(app).post('/api/bookings').set('Authorization', organizer.auth).send({}).expect(403);
    await book(alice, [{ ticketTypeId: String(general._id), quantity: 0 }], 'key-invalid-1').expect(400);
    await book(alice, [{ ticketTypeId: String(general._id), quantity: 1 }], 'bad key!').expect(400);
    await request(app).post('/api/bookings').set('Authorization', alice.auth).send({ eventId: fakeId, items: [{ ticketTypeId: String(general._id), quantity: 1 }], idempotencyKey: 'key-missing-event' }).expect(404);

    // Checkout data
    const checkout = await request(app).get(`/api/bookings/events/${eventId}/checkout`).set('Authorization', alice.auth).expect(200);
    assert.equal(checkout.body.ticketTypes.length, 2);
    assert.equal(checkout.body.bookingOpen, true);

    // A5: happy path — 2 General + 1 VIP = 3 tickets, total 70000
    const first = await book(alice, [{ ticketTypeId: String(general._id), quantity: 2 }, { ticketTypeId: String(vip._id), quantity: 1 }], 'alice-key-0001').expect(201);
    assert.equal(first.body.booking.tickets.length, 3);
    assert.equal(first.body.booking.totalMinor, 70000);
    assert.equal(await remaining(general), 8);
    assert.equal(await remaining(vip), 1);

    // Retry with the same key: same booking, no extra tickets
    const retry = await book(alice, [{ ticketTypeId: String(vip._id), quantity: 1 }, { ticketTypeId: String(general._id), quantity: 2 }], 'alice-key-0001').expect(200);
    assert.equal(retry.body.booking._id, first.body.booking._id);
    assert.equal(await Ticket.countDocuments(), 3);
    // Same key, different request: rejected
    await book(alice, [{ ticketTypeId: String(general._id), quantity: 1 }], 'alice-key-0001').expect(409);

    // Not enough VIP left: 409 and NO partial write (General must stay at 8)
    await book(bob, [{ ticketTypeId: String(general._id), quantity: 1 }, { ticketTypeId: String(vip._id), quantity: 2 }], 'bob-key-0001').expect(409);
    assert.equal(await remaining(general), 8);
    assert.equal(await remaining(vip), 1);

    // CAPACITY RULE: 10 people try to buy the last 3 tickets at the same moment
    await request(app).post(`/api/events/${eventId}/ticket-types`).set('Authorization', organizer.auth).send({ name: 'Last call', priceMinor: 0, capacity: 3 }).expect(201);
    const last = await TicketType.findOne({ eventId, name: 'Last call' });
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => book(i % 2 ? alice : bob, [{ ticketTypeId: String(last._id), quantity: 1 }], `race-key-${i}-abc`)));
    const statuses = results.map(r => r.status);
    assert.equal(statuses.filter(s => s === 201).length, 3, `statuses: ${statuses}`);
    assert.equal(statuses.filter(s => s === 409).length, 7);
    assert.equal(await remaining(last), 0);
    assert.equal(await Ticket.countDocuments({ ticketTypeId: last._id }), 3);

    // Concurrent identical retries when only one ticket remains.
    const {event: retryEvent, types:[retryType]} = await createEvent('Retry test', [['General', 0, 1]]);
    const same = () => request(app).post('/api/bookings').set('Authorization', alice.auth).send({eventId:String(retryEvent._id),items:[{ticketTypeId:String(retryType._id),quantity:1}],idempotencyKey:'same-key-123'});
    const duplicates = await Promise.all([same(),same()]);
    assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,201]);
    assert.equal(duplicates[0].body.booking._id,duplicates[1].body.booking._id);
    assert.equal(await remaining(retryType),0);
    assert.equal(await Ticket.countDocuments({ticketTypeId:retryType._id}),1);
    await request(app).post('/api/bookings').set('Authorization',alice.auth).send({eventId,items:[{ticketTypeId:String(general._id),quantity:1,priceMinor:0}],idempotencyKey:'unknown-field-1'}).expect(400);

    // A6: list my bookings (Alice only sees her own)
    const mine = await request(app).get('/api/bookings/mine').set('Authorization', alice.auth).expect(200);
    assert.ok(mine.body.bookings.every(b => ['Concert','Retry test'].includes(b.event.title)));
    assert.ok(mine.body.bookings.some(b => b._id === first.body.booking._id));

    // A6: cancel — Bob cannot cancel Alice's booking; Alice can, exactly once
    const bookingId = first.body.booking._id;
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', bob.auth).expect(404);
    const cancelled = await request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', alice.auth).expect(200);
    assert.equal(cancelled.body.booking.status, 'cancelled');
    await request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', alice.auth).expect(409);
    assert.equal(await remaining(general), 10);
    assert.equal(await remaining(vip), 2);
    assert.equal(await Ticket.countDocuments({ bookingId, status: 'cancelled' }), 3);

    // A booking with a used ticket cannot be cancelled
    const second = await book(bob, [{ ticketTypeId: String(general._id), quantity: 1 }], 'bob-key-0002').expect(201);
    await Ticket.updateOne({ bookingId: second.body.booking._id }, { status: 'used', checkedInAt: new Date(), checkedInBy: organizer.user._id });
    await request(app).post(`/api/bookings/${second.body.booking._id}/cancel`).set('Authorization', bob.auth).expect(409);
    assert.equal((await Booking.findById(second.body.booking._id)).status, 'confirmed');

    // Draft (unpublished) events cannot be booked
    const { event: draft, types: [draftType] } = await createEvent('Draft', [['General', 0, 5]], false);
    await request(app).post('/api/bookings').set('Authorization', alice.auth).send({ eventId: String(draft._id), items: [{ ticketTypeId: String(draftType._id), quantity: 1 }], idempotencyKey: 'draft-key-01' }).expect(409);

    // Pagination: one booking per page
    const page1 = await request(app).get('/api/bookings/mine?limit=1').set('Authorization', alice.auth).expect(200);
    assert.equal(page1.body.bookings.length, 1);
    assert.deepEqual(page1.body.pagination, { page: 1, limit: 1, hasMore: true });
    await request(app).get('/api/bookings/mine?limit=0').set('Authorization', alice.auth).expect(400);

    // O5: organizer views bookings and attendees; other organizers and attendees cannot
    await request(app).get(`/api/bookings/organizer/events/${eventId}`).set('Authorization', otherOrganizer.auth).expect(403);
    await request(app).get(`/api/bookings/organizer/events/${eventId}`).set('Authorization', alice.auth).expect(403);
    const list = await request(app).get(`/api/bookings/organizer/events/${eventId}`).set('Authorization', organizer.auth).expect(200);
    assert.equal(list.body.bookings.length, 5); // 1 cancelled Alice + 3 race + 1 Bob
    assert.ok(list.body.bookings.every(b => b.attendee.email && b.code === undefined));
    assert.equal(list.body.totals.sold, 4); // 3 "Last call" + 1 General
    assert.equal(list.body.totals.activeBookings, 4);
    const overview = await request(app).get('/api/bookings/organizer/events').set('Authorization', organizer.auth).expect(200);
    assert.equal(overview.body.events.length, 3);
    assert.equal(overview.body.pagination.hasMore, false);

    // Works with event management: cancelling the event releases booking bookings, and booking is then refused
    const { event: show, types: [showType] } = await createEvent('Cancelled show', [['General', 0, 5]]);
    const showBooking = await request(app).post('/api/bookings').set('Authorization', alice.auth).send({ eventId: String(show._id), items: [{ ticketTypeId: String(showType._id), quantity: 2 }], idempotencyKey: 'show-key-001' }).expect(201);
    await request(app).post(`/api/events/${show._id}/cancel`).set('Authorization', organizer.auth).send({}).expect(200);
    assert.equal((await Booking.findById(showBooking.body.booking._id)).status, 'cancelled');
    assert.equal(await remaining(showType), 5);
    await request(app).post('/api/bookings').set('Authorization', alice.auth).send({ eventId: String(show._id), items: [{ ticketTypeId: String(showType._id), quantity: 1 }], idempotencyKey: 'show-key-002' }).expect(409);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
