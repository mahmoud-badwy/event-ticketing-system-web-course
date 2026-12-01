# Eventline — Feature Development Standard & Acceptance Criteria

Applies to every new feature, bug fix and AI-generated contribution. A working feature is not enough: it must integrate with the existing architecture, preserve the visual identity and satisfy the acceptance gates below.

## 1. Required context before writing code

Read these sources, in order, before planning a change:
1. [Project overview](../README.md) and [setup guide](README.md).
2. [Contribution guide](CONTRIBUTING.md) and [design system](DESIGN_SYSTEM.md).
3. [Integration contract](../docs/integration.md), [full database design](../docs/proposed-team-schema.md), [implemented model diagram](../docs/database-schema.md), and [OpenAPI](../docs/openapi.json).
4. Relevant existing source: [backend](../backend/src), [models](../backend/src/models), [shared auth/API/UI](../shared), and the relevant portal.
5. Existing tests and recent changes in main.

Treat the actual source as the current implementation and the project requirements as the scope. Proposed business rules in the schema document require team agreement before implementation. If documentation and code disagree, report the discrepancy rather than silently inventing a new contract. Never assume an unimplemented endpoint or component exists.

## 2. Non-negotiable architecture

Preserve the MERN monorepo: two React/Vite applications, one Express REST API, MongoDB Atlas via Mongoose, npm workspaces. No Docker, new frontend framework, alternate database, second authentication system or unrelated rewrite without approval.

```text
backend/src/
  models/          Existing shared Mongoose models
  routes/          Express route declarations and middleware
  controllers/     HTTP request/response handling
  services/        Complex business logic, when needed (new convention)
  middleware/      Authentication, authorization, errors
  utils/           Reusable pure helpers
  config/          Database and environment configuration
organizer-app/src/ Organizer-only features
attendee-app/src/  Attendee-only features
shared/            AuthContext, API client, Portal, styles, reusable UI
backend/test/      Node test runner and Supertest
docs/              API and schema documentation
```

Suggested structure for new frontend features (create only folders actually needed):
```text
<portal>/src/
  features/<feature>/
    pages/
    components/
    hooks/
    utils/
    <feature>.css
shared/components/  # only genuinely reusable UI
```

- Reuse existing modules; search for a helper or component before creating one.
- Keep role-specific code in its own portal. Coordinate route registration in shared/Portal.jsx; retain one BrowserRouter per portal and ProtectedRoute for private screens.
- Backend flow: route → authentication/role middleware → controller → service if complex → existing model. Controllers translate HTTP input/output; services own domain logic and transactions. Do not add an unnecessary abstraction to trivial code.
- Use ES modules, explicit import extensions, async/await, camelCase functions/variables, PascalCase React components and model files, meaningful names and small focused functions.
- Keep the diff limited to the assigned feature. Do not reformat unrelated files, modify another student's feature, change package versions or introduce dependencies without justification and approval.
- Preserve existing environment variables, scripts and public contracts. New environment variables must have safe placeholders in .env.example, not credentials.

## 3. Backend and database rules

- Mount feature routers in backend/src/app.js before the 404 handler; API prefix is /api.
- Follow existing [auth router](../backend/src/routes/auth.js): authenticate, requireRole, asyncHandler. Reuse HttpError and the centralized error handler. JSON error contract: {"message":"..."}.
- REST: GET for reads, POST for creates/actions, PATCH for partial updates, DELETE where appropriate. Use meaningful resource paths and documented status codes (201 create, 200 read/update, 400 invalid input, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict).
- Validate IDs, types, ranges, dates, pagination and allowed input fields on the server. Do not pass raw req.body to database writes. Explicitly select response fields; never leak hashes, credentials or other users' ticket codes.
- Derive user identity from req.user; enforce role and resource ownership separately. Client-side role checks never replace backend authorization. Verify referenced records and relationships.
- Reuse the eight existing models exported by backend/src/models/index.js; do not create duplicate collections or rename fields. Use ObjectId references, UTC dates, integer EGP minor units and documented enums. Mongoose document validation alone is not enough for query updates or cross-document invariants.
- Booking/cancellation/check-in must follow the transaction and guarded-write protocol in the database design. Protect against overselling, duplicate retries, repeated check-in and double inventory release. No real payment credentials or payment gateway.
- Coordinate schema/index changes with owners and foundation. Never run destructive migrations or test database cleanup against shared development data. Only a designated maintainer runs db:init when schema/index changes require it.
- AI features: keep provider keys server-side, treat user comments as untrusted content, bound input/output, handle failure, and never invent a successful result.

## 4. Frontend and design rules

- Reuse [AuthContext](../shared/AuthContext.jsx), [API client](../shared/api.js), [Portal](../shared/Portal.jsx) and [styles.css](../shared/styles.css). Use useAuth().request('/resource', options), not a duplicate fetch/Axios client. The API base already contains /api. Never hardcode localhost or JWTs inside components.
- Existing API client supports JSON; coordinate any upload/multipart extension. Handle 401 (existing helper signs out), 403, validation errors and network failures gracefully.
- Follow the [complete design system](DESIGN_SYSTEM.md). Existing key colors: primary #5145C9, canvas #F6F7FB, white #FFFFFF, text #17213A, muted #66718A, card border #E0E4ED, error #9C2639 on #FFF0F1. Use the Inter/system-ui/sans-serif stack. No new theme or UI framework.
- Preserve brand and dashboard layout, white bordered cards (14px radius, 24px padding), 9px inputs/buttons, purple primary actions, consistent typography and visible keyboard focus. Use existing classes where appropriate; scope new CSS to the feature. Do not invent unavailable shared components or CSS variables.
- Each user-facing page must have meaningful loading, empty, error and success states where applicable. Disable repeated submission while pending. Forms have labels, validation and understandable feedback. Tables use semantic markup and responsive overflow.
- Use semantic buttons/links, accessible names, appropriate image alt text, keyboard navigation and WCAG AA contrast. Do not rely on color alone for statuses.
- Verify at widths 360, 740, 1024 and 1440 px. No clipped controls, horizontal page overflow or broken layout. Shared CSS changes require checking both portals and existing login/dashboard.
- Do not replace real backend integration with hardcoded mock data. Test fixtures belong in tests, not production screens. Avoid placeholder buttons or fake success messages.

## 5. Required workflow (acceptance gates)

All applicable gates must pass before merge. A skipped or unexecuted check is not a pass. Mark genuinely irrelevant items N/A with a reason. Required but blocked checks keep the PR open; do not silently waive them.

| Gate | Required action | Evidence required |
|---|---|---|
| G1 — Scope | Identify requirement ID, student, roles, dependencies and expected behavior; resolve ambiguous policies | User story and agreed criteria in PR |
| G2 — Design | Inspect existing code; plan files, data contract, route and UI reuse | Short implementation plan; explain shared changes |
| G3 — Backend | Implement endpoint, validation, authentication, ownership and documented responses | API tests with actual results |
| G4 — Database | Reuse models; verify references, indexes and lifecycle invariants; review migrations if needed | Model/DB tests; concurrency evidence when relevant |
| G5 — Frontend | Integrate real API, role routes and consistent design; handle all states | Screenshots and manual test results where applicable |
| G6 — Quality | Run regression tests, builds and docs merge; review diff and security | Exact commands, pass/fail/skip results |
| G7 — Documentation | Update module OpenAPI, schema if changed, contributions and relevant guide | Generated docs reviewed and committed |
| G8 — Review | Feature branch PR, peer review, fix blockers, approval by affected owners | Review approval and final checklist |

### Feature-specific acceptance examples

These are examples of measurable criteria, not claims that features are already implemented.

- event management event creation: organizer creates valid event; invalid data returns 400; attendee cannot create; another organizer cannot edit; cancelled events excluded from discovery.
- discovery discovery/comments: only eligible events shown; search/filter combinations and empty results work; comment permissions enforced; AI failure shown without losing comments.
- bookings booking: valid request creates booking and exact number of tickets; insufficient stock returns 409 without partial writes; concurrent last-ticket requests cannot oversell; retry does not create duplicates; cancellation restores stock once.
- event engagement check-in/ratings/flags: organizer only checks in own event tickets; repeat scan rejected; rating and report eligibility follow approved policy; duplicate ratings/flags handled as documented.

For each actual feature, write Given/When/Then scenarios before coding. Include at least one happy path, invalid input, unauthorized access, forbidden role/ownership (where applicable), failure handling and relevant edge cases.

## 6. Tests and regression evidence

From repository root:
```bash
npm test
npm run build
npm run docs:merge
git diff --check
git status --short
```

Use node:test and Supertest as existing backend tests do. Add tests in backend/test/. Cover endpoints, validation, roles, ownership, duplicate operations and boundary cases. Run database integration tests using an approved isolated test environment; never use the shared development URI as TEST_MONGODB_URI. Record skips and reasons. No coverage threshold or frontend automated runner is currently configured by this standard; manually exercise affected UI and add an agreed runner if needed.

Manual end-to-end review: start npm run dev; check API health, both registration/login flows, relevant feature success/failure, refresh/session restoration, logout, wrong-role access and the responsive viewports. Verify stored data without editing other students' records. Stop after testing; do not deploy without approval.

## 7. Documentation and pull request rules

- Add/update docs/modules/<feature>.json for changed API paths, methods, request/response schemas, status codes and bearerAuth references. Avoid duplicate component names.
- Update docs/schema-modules/event-domain.mmd and full database design only if model changes are approved. Run docs:merge; commit generated docs/openapi.json and docs/database-schema.md when changed. Do not hand-edit generated files.
- Update docs/contributions.md with actual contribution.
- Follow feature branch naming and PR workflow in CONTRIBUTING.md. Never force-push shared branches or commit .env, secrets, node_modules, dist or unrelated generated artifacts.
- Reviewers reject any failing applicable gate, unauthorized schema/architecture change, security defect, fake functionality or missing required evidence.

## 8. Copyable PR acceptance checklist

- [ ] Requirement IDs, owner, scope and acceptance scenarios documented.
- [ ] Dependencies and open business decisions resolved.
- [ ] Existing architecture, modules, models and API contract reused.
- [ ] No unrelated changes or unapproved dependencies.
- [ ] Server input validation, role checks, ownership and error handling verified.
- [ ] Database consistency, index/schema impact and concurrency reviewed.
- [ ] UI follows DESIGN_SYSTEM.md and uses real API data.
- [ ] Loading, empty, error, success and disabled states handled as applicable.
- [ ] Responsive and accessible UI reviewed; screenshots attached if applicable.
- [ ] New automated tests added and passed.
- [ ] Existing tests passed; skips and blockers disclosed.
- [ ] Both frontend production builds passed.
- [ ] Manual end-to-end and regression checks passed.
- [ ] API/schema/contribution docs updated as applicable; docs merge passed.
- [ ] git diff --check passed; no secrets or destructive shared DB operations.
- [ ] Peer review complete; all blockers resolved; author can explain the code.

## 9. Instructions for AI coding tools

Copy this prompt when starting a feature in ChatGPT, Codex, Claude Code, Cursor or Copilot:

> Implement [requirement ID and description] in Eventline. Read development guide/FEATURE_DEVELOPMENT.md, CONTRIBUTING.md, DESIGN_SYSTEM.md, docs/integration.md, docs/proposed-team-schema.md, and the relevant existing source and tests before editing. Follow the existing architecture, model names, shared authentication/API client and UI design. First identify acceptance scenarios, affected files and unresolved dependencies. Implement only the requested feature; avoid unrelated changes and do not create duplicate services, models or components. Enforce backend validation and authorization. Add tests and update API/schema/contribution documentation as applicable. Run the required checks and report actual results, including failures, skipped tests and blockers. Do not claim a feature is accepted if an applicable gate is not verified. Never expose secrets, alter the shared database destructively, push directly to main or deploy without approval.

Required final report from the developer or AI:
- Requirement ID and summary.
- Changed files and why.
- API, model and UI changes; explicit architecture/design deviations (if any).
- Tests and commands actually executed, with results and skipped checks.
- Manual scenarios and screenshots where applicable.
- Remaining risks, unresolved decisions and blockers.
- Acceptance checklist with PASS / FAIL / N/A / NOT RUN and evidence.

A feature is accepted only after applicable criteria pass and the reviewer approves the PR. Documentation defines team policy; it does not automatically enforce it through CI or branch protection.

References: [Express routing](https://expressjs.com/en/guide/routing.html), [Mongoose validation](https://mongoosejs.com/docs/validation.html), [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/), [React](https://react.dev/), [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
