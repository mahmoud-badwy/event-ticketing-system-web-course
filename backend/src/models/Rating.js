import mongoose from 'mongoose';
import { ref, integer, options } from './fields.js';
const schema = new mongoose.Schema({
  eventId: ref('Event'),
  attendeeId: ref('User'),
  score: integer(1, { max: 5 })
}, options('ratings'));
schema.index({ eventId: 1, attendeeId: 1 }, { unique: true });
schema.index({ attendeeId: 1, createdAt: -1 });
export default mongoose.model('Rating', schema);
