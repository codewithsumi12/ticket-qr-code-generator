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

## Database Schema (planned)

| Table   | Columns                                                                 |
|---------|-------------------------------------------------------------------------|
| events  | id, name, venue, starts_at, created_at                                  |
| tickets | id, event_id (FK), attendee_name, email, type, seat, qr_payload, status, created_at |

## API Contracts (planned)

- `POST /api/tickets` — create ticket, returns ticket with QR payload
- `GET /api/tickets?search=` — list/search tickets
- `DELETE /api/tickets/:id` — delete a ticket
- `GET /api/tickets/:id/qr` — download QR image
