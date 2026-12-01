import { HttpError } from '../utils/errors.js';
import * as service from '../services/eventEngagement.js';
import { parsePagination } from '../utils/pagination.js';

const idPattern = /^[\da-f]{24}$/i;
const codePattern = /^[\da-f]{64}$/i;
const attendeeReasons = ['cancelled_without_notice', 'misrepresentation'];

function objectId(value, name) {
  if (typeof value !== 'string' || !idPattern.test(value)) {
    throw new HttpError(400, `Invalid ${name}`);
  }
  return value;
}

function input(req, fields) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some(key => !fields.includes(key))) {
    throw new HttpError(400, 'Invalid request fields');
  }
  return body;
}

function reportDetails(details) {
  if (details === undefined) return undefined;
  if (typeof details !== 'string' || details.trim().length > 1000) {
    throw new HttpError(400, 'Report details must be at most 1000 characters');
  }
  return details.trim() || undefined;
}

const eventId = req => objectId(req.params.eventId, 'event ID');
const minutes = req => req.app.locals.checkInWindowMinutes;

export async function listOrganizerEvents(req, res) {
  res.json(await service.organizerEvents(req.user._id, minutes(req), parsePagination(req.query)));
}

export async function checkIn(req, res) {
  const { code } = input(req, ['code']);
  if (typeof code !== 'string' || !codePattern.test(code.trim())) {
    throw new HttpError(400, 'Enter a valid ticket code');
  }
  res.json(await service.checkIn({
    eventId: eventId(req), organizerId: req.user._id, code: code.trim().toLowerCase(), minutes: minutes(req)
  }));
}

export async function listNoShows(req, res) {
  res.json(await service.noShowCandidates({
    eventId: eventId(req), organizerId: req.user._id, minutes: minutes(req), paging: parsePagination(req.query)
  }));
}

export async function reportNoShow(req, res) {
  const { details } = input(req, ['details']);
  res.status(201).json(await service.reportNoShow({
    eventId: eventId(req), organizerId: req.user._id, bookingId: objectId(req.params.bookingId, 'booking ID'),
    details: reportDetails(details), minutes: minutes(req)
  }));
}

export async function listAttendeeEvents(req, res) {
  res.json(await service.attendeeEvents(req.user._id, parsePagination(req.query)));
}

export async function rateEvent(req, res) {
  const { score } = input(req, ['score']);
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    throw new HttpError(400, 'Score must be an integer between 1 and 5');
  }
  res.json(await service.rateEvent({ eventId: eventId(req), attendeeId: req.user._id, score }));
}

export async function reportOrganizer(req, res) {
  const { reason, details } = input(req, ['reason', 'details']);
  if (!attendeeReasons.includes(reason)) throw new HttpError(400, 'Invalid report reason');
  res.status(201).json(await service.reportOrganizer({
    eventId: eventId(req), attendeeId: req.user._id, reason, details: reportDetails(details)
  }));
}
