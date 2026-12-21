# Contributions (fill in actual names and commits)
| Student | Scope | Status |
|---|---|---|
| S1 | MERN setup, O1, A1, auth, docs merge tooling, deployment setup | S1 source supplied; live deployment and final integration pending |
| S2 | O2 O3 O4: organizer event API (/api/events: create, list/get own, edit, publish, cancel with booking release) and ticket types (add/edit/delete); validation, transactions, tests, organizer pages (My events, Create event, Manage event), docs/modules/events.json | Implemented on feature/s2-event-management; awaiting PR review. DB integration test needs a dedicated test database |
| S3 | A2 A3 A4 A8: attendee discovery API (/api/attendee/events: list upcoming events with search, category and date filters, categories, event details) and comments (list, add); validation, tests, attendee pages (Browse events with filters, event details, comments), docs/modules/discovery.json. AI summary implemented in S1 review follow-up using Gemini | Implemented on feature/s3-discovery-comments; awaiting PR review. DB integration test runs in CI |
| S4 | A5 booking with simulated checkout, A6 view/cancel bookings, O5 organizer bookings and attendee list, concurrency-safe capacity rule; /api/bookings, tests, pages, CI browser check, docs/modules/bookings.json (see [S4 notes](bookings.md)) | Implemented on feature/s4-bookings; awaiting PR review |
| S5 | O6 O7 A7 A9, manual check-in, ratings and private reports; QR generation and camera/image check-in follow-up | Implemented in source; verification pending |
Record real names and commit links after review; do not claim other members' work.

S1 review follow-up on S2: shared dashboard/navigation, bounded listing, safe inventory rollback and additional tests; runtime verification pending.

S1 review follow-up on S5: shared layout, route integration, per-attendee no-show eligibility, pagination and expanded cancellation-invariant tests; runtime verification pending.

S1 review follow-up on S4: hardened idempotency, cancellation invariants and combined discovery/booking/check-in browser tests; final CI pending.

S5 QR follow-up: attendee QR display for valid tickets, organizer camera/image QR decoding plus manual fallback, unchanged check-in API, input tests and browser regression scenarios. See [QR check-in notes](qr-check-in.md).
