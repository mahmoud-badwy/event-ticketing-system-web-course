import 'dotenv/config';
import mongoose from 'mongoose';
import { models } from '../src/models/index.js';

try {
  if (process.env.NODE_ENV === 'production') throw new Error('Use a reviewed deployment migration for production');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (!process.env.DB_INIT_DATABASE) throw new Error('DB_INIT_DATABASE is required');
  const expected = process.env.DB_INIT_DATABASE || 'event_ticketing';
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
  if (mongoose.connection.name !== expected) throw new Error('Database name mismatch; verify URI and DB_INIT_DATABASE');
  console.log('Initializing database:', mongoose.connection.name);
  for (const model of models) {
    try { await model.createCollection(); }
    catch (error) { if (error.code !== 48) throw error; }
    await model.createIndexes();
    console.log('Initialized:', model.collection.name);
  }
  console.log('Database initialized successfully');
} catch (error) {
  console.error('Initialization failed:', error.name, error.code || '', error.message?.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, '[redacted URI]'));
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
