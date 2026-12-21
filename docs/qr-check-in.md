# QR-code check-in bonus (O6)

## Scope and contract

- Attendee: display a scannable QR for each valid ticket on a confirmed booking in My bookings.
- Organizer: use a camera or choose a QR image to check in a ticket for the currently selected event. Keep manual code entry.
- Payload: the existing 64-character hexadecimal Ticket.code, without a URL or other personal information. Generate and decode on-device; never send the QR image or camera stream to the API.
- Use the existing POST /api/event-engagement/organizer/events/:eventId/check-in with { "code": "..." }. The same authenticated endpoint enforces event ownership, published status, time window, confirmed booking, valid ticket, and atomic single-use check-in. No new API, schema, collection, environment secret or data migration.
- Dependencies approved for this feature: qrcode (attendee generator) and qr-scanner (organizer camera/image reader). Camera permission and HTTPS (or localhost) are required for the camera; image and manual input are alternatives.
- Preserve the purple/white visual design, page navigation, and all existing attendance/report behavior.

## Acceptance scenarios (Given / When / Then)

| Given | When | Then |
|---|---|---|
| Attendee owns a confirmed booking with valid tickets | Opens a ticket's QR | A QR encodes that ticket's exact code, with a quiet zone and manual code still visible |
| A used or cancelled ticket | Attendee opens bookings | The scan-ready QR action is absent and status remains visible |
| Organizer owns a published event within check-in window | Scans a valid QR using camera or image | Same endpoint returns success and ticket becomes used |
| QR contains text other than a 64-character hex ticket code | Organizer scans | Useful error, no check-in request and retry remains possible |
| QR references a different event or an already-used/cancelled ticket | Organizer scans | Existing backend rejects it; no second check-in |
| Camera unavailable, denied, closed or user changes event | Organizer tries/finishes scanning | Camera released when closed; image or manual entry remains available |
| Camera decodes the same QR several times | Organizer scans | At most one submission per scan session; backend remains the authority |
| Attendee or unauthorized organizer attempts check-in | Calls same endpoint | Existing role and ownership checks deny access |

## How to exercise

1. Sign in to both portals using different accounts. Publish an event with ticket capacity and create a booking.
2. In the attendee portal open My bookings, then Show QR code for a valid ticket. The code and QR refer to the same ticket.
3. During that event's configured check-in window, open the organizer's Check-in page and select the event.
4. Choose Start QR scanner, grant camera permission and point at the QR; alternatively choose a QR image. A valid scan automatically submits one check-in. Verify the confirmation and that a second scan fails. Manual entry is still available.
5. Reload My bookings; verify the used ticket no longer offers a QR. Exercise cancellation, wrong-event, invalid QR, camera stop/permission denial and responsive widths 360, 740, 1024 and 1440 px.

Use a dedicated isolated MongoDB replica set for integration/browser checks, never the team's shared development database.

## Original QR branch verification results

The following results were recorded before integration with the renamed feature paths; merged-branch CI must verify the combined implementation.

- PASS — clean dependency installation and pinned QR workspace dependencies; existing package versions unchanged.
- PASS — `npm test` with isolated MongoDB 7.0.14 replica set: 34 passed, 0 failed, 0 skipped (includes 2 QR input tests and existing concurrent booking/check-in tests).
- PASS — `npm run build`: both Vite portals, including the local QR scanner worker.
- PASS — `npm run docs:merge`: source OpenAPI module regenerated successfully; no database schema changes.
- PASS — `node scripts/browser-smoke.mjs`: real Express API, isolated MongoDB, Chromium. Tests covered attendee-generated QR PNG decoded by organizer image scanner, invalid QR, successful check-in, duplicate QR/manual rejection, used/cancelled QR suppression, fake-camera start/stop and media track release, existing account/event/booking/feedback flows, and responsive widths 360/740/1024/1440.
- NOT RUN — physical camera scan in different devices/browsers and explicit permission denial on a real device. On-device verification remains recommended; image and manual alternatives are implemented.
- NOT RUN — peer PR review/public deployment. Public deployment remains with the team.

No shared Atlas connection, real account or payment data was used. Tests ran with Node.js 24 in the available environment; project setup recommends Node.js 22 LTS.
