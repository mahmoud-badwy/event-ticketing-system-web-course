import mongoose from 'mongoose';
import { ref, text, options } from './fields.js';
const schema = new mongoose.Schema({
  eventId: ref('Event'),
  authorId: ref('User'),
  text: text(2000)
}, options('comments'));
schema.index({ eventId: 1, createdAt: -1 });
schema.index({ authorId: 1, createdAt: -1 });
export default mongoose.model('Comment', schema);
