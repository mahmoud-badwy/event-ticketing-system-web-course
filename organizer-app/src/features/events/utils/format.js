// Display helpers for S2 pages. Money is stored as whole piastres (100 per EGP).

const money = new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' });

export const formatMoney = minor => money.format(minor / 100);

// "150" or "150.50" (pounds typed by the organizer) -> 15000 / 15050 piastres. null if invalid.
export function poundsToMinor(value) {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

export const minorToPounds = minor => (minor / 100).toFixed(2);

export const formatDateTime = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// ISO (UTC) -> value for <input type="datetime-local"> in the organizer's local time.
export function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// <input type="datetime-local"> value (local time) -> ISO UTC string for the API.
export const fromLocalInput = value => new Date(value).toISOString();

export const statusLabel = { draft: 'Draft', published: 'Published', cancelled: 'Cancelled' };

export const hasStarted = event => new Date(event.startsAt) <= new Date();

export const ticketsSold = event => event.ticketTypes.reduce((sum, t) => sum + t.sold, 0);
export const ticketsTotal = event => event.ticketTypes.reduce((sum, t) => sum + t.capacity, 0);
