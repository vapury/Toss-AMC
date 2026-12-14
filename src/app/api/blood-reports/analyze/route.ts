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
  const rawFiles: string[] = Array.isArray(body.files)
    ? body.files
    : Array.isArray(body.images)
      ? body.images
      : body.imageDataUrl
        ? [body.imageDataUrl]
        : [];

  const fileParts: { inline_data: { mime_type: string; data: string } }[] = [];
  for (const dataUrl of rawFiles) {
    const match = String(dataUrl).match(
      /^data:((?:image\/[a-zA-Z0-9.+-]+)|application\/pdf);base64,(.+)$/
    );
    if (match) {
      fileParts.push({
        inline_data: { mime_type: match[1], data: match[2] },
      });
    }
  }

  if (fileParts.length === 0) {
    return NextResponse.json(
      { error: '지원되는 파일(PDF 또는 이미지)이 아닙니다.' },
      { status: 400 }
    );
  }

  const prompt = `당신은 동물병원 수의사를 돕는 차트 및 혈액검사 결과 분석 AI입니다.
첨부된 동물병원 차트 PDF 또는 혈액검사 결과지 이미지들에서 환자·보호자 정보(있는 경우)와 모든 혈액검사 항목을 빠짐없이 추출하여 아래 JSON 형식으로만 응답하세요.

{
  "patient": {
    "owner_name": "보호자 이름 (없으면 빈 문자열)",
    "owner_phone": "보호자 전화번호 (없으면 빈 문자열)",
    "owner_address": "보호자 주소 (없으면 빈 문자열)",
    "pet_name": "동물 이름 (없으면 빈 문자열)",
    "pet_species": "개 | 고양이 | 기타 (없으면 빈 문자열)",
    "pet_breed": "품종 (없으면 빈 문자열)",
    "pet_sex": "암컷 | 중성화 암컷 | 수컷 | 중성화 수컷 중 가장 가까운 값 (없으면 빈 문자열)",
    "pet_birth": "생년월일 YYYY-MM-DD (없으면 빈 문자열)",
    "pet_weight": "체중 (예: 2.6kg, 없으면 빈 문자열)",
    "test_date": "검사 일자 YYYY-MM-DD (없으면 빈 문자열)"
  },
  "summary": "보호자가 이해하기 쉬운 전체 검사 요약 코멘트 1~2문장 (따뜻하고 쉬운 한국어)",
  "items": [
    {
      "code": "검사 약어 (예: WBC, RBC, HCT, RDW, PLT, ALT, ALP, AST, BUN, CREA, GLU, NH3 등)",
      "name_ko": "보호자가 바로 이해할 수 있는 쉬운 한글 명칭 (예: 백혈구, 적혈구, 간 효소 수치, 신장 노폐물 등)",
      "panel": "CBC | Chemistry | 기타 중 정확히 하나 (ProCyte/혈구검사 항목은 CBC, Bionote/Catalyst/간·신장·단백질·혈당·전해질·암모니아 등 혈청화학 항목은 Chemistry)",
      "category": "다음 중 정확히 하나: 적혈구/빈혈 | 백혈구/염증 | 혈소판/지혈 | 간 기능 | 신장 기능 | 혈당/단백/전해질 | 기타",
      "value": 숫자값 (부등호 등이 있어 숫자로만 표현 불가하면 대표 숫자 또는 null),
      "value_text": "문서에 표시된 결과값 문자열 (앞의 * 기호는 제거하고 순수 값만 예: 12.65, 235)",
      "unit": "단위 (예: U/L, mg/dL, %, K/uL, fL 등, '-'이거나 없으면 빈 문자열)",
      "ref_min": 정상범위 최소값 숫자 또는 null,
      "ref_max": 정상범위 최대값 숫자 또는 null,
      "ref_text": "정상범위 문자열 (예: 12 ~ 101, 없으면 빈 문자열)",
      "status": "low | normal | high 중 하나 (문서의 High/Low/▲/▼ 또는 정상범위 비교로 정확히 판정)",
      "description": "이 항목이 무엇을 의미하는지 보호자 눈높이의 간결한 1줄 설명 (25자 이내로 짧고 명확하게)"
    }
  ]
}

주의사항:
- 문서에 실제로 보이는 항목만 추출하고, 추측으로 항목을 만들어내지 마세요.
- %NEU, %LYM, %MONO, %EOS, %BASO, %RETIC, A/G, B/C처럼 정상범위가 없는 보조 비율 항목은 주요 수치(NEU, LYM 등)와 중복되므로 보호자 설명에 불필요하면 생략해도 좋으나, 주요 검사 항목(MIN/MAX가 있거나 이상 수치인 항목)은 반드시 모두 포함하세요.
- 반드시 순수 JSON만 출력하세요.`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }, ...fileParts],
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
      console.error('Gemini API error:', errText);
      return NextResponse.json(
        {
          error: `Gemini API 호출 실패 (${res.status}). API 키를 확인해 주세요.`,
        },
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
    return NextResponse.json({
      patient: parsed.patient || null,
      summary: parsed.summary || '',
      items: Array.isArray(parsed.items) ? parsed.items : [],
    });
  } catch (err) {
    console.error('Blood test analyze error:', err);
    return NextResponse.json(
      {
        error:
          '검사지 분석 중 오류가 발생했습니다. 파일을 다시 올려 시도해 주세요.',
      },
      { status: 500 }
    );
  }
}
