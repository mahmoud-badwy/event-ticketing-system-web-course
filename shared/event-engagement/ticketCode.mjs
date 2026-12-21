// One QR contains the existing Ticket.code only, not a URL or personal data.
// The API remains authoritative: this helper only validates/normalizes input.
export function normalizeTicketCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  return /^[a-f0-9]{64}$/i.test(code) ? code.toLowerCase() : null;
}
