import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import {
  createEvent, listMyEvents, getMyEvent, updateEvent, publishEvent, cancelEvent,
  createTicketType, updateTicketType, deleteTicketType
} from '../controllers/events.js';

// S2 organizer routes, mounted at /api/events.
// Middleware is attached per route (not router.use) so public event routes
// added later on /api/events (S3) are not forced through organizer auth.
const router = Router();
const organizer = [authenticate, requireRole('organizer')];

router.post('/', ...organizer, asyncHandler(createEvent));
router.get('/mine', ...organizer, asyncHandler(listMyEvents));
router.get('/mine/:eventId', ...organizer, asyncHandler(getMyEvent));
router.patch('/:eventId', ...organizer, asyncHandler(updateEvent));
router.post('/:eventId/publish', ...organizer, asyncHandler(publishEvent));
router.post('/:eventId/cancel', ...organizer, asyncHandler(cancelEvent));
router.post('/:eventId/ticket-types', ...organizer, asyncHandler(createTicketType));
router.patch('/:eventId/ticket-types/:ticketTypeId', ...organizer, asyncHandler(updateTicketType));
router.delete('/:eventId/ticket-types/:ticketTypeId', ...organizer, asyncHandler(deleteTicketType));

export default router;
