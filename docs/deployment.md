# Docker and Railway deployment

Eventline serves both React portals and its Express API from one Docker image. MongoDB must support replica-set transactions. No credentials are baked into the image.

| Resource | Path |
|---|---|
| Attendee portal | / |
| Organizer portal | /organizer/ |
| API | /api |
| Swagger | /api/docs |
| Health | /api/health |

## Local Docker development
Create a root .env with a randomly generated JWT_SECRET of at least 32 characters (for example generated with openssl rand -hex 32). Optionally set GEMINI_API_KEY. Run docker compose up --build and open http://localhost:5000. Compose starts a private single-node MongoDB replica set with a named volume. This database is intended only for local development, has no exposed host port, and is not a production database.

## Railway
1. Create a Railway project and deploy this GitHub repository from the desired branch. Keep the root directory at the repository root. Railway detects the root Dockerfile; railway.json configures the health check.
2. Provision an authenticated, transaction-capable MongoDB replica set (such as MongoDB Atlas). Configure restricted database credentials and appropriate network access. A standalone MongoDB instance does not support all ticketing operations.
3. Set MONGODB_URI, JWT_SECRET (at least 32 random characters) and TRUST_PROXY=1 on the service. Configure optional GEMINI_API_KEY and GEMINI_MODEL server-side. Leave CLIENT_ORIGINS empty for this single-origin deployment unless additional trusted frontends are intentionally hosted elsewhere.
4. Generate a public HTTPS domain and wait for a healthy deployment. Request /api/health and verify both portals, roles, event publishing, bookings and QR flow before sharing the domain.
5. Enable automatic deployment from the main branch once reviewed. Review the Railway and database provider pricing before starting paid resources.

Do not commit environment files, tokens or database credentials. The previous Render configuration remains available for teams that choose separate hosting.

Railway docs: https://docs.railway.com/builds/dockerfiles
Docker docs: https://docs.docker.com/compose/
