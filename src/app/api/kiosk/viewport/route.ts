import { NextResponse } from 'next/server';
import { getKioskViewport, setKioskViewport } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getKioskViewport(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(request: Request) {
  const body = await request.json();
  const w = Number(body.width);
  const h = Number(body.height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) {
    return NextResponse.json({ error: 'invalid viewport' }, { status: 400 });
  }
  const saved = setKioskViewport(w, h);
  return NextResponse.json(saved);
}
