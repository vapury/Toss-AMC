import { NextResponse } from 'next/server';
import { clearBloodFocusState, getDb } from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export async function POST() {
  const db = getDb();
  db.prepare(`UPDATE consents SET status = 'pending' WHERE status = 'sent'`).run();
  db.prepare(`UPDATE blood_reports SET status = 'archived' WHERE status = 'sent'`).run();
  clearBloodFocusState();
  emitKioskEvent({ type: 'kiosk_reset' });
  return NextResponse.json({ ok: true });
}
