# Eventline — Event Ticketing System

University Web Development project 2. MERN monorepo: one Express/Mongoose backend, two independent React/Vite portals. S1 authentication is the foundation; S2–S5 extend it.

## Requirements
- Node.js 22 LTS and npm: https://nodejs.org/en/download
- Git: https://git-scm.com/downloads
- MongoDB Atlas (recommended) or a running local MongoDB Community Server.
- VS Code and MongoDB Compass are optional. Compass is a database GUI, not a database server.
- No Docker required.

## 1. Get the project
```bash
git clone https://github.com/mahmoud-badwy/event-ticketing-system-web-course.git
cd event-ticketing-system-web-course
node -v
npm -v
npm install
```
Run commands from the repository root. npm workspaces install dependencies for all three applications.

## 2. Connect MongoDB
For Atlas:
1. Create a project and a free cluster at https://www.mongodb.com/atlas.
2. Create a database user with read/write permissions on your development database (not your Atlas login).
3. Add your current IP to the network access list. Avoid allowing all IPs.
4. Choose Connect > Drivers > Node.js and copy the URI. Replace the password placeholder, percent-encode special characters in credentials, and include the database name after the hostname.
5. Prefer a separate development database per teammate or agree on shared test data. Do not share credentials publicly.

Example: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/event_ticketing?retryWrites=true&w=majority`.

Local alternative: install and start MongoDB Community Server; use `mongodb://127.0.0.1:27017/event_ticketing`.
Compass can connect with the same URI to inspect collections. Download: https://www.mongodb.com/products/tools/compass.

## 3. Configure environment
Windows PowerShell:
```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item organizer-app/.env.example organizer-app/.env
Copy-Item attendee-app/.env.example attendee-app/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
On macOS/Linux replace Copy-Item with cp. Do not overwrite an existing configured .env.

Edit backend/.env:
```dotenv
PORT=5000
MONGODB_URI=YOUR_ACTUAL_MONGODB_URI
JWT_SECRET=YOUR_GENERATED_SECRET
CLIENT_ORIGINS=http://localhost:5173,http://localhost:5174
NODE_ENV=development
```
JWT_SECRET must contain at least 32 characters. Both frontend .env files:
```dotenv
VITE_API_URL=http://localhost:5000/api
```
Never place secrets in VITE variables or commit .env. Keep .env.example updated with placeholders only.

## 4. Run
```bash
npm run dev
```
| Component | URL |
|---|---|
| Organizer | http://localhost:5173 |
| Attendee | http://localhost:5174 |
| API health | http://localhost:5000/api/health |
| Swagger | http://localhost:5000/api/docs |

Health must return HTTP 200 and {"status":"ok"}. Stop with Ctrl+C. Restart after environment changes. For separate terminals use npm run dev -w backend, npm run dev -w organizer-app, npm run dev -w attendee-app.

## 5. Smoke tests
- Register an organizer and attendee using different emails and passwords of at least eight characters.
- Login, refresh in the same tab, logout and retry invalid credentials.
- In Compass/Atlas Data Explorer check the users collection: correct roles and hashed passwords.
- In Swagger register/login, copy token, click Authorize and paste raw JWT. GET /auth/me should return 200; matching /auth/{role}/access returns 200, opposite role 403; missing token 401.
- Duplicate email should return 409. Invalid registration data should return 400.
```bash
npm test
npm run build
npm run docs:merge
```
Database integration tests require TEST_MONGODB_URI pointing to a dedicated test server/cluster with permission to create/drop a temporary database. PowerShell: set $env:TEST_MONGODB_URI to that URI before npm test; remove it afterward using Remove-Item Env:TEST_MONGODB_URI. Never use production. Check skipped tests separately.

## Troubleshooting
| Symptom | Check |
|---|---|
| npm not found | Install Node and reopen terminal |
| PowerShell npm.ps1 blocked | Use npm.cmd or Command Prompt |
| MongoDB connection refused | Start local server or configure Atlas URI |
| Atlas connection timeout | Cluster status, IP list, DNS and network |
| Authentication failed | Database user, password and URL encoding |
| JWT_SECRET error | Backend .env and secret length |
| Failed to fetch | Backend running and VITE_API_URL |
| CORS error | CLIENT_ORIGINS matches actual frontend URLs |
| Port in use | Stop conflicting process or coordinate port/env changes |

## Repository map
- backend/src: config, models, controllers, routes, middleware, utils; app.js and server.js
- organizer-app/src and attendee-app/src: role-specific frontend entry points and future feature pages
- shared/: API client, AuthContext, Portal and shared CSS
- docs/: OpenAPI, schema, contributions, deployment and integration notes
- scripts/merge-docs.mjs: generates combined documentation

## Team workflow
Read [CONTRIBUTING.md](CONTRIBUTING.md) and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) before coding. Pull main, create a feature branch and open a PR. See [integration contract](docs/integration.md), [API specification](docs/openapi.json), [database diagram](docs/database-schema.md), [proposed team schema](docs/proposed-team-schema.md), [deployment](docs/deployment.md), [contributions](docs/contributions.md) and [discussion guide](docs/discussion.md).

S1 implements accounts and shared setup. Other modules, final integration and public deployment must be completed and verified by the team. Every contributor must understand their own code.

References: [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/), [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces), [Vite env](https://vite.dev/guide/env-and-mode).
