import type React from 'react';

interface TapState {
  startX: number;
  startY: number;
  tracking: boolean;
  lastFiredAt: number;
}

const tapStates = new WeakMap<EventTarget, TapState>();

/**
 * 안드로이드 WebView / 터치 키오스크에서 손가락이 탭 도중 몇 px 미세하게 흔들려도
 * 클릭이 취소되지 않도록 20px 이내 움직임은 즉시 탭으로 인식하는 핸들러.
 * WeakMap에 DOM 엘리먼트 단위로 상태를 저장하므로 리렌더링 중에도 상태가 유지됩니다.
 */
export function fastTap(
  handler: (e: React.SyntheticEvent) => void,
  options?: { stopPropagation?: boolean }
) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (options?.stopPropagation) e.stopPropagation();
      const prev = tapStates.get(e.currentTarget);
      tapStates.set(e.currentTarget, {
        startX: e.clientX,
        startY: e.clientY,
        tracking: true,
        lastFiredAt: prev?.lastFiredAt || 0,
      });
    },
    onPointerUp: (e: React.PointerEvent) => {
      const state = tapStates.get(e.currentTarget);
      if (!state?.tracking) return;
      state.tracking = false;
      const dx = Math.abs(e.clientX - state.startX);
      const dy = Math.abs(e.clientY - state.startY);
      if (dx <= 20 && dy <= 20) {
        if (options?.stopPropagation) e.stopPropagation();
        state.lastFiredAt = Date.now();
        handler(e);
      }
    },
    onPointerCancel: (e: React.PointerEvent) => {
      const state = tapStates.get(e.currentTarget);
      if (state) state.tracking = false;
    },
    onClick: (e: React.MouseEvent) => {
      const state = tapStates.get(e.currentTarget);
      if (state && Date.now() - state.lastFiredAt < 450) {
        if (options?.stopPropagation) e.stopPropagation();
        return;
      }
      if (options?.stopPropagation) e.stopPropagation();
      handler(e);
    },
  };
}
