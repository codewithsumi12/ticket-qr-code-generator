import { verifyStaff } from '../_auth.js';

async function ensureTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      date TEXT,
      time TEXT,
      venue TEXT,
      created_at TEXT NOT NULL
    )`
  ).run();
}

export async function onRequestGet(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  const db = context.env.DB;
  await ensureTable(db);
  const { results } = await db.prepare('SELECT * FROM events ORDER BY created_at DESC').all();
  return Response.json(results);
}

export async function onRequestPost(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  const db = context.env.DB;
  await ensureTable(db);
  const body = await context.request.json();
  const clean = (v) => String(v || '').replace(/[<>"'`]/g, '').trim();
  const event = {
    id: clean(body.id) || 'EVT-' + Date.now().toString(36).toUpperCase(),
    name: clean(body.name),
    date: clean(body.date),
    time: clean(body.time),
    venue: clean(body.venue),
    created_at: new Date().toISOString(),
  };
  if (!event.name) return Response.json({ message: 'Event name is required.' }, { status: 400 });
  await db
    .prepare('INSERT OR REPLACE INTO events (id, name, date, time, venue, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(event.id, event.name, event.date, event.time, event.venue, event.created_at)
    .run();
  return Response.json(event, { status: 201 });
}
