import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';
import authRoutes from './routes/auth.js';
import engagementRoutes from './routes/eventEngagement.js';
import eventRoutes from './routes/events.js';
import bookingRoutes from './routes/bookings.js';
import attendeeEventRoutes from './routes/attendeeEvents.js';
import { DEFAULT_CHECK_IN_WINDOW_MINUTES } from './services/eventEngagement.js';
import { errorHandler } from './middleware/error.js';
import { HttpError } from './utils/errors.js';
export function createApp({
  jwtSecret, origins = [], trustProxy = false, checkInWindowMinutes = DEFAULT_CHECK_IN_WINDOW_MINUTES
}) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const app = express();
  app.locals.jwtSecret = jwtSecret;
  if (!Number.isSafeInteger(checkInWindowMinutes) || checkInWindowMinutes < 1 || checkInWindowMinutes > 1440) {
    throw new Error('CHECK_IN_WINDOW_MINUTES must be a whole number from 1 to 1440');
  }
  app.locals.checkInWindowMinutes = checkInWindowMinutes;
  app.set('trust proxy', trustProxy);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: (origin, cb) => !origin || origins.includes(origin) ? cb(null, true) : cb(new HttpError(403, 'Origin not allowed')) }));
  app.use(express.json({ limit: '32kb' }));
  app.get('/api/health', (req, res) => { const ready = mongoose.connection.readyState === 1; res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' }); });
  const spec = JSON.parse(readFileSync(new URL('../../docs/openapi.json', import.meta.url), 'utf8'));
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/event-engagement', engagementRoutes);
  app.use('/api/attendee/events', attendeeEventRoutes);
  app.use('/api/bookings', bookingRoutes);
  // Mount feature routers before the 404 handler.
  app.use((req, res, next) => next(new HttpError(404, 'Route not found')));
  app.use(errorHandler);
  return app;
}
