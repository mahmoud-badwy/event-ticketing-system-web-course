import { Event, TicketType } from '../models/index.js';
import { HttpError } from '../utils/errors.js';
import { assertObjectId, validateEventInput, validateTicketTypeInput, validateCancelInput } from '../utils/eventValidation.js';
import * as events from '../services/events.js';
import { parsePagination } from '../utils/pagination.js';

// event management organizer endpoints (O2 create, O3 ticket types, O4 edit/cancel).
// Every route runs after authenticate + requireRole('organizer'), so
// req.user is a verified organizer. The owner always comes from req.user,
// never from the request body.

// Explicitly chosen response fields (internal fields such as inventoryVersion stay private).
// the controller chooses exactly which fields leave the server. 'sold' is computed (capacity - remaining), not stored.
function ticketTypeResponse(t) {
  return {
    _id: t._id,
    eventId: t.eventId,
    name: t.name,
    priceMinor: t.priceMinor,
    capacity: t.capacity,
    remainingQuantity: t.remainingQuantity,
    sold: t.capacity - t.remainingQuantity
  };
}

// inventoryVersion (the internal lock counter) is deliberately not returned.
function eventResponse(e, ticketTypes = []) {
  return {
    _id: e._id,
    title: e.title,
    description: e.description,
    category: e.category,
    startsAt: e.startsAt,
    venue: e.venue,
    imageUrl: e.imageUrl,
    status: e.status,
    cancelledAt: e.cancelledAt,
    cancellationReason: e.cancellationReason ?? null,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    ticketTypes: ticketTypes.map(ticketTypeResponse)
  };
}

const ticketTypesOf = eventId => TicketType.find({ eventId }).sort({ createdAt: 1 });

// O2: create an event. New events start as drafts (model default).
export async function createEvent(req, res) {
  const input = validateEventInput(req.body);
  // input is the validated copy. The owner comes from the verified token (req.user), never from the body.
  // status is not sent, so the model default 'draft' applies.
  const event = await Event.create({ ...input, organizerId: req.user._id });
  res.status(201).json({ event: eventResponse(event) });
}

// O2/O4: the organizer's own events, newest date first.
export async function listMyEvents(req, res) {
  const { page, limit } = parsePagination(req.query);
  const list = await Event.find({ organizerId: req.user._id }).sort({ startsAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit + 1);
  const hasMore = list.length > limit;
  const rows = list.slice(0, limit);
  const types = await TicketType.find({ eventId: { $in: rows.map(e => e._id) } }).sort({ createdAt: 1 });
  const grouped = new Map();
  for (const type of types) {
    const key = String(type.eventId);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(type);
  }
  res.json({ events: rows.map(e => eventResponse(e, grouped.get(String(e._id)) || [])), pagination: { page, limit, hasMore } });
}

export async function getMyEvent(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  // filtering by organizerId means another organizer's event is simply not found -> 404 (not 403),
  // so nobody can discover which event ids exist.
  const event = await Event.findOne({ _id: eventId, organizerId: req.user._id });
  if (!event) throw new HttpError(404, 'Event not found');
  res.json({ event: eventResponse(event, await ticketTypesOf(eventId)) });
}

// O4: edit event details.
export async function updateEvent(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  // PATCH, so only the sent fields are validated. The service then applies the business rules in a transaction.
  const changes = validateEventInput(req.body, { partial: true });
  const event = await events.updateEvent(req.user._id, eventId, changes);
  res.json({ event: eventResponse(event, await ticketTypesOf(eventId)) });
}

export async function publishEvent(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  const event = await events.publishEvent(req.user._id, eventId);
  res.json({ event: eventResponse(event, await ticketTypesOf(eventId)) });
}

// O4: cancel an event (cancels its confirmed bookings and restores inventory).
export async function cancelEvent(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  const reason = validateCancelInput(req.body);
  // the service returns how many bookings it cancelled so the page can tell the organizer.
  const { event, cancelledBookings } = await events.cancelEvent(req.user._id, eventId, reason);
  res.json({ event: eventResponse(event, await ticketTypesOf(eventId)), cancelledBookings });
}

// O3: ticket types (name, price, quantity) per event.
export async function createTicketType(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  const input = validateTicketTypeInput(req.body);
  const ticketType = await events.createTicketType(req.user._id, eventId, input);
  res.status(201).json({ ticketType: ticketTypeResponse(ticketType) });
}

export async function updateTicketType(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  const ticketTypeId = assertObjectId(req.params.ticketTypeId, 'ticket type');
  const changes = validateTicketTypeInput(req.body, { partial: true });
  const ticketType = await events.updateTicketType(req.user._id, eventId, ticketTypeId, changes);
  res.json({ ticketType: ticketTypeResponse(ticketType) });
}

export async function deleteTicketType(req, res) {
  const eventId = assertObjectId(req.params.eventId, 'event');
  const ticketTypeId = assertObjectId(req.params.ticketTypeId, 'ticket type');
  await events.deleteTicketType(req.user._id, eventId, ticketTypeId);
  // 204 = deleted, nothing to send back.
  res.status(204).end();
}
