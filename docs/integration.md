# Team integration contract
- All routes start /api. JSON error shape: {"message":"..."}. Success shapes defined in OpenAPI.
- Import authenticate and requireRole from backend/src/middleware/auth.js. Use `router.post('/', authenticate, requireRole('organizer'), asyncHandler(handler))`. `req.user._id` and `req.user.role` are verified against MongoDB. Never trust user IDs or roles from request bodies; check resource ownership separately.
- Mount each feature router before the 404 handler in backend/src/app.js.
- Add React routes in shared/Portal.jsx or split role-specific route components. Use `useAuth().request('/events')` for authenticated API calls; it attaches bearer tokens and signs out on 401. Wrap private routes with ProtectedRoute. Keep attendee and organizer pages role-specific.
- Accounts have globally unique normalized emails and exactly one immutable role. Use different emails to test both portals. JWT expiry is one hour, sessionStorage survives reload in the same tab; sign out removes the client token but does not revoke an already issued JWT.
- S2: event/ticket type models and management; S3: discovery/comments/AI; S4: bookings/capacity; S5: check-in/ratings/flags. S2–S5 feature endpoints are implemented (below).
- Before final merge: run docs:merge, review the diagram and API contract, resolve collisions, run full team integration tests, deploy, update URLs and contributions.

- Review the [full database design](proposed-team-schema.md) before implementing S2–S5; proposed lifecycle decisions require team agreement.

- S2 (event management) is mounted at /api/events with organizer-only routes: POST /, GET /mine, GET /mine/:eventId, PATCH /:eventId, POST /:eventId/publish, POST /:eventId/cancel, POST|PATCH|DELETE /:eventId/ticket-types[/:ticketTypeId]. Auth middleware is per route, so S3 may add public GET /api/events and GET /api/events/:eventId; mount S2 before S3 so /events/mine is not read as an event id. Attendee discovery must show only status published with startsAt in the future.
- S2 policies used (from proposed-team-schema.md): events start as draft; publish needs ≥1 ticket type; capacity is per ticket type; capacity can grow or shrink but never below sold; date/venue lock after first sale; cancelled or started events cannot change; ticket types with bookings cannot be deleted. Course-development default: category is trimmed lowercase text; S3 must use the same normalization and should derive filter values from published events until a fixed taxonomy is agreed. Image is a validated HTTP(S) URL; binary upload is deferred pending a storage provider decision.
- S4: every S2 change that touches inventory runs in a transaction that first increments Event.inventoryVersion. Booking transactions must do the same (guarded event write, then the conditional remainingQuantity update) so bookings serialize with S2 edits and cancellation. Organizer cancellation already cancels confirmed bookings, marks valid tickets cancelled and restores remainingQuantity once.

- All eight models are now available from backend/src/models/index.js. Reuse them; do not redefine models. S1 initializes shared collections with npm run db:init. Feature owners must still enforce authorization, references and transactional lifecycle invariants.

- Shared dashboard: all feature pages use DashboardLayout from shared/Portal.jsx; each portal supplies its complete routes and navigation links. Organizer event list accepts page and limit (default 1/20, max limit 100).

- CI runs all backend integration tests on a local ephemeral replica set, builds both portals, checks generated docs, and executes a real-browser smoke test. Browser fixtures are isolated from shared Atlas; S4 checkout remains independently owned.

## S5 integration

- The organizer uses `/check-in` and the attendee uses `/feedback` in their respective portals. S5 API routes are under `/api/s5`.
- QR bonus: valid tickets in My bookings offer a locally generated QR containing the existing Ticket.code. The organizer can scan with a camera or a local QR image; both submit the existing check-in endpoint with the decoded code. Manual entry is retained. Camera access needs HTTPS or localhost and permission. No new backend endpoint, database field or secret is needed. See [QR check-in](s5-qr-check-in.md).
- Manual check-in opens at `Event.startsAt` and closes at `startsAt + S5_CHECK_IN_WINDOW_MINUTES`. The default is 120 minutes and may be configured for the deployment. No-show reporting opens at that same cutoff. Confirm this timing with the team before the final merge.
- S5 uses existing S2 events and the bookings and individual ticket codes issued by S4. Check-in acquires the Event guard (`inventoryVersion`), then the Booking guard (`stateVersion`), then updates the Ticket if still valid. Cancellation must follow the same Event → Booking → Ticket order. S4 supplies the ticket code to the attendee.
- An attendee can rate an event after using at least one ticket on a confirmed booking. An attendee organizer report requires a relevant booking, including a cancelled booking for a cancelled event. A cancellation report records the user's allegation about notice because no notice history is stored. Reports have no automatic penalty.

- No-show eligibility is per attendee/event: a confirmed booking with valid tickets is evidence, but any used ticket on any confirmed booking for the same attendee/event disqualifies a no-show. This matches the existing Flag uniqueness rule; team confirmation is pending.
- S5 list endpoints accept page and limit and return pagination metadata.

- Both modules use DashboardLayout and the organizer entry point composes all S2/S5 routes and navigation links.

## S3 integration

- S3 (A2 events page, A3 search, A4 filters, A8 comments) is mounted at `/api/attendee/events` instead of public routes on `/api/events`, so it never clashes with S2's `/api/events/:eventId` routes. Every S3 route requires an attendee token (`authenticate` + `requireRole('attendee')`): 401 without a token, 403 for organizers.
- Discovery, event details and comments only see events with status `published` and `startsAt` in the future. Draft, cancelled and started events return 404.
- Search (`q`) is a case-insensitive literal match on title, venue and description. `category` is compared in lowercase (S2 stores it lowercase); the dropdown is filled from `GET /attendee/events/categories`, the categories of upcoming events. `from`/`to` are UTC days (`YYYY-MM-DD`), both inclusive.
- Lists use the shared `parsePagination` (page 1–10000, limit 1–100, default 20) and return `{ pagination: { page, limit, hasMore } }`. Unknown query parameters or body fields return 400.
- Comments are plain text (1–2000 characters, trimmed) written by the authenticated attendee; the author is taken from the token, never the body. Comments are listed newest first.
- The attendee portal shows S3 at `/events` and `/events/:eventId` using `DashboardLayout`; the link "Browse events" is added in `attendee-app/src/main.jsx`. Event details show ticket prices and link to S4 checkout when tickets are available. AI comment summary is available via GET /api/attendee/events/:eventId/comments/summary. Google Gemini REST API is the provider. Configure GEMINI_API_KEY and GEMINI_MODEL on the backend; without a key it returns 503. Tests use a fake provider, never a paid live call.

- Comments: 10 writes/minute per user; summaries: 5/minute per user; in-process rate limits for the course deployment. Comment writes serialize with event cancellation.

## S4 integration

- S4 API routes are under `/api/bookings` (attendee: checkout data, book, my bookings, cancel; organizer: bookings overview and per-event attendee list). See `docs/modules/s4.json` and [S4 notes](s4-bookings.md).
- Attendee pages: `/events/:eventId/book` (checkout) and `/bookings`. S3's event detail page links to `/events/:eventId/book`. Organizer pages: `/bookings` and `/events/:eventId/bookings`.
- Booking follows the agreed order: guarded Event write (`inventoryVersion`, published and not started), then one conditional `remainingQuantity` update per ticket type, then Booking and Tickets, in one transaction. Retries with the same `idempotencyKey` return the original booking.
- Cancellation follows Event → Booking (`status: 'confirmed'` filter, `stateVersion`) → Ticket, the same order as S5 check-in, and restores stock once. A booking with a used ticket cannot be cancelled.
- Ticket codes are returned only to the ticket owner (`/bookings/mine`), never in organizer lists.

- The combined browser test follows discovery → checkout → booking cancellation and creates a real S4 booking for S5 check-in. Gemini is mocked in automated tests.
