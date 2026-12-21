import { HttpError } from './errors.js';

// S2 input validation. Pure helpers: they only read the request body and
// either return clean values or throw HttpError(400). Limits match the
// Event and TicketType models and docs/proposed-team-schema.md.

// allow-list. Only these fields can ever be sent. status, organizerId and remainingQuantity are not
// here, so a client cannot publish an event, steal one or fake the stock (prevents mass assignment).
const EVENT_FIELDS = ['title', 'description', 'category', 'startsAt', 'venue', 'imageUrl'];
const TICKET_TYPE_FIELDS = ['name', 'priceMinor', 'capacity'];

// a MongoDB ObjectId is 24 hex characters. Checking first gives a clean 400 instead of a database CastError.
export function assertObjectId(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) throw new HttpError(400, `Invalid ${label} id`);
  return value;
}

function assertBody(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Request body must be a JSON object');
  // any key not in the allow-list is rejected with 400, not silently ignored.
  const unknown = Object.keys(body).filter(key => !allowed.includes(key));
  if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown[0]}`);
}

function text(value, label, max) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is required`);
  // trim first, so ' Jazz Night ' is saved as 'Jazz Night' and a field of only spaces counts as empty.
  const clean = value.trim();
  if (clean.length > max) throw new HttpError(400, `${label} must be at most ${max} characters`);
  return clean;
}

function futureDate(value) {
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw new HttpError(400, 'Date and time must be a valid date');
  // dates are compared in UTC by the Date object, so time zones cannot let a past date through.
  if (date <= new Date()) throw new HttpError(400, 'Date and time must be in the future');
  return date;
}

function httpUrl(value) {
  const clean = text(value, 'Image URL', 2048);
  let url;
  try { url = new URL(clean); } catch { throw new HttpError(400, 'Image URL must be a valid http(s) URL'); }
  // only http/https. Blocks javascript: and data: links that could run code if rendered.
  if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'Image URL must be a valid http(s) URL');
  return clean;
}

function integer(value, label, min) {
  // whole numbers only. Price is in piastres (150 EGP = 15000) so there are no decimal errors like 0.1 + 0.2.
  if (!Number.isSafeInteger(value) || value < min) throw new HttpError(400, `${label} must be a whole number of at least ${min}`);
  return value;
}

const eventRules = {
  title: v => text(v, 'Title', 150),
  description: v => text(v, 'Description', 5000),
  // category is lower-cased so S3's category filter always matches ('Music' and 'music' are the same).
  category: v => text(v, 'Category', 60).toLowerCase(),
  startsAt: futureDate,
  venue: v => text(v, 'Venue', 250),
  imageUrl: httpUrl
};

const ticketTypeRules = {
  name: v => text(v, 'Ticket type name', 60),
  // minimum 0 allows free tickets; quantity (capacity) must be at least 1.
  priceMinor: v => integer(v, 'Price', 0),
  capacity: v => integer(v, 'Quantity', 1)
};

const labels = {
  title: 'Title', description: 'Description', category: 'Category', startsAt: 'Date and time',
  venue: 'Venue', imageUrl: 'Image URL', name: 'Ticket type name', priceMinor: 'Price', capacity: 'Quantity'
};

// one function for events and ticket types. partial=false (POST) means every field is required;
// partial=true (PATCH) checks only the fields that were sent. It returns clean values, never the raw req.body.
function validate(body, allowed, rules, partial) {
  assertBody(body, allowed);
  const result = {};
  for (const field of allowed) {
    if (body[field] === undefined) {
      if (!partial) throw new HttpError(400, `${labels[field]} is required`);
      continue;
    }
    result[field] = rules[field](body[field]);
  }
  // an empty PATCH is pointless, so it is a 400.
  if (partial && !Object.keys(result).length) throw new HttpError(400, 'Provide at least one field to update');
  return result;
}

// partial = true for PATCH (only the sent fields are checked).
export const validateEventInput = (body, { partial = false } = {}) => validate(body, EVENT_FIELDS, eventRules, partial);
export const validateTicketTypeInput = (body, { partial = false } = {}) => validate(body, TICKET_TYPE_FIELDS, ticketTypeRules, partial);

// the cancel reason is optional (undefined if missing or only spaces), max 500 characters.
export function validateCancelInput(body) {
  assertBody(body ?? {}, ['reason']);
  const reason = body?.reason;
  if (reason === undefined || reason === null || (typeof reason === 'string' && !reason.trim())) return undefined;
  return text(reason, 'Cancellation reason', 500);
}
