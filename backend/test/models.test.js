import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { models, Event, TicketType, Booking, Ticket, Comment, Rating, Flag } from '../src/models/index.js';
const id = () => new mongoose.Types.ObjectId();
test('all eight collection names are stable', () => {
  assert.deepEqual(models.map(m => m.collection.name).sort(), ['bookings','comments','events','flags','ratings','tickets','tickettypes','users']);
});
test('ticket type defaults and bounds', async () => {
  const t = new TicketType({ eventId: id(), name: 'VIP', priceMinor: 20000, capacity: 5 });
  await t.validate(); assert.equal(t.remainingQuantity, 5);
  t.remainingQuantity = 6; await assert.rejects(t.validate(), /capacity/);
  t.remainingQuantity = 1.5; await assert.rejects(t.validate(), /integer/);
});
test('booking snapshots and totals', async () => {
  const item = { ticketTypeId: id(), name: 'VIP', quantity: 2, unitPriceMinor: 100 };
  const b = new Booking({ attendeeId: id(), eventId: id(), idempotencyKey: 'test', requestHash: 'a'.repeat(64), items: [item], totalMinor: 200 });
  await b.validate();
  b.totalMinor = 100; await assert.rejects(b.validate(), /Total/);
  b.totalMinor = 400; b.items.push(item); await assert.rejects(b.validate(), /unique ticket types/);
});
test('ticket codes and check-in fields', async () => {
  const fields = { bookingId: id(), ticketTypeId: id() };
  const a = new Ticket(fields), b = new Ticket(fields);
  await a.validate(); await b.validate(); assert.notEqual(a.code, b.code);
  a.status = 'used'; await assert.rejects(a.validate(), /Check-in/);
  a.checkedInAt = new Date(); a.checkedInBy = id(); await a.validate();
});
test('invalid events, comments, ratings and flags', async () => {
  const event = new Event({ organizerId: id(), title: 'Event', description: 'Description', category: 'music', startsAt: new Date(Date.now()+86400000), venue: 'Hall', imageUrl: 'https://example.com/image.jpg' });
  await event.validate(); event.status = 'cancelled'; await assert.rejects(event.validate(), /Cancellation/);
  await assert.rejects(new Comment({ eventId: id(), authorId: id(), text: ' ' }).validate());
  await assert.rejects(new Rating({ eventId: id(), attendeeId: id(), score: 6 }).validate());
  const user = id();
  await assert.rejects(new Flag({ eventId: id(), reporterId: user, targetId: user, reason: 'no_show' }).validate(), e => Boolean(e.errors.targetId && e.errors.bookingId));
});
