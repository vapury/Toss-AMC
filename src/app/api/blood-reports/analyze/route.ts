import { NextResponse } from 'next/server';
import { parseChartPdf, type ParsedChartPatient } from '@/lib/chart-parser';
import type { BloodTestItem } from '@/lib/types';

export async function POST(request: Request) {
  const body = await request.json();
  const rawFiles: string[] = Array.isArray(body.files)
    ? body.files
    : body.fileDataUrl
      ? [body.fileDataUrl]
      : [];

  const pdfBuffers: Uint8Array[] = [];
  for (const dataUrl of rawFiles) {
    const match = String(dataUrl).match(/^data:application\/pdf;base64,(.+)$/);
    if (match) {
      pdfBuffers.push(new Uint8Array(Buffer.from(match[1], 'base64')));
    }
  }

  if (pdfBuffers.length === 0) {
    return NextResponse.json(
      { error: '차트 PDF 파일만 업로드할 수 있습니다.' },
      { status: 400 }
    );
  }

  try {
    let mergedPatient: ParsedChartPatient | null = null;
    const mergedItems: BloodTestItem[] = [];
    const seen = new Set<string>();

    for (const buf of pdfBuffers) {
      const res = await parseChartPdf(buf);
      if (!mergedPatient && (res.patient.pet_name || res.patient.owner_name)) {
        mergedPatient = res.patient;
      }
      for (const it of res.items) {
        if (seen.has(it.code)) {
          const idx = mergedItems.findIndex((x) => x.code === it.code);
          if (idx >= 0) mergedItems[idx] = it;
        } else {
          seen.add(it.code);
          mergedItems.push(it);
        }
      }
    }

    if (mergedItems.length === 0) {
      return NextResponse.json(
        { error: 'PDF에서 혈액검사 항목을 찾지 못했습니다. 차트 출력 PDF인지 확인해 주세요.' },
        { status: 422 }
      );
    }

    const abnormal = mergedItems.filter((i) => i.status !== 'normal');
    const summary =
      abnormal.length === 0
        ? `총 ${mergedItems.length}개 혈액검사 항목이 모두 정상 범위로 확인되었습니다.`
        : `총 ${mergedItems.length}개 항목 중 ${mergedItems.length - abnormal.length}개는 정상이며, ${Array.from(
            new Set(abnormal.map((i) => i.category))
          ).join('·')} 관련 ${abnormal.length}개 항목(${abnormal
            .map((i) => `${i.code}(${i.status === 'high' ? '높음' : '낮음'})`)
            .join(', ')})이 참고 범위를 벗어나 확인이 필요합니다.`;

    return NextResponse.json({
      patient: mergedPatient,
      summary,
      items: mergedItems,
    });
  } catch (err) {
    console.error('Local PDF blood parse error:', err);
    return NextResponse.json(
      { error: '차트 PDF 분석 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
