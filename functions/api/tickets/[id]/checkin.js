import { verifyStaff } from '../../../_auth.js';

// Gate check-in: staff scans the QR and marks entry exactly once.
export async function onRequestPost(context) {
  if (!(await verifyStaff(context))) {
    return Response.json({ message: 'Staff login required.' }, { status: 401 });
  }
  const db = context.env.DB;
  for (const col of ['status', 'checked_in_at']) {
    try { await db.prepare('ALTER TABLE tickets ADD COLUMN ' + col + ' TEXT').run(); } catch { /* exists */ }
  }
  const now = new Date().toISOString();
  const result = await db
    .prepare("UPDATE tickets SET status = 'used', checked_in_at = ? WHERE id = ? AND (status IS NULL OR status = 'active')")
    .bind(now, context.params.id)
    .run();
  if (result.meta.changes === 1) {
    return Response.json({ message: 'Checked in successfully.', checkedInAt: now });
  }
  const row = await db.prepare('SELECT status, checked_in_at FROM tickets WHERE id = ?')
    .bind(context.params.id).first();
  if (!row) return Response.json({ message: 'Ticket not found.' }, { status: 404 });
  return Response.json(
    { message: 'Ticket already ' + (row.status || 'used') + '.', status: row.status, checkedInAt: row.checked_in_at },
    { status: 409 }
  );
}
