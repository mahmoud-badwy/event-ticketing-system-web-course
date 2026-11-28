import mongoose from 'mongoose';
import { ref, integer, text, options } from './fields.js';
const schema = new mongoose.Schema({
  organizerId: ref('User'),
  title: text(150),
  description: text(5000),
  category: text(60, { lowercase: true }),
  startsAt: { type: Date, required: true },
  venue: text(250),
  imageUrl: text(2048, { validate: { validator: v => { try { return ['https:', 'http:'].includes(new URL(v).protocol); } catch { return false; } }, message: 'Expected an HTTP(S) image URL' } }),
  status: { type: String, enum: ['draft', 'published', 'cancelled'], default: 'draft', required: true },
  inventoryVersion: integer(0, { default: 0 }),
  cancelledAt: { type: Date, default: null },
  cancellationReason: text(500, { required: false })
}, options('events'));
schema.index({ organizerId: 1, startsAt: -1 });
schema.index({ status: 1, startsAt: 1 });
schema.index({ status: 1, category: 1, startsAt: 1 });
schema.index({ title: 'text', description: 'text', venue: 'text' });
schema.pre('validate', function () {
  if (this.isNew && this.startsAt && this.startsAt <= new Date()) this.invalidate('startsAt', 'New events must start in the future');
  if ((this.status === 'cancelled') !== Boolean(this.cancelledAt)) this.invalidate('cancelledAt', 'Cancellation status and date must agree');
});
export default mongoose.model('Event', schema);
