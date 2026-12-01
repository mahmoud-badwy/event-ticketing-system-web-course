// booking — Booking routes. Mounted at /api/bookings in app.js.
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { getCheckout, bookTickets, listMyBookings, cancelMyBooking, listOrganizerEvents, getEventBookings } from '../controllers/bookings.js';

const router = Router();
const attendee = [authenticate, requireRole('attendee')];
const organizer = [authenticate, requireRole('organizer')];

// Attendee (A5, A6)
router.get('/events/:eventId/checkout', attendee, asyncHandler(getCheckout));
router.post('/', attendee, asyncHandler(bookTickets));
router.get('/mine', attendee, asyncHandler(listMyBookings));
router.post('/:bookingId/cancel', attendee, asyncHandler(cancelMyBooking));

// Organizer (O5)
router.get('/organizer/events', organizer, asyncHandler(listOrganizerEvents));
router.get('/organizer/events/:eventId', organizer, asyncHandler(getEventBookings));

export default router;
