import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { parsePagination } from '../src/utils/pagination.js';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { models, Booking, Ticket, TicketType } from '../src/models/index.js';
import { validateEventInput, validateTicketTypeInput, validateCancelInput, assertObjectId } from '../src/utils/eventValidation.js';

const secret = 'test-only-secret-at-least-32-characters';
const app = createApp({ jwtSecret: secret, origins: ['http://localhost:5173'] });
const future = () => new Date(Date.now() + 7 * 86400000).toISOString();
const eventBody = () => ({ title: ' Jazz Night ', description: 'Live music', category: 'Music', startsAt: future(), venue: 'Cairo Hall', imageUrl: 'https://example.com/jazz.jpg' });
const status = (fn, code) => assert.throws(fn, e => e.status === code);

test('event validation trims, lowercases category and keeps only known fields', () => {
  const clean = validateEventInput(eventBody());
  assert.equal(clean.title, 'Jazz Night');
  assert.equal(clean.category, 'music');
  assert.ok(clean.startsAt instanceof Date);
  status(() => validateEventInput({ ...eventBody(), status: 'published' }), 400);
  status(() => validateEventInput({ ...eventBody(), organizerId: 'abc' }), 400);
});

test('event validation rejects missing, past, too long and non-http values', () => {
  const { title, ...noTitle } = eventBody();
  status(() => validateEventInput(noTitle), 400);
  status(() => validateEventInput({ ...eventBody(), startsAt: '2020-01-01T00:00:00Z' }), 400);
  status(() => validateEventInput({ ...eventBody(), startsAt: 'not a date' }), 400);
  status(() => validateEventInput({ ...eventBody(), title: 'x'.repeat(151) }), 400);
  status(() => validateEventInput({ ...eventBody(), imageUrl: 'javascript:alert(1)' }), 400);
  status(() => validateEventInput([]), 400);
});

test('partial event updates need at least one field', () => {
  assert.deepEqual(validateEventInput({ venue: 'New hall' }, { partial: true }), { venue: 'New hall' });
  status(() => validateEventInput({}, { partial: true }), 400);
});

test('ticket type validation uses whole piastres and positive quantity', () => {
  assert.deepEqual(validateTicketTypeInput({ name: 'VIP', priceMinor: 0, capacity: 1 }), { name: 'VIP', priceMinor: 0, capacity: 1 });
  status(() => validateTicketTypeInput({ name: 'VIP', priceMinor: 1.5, capacity: 1 }), 400);
  status(() => validateTicketTypeInput({ name: 'VIP', priceMinor: -1, capacity: 1 }), 400);
  status(() => validateTicketTypeInput({ name: 'VIP', priceMinor: 100, capacity: 0 }), 400);
  status(() => validateTicketTypeInput({ name: 'VIP', priceMinor: 100, capacity: 5, remainingQuantity: 5 }), 400);
});

test('cancel reason is optional and bounded; ids must be ObjectIds', () => {
  assert.equal(validateCancelInput(undefined), undefined);
  assert.equal(validateCancelInput({ reason: '  ' }), undefined);
  assert.equal(validateCancelInput({ reason: ' Venue closed ' }), 'Venue closed');
  status(() => validateCancelInput({ reason: 'x'.repeat(501) }), 400);
  status(() => assertObjectId('123', 'event'), 400);
  assert.equal(assertObjectId('507f1f77bcf86cd799439011', 'event'), '507f1f77bcf86cd799439011');
});

test('bounded pagination rejects invalid input', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 20 });
  assert.deepEqual(parsePagination({ page: '2', limit: '1' }), { page: 2, limit: 1 });
  for (const query of [{page:'0'}, {limit:'101'}, {page:['1','2']}, {limit:'1.5'}]) status(() => parsePagination(query), 400);
});

// no token -> 401 (not logged in). A wrong role would be 403 (logged in, not allowed).
test('event routes require authentication', async () => {
  await request(app).post('/api/events').send(eventBody()).expect(401);
  await request(app).get('/api/events/mine').expect(401);
  await request(app).patch('/api/events/507f1f77bcf86cd799439011').set('Authorization', 'Bearer garbage').send({ title: 'x' }).expect(401);
});

// Needs a dedicated replica-set test database (transactions). Never point this at the shared development database.
// runs only with TEST_MONGODB_URI (transactions need a replica set). It uses a fresh random database
// and drops it at the end, so the shared team database is never touched. In CI it runs automatically.
test('real MongoDB: create, ticket types, ownership, publish, edit and cancel', { skip: !process.env.TEST_MONGODB_URI }, async () => {
  await mongoose.connect(process.env.TEST_MONGODB_URI, { dbName: `eventline_s2_test_${randomUUID().replaceAll('-', '')}` });
  try {
    for (const model of models) { await model.createCollection(); await model.createIndexes(); }
    const register = async (role, email) => (await request(app).post(`/api/auth/${role}/register`).send({ name: 'Test', email, password: 'password123' }).expect(201)).body.token;
    const owner = 'Bearer ' + await register('organizer', 'owner@example.com');
    const other = 'Bearer ' + await register('organizer', 'other@example.com');
    const attendee = 'Bearer ' + await register('attendee', 'attendee@example.com');
    const attendeeId = (await request(app).get('/api/auth/me').set('Authorization', attendee).expect(200)).body.user._id;

    await request(app).post('/api/events').set('Authorization', attendee).send(eventBody()).expect(403);
    const created = await request(app).post('/api/events').set('Authorization', owner).send(eventBody()).expect(201);
    const id = created.body.event._id;
    const page = await request(app).get('/api/events/mine?page=1&limit=1').set('Authorization', owner).expect(200);
    assert.deepEqual(page.body.pagination, { page: 1, limit: 1, hasMore: false });
    assert.equal(page.body.events[0]._id, id);
    await request(app).get('/api/events/mine?limit=101').set('Authorization', owner).expect(400);
    assert.equal(created.body.event.status, 'draft');
    assert.equal(created.body.event.inventoryVersion, undefined);

    await request(app).post(`/api/events/${id}/publish`).set('Authorization', owner).expect(409);
    const type = await request(app).post(`/api/events/${id}/ticket-types`).set('Authorization', owner).send({ name: 'General', priceMinor: 10000, capacity: 10 }).expect(201);
    assert.equal(type.body.ticketType.remainingQuantity, 10);
    await request(app).post(`/api/events/${id}/ticket-types`).set('Authorization', owner).send({ name: 'GENERAL', priceMinor: 1, capacity: 1 }).expect(409);

    await request(app).patch(`/api/events/${id}`).set('Authorization', other).send({ title: 'Hijack' }).expect(404);
    await request(app).get(`/api/events/mine/${id}`).set('Authorization', other).expect(404);
    assert.equal((await request(app).get('/api/events/mine').set('Authorization', other).expect(200)).body.events.length, 0);

    await request(app).post(`/api/events/${id}/publish`).set('Authorization', owner).expect(200);

    // Simulate 3 sold tickets (S4 writes these in production).
    const typeId = type.body.ticketType._id;
    // simulates 3 sold tickets, because in production S4's booking code is what lowers remainingQuantity.
    await TicketType.updateOne({ _id: typeId }, { $inc: { remainingQuantity: -3 } });
    const booking = await Booking.create({ attendeeId, eventId: id, idempotencyKey: 'k1', requestHash: 'a'.repeat(64), items: [{ ticketTypeId: typeId, name: 'General', quantity: 3, unitPriceMinor: 10000 }], totalMinor: 30000 });
    await Ticket.create([1, 2, 3].map(() => ({ bookingId: booking._id, ticketTypeId: typeId })));

    await request(app).patch(`/api/events/${id}/ticket-types/${typeId}`).set('Authorization', owner).send({ capacity: 2 }).expect(409);
    const grown = await request(app).patch(`/api/events/${id}/ticket-types/${typeId}`).set('Authorization', owner).send({ capacity: 20 }).expect(200);
    // 20 capacity - 3 sold = 17 remaining. Proves sold tickets are kept when capacity grows.
    assert.equal(grown.body.ticketType.remainingQuantity, 17);
    await request(app).delete(`/api/events/${id}/ticket-types/${typeId}`).set('Authorization', owner).expect(409);
    await request(app).patch(`/api/events/${id}`).set('Authorization', owner).send({ venue: 'Elsewhere' }).expect(409);
    await request(app).patch(`/api/events/${id}`).set('Authorization', owner).send({ title: 'Renamed' }).expect(200);

    const competing = await Promise.all([1, 2].map(() => request(app).post(`/api/events/${id}/cancel`).set('Authorization', owner).send({ reason: 'Venue closed' })));
    assert.deepEqual(competing.map(result => result.status).sort(), [200, 409]);
    const cancelled = competing.find(result => result.status === 200);
    assert.equal(cancelled.body.event.status, 'cancelled');
    assert.equal(cancelled.body.cancelledBookings, 1);
    assert.equal((await TicketType.findById(typeId)).remainingQuantity, 20);
    assert.equal(await Ticket.countDocuments({ ticketTypeId: typeId, status: { $in: ['valid', 'used'] } }), 0);
    assert.equal((await Booking.findById(booking._id)).status, 'cancelled');
    assert.equal(await Ticket.countDocuments({ bookingId: booking._id, status: 'cancelled' }), 3);
    await request(app).post(`/api/events/${id}/cancel`).set('Authorization', owner).expect(409);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
