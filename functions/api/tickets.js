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
  for (const col of ['event_date', 'event_time', 'venue']) {
    try { await db.prepare('ALTER TABLE tickets ADD COLUMN ' + col + ' TEXT').run(); } catch { /* already exists */ }
  }
}

function toTicket(row) {
  return {
    id: row.id,
    eventName: row.event_name,
    attendeeName: row.attendee_name,
    email: row.email,
    ticketType: row.ticket_type,
    seat: row.seat,
    eventDate: row.event_date || '',
    eventTime: row.event_time || '',
    venue: row.venue || '',
    status: row.status || 'active',
    checkedInAt: row.checked_in_at || '',
    createdAt: row.created_at,
  };
}

import { verifyStaff } from '../_auth.js';

export async function onRequestGet(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  const db = context.env.DB;
  await ensureTable(db);
  const { results } = await db
    .prepare('SELECT * FROM tickets ORDER BY created_at DESC')
    .all();
  return Response.json(results.map(toTicket));
}

export async function onRequestPost(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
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
    eventDate: clean(body.eventDate),
    eventTime: clean(body.eventTime),
    venue: clean(body.venue),
    createdAt: clean(body.createdAt) || new Date().toISOString(),
  };
  if (!ticket.id || !ticket.eventName || !ticket.attendeeName || !ticket.email) {
    return Response.json({ message: 'Missing required fields.' }, { status: 400 });
  }
  await db
    .prepare(
      'INSERT OR REPLACE INTO tickets (id, event_name, attendee_name, email, ticket_type, seat, event_date, event_time, venue, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(ticket.id, ticket.eventName, ticket.attendeeName, ticket.email, ticket.ticketType, ticket.seat, ticket.eventDate, ticket.eventTime, ticket.venue, ticket.createdAt)
    .run();
  return Response.json(ticket, { status: 201 });
}
