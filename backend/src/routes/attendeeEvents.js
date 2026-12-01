import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { listEvents, listCategories, getEvent, listComments, createComment, getCommentSummary } from '../controllers/attendeeEvents.js';

const router = Router();
const attendeeOnly = [authenticate, requireRole('attendee')];
const userLimit = (limit, windowMs) => rateLimit({ limit, windowMs, keyGenerator: req => String(req.user._id), standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Too many requests. Try again later.' } });
const commentLimit = userLimit(10, 60000);
const summaryLimit = userLimit(5, 60000);

router.get('/', ...attendeeOnly, asyncHandler(listEvents));
router.get('/categories', ...attendeeOnly, asyncHandler(listCategories));
router.get('/:eventId', ...attendeeOnly, asyncHandler(getEvent));
router.get('/:eventId/comments', ...attendeeOnly, asyncHandler(listComments));
router.post('/:eventId/comments', ...attendeeOnly, commentLimit, asyncHandler(createComment));
router.get('/:eventId/comments/summary', ...attendeeOnly, summaryLimit, asyncHandler(getCommentSummary));

export default router;
