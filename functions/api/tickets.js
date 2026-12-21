// Cloudflare Pages Function backed by D1 (binding name: DB).
async function ensureTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      event_name TEXT NOT NULL,
      attendee_name TEXT NOT NULL,
      email TEXT NOT NULL,
      ticket_type TEXT NOT NULL,
      seat TEXT,
      created_at TEXT NOT NULL
    )`
  ).run();
}

function toTicket(row) {
  return {
    id: row.id,
    eventName: row.event_name,
    attendeeName: row.attendee_name,
    email: row.email,
    ticketType: row.ticket_type,
    seat: row.seat,
    createdAt: row.created_at,
  };
}

function authorized(context) {
  const pin = context.env.STAFF_PIN || '1234';
  return context.request.headers.get('x-staff-pin') === pin;
}

export async function onRequestGet(context) {
  if (!authorized(context)) {
    return Response.json({ message: 'Staff PIN required.' }, { status: 401 });
  }
  const db = context.env.DB;
  await ensureTable(db);
  const { results } = await db
    .prepare('SELECT * FROM tickets ORDER BY created_at DESC')
    .all();
  return Response.json(results.map(toTicket));
}

export async function onRequestPost(context) {
  if (!authorized(context)) {
    return Response.json({ message: 'Staff PIN required.' }, { status: 401 });
  }
  const db = context.env.DB;
  await ensureTable(db);
  const body = await context.request.json();
  const clean = (v) => String(v || '').replace(/[<>"'`]/g, '').trim();
  const ticket = {
    id: clean(body.id),
    eventName: clean(body.eventName),
    attendeeName: clean(body.attendeeName),
    email: clean(body.email),
    ticketType: clean(body.ticketType) || 'General',
    seat: clean(body.seat) || 'Open',
    createdAt: clean(body.createdAt) || new Date().toISOString(),
  };
  if (!ticket.id || !ticket.eventName || !ticket.attendeeName || !ticket.email) {
    return Response.json({ message: 'Missing required fields.' }, { status: 400 });
  }
  await db
    .prepare(
      'INSERT OR REPLACE INTO tickets (id, event_name, attendee_name, email, ticket_type, seat, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(ticket.id, ticket.eventName, ticket.attendeeName, ticket.email, ticket.ticketType, ticket.seat, ticket.createdAt)
    .run();
  return Response.json(ticket, { status: 201 });
}
