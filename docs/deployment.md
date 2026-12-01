# Deployment (bonus, pending)
Suggested: MongoDB Atlas + Render API + two Render static sites. Review pricing before creating resources. Push this root to the team GitHub repository. Create Atlas database credentials with access only to the application database; configure the provider network access for the API host. Keep the connection string secret. Create Render services using render.yaml or equivalent manual settings. Set MONGODB_URI and JWT_SECRET on the API only; CLIENT_ORIGINS must list both exact HTTPS frontend origins (comma-separated, no trailing slash). Set VITE_API_URL to the API HTTPS URL followed by /api for both static apps and rebuild. Confirm the SPA rewrite for /login and /dashboard. Verify signup, login, cross-role rejection, reload, signout and /api/health from another device. Update this table only after verifying real URLs.

| Resource | URL |
|---|---|
| API | Pending |
| Organizer | Pending |
| Attendee | Pending |
| Swagger | Pending |

Never publish the Atlas connection string or JWT secret. Local MongoDB is for development only. Full project bonus requires event features integration and public access.
