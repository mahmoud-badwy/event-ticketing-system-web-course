# Eventline — Event Ticketing System

Eventline is a university Web Development (Fall 2026) project based on Project Idea 2: Event Ticketing Platform. It connects event organizers with attendees through two independent web applications powered by a shared MERN backend.

## Project overview

Organizers create and manage events, define ticket types and quantities, view bookings and check attendees in. Attendees discover events, reserve tickets using simulated checkout, manage bookings, rate events and leave comments. The platform includes AI-powered comment summaries, a flagging system and QR-code check-in (camera, local QR image or manual ticket code).

## Features and responsibilities

| Area | Module | Scope |
|---|---|---|
| foundation | Foundation and accounts | Organizer/attendee registration and login, shared authentication, project setup, deployment and documentation integration |
| event management | Event management | Create, edit and cancel events; define ticket types |
| discovery | Discovery and comments | Browse, search and filter events; comments and AI summaries |
| bookings | Booking and capacity | Simulated checkout, booking cancellation, attendee lists and concurrency-safe capacity |
| event engagement | Check-in and feedback | Ticket check-in, ratings, flags and QR-code bonus |

All five feature areas and all eight shared Mongoose models are implemented. Public deployment and final integration are not claimed as complete.

## Architecture and technologies

- **Frontend:** React, Vite, React Router, shared CSS.
- **Backend:** Node.js, Express, REST API.
- **Database:** MongoDB Atlas, Mongoose; one shared development database.
- **Authentication:** JWT, bcrypt password hashing and role-based access.
- **API documentation:** Swagger / OpenAPI.
- **Development:** npm workspaces, Git and GitHub. No Docker required.

```mermaid
flowchart TD
    O[Organizer React app] --> A[Express REST API]
    T[Attendee React app] --> A
    A --> M[(MongoDB Atlas)]
```

## Repository structure

```text
event-ticketing-system-web-course/
├── README.md
├── development guide/
│   ├── README.md
│   ├── CONTRIBUTING.md
│   ├── DESIGN_SYSTEM.md
│   └── FEATURE_DEVELOPMENT.md
├── backend/
├── organizer-app/
├── attendee-app/
├── shared/
├── docs/
├── scripts/
├── render.yaml
└── package.json
```

## Development guides

| Guide | Description |
|---|---|
| [Setup and running](development%20guide/README.md) | Requirements, shared MongoDB/Compass connection, environment setup, running and testing |
| [Contribution guide](development%20guide/CONTRIBUTING.md) | Feature development, Git workflow, API conventions, security and testing rules |
| [Design system](development%20guide/DESIGN_SYSTEM.md) | Color palette, typography, reusable UI patterns, responsiveness and accessibility |
| [Feature development and acceptance](development%20guide/FEATURE_DEVELOPMENT.md) | Required architecture, UI, AI coding rules, testing gates and PR acceptance checklist |

Start with the setup guide before running the project. Obtain database credentials privately from the project maintainer; never commit secrets.

## Local application URLs

| Service | URL |
|---|---|
| Organizer portal | http://localhost:5173 |
| Attendee portal | http://localhost:5174 |
| API health | http://localhost:5000/api/health |
| Swagger | http://localhost:5000/api/docs |

## Technical documentation

- [API specification](docs/openapi.json)
- [Implemented database model diagram](docs/database-schema.md)
- [Full database design (all features; lifecycle rules proposed)](docs/proposed-team-schema.md)
- [Integration contract](docs/integration.md)
- [QR check-in bonus](docs/qr-check-in.md)
- [Deployment guide](docs/deployment.md)
- [Team contributions](docs/contributions.md)
- [Discussion preparation](docs/discussion.md)

## Project constraints

Real payments are out of scope. Ticket sales must never exceed organizer-defined capacity, including simultaneous booking requests. Both portals must share a consistent visual identity and enforce authorization on the backend. Each contributor must understand and document their own implementation.
