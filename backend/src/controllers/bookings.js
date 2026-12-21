// booking — Booking HTTP handlers (A5, A6, O5).
// Controllers check the request input, call the service, and shape the response.
import { Event, TicketType, Booking, Ticket } from '../models/index.js';
import { HttpError } from '../utils/errors.js';
import { createBooking, cancelBooking } from '../services/bookings.js';
import { parsePagination } from '../utils/pagination.js';

const MAX_TYPES_PER_BOOKING = 10;
const MAX_QUANTITY_PER_TYPE = 10;

const isId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
function requireId(value, label) {
  if (!isId(value)) throw new HttpError(400, `Invalid ${label}`);
  return value.toLowerCase();
}

// Only accept the fields we expect, with the types and limits we expect.
function readBookingRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['eventId','items','idempotencyKey'].includes(key))) throw new HttpError(400, 'Invalid booking fields');
  const { eventId, items, idempotencyKey } = body;
  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9-]{8,128}$/.test(idempotencyKey)) throw new HttpError(400, 'Invalid request key');
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_TYPES_PER_BOOKING) throw new HttpError(400, `Choose between 1 and ${MAX_TYPES_PER_BOOKING} ticket types`);
  const clean = items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(key => !['ticketTypeId','quantity'].includes(key))) throw new HttpError(400, 'Invalid ticket item fields');
    const quantity = item.quantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_TYPE) throw new HttpError(400, `Quantity must be a whole number from 1 to ${MAX_QUANTITY_PER_TYPE}`);
    return { ticketTypeId: requireId(item?.ticketTypeId, 'ticket type'), quantity };
  });
  if (new Set(clean.map(i => i.ticketTypeId)).size !== clean.length) throw new HttpError(400, 'Each ticket type can appear only once');
  return { eventId: requireId(eventId, 'event'), items: clean, idempotencyKey };
}

// Read one page of a list: ask for one extra row to know if there is a next page.
async function readPage(query, { page, limit }) {
  const rows = await query.skip((page - 1) * limit).limit(limit + 1);
  return { rows: rows.slice(0, limit), pagination: { page, limit, hasMore: rows.length > limit } };
}

// Response shapes — we pick the fields explicitly so nothing private leaks.
const eventSummary = e => e && ({ _id: e._id, title: e.title, startsAt: e.startsAt, venue: e.venue, status: e.status });
const bookingSummary = b => ({ _id: b._id, eventId: b.eventId, items: b.items, totalMinor: b.totalMinor, currency: b.currency, status: b.status, createdAt: b.createdAt, cancelledAt: b.cancelledAt });
const ticketForOwner = t => ({ _id: t._id, ticketTypeId: t.ticketTypeId, code: t.code, status: t.status });

// GET /bookings/events/:eventId/checkout  (attendee)
// What the checkout screen needs: the event and how many tickets are left per type.
export async function getCheckout(req, res) {
  const eventId = requireId(req.params.eventId, 'event');
  const event = await Event.findOne({ _id: eventId, status: 'published' });
  if (!event) throw new HttpError(404, 'Event not found');
  const types = await TicketType.find({ eventId }).sort({ priceMinor: 1 });
  res.json({
    event: { ...eventSummary(event), description: event.description, category: event.category, imageUrl: event.imageUrl },
    bookingOpen: event.startsAt > new Date(),
    ticketTypes: types.map(t => ({ _id: t._id, name: t.name, priceMinor: t.priceMinor, remainingQuantity: t.remainingQuantity }))
  });
}

// POST /bookings  (attendee) — A5
export async function bookTickets(req, res) {
  const input = readBookingRequest(req.body);
  const { booking, created } = await createBooking({ attendeeId: req.user._id, ...input });
  const tickets = await Ticket.find({ bookingId: booking._id });
  res.status(created ? 201 : 200).json({ booking: { ...bookingSummary(booking), tickets: tickets.map(ticketForOwner) } });
}

// GET /bookings/mine  (attendee) — A6 view
export async function listMyBookings(req, res) {
  const query = Booking.find({ attendeeId: req.user._id }).sort({ createdAt: -1, _id: -1 }).populate('eventId');
  const { rows, pagination } = await readPage(query, parsePagination(req.query));
  const tickets = await Ticket.find({ bookingId: { $in: rows.map(b => b._id) } });
  res.json({
    bookings: rows.map(b => ({
      ...bookingSummary(b),
      eventId: b.eventId?._id,
      event: eventSummary(b.eventId),
      tickets: tickets.filter(t => t.bookingId.equals(b._id)).map(ticketForOwner)
    })),
    pagination
  });
}

// POST /bookings/:bookingId/cancel  (attendee) — A6 cancel
export async function cancelMyBooking(req, res) {
  const bookingId = requireId(req.params.bookingId, 'booking');
  const booking = await cancelBooking({ attendeeId: req.user._id, bookingId });
  res.json({ booking: bookingSummary(booking) });
}

// Sold / capacity numbers for a list of ticket types.
function countSeats(types) {
  const capacity = types.reduce((sum, t) => sum + t.capacity, 0);
  const remaining = types.reduce((sum, t) => sum + t.remainingQuantity, 0);
  return { capacity, sold: capacity - remaining, remaining };
}

// GET /bookings/organizer/events  (organizer) — O5 overview of my events
export async function listOrganizerEvents(req, res) {
  const query = Event.find({ organizerId: req.user._id }).sort({ startsAt: -1, _id: -1 });
  const { rows, pagination } = await readPage(query, parsePagination(req.query));
  const types = await TicketType.find({ eventId: { $in: rows.map(e => e._id) } });
  res.json({
    events: rows.map(e => ({ ...eventSummary(e), ...countSeats(types.filter(t => t.eventId.equals(e._id))) })),
    pagination
  });
}

// GET /bookings/organizer/events/:eventId  (organizer) — O5 bookings and attendee list
export async function getEventBookings(req, res) {
  const eventId = requireId(req.params.eventId, 'event');
  const event = await Event.findById(eventId);
  if (!event) throw new HttpError(404, 'Event not found');
  // Ownership check: being an organizer is not enough, it must be YOUR event.
  if (!event.organizerId.equals(req.user._id)) throw new HttpError(403, 'You can only view bookings for your own events');

  const types = await TicketType.find({ eventId }).sort({ priceMinor: 1 });
  const query = Booking.find({ eventId }).sort({ createdAt: -1, _id: -1 }).populate('attendeeId', 'name email');
  const { rows: bookings, pagination } = await readPage(query, parsePagination(req.query));
  const activeBookings = await Booking.countDocuments({ eventId, status: 'confirmed' });
  const tickets = await Ticket.find({ bookingId: { $in: bookings.map(b => b._id) } }).select('bookingId status');

  res.json({
    event: eventSummary(event),
    totals: { ...countSeats(types), activeBookings },
    ticketTypes: types.map(t => ({ _id: t._id, name: t.name, priceMinor: t.priceMinor, capacity: t.capacity, sold: t.capacity - t.remainingQuantity, remaining: t.remainingQuantity })),
    // Ticket codes are NOT sent to the organizer list; only counts.
    bookings: bookings.map(b => {
      const own = tickets.filter(t => t.bookingId.equals(b._id));
      return {
        ...bookingSummary(b),
        attendee: b.attendeeId ? { _id: b.attendeeId._id, name: b.attendeeId.name, email: b.attendeeId.email } : null,
        ticketCount: own.length,
        usedCount: own.filter(t => t.status === 'used').length
      };
    }),
    pagination
  });
}
