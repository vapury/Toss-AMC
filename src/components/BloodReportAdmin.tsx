'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Upload,
  Send,
  Trash2,
  Plus,
  Activity,
  MonitorOff,
  Loader2,
  X,
  Crosshair,
  FileText,
  ArrowRight,
  Maximize2,
  Minimize2,
  MonitorPlay,
} from 'lucide-react';
import type { BloodReportRecord, BloodTestItem } from '@/lib/types';

const CATEGORIES = [
  '적혈구/빈혈',
  '백혈구/염증',
  '혈소판/지혈',
  '간 기능',
  '신장 기능',
  '혈당/단백/전해질',
  '기타',
];

const PANELS: ('CBC' | 'Chemistry' | '기타')[] = ['CBC', 'Chemistry', '기타'];

function formatShortDate(date: string): string {
  const ymd = (date || '').slice(0, 10);
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[3]}` : ymd;
}

export interface ExtractedPatientInfo {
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

interface UploadedFile {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ExternalBloodPayload {
  seq: number;
  patient: ExtractedPatientInfo | null;
  items: BloodTestItem[];
  summary: string;
}

interface Props {
  defaultPetName?: string;
  defaultPetBreed?: string;
  externalBlood?: ExternalBloodPayload | null;
  onToast: (msg: string) => void;
  onApplyPatientToConsent?: (patient: ExtractedPatientInfo) => void;
}

export default function BloodReportAdmin({
  defaultPetName = '',
  defaultPetBreed = '',
  externalBlood = null,
  onToast,
  onApplyPatientToConsent,
}: Props) {
  const [petName, setPetName] = useState(defaultPetName);
  const [petBreed, setPetBreed] = useState(defaultPetBreed);
  const [testDate, setTestDate] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [extractedPatient, setExtractedPatient] =
    useState<ExtractedPatientInfo | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [sending, setSending] = useState(false);

  const [vetComment, setVetComment] = useState('');
  const [items, setItems] = useState<BloodTestItem[]>([]);
  const [reports, setReports] = useState<BloodReportRecord[]>([]);

  // 실시간 단말기 미러링 확대 & 실해상도 상태
  const [mirrorExpanded, setMirrorExpanded] = useState(false);
  const [kioskViewport, setKioskViewport] = useState({ width: 480, height: 800 });
  const mirrorHostRef = useRef<HTMLDivElement | null>(null);
  const [mirrorScale, setMirrorScale] = useState(1);

  const activeReport = reports.find((r) => r.status === 'sent') || null;

  const loadReports = async () => {
    const res = await fetch('/api/blood-reports', { cache: 'no-store' });
    if (res.ok) setReports(await res.json());
  };

  useEffect(() => {
    setTestDate(new Date().toISOString().slice(0, 10));
    loadReports();
    fetch('/api/kiosk/viewport', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((vp) => {
        if (vp?.width && vp?.height) setKioskViewport(vp);
      })
      .catch(() => {});
  }, []);

  // 토스 프론트 실해상도(width x height)를 가능한 1:1(100%) 원본 크기로 표시하고, 창이 더 좁을 때만 비율 유지 축소
  useEffect(() => {
    if (!activeReport) return;
    const recalc = () => {
      const host = mirrorHostRef.current;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0) return;
      const scaleW = rect.width / kioskViewport.width;
      if (mirrorExpanded && rect.height > 0) {
        const scaleH = rect.height / kioskViewport.height;
        setMirrorScale(Math.min(1, scaleW, scaleH));
      } else {
        setMirrorScale(Math.min(1, scaleW));
      }
    };
    const t = setTimeout(recalc, 30);
    window.addEventListener('resize', recalc);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', recalc);
    };
  }, [activeReport, kioskViewport, mirrorExpanded]);

  const lastExternalSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!externalBlood || externalBlood.seq === lastExternalSeqRef.current) {
      return;
    }
    lastExternalSeqRef.current = externalBlood.seq;
    if (externalBlood.patient) {
      setExtractedPatient(externalBlood.patient);
      if (externalBlood.patient.pet_name) {
        setPetName(externalBlood.patient.pet_name);
      }
      if (externalBlood.patient.pet_breed) {
        setPetBreed(externalBlood.patient.pet_breed);
      }
      if (
        externalBlood.patient.test_date &&
        /^\d{4}-\d{2}-\d{2}$/.test(externalBlood.patient.test_date)
      ) {
        setTestDate(externalBlood.patient.test_date);
      }
    }
    if (externalBlood.items.length > 0) {
      setItems(externalBlood.items);
    }
    if (externalBlood.summary) {
      setVetComment(externalBlood.summary);
    }
  }, [externalBlood]);

  useEffect(() => {
    if (defaultPetName && !petName) setPetName(defaultPetName);
    if (defaultPetBreed && !petBreed) setPetBreed(defaultPetBreed);
  }, [defaultPetName, defaultPetBreed]);

  const appendFiles = (incoming: File[]) => {
    const valid = incoming.filter((f) => f.type === 'application/pdf');
    if (valid.length === 0) {
      onToast('차트 PDF 파일만 업로드할 수 있습니다.');
      return;
    }
    valid.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          const dataUrl = reader.result;
          setFiles((prev) => [
            ...prev,
            {
              name: file.name || '차트.pdf',
              mimeType: file.type,
              dataUrl,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    onToast(`차트 PDF ${valid.length}개를 추가했습니다.`);
  };

  const handleAnalyze = async () => {
    if (files.length === 0) {
      onToast('먼저 차트 PDF 또는 검사지 이미지를 올려 주세요.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await fetch('/api/blood-reports/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: files.map((f) => f.dataUrl) }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || '분석에 실패했습니다.');
        return;
      }
      setItems(data.items || []);
      if (data.summary) setVetComment(data.summary);
      // 분석 완료 후 업로드된 임시 파일 목록은 자동 비움 (다음 환자 파일과 섞이지 않도록)
      setFiles([]);

      if (data.patient) {
        const p: ExtractedPatientInfo = data.patient;
        setExtractedPatient(p);
        if (p.pet_name) setPetName(p.pet_name);
        if (p.pet_breed) setPetBreed(p.pet_breed);
        if (p.test_date && /^\d{4}-\d{2}-\d{2}$/.test(p.test_date)) {
          setTestDate(p.test_date);
        }
      }

      onToast(`${(data.items || []).length}개 항목을 추출했습니다.`);
    } finally {
      setAnalyzing(false);
    }
  };

  const updateItem = (idx: number, patch: Partial<BloodTestItem>) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, ...patch } : it))
    );
  };

  const addEmptyItem = () => {
    setItems((prev) => [
      ...prev,
      {
        code: '',
        name_ko: '',
        panel: 'CBC',
        category: '기타',
        value: null,
        value_text: '',
        unit: '',
        ref_min: null,
        ref_max: null,
        ref_text: '',
        status: 'normal',
        description: '',
      },
    ]);
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSend = async () => {
    if (!petName.trim()) {
      onToast('동물 이름을 입력해 주세요.');
      return;
    }
    if (items.length === 0) {
      onToast('전송할 검사 항목이 없습니다.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/blood-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pet_name: petName.trim(),
          pet_breed: petBreed.trim(),
          test_date: testDate,
          vet_comment: vetComment.trim(),
          items,
        }),
      });
      if (res.ok) {
        onToast('토스 프론트로 혈액검사 리포트를 전송했습니다!');
        loadReports();
        fetch('/api/kiosk/viewport', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((vp) => {
            if (vp?.width && vp?.height) setKioskViewport(vp);
          })
          .catch(() => {});
      }
    } finally {
      setSending(false);
    }
  };

  const handleShowOnKiosk = async (id: string) => {
    const res = await fetch(`/api/blood-reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'show' }),
    });
    if (res.ok) {
      onToast('토스 프론트 단말기에 다시 표시했습니다!');
      loadReports();
      fetch('/api/kiosk/viewport', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((vp) => {
          if (vp?.width && vp?.height) setKioskViewport(vp);
        })
        .catch(() => {});
    }
  };

  const handleDismissFromKiosk = async (id: string) => {
    const res = await fetch(`/api/blood-reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'hide' }),
    });
    if (res.ok) {
      setMirrorExpanded(false);
      onToast('단말기 화면을 대기 상태로 내렸습니다.');
      loadReports();
    }
  };

  const handleDeleteReport = async (id: string) => {
    if (!window.confirm('이 혈액검사 리포트를 삭제하시겠습니까?')) return;
    const res = await fetch(`/api/blood-reports/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setReports((prev) => prev.filter((r) => r.id !== id));
      if (activeReport?.id === id) setMirrorExpanded(false);
      onToast('리포트를 삭제했습니다.');
    }
  };

  const cbcCount = items.filter((i) => i.panel === 'CBC').length;
  const chemCount = items.filter((i) => i.panel === 'Chemistry').length;

  return (
    <div className="max-w-[1520px] mx-auto p-6 flex flex-col xl:flex-row items-start gap-6">
      {/* 좌측: 차트 PDF / 캡처 업로드 + AI 분석 + 검수 + 전송 기록 */}
      <div className="flex-1 min-w-0 w-full space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              동물 이름 *
            </label>
            <input
              placeholder="예: 리오"
              value={petName}
              onChange={(e) => setPetName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              품종
            </label>
            <input
              placeholder="예: 폼스키"
              value={petBreed}
              onChange={(e) => setPetBreed(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              검사 일자
            </label>
            <input
              type="date"
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* PDF에서 환자·보호자 정보가 추출된 경우 수술 동의서 원클릭 연동 배너 */}
        {extractedPatient &&
          (extractedPatient.owner_name || extractedPatient.pet_name) &&
          onApplyPatientToConsent && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-emerald-900">
                <span className="font-bold">차트 정보 추출됨:</span>{' '}
                {extractedPatient.owner_name} · {extractedPatient.pet_name}
                {extractedPatient.pet_breed
                  ? ` (${extractedPatient.pet_breed})`
                  : ''}
                {extractedPatient.pet_weight
                  ? ` · ${extractedPatient.pet_weight}`
                  : ''}
              </div>
              <button
                type="button"
                onClick={() => onApplyPatientToConsent(extractedPatient)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
              >
                이 환자 정보로 수술 동의서 작성
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {/* 차트 PDF / 다중 이미지 업로드 박스 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-600">
              차트 PDF ({files.length}개)
            </label>
            {files.length > 0 && (
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-xs text-rose-600 font-semibold hover:underline"
              >
                전체 지우기
              </button>
            )}
          </div>

          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) appendFiles(dropped);
            }}
            className="block border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl p-4 bg-slate-50 text-center cursor-pointer transition-colors"
          >
            <input
              type="file"
              accept="application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                if (picked.length > 0) appendFiles(picked);
                e.target.value = '';
              }}
            />
            {files.length > 0 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {files.map((f, i) => (
                    <div
                      key={i}
                      className="relative bg-white rounded-xl border border-slate-200 p-2 flex flex-col items-center justify-center min-h-[110px]"
                    >
                      {f.mimeType === 'application/pdf' ? (
                        <div className="flex flex-col items-center gap-1.5 text-rose-600 px-2">
                          <FileText className="w-9 h-9" />
                          <span className="text-xs font-bold text-slate-800 line-clamp-2 break-all">
                            {f.name}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-600">
                            차트 PDF
                          </span>
                        </div>
                      ) : (
                        <img
                          src={f.dataUrl}
                          alt={`캡처 ${i + 1}`}
                          className="h-28 w-full object-contain rounded-lg"
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setFiles((prev) => prev.filter((_, idx) => idx !== i));
                        }}
                        className="absolute top-2 right-2 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-700"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-slate-500 pt-1">
                  PDF 드래그·클릭 추가 또는 Ctrl + V로 캡처 추가
                </div>
              </div>
            ) : (
              <div className="py-6 space-y-2 text-slate-500">
                <Upload className="w-8 h-8 mx-auto text-slate-400" />
                <div className="text-sm font-semibold text-slate-700">
                  차트 PDF를 여기에 드래그하거나 클릭하여 업로드
                </div>
                <div className="text-xs text-slate-400">
                  PDF 1개만 올리면 CBC·Chemistry·환자·보호자 정보까지 즉시 자동 추출됩니다
                </div>
              </div>
            )}
          </label>

          <button
            type="button"
            disabled={files.length === 0 || analyzing}
            onClick={handleAnalyze}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                차트/검사지를 분석하고 있습니다...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                차트 자동 분석하기
              </>
            )}
          </button>
        </div>

        {/* 수의사 종합 소견 */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-600">
            수의사 종합 소견
          </label>
          <textarea
            rows={2}
            placeholder="보호자 화면 상단에 표시될 설명 코멘트"
            value={vetComment}
            onChange={(e) => setVetComment(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        {/* 추출된 항목 검수/편집 테이블 */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-800">
                분석된 검사 항목 ({items.length}개)
              </h3>
              {cbcCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                  CBC {cbcCount}
                </span>
              )}
              {chemCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-xs font-bold">
                  Chemistry {chemCount}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={addEmptyItem}
              className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              항목 추가
            </button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl">
              차트 PDF나 이미지를 올린 뒤 AI 자동 분석하기를 눌러주세요.
            </p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={item.panel || '기타'}
                      onChange={(e) =>
                        updateItem(idx, {
                          panel: e.target.value as 'CBC' | 'Chemistry' | '기타',
                        })
                      }
                      className="col-span-2 px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                    >
                      {PANELS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="약어"
                      value={item.code}
                      onChange={(e) => updateItem(idx, { code: e.target.value })}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                    />
                    <input
                      placeholder="한글 명칭"
                      value={item.name_ko}
                      onChange={(e) =>
                        updateItem(idx, { name_ko: e.target.value })
                      }
                      className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <select
                      value={item.category}
                      onChange={(e) =>
                        updateItem(idx, { category: e.target.value })
                      }
                      className="col-span-2 px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <select
                      value={item.status}
                      onChange={(e) =>
                        updateItem(idx, {
                          status: e.target.value as 'low' | 'normal' | 'high',
                        })
                      }
                      className={`col-span-2 px-1.5 py-1.5 rounded-lg border text-xs font-bold ${
                        item.status === 'high'
                          ? 'bg-rose-50 border-rose-300 text-rose-700'
                          : item.status === 'low'
                            ? 'bg-amber-50 border-amber-300 text-amber-700'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      }`}
                    >
                      <option value="normal">정상</option>
                      <option value="high">높음</option>
                      <option value="low">낮음</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="col-span-1 p-1.5 text-slate-400 hover:text-rose-600 flex justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <input
                      placeholder="수치"
                      value={item.value_text}
                      onChange={(e) => {
                        const num = parseFloat(e.target.value);
                        updateItem(idx, {
                          value_text: e.target.value,
                          value: Number.isFinite(num) ? num : null,
                        });
                      }}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    />
                    <input
                      placeholder="단위"
                      value={item.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                      className="col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <input
                      placeholder="정상범위"
                      value={item.ref_text}
                      onChange={(e) =>
                        updateItem(idx, { ref_text: e.target.value })
                      }
                      className="col-span-3 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <input
                      placeholder="보호자용 쉬운 설명"
                      value={item.description}
                      onChange={(e) =>
                        updateItem(idx, { description: e.target.value })
                      }
                      className="col-span-5 px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>

                  {item.history && item.history.length >= 2 && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-100 text-[11px] leading-snug flex flex-wrap items-center gap-x-1 gap-y-0.5">
                      <span className="font-bold text-emerald-700">
                        추이 ({item.history.length}회):
                      </span>
                      {item.history.map((p, hIdx) => (
                        <span
                          key={`${p.datetime || p.date}-${hIdx}`}
                          className="inline-flex items-center gap-1"
                        >
                          {hIdx > 0 && (
                            <span className="text-slate-400">→</span>
                          )}
                          <span className="inline-flex items-baseline gap-0.5 tabular-nums">
                            <span className="text-slate-400">
                              {formatShortDate(p.date)}
                            </span>
                            <span
                              className={
                                hIdx === item.history!.length - 1
                                  ? p.status === 'high'
                                    ? 'font-extrabold text-rose-600'
                                    : p.status === 'low'
                                      ? 'font-extrabold text-amber-600'
                                      : 'font-extrabold text-emerald-700'
                                  : 'font-semibold text-slate-600'
                              }
                            >
                              {p.value_text}
                            </span>
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={sending || items.length === 0}
          onClick={handleSend}
          className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-colors"
        >
          <Send className="w-5 h-5" />
          {sending ? '전송 중...' : '토스 프론트로 혈액검사 리포트 전송'}
        </button>
        </div>

        {/* 좌측 하단: 혈액검사 전송 기록 (다시 표시 / 화면 내리기 / 삭제) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
            <Activity className="w-4 h-4 text-indigo-600" />
            혈액검사 전송 기록 ({reports.length})
          </h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              전송된 혈액검사 리포트가 없습니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {reports.map((r) => {
                const abnormalCnt = r.items.filter(
                  (i) => i.status !== 'normal'
                ).length;
                return (
                  <div
                    key={r.id}
                    className={`p-3 rounded-xl border space-y-2 ${
                      r.status === 'sent'
                        ? 'bg-indigo-50/60 border-indigo-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {r.pet_name}
                          {r.pet_breed ? ` (${r.pet_breed})` : ''}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          총 {r.items.length}항목 · 주의 {abnormalCnt}항목
                        </div>
                      </div>
                      {r.status === 'sent' && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold animate-pulse">
                          단말기 표시중
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/70">
                      <span className="text-slate-400">{r.test_date}</span>
                      <div className="flex items-center gap-2.5">
                        <a
                          href={`/api/blood-reports/${r.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 hover:underline font-semibold flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          PDF
                        </a>
                        {r.status === 'sent' ? (
                          <button
                            type="button"
                            onClick={() => handleDismissFromKiosk(r.id)}
                            className="text-slate-600 hover:text-slate-900 font-semibold flex items-center gap-1"
                          >
                            <MonitorOff className="w-3.5 h-3.5" />
                            화면 내리기
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleShowOnKiosk(r.id)}
                            className="text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1"
                          >
                            <MonitorPlay className="w-3.5 h-3.5" />
                            다시 표시
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(r.id)}
                          className="text-rose-500 hover:text-rose-700 font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          삭제
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 우측 전용: 토스 프론트 실해상도 1:1 라이브 미러링 */}
      <div
        style={{
          width: mirrorExpanded
            ? undefined
            : activeReport
              ? `${Math.min(640, Math.max(420, kioskViewport.width + 28))}px`
              : '460px',
        }}
        className="max-w-full shrink-0 xl:sticky xl:top-20"
      >
        {activeReport ? (
          <div
            className={
              mirrorExpanded
                ? 'fixed inset-4 z-50 bg-slate-900 rounded-3xl p-4 shadow-2xl flex flex-col gap-3'
                : 'bg-slate-900 rounded-2xl p-3 shadow-lg flex flex-col gap-2.5'
            }
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 text-white">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                  <Crosshair className="w-4 h-4 text-blue-400" />
                  토스 프론트 1:1 라이브 미러링
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMirrorExpanded((v) => !v)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1"
                >
                  {mirrorExpanded ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      축소
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      크게 보기
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDismissFromKiosk(activeReport.id)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1"
                >
                  <MonitorOff className="w-3.5 h-3.5" />
                  화면 내리기
                </button>
              </div>
            </div>

            {/* 토스 프론트 실해상도와 픽셀 1:1 동일한 라이브 미러링 iframe */}
            <div
              ref={mirrorHostRef}
              className={`${
                mirrorExpanded ? 'flex-1' : ''
              } rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center p-1`}
            >
              <div
                style={{
                  width: Math.round(kioskViewport.width * mirrorScale),
                  height: Math.round(kioskViewport.height * mirrorScale),
                }}
                className="relative overflow-hidden rounded-xl border-2 border-slate-700 bg-white shadow-xl"
              >
                <iframe
                  key={activeReport.id}
                  src="/kiosk?mirror=1"
                  title="토스 프론트 1:1 미러링"
                  style={{
                    width: kioskViewport.width,
                    height: kioskViewport.height,
                    transform: `scale(${mirrorScale})`,
                    transformOrigin: 'top left',
                  }}
                  className="border-0 block"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-400 text-center">
              실해상도 {kioskViewport.width}×{kioskViewport.height} (
              {Math.round(mirrorScale * 100)}%) · 드래그/스크롤/클릭 실시간 동기화
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center space-y-2 text-slate-400">
            <Crosshair className="w-8 h-8 mx-auto text-slate-300" />
            <div className="text-sm font-bold text-slate-600">
              토스 프론트 1:1 라이브 미러링 대기중
            </div>
            <p className="text-xs leading-relaxed">
              리포트를 전송하거나 좌측 하단 기록에서
              <br />
              <b>다시 표시</b>를 누르면 1:1 미러링 화면이 열립니다.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
