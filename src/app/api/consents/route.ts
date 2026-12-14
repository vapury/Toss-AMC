import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getDb, getHospitalSettings, listConsents } from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export async function GET() {
  return NextResponse.json(listConsents(50));
}

export async function POST(request: Request) {
  const body = await request.json();
  const db = getDb();
  const settings = getHospitalSettings();

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const today = new Date().toISOString().slice(0, 10);

  // 기존 sent 상태가 있으면 내림 (키오스크에는 항상 최신 1건 표시)
  db.prepare(`UPDATE consents SET status = 'pending' WHERE status = 'sent'`).run();
  db.prepare(`UPDATE blood_reports SET status = 'archived' WHERE status = 'sent'`).run();

  db.prepare(`
    INSERT INTO consents (
      id, status, created_at,
      surgery_date, surgery_name,
      owner_name, owner_phone, owner_address,
      pet_name, pet_species, pet_breed, pet_age, pet_sex, pet_color, pet_notes,
      hospital_name, vet_name, vet_license,
      diagnosis, necessity_and_method, side_effects, precautions,
      anesthesia_type, estimated_cost, additional_cost_items
    ) VALUES (
      ?, 'sent', ?,
      ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?
    )
  `).run(
    id,
    now,
    body.surgery_date || today,
    body.surgery_name || '',
    body.owner_name || '',
    body.owner_phone || '',
    body.owner_address || '',
    body.pet_name || '',
    body.pet_species || '개',
    body.pet_breed || '',
    body.pet_age || '',
    body.pet_sex || '',
    body.pet_color || '',
    body.pet_notes || '',
    body.hospital_name || settings.hospital_name,
    body.vet_name || settings.vet_name,
    body.vet_license || settings.vet_license,
    body.diagnosis || '',
    body.necessity_and_method || '',
    body.side_effects || '',
    body.precautions || '',
    body.anesthesia_type || '주사마취',
    body.estimated_cost || '',
    body.additional_cost_items || ''
  );

  emitKioskEvent({ type: 'consent_sent', consentId: id });

  return NextResponse.json({ id, status: 'sent' }, { status: 201 });
}
