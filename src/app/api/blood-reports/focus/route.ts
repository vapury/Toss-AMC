import { NextResponse } from 'next/server';
import { setBloodFocusState } from '@/lib/db';
import { emitKioskEvent } from '@/lib/events';

export async function POST(request: Request) {
  const body = await request.json();
  const reportId = String(body.reportId || '');
  const itemCode = body.itemCode ? String(body.itemCode) : null;
  const panelFilter = body.panelFilter || 'all';
  const subCategory = body.subCategory ? String(body.subCategory) : null;
  const showQr = Boolean(body.showQr);
  const scrollRatio =
    typeof body.scrollRatio === 'number' && Number.isFinite(body.scrollRatio)
      ? Math.max(0, Math.min(1, body.scrollRatio))
      : null;
  const scrollTop =
    typeof body.scrollTop === 'number' && Number.isFinite(body.scrollTop)
      ? Math.max(0, Math.round(body.scrollTop))
      : null;

  const saved = setBloodFocusState(
    reportId,
    itemCode,
    panelFilter,
    scrollRatio,
    scrollTop,
    subCategory,
    showQr
  );

  emitKioskEvent({
    type: 'blood_focus',
    reportId: saved.reportId,
    itemCode: saved.itemCode,
    panelFilter: saved.panelFilter,
    subCategory: saved.subCategory,
    showQr: saved.showQr,
    scrollTop: saved.scrollTop,
    scrollRatio: saved.scrollRatio,
  });

  return NextResponse.json({ ok: true, focus: saved });
}
