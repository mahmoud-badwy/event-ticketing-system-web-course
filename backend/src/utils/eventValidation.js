import { HttpError } from './errors.js';

// S2 input validation. Pure helpers: they only read the request body and
// either return clean values or throw HttpError(400). Limits match the
// Event and TicketType models and docs/proposed-team-schema.md.

const EVENT_FIELDS = ['title', 'description', 'category', 'startsAt', 'venue', 'imageUrl'];
const TICKET_TYPE_FIELDS = ['name', 'priceMinor', 'capacity'];

export function assertObjectId(value, label) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) throw new HttpError(400, `Invalid ${label} id`);
  return value;
}

function assertBody(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Request body must be a JSON object');
  const unknown = Object.keys(body).filter(key => !allowed.includes(key));
  if (unknown.length) throw new HttpError(400, `Unknown field: ${unknown[0]}`);
}

function text(value, label, max) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, `${label} is required`);
  const clean = value.trim();
  if (clean.length > max) throw new HttpError(400, `${label} must be at most ${max} characters`);
  return clean;
}

function futureDate(value) {
  const date = typeof value === 'string' || typeof value === 'number' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw new HttpError(400, 'Date and time must be a valid date');
  if (date <= new Date()) throw new HttpError(400, 'Date and time must be in the future');
  return date;
}

function httpUrl(value) {
  const clean = text(value, 'Image URL', 2048);
  let url;
  try { url = new URL(clean); } catch { throw new HttpError(400, 'Image URL must be a valid http(s) URL'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new HttpError(400, 'Image URL must be a valid http(s) URL');
  return clean;
}

function integer(value, label, min) {
  if (!Number.isSafeInteger(value) || value < min) throw new HttpError(400, `${label} must be a whole number of at least ${min}`);
  return value;
}

const eventRules = {
  title: v => text(v, 'Title', 150),
  description: v => text(v, 'Description', 5000),
  category: v => text(v, 'Category', 60).toLowerCase(),
  startsAt: futureDate,
  venue: v => text(v, 'Venue', 250),
  imageUrl: httpUrl
};

const ticketTypeRules = {
  name: v => text(v, 'Ticket type name', 60),
  priceMinor: v => integer(v, 'Price', 0),
  capacity: v => integer(v, 'Quantity', 1)
};

const labels = {
  title: 'Title', description: 'Description', category: 'Category', startsAt: 'Date and time',
  venue: 'Venue', imageUrl: 'Image URL', name: 'Ticket type name', priceMinor: 'Price', capacity: 'Quantity'
};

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
  if (partial && !Object.keys(result).length) throw new HttpError(400, 'Provide at least one field to update');
  return result;
}

// partial = true for PATCH (only the sent fields are checked).
export const validateEventInput = (body, { partial = false } = {}) => validate(body, EVENT_FIELDS, eventRules, partial);
export const validateTicketTypeInput = (body, { partial = false } = {}) => validate(body, TICKET_TYPE_FIELDS, ticketTypeRules, partial);

export function validateCancelInput(body) {
  assertBody(body ?? {}, ['reason']);
  const reason = body?.reason;
  if (reason === undefined || reason === null || (typeof reason === 'string' && !reason.trim())) return undefined;
  return text(reason, 'Cancellation reason', 500);
}
