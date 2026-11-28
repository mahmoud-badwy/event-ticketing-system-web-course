# Team integration contract
- All routes start /api. JSON error shape: {"message":"..."}. Success shapes defined in OpenAPI.
- Import authenticate and requireRole from backend/src/middleware/auth.js. Use `router.post('/', authenticate, requireRole('organizer'), asyncHandler(handler))`. `req.user._id` and `req.user.role` are verified against MongoDB. Never trust user IDs or roles from request bodies; check resource ownership separately.
- Mount each feature router before the 404 handler in backend/src/app.js.
- Add React routes in shared/Portal.jsx or split role-specific route components. Use `useAuth().request('/events')` for authenticated API calls; it attaches bearer tokens and signs out on 401. Wrap private routes with ProtectedRoute. Keep attendee and organizer pages role-specific.
- Accounts have globally unique normalized emails and exactly one immutable role. Use different emails to test both portals. JWT expiry is one hour, sessionStorage survives reload in the same tab; sign out removes the client token but does not revoke an already issued JWT.
- S2: event/ticket type models and management; S3: discovery/comments/AI; S4: bookings/capacity; S5: check-in/ratings/flags. No feature endpoints for these modules are claimed yet.
- Before final merge: run docs:merge, review the diagram and API contract, resolve collisions, run full team integration tests, deploy, update URLs and contributions.

- Review the [full database design](proposed-team-schema.md) before implementing S2–S5; proposed lifecycle decisions require team agreement.

- All eight models are now available from backend/src/models/index.js. Reuse them; do not redefine models. S1 initializes shared collections with npm run db:init. Feature owners must still enforce authorization, references and transactional lifecycle invariants.
