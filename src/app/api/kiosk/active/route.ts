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
      idleSettings: {
        hospital_name: settings.hospital_name || '우리동물병원',
        idle_title: settings.idle_title || '',
        idle_subtitle: settings.idle_subtitle || '',
        idle_theme: settings.idle_theme || 'blue',
        idle_image: settings.idle_image || '',
        idle_show_clock: settings.idle_show_clock ?? 1,
      },
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
