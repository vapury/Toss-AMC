import { NextResponse } from 'next/server';
import { getHospitalSettings } from '@/lib/db';
import { callGeminiJson } from '@/lib/gemini';
import { parseChartPdf } from '@/lib/chart-parser';

export async function POST(request: Request) {
  const body = await request.json();
  const dataUrl: string = body.fileDataUrl || '';
  const match = dataUrl.match(
    /^data:((?:image\/[a-zA-Z0-9.+-]+)|application\/pdf);base64,(.+)$/
  );
  if (!match) {
    return NextResponse.json(
      { error: 'PDF 또는 이미지 파일만 지원합니다.' },
      { status: 400 }
    );
  }

  const mimeType = match[1];
  const base64Data = match[2];

  // 1순위: PDF는 외부 AI 없이 로컬 파서로 0.05초 만에 즉시 추출 (503 오류 없음, 개인정보 외부 전송 0%)
  if (mimeType === 'application/pdf') {
    try {
      const pdfBytes = new Uint8Array(Buffer.from(base64Data, 'base64'));
      const parsed = await parseChartPdf(pdfBytes);
      if (parsed.patient.owner_name || parsed.patient.pet_name) {
        return NextResponse.json({ patient: parsed.patient, source: 'local-pdf' });
      }
    } catch (err) {
      console.error('Local PDF parse-chart error:', err);
    }
  }

  // 2순위: 이미지 캡처(Ctrl+V)이거나 스캔된 PDF인 경우에만 Gemini 폴백
  const settings = getHospitalSettings();
  const apiKey =
    settings.gemini_api_key?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          mimeType === 'application/pdf'
            ? 'PDF에서 환자 정보를 찾지 못했습니다. 차트 PDF 양식을 확인해 주세요.'
            : '이미지 캡처 분석을 위해서는 병원/수의사 설정에서 Gemini API 키를 입력해 주세요.',
      },
      { status: 400 }
    );
  }

  const prompt = `첨부된 동물병원 차트(PDF 또는 이미지)에서 보호자 정보와 대상 동물 정보만 추출하여 아래 JSON 형식으로만 응답하세요.

{
  "owner_name": "보호자 성명 (없으면 빈 문자열)",
  "owner_phone": "전화번호 (없으면 빈 문자열)",
  "owner_address": "주소 전체 (없으면 빈 문자열)",
  "pet_name": "동물 이름 (없으면 빈 문자열)",
  "pet_species": "개 | 고양이 | 기타 중 하나",
  "pet_breed": "품종 (없으면 빈 문자열)",
  "pet_sex": "암컷 | 중성화 암컷 | 수컷 | 중성화 수컷 중 가장 가까운 값",
  "pet_birth": "생년월일 YYYY-MM-DD (없으면 빈 문자열)",
  "pet_weight": "현재체중 (예: 2.6kg, 없으면 빈 문자열)"
}

반드시 순수 JSON만 출력하세요.`;

  try {
    const parsed = await callGeminiJson(apiKey, [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data: base64Data } },
    ]);
    return NextResponse.json({ patient: parsed, source: 'gemini' });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : '차트 정보 추출 중 오류가 발생했습니다.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
