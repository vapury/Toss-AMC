import { NextResponse } from 'next/server';
import { clearBloodFocusState, getDb } from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let action: 'hide' | 'show' = 'hide';
  try {
    const body = await request.json();
    if (body?.action === 'show') action = 'show';
  } catch {
    // body 없으면 기존처럼 hide
  }

  const db = getDb();
  clearBloodFocusState();

  if (action === 'show') {
    db.prepare(`UPDATE consents SET status = 'pending' WHERE status = 'sent'`).run();
    db.prepare(`UPDATE blood_reports SET status = 'archived' WHERE status = 'sent'`).run();
    db.prepare(`UPDATE blood_reports SET status = 'sent' WHERE id = ?`).run(id);
    emitKioskEvent({ type: 'blood_report_sent', reportId: id });
  } else {
    db.prepare(`UPDATE blood_reports SET status = 'archived' WHERE id = ?`).run(id);
    emitKioskEvent({ type: 'kiosk_reset' });
  }

  return NextResponse.json({ ok: true, action });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const row = db
    .prepare('SELECT status FROM blood_reports WHERE id = ?')
    .get(id) as { status?: string } | undefined;
  db.prepare('DELETE FROM blood_reports WHERE id = ?').run(id);
  if (row?.status === 'sent') {
    clearBloodFocusState();
    emitKioskEvent({ type: 'kiosk_reset' });
  }
  return NextResponse.json({ ok: true });
}
