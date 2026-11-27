# Eventline — Event Ticketing Platform (S1)
MERN foundation for Project 2. Two independently built React applications, one Express API and MongoDB. Original project scope: O1 and A1 plus shared setup, deployment preparation and final documentation integration tooling.

## Quick start (Node 22, npm, MongoDB Atlas or local MongoDB)
From repository root:
```bash
npm install
```
Copy `backend/.env.example` to `backend/.env` (PowerShell: `Copy-Item backend/.env.example backend/.env`). Replace JWT_SECRET with a random value from `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Set `MONGODB_URI` to your MongoDB Atlas connection string, or start an installed MongoDB Community Server locally. MongoDB runs separately from Node.js. Then:
```bash
npm run dev
```
- Organizer: http://localhost:5173
- Attendee: http://localhost:5174
- Swagger: http://localhost:5000/api/docs
- API health: http://localhost:5000/api/health
Both apps default to local API; optionally copy each .env.example to .env. Use different emails for both roles.

## Checks
`npm test` runs unit and HTTP tests; for real DB integration set TEST_MONGODB_URI to a **test-only** Mongo server (creates and drops a uniquely named temporary database). PowerShell: `$env:TEST_MONGODB_URI='mongodb://127.0.0.1:27017'; npm test`. `npm run build` builds both frontends. `npm run docs:merge` combines modules. No dependencies or secrets are bundled.

## Documents
- docs/openapi.json: Swagger specification
- docs/database-schema.md: implemented User model
- docs/proposed-team-schema.md: proposed full-team relations (not final)
- docs/integration.md: team API and auth contract
- docs/deployment.md: deployment instructions and pending URLs
- docs/contributions.md: contribution tracking
- docs/discussion.md: study guide

S2–S5 features are intentionally not implemented. Deployment is configured but not executed; final docs require teammates' actual schemas and endpoints. Review and understand every submitted file before discussion.
