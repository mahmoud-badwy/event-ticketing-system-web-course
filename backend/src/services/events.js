import mongoose from 'mongoose';
import { Event, TicketType, Booking, Ticket } from '../models/index.js';
import { HttpError } from '../utils/errors.js';

// event management domain logic that changes inventory or event state. Every operation runs
// in one MongoDB transaction and starts with a guarded write on the event
// (incrementing inventoryVersion), as docs/proposed-team-schema.md requires.
// Bookings (booking) do the same, so a booking and an organizer change to the same
// event can never interleave: MongoDB makes one of them retry.

async function inTransaction(work) {
  let result;
  await mongoose.connection.transaction(async session => { result = await work(session); });
  return result;
}

async function lockOwnedEvent(session, eventId, organizerId) {
  const event = await Event.findOneAndUpdate(
    { _id: eventId, organizerId },
    { $inc: { inventoryVersion: 1 } },
    { new: true, session }
  );
  // 404 (not 403) for other organizers' events, so their IDs are not revealed.
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

function assertChangeable(event) {
  if (event.status === 'cancelled') throw new HttpError(409, 'Cancelled events cannot be changed');
  if (event.startsAt <= new Date()) throw new HttpError(409, 'The event has already started');
}

const isDuplicateName = error => error?.code === 11000;
const duplicateName = () => new HttpError(409, 'A ticket type with this name already exists for this event');

async function assertNameFree(session, eventId, name, exceptId) {
  const filter = { eventId, name, ...(exceptId ? { _id: { $ne: exceptId } } : {}) };
  const clash = await TicketType.findOne(filter).collation({ locale: 'en', strength: 2 }).session(session);
  if (clash) throw duplicateName();
}

export function updateEvent(organizerId, eventId, changes) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    assertChangeable(event);
    // "Restrict material changes after sales": once tickets are sold the date and venue are fixed.
    if (changes.startsAt !== undefined || changes.venue !== undefined) {
      const sold = await TicketType.exists({ eventId, $expr: { $lt: ['$remainingQuantity', '$capacity'] } }).session(session);
      if (sold) throw new HttpError(409, 'Date and venue cannot change after tickets are sold');
    }
    Object.assign(event, changes);
    await event.save({ session });
    return event;
  });
}

export function publishEvent(organizerId, eventId) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    if (event.status !== 'draft') throw new HttpError(409, 'Only draft events can be published');
    assertChangeable(event);
    const hasTicketType = await TicketType.exists({ eventId }).session(session);
    if (!hasTicketType) throw new HttpError(409, 'Add at least one ticket type before publishing');
    event.status = 'published';
    await event.save({ session });
    return event;
  });
}

export function cancelEvent(organizerId, eventId, reason) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    if (event.status === 'cancelled') throw new HttpError(409, 'Event is already cancelled');
    if (event.startsAt <= new Date()) throw new HttpError(409, 'The event has already started');
    const typeIds = (await TicketType.find({ eventId }, '_id').session(session)).map(t => t._id);
    const used = await Ticket.exists({ ticketTypeId: { $in: typeIds }, status: 'used' }).session(session);
    if (used) throw new HttpError(409, 'Events with checked-in tickets cannot be cancelled');

    const now = new Date();
    event.status = 'cancelled';
    event.cancelledAt = now;
    event.cancellationReason = reason;
    await event.save({ session });

    // Cancel every confirmed booking and give its tickets back to inventory exactly once.
    const bookingIds = (await Booking.find({ eventId, status: 'confirmed' }, '_id').session(session)).map(b => b._id);
    if (bookingIds.length) {
      const released = await Ticket.aggregate([
        { $match: { bookingId: { $in: bookingIds }, status: 'valid' } },
        { $group: { _id: '$ticketTypeId', count: { $sum: 1 } } }
      ]).session(session);
      await Booking.updateMany(
        { _id: { $in: bookingIds }, status: 'confirmed' },
        { $set: { status: 'cancelled', cancelledAt: now }, $inc: { stateVersion: 1 } },
        { session }
      );
      await Ticket.updateMany({ bookingId: { $in: bookingIds }, status: 'valid' }, { $set: { status: 'cancelled' } }, { session });
      for (const { _id, count } of released) {
        const restored = await TicketType.updateOne(
          { _id, eventId, $expr: { $lte: [{ $add: ['$remainingQuantity', count] }, '$capacity'] } },
          { $inc: { remainingQuantity: count } }, { session }
        );
        if (restored.modifiedCount !== 1) throw new HttpError(409, 'Inventory is inconsistent; cancellation rolled back');
      }
    }
    return { event, cancelledBookings: bookingIds.length };
  });
}

export function createTicketType(organizerId, eventId, input) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    assertChangeable(event);
    await assertNameFree(session, eventId, input.name);
    try {
      const [ticketType] = await TicketType.create([{ eventId, ...input }], { session });
      return ticketType;
    } catch (error) {
      if (isDuplicateName(error)) throw duplicateName();
      throw error;
    }
  });
}

export function updateTicketType(organizerId, eventId, ticketTypeId, changes) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    assertChangeable(event);
    const ticketType = await TicketType.findOne({ _id: ticketTypeId, eventId }).session(session);
    if (!ticketType) throw new HttpError(404, 'Ticket type not found');
    if (changes.name !== undefined) await assertNameFree(session, eventId, changes.name, ticketType._id);
    if (changes.capacity !== undefined) {
      // Keep the tickets already sold: allocated = capacity - remaining.
      const allocated = ticketType.capacity - ticketType.remainingQuantity;
      if (changes.capacity < allocated) throw new HttpError(409, `Quantity cannot be lower than the ${allocated} tickets already sold`);
      ticketType.remainingQuantity = changes.capacity - allocated;
    }
    Object.assign(ticketType, changes);
    try {
      await ticketType.save({ session });
    } catch (error) {
      if (isDuplicateName(error)) throw duplicateName();
      throw error;
    }
    return ticketType;
  });
}

export function deleteTicketType(organizerId, eventId, ticketTypeId) {
  return inTransaction(async session => {
    const event = await lockOwnedEvent(session, eventId, organizerId);
    assertChangeable(event);
    const ticketType = await TicketType.findOne({ _id: ticketTypeId, eventId }).session(session);
    if (!ticketType) throw new HttpError(404, 'Ticket type not found');
    const booked = ticketType.remainingQuantity !== ticketType.capacity
      || await Booking.exists({ 'items.ticketTypeId': ticketType._id }).session(session);
    if (booked) throw new HttpError(409, 'Ticket types with bookings cannot be deleted');
    if (event.status === 'published' && await TicketType.countDocuments({ eventId }).session(session) === 1) {
      throw new HttpError(409, 'A published event needs at least one ticket type');
    }
    await ticketType.deleteOne({ session });
  });
}
