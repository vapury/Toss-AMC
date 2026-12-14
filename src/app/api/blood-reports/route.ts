import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import {
  clearBloodFocusState,
  getDb,
  getHospitalSettings,
  listBloodReports,
} from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(listBloodReports(30), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  const body = await request.json();
  const db = getDb();
  const settings = getHospitalSettings();

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const today = new Date().toISOString().slice(0, 10);

  // 기존 키오스크 표시 중인 동의서/혈액검사 내림
  db.prepare(`UPDATE consents SET status = 'pending' WHERE status = 'sent'`).run();
  db.prepare(`UPDATE blood_reports SET status = 'archived' WHERE status = 'sent'`).run();
  clearBloodFocusState();

  db.prepare(`
    INSERT INTO blood_reports (
      id, status, created_at, test_date,
      pet_name, pet_breed, hospital_name, vet_name,
      vet_comment, items_json
    ) VALUES (?, 'sent', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    now,
    body.test_date || today,
    body.pet_name || '반려동물',
    body.pet_breed || '',
    settings.hospital_name,
    settings.vet_name,
    body.vet_comment || '',
    JSON.stringify(Array.isArray(body.items) ? body.items : [])
  );

  emitKioskEvent({ type: 'blood_report_sent', reportId: id });

  return NextResponse.json({ id, status: 'sent' }, { status: 201 });
}
