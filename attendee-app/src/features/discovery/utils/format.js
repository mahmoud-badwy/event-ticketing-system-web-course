const money = new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' });

export const formatMoney = minor => money.format(minor / 100);

export const formatDateTime = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const categoryLabel = category => category.charAt(0).toUpperCase() + category.slice(1);

export const FILTER_KEYS = ['q', 'category', 'from', 'to'];

export function readFilters(params) {
  return Object.fromEntries(FILTER_KEYS.map(key => [key, params.get(key) || '']));
}

export function filterQuery(filters, extra = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value !== '' && value !== undefined && value !== null) query.set(key, String(value).trim());
  }
  return query;
}

export const friendlyError = err => err.message === 'Failed to fetch' ? 'Cannot reach the API. Check your connection.' : err.message;
