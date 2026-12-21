import { verifyStaff } from '../../../_auth.js';

export async function onRequestPost(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  const db = context.env.DB;
  try { await db.prepare('ALTER TABLE tickets ADD COLUMN status TEXT').run(); } catch { /* exists */ }
  await db.prepare("UPDATE tickets SET status = 'cancelled' WHERE id = ?")
    .bind(context.params.id).run();
  return Response.json({ message: 'Ticket cancelled.' });
}
