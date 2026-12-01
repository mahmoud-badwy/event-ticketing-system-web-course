# Eventline — Full database design (all features)

Status: proposed implementation contract for team review. All eight Mongoose models are implemented; feature controllers and transactional lifecycle operations remain to be implemented. This document is the complete target design, not a claim that the shared Atlas database has been migrated. The generated [implemented schema](database-schema.md) remains separate.

## Collections and relationships

```mermaid
erDiagram
 USER ||--o{ EVENT : organizes
 EVENT ||--o{ TICKET_TYPE : defines
 USER ||--o{ BOOKING : places
 EVENT ||--o{ BOOKING : receives
 BOOKING ||--|{ TICKET : contains
 TICKET_TYPE ||--o{ TICKET : categorizes
 USER ||--o{ COMMENT : writes
 EVENT ||--o{ COMMENT : receives
 USER ||--o{ RATING : submits
 EVENT ||--o{ RATING : receives
 USER ||--o{ FLAG : reports
 USER ||--o{ FLAG : receives
 EVENT ||--o{ FLAG : concerns
 BOOKING o|--o{ FLAG : evidences
 USER {
  ObjectId _id PK
  string name
  string email UK
  string passwordHash
  string role
  date createdAt
  date updatedAt
 }
 EVENT {
  ObjectId _id PK
  ObjectId organizerId FK
  string title
  string description
  string category
  date startsAt
  string venue
  string imageUrl
  string status
  date cancelledAt
  string cancellationReason
  int inventoryVersion
  date createdAt
  date updatedAt
 }
 TICKET_TYPE {
  ObjectId _id PK
  ObjectId eventId FK
  string name
  int priceMinor
  int capacity
  int remainingQuantity
  date createdAt
  date updatedAt
 }
 BOOKING {
  ObjectId _id PK
  ObjectId attendeeId FK
  ObjectId eventId FK
  int stateVersion
  string idempotencyKey
  string requestHash
  array items
  int totalMinor
  string currency
  string status
  date cancelledAt
  date createdAt
  date updatedAt
 }
 TICKET {
  ObjectId _id PK
  ObjectId bookingId FK
  ObjectId ticketTypeId FK
  string code UK
  string status
  date checkedInAt
  ObjectId checkedInBy FK
  date createdAt
  date updatedAt
 }
 COMMENT {
  ObjectId _id PK
  ObjectId eventId FK
  ObjectId authorId FK
  string text
  date createdAt
  date updatedAt
 }
 RATING {
  ObjectId _id PK
  ObjectId eventId FK
  ObjectId attendeeId FK
  int score
  date createdAt
  date updatedAt
 }
 FLAG {
  ObjectId _id PK
  ObjectId eventId FK
  ObjectId reporterId FK
  ObjectId targetId FK
  ObjectId bookingId FK
  string reason
  string details
  date createdAt
  date updatedAt
 }
```

All IDs are MongoDB ObjectIds; FK means application-enforced reference, not a relational database constraint. All models use timestamps:true; dates are UTC. Collection names shown below are explicit target names. Integer money uses EGP piastres (100 per pound), not floating point. All numeric counts and prices must be nonnegative safe integers. Avoid hard deletes of referenced entities.

## Field dictionary

R = required, O = optional/nullable. _id, createdAt, updatedAt are generated for every collection. Mongoose may also maintain __v internally.

### users — foundation (existing model User.js)
| Field | Type | Rules |
|---|---|---|
| name | String R | trim, max 80 |
| email | String R | trim, lowercase, globally unique |
| passwordHash | String R | bcrypt hash, select:false, never serialize |
| role | String R | organizer or attendee; immutable |
Index: unique email. Preserve existing authentication contract.

### events — event management
| Field | Type | Rules |
|---|---|---|
| organizerId | ObjectId R | User with organizer role, immutable, from authenticated user |
| title | String R | trim, 1–150 characters |
| description | String R | trim, max 5000 |
| category | String R | normalized agreed category slug, max 60 |
| startsAt | Date R | future on creation, UTC |
| venue | String R | max 250 |
| imageUrl | String R | validated uploaded image URL; store binary outside document |
| status | String R | draft, published, cancelled; default draft |
| inventoryVersion | Number R | internal nonnegative integer, default 0; transactional guard |
| cancelledAt | Date O | set on cancellation |
| cancellationReason | String O | max 500 |
Indexes: {organizerId:1, startsAt:-1}; {status:1, startsAt:1}; {status:1, category:1, startsAt:1}; text {title:"text", description:"text", venue:"text"}. Only published upcoming events appear in discovery. Publish requires at least one ticket type. No booking on cancelled/draft/past events. Restrict material changes after sales; coordinate with bookings. Cancelled events are retained for reports/history.

### tickettypes — event management; capacity protocol jointly with bookings
| Field | Type | Rules |
|---|---|---|
| eventId | ObjectId R | Event, immutable |
| name | String R | trim, max 60; case-insensitive unique index (English collation strength 2) |
| priceMinor | Number R | integer >= 0, EGP piastres |
| capacity | Number R | integer >= 1 |
| remainingQuantity | Number R | integer 0..capacity; initially capacity |
Indexes: unique {eventId:1,name:1}; eventId covered by prefix. Capacity per type; event capacity is sum of types. Inventory updates only through transactional domain operations; no independent client editing of remainingQuantity. When changing capacity, maintain allocated = capacity - remainingQuantity, and reject new capacity below allocated. Retain types referenced by bookings.

### comments — discovery
| Field | Type | Rules |
|---|---|---|
| eventId | ObjectId R | existing visible Event |
| authorId | ObjectId R | authenticated attendee |
| text | String R | trim, 1–2000 chars, plain text |
Indexes: {eventId:1, createdAt:-1}; {authorId:1, createdAt:-1}. AI summary generated on request from comments; no collection required. Bound input size, protect API key server-side, treat comment text as untrusted data.

### bookings — bookings
| Field | Type | Rules |
|---|---|---|
| attendeeId | ObjectId R | authenticated attendee, immutable |
| eventId | ObjectId R | published Event, immutable |
| stateVersion | Number R | internal nonnegative integer, default 0; transactional guard |
| idempotencyKey | String R | client-generated request ID, max 128 |
| requestHash | String R | 64-character lowercase SHA-256 hex hash of canonical event and type/quantity request; detects mismatched retry |
| items | Array R | embedded snapshots: ticketTypeId ObjectId, name String, quantity positive integer, unitPriceMinor nonnegative integer; unique type IDs; nonempty |
| totalMinor | Number R | computed by server from snapshots, safe integer |
| currency | String R | EGP, default EGP |
| status | String R | confirmed or cancelled; default confirmed after simulated checkout |
| cancelledAt | Date O | set only once when cancelled |
Indexes: unique {attendeeId:1,idempotencyKey:1}; {attendeeId:1,createdAt:-1}; {eventId:1,status:1,createdAt:-1}. No real payment, card or payment gateway fields. Snapshot prices at confirmation. A booking belongs to one event and may contain multiple ticket types. Every requested quantity produces that many individual tickets. Request retries with identical payload return original booking; mismatched payload returns 409. Limit items/quantity per request for bounded transactions.

### tickets — bookings + event engagement
| Field | Type | Rules |
|---|---|---|
| bookingId | ObjectId R | confirmed Booking, immutable |
| ticketTypeId | ObjectId R | TicketType from same event, immutable |
| code | String R | 64-character lowercase random hex code, immutable; QR payload |
| status | String R | valid, used, cancelled; default valid |
| checkedInAt | Date O | set when used |
| checkedInBy | ObjectId O | organizer who owns event |
Indexes: unique code; {bookingId:1,status:1}; {ticketTypeId:1,status:1}. Event and attendee derived through booking; do not duplicate IDs unnecessarily. Never expose other attendees' ticket codes. QR is optional UI feature; code supports manual check-in too.

### ratings — event engagement
| Field | Type | Rules |
|---|---|---|
| eventId | ObjectId R | existing Event |
| attendeeId | ObjectId R | authenticated attendee with used ticket for event |
| score | Number R | integer 1–5 |
Indexes: unique {eventId:1,attendeeId:1}; {attendeeId:1,createdAt:-1}. One rating per attendee/event; update existing rating instead of duplicates. Derive average/count using aggregation. Do not persist redundant average initially.

### flags — event engagement
| Field | Type | Rules |
|---|---|---|
| eventId | ObjectId R | relevant Event |
| reporterId | ObjectId R | authenticated User |
| targetId | ObjectId R | opposite-role User; not reporter |
| bookingId | ObjectId O | required for no_show, optional evidence otherwise |
| reason | String R | no_show, cancelled_without_notice, misrepresentation |
| details | String O | max 1000 chars |
Indexes: unique {eventId:1,reporterId:1,targetId:1,reason:1}; {targetId:1,createdAt:-1}. For attendee reporting organizer, target must own event; require relevant booking. For organizer reporting no-show, verify event ownership, booking attendee, confirmed booking and no used ticket after agreed event completion/check-in cutoff. No automatic bans; reports retained privately; no-show cutoff and notice policy need team agreement. Since the PDF gives event date/time but not end time, agree on an end/check-in cutoff before enabling no-show flags (add endsAt if needed).

## Critical concurrency and lifecycle rules

Booking confirmation must run in a MongoDB transaction (Atlas supports replica-set transactions). Validate role, event state and all requested types. Use a guarded write on the event inside the transaction to serialize with cancellation/publishing changes (e.g. increment an internal inventoryVersion field; add this field to Event, default 0, nonnegative integer). Then for each ticket type, in deterministic ID order:

```js
const result = await TicketType.updateOne(
  { _id: typeId, eventId, remainingQuantity: { $gte: quantity } },
  { $inc: { remainingQuantity: -quantity } },
  { session }
);
if (result.modifiedCount !== 1) throw new HttpError(409, 'Not enough tickets');
```

Read price/name snapshots in the same transaction, insert Booking and individual Ticket documents with the same session. Commit all or none. Use withTransaction retry semantics; handle duplicate idempotency index conflicts by reading the committed booking and checking requestHash. Never send external side effects inside a retryable transaction. Never implement capacity as read-then-unconditional-write.

Cancellation: proposed policy allows attendee cancellation before event start and only if no ticket has been used; cancel entire booking atomically. Within transaction, use guarded Event write and confirmed-to-cancelled booking transition, change valid tickets to cancelled, restore quantities exactly once. Guard check-in and cancellation via shared booking write (e.g. internal stateVersion on Booking, default 0, increment with check-in; add to model). Organizer event cancellation transitions Event to cancelled and cancels confirmed bookings/restores inventory in a coordinated transaction for bounded course workloads; for larger events use a designed resumable workflow, block all new booking/check-in immediately, and never claim partial cancellation is complete. Agree whether used tickets can coexist with event cancellation; proposed reject cancellation after start or any used ticket. Keep historical snapshots.

Check-in: verify authenticated organizer owns event, event published, booking confirmed, ticket valid and agreed time window. In one transaction guard Event and Booking state and update ticket with filter { _id, status:'valid' }; set used, checkedInAt, checkedInBy; reject repeat scan (409). Use consistent lock order Event → Booking → TicketType/Ticket as applicable. A used ticket cannot be cancelled under proposed policy.

Invariant: for each type, remainingQuantity + count(valid or used tickets) = capacity. Test concurrent booking, cancellation retry, competing check-in/cancel and event cancellation/booking. Reconcile inventory using aggregation for diagnostics, never blindly overwrite.

## Team decisions to approve

- Per-type capacity; EGP minor-unit money; draft/published/cancelled events.
- Full booking cancellation before start, no cancellation after ticket use; restore capacity once.
- Rating eligibility: used ticket, 1–5, one per event.
- Flags are reports, not automatic penalties; settle notice/no-show timing and event end time.
- Search/filter: text search, category and UTC date range; category vocabulary agreed by event management/discovery.
- Image storage provider and AI provider/model are still open; no real payment gateway.

## Implementation and documentation
The shared model foundation is implemented. Each owner implements controller validations, transactional domain operations and feature tests; document validation does not enforce cross-collection rules or query updates. Do not create collections manually in the shared DB or change indexes without coordination. The model fragments are now included; maintain them as models evolve and run npm run docs:merge. Keep this full design synchronized with actual models. See [contribution rules](../development%20guide/CONTRIBUTING.md).

References: [Mongoose schemas](https://mongoosejs.com/docs/guide.html), [MongoDB atomic writes](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/), [transactions](https://www.mongodb.com/docs/manual/core/transactions/), [unique indexes](https://www.mongodb.com/docs/manual/core/index-unique/).
