import mongoose from 'mongoose';
import { Booking, Event, Flag, Rating, Ticket, User } from '../models/index.js';
import { HttpError } from '../utils/errors.js';

export const DEFAULT_CHECK_IN_WINDOW_MINUTES = 120;
const MINUTE = 60_000;

const endTime = (event, minutes) => new Date(+event.startsAt + minutes * MINUTE);
const eventFields = 'title startsAt status organizerId';
const publicEvent = ({ _id, title, startsAt, status }) => ({ id: _id, title, startsAt, status });

async function lockPublishedEvent(eventId, organizerId, session) {
  const event = await Event.findOneAndUpdate(
    { _id: eventId, organizerId, status: 'published' },
    { $inc: { inventoryVersion: 1 } },
    { new: true, session, timestamps: false }
  );
  if (!event) throw new HttpError(404, 'Published event not found');
  return event;
}

async function lockConfirmedBooking(bookingId, eventId, session) {
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, eventId, status: 'confirmed' },
    { $inc: { stateVersion: 1 } },
    { new: true, session, timestamps: false }
  );
  if (!booking) throw new HttpError(409, 'Booking is not confirmed');
  return booking;
}

export async function organizerEvents(organizerId, minutes) {
  const events = await Event.find({ organizerId, status: 'published' }, eventFields)
    .sort({ startsAt: -1 }).lean();
  return events.map(event => ({ ...publicEvent(event), checkInEndsAt: endTime(event, minutes) }));
}

export function checkIn({ eventId, organizerId, code, minutes }) {
  return mongoose.connection.transaction(async session => {
    const event = await lockPublishedEvent(eventId, organizerId, session);
    const now = new Date();
    if (now < event.startsAt || now >= endTime(event, minutes)) {
      throw new HttpError(409, 'Check-in is closed for this event');
    }
    const ticket = await Ticket.findOne({ code }).select('bookingId').session(session);
    if (!ticket || !await Booking.exists({ _id: ticket.bookingId, eventId }).session(session)) {
      throw new HttpError(404, 'Ticket not found for this event');
    }
    await lockConfirmedBooking(ticket.bookingId, eventId, session);
    const updated = await Ticket.findOneAndUpdate(
      { _id: ticket._id, status: 'valid' },
      { $set: { status: 'used', checkedInAt: now, checkedInBy: organizerId } },
      { new: true, session }
    );
    if (!updated) throw new HttpError(409, 'Ticket has already been used or cancelled');
    return { status: updated.status, checkedInAt: updated.checkedInAt };
  });
}

function requireAfterCutoff(event, minutes) {
  if (new Date() < endTime(event, minutes)) {
    throw new HttpError(409, 'No-show reporting opens after check-in ends');
  }
}

export async function noShowCandidates({ eventId, organizerId, minutes }) {
  const event = await Event.findOne({ _id: eventId, organizerId, status: 'published' });
  if (!event) throw new HttpError(404, 'Published event not found');
  requireAfterCutoff(event, minutes);

  const bookings = await Booking.find({ eventId, status: 'confirmed' }, 'attendeeId')
    .populate({ path: 'attendeeId', select: 'name', match: { role: 'attendee' } }).sort({ createdAt: -1 }).lean();
  const bookingIds = bookings.map(booking => booking._id);
  const [validIds, usedIds, targets] = await Promise.all([
    Ticket.distinct('bookingId', { bookingId: { $in: bookingIds }, status: 'valid' }),
    Ticket.distinct('bookingId', { bookingId: { $in: bookingIds }, status: 'used' }),
    Flag.distinct('targetId', { eventId, reporterId: organizerId, reason: 'no_show' })
  ]);
  const valid = new Set(validIds.map(String));
  const used = new Set(usedIds.map(String));
  const reported = new Set(targets.map(String));
  return bookings.filter(booking => booking.attendeeId && valid.has(String(booking._id))
    && !used.has(String(booking._id)) && !reported.has(String(booking.attendeeId._id)))
    .map(booking => ({ id: booking._id, attendeeName: booking.attendeeId.name }));
}

function flagReceipt(flag) {
  return { id: flag._id, reason: flag.reason };
}

async function createFlag(fields, session) {
  try {
    const [flag] = await Flag.create([fields], { session });
    return flagReceipt(flag);
  } catch (error) {
    if (error.code === 11000) throw new HttpError(409, 'This report has already been submitted');
    throw error;
  }
}

export function reportNoShow({ eventId, organizerId, bookingId, details, minutes }) {
  return mongoose.connection.transaction(async session => {
    const event = await lockPublishedEvent(eventId, organizerId, session);
    requireAfterCutoff(event, minutes);
    if (!await Booking.exists({ _id: bookingId, eventId }).session(session)) {
      throw new HttpError(404, 'Booking not found for this event');
    }
    const booking = await lockConfirmedBooking(bookingId, eventId, session);
    if (await Ticket.exists({ bookingId, status: 'used' }).session(session)
      || !await Ticket.exists({ bookingId, status: 'valid' }).session(session)) {
      throw new HttpError(409, 'Booking is not eligible for a no-show report');
    }
    if (!await User.exists({ _id: booking.attendeeId, role: 'attendee' }).session(session)) {
      throw new HttpError(409, 'Booking attendee is unavailable');
    }
    return createFlag({
      eventId, reporterId: organizerId, targetId: booking.attendeeId, bookingId, reason: 'no_show', details
    }, session);
  });
}

function ratingSummary(rows) {
  const { average = null, count = 0 } = rows[0] || {};
  return { average, count };
}

function summarizeRatings(eventIds) {
  return Rating.aggregate([
    { $match: { eventId: { $in: eventIds } } },
    { $group: { _id: '$eventId', average: { $avg: '$score' }, count: { $sum: 1 } } }
  ]);
}

export async function attendeeEvents(attendeeId) {
  const bookings = await Booking.find({ attendeeId }, 'eventId status').lean();
  const ids = new Map(bookings.map(booking => [String(booking.eventId), booking.eventId]));
  const eventIds = [...ids.values()];
  const confirmed = bookings.filter(booking => booking.status === 'confirmed');
  const [events, usedIds, ownRatings, summaries, flags] = await Promise.all([
    Event.find({ _id: { $in: eventIds } }, eventFields).sort({ startsAt: -1 }).lean(),
    Ticket.distinct('bookingId', { bookingId: { $in: confirmed.map(booking => booking._id) }, status: 'used' }),
    Rating.find({ eventId: { $in: eventIds }, attendeeId }, 'eventId score').lean(),
    summarizeRatings(eventIds),
    Flag.find({ eventId: { $in: eventIds }, reporterId: attendeeId }, 'eventId reason').lean()
  ]);
  const used = new Set(usedIds.map(String));
  const attended = new Set(confirmed.filter(booking => used.has(String(booking._id)))
    .map(booking => String(booking.eventId)));
  const scores = new Map(ownRatings.map(rating => [String(rating.eventId), rating.score]));
  const stats = new Map(summaries.map(summary => [String(summary._id), ratingSummary([summary])]));
  const reported = new Set(flags.map(flag => `${flag.eventId}:${flag.reason}`));
  return events.map(event => {
    const id = String(event._id);
    const reasons = event.status === 'cancelled'
      ? ['cancelled_without_notice', 'misrepresentation'] : ['misrepresentation'];
    return {
      ...publicEvent(event),
      canRate: attended.has(id),
      ownScore: scores.get(id) ?? null,
      ratings: stats.get(id) ?? ratingSummary([]),
      reportReasons: reasons.filter(reason => !reported.has(`${id}:${reason}`))
    };
  });
}

export async function rateEvent({ eventId, attendeeId, score }) {
  const bookings = await Booking.find({ eventId, attendeeId, status: 'confirmed' }).distinct('_id');
  if (!await Ticket.exists({ bookingId: { $in: bookings }, status: 'used' })) {
    throw new HttpError(403, 'Rating requires a checked-in ticket for this event');
  }
  if (!await Event.exists({ _id: eventId })) throw new HttpError(404, 'Event not found');
  const filter = { eventId, attendeeId };
  const update = { $set: { score } };
  try {
    await Rating.updateOne(filter, update, { upsert: true, runValidators: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await Rating.updateOne(filter, update, { runValidators: true });
  }
  return { score, ratings: ratingSummary(await summarizeRatings([new mongoose.Types.ObjectId(eventId)])) };
}

export async function reportOrganizer({ eventId, attendeeId, reason, details }) {
  const event = await Event.findById(eventId, eventFields);
  if (!event) throw new HttpError(404, 'Event not found');
  const booking = await Booking.findOne({ eventId, attendeeId }).select('_id');
  if (!booking) throw new HttpError(403, 'Reporting requires a booking for this event');
  if (reason === 'cancelled_without_notice' && event.status !== 'cancelled') {
    throw new HttpError(409, 'This event has not been cancelled');
  }
  if (!await User.exists({ _id: event.organizerId, role: 'organizer' })) {
    throw new HttpError(409, 'Event organizer is unavailable');
  }
  return createFlag({
    eventId, reporterId: attendeeId, targetId: event.organizerId, bookingId: booking._id, reason, details
  });
}
