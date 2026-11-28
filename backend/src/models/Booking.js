import mongoose from 'mongoose';
import { ref, integer, text, options } from './fields.js';
const itemSchema = new mongoose.Schema({
  ticketTypeId: ref('TicketType'),
  name: text(60),
  quantity: integer(1),
  unitPriceMinor: integer()
}, { _id: false });
const schema = new mongoose.Schema({
  attendeeId: ref('User'),
  eventId: ref('Event'),
  stateVersion: integer(0, { default: 0 }),
  idempotencyKey: text(128, { immutable: true }),
  requestHash: text(64, { immutable: true, match: /^[a-f0-9]{64}$/ }),
  items: { type: [itemSchema], required: true, immutable: true, validate: { validator: items => items.length > 0 && new Set(items.map(i => String(i.ticketTypeId))).size === items.length, message: 'Items must be nonempty with unique ticket types' } },
  totalMinor: integer(0, { immutable: true }),
  currency: { type: String, enum: ['EGP'], default: 'EGP', required: true, immutable: true },
  status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed', required: true },
  cancelledAt: { type: Date, default: null }
}, options('bookings'));
schema.index({ attendeeId: 1, idempotencyKey: 1 }, { unique: true });
schema.index({ attendeeId: 1, createdAt: -1 });
schema.index({ eventId: 1, status: 1, createdAt: -1 });
schema.pre('validate', function () {
  const total = this.items.reduce((sum, i) => sum + i.quantity * i.unitPriceMinor, 0);
  if (!Number.isSafeInteger(total) || total !== this.totalMinor) this.invalidate('totalMinor', 'Total must equal item subtotals');
  if ((this.status === 'cancelled') !== Boolean(this.cancelledAt)) this.invalidate('cancelledAt', 'Cancellation status and date must agree');
});
export default mongoose.model('Booking', schema);
