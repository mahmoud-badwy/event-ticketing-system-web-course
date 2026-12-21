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
  jwtSecret, origins = [], trustProxy = false, checkInWindowMinutes = DEFAULT_CHECK_IN_WINDOW_MINUTES, portalDirs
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
  app.use((req, res, next) => {
    const origin = req.get('Origin');
    if (portalDirs && origin === `${req.protocol}://${req.get('host')}`) return next();
    return cors({ origin: (value, cb) => !value || origins.includes(value) ? cb(null, true) : cb(new HttpError(403, 'Origin not allowed')) })(req, res, next);
  });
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
  // The combined Docker image serves both SPAs; API misses stay JSON 404s.
  if (portalDirs) {
    app.use('/api', (req, res, next) => next(new HttpError(404, 'Route not found')));
    app.use('/organizer', express.static(portalDirs.organizer));
    app.get(['/organizer', '/organizer/*'], (req, res) => res.sendFile('index.html', { root: portalDirs.organizer }));
    app.use(express.static(portalDirs.attendee));
    app.get('*', (req, res) => res.sendFile('index.html', { root: portalDirs.attendee }));
  }
  // Mount feature routers before the 404 handler.
  app.use((req, res, next) => next(new HttpError(404, 'Route not found')));
  app.use(errorHandler);
  return app;
}
