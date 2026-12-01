import mongoose from 'mongoose';
import { summarizeComments } from '../services/commentSummary.js';
import { Event, TicketType, Comment } from '../models/index.js';
import { HttpError } from '../utils/errors.js';
import { parsePagination } from '../utils/pagination.js';

const LIST_FIELDS = ['q', 'category', 'from', 'to', 'page', 'limit'];
const PAGE_FIELDS = ['page', 'limit'];
const COMMENT_FIELDS = ['text'];

function onlyFields(object, allowed, label) {
  const unknown = Object.keys(object).filter(key => !allowed.includes(key));
  if (unknown.length) throw new HttpError(400, `Unknown ${label}: ${unknown[0]}`);
}

function text(value, name, max) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > max) throw new HttpError(400, `Invalid ${name}`);
  return value.trim();
}

function day(value, name, endOfDay) {
  const s = text(value, name, 10);
  if (!s) return null;
  const date = new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== s) {
    throw new HttpError(400, `${name} must be a valid date (YYYY-MM-DD)`);
  }
  return date;
}

const visible = () => ({ status: 'published', startsAt: { $gt: new Date() } });

async function findEvent(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new HttpError(400, 'Invalid event id');
  const event = await Event.findOne({ _id: id, ...visible() }).populate('organizerId', 'name').lean();
  if (!event) throw new HttpError(404, 'Event not found');
  return event;
}

function pageOf(rows, page, limit) {
  return { rows: rows.slice(0, limit), pagination: { page, limit, hasMore: rows.length > limit } };
}

const toEvent = e => ({
  id: String(e._id),
  title: e.title,
  category: e.category,
  startsAt: e.startsAt,
  venue: e.venue,
  imageUrl: e.imageUrl,
  organizer: e.organizerId ? { id: String(e.organizerId._id), name: e.organizerId.name } : null
});

const toComment = (c, author) => ({ id: String(c._id), text: c.text, createdAt: c.createdAt, author });

export async function listEvents(req, res) {
  onlyFields(req.query, LIST_FIELDS, 'filter');
  const { page, limit } = parsePagination(req.query);
  const filter = visible();

  const q = text(req.query.q, 'search', 100);
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: pattern }, { venue: pattern }, { description: pattern }];
  }
  const category = text(req.query.category, 'category', 60).toLowerCase();
  if (category) filter.category = category;
  const from = day(req.query.from, 'from', false);
  const to = day(req.query.to, 'to', true);
  if (from && to && from > to) throw new HttpError(400, 'from must not be after to');
  if (from) filter.startsAt.$gte = from;
  if (to) filter.startsAt.$lte = to;

  const found = await Event.find(filter).sort({ startsAt: 1, _id: 1 }).skip((page - 1) * limit).limit(limit + 1).populate('organizerId', 'name').lean();
  const { rows: events, pagination } = pageOf(found, page, limit);

  const types = await TicketType.find({ eventId: { $in: events.map(e => e._id) } }).select('eventId priceMinor remainingQuantity').lean();
  const tickets = new Map();
  for (const t of types) {
    const info = tickets.get(String(t.eventId)) || { fromPriceMinor: t.priceMinor, available: 0 };
    info.fromPriceMinor = Math.min(info.fromPriceMinor, t.priceMinor);
    info.available += t.remainingQuantity;
    tickets.set(String(t.eventId), info);
  }
  const withTickets = e => ({ ...toEvent(e), ...(tickets.get(String(e._id)) || { fromPriceMinor: null, available: 0 }) });
  res.json({ events: events.map(withTickets), pagination });
}

export async function listCategories(req, res) {
  const categories = await Event.distinct('category', visible());
  res.json({ categories: categories.sort() });
}

export async function getEvent(req, res) {
  const event = await findEvent(req.params.eventId);
  const types = await TicketType.find({ eventId: event._id }).select('name priceMinor remainingQuantity').sort({ priceMinor: 1 }).lean();
  res.json({
    event: {
      ...toEvent(event),
      description: event.description,
      ticketTypes: types.map(t => ({ id: String(t._id), name: t.name, priceMinor: t.priceMinor, remainingQuantity: t.remainingQuantity }))
    }
  });
}

export async function listComments(req, res) {
  onlyFields(req.query, PAGE_FIELDS, 'parameter');
  const { page, limit } = parsePagination(req.query);
  const event = await findEvent(req.params.eventId);
  const found = await Comment.find({ eventId: event._id }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit + 1).populate('authorId', 'name').lean();
  const { rows, pagination } = pageOf(found, page, limit);
  res.json({ comments: rows.map(c => toComment(c, c.authorId ? c.authorId.name : 'Former attendee')), pagination });
}

export async function createComment(req, res) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Request body must be a JSON object');
  onlyFields(body, COMMENT_FIELDS, 'field');
  const value = typeof body.text === 'string' ? body.text.trim() : '';
  if (!value || value.length > 2000) throw new HttpError(400, 'Comment must be 1 to 2000 characters');
  const event = await findEvent(req.params.eventId);
  const comment = await mongoose.connection.transaction(async session => {
    const locked = await Event.updateOne({ _id: event._id, ...visible() }, { $inc: { inventoryVersion: 1 } }, { session, timestamps: false });
    if (locked.matchedCount !== 1) throw new HttpError(404, 'Event not found');
    const [created] = await Comment.create([{ eventId: event._id, authorId: req.user._id, text: value }], { session });
    return created;
  });
  res.status(201).json({ comment: toComment(comment, req.user.name) });
}

export async function getCommentSummary(req, res) {
  const event = await findEvent(req.params.eventId);
  const comments = await Comment.find({ eventId: event._id }).sort({ createdAt: -1, _id: -1 }).limit(30).select('text').lean();
  const result = await (req.app.locals.summarizeComments || summarizeComments)(comments.map(c => c.text));
  res.json(result);
}
