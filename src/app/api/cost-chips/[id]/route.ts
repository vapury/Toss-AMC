import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await request.json();
  const label = (body.label || '').trim();
  if (!label) {
    return NextResponse.json({ error: '항목 이름을 입력하세요.' }, { status: 400 });
  }
  const db = getDb();
  try {
    db.prepare('UPDATE cost_chips SET label = ? WHERE id = ?').run(label, Number(id));
    return NextResponse.json({ id: Number(id), label });
  } catch {
    return NextResponse.json({ error: '이미 존재하는 항목입니다.' }, { status: 409 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  db.prepare('DELETE FROM cost_chips WHERE id = ?').run(Number(id));
  return NextResponse.json({ ok: true });
}
