import { PDFDocument, rgb, type PDFPage, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';
import type { BloodReportRecord, BloodTestItem } from './types';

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
  throw new Error('한글 폰트 파일을 찾을 수 없습니다.');
}

function truncateText(text: string, maxLen: number): string {
  const s = (text || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + '…';
}

function formatShortDate(date: string): string {
  const ymd = (date || '').slice(0, 10);
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[3]}` : ymd;
}

function truncateToWidth(
  text: string,
  maxWidth: number,
  font: PDFFont,
  size: number
): string {
  const s = (text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  let width = 0;
  try {
    width = font.widthOfTextAtSize(s, size);
  } catch {
    return truncateText(s, 80);
  }
  if (width <= maxWidth) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = s.slice(0, mid).replace(/\s+$/, '') + '…';
    let cw = 0;
    try {
      cw = font.widthOfTextAtSize(candidate, size);
    } catch {
      cw = candidate.length * size * 0.5;
    }
    if (cw <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, lo).replace(/\s+$/, '') + '…';
}

function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const raw of (text || '').split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    while (line.length > maxChars) {
      out.push(line.slice(0, maxChars));
      line = line.slice(maxChars);
    }
    if (line) out.push(line);
  }
  return out;
}

const CATEGORY_ORDER = [
  '적혈구/빈혈',
  '백혈구/염증',
  '혈소판/지혈',
  '간 기능',
  '신장 기능',
  '혈당/단백/전해질',
  '기타',
];

export async function generateBloodReportPdfBytes(
  report: BloodReportRecord
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = findKoreanFont();
  const font: PDFFont = await pdfDoc.embedFont(fontBytes, { subset: true });

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 34;
  const contentW = pageWidth - margin * 2;

  const black = rgb(0.1, 0.12, 0.16);
  const darkSlate = rgb(0.2, 0.25, 0.33);
  const gray = rgb(0.42, 0.45, 0.5);
  const lineGray = rgb(0.83, 0.85, 0.89);
  const headerBg = rgb(0.95, 0.96, 0.98);
  const cbcBg = rgb(0.91, 0.95, 1.0);
  const chemBg = rgb(0.95, 0.92, 1.0);
  const indigoBg = rgb(0.94, 0.95, 1.0);
  const highBg = rgb(1.0, 0.94, 0.95);
  const lowBg = rgb(1.0, 0.97, 0.91);
  const red = rgb(0.82, 0.14, 0.2);
  const amber = rgb(0.76, 0.44, 0.04);
  const green = rgb(0.06, 0.55, 0.34);
  const blue = rgb(0.12, 0.34, 0.78);
  const purple = rgb(0.42, 0.16, 0.72);

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 38;

  const addNewPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    y = pageHeight - 38;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 42) {
      addNewPage();
    }
  };

  // 상단 병원명 및 제목
  page.drawText(`${report.hospital_name || '동물병원'} · 혈액검사 결과 리포트`, {
    x: margin,
    y,
    size: 9,
    font,
    color: blue,
  });
  y -= 22;

  const abnormalCount = report.items.filter((i) => i.status !== 'normal').length;
  const normalCount = report.items.length - abnormalCount;

  const title = `${report.pet_name}${report.pet_breed ? ` (${report.pet_breed})` : ''} 혈액검사 보고서`;
  page.drawText(title, {
    x: margin,
    y,
    size: 16,
    font,
    color: black,
  });
  y -= 18;

  // 요약 바
  const reportHistoryDates = Array.from(
    new Set(
      report.items
        .flatMap((i) => (i.history ?? []).map((p) => p.date))
        .filter(Boolean)
    )
  ).sort();
  const hasMultipleDates = reportHistoryDates.length >= 2;
  const summaryLines = hasMultipleDates
    ? [
        `검사 기간: ${reportHistoryDates[0]} ~ ${
          reportHistoryDates[reportHistoryDates.length - 1]
        } (${reportHistoryDates.length}회)   |   최근 검사일: ${
          report.test_date
        }   |   담당 수의사: ${report.vet_name || '-'}`,
        `전체 ${report.items.length}항목 (정상 ${normalCount} / 주의 ${abnormalCount})`,
      ]
    : [
        `검사 일자: ${report.test_date}   |   담당 수의사: ${
          report.vet_name || '-'
        }   |   전체 ${report.items.length}항목 (정상 ${normalCount} / 주의 ${abnormalCount})`,
      ];
  const summaryBarH = summaryLines.length > 1 ? 36 : 24;
  page.drawRectangle({
    x: margin,
    y: y - summaryBarH + 2,
    width: contentW,
    height: summaryBarH,
    color: headerBg,
    borderColor: lineGray,
    borderWidth: 0.6,
  });
  summaryLines.forEach((lineText, lineIdx) => {
    page.drawText(lineText, {
      x: margin + 10,
      y: y - (summaryLines.length > 1 ? 14 + lineIdx * 13 : 14),
      size: summaryLines.length > 1 ? 8.5 : 9,
      font,
      color: black,
    });
  });
  y -= summaryBarH + 8;

  // 수의사 종합 소견
  if (report.vet_comment?.trim()) {
    const commentLines = wrapLines(report.vet_comment, 64);
    const boxH = 22 + commentLines.length * 13;
    ensureSpace(boxH + 10);
    page.drawRectangle({
      x: margin,
      y: y - boxH,
      width: contentW,
      height: boxH,
      color: indigoBg,
      borderColor: rgb(0.76, 0.81, 0.96),
      borderWidth: 0.7,
    });
    page.drawText('■ 수의사 종합 소견', {
      x: margin + 10,
      y: y - 14,
      size: 9,
      font,
      color: blue,
    });
    let cy = y - 28;
    for (const ln of commentLines) {
      page.drawText(ln, { x: margin + 10, y: cy, size: 8.5, font, color: black });
      cy -= 13;
    }
    y -= boxH + 14;
  }

  // 패널별 그룹 (CBC → Chemistry → 기타)
  const panelOrder = ['CBC', 'Chemistry', '기타'];
  const groupedByPanel = new Map<string, BloodTestItem[]>();
  for (const item of report.items) {
    const p = item.panel || '기타';
    if (!groupedByPanel.has(p)) groupedByPanel.set(p, []);
    groupedByPanel.get(p)!.push(item);
  }

  const orderedPanels = Array.from(groupedByPanel.entries()).sort((a, b) => {
    const ia = panelOrder.indexOf(a[0]);
    const ib = panelOrder.indexOf(b[0]);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  // 테이블 컬럼 위치
  const colNameX = margin + 6;
  const colValX = margin + 154;
  const colRefX = margin + 224;
  const colStatX = margin + 296;
  const colDescX = margin + 342;

  const drawTableHeader = () => {
    ensureSpace(22);
    page.drawRectangle({
      x: margin,
      y: y - 17,
      width: contentW,
      height: 17,
      color: headerBg,
      borderColor: lineGray,
      borderWidth: 0.5,
    });
    page.drawText('항목명 (약어)', { x: colNameX, y: y - 12, size: 7.8, font, color: darkSlate });
    page.drawText('결과값', { x: colValX, y: y - 12, size: 7.8, font, color: darkSlate });
    page.drawText('정상범위', { x: colRefX, y: y - 12, size: 7.8, font, color: darkSlate });
    page.drawText('판정', { x: colStatX, y: y - 12, size: 7.8, font, color: darkSlate });
    page.drawText('보호자 안내 설명', { x: colDescX, y: y - 12, size: 7.8, font, color: darkSlate });
    y -= 17;
  };

  for (const [panelName, panelItems] of orderedPanels) {
    ensureSpace(64);

    // 패널 대제목 바
    const isCbc = panelName === 'CBC';
    const isChem = panelName === 'Chemistry';
    const panelTitle = isCbc
      ? 'CBC (혈구검사)'
      : isChem
        ? 'Chemistry (혈청화학검사)'
        : '기타 검사';
    const panelBg = isCbc ? cbcBg : isChem ? chemBg : headerBg;
    const panelColor = isCbc ? blue : isChem ? purple : darkSlate;
    const panelAbn = panelItems.filter((i) => i.status !== 'normal').length;

    page.drawRectangle({
      x: margin,
      y: y - 20,
      width: contentW,
      height: 22,
      color: panelBg,
      borderColor: panelColor,
      borderWidth: 0.7,
    });
    page.drawText(`■ ${panelTitle}`, {
      x: margin + 8,
      y: y - 13,
      size: 10,
      font,
      color: panelColor,
    });
    page.drawText(
      `총 ${panelItems.length}항목${panelAbn > 0 ? ` · 주의 ${panelAbn}건` : ' · 모두 정상'}`,
      {
        x: margin + contentW - 115,
        y: y - 13,
        size: 8,
        font,
        color: panelAbn > 0 ? red : green,
      }
    );
    y -= 28;

    // 패널 내부를 카테고리별(적혈구/빈혈, 백혈구/염증, 혈소판/지혈, 간 기능, 신장 기능...)로 세분화
    const groupedByCat = new Map<string, BloodTestItem[]>();
    for (const item of panelItems) {
      const cat = item.category || '기타';
      if (!groupedByCat.has(cat)) groupedByCat.set(cat, []);
      groupedByCat.get(cat)!.push(item);
    }

    const orderedCats = Array.from(groupedByCat.entries()).sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a[0]);
      const ib = CATEGORY_ORDER.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    for (const [catName, catItems] of orderedCats) {
      // 카테고리 제목 + 테이블 헤더 + 최소 1행(추이 포함 28px) 공간 확보
      ensureSpace(64);

      const catAbn = catItems.filter((i) => i.status !== 'normal').length;

      // 카테고리 서브 헤더 (좌측 컬러 액센트 바)
      page.drawRectangle({
        x: margin,
        y: y - 14,
        width: 3.5,
        height: 13,
        color: catAbn > 0 ? red : panelColor,
      });
      page.drawText(`${catName} (${catItems.length})`, {
        x: margin + 9,
        y: y - 11,
        size: 9,
        font,
        color: black,
      });
      if (catAbn > 0) {
        page.drawText(`주의 ${catAbn}건`, {
          x: margin + 125,
          y: y - 11,
          size: 8,
          font,
          color: red,
        });
      }
      y -= 18;

      drawTableHeader();

      for (const item of catItems) {
        const historyPoints =
          item.history && item.history.length >= 2 ? item.history : null;
        const rowH = historyPoints ? 28 : 18;
        if (y - rowH < 42) {
          addNewPage();
          page.drawText(`${catName} (계속)`, {
            x: margin,
            y: y - 10,
            size: 8.5,
            font,
            color: gray,
          });
          y -= 16;
          drawTableHeader();
        }

        const isHigh = item.status === 'high';
        const isLow = item.status === 'low';
        const bgColor = isHigh ? highBg : isLow ? lowBg : undefined;

        page.drawRectangle({
          x: margin,
          y: y - rowH,
          width: contentW,
          height: rowH,
          color: bgColor,
          borderColor: lineGray,
          borderWidth: 0.4,
        });

        const nameStr = truncateText(
          `${item.name_ko || item.code} (${item.code})`,
          22
        );
        const valStr = truncateText(
          `${item.value_text}${item.unit ? ` ${item.unit}` : ''}`,
          12
        );
        const refStr = truncateText(item.ref_text || '-', 13);
        const statStr = isHigh ? '높음 ▲' : isLow ? '낮음 ▼' : '정상';
        const statColor = isHigh ? red : isLow ? amber : green;
        const descStr = truncateText(item.description || '-', 28);
        const mainY = historyPoints ? y - 11.5 : y - 12.5;

        page.drawText(nameStr, {
          x: colNameX,
          y: mainY,
          size: 7.8,
          font,
          color: black,
        });
        page.drawText(valStr, {
          x: colValX,
          y: mainY,
          size: 8,
          font,
          color: isHigh ? red : isLow ? amber : black,
        });
        page.drawText(refStr, {
          x: colRefX,
          y: mainY,
          size: 7.5,
          font,
          color: gray,
        });
        page.drawText(statStr, {
          x: colStatX,
          y: mainY,
          size: 7.8,
          font,
          color: statColor,
        });
        page.drawText(descStr, {
          x: colDescX,
          y: mainY,
          size: 7.5,
          font,
          color: gray,
        });

        if (historyPoints) {
          const trendLine = `추이: ${historyPoints
            .map((p) => `${formatShortDate(p.date)} ${p.value_text}`)
            .join(' → ')}`;
          const trendStr = truncateToWidth(
            trendLine,
            contentW - 16,
            font,
            6.8
          );
          page.drawText(trendStr, {
            x: colNameX,
            y: y - 23,
            size: 6.8,
            font,
            color: gray,
          });
        }

        y -= rowH;
      }

      y -= 10;
    }

    y -= 6;
  }

  // 하단 푸터
  const pages = pdfDoc.getPages();
  pages.forEach((p, idx) => {
    p.drawText(
      `${report.hospital_name} · 본 리포트는 보호자 이해를 돕기 위한 안내 자료입니다. (${idx + 1}/${pages.length})`,
      { x: margin, y: 20, size: 7.5, font, color: gray }
    );
  });

  return pdfDoc.save();
}
