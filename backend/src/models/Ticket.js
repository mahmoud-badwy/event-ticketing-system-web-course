import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { ref, text, options } from './fields.js';
const schema = new mongoose.Schema({
  bookingId: ref('Booking'),
  ticketTypeId: ref('TicketType'),
  code: text(64, { immutable: true, unique: true, default: () => randomBytes(32).toString('hex'), match: /^[a-f0-9]{64}$/ }),
  status: { type: String, enum: ['valid', 'used', 'cancelled'], default: 'valid', required: true },
  checkedInAt: { type: Date, default: null },
  checkedInBy: ref('User', { required: false, immutable: false, default: null })
}, options('tickets'));
schema.index({ bookingId: 1, status: 1 });
schema.index({ ticketTypeId: 1, status: 1 });
schema.pre('validate', function () {
  if (this.status === 'used' ? !(this.checkedInAt && this.checkedInBy) : Boolean(this.checkedInAt || this.checkedInBy)) this.invalidate('checkedInAt', 'Check-in metadata must match ticket status');
});
export default mongoose.model('Ticket', schema);
