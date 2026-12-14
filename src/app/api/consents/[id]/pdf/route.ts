import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { getConsentById, PDF_DIR } from '@/lib/db';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const consent = getConsentById(id);
  if (!consent || !consent.pdf_filename) {
    return NextResponse.json({ error: 'PDF 파일이 없습니다.' }, { status: 404 });
  }

  const fullPath = path.join(PDF_DIR, consent.pdf_filename);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: '저장된 PDF 파일을 찾을 수 없습니다.' }, { status: 404 });
  }

  const fileBuffer = fs.readFileSync(fullPath);
  const encodedName = encodeURIComponent(consent.pdf_filename);

  return new NextResponse(fileBuffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename*=UTF-8''${encodedName}`,
    },
  });
}
