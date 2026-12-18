export type IdleTheme = 'blue' | 'emerald' | 'dark' | 'warm';

export interface HospitalSettings {
  id: number;
  hospital_name: string;
  vet_name: string;
  vet_license: string;
  qr_base_url?: string;
  idle_title?: string;
  idle_subtitle?: string;
  idle_theme?: IdleTheme;
  idle_image?: string;
  idle_show_clock?: number;
}

export interface BloodTestHistoryPoint {
  date: string;       // YYYY-MM-DD
  datetime?: string;  // YYYY-MM-DD HH:MM:SS (24h, for sorting)
  value: number | null;
  value_text: string;
  status: 'low' | 'normal' | 'high';
}

export interface BloodTestItem {
  code: string;
  name_ko: string;
  panel?: 'CBC' | 'Chemistry' | '기타';
  category: string;
  value: number | null;
  value_text: string;
  unit: string;
  ref_min: number | null;
  ref_max: number | null;
  ref_text: string;
  status: 'low' | 'normal' | 'high';
  description: string;
  history?: BloodTestHistoryPoint[];
}

export interface BloodReportRecord {
  id: string;
  status: 'sent' | 'archived';
  created_at: string;
  test_date: string;
  pet_name: string;
  pet_breed: string;
  hospital_name: string;
  vet_name: string;
  vet_comment: string;
  items: BloodTestItem[];
}

export interface SurgeryTemplate {
  id: number;
  name: string;
  diagnosis: string;
  necessity_and_method: string;
  side_effects: string;
  precautions: string;
  default_anesthesia: '흡입마취' | '주사마취';
  default_estimated_cost: string;
}

export type ConsentStatus = 'pending' | 'sent' | 'completed';

export interface ConsentRecord {
  id: string;
  status: ConsentStatus;
  created_at: string;
  completed_at: string | null;

  // 수술 기본 정보
  surgery_date: string;
  surgery_name: string;

  // 보호자 정보
  owner_name: string;
  owner_phone: string;
  owner_address: string;

  // 대상 동물 정보
  pet_name: string;
  pet_species: string;
  pet_breed: string;
  pet_age: string;
  pet_sex: string;
  pet_color: string;
  pet_notes: string;

  // 수의사 정보
  hospital_name: string;
  vet_name: string;
  vet_license: string;

  // 설명 및 동의 사항
  diagnosis: string;
  necessity_and_method: string;
  side_effects: string;
  precautions: string;
  anesthesia_type: '흡입마취' | '주사마취';
  estimated_cost: string;
  additional_cost_items: string;

  // 보호자 선택/체크 항목
  pre_test_consent: '동의' | '거부' | null;
  pre_test_refuse_ack: number; // 0 or 1
  cost_notified: number; // 0 or 1
  side_effects_ack: number; // 0 or 1
  precautions_ack: number; // 0 or 1

  // 보호자 자필 PNG (base64 data URL)
  hw_surgery_name: string | null;
  hw_agree_phrase: string | null;
  hw_pre_test_refuse: string | null;
  hw_signature: string | null;

  // 생성된 PDF 파일명
  pdf_filename: string | null;
}
