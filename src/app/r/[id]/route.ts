import { NextResponse } from 'next/server';
import { getBloodReportById } from '@/lib/db';
import { generateBloodReportPdfBytes } from '@/lib/blood-pdf';

export const dynamic = 'force-dynamic';

/**
 * Tailscale Funnel 외부 공개 전용 PDF 엔드포인트 (/r/[id])
 * 목록 조회·삭제·관리자 기능 없이 해당 UUID 리포트 PDF만 단독 반환
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 });
  }

  const report = getBloodReportById(id);
  if (!report) {
    return NextResponse.json({ error: 'Not Found' }, { status: 404 });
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
    console.error('Public Blood PDF error:', err);
    return NextResponse.json(
      { error: 'PDF 생성 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
