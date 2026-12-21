# Eventline — Event Ticketing System

University Web Development project 2. MERN monorepo: one Express/Mongoose backend, two independent React/Vite portals. foundation authentication is the foundation; event features extend it.

## Requirements
- Node.js 22 LTS and npm: https://nodejs.org/en/download
- Git: https://git-scm.com/downloads
- Access to the team's existing shared MongoDB Atlas development database (connection URI supplied privately).
- MongoDB Compass is recommended for inspecting shared data; VS Code is optional. Compass is a database GUI, not a database server.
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

## 2. Connect to the existing shared MongoDB database

The team already uses one shared MongoDB Atlas development database. Do not create a new cluster or database, or install MongoDB Community Server.

### Connect using MongoDB Compass
1. Download and install [MongoDB Compass](https://downloads.mongodb.com/compass/mongodb-compass-1.53.3-win32-x64.exe).
2. Obtain your connection URI and the agreed database name privately from foundation. Prefer individual database credentials with access to the same shared database. Ask foundation to allowlist your current public IP in Atlas if required.
3. Open Compass and select **Add new connection** (or **New Connection**).
4. Paste your provided MongoDB URI into the connection string field. Replace any credential placeholders with your assigned credentials; percent-encode special characters in the password when constructing a URI.
5. Optionally name the connection Eventline Development, then click **Connect** (or **Save & Connect**).
6. In the database sidebar, select the agreed shared database (the default project database name is ticketing). Open Collections > users to view registered accounts when available. Refresh after registering a test account.

Compass is only a GUI. The Node.js backend connects independently using MONGODB_URI in backend/.env. Use the same shared database name and your assigned URI in that file (see step 3). Compass does not need to remain open while the app runs.

### Shared database rules
- Never commit the connection URI or credentials to GitHub, or paste them into public chats or screenshots.
- Do not create separate development databases, rename/drop collections, delete teammates' records, or change indexes manually without team agreement.
- Use unique, clearly identifiable test emails and test records. Coordinate schema changes with the feature owner.
- Automated tests that create/drop databases must use a separately authorized test-only database server/cluster, not the shared development connection. If unavailable, run the default tests and report skipped integration tests.

Official guide: [Connect using Compass](https://www.mongodb.com/docs/compass/connect/).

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
MONGODB_URI=YOUR_ASSIGNED_SHARED_MONGODB_URI
JWT_SECRET=YOUR_GENERATED_SECRET
CLIENT_ORIGINS=http://localhost:5173,http://localhost:5174
NODE_ENV=development
```
JWT_SECRET is the output of running in your cmd `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
JWT_SECRET must contain at least 32 characters. Both frontend .env files:
```dotenv
VITE_API_URL=http://localhost:5000/api
```
Never place secrets in VITE variables or commit .env. Keep .env.example updated with placeholders only.

## 4. Initialize database (foundation or designated maintainer only)

With the shared Atlas URI configured in backend/.env, run from the repository root:

```bash
npm run db:init
```

The command creates all eight collections and their indexes without deleting documents or dropping indexes. It refuses production and checks the database name (default ticketing); if the team uses a different agreed name, set DB_INIT_DATABASE in backend/.env. Review the selected database and existing data first. If an index fails due to duplicates or conflicting definitions, stop and coordinate; do not delete records to force it. Refresh Compass to see the collections. Other teammates do not need to initialize again.

This initializes Mongoose-backed collections and indexes, not MongoDB server-side JSON Schema validators. Do not bypass the backend by manually inserting data.

## 5. Run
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

## 6. Smoke tests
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
Do not set TEST_MONGODB_URI to the shared development database URI. Database integration tests require TEST_MONGODB_URI pointing to a dedicated test server/cluster with permission to create/drop a temporary database. PowerShell: set $env:TEST_MONGODB_URI to that URI before npm test; remove it afterward using Remove-Item Env:TEST_MONGODB_URI. Never use production. Check skipped tests separately.

## Troubleshooting
| Symptom | Check |
|---|---|
| npm not found | Install Node and reopen terminal |
| PowerShell npm.ps1 blocked | Use npm.cmd or Command Prompt |
| MongoDB connection refused | Check that backend/.env uses the provided shared Atlas URI, not the example localhost URI |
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
Read [CONTRIBUTING.md](CONTRIBUTING.md) and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) before coding. Pull main, create a feature branch and open a PR. See [integration contract](../docs/integration.md), [API specification](../docs/openapi.json), [database diagram](../docs/database-schema.md), [proposed team schema](../docs/proposed-team-schema.md), [deployment](../docs/deployment.md), [contributions](../docs/contributions.md) and [discussion guide](../docs/discussion.md).

foundation implements accounts and shared setup. Other modules, final integration and public deployment must be completed and verified by the team. Every contributor must understand their own code.

References: [Compass connection guide](https://www.mongodb.com/docs/compass/connect/), [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces), [Vite env](https://vite.dev/guide/env-and-mode).
