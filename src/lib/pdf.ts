import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';
import type { ConsentRecord } from './types';
import { PDF_DIR } from './db';

function findKoreanFont(): Uint8Array {
  const candidates = [
    path.join(process.cwd(), 'fonts', 'korean.ttf'),
    'C:\\Windows\\Fonts\\malgun.ttf',
    'C:\\Windows\\Fonts\\gulim.ttc',
    '/usr/share/fonts/truetype/nanum/NanumGothic.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  ];

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return new Uint8Array(fs.readFileSync(p));
    }
  }
  throw new Error('한글 폰트 파일(malgun.ttf 또는 NanumGothic.ttf)을 찾을 수 없습니다.');
}

function wrapText(text: string, maxCharsPerLine: number): string[] {
  const lines: string[] = [];
  for (const rawLine of (text || '').split('\n')) {
    let line = rawLine.trim();
    if (!line) continue;
    while (line.length > maxCharsPerLine) {
      lines.push(line.slice(0, maxCharsPerLine));
      line = line.slice(maxCharsPerLine);
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function generateConsentPdf(consent: ConsentRecord): Promise<string> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = findKoreanFont();
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  const margin = 40;
  let y = height - 42;

  const black = rgb(0.1, 0.1, 0.1);
  const gray = rgb(0.4, 0.4, 0.4);
  const lineGray = rgb(0.75, 0.75, 0.75);
  const headerBg = rgb(0.94, 0.96, 0.99);

  // 상단 법령 표기
  page.drawText('■ 수의사법 시행규칙 [별지 제11호서식] / 대한수의사회 권고 양식 반영', {
    x: margin,
    y,
    size: 8,
    font,
    color: gray,
  });
  y -= 24;

  // 제목
  const title = '수술등중대진료 동의서';
  const titleWidth = font.widthOfTextAtSize(title, 18);
  page.drawText(title, {
    x: (width - titleWidth) / 2,
    y,
    size: 18,
    font,
    color: black,
  });
  y -= 22;

  // 수술 일시 및 수술명
  page.drawRectangle({
    x: margin,
    y: y - 18,
    width: width - margin * 2,
    height: 22,
    color: headerBg,
    borderColor: lineGray,
    borderWidth: 0.5,
  });
  page.drawText(`수술 일시: ${consent.surgery_date}   |   수술등중대진료명: ${consent.surgery_name}`, {
    x: margin + 8,
    y: y - 11,
    size: 10,
    font,
    color: black,
  });
  y -= 28;

  // 기본 정보 테이블 헬퍼
  const drawInfoRow = (label: string, text: string, rowH = 18) => {
    page.drawRectangle({
      x: margin,
      y: y - rowH,
      width: 95,
      height: rowH,
      color: headerBg,
      borderColor: lineGray,
      borderWidth: 0.5,
    });
    page.drawRectangle({
      x: margin + 95,
      y: y - rowH,
      width: width - margin * 2 - 95,
      height: rowH,
      borderColor: lineGray,
      borderWidth: 0.5,
    });
    page.drawText(label, { x: margin + 6, y: y - rowH + 5, size: 8.5, font, color: black });
    page.drawText(text, { x: margin + 102, y: y - rowH + 5, size: 8.5, font, color: black });
    y -= rowH;
  };

  drawInfoRow(
    '소유자 / 관리자',
    `성명: ${consent.owner_name}   |   연락처: ${consent.owner_phone || '-'}`
  );
  drawInfoRow('주소', consent.owner_address || '-');
  drawInfoRow(
    '대상 동물',
    `이름: ${consent.pet_name}${consent.pet_breed ? ` (${consent.pet_breed})` : ''}   |   성별: ${consent.pet_sex || '-'}   |   나이: ${consent.pet_age || '-'}`
  );
  if (consent.pet_notes) {
    drawInfoRow('특이사항', consent.pet_notes);
  }
  drawInfoRow(
    '담당 수의사',
    `동물병원명: ${consent.hospital_name}   |   수의사: ${consent.vet_name} (면허번호: ${consent.vet_license})`
  );

  y -= 10;

  // 설명 및 동의 사항 섹션
  const drawSection = (secTitle: string, body: string, maxLines = 6) => {
    page.drawText(secTitle, { x: margin, y, size: 9.5, font, color: black });
    y -= 12;
    const lines = wrapText(body, 68).slice(0, maxLines);
    for (const ln of lines) {
      page.drawText(ln, { x: margin + 6, y, size: 8, font, color: gray });
      y -= 11;
    }
    y -= 5;
  };

  drawSection('1. 동물에게 발생하거나 발생 가능한 증상의 진단명', consent.diagnosis || '-', 2);
  drawSection('2. 수술등중대진료의 필요성, 방법 및 내용', consent.necessity_and_method || '-', 4);
  drawSection('3. 수술등중대진료에 따라 전형적으로 발생이 예상되는 후유증 또는 부작용', consent.side_effects || '-', 6);
  drawSection('4. 수술등중대진료 전후에 동물의 소유자 또는 관리자가 준수해야 할 사항', consent.precautions || '-', 5);

  // 마취 및 예상 비용 고지
  y -= 4;
  const hasAddCost = Boolean(consent.additional_cost_items?.trim());
  const summaryBoxH = hasAddCost ? 50 : 36;
  page.drawRectangle({
    x: margin,
    y: y - summaryBoxH + 2,
    width: width - margin * 2,
    height: summaryBoxH,
    color: headerBg,
    borderColor: lineGray,
    borderWidth: 0.5,
  });
  page.drawText(
    `■ 마취 종류: ${consent.anesthesia_type}   |   마취 전 검사: ${consent.pre_test_consent || '-'}   |   예상 진료비용 고지: ${consent.cost_notified ? '안내받음 [V]' : '미확인'} ${consent.estimated_cost ? `(${consent.estimated_cost})` : ''}`,
    { x: margin + 8, y: y - 11, size: 8.5, font, color: black }
  );
  if (hasAddCost) {
    page.drawText(
      `■ 추가 진료비 발생 가능 항목: ${consent.additional_cost_items}`,
      { x: margin + 8, y: y - 25, size: 8.5, font, color: black }
    );
  }
  page.drawText(
    `■ 부작용 설명 확인: ${consent.side_effects_ack ? '[V]' : '[ ]'}   |   준수사항 확인: ${consent.precautions_ack ? '[V]' : '[ ]'}${consent.pre_test_consent === '거부' ? '   |   마취 전 검사 생략 위험 동의: [V]' : ''}`,
    { x: margin + 8, y: y - (hasAddCost ? 39 : 25), size: 8.5, font, color: black }
  );
  y -= summaryBoxH + 12;

  // 법적 동의 문구
  page.drawText(
    '「수의사법」 제13조의2 및 같은 법 시행규칙 제13조의2에 따라 위와 같이 수의사로부터 수술등중대진료 및',
    { x: margin, y, size: 8.5, font, color: black }
  );
  y -= 12;
  page.drawText(
    '예상 진료비용에 관한 설명을 들었으며, 위 진료행위에 동의합니다.',
    { x: margin, y, size: 8.5, font, color: black }
  );
  y -= 18;

  // 보호자 자필 이미지 영역 (3칸: 수술명 / 동의문구 / 서명)
  const embedPng = async (dataUrl: string | null) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) return null;
    const base64 = dataUrl.replace('data:image/png;base64,', '');
    return pdfDoc.embedPng(Buffer.from(base64, 'base64'));
  };

  const totalW = width - margin * 2 - 16;
  const colWidths = [totalW * 0.31, totalW * 0.31, totalW * 0.38];
  const boxH = 96;
  const hwItems: { label: string; dataUrl: string | null }[] = [
    { label: '보호자 자필 - 수술명', dataUrl: consent.hw_surgery_name },
    { label: '보호자 자필 - 동의 문구', dataUrl: consent.hw_agree_phrase },
    { label: `보호자 서명 (${consent.owner_name})`, dataUrl: consent.hw_signature },
  ];

  let curX = margin;
  for (let idx = 0; idx < hwItems.length; idx++) {
    const boxW = colWidths[idx];
    const bx = curX;
    curX += boxW + 8;

    page.drawRectangle({
      x: bx,
      y: y - boxH,
      width: boxW,
      height: boxH,
      borderColor: lineGray,
      borderWidth: 0.8,
    });
    page.drawText(hwItems[idx].label, {
      x: bx + 6,
      y: y - 13,
      size: 8,
      font,
      color: gray,
    });

    const img = await embedPng(hwItems[idx].dataUrl);
    if (img) {
      const maxImgW = boxW - 8;
      const maxImgH = boxH - 20;
      const scale = Math.min(maxImgW / img.width, maxImgH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      page.drawImage(img, {
        x: bx + (boxW - drawW) / 2,
        y: y - boxH + (maxImgH - drawH) / 2 + 2,
        width: drawW,
        height: drawH,
      });
    }
  }
  y -= boxH + 14;

  // 마취 전 검사 거부 자필이 있는 경우 추가 표시
  if (consent.pre_test_consent === '거부' && consent.hw_pre_test_refuse) {
    const refImg = await embedPng(consent.hw_pre_test_refuse);
    page.drawText('※ 마취 전 검사 거부 자필 확인:', {
      x: margin,
      y: y - 10,
      size: 8,
      font,
      color: rgb(0.75, 0.1, 0.1),
    });
    if (refImg) {
      page.drawImage(refImg, {
        x: margin + 135,
        y: y - 24,
        width: 110,
        height: 28,
      });
    }
    y -= 28;
  }

  // 하단 작성 일시
  const completedStr = consent.completed_at
    ? new Date(consent.completed_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
    : new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });

  page.drawText(`전자서명 완료 일시: ${completedStr}   |   문서 ID: ${consent.id}`, {
    x: margin,
    y: 28,
    size: 7.5,
    font,
    color: gray,
  });

  // 파일 저장
  const safeName = `${consent.surgery_date.replace(/-/g, '')}_${consent.owner_name}_${consent.pet_name}_${consent.surgery_name}`
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 80);
  const filename = `${safeName}_${consent.id.slice(0, 6)}.pdf`;
  const fullPath = path.join(PDF_DIR, filename);

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(fullPath, pdfBytes);

  return filename;
}
