import mongoose from 'mongoose';
import { ref, integer, text, options } from './fields.js';
const schema = new mongoose.Schema({
  eventId: ref('Event'),
  name: text(60),
  priceMinor: integer(),
  capacity: integer(1),
  remainingQuantity: integer(0, { default: function () { return this.capacity; } })
}, options('tickettypes'));
schema.index({ eventId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
schema.pre('validate', function () {
  if (this.remainingQuantity > this.capacity) this.invalidate('remainingQuantity', 'Cannot exceed capacity');
});
export default mongoose.model('TicketType', schema);
