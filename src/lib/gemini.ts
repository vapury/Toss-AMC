const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
];

export async function callGeminiJson(
  apiKey: string,
  parts: unknown[]
): Promise<Record<string, unknown>> {
  let lastStatus = 500;
  let lastErr = '';

  for (const model of GEMINI_MODELS) {
    // 같은 모델에 대해 503/429 일시적 과부하 시 최대 2회 시도
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        const rawText: string =
          data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        return JSON.parse(cleaned);
      }

      lastStatus = res.status;
      lastErr = await res.text().catch(() => '');
      console.error(`Gemini [${model}] attempt ${attempt + 1} failed (${res.status}):`, lastErr);

      // 503(일시 과부하) 또는 429(요청 제한)이면 짧게 대기 후 재시도, 아니면 다음 모델로 즉시 폴백
      if (res.status === 503 || res.status === 429) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      }
      // 404 등 모델 미지원 시 다음 모델로 이동
      if (res.status === 404) {
        break;
      }
      // 400/401/403 인증·요청 오류는 즉시 종료
      throw new Error(`Gemini API 오류 (${res.status}). API 키를 확인해 주세요.`);
    }
  }

  if (lastStatus === 503) {
    throw new Error(
      '구글 AI 서버가 일시적으로 혼잡합니다 (503). 잠시 후 다시 눌러주세요.'
    );
  }
  throw new Error(`Gemini API 호출 실패 (${lastStatus}). 잠시 후 다시 시도해 주세요.`);
}
