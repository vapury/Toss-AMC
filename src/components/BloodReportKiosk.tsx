'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Stethoscope,
  Sparkles,
  QrCode,
  X,
} from 'lucide-react';
import type { BloodReportRecord, BloodTestItem } from '@/lib/types';
import { fastTap } from '@/lib/fastTap';

export type BloodFilter = 'all' | 'CBC' | 'Chemistry' | 'abnormal';

function calcGaugePercent(item: BloodTestItem): number {
  if (
    item.value === null ||
    item.ref_min === null ||
    item.ref_max === null ||
    item.ref_max <= item.ref_min
  ) {
    if (item.status === 'low') return 14;
    if (item.status === 'high') return 86;
    return 50;
  }

  const span = item.ref_max - item.ref_min;
  if (item.value < item.ref_min) {
    const ratio = Math.min(1, (item.ref_min - item.value) / (span * 0.8 || 1));
    return Math.max(5, 25 - ratio * 20);
  }
  if (item.value > item.ref_max) {
    const ratio = Math.min(1, (item.value - item.ref_max) / (span * 0.8 || 1));
    return Math.min(95, 75 + ratio * 20);
  }
  const inner = (item.value - item.ref_min) / span;
  return 25 + inner * 50;
}

interface Props {
  report: BloodReportRecord;
  qrBaseUrl?: string;
  remoteFocusCode?: string | null;
  remoteFilter?: BloodFilter | null;
  remoteSubCategory?: string | null;
  remoteShowQr?: boolean;
  remoteScrollTop?: number | null;
  remoteScrollRatio?: number | null;
  mirrorMode?: boolean;
  onMirrorSync?: (state: {
    itemCode: string | null;
    panelFilter: BloodFilter;
    subCategory: string | null;
    showQr: boolean;
    scrollTop: number | null;
    scrollRatio: number | null;
  }) => void;
}

export default function BloodReportKiosk({
  report,
  qrBaseUrl = '',
  remoteFocusCode = null,
  remoteFilter = null,
  remoteSubCategory = null,
  remoteShowQr = false,
  remoteScrollTop = null,
  remoteScrollRatio = null,
  mirrorMode = false,
  onMirrorSync,
}: Props) {
  const [filter, setFilter] = useState<BloodFilter>('all');
  const [subCategory, setSubCategory] = useState<string | null>(null);
  const [focusedCode, setFocusedCode] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // 마우스 드래그 스크롤 (mirrorMode 전용 — iframe window 스크롤)
  const dragRef = useRef<{
    active: boolean;
    startY: number;
    startScrollY: number;
    moved: boolean;
  }>({ active: false, startY: 0, startScrollY: 0, moved: false });
  const scrollThrottleRef = useRef<number>(0);
  const scrollEndTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestStateRef = useRef({ filter, subCategory, focusedCode, showQr });
  latestStateRef.current = { filter, subCategory, focusedCode, showQr };

  // QR 코드 이미지 생성 (외부 공개 전용 /r/[id] 경로 사용)
  useEffect(() => {
    if (!showQr) return;
    const base =
      qrBaseUrl.trim().replace(/\/+$/, '') || window.location.origin;
    const url = `${base}/r/${report.id}`;
    setPdfUrl(url);
    QRCode.toDataURL(url, { width: 280, margin: 2 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [showQr, qrBaseUrl, report.id]);

  // 키오스크(수신) 측: 원격 탭/서브카테고리/QR/포커스/스크롤 1:1 픽셀 동기화
  useEffect(() => {
    if (mirrorMode) return;
    if (remoteFilter) setFilter(remoteFilter);
  }, [mirrorMode, remoteFilter]);

  useEffect(() => {
    if (mirrorMode) return;
    setSubCategory(remoteSubCategory ?? null);
  }, [mirrorMode, remoteSubCategory]);

  useEffect(() => {
    if (mirrorMode) return;
    setShowQr(Boolean(remoteShowQr));
  }, [mirrorMode, remoteShowQr]);

  useEffect(() => {
    if (mirrorMode) return;
    setFocusedCode(remoteFocusCode);
    if (remoteFocusCode) {
      setTimeout(() => {
        const el = itemRefs.current[remoteFocusCode];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    }
  }, [mirrorMode, remoteFocusCode]);

  useEffect(() => {
    if (mirrorMode) return;
    if (remoteScrollTop !== null && remoteScrollTop !== undefined) {
      window.scrollTo({ top: remoteScrollTop, behavior: 'smooth' });
      return;
    }
    if (remoteScrollRatio !== null && remoteScrollRatio !== undefined) {
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll > 0) {
        window.scrollTo({
          top: Math.round(remoteScrollRatio * maxScroll),
          behavior: 'smooth',
        });
      }
    }
  }, [mirrorMode, remoteScrollTop, remoteScrollRatio]);

  // 미러 모드: iframe window 스크롤(휠 + 드래그)을 1:1 픽셀 위치로 송신
  useEffect(() => {
    if (!mirrorMode || !onMirrorSync) return;

    const pushScroll = () => {
      const maxScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      const top = Math.max(0, Math.round(window.scrollY));
      const ratio = maxScroll > 0 ? top / maxScroll : 0;
      onMirrorSync({
        itemCode: latestStateRef.current.focusedCode,
        panelFilter: latestStateRef.current.filter,
        subCategory: latestStateRef.current.subCategory,
        showQr: latestStateRef.current.showQr,
        scrollTop: top,
        scrollRatio: ratio,
      });
    };

    const onScroll = () => {
      const now = Date.now();
      if (now - scrollThrottleRef.current >= 120) {
        scrollThrottleRef.current = now;
        pushScroll();
      }
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
      scrollEndTimerRef.current = setTimeout(pushScroll, 150);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollEndTimerRef.current) clearTimeout(scrollEndTimerRef.current);
    };
  }, [mirrorMode, onMirrorSync]);

  const handleToggleQr = (nextOpen: boolean) => {
    setShowQr(nextOpen);
    if (mirrorMode && onMirrorSync) {
      onMirrorSync({
        itemCode: focusedCode,
        panelFilter: filter,
        subCategory,
        showQr: nextOpen,
        scrollTop: null,
        scrollRatio: null,
      });
    }
  };

  const handleFilterClick = (next: BloodFilter) => {
    setFilter(next);
    setSubCategory(null);
    setFocusedCode(null);
    if (mirrorMode) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (mirrorMode && onMirrorSync) {
      onMirrorSync({
        itemCode: null,
        panelFilter: next,
        subCategory: null,
        showQr: false,
        scrollTop: 0,
        scrollRatio: 0,
      });
    }
  };

  const handleSubCategoryClick = (nextSub: string | null) => {
    setSubCategory(nextSub);
    setFocusedCode(null);
    if (mirrorMode) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (mirrorMode && onMirrorSync) {
      onMirrorSync({
        itemCode: null,
        panelFilter: filter,
        subCategory: nextSub,
        showQr: false,
        scrollTop: 0,
        scrollRatio: 0,
      });
    }
  };

  const handleCardClick = (code: string) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    const nextCode = focusedCode === code ? null : code;
    setFocusedCode(nextCode);
    if (mirrorMode && onMirrorSync) {
      onMirrorSync({
        itemCode: nextCode,
        panelFilter: filter,
        subCategory,
        showQr: false,
        scrollTop: null,
        scrollRatio: null,
      });
    }
  };

  const abnormalItems = report.items.filter((i) => i.status !== 'normal');
  const cbcItems = report.items.filter((i) => i.panel === 'CBC');
  const chemItems = report.items.filter((i) => i.panel === 'Chemistry');
  const normalCount = report.items.length - abnormalItems.length;

  const panelItems =
    filter === 'abnormal'
      ? abnormalItems
      : filter === 'CBC'
        ? cbcItems
        : filter === 'Chemistry'
          ? chemItems
          : report.items;

  // CBC 또는 Chemistry 탭 선택 시 해당 패널의 서브 카테고리 목록 생성
  const subCategories: { name: string; count: number; hasAbnormal: boolean }[] =
    filter === 'CBC' || filter === 'Chemistry'
      ? Array.from(
          panelItems.reduce((map, it) => {
            const name = it.category || '기타';
            const prev = map.get(name) || { count: 0, hasAbnormal: false };
            map.set(name, {
              count: prev.count + 1,
              hasAbnormal: prev.hasAbnormal || it.status !== 'normal',
            });
            return map;
          }, new Map<string, { count: number; hasAbnormal: boolean }>())
        ).map(([name, info]) => ({ name, ...info }))
      : [];

  const visibleItems =
    (filter === 'CBC' || filter === 'Chemistry') && subCategory
      ? panelItems.filter((i) => (i.category || '기타') === subCategory)
      : panelItems;

  const grouped = new Map<string, BloodTestItem[]>();
  for (const item of visibleItems) {
    const prefix =
      filter === 'all' &&
      cbcItems.length > 0 &&
      chemItems.length > 0 &&
      item.panel &&
      item.panel !== '기타'
        ? `[${item.panel}] `
        : '';
    const key = `${prefix}${item.category || '기타'}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(item);
  }

  const categories = Array.from(grouped.entries()).sort((a, b) => {
    const aAbn = a[1].some((i) => i.status !== 'normal') ? 0 : 1;
    const bAbn = b[1].some((i) => i.status !== 'normal') ? 0 : 1;
    return aAbn - bAbn;
  });

  return (
    <div
      onMouseDown={
        mirrorMode
          ? (e) => {
              dragRef.current = {
                active: true,
                startY: e.clientY,
                startScrollY: window.scrollY,
                moved: false,
              };
            }
          : undefined
      }
      onMouseMove={
        mirrorMode
          ? (e) => {
              if (!dragRef.current.active) return;
              const dy = e.clientY - dragRef.current.startY;
              if (Math.abs(dy) > 6) dragRef.current.moved = true;
              window.scrollTo({
                top: dragRef.current.startScrollY - dy,
                behavior: 'auto',
              });
            }
          : undefined
      }
      onMouseUp={
        mirrorMode
          ? () => {
              dragRef.current.active = false;
            }
          : undefined
      }
      onMouseLeave={
        mirrorMode
          ? () => {
              dragRef.current.active = false;
            }
          : undefined
      }
      className={`min-h-screen ${
        mirrorMode
          ? 'cursor-grab active:cursor-grabbing'
          : 'animate-kiosk-fade'
      } bg-slate-100 flex flex-col select-none touch-manipulation`}
    >
      {/* 컴팩트 고정 헤더 */}
      <header className="bg-white border-b border-slate-200 px-3.5 py-2.5 sticky top-0 z-20 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-indigo-600 shrink-0" />
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              {report.pet_name}
              {report.pet_breed ? ` (${report.pet_breed})` : ''}
            </h1>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              {report.test_date}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              {...fastTap(() => handleFilterClick('all'), {
                stopPropagation: true,
              })}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-full bg-emerald-50 active:bg-emerald-100 text-emerald-700 text-xs font-bold"
            >
              <CheckCircle2 className="w-3.5 h-3.5 pointer-events-none" />
              정상 {normalCount}
            </button>
            <button
              type="button"
              {...fastTap(
                () =>
                  handleFilterClick(
                    abnormalItems.length > 0 ? 'abnormal' : 'all'
                  ),
                { stopPropagation: true }
              )}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-full text-xs font-bold ${
                abnormalItems.length > 0
                  ? 'bg-rose-100 active:bg-rose-200 text-rose-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 pointer-events-none" />
              주의 {abnormalItems.length}
            </button>
            <button
              type="button"
              {...fastTap(() => handleToggleQr(true), {
                stopPropagation: true,
              })}
              className="inline-flex items-center gap-1 px-3.5 py-2 min-h-[38px] rounded-xl bg-slate-900 active:bg-slate-700 text-white text-xs font-bold"
            >
              <QrCode className="w-4 h-4 pointer-events-none" />
              QR
            </button>
          </div>
        </div>

        {/* CBC / Chemistry / 주의 항목 탭 바 (줄바꿈 허용으로 가로 스크롤 터치 씹힘 방지) */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            {...fastTap(() => handleFilterClick('all'))}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
              filter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            전체 ({report.items.length})
          </button>
          {cbcItems.length > 0 && (
            <button
              type="button"
              {...fastTap(() => handleFilterClick('CBC'))}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                filter === 'CBC'
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-700'
              }`}
            >
              CBC ({cbcItems.length})
            </button>
          )}
          {chemItems.length > 0 && (
            <button
              type="button"
              {...fastTap(() => handleFilterClick('Chemistry'))}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                filter === 'Chemistry'
                  ? 'bg-purple-600 text-white'
                  : 'bg-purple-50 text-purple-700'
              }`}
            >
              Chemistry ({chemItems.length})
            </button>
          )}
          {abnormalItems.length > 0 && (
            <button
              type="button"
              {...fastTap(() => handleFilterClick('abnormal'))}
              className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                filter === 'abnormal'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              주의 항목 ({abnormalItems.length})
            </button>
          )}
        </div>

        {/* CBC / Chemistry 서브 카테고리 칩 바 */}
        {subCategories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-slate-100">
            <button
              type="button"
              {...fastTap(() => handleSubCategoryClick(null))}
              className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-bold transition-colors ${
                subCategory === null
                  ? filter === 'CBC'
                    ? 'bg-blue-100 text-blue-800 border border-blue-300'
                    : 'bg-purple-100 text-purple-800 border border-purple-300'
                  : 'bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              전체
            </button>
            {subCategories.map((sc) => {
              const active = subCategory === sc.name;
              return (
                <button
                  key={sc.name}
                  type="button"
                  {...fastTap(() => handleSubCategoryClick(sc.name))}
                  className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                    active
                      ? filter === 'CBC'
                        ? 'bg-blue-600 text-white border border-blue-600'
                        : 'bg-purple-600 text-white border border-purple-600'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {sc.hasAbnormal && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        active ? 'bg-amber-300' : 'bg-rose-500'
                      }`}
                    />
                  )}
                  {sc.name} ({sc.count})
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-3 space-y-3">
        {/* 컴팩트 수의사 종합 소견 */}
        {report.vet_comment && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5">
            <Stethoscope className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug whitespace-pre-line">
              {report.vet_comment}
            </p>
          </div>
        )}

        {/* 장기별 2열 컴팩트 카드 그리드 */}
        {categories.map(([catName, catItems]) => (
          <section key={catName} className="space-y-1.5">
            <h2 className="text-xs font-extrabold text-slate-600 px-0.5">
              {catName}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {catItems.map((item, idx) => {
                const pos = calcGaugePercent(item);
                const isHigh = item.status === 'high';
                const isLow = item.status === 'low';
                const isFocused = focusedCode === item.code;
                const dimmed = focusedCode !== null && !isFocused;

                return (
                  <div
                    key={`${item.code}-${idx}`}
                    ref={(el) => {
                      if (item.code) itemRefs.current[item.code] = el;
                    }}
                    onClick={() => handleCardClick(item.code)}
                    className={`bg-white rounded-xl px-3 py-2.5 shadow-xs border-2 space-y-1.5 cursor-pointer transition-all duration-300 ${
                      isFocused
                        ? 'border-blue-600 ring-4 ring-blue-500/25 shadow-lg sm:col-span-2'
                        : isHigh
                          ? 'border-rose-200 bg-rose-50/20'
                          : isLow
                            ? 'border-amber-200 bg-amber-50/20'
                            : 'border-slate-200'
                    } ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isFocused && (
                          <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        )}
                        <span className="text-sm font-extrabold text-slate-900 truncate">
                          {item.name_ko || item.code}
                        </span>
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                          {item.code}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-sm sm:text-base font-extrabold tabular-nums ${
                            isHigh
                              ? 'text-rose-600'
                              : isLow
                                ? 'text-amber-600'
                                : 'text-slate-900'
                          }`}
                        >
                          {item.value_text}
                          {item.unit && (
                            <span className="text-[10px] font-semibold text-slate-400 ml-0.5">
                              {item.unit}
                            </span>
                          )}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isHigh
                              ? 'bg-rose-100 text-rose-700'
                              : isLow
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isHigh ? '높음 ▲' : isLow ? '낮음 ▼' : '정상'}
                        </span>
                      </div>
                    </div>

                    {/* 슬림 게이지 바 + 정상 범위 */}
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 h-2 rounded-full bg-slate-100 overflow-visible flex">
                        <div className="w-1/4 h-full rounded-l-full bg-amber-100/90" />
                        <div className="w-2/4 h-full bg-emerald-200" />
                        <div className="w-1/4 h-full rounded-r-full bg-rose-100/90" />
                        <div
                          style={{ left: `${pos}%` }}
                          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow ${
                            isHigh
                              ? 'bg-rose-600'
                              : isLow
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                          }`}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums">
                        {item.ref_text || '-'}
                      </span>
                    </div>

                    {/* 설명 */}
                    {item.description && (
                      <p
                        className={`text-[11px] sm:text-xs leading-snug ${
                          isFocused
                            ? 'text-blue-950 font-semibold'
                            : 'text-slate-500 truncate'
                        }`}
                      >
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </main>

      {/* QR 코드 보고서 다운로드 팝업 */}
      {showQr && (
        <div
          onClick={() => handleToggleQr(false)}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 animate-kiosk-fade"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-xs rounded-3xl p-6 shadow-2xl text-center space-y-4 animate-kiosk-in"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                <QrCode className="w-5 h-5 text-blue-600" />
                혈액검사 보고서 받기
              </h2>
              <button
                type="button"
                onClick={() => handleToggleQr(false)}
                className="p-1.5 rounded-xl bg-slate-100 active:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5 pointer-events-none" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex flex-col items-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="혈액검사 PDF QR 코드"
                  className="w-52 h-52 object-contain"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
                  QR 생성 중...
                </div>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">
                휴대폰 카메라로 QR을 스캔하세요
              </p>
              <p className="text-xs text-slate-500">
                {report.pet_name} 혈액검사 결과 PDF를 바로 저장할 수 있습니다.
              </p>
              {pdfUrl && (
                <p className="text-[10px] text-slate-400 break-all pt-1">
                  {pdfUrl}
                </p>
              )}
            </div>

            <button
              type="button"
              {...fastTap(() => handleToggleQr(false))}
              className="w-full py-3.5 rounded-2xl bg-slate-900 active:bg-slate-800 text-white font-bold text-base"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
