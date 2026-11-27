# Proposed team schema — NOT implemented outside S1

```mermaid
erDiagram
 USER ||--o{ EVENT : organizes
 EVENT ||--o{ TICKET_TYPE : defines
 USER ||--o{ BOOKING : places
 EVENT ||--o{ BOOKING : receives
 BOOKING ||--o{ TICKET : contains
 TICKET_TYPE ||--o{ TICKET : categorizes
 USER ||--o{ COMMENT : writes
 EVENT ||--o{ COMMENT : receives
 USER ||--o{ RATING : writes
 EVENT ||--o{ RATING : receives
 USER ||--o{ FLAG : reports
 USER ||--o{ FLAG : receives
```
These relationships are proposals only; S2–S5 must confirm schema names, cardinalities and fields. Capacity, cancellation, ratings and flagging rules remain team decisions. Each owner adds a Mermaid fragment to schema-modules and an OpenAPI fragment to modules. Run npm run docs:merge. Do not duplicate entity declarations or component names.
