# Database schema (implemented modules)

```mermaid
erDiagram
USER {
  ObjectId _id PK
  string name
  string email UK
  string passwordHash
  string role
  date createdAt
  date updatedAt
 }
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
