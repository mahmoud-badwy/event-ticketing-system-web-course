# Discussion preparation
1. Why two React applications but one API? Roles have different workflows; shared backend avoids inconsistent users.
2. Why hash with bcrypt? Passwords are never stored in plaintext; bcrypt uses a salt and configurable cost (12).
3. JWT: signed claims contain user ID and role, not password. Signature, issuer, audience and expiry are verified. The middleware loads the user and confirms the role.
4. 401 vs 403: invalid/missing authentication vs authenticated user with insufficient role.
5. Why unique email index? Concurrent signups cannot create duplicate accounts; duplicate-key errors become HTTP 409.
6. CORS is a browser policy, not authorization. Server routes still check identity and resource ownership.
7. sessionStorage is a simple coursework choice; XSS can steal tokens. HTTPS, strict CSP and HttpOnly cookie sessions with CSRF protection are possible production improvements. Logout here is client-side only.
8. Explain request flow: React form -> shared fetch client -> Express route -> controller -> validation -> Mongoose/bcrypt -> JWT -> protected route.
9. Explain how the team merges schema fragments and OpenAPI paths. Do not claim unimplemented features.
