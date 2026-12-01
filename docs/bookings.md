# bookings — Booking and capacity (A5, A6, O5)

## What was built

| Requirement | Backend | Frontend |
|---|---|---|
| A5 Book tickets, simulated checkout | `GET /bookings/events/:eventId/checkout`, `POST /bookings` | Attendee `/events/:eventId/book` |
| A6 View and cancel bookings | `GET /bookings/mine`, `POST /bookings/:bookingId/cancel` | Attendee `/bookings` |
| O5 Bookings and attendee list | `GET /bookings/organizer/events`, `GET /bookings/organizer/events/:eventId` | Organizer `/bookings` and `/events/:eventId/bookings` |
| Capacity rule | Atomic conditional update inside a transaction | Sold-out types disabled; server message shown on 409 |

No model was changed: the existing `Booking`, `Ticket`, `TicketType` and `Event` models are reused. No shared file was changed except the two `main.jsx` entry points, `backend/src/app.js` (one mount line) and the CI browser test. Lists (`/bookings/mine`, both organizer lists) are paginated with the team's `parsePagination` (`?page=&limit=`, default 1/20, max 100) and return `pagination: { page, limit, hasMore }` like event management and event engagement.

## User stories and acceptance scenarios (Given / When / Then)

**A5** — As an attendee, I want to choose tickets and confirm a simulated checkout, so that I get tickets for an event.
**A6** — As an attendee, I want to see and cancel my bookings, so that I can manage my plans.
**O5** — As an organizer, I want to see the bookings and attendee list of my event, so that I know who is coming.

| # | Given | When | Then | Covered by |
|---|---|---|---|---|
| 1 | A published future event with 10 General and 2 VIP | Attendee books 2 General + 1 VIP | 201, 3 tickets, total EGP 700, stock 8 and 1 | Test |
| 2 | Booking 1 was created | The same request is sent again with the same key | 200, same booking, no new tickets | Test |
| 3 | Booking 1 was created | The same key is sent with different items | 409 | Test |
| 4 | 1 VIP left | Attendee asks for 1 General + 2 VIP | 409, nothing saved (General still 8) | Test |
| 5 | A type with 3 tickets | 10 requests for 1 ticket arrive at the same time | Exactly 3 x 201 and 7 x 409; remaining 0; 3 tickets | Test |
| 6 | Quantity 0 or an invalid key | Attendee books | 400 | Test |
| 7 | Not logged in / logged in as organizer | Calls booking routes | 401 / 403 | Test |
| 8 | Event is draft (not published) | Attendee books | 409 | Test |
| 9 | Alice owns a booking | Bob cancels it | 404, nothing changes | Test |
| 10 | Confirmed booking before the event | Owner cancels, then cancels again | 200 then 409; stock restored exactly once | Test |
| 11 | A ticket in the booking was used | Owner cancels | 409, booking stays confirmed | Test |
| 12 | Event owned by organizer A | Organizer B or an attendee opens its attendee list | 403 | Test |
| 13 | Event with bookings | Owner opens attendee list | 200, names/emails/counts, no ticket codes | Test |
| 14 | Pages at 360, 740, 1024, 1440 px | Open checkout, My bookings, organizer pages | No horizontal overflow; loading, empty, error, success states shown | CI browser test |
| 15 | Alice has 2+ bookings | She asks for `?limit=1` / `?limit=0` | 1 booking with `hasMore: true` / 400 | Test |
| 16 | A booked, published event management event | The organizer cancels the event (event management) | Booking cancelled, stock restored; new booking gets 409 | Test |

## Files

| File | Purpose |
|---|---|
| `backend/src/routes/bookings.js` | URLs, login and role checks |
| `backend/src/controllers/bookings.js` | Input validation, ownership checks, response shapes, read-only lists |
| `backend/src/services/bookings.js` | The two transactions: create booking and cancel booking |
| `backend/test/bookings.test.js` | API tests including 10 simultaneous buyers for 3 tickets; events are created through event management's real API |
| `attendee-app/src/features/bookings/pages/` | `BookEvent.jsx` (checkout), `MyBookings.jsx` |
| `organizer-app/src/features/bookings/pages/` | `OrganizerBookings.jsx`, `EventBookings.jsx` |
| `shared/bookings/` | `BookingsPage.jsx` (uses the team's `DashboardLayout`, plus a Previous/Next pager), `bookings.css`, `format.js` (money and dates) |
| `attendee-app/src/main.jsx`, `organizer-app/src/main.jsx` | Register the bookings pages and navigation links next to event management and event engagement |
| `scripts/browser-smoke.mjs` | Added an bookings browser check (checkout, My bookings, cancel, attendee list) to the CI browser test |
| `docs/modules/bookings.json` | Swagger documentation for the six endpoints |

## Request flow (booking)

React checkout page → `useAuth().request('POST /bookings')` → `authenticate` + `requireRole('attendee')` → controller validates input → service runs the transaction → 201 with booking and tickets.

## The capacity rule — how to explain it

The wrong way is "read remaining, check it, then write remaining − quantity". Two requests can both read "1 left" and both write, selling 2 tickets.

What we do is one database operation that checks and decreases together:

```js
TicketType.findOneAndUpdate(
  { _id: ticketTypeId, eventId, remainingQuantity: { $gte: quantity } },  // condition
  { $inc: { remainingQuantity: -quantity } },                              // change
  { session }
)
```

MongoDB applies one update to a document at a time. If two people want the last ticket, the first update matches and sets it to 0; the second no longer matches `remainingQuantity >= 1`, returns `null`, and we answer 409 "Not enough tickets left".

This runs inside a **transaction** together with creating the Booking and the Ticket documents. If anything fails (for example VIP is sold out after General was already decreased), the whole transaction is rolled back, so there are no half-finished bookings. The test books 2 types where the second is sold out and checks the first did not change.

The event is also updated in the same transaction (`inventoryVersion + 1`, only if the event is `published` and in the future). This blocks booking a draft, cancelled or past event, and makes bookings and cancellations of the same event wait for each other.

## Retry safety (idempotencyKey)

The checkout page creates a random key once (`crypto.randomUUID()`). If the network fails and the user clicks again, the same key is sent. The server finds the earlier booking with that key and returns it (200) instead of creating another one. A unique index `{ attendeeId, idempotencyKey }` guarantees this even if both requests arrive together. Reusing a key for a different request returns 409 (checked with `requestHash`, a SHA-256 fingerprint of the event and items).

## Cancellation (A6)

Team rule from the proposed schema: whole booking only, before the event starts, and only if no ticket was used.
The booking update has the filter `{ status: 'confirmed' }`, so it can succeed only once. A second cancel request matches nothing and gets 409, so seats are never returned to stock twice.

## Security

- Every route requires login and the correct role (401 / 403).
- Attendees only see and cancel their own bookings (`attendeeId: req.user._id` in every query; another person's booking returns 404).
- Organizers only see bookings of events they own (403 otherwise).
- Ticket codes are shown only to the ticket owner, never in the organizer list.
- The server computes prices and totals; the client only sends ticket type IDs and quantities.

## Decisions that need team agreement (from the "PDF gaps" list)

- **Capacity per ticket type** (event capacity = sum of types), as in the proposed schema.
- **Cancelling a booking returns tickets to capacity** — yes, exactly once.
- **Event cancellation by the organizer (event management, O4):** event management already cancels the event's confirmed bookings and restores stock; a test confirms this works with bookings bookings, and that booking a cancelled event returns 409.
- **Check-in (event engagement, O6):** event engagement locks Event → Booking (`stateVersion`) → Ticket. bookings cancellation uses the same order (Event guard, then the Booking update, then Tickets), so check-in and cancellation cannot both succeed.
- **Limits:** at most 10 ticket types and 10 tickets per type per booking.

## Dependencies on other students

- event management (merged): events must be published with at least one ticket type to be bookable.
- Discovery (merged): the event detail page links to `/events/:eventId/book` in the attendee app.
- Optional: event management's Manage event page can link to `/events/:eventId/bookings` in the organizer app.

## How to test

```bash
npm ci
npm test           # DB tests are skipped unless TEST_MONGODB_URI is set (CI sets it)
npm run build
npm run docs:merge
node scripts/browser-smoke.mjs   # needs TEST_MONGODB_URI and Playwright (CI does this)
```

The database test needs `TEST_MONGODB_URI` pointing to a **test** replica set (transactions require a replica set; never the shared development database).
