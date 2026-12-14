import { NextResponse } from 'next/server';
import { getBloodReportById } from '@/lib/db';
import { generateBloodReportPdfBytes } from '@/lib/blood-pdf';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const report = getBloodReportById(id);
  if (!report) {
    return NextResponse.json(
      { error: '혈액검사 리포트를 찾을 수 없습니다.' },
      { status: 404 }
    );
  }

  try {
    const pdfBytes = await generateBloodReportPdfBytes(report);
    const safeName = `${report.test_date.replace(/-/g, '')}_${report.pet_name}_혈액검사리포트.pdf`
      .replace(/[\\/:*?"<>|\s]+/g, '_');
    const encoded = encodeURIComponent(safeName);

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encoded}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Blood PDF generation error:', err);
    return NextResponse.json(
      { error: 'PDF 생성 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
