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
  const updated = updateHospitalSettings(
    body.hospital_name || '우리동물병원',
    body.vet_name || '',
    body.vet_license || '',
    typeof body.gemini_api_key === 'string' ? body.gemini_api_key : undefined,
    typeof body.qr_base_url === 'string' ? body.qr_base_url : undefined
  );
  return NextResponse.json(updated);
}
