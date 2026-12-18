'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Sparkles,
  FileText,
  X,
} from 'lucide-react';
import HandwritingModal from '@/components/HandwritingModal';
import BloodReportKiosk, { type BloodFilter } from '@/components/BloodReportKiosk';
import type { BloodReportRecord, ConsentRecord, IdleTheme } from '@/lib/types';
import { fastTap } from '@/lib/fastTap';

type ActiveModal =
  | null
  | 'surgery_name'
  | 'agree_phrase'
  | 'pre_test_refuse'
  | 'signature';

export default function KioskPage() {
  const [mirrorMode, setMirrorMode] = useState(false);
  const [consent, setConsent] = useState<ConsentRecord | null>(null);
  const [bloodReport, setBloodReport] = useState<BloodReportRecord | null>(null);
  const [remoteFocusCode, setRemoteFocusCode] = useState<string | null>(null);
  const [remoteFilter, setRemoteFilter] = useState<BloodFilter | null>(null);
  const [remoteSubCategory, setRemoteSubCategory] = useState<string | null>(
    null
  );
  const [remoteShowQr, setRemoteShowQr] = useState(false);
  const [qrBaseUrl, setQrBaseUrl] = useState('');
  const [idleSettings, setIdleSettings] = useState<{
    hospital_name: string;
    idle_title: string;
    idle_subtitle: string;
    idle_theme: IdleTheme;
    idle_image: string;
    idle_show_clock: number;
  }>({
    hospital_name: '오늘봄동물병원',
    idle_title: '',
    idle_subtitle: '수의사가 안내 화면을 전송하면 자동으로 열립니다.',
    idle_theme: 'blue',
    idle_image: '',
    idle_show_clock: 1,
  });
  const [nowClock, setNowClock] = useState<{ time: string; date: string }>({
    time: '',
    date: '',
  });
  const [remoteScrollTop, setRemoteScrollTop] = useState<number | null>(null);
  const [remoteScrollRatio, setRemoteScrollRatio] = useState<number | null>(
    null
  );
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [completed, setCompleted] = useState(false);
  const [completedConsent, setCompletedConsent] = useState<{
    record: ConsentRecord;
    preTestConsent: '동의' | '거부' | null;
    hwSurgeryName: string | null;
    hwAgreePhrase: string | null;
    hwSignature: string | null;
  } | null>(null);
  const [countdown, setCountdown] = useState(30);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [incomingBanner, setIncomingBanner] = useState<{
    petName: string;
    subtitle: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const activatingRef = useRef(false);
  const lastFocusSeqRef = useRef<number>(0);
  const activeConsentIdRef = useRef<string | null>(null);
  const activeBloodIdRef = useRef<string | null>(null);

  // 보호자 입력 상태
  const [preTestConsent, setPreTestConsent] = useState<'동의' | '거부' | null>(
    null
  );
  const [preTestRefuseAck, setPreTestRefuseAck] = useState(false);
  const [costNotified, setCostNotified] = useState(false);
  const [sideEffectsAck, setSideEffectsAck] = useState(false);
  const [precautionsAck, setPrecautionsAck] = useState(false);

  // 보호자 자필 PNG
  const [hwSurgeryName, setHwSurgeryName] = useState<string | null>(null);
  const [hwAgreePhrase, setHwAgreePhrase] = useState<string | null>(null);
  const [hwPreTestRefuse, setHwPreTestRefuse] = useState<string | null>(null);
  const [hwSignature, setHwSignature] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const resetForm = () => {
    setStep(1);
    setPreTestConsent(null);
    setPreTestRefuseAck(false);
    setCostNotified(false);
    setSideEffectsAck(false);
    setPrecautionsAck(false);
    setHwSurgeryName(null);
    setHwAgreePhrase(null);
    setHwPreTestRefuse(null);
    setHwSignature(null);
    setActiveModal(null);
  };

  const activateConsentSmoothly = (incoming: ConsentRecord) => {
    if (activatingRef.current || activeConsentIdRef.current === incoming.id) return;
    activatingRef.current = true;
    activeConsentIdRef.current = incoming.id;
    activeBloodIdRef.current = null;
    setIncomingBanner({
      petName: incoming.pet_name,
      subtitle: `${incoming.surgery_name} 동의서를 열고 있습니다...`,
    });
    setCompleted(false);
    setBloodReport(null);
    setTimeout(() => {
      setConsent(incoming);
      resetForm();
      setIncomingBanner(null);
      activatingRef.current = false;
    }, 800);
  };

  const activateBloodReportSmoothly = (incoming: BloodReportRecord) => {
    if (activatingRef.current || activeBloodIdRef.current === incoming.id) return;
    activatingRef.current = true;
    activeBloodIdRef.current = incoming.id;
    activeConsentIdRef.current = null;
    setIncomingBanner({
      petName: incoming.pet_name,
      subtitle: '혈액검사 결과를 열고 있습니다...',
    });
    setCompleted(false);
    setConsent(null);
    setTimeout(() => {
      setBloodReport(incoming);
      setRemoteFocusCode(null);
      setRemoteFilter('all');
      setIncomingBanner(null);
      activatingRef.current = false;
    }, 800);
  };

  const fetchIdleSettings = async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const s = await res.json();
      setQrBaseUrl(s.qr_base_url || '');
      setIdleSettings({
        hospital_name: s.hospital_name || '우리동물병원',
        idle_title: s.idle_title || '',
        idle_subtitle: s.idle_subtitle || '',
        idle_theme: s.idle_theme || 'blue',
        idle_image: s.idle_image || '',
        idle_show_clock: s.idle_show_clock ?? 1,
      });
    } catch {
      // ignore
    }
  };

  const fetchActive = async (smooth = false) => {
    try {
      const res = await fetch('/api/kiosk/active', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.bloodReport) {
        if (activeBloodIdRef.current === data.bloodReport.id) {
          // 이미 표시중인 리포트면 포커스만 동기화
          if (
            data.bloodFocus &&
            data.bloodFocus.reportId === data.bloodReport.id &&
            data.bloodFocus.seq !== lastFocusSeqRef.current
          ) {
            lastFocusSeqRef.current = data.bloodFocus.seq;
            if (data.bloodFocus.panelFilter) {
              setRemoteFilter(data.bloodFocus.panelFilter);
            }
            setRemoteSubCategory(data.bloodFocus.subCategory || null);
            setRemoteShowQr(Boolean(data.bloodFocus.showQr));
            setRemoteFocusCode(data.bloodFocus.itemCode || null);
            setRemoteScrollTop(
              typeof data.bloodFocus.scrollTop === 'number'
                ? data.bloodFocus.scrollTop
                : null
            );
            setRemoteScrollRatio(
              typeof data.bloodFocus.scrollRatio === 'number'
                ? data.bloodFocus.scrollRatio
                : null
            );
          }
          return;
        }
        if (smooth) {
          activateBloodReportSmoothly(data.bloodReport);
        } else {
          activeBloodIdRef.current = data.bloodReport.id;
          activeConsentIdRef.current = null;
          setBloodReport(data.bloodReport);
          setConsent(null);
          setCompleted(false);
        }
      } else if (data.consent) {
        if (activeConsentIdRef.current === data.consent.id) return;
        if (smooth) {
          activateConsentSmoothly(data.consent);
        } else {
          activeConsentIdRef.current = data.consent.id;
          activeBloodIdRef.current = null;
          setConsent(data.consent);
          setBloodReport(null);
          setCompleted(false);
          resetForm();
        }
      } else {
        if (activeConsentIdRef.current || activeBloodIdRef.current) {
          activeConsentIdRef.current = null;
          activeBloodIdRef.current = null;
          setConsent(null);
          setBloodReport(null);
          setRemoteFocusCode(null);
          setRemoteFilter(null);
        }
      }
    } catch {
      // ignore network hiccup
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isMirror = params.get('mirror') === '1';
    const isPreview = params.get('preview') === '1';
    setMirrorMode(isMirror);

    // 실제 토스 프론트 단말기인 경우에만 실해상도를 서버에 보고 (PC 미리보기/와이드 데스크톱 오염 방지)
    if (!isMirror) {
      const reportViewport = () => {
        if (isPreview) return;
        const w = window.innerWidth;
        const h = window.innerHeight;
        // PC 와이드 브라우저 창(가로 > 900 & 가로 > 세로)은 토스 프론트 실기가 아니므로 무시
        if (w > 900 && w > h) return;
        fetch('/api/kiosk/viewport', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            width: w,
            height: h,
          }),
        }).catch(() => {});
      };
      reportViewport();
      window.addEventListener('resize', reportViewport);
      fetchIdleSettings();
      fetchActive(false);

      const es = new EventSource('/api/kiosk/stream');
      es.onmessage = (e) => {
        try {
          const evt = JSON.parse(e.data);
          if (evt.type === 'consent_sent' || evt.type === 'blood_report_sent') {
            fetchActive(true);
          } else if (evt.type === 'settings_updated') {
            fetchIdleSettings();
          } else if (evt.type === 'blood_focus') {
            if (evt.panelFilter) setRemoteFilter(evt.panelFilter);
            setRemoteSubCategory(evt.subCategory || null);
            setRemoteShowQr(Boolean(evt.showQr));
            setRemoteFocusCode(evt.itemCode || null);
            setRemoteScrollTop(
              typeof evt.scrollTop === 'number' ? evt.scrollTop : null
            );
            setRemoteScrollRatio(
              typeof evt.scrollRatio === 'number' ? evt.scrollRatio : null
            );
          } else if (evt.type === 'kiosk_reset') {
            activeConsentIdRef.current = null;
            activeBloodIdRef.current = null;
            setConsent(null);
            setBloodReport(null);
            setRemoteFocusCode(null);
            setRemoteFilter(null);
            setRemoteScrollTop(null);
            setRemoteScrollRatio(null);
            setCompleted(false);
            setIncomingBanner(null);
            resetForm();
          }
        } catch {
          // ignore
        }
      };

      // 대기 중엔 2초 간격(초저부하), 혈액검사 1:1 미러링 중일 때만 0.4초 간격으로 동적 폴링
      let pollTimer: ReturnType<typeof setTimeout> | null = null;
      let stopped = false;
      const schedulePoll = () => {
        if (stopped) return;
        const delay = activeBloodIdRef.current ? 400 : 2000;
        pollTimer = setTimeout(async () => {
          if (!activeConsentIdRef.current) {
            await fetchActive(true);
          }
          schedulePoll();
        }, delay);
      };
      schedulePoll();

      // 대기 화면 설정(배경/문구/QR주소)은 30초마다 가볍게 갱신
      const settingsPoll = setInterval(fetchIdleSettings, 30000);

      return () => {
        stopped = true;
        if (pollTimer) clearTimeout(pollTimer);
        clearInterval(settingsPoll);
        window.removeEventListener('resize', reportViewport);
        es.close();
      };
    }

    // 미러 모드(?mirror=1): 리포트만 즉시 로드
    fetchIdleSettings();
    fetchActive(false);
    const mirrorPoll = setInterval(() => fetchActive(false), 2000);
    return () => clearInterval(mirrorPoll);
  }, []);

  // 대기 화면 라이브 시계 (10초마다 갱신)
  useEffect(() => {
    const updateClock = () => {
      const d = new Date();
      const time = d.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const date = d.toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      });
      setNowClock({ time, date });
    };
    updateClock();
    const t = setInterval(updateClock, 10000);
    return () => clearInterval(t);
  }, []);

  // 완료 화면 30초 카운트다운 (동의서 미리보기 중에는 일시정지)
  useEffect(() => {
    if (!completed || showPreviewModal) return;
    if (countdown <= 0) {
      setCompleted(false);
      setCompletedConsent(null);
      setShowPreviewModal(false);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [completed, countdown, showPreviewModal]);

  const handleSubmit = async () => {
    if (!consent) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/consents/${consent.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pre_test_consent: preTestConsent,
          pre_test_refuse_ack: preTestRefuseAck,
          cost_notified: costNotified,
          side_effects_ack: sideEffectsAck,
          precautions_ack: precautionsAck,
          hw_surgery_name: hwSurgeryName,
          hw_agree_phrase: hwAgreePhrase,
          hw_pre_test_refuse: hwPreTestRefuse,
          hw_signature: hwSignature,
        }),
      });
      if (res.ok) {
        activeConsentIdRef.current = null;
        setCompletedConsent({
          record: consent,
          preTestConsent,
          hwSurgeryName,
          hwAgreePhrase,
          hwSignature,
        });
        setCountdown(30);
        setShowPreviewModal(false);
        setCompleted(true);
        setConsent(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // 완료 화면
  if (completed) {
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - countdown / 30);

    return (
      <div className="min-h-screen bg-gradient-to-b from-emerald-50 to-white flex flex-col items-center justify-center p-6 text-center select-none touch-manipulation">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-emerald-100 p-7 space-y-6">
          {/* 원형 카운트다운 + 완료 배지 */}
          <div className="flex flex-col items-center space-y-3">
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="6"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-500" />
                <span className="text-sm font-extrabold text-slate-800 mt-0.5 tabular-nums">
                  {countdown}초
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold text-slate-900">
                동의서 작성이 완료되었습니다
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                안전하게 저장되었습니다.
                <br />
                잠시 대기해 주시면 안내해드리겠습니다.
              </p>
              <p className="text-xs font-medium text-emerald-600 pt-1">
                {countdown}초 후 자동으로 대기 화면으로 돌아갑니다.
              </p>
            </div>
          </div>

          {/* 하단 진행 바 */}
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-1000 ease-linear"
              style={{ width: `${(countdown / 30) * 100}%` }}
            />
          </div>

          {/* 액션 버튼 */}
          <div className="space-y-2.5 pt-1">
            {completedConsent && (
              <button
                type="button"
                onClick={() => setShowPreviewModal(true)}
                className="w-full py-3.5 rounded-2xl bg-blue-600 active:bg-blue-700 active:scale-[0.98] text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm transition-transform"
              >
                <FileText className="w-5 h-5 pointer-events-none" />
                동의서 확인하기
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCompleted(false);
                setCompletedConsent(null);
              }}
              className="w-full py-3.5 rounded-2xl bg-slate-100 active:bg-slate-200 active:scale-[0.98] text-slate-700 font-bold text-base transition-transform"
            >
              대기 화면으로 돌아가기
            </button>
          </div>
        </div>

        {/* 작성 완료 동의서 전문 확인 모달 (새 탭/팝업 없이 키오스크 내부에서 열람) */}
        {showPreviewModal && completedConsent && (
          <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 text-left animate-kiosk-fade">
            <div className="bg-white w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-kiosk-in">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-slate-500 block">
                    수의사법 시행규칙 [별지 제11호서식]
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-blue-600" />
                    수술등중대진료 동의서
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="p-2.5 rounded-xl bg-slate-200 active:bg-slate-300 text-slate-700"
                >
                  <X className="w-5 h-5 pointer-events-none" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                {/* 기본 정보 */}
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <div>
                    <span className="text-xs text-slate-500 block">수술명</span>
                    <span className="font-bold text-blue-700">
                      {completedConsent.record.surgery_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">수술 일자</span>
                    <span className="font-bold text-slate-900">
                      {completedConsent.record.surgery_date}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">보호자</span>
                    <span className="font-bold text-slate-900">
                      {completedConsent.record.owner_name}
                      {completedConsent.record.owner_phone
                        ? ` (${completedConsent.record.owner_phone})`
                        : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">반려동물</span>
                    <span className="font-bold text-slate-900">
                      {completedConsent.record.pet_name}
                      {completedConsent.record.pet_breed
                        ? ` (${completedConsent.record.pet_breed})`
                        : ''}
                      {completedConsent.record.pet_age
                        ? ` · ${completedConsent.record.pet_age}`
                        : ''}
                    </span>
                  </div>
                  {completedConsent.record.owner_address && (
                    <div className="col-span-2 pt-2 border-t border-slate-200">
                      <span className="text-xs text-slate-500 block">주소</span>
                      <span className="font-medium text-slate-800">
                        {completedConsent.record.owner_address}
                      </span>
                    </div>
                  )}
                  <div className="col-span-2 pt-2 border-t border-slate-200 flex justify-between gap-2 text-xs text-slate-600">
                    <span>
                      동물병원: <b>{completedConsent.record.hospital_name}</b>
                    </span>
                    <span>
                      수의사: <b>{completedConsent.record.vet_name}</b> (
                      {completedConsent.record.vet_license})
                    </span>
                  </div>
                </div>

                {/* 법정 설명 4가지 전문 */}
                <div className="space-y-3 bg-white border border-slate-200 rounded-2xl p-4 text-xs sm:text-sm">
                  <div>
                    <div className="font-bold text-slate-800">
                      1. 동물에게 발생하거나 발생 가능한 증상의 진단명
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {completedConsent.record.diagnosis || '-'}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <div className="font-bold text-slate-800">
                      2. 수술등중대진료의 필요성, 방법 및 내용
                    </div>
                    <div className="text-slate-600 mt-0.5 whitespace-pre-line">
                      {completedConsent.record.necessity_and_method || '-'}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <div className="font-bold text-slate-800">
                      3. 전형적으로 발생이 예상되는 후유증 또는 부작용
                    </div>
                    <div className="text-slate-600 mt-0.5 whitespace-pre-line">
                      {completedConsent.record.side_effects || '-'}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <div className="font-bold text-slate-800">
                      4. 수술 전후 보호자 준수사항
                    </div>
                    <div className="text-slate-600 mt-0.5 whitespace-pre-line">
                      {completedConsent.record.precautions || '-'}
                    </div>
                  </div>
                </div>

                {/* 마취 & 예상 비용 */}
                <div className="bg-blue-50 border border-blue-200 px-4 py-3 rounded-2xl space-y-1.5 text-xs sm:text-sm">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-800">
                    <span>
                      마취: <b>{completedConsent.record.anesthesia_type}</b>
                    </span>
                    <span>
                      마취 전 검사: <b>{completedConsent.preTestConsent}</b>
                    </span>
                    <span>
                      예상 진료비용:{' '}
                      <b className="text-blue-700">
                        {completedConsent.record.estimated_cost || '-'}
                      </b>
                    </span>
                  </div>
                  {completedConsent.record.additional_cost_items && (
                    <div className="pt-1.5 border-t border-blue-200/70">
                      <span className="text-slate-600">추가 비용 항목: </span>
                      <span className="font-bold text-slate-900">
                        {completedConsent.record.additional_cost_items}
                      </span>
                    </div>
                  )}
                </div>

                {/* 보호자 자필 3종 */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="border border-slate-200 rounded-xl p-2 text-center bg-slate-50">
                    <div className="text-[11px] text-slate-500 mb-1">수술명</div>
                    {completedConsent.hwSurgeryName && (
                      <img
                        src={completedConsent.hwSurgeryName}
                        alt="수술명"
                        className="h-16 mx-auto object-contain"
                      />
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-xl p-2 text-center bg-slate-50">
                    <div className="text-[11px] text-slate-500 mb-1">동의 문구</div>
                    {completedConsent.hwAgreePhrase && (
                      <img
                        src={completedConsent.hwAgreePhrase}
                        alt="동의 문구"
                        className="h-16 mx-auto object-contain"
                      />
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-xl p-2 text-center bg-slate-50">
                    <div className="text-[11px] text-slate-500 mb-1">보호자 서명</div>
                    {completedConsent.hwSignature && (
                      <img
                        src={completedConsent.hwSignature}
                        alt="보호자 서명"
                        className="h-16 mx-auto object-contain"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 bg-slate-50 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="w-full py-3.5 rounded-2xl bg-slate-800 active:bg-slate-900 text-white font-bold text-base"
                >
                  확인 완료 (닫기)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 동의서 도착 부드러운 전환 화면
  if (incomingBanner) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-800 via-blue-900 to-indigo-900 text-white flex flex-col items-center justify-center p-8 text-center animate-kiosk-fade select-none">
        <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl px-8 py-7 max-w-md w-full space-y-3 animate-kiosk-in">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-400/20 text-blue-100 text-xs font-semibold">
            <FileText className="w-3.5 h-3.5" />
            동의서 준비 완료
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {incomingBanner.petName}
          </h1>
          <p className="text-blue-100 text-base font-medium">
            {incomingBanner.subtitle}
          </p>
        </div>
      </div>
    );
  }

  // 혈액검사 리포트 화면
  if (bloodReport) {
    return (
      <BloodReportKiosk
        report={bloodReport}
        qrBaseUrl={qrBaseUrl}
        mirrorMode={mirrorMode}
        remoteFocusCode={remoteFocusCode}
        remoteFilter={remoteFilter}
        remoteSubCategory={remoteSubCategory}
        remoteShowQr={remoteShowQr}
        remoteScrollTop={remoteScrollTop}
        remoteScrollRatio={remoteScrollRatio}
        onMirrorSync={
          mirrorMode
            ? (state) => {
                fetch('/api/blood-reports/focus', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    reportId: bloodReport.id,
                    itemCode: state.itemCode,
                    panelFilter: state.panelFilter,
                    subCategory: state.subCategory,
                    showQr: state.showQr,
                    scrollTop: state.scrollTop,
                    scrollRatio: state.scrollRatio,
                  }),
                }).catch(() => {});
              }
            : undefined
        }
      />
    );
  }

  // 대기 화면 (관리자 화면보호기 설정 실시간 반영)
  if (!consent) {
    const hasBgImg = Boolean(idleSettings.idle_image);
    const themeClass = hasBgImg
      ? 'text-white'
      : idleSettings.idle_theme === 'emerald'
        ? 'bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white'
        : idleSettings.idle_theme === 'dark'
          ? 'bg-gradient-to-br from-zinc-900 via-slate-900 to-black text-white'
          : idleSettings.idle_theme === 'warm'
            ? 'bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100 text-slate-900'
            : 'bg-gradient-to-br from-slate-800 via-blue-900 to-indigo-900 text-white';

    const isLight = !hasBgImg && idleSettings.idle_theme === 'warm';

    return (
      <div
        style={
          hasBgImg
            ? {
                backgroundImage: `url(${idleSettings.idle_image})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
        className={`relative min-h-screen ${themeClass} flex flex-col items-center justify-center p-8 text-center animate-kiosk-fade select-none`}
      >
        {hasBgImg && (
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px]" />
        )}

        <div className="relative z-10 flex flex-col items-center space-y-5 max-w-md w-full">
          {idleSettings.idle_show_clock === 1 && nowClock.time && (
            <div className="space-y-1">
              <div className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums">
                {nowClock.time}
              </div>
              <div
                className={`text-sm sm:text-base font-medium ${
                  isLight ? 'text-slate-600' : 'text-white/75'
                }`}
              >
                {nowClock.date}
              </div>
            </div>
          )}

          {!hasBgImg && (
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
                isLight ? 'bg-amber-200/70 text-amber-800' : 'bg-white/15 text-white'
              }`}
            >
              <HeartPulse className="w-9 h-9" />
            </div>
          )}

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {idleSettings.idle_title?.trim() || idleSettings.hospital_name}
            </h1>
            {idleSettings.idle_subtitle && (
              <p
                className={`text-base sm:text-lg leading-relaxed whitespace-pre-line ${
                  isLight ? 'text-slate-700' : 'text-white/85'
                }`}
              >
                {idleSettings.idle_subtitle}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const canNextStep2 =
    preTestConsent !== null &&
    costNotified &&
    (preTestConsent === '동의' || preTestRefuseAck);

  const canNextStep3 = sideEffectsAck && precautionsAck;
  const canSubmit =
    hwSurgeryName !== null && hwAgreePhrase !== null && hwSignature !== null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col select-none touch-manipulation">
      {/* 상단 진행 바 */}
      <header className="bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between sticky top-0 z-10">
        <div>
          <span className="text-xs font-bold text-blue-600">
            {consent.hospital_name}
          </span>
          <h1 className="text-base sm:text-lg font-bold text-slate-900">
            {consent.pet_name} · {consent.surgery_name}
          </h1>
        </div>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-2.5 rounded-full transition-all ${
                n === step
                  ? 'w-7 bg-blue-600'
                  : n < step
                    ? 'w-2.5 bg-emerald-500'
                    : 'w-2.5 bg-slate-200'
              }`}
            />
          ))}
        </div>
      </header>

      {/* 본문 영역 */}
      <main
        key={step}
        className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-5 space-y-4 animate-kiosk-in"
      >
        {/* STEP 1: 기본 정보 & 수술 내용 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 space-y-3">
              <h2 className="text-lg font-bold text-slate-900">
                1. 환자 및 수술 정보 확인
              </h2>
              <div className="grid grid-cols-2 gap-3 text-sm bg-slate-50 p-3.5 rounded-xl">
                <div>
                  <span className="text-slate-500 block text-xs">보호자</span>
                  <span className="font-bold text-slate-900">
                    {consent.owner_name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs">반려동물</span>
                  <span className="font-bold text-slate-900">
                    {consent.pet_name}
                    {consent.pet_breed ? ` (${consent.pet_breed})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs">수술 일자</span>
                  <span className="font-semibold">{consent.surgery_date}</span>
                </div>
                <div>
                  <span className="text-slate-500 block text-xs">마취 종류</span>
                  <span className="font-semibold text-blue-700">
                    {consent.anesthesia_type}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div>
                  <div className="text-xs font-semibold text-slate-500">
                    진단명
                  </div>
                  <div className="text-sm font-medium text-slate-900 mt-0.5">
                    {consent.diagnosis || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-500">
                    수술의 필요성, 방법 및 내용
                  </div>
                  <div className="text-sm text-slate-800 whitespace-pre-line mt-0.5 leading-relaxed">
                    {consent.necessity_and_method || '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: 마취 전 검사 & 예상 비용 고지 */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                2. 마취 전 검사 및 예상 비용 확인
              </h2>

              <div className="space-y-2">
                <div className="text-sm font-bold text-slate-800">
                  마취 전 검사 동의 (혈액검사·방사선 등)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    {...fastTap(() => setPreTestConsent('동의'))}
                    className={`py-4 rounded-2xl font-bold text-base border-2 transition-all ${
                      preTestConsent === '동의'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    검사 동의
                  </button>
                  <button
                    type="button"
                    {...fastTap(() => setPreTestConsent('거부'))}
                    className={`py-4 rounded-2xl font-bold text-base border-2 transition-all ${
                      preTestConsent === '거부'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    검사 거부
                  </button>
                </div>
              </div>

              {preTestConsent === '거부' && (
                <label className="flex items-start gap-3 p-4 bg-rose-50 rounded-2xl border-2 border-rose-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preTestRefuseAck}
                    onChange={(e) => setPreTestRefuseAck(e.target.checked)}
                    className="w-6 h-6 mt-0.5 shrink-0 accent-rose-600"
                  />
                  <span className="text-sm sm:text-base font-bold text-rose-900 leading-snug">
                    마취 전 검사를 생략할 경우 심각한 마취사고에 대비하기
                    어려움을 인지하고, 이에 동의합니다.
                  </span>
                </label>
              )}

              {/* 예상 진료비용 고지 */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="text-sm font-bold text-slate-800">
                  예상 진료비용 고지 확인 (수의사법 제19조)
                </div>
                {consent.estimated_cost && (
                  <div className="bg-blue-50 border border-blue-200 px-4 py-3.5 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm sm:text-base font-bold text-slate-700">
                        안내된 예상 비용
                      </span>
                      <span className="text-xl sm:text-2xl font-extrabold text-blue-700 tracking-tight">
                        {consent.estimated_cost}
                      </span>
                    </div>
                    {consent.additional_cost_items && (
                      <div className="pt-2 border-t border-blue-200/70 text-sm sm:text-base text-slate-700">
                        <span className="font-semibold text-slate-600">
                          ※ 추가 비용 발생 가능 항목:{' '}
                        </span>
                        <span className="font-bold text-slate-900">
                          {consent.additional_cost_items}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {!consent.estimated_cost && consent.additional_cost_items && (
                  <div className="bg-blue-50 border border-blue-200 px-4 py-3 rounded-2xl text-sm sm:text-base text-slate-700">
                    <span className="font-semibold text-slate-600">
                      ※ 추가 비용 발생 가능 항목:{' '}
                    </span>
                    <span className="font-bold text-slate-900">
                      {consent.additional_cost_items}
                    </span>
                  </div>
                )}
                <label className="flex items-center gap-3 p-4 rounded-2xl border-2 border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={costNotified}
                    onChange={(e) => setCostNotified(e.target.checked)}
                    className="w-6 h-6 accent-blue-600"
                  />
                  <span className="text-base font-bold text-slate-900">
                    예상 진료비용에 대해 충분히 안내받았습니다.
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: 후유증/부작용 및 준수사항 */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">
                3. 부작용 및 보호자 준수사항 확인
              </h2>

              <div className="space-y-2">
                <div className="text-sm font-bold text-slate-800">
                  예상되는 후유증 또는 부작용
                </div>
                <div className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto border border-slate-200">
                  {consent.side_effects || '-'}
                </div>
                <label className="flex items-center gap-3 p-3.5 rounded-xl border-2 border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sideEffectsAck}
                    onChange={(e) => setSideEffectsAck(e.target.checked)}
                    className="w-6 h-6 accent-blue-600"
                  />
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    부작용 및 마취 위험성에 대한 설명을 들었습니다.
                  </span>
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-sm font-bold text-slate-800">
                  수술 전후 보호자 준수사항
                </div>
                <div className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl whitespace-pre-line leading-relaxed max-h-40 overflow-y-auto border border-slate-200">
                  {consent.precautions || '-'}
                </div>
                <label className="flex items-center gap-3 p-3.5 rounded-xl border-2 border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={precautionsAck}
                    onChange={(e) => setPrecautionsAck(e.target.checked)}
                    className="w-6 h-6 accent-blue-600"
                  />
                  <span className="text-sm sm:text-base font-bold text-slate-900">
                    수술 전후 준수사항을 확인하고 지킬 것에 동의합니다.
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: 보호자 자필 입력 (따라쓰기 대형 패드) */}
        {step === 4 && (
          <div className="space-y-4">
            <div
              onClick={() => {
                // 카드 바깥 영역 어디를 눌러도 아직 안 쓴 다음 자필 패드가 자동으로 크게 열림
                if (!hwSurgeryName) setActiveModal('surgery_name');
                else if (!hwAgreePhrase) setActiveModal('agree_phrase');
                else setActiveModal('signature');
              }}
              className="bg-white rounded-2xl p-5 shadow-xs border border-slate-200 space-y-4 cursor-pointer touch-manipulation"
            >
              <div className="pointer-events-none">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-blue-600" />
                  4. 보호자 자필 작성 및 서명
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  화면을 터치하면 필기창이 크게 열립니다. 옅은 글씨를 따라 손가락으로 써주세요.
                </p>
              </div>

              {/* 자필 1: 오늘 받는 수술명 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveModal('surgery_name');
                }}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-transform active:scale-[0.98] touch-manipulation ${
                  hwSurgeryName
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-dashed border-blue-400 bg-blue-50/40'
                }`}
              >
                <div className="pointer-events-none flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-slate-800">
                    ① 오늘 받는 수술명 자필 입력
                  </span>
                  <span className="text-xs font-semibold text-blue-600">
                    {hwSurgeryName ? '다시 쓰기' : '눌러서 작성'}
                  </span>
                </div>
                <div className="pointer-events-none h-24 bg-white rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden p-2">
                  {hwSurgeryName ? (
                    <img
                      src={hwSurgeryName}
                      alt="수술명 자필"
                      className="h-full object-contain"
                    />
                  ) : (
                    <span className="text-xl font-bold text-slate-300">
                      {consent.surgery_name}
                    </span>
                  )}
                </div>
              </button>

              {/* 자필 2: 설명을 듣고 동의함 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveModal('agree_phrase');
                }}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-transform active:scale-[0.98] touch-manipulation ${
                  hwAgreePhrase
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-dashed border-blue-400 bg-blue-50/40'
                }`}
              >
                <div className="pointer-events-none flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-slate-800">
                    ② 동의 문구 자필 입력
                  </span>
                  <span className="text-xs font-semibold text-blue-600">
                    {hwAgreePhrase ? '다시 쓰기' : '눌러서 작성'}
                  </span>
                </div>
                <div className="pointer-events-none h-24 bg-white rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden p-2">
                  {hwAgreePhrase ? (
                    <img
                      src={hwAgreePhrase}
                      alt="동의 문구 자필"
                      className="h-full object-contain"
                    />
                  ) : (
                    <span className="text-xl font-bold text-slate-300 whitespace-pre-line text-center leading-tight">
                      {'설명듣고\n동의함'}
                    </span>
                  )}
                </div>
              </button>

              {/* 자필 3: 보호자 서명 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveModal('signature');
                }}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-transform active:scale-[0.98] touch-manipulation ${
                  hwSignature
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-dashed border-blue-400 bg-blue-50/40'
                }`}
              >
                <div className="pointer-events-none flex items-center justify-between mb-2">
                  <span className="text-sm font-bold text-slate-800">
                    ③ 보호자 성명 / 서명 ({consent.owner_name})
                  </span>
                  <span className="text-xs font-semibold text-blue-600">
                    {hwSignature ? '다시 쓰기' : '눌러서 서명'}
                  </span>
                </div>
                <div className="pointer-events-none h-28 bg-white rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden p-2">
                  {hwSignature ? (
                    <img
                      src={hwSignature}
                      alt="보호자 서명"
                      className="h-full object-contain"
                    />
                  ) : (
                    <span className="text-2xl font-bold text-slate-300">
                      {consent.owner_name}
                    </span>
                  )}
                </div>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 하단 네비게이션 버튼 */}
      <footer className="bg-white border-t border-slate-200 p-4 sticky bottom-0 z-10">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          {step > 1 && (
            <button
              type="button"
              {...fastTap(() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4))}
              className="px-5 py-4 rounded-2xl bg-slate-100 active:bg-slate-200 text-slate-800 font-bold text-base flex items-center gap-1"
            >
              <ChevronLeft className="w-5 h-5 pointer-events-none" />
              이전
            </button>
          )}

          {step === 1 && (
            <button
              type="button"
              {...fastTap(() => setStep(2))}
              className="flex-1 py-4 rounded-2xl bg-blue-600 active:bg-blue-700 text-white font-bold text-lg flex items-center justify-center gap-1"
            >
              내용을 확인했습니다
              <ChevronRight className="w-5 h-5 pointer-events-none" />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              disabled={!canNextStep2}
              {...fastTap(() => {
                if (canNextStep2) setStep(3);
              })}
              className="flex-1 py-4 rounded-2xl bg-blue-600 active:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-lg flex items-center justify-center gap-1"
            >
              다음 단계로
              <ChevronRight className="w-5 h-5 pointer-events-none" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              disabled={!canNextStep3}
              {...fastTap(() => {
                if (canNextStep3) setStep(4);
              })}
              className="flex-1 py-4 rounded-2xl bg-blue-600 active:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-lg flex items-center justify-center gap-1"
            >
              자필 작성 및 서명하기
              <ChevronRight className="w-5 h-5 pointer-events-none" />
            </button>
          )}

          {step === 4 && (
            <button
              type="button"
              disabled={!canSubmit || submitting}
              {...fastTap(() => {
                if (canSubmit && !submitting) handleSubmit();
              })}
              className="flex-1 py-4 rounded-2xl bg-emerald-600 active:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="w-6 h-6 pointer-events-none" />
              {submitting ? '저장 중...' : '동의서 최종 제출하기'}
            </button>
          )}
        </div>
      </footer>

      {/* 대형 따라쓰기 필기 모달 */}
      <HandwritingModal
        open={activeModal === 'surgery_name'}
        title="오늘 받는 수술명을 따라 써주세요"
        subtitle="옅은 회색 글씨를 따라 손가락으로 편하게 작성해 주세요."
        guideText={consent.surgery_name}
        onClose={() => setActiveModal(null)}
        onSave={(url) => {
          setHwSurgeryName(url);
          setActiveModal(null);
        }}
      />

      <HandwritingModal
        open={activeModal === 'agree_phrase'}
        title="동의 문구를 따라 써주세요"
        subtitle="설명을 듣고 동의함을 확인하는 자필 문구입니다."
        guideText={'설명듣고\n동의함'}
        onClose={() => setActiveModal(null)}
        onSave={(url) => {
          setHwAgreePhrase(url);
          setActiveModal(null);
        }}
      />

      <HandwritingModal
        open={activeModal === 'pre_test_refuse'}
        title="마취 전 검사 거부 확인"
        subtitle="검사를 생략하는 경우 아래 글씨를 따라 써주세요."
        guideText="검사 거부"
        onClose={() => setActiveModal(null)}
        onSave={(url) => {
          setHwPreTestRefuse(url);
          setActiveModal(null);
        }}
      />

      <HandwritingModal
        open={activeModal === 'signature'}
        title="보호자 성명 또는 서명"
        subtitle="옅은 이름을 따라 쓰시거나 본인의 서명을 해주세요."
        guideText={consent.owner_name}
        onClose={() => setActiveModal(null)}
        onSave={(url) => {
          setHwSignature(url);
          setActiveModal(null);
        }}
      />
    </div>
  );
}
