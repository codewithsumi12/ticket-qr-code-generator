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

export async function onRequestDelete(context) {
  const pin = context.env.STAFF_PIN || '1234';
  if (context.request.headers.get('x-staff-pin') !== pin) {
    return Response.json({ message: 'Staff PIN required.' }, { status: 401 });
  }
  await context.env.DB
    .prepare('DELETE FROM tickets WHERE id = ?')
    .bind(context.params.id)
    .run();
  return Response.json({ message: 'Ticket deleted.' });
}
