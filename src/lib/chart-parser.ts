import { getDocumentProxy } from 'unpdf';
import { lookupBloodDict } from './blood-dict';
import type { BloodTestHistoryPoint, BloodTestItem } from './types';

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

// fSAA 등 참고범위가 없는 행의 SAA 기본 참고범위
const SAA_REF_MIN = 0;
const SAA_REF_MAX = 5;
const SAA_REF_TEXT = '< 5.0';

function normalizeValueText(raw: string): string {
  return raw.replace(/\s+/g, '');
}

function isMedicalUnit(unit: string): boolean {
  const u = unit.trim().toLowerCase();
  if (!u) return false;
  if (u.includes('/')) return true;
  return ['fl', 'pg', '%', 'mmol', 'meq', 'ug'].includes(u);
}

function parseLabHeader(line: string): {
  date: string;
  datetime: string;
  equipment: string;
} | null {
  const m = line.match(
    /^(\d{4}-\d{2}-\d{2})\s+(?:(오전|오후)\s*)?(\d{1,2}):(\d{2}):(\d{2})\s+(.+)$/
  );
  if (!m) return null;

  const date = m[1];
  const ampm = m[2];
  const hh = parseInt(m[3], 10);
  const mm = m[4];
  const ss = m[5];

  let hour24 = hh;
  if (ampm === '오전') {
    hour24 = hh === 12 ? 0 : hh;
  } else if (ampm === '오후') {
    hour24 = hh === 12 ? 12 : hh < 12 ? hh + 12 : hh;
  }

  return {
    date,
    datetime: `${date} ${String(hour24).padStart(2, '0')}:${mm}:${ss}`,
    equipment: m[6],
  };
}

interface ParsedMeasurement {
  rawCode: string;
  valueText: string;
  unit: string;
  refMin: number | null;
  refMax: number | null;
  refText: string;
  status: 'low' | 'normal' | 'high';
}

interface AggregatedBloodItem {
  item: BloodTestItem;
  history: BloodTestHistoryPoint[];
  seenKeys: Set<string>;
  latestKey: string;
}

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
  let currentDate = '';
  let currentDatetime = '';
  let latestLabKey = '';
  const labDates = new Set<string>();
  const aggregated = new Map<string, AggregatedBloodItem>();
  const orderedCodes: string[] = [];

  const recordMeasurement = (rawCode: string, measurement: ParsedMeasurement) => {
    const dict = lookupBloodDict(rawCode);
    const code = dict?.code || rawCode;
    const valueText = normalizeValueText(measurement.valueText);
    const numVal = parseFloat(valueText.replace(/^[<>]/, ''));
    const value = Number.isFinite(numVal) ? numVal : null;

    const itemFields: Omit<BloodTestItem, 'history'> = {
      code,
      name_ko: dict?.name_ko || rawCode,
      panel:
        currentPanel !== '기타' ? currentPanel : dict?.panel || '기타',
      category: dict?.category || '기타',
      value,
      value_text: valueText,
      unit: measurement.unit,
      ref_min: measurement.refMin,
      ref_max: measurement.refMax,
      ref_text: measurement.refText,
      status: measurement.status,
      description: dict?.description || '',
    };

    const key = currentDatetime || currentDate;
    const historyPoint: BloodTestHistoryPoint = {
      date: currentDate,
      ...(currentDatetime ? { datetime: currentDatetime } : {}),
      value,
      value_text: valueText,
      status: measurement.status,
    };

    let agg = aggregated.get(code);
    if (!agg) {
      agg = {
        item: { ...itemFields },
        history: [],
        seenKeys: new Set<string>(),
        latestKey: key,
      };
      aggregated.set(code, agg);
      orderedCodes.push(code);
    } else if (!key || key >= agg.latestKey) {
      Object.assign(agg.item, itemFields);
      agg.latestKey = key;
    }

    if (!key || !agg.seenKeys.has(key)) {
      if (key) agg.seenKeys.add(key);
      agg.history.push(historyPoint);
    }
  };

  for (const line of lines) {
    // 검사 날짜 + 장비명 헤더: 예) 2026-12-14 오전 10:11:08 ProCyte_One
    const labHeader = parseLabHeader(line);
    if (labHeader) {
      currentDate = labHeader.date;
      currentDatetime = labHeader.datetime;
      labDates.add(labHeader.date);
      if (!latestLabKey || labHeader.datetime > latestLabKey) {
        latestLabKey = labHeader.datetime;
        patient.test_date = labHeader.date;
      }
      currentPanel = detectPanelFromEquipment(labHeader.equipment);
      continue;
    }

    // 테이블 헤더 스킵
    if (line.startsWith('검사명') && line.includes('결과값')) continue;

    // 수치 행 패턴 (MIN/MAX/Description 포함):
    // 예1: WBC * 12.65 - 5.05 18.60 Normal
    // 예2: ALP 235 U/L ▲ 18 214 High
    // 예3: AST 77 ▲ 0 50 High
    // 예4: RDW 23.7 ▲ 13.7 22.1 High
    const rowM = line.match(
      /^([A-Za-z0-9%/_.-]+)\s+\*?\s*([<>]\s*[0-9]+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s+(?:([A-Za-z0-9/%µμ]+)\s+)?(?:-|▲|▼|H|L)?\s*([0-9]+(?:\.[0-9]+)?)\s+([0-9]+(?:\.[0-9]+)?)\s+(Normal|High|Low)\b/i
    );
    if (rowM) {
      const rawCode = rowM[1].trim();
      if (SKIP_RATIO_CODES.has(rawCode.toUpperCase())) continue;

      const rawUnit = (rowM[3] || '').trim();
      const unit = rawUnit === '-' ? '' : rawUnit;
      const refMin = parseFloat(rowM[4]);
      const refMax = parseFloat(rowM[5]);
      const descStatus = rowM[6].toLowerCase();
      const status: 'low' | 'normal' | 'high' =
        descStatus === 'high'
          ? 'high'
          : descStatus === 'low'
            ? 'low'
            : 'normal';

      recordMeasurement(rawCode, {
        rawCode,
        valueText: rowM[2],
        unit,
        refMin: Number.isFinite(refMin) ? refMin : null,
        refMax: Number.isFinite(refMax) ? refMax : null,
        refText: `${rowM[4]} ~ ${rowM[5]}`,
        status,
      });
      continue;
    }

    // MIN/MAX/Description 이 없는 행 (예: fSAA3.0 80.7 ug/mL, fSAA3.0 < 5.00 ug/mL)
    const looseM = line.match(
      /^([A-Za-z0-9%/_.-]+)\s+\*?\s*([<>]?\s*[0-9]+(?:\.[0-9]+)?)(?:\s+([A-Za-z0-9/%µμ]+))?$/
    );
    if (!looseM) continue;

    const rawCode = looseM[1].trim();
    if (SKIP_RATIO_CODES.has(rawCode.toUpperCase())) continue;

    const dict = lookupBloodDict(rawCode);
    const rawUnit = (looseM[3] || '').trim();
    if (!dict && !isMedicalUnit(rawUnit)) continue;

    const valueText = normalizeValueText(looseM[2]);
    const numVal = parseFloat(valueText.replace(/^[<>]/, ''));
    const value = Number.isFinite(numVal) ? numVal : null;
    const unit = rawUnit === '-' ? '' : rawUnit;
    const code = dict?.code || rawCode;

    if (code === 'SAA') {
      const status: 'low' | 'normal' | 'high' =
        valueText.startsWith('<') ||
        (value !== null && value < SAA_REF_MAX)
          ? 'normal'
          : 'high';
      recordMeasurement(rawCode, {
        rawCode,
        valueText,
        unit,
        refMin: SAA_REF_MIN,
        refMax: SAA_REF_MAX,
        refText: SAA_REF_TEXT,
        status,
      });
    } else {
      recordMeasurement(rawCode, {
        rawCode,
        valueText,
        unit,
        refMin: null,
        refMax: null,
        refText: '',
        status: 'normal',
      });
    }
  }

  // 코드별 히스토리 정렬 및 최신 측정값 기준으로 상위 필드 유지
  const items: BloodTestItem[] = [];
  for (const code of orderedCodes) {
    const agg = aggregated.get(code);
    if (!agg) continue;
    const sortedHistory = agg.history
      .slice()
      .sort((a, b) =>
        (a.datetime || a.date).localeCompare(b.datetime || b.date)
      );
    if (sortedHistory.length >= 2) {
      agg.item.history = sortedHistory;
    } else {
      delete agg.item.history;
    }
    items.push(agg.item);
  }

  // 3) 자동 보호자용 요약 소견 생성
  const abnormal = items.filter((i) => i.status !== 'normal');
  const historyDates = Array.from(labDates).sort();
  const fallbackDates = Array.from(
    new Set(
      items.flatMap((i) => (i.history ?? []).map((p) => p.date)).filter(Boolean)
    )
  ).sort();
  const allDates = historyDates.length >= 2 ? historyDates : fallbackDates;
  const normalizedItems = items.filter((i) => {
    const h = i.history;
    if (!h || h.length < 2) return false;
    const latest = h[h.length - 1];
    return (
      latest.status === 'normal' &&
      h.slice(0, -1).some((p) => p.status !== 'normal')
    );
  });

  let summary = '';
  if (items.length > 0) {
    let baseSummary = '';
    if (abnormal.length === 0) {
      baseSummary = `총 ${items.length}개 혈액검사 항목이 모두 정상 범위로 확인되었습니다.`;
    } else {
      const abnCats = Array.from(new Set(abnormal.map((i) => i.category)));
      const abnList = abnormal
        .map((i) => `${i.code}(${i.status === 'high' ? '높음' : '낮음'})`)
        .join(', ');
      baseSummary = `총 ${items.length}개 항목 중 ${items.length - abnormal.length}개는 정상이며, ${abnCats.join('·')} 관련 ${abnormal.length}개 항목(${abnList})이 참고 범위를 벗어나 수의사와 함께 확인이 필요합니다.`;
    }

    const trendBits: string[] = [];
    if (allDates.length >= 2) {
      trendBits.push(
        `검사 기간 ${allDates[0]} ~ ${allDates[allDates.length - 1]} (${allDates.length}회 검사)`
      );
    }
    if (normalizedItems.length > 0) {
      const codes = normalizedItems.map((i) => i.code);
      const shown = codes.slice(0, 3).join('·');
      const suffix = codes.length >= 3 ? ' 등' : '';
      trendBits.push(`${shown}${suffix} ${codes.length}개 항목 정상화`);
    }
    summary = trendBits.length
      ? `${trendBits.join(' · ')}. ${baseSummary}`
      : baseSummary;
  }

  return { patient, items, summary };
}
