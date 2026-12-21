# Ticket QR Code Generator Worker

A complete event ticketing tool: create events, generate QR tickets for
attendees, download printable tickets, and verify entry at the gate with a
camera check-in desk. Built to replace manual ticket QR generation.

**Live Demo:** https://ticket-qr-code-generator.pages.dev
**Gate Check-In Desk:** https://ticket-qr-code-generator.pages.dev/#checkin

---

## How to Use

### 1. Staff Login
Open the live demo and click **Sign in with Google**. Only signed-in staff
can open the generator, see the ticket list, or check tickets in. Login is
remembered, so staff sign in only once. The QR verification page (what an
attendee sees after scanning) needs no login.

### 2. Create an Event (one time)
Click **+ Add new event** and fill in:
- Event name (e.g. *Annual Tech Conference 2026*)
- Date, Time, Venue

Click **Save Event**. The event is stored in the database, so it is
available on every device after login.

### 3. Generate a Ticket
Select the event from the dropdown — its date, time and venue appear
automatically. Then enter only the attendee details:
- Attendee name
- Email (kept inside the QR for verification only — never printed on the
  ticket or shown on the scan page)
- Ticket type (General / VIP / Staff / Guest)
- Seat (optional)

Click **Generate QR Code**. The ticket appears in the list with its QR
code, and the event stays selected so the next ticket takes seconds.

### 4. Download the Ticket
Click **Download Ticket** on any ticket to get a proper printable ticket
image (event, attendee, type, seat, date/time/venue and QR code) — not
just the QR. Share it with the attendee on WhatsApp/email or print it.

### 5. Verify at the Gate
Two ways:
- **Attendee scans their own QR** with any phone camera → a verification
  page opens showing *Valid Ticket* with event and attendee details.
  No personal info (email) is shown, and there is no link into the
  generator, so the QR cannot be misused.
- **Staff check-in desk** — open
  https://ticket-qr-code-generator.pages.dev/#checkin on the gate phone,
  sign in once, and point the camera at the attendee's QR. Entry is marked
  automatically. The same page lists every ticket with its status, and a
  ticket can also be checked in by typing its Ticket ID.

### 6. One Ticket, One Entry
Once checked in, a ticket's status becomes **Used**. Scanning it again
shows a red **Already Used** warning with the check-in time, so one
ticket cannot bring two people inside. Staff can also **Cancel** a ticket;
scanning it then shows **Ticket Cancelled**.

### 7. Search & Manage
Search tickets by attendee name, event or ticket ID. Stats at the top show
total tickets, VIP tickets and number of events.

---

## Features

- Google staff login (Firebase Authentication); database API rejects
  unauthenticated requests
- Event setup (name, date, time, venue) with auto-fill on the ticket form
- QR code per ticket linking to a public verification page
- Printable ticket image download (canvas-rendered)
- Gate check-in desk with camera QR scanner + manual Ticket ID entry
- Ticket status lifecycle: Active → Used / Cancelled, duplicate-entry block
- Tickets and events stored in Cloudflare D1 (SQLite) — same data on every
  device
- Friendly empty state, loading indicator for slow networks, inline
  validation with highlighted fields
- Keyboard-accessible controls, labels and ARIA attributes
- All text inputs sanitized before storing (XSS protection)
- Analytics events logged to the console on primary actions
- Clean monochromatic corporate design, 16px/32px spacing scale

## Tech Stack

| Layer    | Technology                                             |
|----------|--------------------------------------------------------|
| Frontend | React + Vite, plain CSS                                |
| QR       | `qrcode` library                                       |
| Auth     | Firebase Authentication (Google sign-in)               |
| Backend  | Cloudflare Pages Functions (`functions/api/`)          |
| Database | Cloudflare D1 (SQLite), binding name `DB`              |
| Hosting  | Cloudflare Pages (auto-deploys from GitHub `main`)     |

Firebase ID tokens are verified server-side in `functions/_auth.js`
(signature checked against Google's public keys). To restrict staff access
to specific Google accounts, set a `STAFF_EMAILS` environment variable in
Cloudflare Pages (comma-separated emails).

## Database Schema

| Table   | Columns |
|---------|---------|
| events  | id, name, date, time, venue, created_at |
| tickets | id, event_name, attendee_name, email, ticket_type, seat, event_date, event_time, venue, status, checked_in_at, created_at |

## API Contracts

| Method | Endpoint                    | Auth   | Purpose                          |
|--------|-----------------------------|--------|----------------------------------|
| GET    | `/api/events`               | Staff  | List events                      |
| POST   | `/api/events`               | Staff  | Create an event                  |
| GET    | `/api/tickets`              | Staff  | List all tickets                 |
| POST   | `/api/tickets`              | Staff  | Create a ticket                  |
| GET    | `/api/tickets/:id`          | Public | Verify a scanned ticket (no email in response) |
| POST   | `/api/tickets/:id/checkin`  | Staff  | Mark gate entry (once only)      |
| POST   | `/api/tickets/:id/cancel`   | Staff  | Cancel a ticket                  |
| DELETE | `/api/tickets/:id`          | Staff  | Delete a ticket                  |

## Run Locally

```bash
npm install
npm run dev
```

Without the Cloudflare API, the app falls back to localStorage, so the UI
can be tried locally. For the full stack, deploy to Cloudflare Pages with
a D1 database bound as `DB` (build command `npm run build`, output `dist`).

## Prompts

See [PROMPTS.md](PROMPTS.md) for the prompt sequence used to build this.
