import { NextResponse } from 'next/server';
import { getConsentById, getDb } from '@/lib/db';
import { generateConsentPdf } from '@/lib/pdf';
import { emitKioskEvent } from '@/lib/events';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = getConsentById(id);
  if (!existing) {
    return NextResponse.json({ error: '동의서를 찾을 수 없습니다.' }, { status: 404 });
  }

  const body = await request.json();
  const completedAt = new Date().toISOString();
  const db = getDb();

  db.prepare(`
    UPDATE consents SET
      status = 'completed',
      completed_at = ?,
      pre_test_consent = ?,
      pre_test_refuse_ack = ?,
      cost_notified = ?,
      side_effects_ack = ?,
      precautions_ack = ?,
      hw_surgery_name = ?,
      hw_agree_phrase = ?,
      hw_pre_test_refuse = ?,
      hw_signature = ?
    WHERE id = ?
  `).run(
    completedAt,
    body.pre_test_consent || '동의',
    body.pre_test_refuse_ack ? 1 : 0,
    body.cost_notified ? 1 : 0,
    body.side_effects_ack ? 1 : 0,
    body.precautions_ack ? 1 : 0,
    body.hw_surgery_name || null,
    body.hw_agree_phrase || null,
    body.hw_pre_test_refuse || null,
    body.hw_signature || null,
    id
  );

  const updated = getConsentById(id)!;
  let pdfFilename: string | null = null;
  try {
    pdfFilename = await generateConsentPdf(updated);
    db.prepare(`UPDATE consents SET pdf_filename = ? WHERE id = ?`).run(
      pdfFilename,
      id
    );
  } catch (err) {
    console.error('PDF 생성 실패:', err);
  }

  emitKioskEvent({ type: 'consent_completed', consentId: id });

  return NextResponse.json({
    id,
    status: 'completed',
    pdf_filename: pdfFilename,
  });
}
