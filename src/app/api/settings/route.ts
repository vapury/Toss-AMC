import { NextResponse } from 'next/server';
import { getHospitalSettings, updateHospitalSettings } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getHospitalSettings(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function PUT(request: Request) {
  const body = await request.json();
  const updated = updateHospitalSettings(body);
  return NextResponse.json(updated);
}
