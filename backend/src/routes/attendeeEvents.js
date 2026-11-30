import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { listEvents, listCategories, getEvent, listComments, createComment } from '../controllers/attendeeEvents.js';

const router = Router();
const attendeeOnly = [authenticate, requireRole('attendee')];

router.get('/', ...attendeeOnly, asyncHandler(listEvents));
router.get('/categories', ...attendeeOnly, asyncHandler(listCategories));
router.get('/:eventId', ...attendeeOnly, asyncHandler(getEvent));
router.get('/:eventId/comments', ...attendeeOnly, asyncHandler(listComments));
router.post('/:eventId/comments', ...attendeeOnly, asyncHandler(createComment));

export default router;
