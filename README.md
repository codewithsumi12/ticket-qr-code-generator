# Ticket QR Code Generator Worker

Internal tool that automates ticket QR code generation for event staff, replacing the manual process.

## Features

- Create a ticket (event, attendee, email, type, seat) and instantly generate a scannable QR code
- Download the QR code as a PNG
- Search and delete generated tickets; tickets persist in localStorage
- Friendly empty state and a visible loading indicator for slow networks
- Inline validation with highlighted fields and clear error messages
- Keyboard-accessible controls with labels, focus outlines and ARIA attributes
- All text inputs are sanitized before being stored in state (XSS protection)
- Analytics events are logged to the console on primary actions

## Tech Stack

- React + Vite
- `qrcode` library for QR generation
- Plain CSS, monochromatic corporate design (16px/32px spacing scale)

## Run Locally

```bash
npm install
npm run dev
```

## Database

Tickets are stored in Cloudflare D1 (SQLite) through Pages Functions in
`functions/api/`. The QR code links to a verification page showing the
ticket details; the attendee email is kept inside the QR payload for
verification only and is not printed on the ticket.

## Database Schema

| Table   | Columns                                                                 |
|---------|-------------------------------------------------------------------------|
| events  | id, name, venue, starts_at, created_at                                  |
| tickets | id, event_id (FK), attendee_name, email, type, seat, qr_payload, status, created_at |

## API Contracts

- `POST /api/tickets` — create ticket, returns ticket with QR payload
- `GET /api/tickets?search=` — list/search tickets
- `DELETE /api/tickets/:id` — delete a ticket
- `GET /api/tickets/:id/qr` — download QR image
