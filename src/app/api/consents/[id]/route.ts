import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { getConsentById, getDb, PDF_DIR } from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const consent = getConsentById(id);
  if (!consent) {
    return NextResponse.json({ error: '동의서를 찾을 수 없습니다.' }, { status: 404 });
  }
  return NextResponse.json(consent);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const consent = getConsentById(id);
  if (!consent) {
    return NextResponse.json({ error: '동의서를 찾을 수 없습니다.' }, { status: 404 });
  }

  // 저장된 PDF 파일이 있으면 함께 삭제
  if (consent.pdf_filename) {
    const fullPath = path.join(PDF_DIR, consent.pdf_filename);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch (err) {
        console.error('PDF 파일 삭제 실패:', err);
      }
    }
  }

  const db = getDb();
  db.prepare('DELETE FROM consents WHERE id = ?').run(id);

  // 키오스크에 띄워져 있던 동의서라면 키오스크 대기 화면으로 복귀
  if (consent.status === 'sent') {
    emitKioskEvent({ type: 'kiosk_reset' });
  }

  return NextResponse.json({ ok: true });
}
