import { NextResponse } from 'next/server';
import { getHospitalSettings } from '@/lib/db';

export async function POST(request: Request) {
  const settings = getHospitalSettings();
  const apiKey =
    settings.gemini_api_key?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      { error: '병원/수의사 설정에서 Gemini API 키를 먼저 입력해 주세요.' },
      { status: 400 }
    );
  }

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

  const prompt = `첨부된 동물병원 차트(PDF 또는 이미지)에서 보호자 정보와 대상 동물 정보만 추출하여 아래 JSON 형식으로만 응답하세요.

{
  "owner_name": "보호자 성명 (없으면 빈 문자열)",
  "owner_phone": "전화번호 (없으면 빈 문자열)",
  "owner_address": "주소 전체 (없으면 빈 문자열)",
  "pet_name": "동물 이름 (없으면 빈 문자열)",
  "pet_species": "개 | 고양이 | 기타 중 하나",
  "pet_breed": "품종 (없으면 빈 문자열)",
  "pet_sex": "암컷 | 중성화 암컷 | 수컷 | 중성화 수컷 중 가장 가까운 값 (Male(수)는 수컷, Female(암)은 암컷, CM/중성화수는 중성화 수컷, SF/중성화암은 중성화 암컷)",
  "pet_birth": "생년월일 YYYY-MM-DD (없으면 빈 문자열)",
  "pet_weight": "현재체중 (예: 2.6kg, 없으면 빈 문자열)"
}

반드시 순수 JSON만 출력하세요.`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: match[1], data: match[2] } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      console.error('Gemini parse-chart error:', errText);
      return NextResponse.json(
        { error: `차트 분석 실패 (${res.status})` },
        { status: 502 }
      );
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned);
    return NextResponse.json({ patient: parsed });
  } catch (err) {
    console.error('parse-chart error:', err);
    return NextResponse.json(
      { error: '차트 정보 추출 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
