# Contributing to Eventline

Read [README](README.md) and [design system](DESIGN_SYSTEM.md) before starting. These are proposed team engineering rules; agree on changes together.

Before implementing or reviewing any feature, follow the [Feature Development Standard and Acceptance Criteria](FEATURE_DEVELOPMENT.md). It defines the detailed review gates and required evidence.

## Ownership
| Student | Scope |
|---|---|
| foundation | Foundation, O1/A1 accounts, deployment and final docs |
| event management | O2–O4 event creation, ticket types, editing/cancellation |
| discovery | A2–A4 discovery/search/filter, A8 comments and AI summaries |
| bookings | A5/A6/O5 booking, simulated checkout, capacity, attendee lists |
| event engagement | O6/O7/A7/A9 check-in, flags, ratings, QR bonus |

## Git workflow
1. Pull main before starting: `git switch main` then `git pull origin main`.
2. Create a branch: `git switch -c feature/s2-event-management` (replace with your own scope).
3. Make focused changes. Run tests, builds and documentation merge.
4. Commit with a descriptive message, e.g. `git commit -m "feat(events): add event creation"`.
6. Push: `git push -u origin feature/s2-event-management`. Open a PR into main; request review and resolve conflicts with the owners.
Never force-push shared branches, commit credentials, node_modules or dist, or overwrite another student's work. Coordinate shared file edits.

## Adding a feature
1. Agree with dependent students on user stories, endpoints, payloads, ownership, schema fields and edge cases. The [proposed schema](../docs/proposed-team-schema.md) is not a finalized contract.
2. Reuse the eight existing Mongoose models in backend/src/models/ (PascalCase singular file name); coordinate schema changes with owners, controller in controllers/, and router in routes/ (follow existing auth.js conventions). Use ESM imports with extensions and async/await. Keep business logic out of JSX; split complex domain logic into services when needed.
3. Mount router in backend/src/app.js before the 404 handler.
4. Add feature pages/components to the relevant app src/ (proposed subfolders pages/, components/, features/). Shared reusable components can live in shared/. Keep one BrowserRouter per portal. Coordinate changes to shared/Portal.jsx: currently it owns routes for both roles, so split or inject role-specific routes if necessary; do not expose organizer pages to attendees or vice versa.
5. Use useAuth() and its request helper; add private screens within ProtectedRoute. Do not invent another authentication context or API client.
6. Document the endpoints and schema, add automated tests, update contributions and open a PR.

## Backend example
Example scaffold only; not a shipped endpoint:
```js
// backend/src/routes/events.js
import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { createEvent } from '../controllers/events.js';
const router = Router();
router.post('/', authenticate, requireRole('organizer'), asyncHandler(createEvent));
export default router;
```
Import the router into app.js and mount `app.use('/api/events', eventRoutes)` before the 404 handler. Implement createEvent in the controller first. Derive ownership from req.user._id, not a client-supplied owner ID.

## API and security rules
- API prefix /api; OpenAPI path keys and client request paths omit /api because it is already in their base URL. Use plural resource names; GET reads, POST creates, PATCH updates, DELETE removes where appropriate.
- Use JSON requests and documented success shapes; errors are {"message":"..."}. Use HttpError and asyncHandler from utils/errors.js, and the existing centralized error handler.
- Validate input server-side, including IDs, types, bounds, dates and allowed fields; reject unauthorized updates. Never pass raw request body to a database update.
- Use authenticate then requireRole('organizer') or requireRole('attendee') on protected endpoints. Role checks do not replace resource ownership checks. Never trust IDs/roles supplied by clients for authorization.
- Reuse User model; one globally unique normalized email and one role per account. Never expose passwordHash, JWT secrets or database credentials.
- Use 201 for creates, 200 for reads/updates, 400 invalid input, 401 missing/invalid authentication, 403 forbidden, 404 missing resource, 409 conflict. Document any other status.
- Use environment variables for secrets, including AI API keys. Do not send secrets to Vite. Existing shared client supports JSON only; coordinate an explicit extension before implementing multipart uploads.
- Booking capacity must use atomic conditional writes and, if multiple documents must change together, a transaction on a supported deployment. Test concurrent last-ticket purchases; prevent double cancellation/release. Agree on cancellation and capacity semantics with event management/bookings. Real payments are out of scope.
- Check-in must verify event ownership and prevent repeat use. event engagement must coordinate Ticket schema with bookings. Agree on rating and flagging policies before implementation.

## Frontend example
```jsx
import { useAuth } from '../../../shared/AuthContext.jsx';
// Example location: organizer-app/src/pages/NewEvent.jsx
function NewEvent() {
  const { request } = useAuth();
  async function save(fields) {
    return request('/events', { method: 'POST', body: fields });
  }
  // Implement accessible form, loading, error and success states.
}
```
This is an illustrative snippet, not a complete component. request attaches the JWT, parses JSON, and logs out on 401. Handle errors locally; 403 means forbidden. Use shared CSS, semantic markup, accessible labels, stable keys, responsive layout and explicit loading/empty/error/success states. Follow DESIGN_SYSTEM.md.

## API and schema documentation
Add docs/modules/events.json (or s3/s4/s5) with paths and components, following s1.json. Reuse existing User and bearerAuth definitions via references, rather than redefining them. Include request validation, responses, role requirements and examples. Avoid duplicate path+method and component names: the merge script rejects collisions.
Maintain the existing docs/schema-modules/event-domain.mmd model fragment, coordinating changes with owners; any new fragment must contain Mermaid ER entity definitions and relationships only, without an erDiagram header. Coordinate ownership of shared entities; document indexes and invariants separately. Run npm run docs:merge; inspect generated docs/openapi.json and docs/database-schema.md, then commit them with the source modules. Never edit generated docs directly.
Update docs/contributions.md with your actual work.

## Definition of done
- [ ] User story and contract agreed; schema and indexes implemented.
- [ ] Backend endpoint validated, authorized and tested (positive and negative cases).
- [ ] Frontend functional, responsive and consistent with design system.
- [ ] Swagger module and schema diagram updated; generated docs reviewed.
- [ ] npm test, npm run build, npm run docs:merge succeed; note skipped tests.
- [ ] Real DB integration tested against a dedicated test environment, not production.
- [ ] No secrets or unrelated changes; contribution and PR review complete.

References: [integration contract](../docs/integration.md), [Express routing](https://expressjs.com/en/guide/routing.html), [Mongoose](https://mongoosejs.com/docs/), [MongoDB atomicity](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/), [React](https://react.dev/), [OpenAPI](https://spec.openapis.org/oas/v3.0.3).
