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

export async function onRequestGet(context) {
  const row = await context.env.DB
    .prepare('SELECT * FROM tickets WHERE id = ?')
    .bind(context.params.id)
    .first();
  if (!row) return Response.json({ message: 'Ticket not found.' }, { status: 404 });
  const ticket = toTicket(row);
  delete ticket.email; // email stays private; scan page shows no personal info
  return Response.json(ticket);
}

import { verifyStaff } from '../../_auth.js';

export async function onRequestDelete(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  await context.env.DB
    .prepare('DELETE FROM tickets WHERE id = ?')
    .bind(context.params.id)
    .run();
  return Response.json({ message: 'Ticket deleted.' });
}
