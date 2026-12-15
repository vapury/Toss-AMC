import { NextResponse } from 'next/server';
import { parseChartPdf } from '@/lib/chart-parser';

export async function POST(request: Request) {
  const body = await request.json();
  const dataUrl: string = body.fileDataUrl || '';
  const match = dataUrl.match(/^data:application\/pdf;base64,(.+)$/);
  if (!match) {
    return NextResponse.json(
      { error: '차트 PDF 파일만 업로드할 수 있습니다.' },
      { status: 400 }
    );
  }

  try {
    const pdfBytes = new Uint8Array(Buffer.from(match[1], 'base64'));
    const parsed = await parseChartPdf(pdfBytes);
    if (!parsed.patient.owner_name && !parsed.patient.pet_name) {
      return NextResponse.json(
        { error: 'PDF에서 보호자·동물 정보를 찾지 못했습니다.' },
        { status: 422 }
      );
    }
    return NextResponse.json({ patient: parsed.patient });
  } catch (err) {
    console.error('Local PDF parse-chart error:', err);
    return NextResponse.json(
      { error: '차트 PDF 분석 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
