import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BloodReportRecord,
  BloodTestItem,
  ConsentRecord,
  HospitalSettings,
  SurgeryTemplate,
} from './types';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
export const PDF_DIR = process.env.PDF_DIR || path.join(DATA_DIR, 'pdfs');
export const INBOX_DIR = process.env.INBOX_DIR || path.join(DATA_DIR, 'inbox');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PDF_DIR)) {
  fs.mkdirSync(PDF_DIR, { recursive: true });
}
if (!fs.existsSync(INBOX_DIR)) {
  fs.mkdirSync(INBOX_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'consent.db');

const globalForDb = globalThis as unknown as {
  db?: DatabaseSync;
};

function initDb(): DatabaseSync {
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS hospital_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      hospital_name TEXT NOT NULL DEFAULT '우리동물병원',
      vet_name TEXT NOT NULL DEFAULT '김수의',
      vet_license TEXT NOT NULL DEFAULT '제 00000 호',
      gemini_api_key TEXT NOT NULL DEFAULT '',
      qr_base_url TEXT NOT NULL DEFAULT '',
      idle_title TEXT NOT NULL DEFAULT '',
      idle_subtitle TEXT NOT NULL DEFAULT '수의사가 안내 화면을 전송하면 자동으로 열립니다.',
      idle_theme TEXT NOT NULL DEFAULT 'blue',
      idle_image TEXT NOT NULL DEFAULT '',
      idle_show_clock INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS kiosk_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS blood_reports (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT NOT NULL,
      test_date TEXT NOT NULL,
      pet_name TEXT NOT NULL,
      pet_breed TEXT NOT NULL DEFAULT '',
      hospital_name TEXT NOT NULL DEFAULT '',
      vet_name TEXT NOT NULL DEFAULT '',
      vet_comment TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS surgery_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      diagnosis TEXT NOT NULL,
      necessity_and_method TEXT NOT NULL,
      side_effects TEXT NOT NULL,
      precautions TEXT NOT NULL,
      default_anesthesia TEXT NOT NULL DEFAULT '주사마취',
      default_estimated_cost TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS cost_chips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS consents (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      completed_at TEXT,

      surgery_date TEXT NOT NULL,
      surgery_name TEXT NOT NULL,

      owner_name TEXT NOT NULL,
      owner_phone TEXT NOT NULL DEFAULT '',
      owner_address TEXT NOT NULL DEFAULT '',

      pet_name TEXT NOT NULL,
      pet_species TEXT NOT NULL DEFAULT '개',
      pet_breed TEXT NOT NULL DEFAULT '',
      pet_age TEXT NOT NULL DEFAULT '',
      pet_sex TEXT NOT NULL DEFAULT '',
      pet_color TEXT NOT NULL DEFAULT '',
      pet_notes TEXT NOT NULL DEFAULT '',

      hospital_name TEXT NOT NULL,
      vet_name TEXT NOT NULL,
      vet_license TEXT NOT NULL,

      diagnosis TEXT NOT NULL DEFAULT '',
      necessity_and_method TEXT NOT NULL DEFAULT '',
      side_effects TEXT NOT NULL DEFAULT '',
      precautions TEXT NOT NULL DEFAULT '',
      anesthesia_type TEXT NOT NULL DEFAULT '주사마취',
      estimated_cost TEXT NOT NULL DEFAULT '',
      additional_cost_items TEXT NOT NULL DEFAULT '',

      pre_test_consent TEXT,
      pre_test_refuse_ack INTEGER NOT NULL DEFAULT 0,
      cost_notified INTEGER NOT NULL DEFAULT 0,
      side_effects_ack INTEGER NOT NULL DEFAULT 0,
      precautions_ack INTEGER NOT NULL DEFAULT 0,

      hw_surgery_name TEXT,
      hw_agree_phrase TEXT,
      hw_pre_test_refuse TEXT,
      hw_signature TEXT,

      pdf_filename TEXT
    );
  `);

  // 기존 DB 마이그레이션 (컬럼이 없으면 추가)
  try {
    db.exec(`ALTER TABLE consents ADD COLUMN additional_cost_items TEXT NOT NULL DEFAULT '';`);
  } catch {
    // 이미 존재하는 컬럼
  }
  try {
    db.exec(`ALTER TABLE cost_chips ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;`);
  } catch {
    // 이미 존재하는 컬럼
  }
  try {
    db.exec(`ALTER TABLE surgery_templates ADD COLUMN default_estimated_cost TEXT NOT NULL DEFAULT '';`);
  } catch {
    // 이미 존재하는 컬럼
  }
  try {
    db.exec(`ALTER TABLE hospital_settings ADD COLUMN gemini_api_key TEXT NOT NULL DEFAULT '';`);
  } catch {
    // 이미 존재하는 컬럼
  }
  try {
    db.exec(`ALTER TABLE hospital_settings ADD COLUMN qr_base_url TEXT NOT NULL DEFAULT '';`);
  } catch {
    // 이미 존재하는 컬럼
  }
  for (const colSql of [
    `ALTER TABLE hospital_settings ADD COLUMN idle_title TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE hospital_settings ADD COLUMN idle_subtitle TEXT NOT NULL DEFAULT '수의사가 안내 화면을 전송하면 자동으로 열립니다.';`,
    `ALTER TABLE hospital_settings ADD COLUMN idle_theme TEXT NOT NULL DEFAULT 'blue';`,
    `ALTER TABLE hospital_settings ADD COLUMN idle_image TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE hospital_settings ADD COLUMN idle_show_clock INTEGER NOT NULL DEFAULT 1;`,
  ]) {
    try {
      db.exec(colSql);
    } catch {
      // 이미 존재하는 컬럼
    }
  }

  // 기존 저장된 Gemini API 키가 있으면 보안상 비움
  try {
    db.exec(`UPDATE hospital_settings SET gemini_api_key = '' WHERE id = 1;`);
  } catch {
    // 컬럼 없음
  }

  // 기본 추가 진료비 칩 시드
  const chipCount = db
    .prepare('SELECT COUNT(*) as cnt FROM cost_chips')
    .get() as { cnt: number };
  if (chipCount.cnt === 0) {
    const insertChip = db.prepare('INSERT INTO cost_chips (label) VALUES (?)');
    for (const label of [
      '마취 전 검사',
      '발치 추가',
      '조직검사',
      '입원 연장',
      '응급처치/수혈',
      '내복약/넥카라',
      '수술 범위 확대',
    ]) {
      insertChip.run(label);
    }
  }

  // 기본 병원 설정 시드
  const settings = db
    .prepare('SELECT id FROM hospital_settings WHERE id = 1')
    .get();
  if (!settings) {
    db.prepare(
      `INSERT INTO hospital_settings (id, hospital_name, vet_name, vet_license)
       VALUES (1, '우리동물병원', '김수의', '제 12345 호')`
    ).run();
  }

  // 기본 수술 템플릿 시드 (대한수의사회 권고 양식 기반)
  const tplCount = db
    .prepare('SELECT COUNT(*) as cnt FROM surgery_templates')
    .get() as { cnt: number };

  if (tplCount.cnt === 0) {
    const defaultSideEffects =
      '1) 전신마취 도입 및 회복 과정에서 신경학적 문제(탈진, 경련 등), 심혈관계·호흡기계 문제(호흡부전, 서맥, 저혈압 등)가 발생할 수 있으며, 드물게 폐사하거나 회복이 지연될 수 있습니다.\n' +
      '2) 마취제 및 수술 스트레스로 인해 심장, 간, 신장 등 장기 기능에 영향을 미칠 수 있습니다.\n' +
      '3) 수술 부위를 핥거나 긁는 경우 염증·열개(벌어짐)·감염이 발생할 수 있으며, 필요 시 약물 치료 연장 또는 재수술이 필요할 수 있습니다.\n' +
      '4) 수술 중 예상치 못한 출혈이나 기저질환 악화가 발생할 수 있습니다.';

    const defaultPrecautions =
      '1) 수술 전 안내받은 시간(보통 8~12시간) 동안 반드시 금식(물 포함)을 지켜주세요.\n' +
      '2) 퇴원 후 실밥 제거 전까지 목욕을 금지하고, 처방된 넥카라를 반드시 착용시켜 주세요.\n' +
      '3) 처방된 내복약은 정해진 용법·용량에 따라 빠짐없이 급여해 주세요.\n' +
      '4) 수술 부위 출혈, 심한 부종, 구토, 무기력 등 이상 증상 발견 시 즉시 병원으로 연락해 주세요.';

    const insertTpl = db.prepare(`
      INSERT INTO surgery_templates (name, diagnosis, necessity_and_method, side_effects, precautions, default_anesthesia)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertTpl.run(
      '암컷 중성화 수술',
      '중성화 수술 (생식기 질환 예방)',
      '중성화 수술을 하지 않은 암컷은 노령 시 자궁축농증, 유선종양 등의 발생 가능성이 높습니다. 전신마취 하에 개복 후 난소와 자궁을 적출하고 봉합합니다.',
      defaultSideEffects,
      defaultPrecautions,
      '흡입마취'
    );

    insertTpl.run(
      '수컷 중성화 수술',
      '중성화 수술 (전립선·고환 질환 예방)',
      '전립선 비대증, 항문주위선종, 고환종양 예방 및 행동 교정을 위해 전신마취 하에 음낭 앞쪽을 절개하여 양측 고환을 적출하고 봉합합니다.',
      defaultSideEffects,
      defaultPrecautions,
      '흡입마취'
    );

    insertTpl.run(
      '슬개골 탈구 교정술',
      '슬개골 내측/외측 탈구',
      '슬개골 탈구로 인한 파행, 통증 및 관절염 진행을 방지하기 위해 전신마취 하에 활차구 성형술, 경골 조면 이식술 및 관절낭 봉합을 시행합니다.',
      defaultSideEffects + '\n5) 수술 후 과도한 활동 시 재탈구 또는 임플란트(핀) 이완이 발생할 수 있습니다.',
      defaultPrecautions + '\n5) 수술 후 최소 4~6주간 점프, 계단 오르내리기 등 격한 운동을 엄격히 제한해 주세요.',
      '흡입마취'
    );

    insertTpl.run(
      '치과 스케일링 및 발치',
      '치주염 및 치석 침착',
      '치석 및 염증성 치아로 인한 구강 통증, 치주 질환, 전신 감염을 예방하기 위해 전신마취 하에 초음파 스케일링, 치과 방사선 검사 및 필요 시 발치를 진행합니다.',
      defaultSideEffects + '\n5) 발치 후 일시적인 구강 출혈, 안면 부종, 구비강누공 등이 발생할 수 있습니다.',
      defaultPrecautions + '\n5) 발치한 경우 안내받은 기간 동안 부드러운 습식 사료(불린 사료)를 급여해 주세요.',
      '흡입마취'
    );
  }

  return db;
}

export function getDb(): DatabaseSync {
  if (!globalForDb.db) {
    globalForDb.db = initDb();
  }
  return globalForDb.db;
}

export function getHospitalSettings(): HospitalSettings {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, hospital_name, vet_name, vet_license, qr_base_url,
              idle_title, idle_subtitle, idle_theme, idle_image, idle_show_clock
       FROM hospital_settings WHERE id = 1`
    )
    .get() as unknown as HospitalSettings;
  return row;
}

export function updateHospitalSettings(
  patch: Partial<HospitalSettings>
): HospitalSettings {
  const db = getDb();
  const cur = getHospitalSettings();

  const hospital_name =
    typeof patch.hospital_name === 'string'
      ? patch.hospital_name
      : cur.hospital_name;
  const vet_name =
    typeof patch.vet_name === 'string' ? patch.vet_name : cur.vet_name;
  const vet_license =
    typeof patch.vet_license === 'string' ? patch.vet_license : cur.vet_license;
  const qr_base_url =
    typeof patch.qr_base_url === 'string'
      ? patch.qr_base_url.trim().replace(/\/+$/, '')
      : cur.qr_base_url || '';
  const idle_title =
    typeof patch.idle_title === 'string'
      ? patch.idle_title
      : cur.idle_title || '';
  const idle_subtitle =
    typeof patch.idle_subtitle === 'string'
      ? patch.idle_subtitle
      : cur.idle_subtitle || '';
  const idle_theme =
    typeof patch.idle_theme === 'string'
      ? patch.idle_theme
      : cur.idle_theme || 'blue';
  const idle_image =
    typeof patch.idle_image === 'string'
      ? patch.idle_image
      : cur.idle_image || '';
  const idle_show_clock =
    typeof patch.idle_show_clock === 'number'
      ? patch.idle_show_clock
      : cur.idle_show_clock ?? 1;

  db.prepare(
    `UPDATE hospital_settings
     SET hospital_name = ?, vet_name = ?, vet_license = ?, qr_base_url = ?,
         idle_title = ?, idle_subtitle = ?, idle_theme = ?, idle_image = ?, idle_show_clock = ?
     WHERE id = 1`
  ).run(
    hospital_name,
    vet_name,
    vet_license,
    qr_base_url,
    idle_title,
    idle_subtitle,
    idle_theme,
    idle_image,
    idle_show_clock
  );
  return getHospitalSettings();
}

export function getSurgeryTemplates(): SurgeryTemplate[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM surgery_templates ORDER BY id ASC')
    .all() as unknown as SurgeryTemplate[];
}

export function listConsents(limit = 50): ConsentRecord[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM consents ORDER BY created_at DESC LIMIT ?')
    .all(limit) as unknown as ConsentRecord[];
}

export function getConsentById(id: string): ConsentRecord | undefined {
  const db = getDb();
  return db
    .prepare('SELECT * FROM consents WHERE id = ?')
    .get(id) as unknown as ConsentRecord | undefined;
}

export function getActiveSentConsent(): ConsentRecord | undefined {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM consents WHERE status = 'sent' ORDER BY created_at DESC LIMIT 1`
    )
    .get() as unknown as ConsentRecord | undefined;
}

function parseBloodRow(row: Record<string, unknown>): BloodReportRecord {
  let items: BloodTestItem[] = [];
  try {
    items = JSON.parse(String(row.items_json || '[]'));
  } catch {
    items = [];
  }
  return {
    id: String(row.id),
    status: row.status === 'sent' ? 'sent' : 'archived',
    created_at: String(row.created_at),
    test_date: String(row.test_date),
    pet_name: String(row.pet_name),
    pet_breed: String(row.pet_breed || ''),
    hospital_name: String(row.hospital_name || ''),
    vet_name: String(row.vet_name || ''),
    vet_comment: String(row.vet_comment || ''),
    items,
  };
}

export function listBloodReports(limit = 30): BloodReportRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM blood_reports ORDER BY created_at DESC LIMIT ?')
    .all(limit);
  return rows.map(parseBloodRow);
}

export function getBloodReportById(id: string): BloodReportRecord | undefined {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM blood_reports WHERE id = ?')
    .get(id);
  return row ? parseBloodRow(row) : undefined;
}

export function getActiveSentBloodReport(): BloodReportRecord | undefined {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM blood_reports WHERE status = 'sent' ORDER BY created_at DESC LIMIT 1`
    )
    .get();
  return row ? parseBloodRow(row) : undefined;
}

export interface BloodFocusState {
  reportId: string;
  itemCode: string | null;
  panelFilter: 'all' | 'CBC' | 'Chemistry' | 'abnormal' | 'trend';
  subCategory: string | null;
  showQr: boolean;
  scrollTop: number | null;
  scrollRatio: number | null;
  seq: number;
}

export function setBloodFocusState(
  reportId: string,
  itemCode: string | null,
  panelFilter: 'all' | 'CBC' | 'Chemistry' | 'abnormal' | 'trend' = 'all',
  scrollRatio: number | null = null,
  scrollTop: number | null = null,
  subCategory: string | null = null,
  showQr = false
): BloodFocusState {
  const db = getDb();
  const prev = getBloodFocusState();
  const next: BloodFocusState = {
    reportId,
    itemCode,
    panelFilter,
    subCategory,
    showQr,
    scrollTop,
    scrollRatio,
    seq: (prev?.seq || 0) + 1,
  };
  db.prepare(
    `INSERT INTO kiosk_state (key, value) VALUES ('blood_focus', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(JSON.stringify(next));
  return next;
}

export interface KioskViewport {
  width: number;
  height: number;
}

const DEFAULT_KIOSK_VIEWPORT: KioskViewport = { width: 480, height: 800 };

function isDesktopWideViewport(w: number, h: number): boolean {
  return w > 900 && w > h;
}

export function setKioskViewport(width: number, height: number): KioskViewport {
  const w = Math.round(width);
  const h = Math.round(height);
  if (isDesktopWideViewport(w, h)) {
    return getKioskViewport();
  }
  const db = getDb();
  const safe: KioskViewport = {
    width: Math.max(320, Math.min(900, w)),
    height: Math.max(400, Math.min(1600, h)),
  };
  db.prepare(
    `INSERT INTO kiosk_state (key, value) VALUES ('kiosk_viewport', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(JSON.stringify(safe));
  return safe;
}

export function getKioskViewport(): KioskViewport {
  const db = getDb();
  const row = db
    .prepare(`SELECT value FROM kiosk_state WHERE key = 'kiosk_viewport'`)
    .get() as { value?: string } | undefined;
  if (!row?.value) return DEFAULT_KIOSK_VIEWPORT;
  try {
    const parsed = JSON.parse(row.value) as KioskViewport;
    if (
      !parsed?.width ||
      !parsed?.height ||
      isDesktopWideViewport(parsed.width, parsed.height)
    ) {
      return DEFAULT_KIOSK_VIEWPORT;
    }
    return parsed;
  } catch {
    return DEFAULT_KIOSK_VIEWPORT;
  }
}

export function clearBloodFocusState(): void {
  const db = getDb();
  db.prepare(`DELETE FROM kiosk_state WHERE key = 'blood_focus'`).run();
}

export function getBloodFocusState(): BloodFocusState | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT value FROM kiosk_state WHERE key = 'blood_focus'`)
    .get() as { value?: string } | undefined;
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value) as BloodFocusState;
  } catch {
    return null;
  }
}
