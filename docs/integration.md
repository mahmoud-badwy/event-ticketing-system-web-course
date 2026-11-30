# Team integration contract
- All routes start /api. JSON error shape: {"message":"..."}. Success shapes defined in OpenAPI.
- Import authenticate and requireRole from backend/src/middleware/auth.js. Use `router.post('/', authenticate, requireRole('organizer'), asyncHandler(handler))`. `req.user._id` and `req.user.role` are verified against MongoDB. Never trust user IDs or roles from request bodies; check resource ownership separately.
- Mount each feature router before the 404 handler in backend/src/app.js.
- Add React routes in shared/Portal.jsx or split role-specific route components. Use `useAuth().request('/events')` for authenticated API calls; it attaches bearer tokens and signs out on 401. Wrap private routes with ProtectedRoute. Keep attendee and organizer pages role-specific.
- Accounts have globally unique normalized emails and exactly one immutable role. Use different emails to test both portals. JWT expiry is one hour, sessionStorage survives reload in the same tab; sign out removes the client token but does not revoke an already issued JWT.
- S2: event/ticket type models and management; S3: discovery/comments/AI; S4: bookings/capacity; S5: check-in/ratings/flags. S2 endpoints are implemented (below); no S3–S5 feature endpoints are claimed yet.
- Before final merge: run docs:merge, review the diagram and API contract, resolve collisions, run full team integration tests, deploy, update URLs and contributions.

- Review the [full database design](proposed-team-schema.md) before implementing S2–S5; proposed lifecycle decisions require team agreement.

- S2 (event management) is mounted at /api/events with organizer-only routes: POST /, GET /mine, GET /mine/:eventId, PATCH /:eventId, POST /:eventId/publish, POST /:eventId/cancel, POST|PATCH|DELETE /:eventId/ticket-types[/:ticketTypeId]. Auth middleware is per route, so S3 may add public GET /api/events and GET /api/events/:eventId; mount S2 before S3 so /events/mine is not read as an event id. Attendee discovery must show only status published with startsAt in the future.
- S2 policies used (from proposed-team-schema.md): events start as draft; publish needs ≥1 ticket type; capacity is per ticket type; capacity can grow or shrink but never below sold; date/venue lock after first sale; cancelled or started events cannot change; ticket types with bookings cannot be deleted. Course-development default: category is trimmed lowercase text; S3 must use the same normalization and should derive filter values from published events until a fixed taxonomy is agreed. Image is a validated HTTP(S) URL; binary upload is deferred pending a storage provider decision.
- S4: every S2 change that touches inventory runs in a transaction that first increments Event.inventoryVersion. Booking transactions must do the same (guarded event write, then the conditional remainingQuantity update) so bookings serialize with S2 edits and cancellation. Organizer cancellation already cancels confirmed bookings, marks valid tickets cancelled and restores remainingQuantity once.

- All eight models are now available from backend/src/models/index.js. Reuse them; do not redefine models. S1 initializes shared collections with npm run db:init. Feature owners must still enforce authorization, references and transactional lifecycle invariants.

- Shared dashboard: all feature pages use DashboardLayout from shared/Portal.jsx; each portal supplies its complete routes and navigation links. Organizer event list accepts page and limit (default 1/20, max limit 100).

- CI runs all backend integration tests on a local ephemeral replica set, builds both portals, checks generated docs, and executes a real-browser smoke test. Browser fixtures are isolated from shared Atlas; S4 checkout remains independently owned.
