import { NextResponse } from 'next/server';
import { getDb, getSurgeryTemplates } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getSurgeryTemplates(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  const body = await request.json();
  if (!body.name?.trim()) {
    return NextResponse.json({ error: '템플릿 이름은 필수입니다.' }, { status: 400 });
  }

  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO surgery_templates (name, diagnosis, necessity_and_method, side_effects, precautions, default_anesthesia, default_estimated_cost)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      body.name.trim(),
      body.diagnosis || '',
      body.necessity_and_method || '',
      body.side_effects || '',
      body.precautions || '',
      body.default_anesthesia === '흡입마취' ? '흡입마취' : '주사마취',
      body.default_estimated_cost || ''
    );

  return NextResponse.json(
    { id: Number(result.lastInsertRowid), ...body },
    { status: 201 }
  );
}
