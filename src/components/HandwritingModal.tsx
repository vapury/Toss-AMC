'use client';

import { useEffect, useRef, useState } from 'react';
import { Eraser, Check, X } from 'lucide-react';

interface HandwritingModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  guideText: string; // 옅은 글씨 따라쓰기 가이드
  initialValue?: string | null;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}

export default function HandwritingModal({
  open,
  title,
  subtitle,
  guideText,
  onClose,
  onSave,
}: HandwritingModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHasStroke(false);

    const resize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 6;
      }
    };

    // 모달 렌더 직후 크기 계산
    const timer = setTimeout(resize, 30);
    window.addEventListener('resize', resize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    isDrawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
    // 점만 찍어도 표시되도록
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;

    // 실제 글씨가 그려진 영역만 자동 크롭하여 PDF에서 크게 보이도록 최적화
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const { width, height } = canvas;
      const imgData = ctx.getImageData(0, 0, width, height).data;
      let minX = width;
      let minY = height;
      let maxX = 0;
      let maxY = 0;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const alpha = imgData[(y * width + x) * 4 + 3];
          if (alpha > 10) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX > minX && maxY > minY) {
        const pad = Math.round(14 * (window.devicePixelRatio || 1));
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(width - sx, maxX - minX + pad * 2);
        const sh = Math.min(height - sy, maxY - minY + pad * 2);

        const cropped = document.createElement('canvas');
        cropped.width = sw;
        cropped.height = sh;
        const cctx = cropped.getContext('2d');
        if (cctx) {
          cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
          onSave(cropped.toDataURL('image/png'));
          return;
        }
      }
    }

    onSave(canvas.toDataURL('image/png'));
  };

  // 가이드 텍스트의 가장 긴 줄 길이에 따라 폰트 크기 자동 조절
  const maxLineLen = Math.max(
    ...guideText.split('\n').map((l) => l.trim().length)
  );
  const guideFontSize =
    maxLineLen <= 4
      ? 'clamp(3.2rem, 12vw, 6.5rem)'
      : maxLineLen <= 10
        ? 'clamp(2.4rem, 8.5vw, 5rem)'
        : 'clamp(1.7rem, 6vw, 3.6rem)';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 select-none touch-none">
      <div className="bg-white w-full h-full max-w-4xl max-h-[94vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* 상단 헤더 */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-3 rounded-xl bg-slate-200/80 active:bg-slate-300 active:scale-95 text-slate-700 touch-manipulation transition-transform"
            aria-label="닫기"
          >
            <X className="w-6 h-6 pointer-events-none" />
          </button>
        </div>

        {/* 대형 필기 패드 + 옅은 따라쓰기 가이드 */}
        <div
          ref={containerRef}
          className="relative flex-1 bg-white m-3 sm:m-4 rounded-2xl border-2 border-dashed border-blue-300 overflow-hidden select-none touch-none"
        >
          {/* 배경 따라쓰기 워터마크 (PDF에는 포함되지 않음) */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
            <span
              style={{ fontSize: guideFontSize }}
              className="font-bold text-slate-300/65 tracking-wider leading-tight select-none break-keep whitespace-pre-line"
            >
              {guideText}
            </span>
          </div>

          {/* 가이드 밑줄 */}
          <div className="pointer-events-none absolute left-8 right-8 bottom-1/4 border-b border-slate-200/80" />

          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative z-10 w-full h-full touch-none cursor-crosshair"
          />
        </div>

        {/* 하단 버튼 */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center gap-3">
          <button
            type="button"
            onClick={handleClear}
            className="px-6 py-4 rounded-2xl bg-slate-200 active:bg-slate-300 active:scale-95 text-slate-800 font-bold text-base flex items-center gap-2 touch-manipulation transition-transform"
          >
            <Eraser className="w-5 h-5 pointer-events-none" />
            다시 쓰기
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!hasStroke}
            className="flex-1 py-4 rounded-2xl bg-blue-600 active:bg-blue-700 active:scale-[0.98] disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-lg flex items-center justify-center gap-2 shadow-sm touch-manipulation transition-transform"
          >
            <Check className="w-6 h-6 pointer-events-none" />
            작성 완료
          </button>
        </div>
      </div>
    </div>
  );
}
