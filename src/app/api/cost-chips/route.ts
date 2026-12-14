import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, label, sort_order FROM cost_chips ORDER BY sort_order ASC, id ASC')
    .all();
  return NextResponse.json(rows, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const body = await request.json();
  const label = (body.label || '').trim();
  if (!label) {
    return NextResponse.json({ error: '항목 이름을 입력하세요.' }, { status: 400 });
  }
  const db = getDb();
  try {
    const nextOrder = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 as next_order FROM cost_chips')
      .get() as { next_order: number };
    const res = db
      .prepare('INSERT INTO cost_chips (label, sort_order) VALUES (?, ?)')
      .run(label, nextOrder.next_order);
    return NextResponse.json(
      { id: Number(res.lastInsertRowid), label, sort_order: nextOrder.next_order },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: '이미 존재하는 항목입니다.' }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  const body = await request.json();
  const ids: number[] = Array.isArray(body.ids) ? body.ids : [];
  if (ids.length === 0) {
    return NextResponse.json({ error: '순서 목록이 비어 있습니다.' }, { status: 400 });
  }
  const db = getDb();
  const stmt = db.prepare('UPDATE cost_chips SET sort_order = ? WHERE id = ?');
  ids.forEach((id, idx) => {
    stmt.run(idx, Number(id));
  });
  return NextResponse.json({ ok: true });
}
