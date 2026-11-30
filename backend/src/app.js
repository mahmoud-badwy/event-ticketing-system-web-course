import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import { errorHandler } from './middleware/error.js';
import { HttpError } from './utils/errors.js';
export function createApp({ jwtSecret, origins = [], trustProxy = false }) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const app = express();
  app.locals.jwtSecret = jwtSecret;
  app.set('trust proxy', trustProxy);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: (origin, cb) => !origin || origins.includes(origin) ? cb(null, true) : cb(new HttpError(403, 'Origin not allowed')) }));
  app.use(express.json({ limit: '32kb' }));
  app.get('/api/health', (req, res) => { const ready = mongoose.connection.readyState === 1; res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' }); });
  const spec = JSON.parse(readFileSync(new URL('../../docs/openapi.json', import.meta.url), 'utf8'));
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(spec));
  app.use('/api/auth', authRoutes);
  // S2–S5: mount feature routers here before the 404 handler.
  app.use('/api/events', eventRoutes); // S2 event management (organizer)
  app.use((req, res, next) => next(new HttpError(404, 'Route not found')));
  app.use(errorHandler);
  return app;
}
