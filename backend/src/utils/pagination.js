import { HttpError } from './errors.js';

// Shared bounded pagination for authenticated lists.
export function parsePagination(query = {}) {
  function integer(raw, fallback, max, label) {
    if (raw === undefined) return fallback;
    if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) throw new HttpError(400, `Invalid ${label}`);
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value > max) throw new HttpError(400, `Invalid ${label}`);
    return value;
  }
  return { page: integer(query.page, 1, 10000, 'page'), limit: integer(query.limit, 20, 100, 'limit') };
}
