// Money is stored as whole piastres (100 piastres = 1 EGP) to avoid decimal errors.
export const formatMoney = minor => `EGP ${(minor / 100).toFixed(2)}`;
export const formatDate = value => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
// Turn API errors into a message the user can understand.
export const errorMessage = error => error.message === 'Failed to fetch' ? 'Cannot reach the API. Check your connection.' : error.message;
