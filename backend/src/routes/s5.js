import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import * as s5 from '../controllers/s5.js';

const router = Router();
const organizer = [authenticate, requireRole('organizer')];
const attendee = [authenticate, requireRole('attendee')];

router.get('/organizer/events', ...organizer, asyncHandler(s5.listOrganizerEvents));
router.post('/organizer/events/:eventId/check-in', ...organizer, asyncHandler(s5.checkIn));
router.get('/organizer/events/:eventId/no-shows', ...organizer, asyncHandler(s5.listNoShows));
router.post('/organizer/events/:eventId/no-shows/:bookingId', ...organizer, asyncHandler(s5.reportNoShow));
router.get('/attendee/events', ...attendee, asyncHandler(s5.listAttendeeEvents));
router.put('/attendee/events/:eventId/rating', ...attendee, asyncHandler(s5.rateEvent));
router.post('/attendee/events/:eventId/flags', ...attendee, asyncHandler(s5.reportOrganizer));

export default router;
