import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();
  if (!body.name?.trim()) {
    return NextResponse.json({ error: '템플릿 이름은 필수입니다.' }, { status: 400 });
  }

  const db = getDb();
  db.prepare(
    `UPDATE surgery_templates
     SET name = ?, diagnosis = ?, necessity_and_method = ?, side_effects = ?, precautions = ?, default_anesthesia = ?, default_estimated_cost = ?
     WHERE id = ?`
  ).run(
    body.name.trim(),
    body.diagnosis || '',
    body.necessity_and_method || '',
    body.side_effects || '',
    body.precautions || '',
    body.default_anesthesia === '흡입마취' ? '흡입마취' : '주사마취',
    body.default_estimated_cost || '',
    Number(id)
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  db.prepare('DELETE FROM surgery_templates WHERE id = ?').run(Number(id));
  return NextResponse.json({ ok: true });
}
