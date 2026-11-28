import mongoose from 'mongoose';
import { ref, text, options } from './fields.js';
const schema = new mongoose.Schema({
  eventId: ref('Event'),
  reporterId: ref('User'),
  targetId: ref('User'),
  bookingId: ref('Booking', { required: function () { return this.reason === 'no_show'; }, default: null }),
  reason: { type: String, enum: ['no_show', 'cancelled_without_notice', 'misrepresentation'], required: true, immutable: true },
  details: text(1000, { required: false })
}, options('flags'));
schema.index({ eventId: 1, reporterId: 1, targetId: 1, reason: 1 }, { unique: true });
schema.index({ targetId: 1, createdAt: -1 });
schema.pre('validate', function () {
  if (this.reporterId && this.targetId && this.reporterId.equals(this.targetId)) this.invalidate('targetId', 'Cannot report yourself');
});
export default mongoose.model('Flag', schema);
