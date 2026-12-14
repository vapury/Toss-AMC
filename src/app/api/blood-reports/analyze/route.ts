import { NextResponse } from 'next/server';
import { getHospitalSettings } from '@/lib/db';
import { callGeminiJson } from '@/lib/gemini';
import { parseChartPdf, type ParsedChartPatient } from '@/lib/chart-parser';
import type { BloodTestItem } from '@/lib/types';

export async function POST(request: Request) {
  const body = await request.json();
  const rawFiles: string[] = Array.isArray(body.files)
    ? body.files
    : Array.isArray(body.images)
      ? body.images
      : body.imageDataUrl
        ? [body.imageDataUrl]
        : [];

  const pdfBuffers: Uint8Array[] = [];
  const imageParts: { inline_data: { mime_type: string; data: string } }[] = [];

  for (const dataUrl of rawFiles) {
    const match = String(dataUrl).match(
      /^data:((?:image\/[a-zA-Z0-9.+-]+)|application\/pdf);base64,(.+)$/
    );
    if (!match) continue;
    if (match[1] === 'application/pdf') {
      pdfBuffers.push(new Uint8Array(Buffer.from(match[2], 'base64')));
    } else {
      imageParts.push({
        inline_data: { mime_type: match[1], data: match[2] },
      });
    }
  }

  if (pdfBuffers.length === 0 && imageParts.length === 0) {
    return NextResponse.json(
      { error: '지원되는 파일(PDF 또는 이미지)이 아닙니다.' },
      { status: 400 }
    );
  }

  // 1순위: PDF만 올린 경우 외부 AI 없이 로컬 파서로 0.05초 만에 즉시 추출!
  if (pdfBuffers.length > 0 && imageParts.length === 0) {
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

      if (mergedItems.length > 0) {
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
          source: 'local-pdf',
        });
      }
    } catch (err) {
      console.error('Local PDF blood parse error:', err);
    }
  }

  // 2순위: 이미지 캡처(Ctrl+V)이거나 텍스트가 없는 스캔 PDF인 경우에만 Gemini 폴백
  const settings = getHospitalSettings();
  const apiKey =
    settings.gemini_api_key?.trim() || process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          imageParts.length === 0
            ? 'PDF에서 혈액검사 항목을 추출하지 못했습니다. 차트 출력 PDF인지 확인해 주세요.'
            : '이미지 캡처 분석을 위해서는 병원/수의사 설정에서 Gemini API 키를 입력해 주세요.',
      },
      { status: 400 }
    );
  }

  const allParts: { inline_data: { mime_type: string; data: string } }[] = [
    ...pdfBuffers.map((b) => ({
      inline_data: {
        mime_type: 'application/pdf',
        data: Buffer.from(b).toString('base64'),
      },
    })),
    ...imageParts,
  ];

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
  "summary": "보호자가 이해하기 쉬운 전체 검사 요약 코멘트 1~2문장",
  "items": [
    {
      "code": "검사 약어",
      "name_ko": "쉬운 한글 명칭",
      "panel": "CBC | Chemistry | 기타",
      "category": "적혈구/빈혈 | 백혈구/염증 | 혈소판/지혈 | 간 기능 | 신장 기능 | 혈당/단백/전해질 | 기타",
      "value": 숫자값 또는 null,
      "value_text": "결과값 문자열",
      "unit": "단위",
      "ref_min": 숫자 또는 null,
      "ref_max": 숫자 또는 null,
      "ref_text": "정상범위 문자열",
      "status": "low | normal | high",
      "description": "보호자 눈높이의 1줄 설명"
    }
  ]
}
반드시 순수 JSON만 출력하세요.`;

  try {
    const parsed = await callGeminiJson(apiKey, [{ text: prompt }, ...allParts]);
    return NextResponse.json({
      patient: parsed.patient || null,
      summary: parsed.summary || '',
      items: Array.isArray(parsed.items) ? parsed.items : [],
      source: 'gemini',
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : '검사지 분석 중 오류가 발생했습니다.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
