// booking — Booking business logic (A5 booking, A6 cancellation).
// Every function here changes several documents, so each one runs inside a
// MongoDB transaction: either ALL the changes are saved, or NONE of them.
import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { Event, TicketType, Booking, Ticket } from '../models/index.js';
import { HttpError } from '../utils/errors.js';

// A fingerprint of "what was asked for". If the same idempotencyKey is sent
// again with a different request, the fingerprints will not match.
export function hashRequest(eventId, items) {
  const sorted = [...items].sort((a, b) => a.ticketTypeId.localeCompare(b.ticketTypeId));
  const text = JSON.stringify({ eventId, items: sorted.map(i => [i.ticketTypeId, i.quantity]) });
  return createHash('sha256').update(text).digest('hex');
}

// If this attendee already sent a request with this key, return that booking
// (a safe retry) or reject it (same key reused for a different request).
async function findPreviousBooking(attendeeId, idempotencyKey, requestHash) {
  const previous = await Booking.findOne({ attendeeId, idempotencyKey });
  if (!previous) return null;
  if (previous.requestHash !== requestHash) throw new HttpError(409, 'This request key was already used for a different booking');
  return previous;
}

// A5: book tickets with simulated checkout.
// Returns { booking, created } — created is false when this was a retry.
export async function createBooking({ attendeeId, eventId, items, idempotencyKey }) {
  const requestHash = hashRequest(eventId, items);

  // 1. Retry of a request we already processed? Return the same booking.
  const previous = await findPreviousBooking(attendeeId, idempotencyKey, requestHash);
  if (previous) return { booking: previous, created: false };

  // 2. Basic checks before starting the transaction.
  const event = await Event.findById(eventId);
  if (!event) throw new HttpError(404, 'Event not found');
  const eventTypes = await TicketType.find({ eventId }).select('_id');
  const validIds = new Set(eventTypes.map(t => String(t._id)));
  if (items.some(i => !validIds.has(i.ticketTypeId))) throw new HttpError(400, 'A ticket type does not belong to this event');

  let booking;
  let created = true;
  try {
    await mongoose.connection.transaction(async session => {
      created = true;
      // 3. Guarded write on the event: it must still be published and in the future.
      //    Bumping inventoryVersion also makes any parallel booking/cancellation of
      //    the same event conflict with us, so MongoDB retries one of them.
      const existing = await Booking.findOne({ attendeeId, idempotencyKey }).session(session);
      if (existing) {
        if (existing.requestHash !== requestHash) throw new HttpError(409, 'This request key was already used for a different booking');
        booking = existing;
        created = false;
        return;
      }
      const open = await Event.updateOne(
        { _id: eventId, status: 'published', startsAt: { $gt: new Date() } },
        { $inc: { inventoryVersion: 1 } },
        { session }
      );
      if (open.matchedCount !== 1) throw new HttpError(409, 'This event is not open for booking');

      // 4. THE CAPACITY RULE.
      //    "Check there are enough tickets" and "decrease the count" happen in ONE
      //    atomic database operation. If two people try to buy the last ticket at
      //    the same time, only one update can match { remainingQuantity >= quantity }.
      //    We never read the number first and write it later.
      const snapshots = [];
      const ordered = [...items].sort((a, b) => a.ticketTypeId.localeCompare(b.ticketTypeId));
      for (const item of ordered) {
        const type = await TicketType.findOneAndUpdate(
          { _id: item.ticketTypeId, eventId, remainingQuantity: { $gte: item.quantity } },
          { $inc: { remainingQuantity: -item.quantity } },
          { session, new: true }
        );
        if (!type) throw new HttpError(409, 'Not enough tickets left. Please lower the quantity.');
        // Save name and price as they are now, so later price edits do not change this booking.
        snapshots.push({ ticketTypeId: type._id, name: type.name, quantity: item.quantity, unitPriceMinor: type.priceMinor });
      }

      // 5. Simulated checkout: no real payment, the booking is confirmed directly.
      const totalMinor = snapshots.reduce((sum, s) => sum + s.quantity * s.unitPriceMinor, 0);
      [booking] = await Booking.create([{ attendeeId, eventId, idempotencyKey, requestHash, items: snapshots, totalMinor }], { session });

      // 6. One Ticket document per seat (2 VIP = 2 tickets, each with its own code).
      const tickets = snapshots.flatMap(s => Array.from({ length: s.quantity }, () => ({ bookingId: booking._id, ticketTypeId: s.ticketTypeId })));
      await Ticket.create(tickets, { session, ordered: true });
    });
  } catch (error) {
    // Two identical retries arrived at the same moment: the unique index
    // { attendeeId, idempotencyKey } let only one through. Return that one.
    if (error.code === 11000) {
      const existing = await findPreviousBooking(attendeeId, idempotencyKey, requestHash);
      if (existing) return { booking: existing, created: false };
    }
    throw error;
  }
  return { booking, created };
}

// A6: attendee cancels a whole booking.
// Team rule (proposed schema): only before the event starts and only if no ticket was used.
export async function cancelBooking({ attendeeId, bookingId }) {
  const booking = await Booking.findOne({ _id: bookingId, attendeeId });
  if (!booking) throw new HttpError(404, 'Booking not found');
  if (booking.status === 'cancelled') throw new HttpError(409, 'Booking is already cancelled');

  await mongoose.connection.transaction(async session => {
    // 1. Event must not have started (guarded write, same idea as booking).
    const notStarted = await Event.updateOne(
      { _id: booking.eventId, status: 'published', startsAt: { $gt: new Date() } },
      { $inc: { inventoryVersion: 1 } },
      { session }
    );
    if (notStarted.matchedCount !== 1) throw new HttpError(409, 'The event has already started');

    // 2. Switch confirmed -> cancelled. The filter { status: 'confirmed' } makes this
    //    happen ONCE: a second cancel request matches nothing, so tickets are never
    //    returned to stock twice.
    const now = new Date();
    const changed = await Booking.updateOne(
      { _id: booking._id, status: 'confirmed' },
      { $set: { status: 'cancelled', cancelledAt: now }, $inc: { stateVersion: 1 } },
      { session }
    );
    if (changed.modifiedCount !== 1) throw new HttpError(409, 'Booking is already cancelled');

    // 3. A ticket that was already used at the door cannot be cancelled.
    const used = await Ticket.countDocuments({ bookingId: booking._id, status: 'used' }).session(session);
    if (used > 0) throw new HttpError(409, 'A ticket in this booking was already used');

    // 4. Cancel the tickets and give the seats back to the ticket types.
    const valid = await Ticket.find({ bookingId: booking._id, status: 'valid' }).session(session);
    const counts = new Map();
    for (const ticket of valid) counts.set(String(ticket.ticketTypeId), (counts.get(String(ticket.ticketTypeId)) || 0) + 1);
    if (counts.size !== booking.items.length || booking.items.some(item => counts.get(String(item.ticketTypeId)) !== item.quantity)) {
      throw new HttpError(409, 'Booking inventory is inconsistent; cancellation rolled back');
    }
    const cancelled = await Ticket.updateMany({ bookingId: booking._id, status: 'valid' }, { $set: { status: 'cancelled' } }, { session });
    if (cancelled.modifiedCount !== valid.length) throw new HttpError(409, 'Ticket state changed; cancellation rolled back');
    for (const item of booking.items) {
      const result = await TicketType.updateOne({ _id: item.ticketTypeId, eventId: booking.eventId,
        $expr: { $lte: [{ $add: ['$remainingQuantity', item.quantity] }, '$capacity'] } },
        { $inc: { remainingQuantity: item.quantity } }, { session });
      if (result.modifiedCount !== 1) throw new HttpError(409, 'Inventory is inconsistent; cancellation rolled back');
    }
  });
  return Booking.findById(booking._id);
}
