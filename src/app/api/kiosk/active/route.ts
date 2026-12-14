import { NextResponse } from 'next/server';
import {
  getActiveSentBloodReport,
  getActiveSentConsent,
  getBloodFocusState,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * 초경량 폴링 전용 엔드포인트 (큰 이미지가 들어있는 idleSettings는 제외하여 CPU/네트워크 최소화)
 */
export async function GET() {
  const consent = getActiveSentConsent() || null;
  const bloodReport = getActiveSentBloodReport() || null;
  const bloodFocus = bloodReport ? getBloodFocusState() : null;
  return NextResponse.json(
    {
      consent,
      bloodReport,
      bloodFocus,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
