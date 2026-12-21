import 'dotenv/config';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import User from './models/User.js';
try {
  const checkInWindow = process.env.CHECK_IN_WINDOW_MINUTES ?? process.env['S5_CHECK_IN_WINDOW_MINUTES'];
  const app = createApp({
    jwtSecret: process.env.JWT_SECRET,
    origins: (process.env.CLIENT_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean),
    trustProxy: process.env.TRUST_PROXY === '1' ? 1 : false,
    portalDirs: process.env.SERVE_PORTALS === '1' ? {
      attendee: fileURLToPath(new URL('../../attendee-app/dist', import.meta.url)),
      organizer: fileURLToPath(new URL('../../organizer-app/dist', import.meta.url))
    } : undefined,
    checkInWindowMinutes: checkInWindow === undefined ? undefined : Number(checkInWindow)
  });
  await connectDB(process.env.MONGODB_URI);
  await User.createIndexes();
  const server = app.listen(process.env.PORT || 5000, () => console.log('API listening'));
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(async () => { await mongoose.disconnect(); process.exit(0); }));
} catch (error) { console.error(error); process.exit(1); }
