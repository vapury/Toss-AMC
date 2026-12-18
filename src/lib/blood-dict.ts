export interface BloodDictEntry {
  code: string;
  name_ko: string;
  panel: 'CBC' | 'Chemistry' | '기타';
  category:
    | '적혈구/빈혈'
    | '백혈구/염증'
    | '혈소판/지혈'
    | '간 기능'
    | '신장 기능'
    | '혈당/단백/전해질'
    | '기타';
  description: string;
}

const RAW_DICT: Record<string, BloodDictEntry> = {
  // ===== CBC: 적혈구/빈혈 =====
  RBC: {
    code: 'RBC',
    name_ko: '적혈구 수',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '온몸에 산소를 운반하는 적혈구 개수 (낮으면 빈혈)',
  },
  HCT: {
    code: 'HCT',
    name_ko: '적혈구 용적',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '혈액 내 적혈구 비율 (빈혈·탈수 확인)',
  },
  HGB: {
    code: 'HGB',
    name_ko: '헤모글로빈',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '적혈구 속 산소를 나르는 혈색소 수치',
  },
  MCV: {
    code: 'MCV',
    name_ko: '적혈구 평균 크기',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '적혈구 한 개의 평균 크기',
  },
  MCH: {
    code: 'MCH',
    name_ko: '평균 혈색소량',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '적혈구 한 개에 담긴 혈색소 양',
  },
  MCHC: {
    code: 'MCHC',
    name_ko: '평균 혈색소 농도',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '적혈구 내 혈색소의 농도',
  },
  RDW: {
    code: 'RDW',
    name_ko: '적혈구 크기 편차',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '적혈구 크기가 얼마나 균일한지 나타냄',
  },
  RETIC: {
    code: 'RETIC',
    name_ko: '망상적혈구',
    panel: 'CBC',
    category: '적혈구/빈혈',
    description: '새로 만들어진 어린 적혈구 (골수 재생력)',
  },

  // ===== CBC: 백혈구/염증 =====
  WBC: {
    code: 'WBC',
    name_ko: '백혈구 수',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '염증·감염에 맞서 싸우는 면역 세포 총수',
  },
  NEU: {
    code: 'NEU',
    name_ko: '호중구',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '세균 감염이나 급성 염증 시 증가하는 백혈구',
  },
  LYM: {
    code: 'LYM',
    name_ko: '림프구',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '면역 반응 및 바이러스 방어를 담당하는 백혈구',
  },
  MONO: {
    code: 'MONO',
    name_ko: '단핵구',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '만성 염증·조직 회복 시 증가하는 백혈구',
  },
  EOS: {
    code: 'EOS',
    name_ko: '호산구',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '알레르기나 기생충 반응 시 올라가는 백혈구',
  },
  BASO: {
    code: 'BASO',
    name_ko: '호염기구',
    panel: 'CBC',
    category: '백혈구/염증',
    description: '알레르기 반응에 관여하는 백혈구',
  },

  // ===== CBC: 혈소판/지혈 =====
  PLT: {
    code: 'PLT',
    name_ko: '혈소판 수',
    panel: 'CBC',
    category: '혈소판/지혈',
    description: '출혈 시 피를 멎게 하는 지혈 세포 수치',
  },
  MPV: {
    code: 'MPV',
    name_ko: '혈소판 평균 크기',
    panel: 'CBC',
    category: '혈소판/지혈',
    description: '혈소판의 평균 크기 (생성 활성도 반영)',
  },
  PDW: {
    code: 'PDW',
    name_ko: '혈소판 크기 편차',
    panel: 'CBC',
    category: '혈소판/지혈',
    description: '혈소판 크기 분포의 균일도',
  },
  PCT: {
    code: 'PCT',
    name_ko: '혈소판 용적',
    panel: 'CBC',
    category: '혈소판/지혈',
    description: '혈액 내 혈소판이 차지하는 비율',
  },

  // ===== Chemistry: 간 기능 =====
  ALT: {
    code: 'ALT',
    name_ko: '간 효소 (ALT)',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간세포 손상이나 스트레스가 있을 때 상승',
  },
  AST: {
    code: 'AST',
    name_ko: '간·근육 효소 (AST)',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간이나 근육에 무리가 있을 때 올라가는 수치',
  },
  ALP: {
    code: 'ALP',
    name_ko: '담도·간 효소 (ALP)',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간·담낭 부담, 성장기 뼈 성장 시 상승 가능',
  },
  ALKP: {
    code: 'ALKP',
    name_ko: '담도·간 효소 (ALP)',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간·담낭 부담, 성장기 뼈 성장 시 상승 가능',
  },
  GGT: {
    code: 'GGT',
    name_ko: '담도 효소 (GGT)',
    panel: 'Chemistry',
    category: '간 기능',
    description: '담관 및 간담도계 상태를 확인하는 수치',
  },
  TBIL: {
    code: 'TBIL',
    name_ko: '총 빌리루빈',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간·담도 기능 및 황달 여부를 확인하는 수치',
  },
  NH3: {
    code: 'NH3',
    name_ko: '암모니아',
    panel: 'Chemistry',
    category: '간 기능',
    description: '간의 해독 능력을 확인하는 수치',
  },

  // ===== Chemistry: 신장 기능 =====
  BUN: {
    code: 'BUN',
    name_ko: '혈중 요소질소',
    panel: 'Chemistry',
    category: '신장 기능',
    description: '신장 노폐물 배출 기능 및 탈수 상태 확인',
  },
  CREA: {
    code: 'CREA',
    name_ko: '크레아티닌',
    panel: 'Chemistry',
    category: '신장 기능',
    description: '신장의 여과 기능을 대표하는 핵심 수치',
  },
  SDMA: {
    code: 'SDMA',
    name_ko: '조기 신장 수치',
    panel: 'Chemistry',
    category: '신장 기능',
    description: '신장 기능 저하를 가장 빠르게 감지하는 수치',
  },
  PHOS: {
    code: 'PHOS',
    name_ko: '인 (Phosphate)',
    panel: 'Chemistry',
    category: '신장 기능',
    description: '신장 기능 및 뼈 대사와 관련된 미네랄',
  },

  // ===== Chemistry: 혈당/단백/전해질 =====
  GLU: {
    code: 'GLU',
    name_ko: '혈당',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '혈액 속 포도당 농도 (당뇨·저혈당 확인)',
  },
  TP: {
    code: 'TP',
    name_ko: '총 단백질',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '영양 상태, 탈수 및 면역 단백질 총량',
  },
  ALB: {
    code: 'ALB',
    name_ko: '알부민',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '간에서 생성되는 핵심 영양·혈장 단백질',
  },
  GLOB: {
    code: 'GLOB',
    name_ko: '글로불린',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '면역 반응 및 염증과 관련된 단백질 수치',
  },
  CHOL: {
    code: 'CHOL',
    name_ko: '콜레스테롤',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '지방 대사 및 호르몬·간 상태 참고 수치',
  },
  TRIG: {
    code: 'TRIG',
    name_ko: '중성지방',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '혈중 지방 수치 (고지혈증·췌장염 참고)',
  },
  CA: {
    code: 'CA',
    name_ko: '칼슘',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '뼈·신경·근육 기능에 필수적인 전해질',
  },
  NA: {
    code: 'Na',
    name_ko: '나트륨',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '체내 수분 균형을 조절하는 전해질',
  },
  K: {
    code: 'K',
    name_ko: '칼륨',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '심장·근육 기능에 중요한 전해질',
  },
  CL: {
    code: 'Cl',
    name_ko: '염소',
    panel: 'Chemistry',
    category: '혈당/단백/전해질',
    description: '체액 산도 및 수분 균형 관련 전해질',
  },

  // ===== 기타 (췌장/염증/갑상선 등) =====
  AMYL: {
    code: 'AMYL',
    name_ko: '아밀라아제',
    panel: 'Chemistry',
    category: '기타',
    description: '췌장 및 소화 효소 관련 수치',
  },
  LIPA: {
    code: 'LIPA',
    name_ko: '리파아제',
    panel: 'Chemistry',
    category: '기타',
    description: '췌장 염증 및 지방 소화 효소 수치',
  },
  CRP: {
    code: 'CRP',
    name_ko: '염증 수치 (CRP)',
    panel: 'Chemistry',
    category: '기타',
    description: '체내 급성 염증 정도를 보여주는 수치',
  },
  SAA: {
    code: 'SAA',
    name_ko: '고양이 염증 수치',
    panel: 'Chemistry',
    category: '기타',
    description: '고양이의 급성 염증 정도를 보여주는 수치',
  },
  CPL: {
    code: 'cPL',
    name_ko: '강아지 췌장염 수치',
    panel: 'Chemistry',
    category: '기타',
    description: '강아지 췌장염 여부를 확인하는 특이 수치',
  },
  FPL: {
    code: 'fPL',
    name_ko: '고양이 췌장염 수치',
    panel: 'Chemistry',
    category: '기타',
    description: '고양이 췌장염 여부를 확인하는 특이 수치',
  },
  CK: {
    code: 'CK',
    name_ko: '근육 효소 (CK)',
    panel: 'Chemistry',
    category: '기타',
    description: '근육 손상이나 심한 운동 시 상승하는 수치',
  },
  LAC: {
    code: 'LAC',
    name_ko: '젖산 (Lactate)',
    panel: 'Chemistry',
    category: '기타',
    description: '조직 산소 공급 및 순환 상태 확인 수치',
  },
};

const ALIASES: Record<string, string> = {
  HEMATOCRIT: 'HCT',
  HEMOGLOBIN: 'HGB',
  RETICULOCYTES: 'RETIC',
  NEUTROPHILS: 'NEU',
  LYMPHOCYTES: 'LYM',
  MONOCYTES: 'MONO',
  EOSINOPHILS: 'EOS',
  BASOPHILS: 'BASO',
  PLATELETS: 'PLT',
  PLATELETCRIT: 'PCT',
  'TOTAL PROTEIN': 'TP',
  ALBUMIN: 'ALB',
  GLOBULIN: 'GLOB',
  GLUCOSE: 'GLU',
  CREATININE: 'CREA',
  CALCIUM: 'CA',
  PHOSPHATE: 'PHOS',
  AMMONIA: 'NH3',
  CHOLESTEROL: 'CHOL',
  TRIGLYCERIDES: 'TRIG',
  'FSAA3.0': 'SAA',
  FSAA: 'SAA',
  'F-SAA': 'SAA',
  CSAA: 'SAA',
  'C-SAA': 'SAA',
};

export function lookupBloodDict(rawCode: string): BloodDictEntry | null {
  const norm = rawCode.trim().toUpperCase();
  const canonical = ALIASES[norm] || norm;
  return RAW_DICT[canonical] || null;
}
