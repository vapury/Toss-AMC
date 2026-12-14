import { NextResponse } from 'next/server';
import {
  getActiveSentBloodReport,
  getActiveSentConsent,
  getBloodFocusState,
  getHospitalSettings,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const consent = getActiveSentConsent() || null;
  const bloodReport = getActiveSentBloodReport() || null;
  const bloodFocus = bloodReport ? getBloodFocusState() : null;
  const settings = getHospitalSettings();
  return NextResponse.json(
    {
      consent,
      bloodReport,
      bloodFocus,
      qrBaseUrl: settings.qr_base_url || '',
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
