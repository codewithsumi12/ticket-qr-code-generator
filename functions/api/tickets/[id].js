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
  return Response.json(toTicket(row));
}

export async function onRequestDelete(context) {
  await context.env.DB
    .prepare('DELETE FROM tickets WHERE id = ?')
    .bind(context.params.id)
    .run();
  return Response.json({ message: 'Ticket deleted.' });
}
