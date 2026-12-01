import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import * as engagement from '../controllers/eventEngagement.js';

const router = Router();
const organizer = [authenticate, requireRole('organizer')];
const attendee = [authenticate, requireRole('attendee')];

router.get('/organizer/events', ...organizer, asyncHandler(engagement.listOrganizerEvents));
router.post('/organizer/events/:eventId/check-in', ...organizer, asyncHandler(engagement.checkIn));
router.get('/organizer/events/:eventId/no-shows', ...organizer, asyncHandler(engagement.listNoShows));
router.post('/organizer/events/:eventId/no-shows/:bookingId', ...organizer, asyncHandler(engagement.reportNoShow));
router.get('/attendee/events', ...attendee, asyncHandler(engagement.listAttendeeEvents));
router.put('/attendee/events/:eventId/rating', ...attendee, asyncHandler(engagement.rateEvent));
router.post('/attendee/events/:eventId/flags', ...attendee, asyncHandler(engagement.reportOrganizer));

export default router;
