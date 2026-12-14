import { getDocumentProxy } from 'unpdf';
import { lookupBloodDict } from './blood-dict';
import type { BloodTestItem } from './types';

export interface ParsedChartPatient {
  owner_name: string;
  owner_phone: string;
  owner_address: string;
  pet_name: string;
  pet_species: string;
  pet_breed: string;
  pet_sex: string;
  pet_birth: string;
  pet_weight: string;
  test_date: string;
}

export interface ParsedChartResult {
  patient: ParsedChartPatient;
  items: BloodTestItem[];
  summary: string;
}

interface PositionedToken {
  str: string;
  x: number;
  y: number;
}

/**
 * PDF 각 페이지의 텍스트를 좌표(y 내림차순, x 오름차순)로 정렬해
 * 시각적 줄 단위로 복원합니다. (표/라벨 구조가 절대 뒤섞이지 않음)
 */
async function extractVisualLines(pdfBuffer: Uint8Array): Promise<string[]> {
  const pdf = await getDocumentProxy(pdfBuffer);
  const allLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const tokens: PositionedToken[] = [];

    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const str = String(raw.str).trim();
      if (!str) continue;
      const transform = (raw as { transform?: number[] }).transform;
      const x = transform ? transform[4] : 0;
      const y = transform ? transform[5] : 0;
      tokens.push({ str, x, y });
    }

    // y는 위→아래(내림차순), 같은 줄(y 차이 <= 3.5)은 x 좌→우(오름차순)
    tokens.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 3.5) return b.y - a.y;
      return a.x - b.x;
    });

    const rows: PositionedToken[][] = [];
    for (const tk of tokens) {
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow[0].y - tk.y) <= 3.5) {
        lastRow.push(tk);
      } else {
        rows.push([tk]);
      }
    }

    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);
      const line = row
        .map((t) => t.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (line) allLines.push(line);
    }
  }

  return allLines;
}

function normalizeSex(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (!s) return '';
  if (s.includes('cm') || s.includes('castrated') || (s.includes('중성') && s.includes('수'))) {
    return '중성화 수컷';
  }
  if (s.includes('sf') || s.includes('spayed') || (s.includes('중성') && s.includes('암'))) {
    return '중성화 암컷';
  }
  if (s.includes('female') || s.includes('암')) return '암컷';
  if (s.includes('male') || s.includes('수')) return '수컷';
  return '';
}

function normalizeSpecies(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s.includes('고양이') || s.includes('cat') || s.includes('feline')) return '고양이';
  if (s.includes('개') || s.includes('dog') || s.includes('canine')) return '개';
  return raw.trim() ? '기타' : '';
}

function detectPanelFromEquipment(headerLine: string): 'CBC' | 'Chemistry' | '기타' {
  const lower = headerLine.toLowerCase();
  if (
    lower.includes('procyte') ||
    lower.includes('cbc') ||
    lower.includes('lasercyte') ||
    lower.includes('bc-') ||
    lower.includes('hematology') ||
    lower.includes('exigo')
  ) {
    return 'CBC';
  }
  if (
    lower.includes('bionote') ||
    lower.includes('catalyst') ||
    lower.includes('chem') ||
    lower.includes('dri-chem') ||
    lower.includes('fuji') ||
    lower.includes('vetscan') ||
    lower.includes('vcheck')
  ) {
    return 'Chemistry';
  }
  return '기타';
}

// 정상범위가 없는 보조 비율 항목은 표에서 제외
const SKIP_RATIO_CODES = new Set([
  '%RETIC',
  '%NEU',
  '%LYM',
  '%MONO',
  '%EOS',
  '%BASO',
  'A/G',
  'B/C',
  'BUN/CREA',
  'ALB/GLOB',
]);

export async function parseChartPdf(pdfBuffer: Uint8Array): Promise<ParsedChartResult> {
  const lines = await extractVisualLines(pdfBuffer);

  const patient: ParsedChartPatient = {
    owner_name: '',
    owner_phone: '',
    owner_address: '',
    pet_name: '',
    pet_species: '',
    pet_breed: '',
    pet_sex: '',
    pet_birth: '',
    pet_weight: '',
    test_date: '',
  };

  // 1) 상단 환자 · 보호자 정보 추출
  for (const line of lines) {
    // 보호자번호: 489 보호자이름: 최이서 전화번호: 010-2100-7169
    const ownerNameM = line.match(/보호자이름\s*[:：]\s*([^\s]+)(?=\s+전화번호|\s*$)/);
    if (ownerNameM && !patient.owner_name) patient.owner_name = ownerNameM[1].trim();

    const phoneM = line.match(/전화번호\s*[:：]\s*([0-9\-]+)/);
    if (phoneM && !patient.owner_phone) patient.owner_phone = phoneM[1].trim();

    // 주소: 강원특별자치도 춘천시 ... (우측 병원 주소 제외)
    if (line.startsWith('주소') && !patient.owner_address) {
      const addrM = line.match(/^주소\s*[:：]\s*(.+)$/);
      if (addrM) {
        // 같은 줄 오른쪽에 병원 전화번호/주소가 붙은 경우 잘라냄
        patient.owner_address = addrM[1]
          .replace(/\s+\d{2,3}-\d{3,4}-\d{4}.*$/, '')
          .trim();
      }
    }

    // 동물번호: 915 동물이름: 리오
    const petNameM = line.match(/동물이름\s*[:：]\s*([^\s]+)/);
    if (petNameM && !patient.pet_name) patient.pet_name = petNameM[1].trim();

    // 종류: 개 품종: 폼스키
    const speciesM = line.match(/종류\s*[:：]\s*([^\s]+)/);
    if (speciesM && !patient.pet_species) {
      patient.pet_species = normalizeSpecies(speciesM[1]);
    }
    const breedM = line.match(/품종\s*[:：]\s*(.+?)(?=\s+(?:성별|생일|색상|RFID)|$)/);
    if (breedM && !patient.pet_breed) {
      patient.pet_breed = breedM[1]
        .replace(/\s+\d{1,3}-\d{1,3}\s*\([^)]*\).*$/, '')
        .trim();
    }

    // 성별: Male(수) 생일: 2026-06-03
    const sexM = line.match(/성별\s*[:：]\s*([^\s]+)/);
    if (sexM && !patient.pet_sex) patient.pet_sex = normalizeSex(sexM[1]);

    const birthM = line.match(/생일\s*[:：]\s*(\d{4}-\d{2}-\d{2})/);
    if (birthM && !patient.pet_birth) patient.pet_birth = birthM[1];

    // 현재체중: 2.6 Kg
    const weightM = line.match(/현재체중\s*[:：]\s*([0-9.]+\s*[Kk][Gg])/);
    if (weightM && !patient.pet_weight) {
      patient.pet_weight = weightM[1].replace(/\s+/g, '').toLowerCase();
    }
  }

  // 2) Lab 섹션 장비별 혈액검사 수치 추출
  let currentPanel: 'CBC' | 'Chemistry' | '기타' = '기타';
  const items: BloodTestItem[] = [];
  const seenCodes = new Set<string>();

  for (const line of lines) {
    // 검사 날짜 + 장비명 헤더: 예) 2026-12-14 오전 10:11:08 ProCyte_One
    const labHeaderM = line.match(/^(\d{4}-\d{2}-\d{2})\s+(?:오전|오후)?\s*\d{1,2}:\d{2}:\d{2}\s+(.+)$/);
    if (labHeaderM) {
      if (!patient.test_date) patient.test_date = labHeaderM[1];
      currentPanel = detectPanelFromEquipment(labHeaderM[2]);
      continue;
    }

    // 테이블 헤더 스킵
    if (line.startsWith('검사명') && line.includes('결과값')) continue;

    // 수치 행 패턴:
    // 예1: WBC * 12.65 - 5.05 18.60 Normal
    // 예2: ALP 235 U/L ▲ 18 214 High
    // 예3: AST 77 ▲ 0 50 High
    // 예4: RDW 23.7 ▲ 13.7 22.1 High
    const rowM = line.match(
      /^([A-Za-z0-9%/_-]+)\s+\*?\s*([<>]?[0-9]+(?:\.[0-9]+)?)\s+(?:([A-Za-z0-9/%µμ]+)\s+)?(?:-|▲|▼|H|L)?\s*([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)\s+(Normal|High|Low)\b/i
    );
    if (!rowM) continue;

    const rawCode = rowM[1].trim();
    if (SKIP_RATIO_CODES.has(rawCode.toUpperCase())) continue;

    const valueText = rowM[2].trim();
    const rawUnit = (rowM[3] || '').trim();
    const unit = rawUnit === '-' ? '' : rawUnit;
    const refMin = parseFloat(rowM[4]);
    const refMax = parseFloat(rowM[5]);
    const descStatus = rowM[6].toLowerCase();

    const numVal = parseFloat(valueText.replace(/^[<>]/, ''));
    const value = Number.isFinite(numVal) ? numVal : null;
    const status: 'low' | 'normal' | 'high' =
      descStatus === 'high'
        ? 'high'
        : descStatus === 'low'
          ? 'low'
          : 'normal';

    const dict = lookupBloodDict(rawCode);
    const code = dict?.code || rawCode;

    // 같은 코드 중복 방지 (최신 장비 값 우선하려면 덮어쓰기)
    const entry: BloodTestItem = {
      code,
      name_ko: dict?.name_ko || rawCode,
      panel: currentPanel !== '기타' ? currentPanel : dict?.panel || '기타',
      category: dict?.category || '기타',
      value,
      value_text: valueText,
      unit,
      ref_min: Number.isFinite(refMin) ? refMin : null,
      ref_max: Number.isFinite(refMax) ? refMax : null,
      ref_text: `${rowM[4]} ~ ${rowM[5]}`,
      status,
      description: dict?.description || '',
    };

    if (seenCodes.has(code)) {
      const idx = items.findIndex((x) => x.code === code);
      if (idx >= 0) items[idx] = entry;
    } else {
      seenCodes.add(code);
      items.push(entry);
    }
  }

  // 3) 자동 보호자용 요약 소견 생성
  const abnormal = items.filter((i) => i.status !== 'normal');
  let summary = '';
  if (items.length > 0) {
    if (abnormal.length === 0) {
      summary = `총 ${items.length}개 혈액검사 항목이 모두 정상 범위로 확인되었습니다.`;
    } else {
      const abnCats = Array.from(new Set(abnormal.map((i) => i.category)));
      const abnList = abnormal
        .map((i) => `${i.code}(${i.status === 'high' ? '높음' : '낮음'})`)
        .join(', ');
      summary = `총 ${items.length}개 항목 중 ${items.length - abnormal.length}개는 정상이며, ${abnCats.join('·')} 관련 ${abnormal.length}개 항목(${abnList})이 참고 범위를 벗어나 수의사와 함께 확인이 필요합니다.`;
    }
  }

  return { patient, items, summary };
}
