'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Send,
  FileText,
  Settings,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Pencil,
  Trash2,
  Plus,
  X,
  BookmarkPlus,
  Search,
  GripVertical,
  Activity,
  Monitor,
  MonitorOff,
  Upload,
  Sparkles,
  Loader2,
} from 'lucide-react';
import type {
  BloodTestItem,
  ConsentRecord,
  HospitalSettings,
  IdleTheme,
  SurgeryTemplate,
} from '@/lib/types';
import { searchBreeds } from '@/lib/breeds';
import BloodReportAdmin, {
  type ExternalBloodPayload,
  type ExtractedPatientInfo,
} from '@/components/BloodReportAdmin';

const EMPTY_TPL: Omit<SurgeryTemplate, 'id'> = {
  name: '',
  diagnosis: '',
  necessity_and_method: '',
  side_effects: '',
  precautions: '',
  default_anesthesia: '주사마취',
  default_estimated_cost: '',
};

function formatCurrency(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('ko-KR');
}

function formatPhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.startsWith('02')) {
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    if (digits.length <= 9)
      return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
    return `${digits.slice(0, 2)}-${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10)
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7, 11)}`;
}

type PostcodeConstructor = new (opts: {
  oncomplete: (data: {
    roadAddress: string;
    jibunAddress: string;
    buildingName?: string;
  }) => void;
}) => { open: () => void };

declare global {
  interface Window {
    kakao?: { Postcode?: PostcodeConstructor };
    daum?: { Postcode?: PostcodeConstructor };
  }
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<'consent' | 'blood'>('consent');
  const [settings, setSettings] = useState<HospitalSettings>({
    id: 1,
    hospital_name: '우리동물병원',
    vet_name: '김수의',
    vet_license: '제 12345 호',
    qr_base_url: '',
    idle_title: '',
    idle_subtitle: '수의사가 안내 화면을 전송하면 자동으로 열립니다.',
    idle_theme: 'blue',
    idle_image: '',
    idle_show_clock: 1,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showIdleModal, setShowIdleModal] = useState(false);
  const [templates, setTemplates] = useState<SurgeryTemplate[]>([]);
  const [consents, setConsents] = useState<ConsentRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [parsingChart, setParsingChart] = useState(false);
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // NAS inbox 폴더 새 차트 파일 감지 상태
  const [inboxFile, setInboxFile] = useState<{
    name: string;
    size: number;
    mtimeMs: number;
  } | null>(null);
  const [inboxBusy, setInboxBusy] = useState(false);
  const [externalBlood, setExternalBlood] =
    useState<ExternalBloodPayload | null>(null);

  // 템플릿 관리 모달 상태
  const [showTplModal, setShowTplModal] = useState(false);
  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplForm, setTplForm] = useState<Omit<SurgeryTemplate, 'id'>>(EMPTY_TPL);

  // 품종 자동완성 드롭다운
  const [breedOpen, setBreedOpen] = useState(false);

  // 나이 (년 / 개월)
  const [ageYears, setAgeYears] = useState('');
  const [ageMonths, setAgeMonths] = useState('');

  // 상세 주소 및 포커스 ref
  const [ownerAddressDetail, setOwnerAddressDetail] = useState('');
  const detailAddressRef = useRef<HTMLInputElement | null>(null);

  // 추가 진료비 칩 관리
  const [costChips, setCostChips] = useState<{ id: number; label: string }[]>([]);
  const [manageChips, setManageChips] = useState(false);
  const [newChipLabel, setNewChipLabel] = useState('');
  const [editingChipId, setEditingChipId] = useState<number | null>(null);
  const [editingChipLabel, setEditingChipLabel] = useState('');
  const [dragChipId, setDragChipId] = useState<number | null>(null);

  const [form, setForm] = useState({
    surgery_date: '',
    surgery_name: '',
    owner_name: '',
    owner_phone: '',
    owner_address: '',
    pet_name: '',
    pet_species: '개',
    pet_breed: '',
    pet_sex: '암컷',
    pet_color: '',
    pet_notes: '',
    diagnosis: '',
    necessity_and_method: '',
    side_effects: '',
    precautions: '',
    anesthesia_type: '주사마취' as '흡입마취' | '주사마취',
    estimated_cost: '',
    additional_cost_items: '',
  });

  const loadAll = async () => {
    const [sRes, tRes, cRes, chipRes] = await Promise.all([
      fetch('/api/settings', { cache: 'no-store' }),
      fetch('/api/templates', { cache: 'no-store' }),
      fetch('/api/consents', { cache: 'no-store' }),
      fetch('/api/cost-chips', { cache: 'no-store' }),
    ]);
    if (sRes.ok) setSettings(await sRes.json());
    if (tRes.ok) setTemplates(await tRes.json());
    if (cRes.ok) setConsents(await cRes.json());
    if (chipRes.ok) setCostChips(await chipRes.json());
  };

  useEffect(() => {
    setForm((prev) =>
      prev.surgery_date
        ? prev
        : { ...prev, surgery_date: new Date().toISOString().slice(0, 10) }
    );
    loadAll();
    const es = new EventSource('/api/kiosk/stream');
    es.onmessage = () => {
      fetch('/api/consents', { cache: 'no-store' })
        .then((r) => r.json())
        .then(setConsents)
        .catch(() => {});
    };

    // NAS inbox 폴더 새 PDF 파일 2.5초마다 감지
    const checkInbox = () => {
      fetch('/api/inbox', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const latest = data?.files?.[0] || null;
          setInboxFile((prev) => {
            if (!latest) return null;
            if (prev && prev.name === latest.name && prev.mtimeMs === latest.mtimeMs) {
              return prev;
            }
            return latest;
          });
        })
        .catch(() => {});
    };
    checkInbox();
    const inboxTimer = setInterval(checkInbox, 2500);

    return () => {
      es.close();
      clearInterval(inboxTimer);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const applyTemplate = (tpl: SurgeryTemplate) => {
    setForm((prev) => ({
      ...prev,
      surgery_name: tpl.name,
      diagnosis: tpl.diagnosis,
      necessity_and_method: tpl.necessity_and_method,
      side_effects: tpl.side_effects,
      precautions: tpl.precautions,
      anesthesia_type: tpl.default_anesthesia,
      estimated_cost: tpl.default_estimated_cost
        ? formatCurrency(tpl.default_estimated_cost)
        : prev.estimated_cost,
    }));
    showToast(`"${tpl.name}" 템플릿을 적용했습니다.`);
  };

  const openNewTemplateFromForm = () => {
    setEditingTplId(null);
    setTplForm({
      name: form.surgery_name || '',
      diagnosis: form.diagnosis || '',
      necessity_and_method: form.necessity_and_method || '',
      side_effects: form.side_effects || '',
      precautions: form.precautions || '',
      default_anesthesia: form.anesthesia_type,
      default_estimated_cost: form.estimated_cost || '',
    });
    setShowTplModal(true);
  };

  const openEditTemplate = (tpl: SurgeryTemplate) => {
    setEditingTplId(tpl.id);
    setTplForm({
      name: tpl.name,
      diagnosis: tpl.diagnosis,
      necessity_and_method: tpl.necessity_and_method,
      side_effects: tpl.side_effects,
      precautions: tpl.precautions,
      default_anesthesia: tpl.default_anesthesia,
      default_estimated_cost: tpl.default_estimated_cost || '',
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplForm.name.trim()) {
      showToast('템플릿 이름을 입력해 주세요.');
      return;
    }

    const url = editingTplId ? `/api/templates/${editingTplId}` : '/api/templates';
    const method = editingTplId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tplForm),
    });

    if (res.ok) {
      const tRes = await fetch('/api/templates', { cache: 'no-store' });
      if (tRes.ok) setTemplates(await tRes.json());
      setEditingTplId(null);
      setTplForm(EMPTY_TPL);
      showToast(editingTplId ? '템플릿을 수정했습니다.' : '새 템플릿을 저장했습니다.');
    }
  };

  const handleDeleteTemplate = async (id: number, name: string) => {
    if (!window.confirm(`"${name}" 템플릿을 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/templates/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
      if (editingTplId === id) {
        setEditingTplId(null);
        setTplForm(EMPTY_TPL);
      }
      showToast('템플릿을 삭제했습니다.');
    }
  };

  const handleAddChip = async () => {
    const label = newChipLabel.trim();
    if (!label) return;
    const res = await fetch('/api/cost-chips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    });
    if (res.ok) {
      const created = await res.json();
      setCostChips((prev) => [...prev, created]);
      setNewChipLabel('');
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || '추가에 실패했습니다.');
    }
  };

  const handleUpdateChip = async (id: number) => {
    const label = editingChipLabel.trim();
    if (!label) return;
    const res = await fetch(`/api/cost-chips/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label }),
    });
    if (res.ok) {
      setCostChips((prev) =>
        prev.map((c) => (c.id === id ? { ...c, label } : c))
      );
      setEditingChipId(null);
      setEditingChipLabel('');
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || '수정에 실패했습니다.');
    }
  };

  const handleDeleteChip = async (id: number) => {
    const res = await fetch(`/api/cost-chips/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setCostChips((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleDropChip = async (targetId: number) => {
    if (dragChipId === null || dragChipId === targetId) {
      setDragChipId(null);
      return;
    }
    const fromIdx = costChips.findIndex((c) => c.id === dragChipId);
    const toIdx = costChips.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDragChipId(null);
      return;
    }
    const reordered = [...costChips];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setCostChips(reordered);
    setDragChipId(null);

    await fetch('/api/cost-chips', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: reordered.map((c) => c.id) }),
    });
  };

  const adjustEstimatedCost = (delta: number) => {
    const current = Number(form.estimated_cost.replace(/\D/g, '') || '0');
    const next = Math.max(0, current + delta);
    setForm((prev) => ({
      ...prev,
      estimated_cost: next > 0 ? next.toLocaleString('ko-KR') : '',
    }));
  };

  const saveSettings = async () => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      setSettings(await res.json());
      setShowSettings(false);
      setShowIdleModal(false);
      showToast('설정이 저장되었습니다.');
    }
  };

  const handleIdleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      // 토스 프론트용으로 적당한 해상도(최대 1080px)로 가볍게 압축
      const img = new Image();
      img.onload = () => {
        const maxSide = 1080;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          setSettings((prev) => ({ ...prev, idle_image: dataUrl }));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const openAddressSearch = () => {
    const getPostcode = () => window.kakao?.Postcode || window.daum?.Postcode;

    const launch = () => {
      const Postcode = getPostcode();
      if (!Postcode) {
        showToast('주소 검색 스크립트를 불러오지 못했습니다. 수동으로 입력해 주세요.');
        return;
      }
      new Postcode({
        oncomplete: (data) => {
          const base = data.roadAddress || data.jibunAddress || '';
          const extra = data.buildingName ? ` (${data.buildingName})` : '';
          setForm((prev) => ({
            ...prev,
            owner_address: `${base}${extra}`.trim(),
          }));
          setTimeout(() => detailAddressRef.current?.focus(), 50);
        },
      }).open();
    };

    if (getPostcode()) {
      launch();
      return;
    }

    const script = document.createElement('script');
    script.src =
      'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
    script.async = true;
    script.onload = launch;
    script.onerror = () =>
      showToast('인터넷 연결을 확인하거나 주소를 수동으로 입력해 주세요.');
    document.head.appendChild(script);
  };

  const formatAge = () => {
    const y = ageYears.trim();
    const m = ageMonths.trim();
    if (y && m) return `${y}년 ${m}개월`;
    if (y) return `${y}년`;
    if (m) return `${m}개월`;
    return '';
  };

  const handleDeleteConsent = async (
    id: string,
    label: string,
    isCompleted: boolean
  ) => {
    const msg = isCompleted
      ? `"${label}" 완료된 동의서 및 PDF 파일을 삭제하시겠습니까?`
      : `"${label}" 동의서 전송을 취소하고 삭제하시겠습니까?`;
    if (!window.confirm(msg)) return;

    const res = await fetch(`/api/consents/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConsents((prev) => prev.filter((c) => c.id !== id));
      showToast(
        isCompleted
          ? 'PDF 동의서를 삭제했습니다.'
          : '동의서 전송을 취소하고 삭제했습니다.'
      );
    }
  };

  const applyExtractedPatient = (p: ExtractedPatientInfo) => {
    if (p.pet_birth && /^\d{4}-\d{2}-\d{2}$/.test(p.pet_birth)) {
      const birth = new Date(p.pet_birth);
      const now = new Date();
      let months =
        (now.getFullYear() - birth.getFullYear()) * 12 +
        (now.getMonth() - birth.getMonth());
      if (now.getDate() < birth.getDate()) months -= 1;
      if (months >= 0) {
        const y = Math.floor(months / 12);
        const m = months % 12;
        setAgeYears(y > 0 ? String(y) : '');
        setAgeMonths(m > 0 || y === 0 ? String(m) : '');
      }
    }
    setForm((prev) => ({
      ...prev,
      owner_name: p.owner_name || prev.owner_name,
      owner_phone: p.owner_phone
        ? formatPhoneNumber(p.owner_phone)
        : prev.owner_phone,
      owner_address: p.owner_address || prev.owner_address,
      pet_name: p.pet_name || prev.pet_name,
      pet_species:
        p.pet_species === '고양이' || p.pet_species === '개'
          ? p.pet_species
          : prev.pet_species,
      pet_breed: p.pet_breed || prev.pet_breed,
      pet_sex: p.pet_sex || prev.pet_sex,
      pet_notes: p.pet_weight ? `체중 ${p.pet_weight}` : prev.pet_notes,
    }));
    setOwnerAddressDetail('');
  };

  const handleParseConsentChartFile = (file: File) => {
    if (file.type !== 'application/pdf') {
      showToast('차트 PDF 파일만 업로드할 수 있습니다.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setParsingChart(true);
      try {
        const res = await fetch('/api/consents/parse-chart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileDataUrl: reader.result }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || '차트 분석에 실패했습니다.');
          return;
        }
        if (data.patient) {
          applyExtractedPatient(data.patient);
          showToast('차트에서 보호자·동물 정보를 자동 입력했습니다!');
        }
      } finally {
        setParsingChart(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInboxAction = async (action: 'apply' | 'delete') => {
    if (!inboxFile) return;
    setInboxBusy(true);
    try {
      const res = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: inboxFile.name, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || '파일 처리에 실패했습니다.');
        return;
      }

      setInboxFile(null);

      if (action === 'delete') {
        showToast('감지된 파일을 삭제했습니다.');
        return;
      }

      const patient: ExtractedPatientInfo | null = data.patient || null;
      const items: BloodTestItem[] = Array.isArray(data.items) ? data.items : [];
      const summary: string = data.summary || '';

      const hasPatient = Boolean(patient?.owner_name || patient?.pet_name);
      if (hasPatient && patient) {
        applyExtractedPatient(patient);
      }

      if (items.length > 0) {
        setExternalBlood((prev) => ({
          seq: (prev?.seq || 0) + 1,
          patient,
          items,
          summary,
        }));
      }

      if (hasPatient && items.length > 0) {
        showToast(
          `${patient?.pet_name || '환자'} 자동 입력 완료 (동의서 + 혈액검사 ${items.length}항목) · 원본 파일 삭제됨`
        );
      } else if (hasPatient) {
        showToast(
          `${patient?.pet_name || '환자'} 보호자·동물 정보 자동 입력 완료 · 원본 파일 삭제됨`
        );
      } else if (items.length > 0) {
        showToast(
          `혈액검사 ${items.length}항목 자동 입력 완료 · 원본 파일 삭제됨`
        );
      } else {
        showToast('파일을 처리하고 삭제했습니다.');
      }
    } finally {
      setInboxBusy(false);
    }
  };

  const handleResetKiosk = async () => {
    const res = await fetch('/api/kiosk/reset', { method: 'POST' });
    if (res.ok) {
      showToast('토스 프론트를 대기 화면으로 전환했습니다.');
      const cRes = await fetch('/api/consents', { cache: 'no-store' });
      if (cRes.ok) setConsents(await cRes.json());
    }
  };

  const handleSendToKiosk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.owner_name.trim() || !form.pet_name.trim() || !form.surgery_name.trim()) {
      showToast('보호자명, 동물 이름, 수술명은 필수입니다.');
      return;
    }
    setShowSendConfirm(true);
  };

  const confirmSendToKiosk = async () => {
    const fullAddress = [form.owner_address.trim(), ownerAddressDetail.trim()]
      .filter(Boolean)
      .join(' ');
    const formattedCost = form.estimated_cost.trim()
      ? `${form.estimated_cost.trim()}원`
      : '';

    setSubmitting(true);
    try {
      const res = await fetch('/api/consents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          owner_address: fullAddress,
          estimated_cost: formattedCost,
          pet_age: formatAge(),
          hospital_name: settings.hospital_name,
          vet_name: settings.vet_name,
          vet_license: settings.vet_license,
        }),
      });
      if (res.ok) {
        setShowSendConfirm(false);
        showToast('토스 프론트 단말기로 동의서를 전송했습니다!');
        const cRes = await fetch('/api/consents', { cache: 'no-store' });
        if (cRes.ok) setConsents(await cRes.json());
      }
    } finally {
      setSubmitting(false);
    }
  };

  const breedSuggestions = searchBreeds(form.pet_species, form.pet_breed);
  const activeConsents = consents.filter((c) => c.status !== 'completed');
  const completedConsents = consents.filter((c) => c.status === 'completed');

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* 상단 바 */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <Link href="/" className="text-lg font-bold text-blue-600">
            {settings.hospital_name}
          </Link>
          <span
            title={`버전: ${process.env.NEXT_PUBLIC_APP_VERSION || 'v1.0.0-dev'} · 커밋: ${process.env.NEXT_PUBLIC_BUILD_SHA || 'dev'} (${process.env.NEXT_PUBLIC_BUILD_TIME || 'local'})`}
            className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-mono font-semibold text-slate-600"
          >
            {process.env.NEXT_PUBLIC_APP_VERSION || 'v1.0.0-dev'}
            {process.env.NEXT_PUBLIC_BUILD_TIME
              ? ` · ${process.env.NEXT_PUBLIC_BUILD_TIME}`
              : ''}
          </span>
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('consent')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 transition-colors ${
                activeTab === 'consent'
                  ? 'bg-white text-blue-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-4 h-4" />
              수술 동의서
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('blood')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 transition-colors ${
                activeTab === 'blood'
                  ? 'bg-white text-indigo-600 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="w-4 h-4" />
              혈액검사 설명
            </button>
          </div>
          <button
            type="button"
            onClick={handleResetKiosk}
            className="text-xs sm:text-sm px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold flex items-center gap-1.5 transition-colors"
          >
            <MonitorOff className="w-4 h-4" />
            화면 내리기
          </button>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/kiosk?preview=1"
            target="_blank"
            className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center gap-1.5 text-slate-700"
          >
            <ExternalLink className="w-4 h-4" />
            키오스크 화면 미리보기
          </Link>
          <button
            type="button"
            onClick={() => setShowIdleModal(true)}
            className="text-sm px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center gap-1.5 font-medium"
          >
            <Monitor className="w-4 h-4" />
            대기 화면 설정
          </button>
          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className="text-sm px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center gap-1.5 font-medium"
          >
            <Settings className="w-4 h-4" />
            병원/수의사 설정
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-lg text-sm font-medium">
          {toast}
        </div>
      )}

      {/* NAS inbox 새 차트 PDF 감지 확인 팝업 */}
      {inboxFile && (
        <div className="fixed bottom-6 left-6 z-50 w-full max-w-sm bg-white rounded-2xl border-2 border-indigo-500 shadow-2xl p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-extrabold text-slate-900">
                새 차트 파일이 감지되었습니다
              </div>
              <div className="text-xs font-semibold text-indigo-700 truncate mt-0.5">
                {inboxFile.name}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                자동 입력할까요? 완료 후 원본 파일은 자동 삭제됩니다.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={inboxBusy}
              onClick={() => handleInboxAction('apply')}
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {inboxBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  분석 중...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  자동 입력하기
                </>
              )}
            </button>
            <button
              type="button"
              disabled={inboxBusy}
              onClick={() => handleInboxAction('delete')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-bold"
            >
              무시 · 삭제
            </button>
          </div>
        </div>
      )}

      {/* 병원 설정 패널 */}
      {showSettings && (
        <div className="max-w-7xl mx-auto px-6 pt-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                동물병원명
              </label>
              <input
                value={settings.hospital_name}
                onChange={(e) =>
                  setSettings({ ...settings, hospital_name: e.target.value })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                담당 수의사 성명
              </label>
              <input
                value={settings.vet_name}
                onChange={(e) =>
                  setSettings({ ...settings, vet_name: e.target.value })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                수의사 면허번호
              </label>
              <input
                value={settings.vet_license}
                onChange={(e) =>
                  setSettings({ ...settings, vet_license: e.target.value })
                }
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                QR 접속 주소
              </label>
              <input
                placeholder="https://oneulbom.synology.me"
                value={settings.qr_base_url || ''}
                onChange={(e) =>
                  setSettings({ ...settings, qr_base_url: e.target.value })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
            <button
              type="button"
              onClick={saveSettings}
              className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
            >
              저장
            </button>
          </div>
        </div>
      )}

      {activeTab === 'blood' ? (
        <BloodReportAdmin
          defaultPetName={form.pet_name}
          defaultPetBreed={form.pet_breed}
          externalBlood={externalBlood}
          onToast={showToast}
          onApplyPatientToConsent={(p: ExtractedPatientInfo) => {
            applyExtractedPatient(p);
            setActiveTab('consent');
            showToast('차트 환자·보호자 정보를 수술 동의서에 자동 입력했습니다.');
          }}
        />
      ) : (
      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 좌측: 동의서 작성 폼 */}
        <form
          onSubmit={handleSendToKiosk}
          className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm"
        >
          {/* 차트 PDF / 캡처 자동 입력 바 */}
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) handleParseConsentChartFile(file);
            }}
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/50 cursor-pointer transition-colors"
          >
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleParseConsentChartFile(file);
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-2.5 text-indigo-900">
              {parsingChart ? (
                <Loader2 className="w-5 h-5 text-indigo-600 animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-5 h-5 text-indigo-600 shrink-0" />
              )}
              <div className="text-xs sm:text-sm font-bold">
                {parsingChart
                  ? '차트 PDF에서 보호자·동물 정보를 추출하고 있습니다...'
                  : '차트 PDF 드래그 또는 클릭하여 보호자·동물 정보 자동 입력'}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold shrink-0">
              파일 선택
            </span>
          </label>
          {/* 빠른 수술 템플릿 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                자주 하는 수술 템플릿 빠른 선택
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openNewTemplateFromForm}
                  className="text-xs px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold flex items-center gap-1"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  현재 내용 템플릿 저장
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTplId(null);
                    setTplForm(EMPTY_TPL);
                    setShowTplModal(true);
                  }}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-semibold flex items-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  템플릿 관리
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm font-medium transition-colors"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          {/* 수술명 & 일시 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                오늘 진행할 수술명 *{' '}
                <span className="text-xs font-normal text-blue-600">
                  (보호자 화면에 따라쓰기 가이드로 표시됨)
                </span>
              </label>
              <input
                required
                placeholder="예: 암컷 중성화 수술"
                value={form.surgery_name}
                onChange={(e) =>
                  setForm({ ...form, surgery_name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                수술 일자
              </label>
              <input
                type="date"
                value={form.surgery_date}
                onChange={(e) =>
                  setForm({ ...form, surgery_date: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          {/* 보호자 정보 */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">보호자 정보</h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                required
                placeholder="보호자 성명 *"
                value={form.owner_name}
                onChange={(e) =>
                  setForm({ ...form, owner_name: e.target.value })
                }
                className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <input
                type="tel"
                inputMode="numeric"
                placeholder="연락처 (숫자만 입력)"
                value={form.owner_phone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    owner_phone: formatPhoneNumber(e.target.value),
                  })
                }
                className="sm:col-span-8 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <div className="sm:col-span-7 flex gap-1.5">
                <input
                  placeholder="기본 주소 (검색 또는 직접 입력)"
                  value={form.owner_address}
                  onChange={(e) =>
                    setForm({ ...form, owner_address: e.target.value })
                  }
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  onClick={openAddressSearch}
                  className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  주소 검색
                </button>
              </div>
              <input
                ref={detailAddressRef}
                placeholder="상세 주소 (예: 104동 4601호)"
                value={ownerAddressDetail}
                onChange={(e) => setOwnerAddressDetail(e.target.value)}
                className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* 대상 동물 정보 */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">대상 동물 정보</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <input
                required
                placeholder="동물 이름 *"
                value={form.pet_name}
                onChange={(e) => setForm({ ...form, pet_name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <select
                value={form.pet_species}
                onChange={(e) =>
                  setForm({ ...form, pet_species: e.target.value, pet_breed: '' })
                }
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="개">개 (Canine)</option>
                <option value="고양이">고양이 (Feline)</option>
                <option value="기타">기타</option>
              </select>

              {/* 품종 자동완성 검색 */}
              <div className="relative">
                <input
                  placeholder="품종 검색 (예: 비숑)"
                  value={form.pet_breed}
                  onFocus={() => setBreedOpen(true)}
                  onBlur={() => setTimeout(() => setBreedOpen(false), 150)}
                  onChange={(e) => {
                    setForm({ ...form, pet_breed: e.target.value });
                    setBreedOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (
                      breedOpen &&
                      breedSuggestions.length === 1 &&
                      form.pet_breed.trim() &&
                      (e.key === 'Tab' || e.key === 'Enter')
                    ) {
                      if (e.key === 'Enter') e.preventDefault();
                      setForm((prev) => ({
                        ...prev,
                        pet_breed: breedSuggestions[0],
                      }));
                      setBreedOpen(false);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                {breedOpen && breedSuggestions.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-20 py-1">
                    {breedSuggestions.map((b) => (
                      <li key={b}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setForm({ ...form, pet_breed: b });
                            setBreedOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-sm hover:bg-blue-50 hover:text-blue-700"
                        >
                          {b}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 나이 (n년 m개월) */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    placeholder="0"
                    value={ageYears}
                    onChange={(e) => setAgeYears(e.target.value)}
                    className="w-full pl-2.5 pr-6 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                    년
                  </span>
                </div>
                <div className="relative flex-1">
                  <input
                    type="number"
                    min={0}
                    max={11}
                    placeholder="0"
                    value={ageMonths}
                    onChange={(e) => setAgeMonths(e.target.value)}
                    className="w-full pl-2.5 pr-9 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                    개월
                  </span>
                </div>
              </div>

              <select
                value={form.pet_sex}
                onChange={(e) => setForm({ ...form, pet_sex: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="암컷">암컷 (Female)</option>
                <option value="중성화 암컷">중성화 암컷 (SF)</option>
                <option value="수컷">수컷 (Male)</option>
                <option value="중성화 수컷">중성화 수컷 (CM)</option>
              </select>
              <input
                placeholder="특이사항 (기저질환 등)"
                value={form.pet_notes}
                onChange={(e) =>
                  setForm({ ...form, pet_notes: e.target.value })
                }
                className="col-span-3 px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* 마취 & 예상 비용 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                마취 종류
              </label>
              <div className="flex gap-2">
                {(['주사마취', '흡입마취'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setForm({ ...form, anesthesia_type: type })}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium border ${
                      form.anesthesia_type === type
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                예상 진료비용
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => adjustEstimatedCost(-10000)}
                  className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-bold shrink-0"
                >
                  -1만원
                </button>
                <div className="relative flex-1">
                  <input
                    inputMode="numeric"
                    placeholder="350,000"
                    value={form.estimated_cost}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        estimated_cost: formatCurrency(e.target.value),
                      })
                    }
                    className="w-full pl-3 pr-8 py-2 rounded-lg border border-slate-300 text-sm text-right font-medium"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                    원
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => adjustEstimatedCost(10000)}
                  className="px-2.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold shrink-0"
                >
                  +1만원
                </button>
              </div>
            </div>
            <div className="sm:col-span-2 space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-600">
                  추가 진료비 발생 가능 항목
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setManageChips((v) => !v);
                    setEditingChipId(null);
                  }}
                  className="text-xs px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold"
                >
                  {manageChips ? '완료' : '항목 관리'}
                </button>
              </div>

              {!manageChips ? (
                <div className="flex flex-wrap gap-1.5">
                  {costChips.map((chip) => {
                    const active = form.additional_cost_items
                      .split(',')
                      .map((s) => s.trim())
                      .includes(chip.label);
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          const list = form.additional_cost_items
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const next = active
                            ? list.filter((x) => x !== chip.label)
                            : [...list, chip.label];
                          setForm({
                            ...form,
                            additional_cost_items: next.join(', '),
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex gap-1.5">
                    <input
                      placeholder="새 항목 이름"
                      value={newChipLabel}
                      onChange={(e) => setNewChipLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddChip();
                        }
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddChip}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      추가
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {costChips.map((chip) => (
                      <div
                        key={chip.id}
                        draggable={editingChipId !== chip.id}
                        onDragStart={() => setDragChipId(chip.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropChip(chip.id)}
                        onDragEnd={() => setDragChipId(null)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border text-xs transition-opacity ${
                          dragChipId === chip.id
                            ? 'opacity-40 border-blue-400'
                            : 'border-slate-200 cursor-grab active:cursor-grabbing'
                        }`}
                      >
                        {editingChipId !== chip.id && (
                          <GripVertical className="w-3 h-3 text-slate-300 shrink-0" />
                        )}
                        {editingChipId === chip.id ? (
                          <>
                            <input
                              value={editingChipLabel}
                              onChange={(e) =>
                                setEditingChipLabel(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleUpdateChip(chip.id);
                                }
                              }}
                              className="w-24 px-1.5 py-0.5 rounded border border-blue-400 text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateChip(chip.id)}
                              className="text-blue-600 font-bold px-1"
                            >
                              저장
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingChipId(null)}
                              className="text-slate-400 px-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-slate-800 font-medium">
                              {chip.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingChipId(chip.id);
                                setEditingChipLabel(chip.label);
                              }}
                              className="text-slate-400 hover:text-blue-600 p-0.5"
                              title="수정"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChip(chip.id)}
                              className="text-slate-400 hover:text-rose-600 p-0.5"
                              title="삭제"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <input
                placeholder="추가 진료비 발생 가능 항목 입력"
                value={form.additional_cost_items}
                onChange={(e) =>
                  setForm({ ...form, additional_cost_items: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* 법정 설명 항목 4가지 */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800">
              설명 및 동의 사항 (수의사법 제13조의2)
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                1. 진단명
              </label>
              <input
                value={form.diagnosis}
                onChange={(e) =>
                  setForm({ ...form, diagnosis: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                2. 수술의 필요성, 방법 및 내용
              </label>
              <textarea
                rows={2}
                value={form.necessity_and_method}
                onChange={(e) =>
                  setForm({ ...form, necessity_and_method: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                3. 예상되는 후유증 또는 부작용
              </label>
              <textarea
                rows={3}
                value={form.side_effects}
                onChange={(e) =>
                  setForm({ ...form, side_effects: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                4. 수술 전후 보호자 준수사항
              </label>
              <textarea
                rows={3}
                value={form.precautions}
                onChange={(e) =>
                  setForm({ ...form, precautions: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <Send className="w-5 h-5" />
            {submitting ? '전송 중...' : '토스 프론트 단말기로 전송하기'}
          </button>
        </form>

        {/* 우측: 동의서 현황(진행중) & PDF 보관함(완료) 분리 */}
        <div className="space-y-4 flex flex-col">
          {/* 1. 동의서 현황 (서명 대기 / 전송됨) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col max-h-[38vh]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <Clock className="w-4 h-4 text-amber-500" />
                동의서 현황 (서명 대기)
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-xs">
                  {activeConsents.length}
                </span>
              </h2>
              <button
                type="button"
                onClick={loadAll}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                title="새로고침"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
              {activeConsents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  서명 대기 중인 동의서가 없습니다.
                </p>
              ) : (
                activeConsents.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          {c.pet_name} ({c.owner_name})
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {c.surgery_name}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                          c.status === 'sent'
                            ? 'bg-amber-100 text-amber-700 animate-pulse'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {c.status === 'sent' ? '단말기 표시중' : '대기'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-amber-200/60">
                      <span>{c.surgery_date}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteConsent(
                            c.id,
                            `${c.pet_name}(${c.owner_name})`,
                            false
                          )
                        }
                        className="text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        전송 취소 / 삭제
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 2. 완료된 PDF 보관함 */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col flex-1 max-h-[46vh]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                <FileText className="w-4 h-4 text-emerald-600" />
                완료된 PDF 보관함
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs">
                  {completedConsents.length}
                </span>
              </h2>
            </div>

            <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
              {completedConsents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  완료된 PDF 동의서가 아직 없습니다.
                </p>
              ) : (
                completedConsents.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          {c.pet_name} ({c.owner_name})
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {c.surgery_name}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        완료
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                      <span className="text-slate-400">{c.surgery_date}</span>
                      <div className="flex items-center gap-3">
                        {c.pdf_filename && (
                          <a
                            href={`/api/consents/${c.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-600 font-semibold hover:underline flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            PDF 열기
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteConsent(
                              c.id,
                              `${c.pet_name}(${c.owner_name})`,
                              true
                            )
                          }
                          className="text-rose-500 hover:text-rose-700 font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          삭제
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>
      )}

      {/* 대기 화면 (화면보호기) 설정 모달 */}
      {showIdleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Monitor className="w-5 h-5 text-blue-600" />
                토스 프론트 대기 화면 설정
              </h2>
              <button
                type="button"
                onClick={() => setShowIdleModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 좌측: 설정 폼 */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    메인 제목
                  </label>
                  <input
                    placeholder={settings.hospital_name || '오늘봄동물병원'}
                    value={settings.idle_title || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, idle_title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    안내 문구
                  </label>
                  <textarea
                    rows={2}
                    placeholder="잠시만 기다려 주시면 진료 안내를 도와드리겠습니다."
                    value={settings.idle_subtitle || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        idle_subtitle: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    배경 테마
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'blue', label: '딥블루', cls: 'from-slate-800 to-indigo-900 text-white' },
                        { id: 'emerald', label: '에메랄드', cls: 'from-emerald-700 to-teal-900 text-white' },
                        { id: 'dark', label: '다크 슬레이트', cls: 'from-zinc-900 to-slate-900 text-white' },
                        { id: 'warm', label: '따뜻한 크림', cls: 'from-amber-50 to-orange-100 text-slate-900' },
                      ] as { id: IdleTheme; label: string; cls: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setSettings({ ...settings, idle_theme: t.id })
                        }
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold bg-gradient-to-br ${t.cls} border-2 transition-all ${
                          (settings.idle_theme || 'blue') === t.id
                            ? 'border-blue-500 ring-2 ring-blue-300'
                            : 'border-transparent opacity-80'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(settings.idle_show_clock ?? 1) === 1}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        idle_show_clock: e.target.checked ? 1 : 0,
                      })
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                  <span className="text-sm font-semibold text-slate-800">
                    현재 날짜 · 시간 시계 표시
                  </span>
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-600">
                      배경 이미지
                    </label>
                    {settings.idle_image && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettings({ ...settings, idle_image: '' })
                        }
                        className="text-xs text-rose-600 font-semibold hover:underline"
                      >
                        이미지 제거
                      </button>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600">
                    <Upload className="w-4 h-4" />
                    병원 로고 또는 배경 사진 선택
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleIdleImageUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* 우측: 실시간 미리보기 */}
              <div className="flex flex-col space-y-2">
                <span className="text-xs font-semibold text-slate-500">
                  미리보기
                </span>
                <div
                  style={
                    settings.idle_image
                      ? {
                          backgroundImage: `url(${settings.idle_image})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : undefined
                  }
                  className={`relative flex-1 min-h-[300px] rounded-2xl overflow-hidden flex flex-col items-center justify-center p-6 text-center shadow-inner ${
                    !settings.idle_image
                      ? settings.idle_theme === 'emerald'
                        ? 'bg-gradient-to-br from-emerald-700 to-teal-900 text-white'
                        : settings.idle_theme === 'dark'
                          ? 'bg-gradient-to-br from-zinc-900 to-slate-900 text-white'
                          : settings.idle_theme === 'warm'
                            ? 'bg-gradient-to-br from-amber-50 to-orange-100 text-slate-900'
                            : 'bg-gradient-to-br from-slate-800 via-blue-900 to-indigo-900 text-white'
                      : 'text-white'
                  }`}
                >
                  {settings.idle_image && (
                    <div className="absolute inset-0 bg-slate-900/55" />
                  )}
                  <div className="relative z-10 space-y-3">
                    {(settings.idle_show_clock ?? 1) === 1 && (
                      <div className="text-3xl font-extrabold tracking-tight opacity-95">
                        12:30
                      </div>
                    )}
                    <div className="text-lg font-extrabold">
                      {settings.idle_title?.trim() || settings.hospital_name}
                    </div>
                    <p className="text-xs opacity-80 whitespace-pre-line">
                      {settings.idle_subtitle ||
                        '수의사가 안내 화면을 전송하면 자동으로 열립니다.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowIdleModal(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold"
              >
                취소
              </button>
              <button
                type="button"
                onClick={saveSettings}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
              >
                저장 및 즉시 적용
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 단말기 전송 최종 확인 모달 */}
      {showSendConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                단말기로 전송하시겠습니까?
              </h2>
              <button
                type="button"
                onClick={() => setShowSendConfirm(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-sm">
              <div className="bg-slate-50 rounded-xl p-4 space-y-2 border border-slate-200">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">보호자</span>
                  <span className="font-bold text-slate-900">
                    {form.owner_name}
                    {form.owner_phone ? ` (${form.owner_phone})` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">반려동물</span>
                  <span className="font-bold text-slate-900">
                    {form.pet_name}
                    {form.pet_breed ? ` (${form.pet_breed})` : ''}
                    {formatAge() ? ` · ${formatAge()}` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">수술명</span>
                  <span className="font-bold text-blue-700">
                    {form.surgery_name}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">마취 종류</span>
                  <span className="font-semibold text-slate-800">
                    {form.anesthesia_type}
                  </span>
                </div>
                {form.estimated_cost && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">예상 진료비용</span>
                    <span className="font-bold text-slate-900">
                      {form.estimated_cost}원
                    </span>
                  </div>
                )}
                {form.additional_cost_items && (
                  <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">
                      추가 비용 항목:{' '}
                    </span>
                    {form.additional_cost_items}
                  </div>
                )}
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowSendConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100"
              >
                취소
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmSendToKiosk}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold text-sm"
              >
                {submitting ? '전송 중...' : '전송 확인'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 수술 템플릿 관리 모달 (저장/수정/삭제) */}
      {showTplModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl max-h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h2 className="text-lg font-bold text-slate-900">
                수술 템플릿 관리 (추가 · 수정 · 삭제)
              </h2>
              <button
                type="button"
                onClick={() => setShowTplModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* 좌측 목록 */}
              <div className="md:col-span-2 p-4 space-y-2 bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTplId(null);
                    setTplForm(EMPTY_TPL);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  새 템플릿 만들기
                </button>

                <div className="space-y-1.5 pt-2">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                        editingTplId === tpl.id
                          ? 'bg-blue-50 border-blue-400'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openEditTemplate(tpl)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {tpl.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {tpl.default_anesthesia}
                          {tpl.default_estimated_cost
                            ? ` · ${formatCurrency(tpl.default_estimated_cost)}원`
                            : ''}
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditTemplate(tpl)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-100 hover:text-blue-700"
                          title="수정"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                          title="삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 우측 편집 폼 */}
              <form
                onSubmit={handleSaveTemplate}
                className="md:col-span-3 p-5 space-y-3"
              >
                <div className="text-sm font-bold text-blue-700">
                  {editingTplId ? '템플릿 수정' : '새 템플릿 추가'}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      템플릿(수술) 이름 *
                    </label>
                    <input
                      required
                      placeholder="예: 자궁축농증 수술"
                      value={tplForm.name}
                      onChange={(e) =>
                        setTplForm({ ...tplForm, name: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      기본 마취
                    </label>
                    <select
                      value={tplForm.default_anesthesia}
                      onChange={(e) =>
                        setTplForm({
                          ...tplForm,
                          default_anesthesia: e.target.value as
                            | '흡입마취'
                            | '주사마취',
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="흡입마취">흡입마취</option>
                      <option value="주사마취">주사마취</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      기본 예상 진료비용
                    </label>
                    <div className="relative">
                      <input
                        inputMode="numeric"
                        placeholder="350,000"
                        value={tplForm.default_estimated_cost}
                        onChange={(e) =>
                          setTplForm({
                            ...tplForm,
                            default_estimated_cost: formatCurrency(
                              e.target.value
                            ),
                          })
                        }
                        className="w-full pl-3 pr-8 py-2 rounded-lg border border-slate-300 text-sm text-right"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                        원
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      1. 진단명
                    </label>
                    <input
                      value={tplForm.diagnosis}
                      onChange={(e) =>
                        setTplForm({ ...tplForm, diagnosis: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    2. 필요성, 방법 및 내용
                  </label>
                  <textarea
                    rows={2}
                    value={tplForm.necessity_and_method}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        necessity_and_method: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    3. 예상 후유증 / 부작용
                  </label>
                  <textarea
                    rows={3}
                    value={tplForm.side_effects}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, side_effects: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    4. 전후 준수사항
                  </label>
                  <textarea
                    rows={3}
                    value={tplForm.precautions}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, precautions: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
                  >
                    {editingTplId ? '수정 내용 저장' : '새 템플릿 저장'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
