import { EventEmitter } from 'events';

// Next.js 개발 환경(HMR)에서도 싱글톤 유지
const globalForEvents = globalThis as unknown as {
  kioskEmitter?: EventEmitter;
};

export const kioskEmitter =
  globalForEvents.kioskEmitter ?? new EventEmitter();

if (process.env.NODE_ENV !== 'production') {
  globalForEvents.kioskEmitter = kioskEmitter;
}

kioskEmitter.setMaxListeners(50);

export type KioskEvent =
  | { type: 'consent_sent'; consentId: string }
  | { type: 'consent_completed'; consentId: string }
  | { type: 'blood_report_sent'; reportId: string }
  | {
      type: 'blood_focus';
      reportId: string;
      itemCode: string | null;
      panelFilter?: 'all' | 'CBC' | 'Chemistry' | 'abnormal' | 'trend';
      subCategory?: string | null;
      showQr?: boolean;
      scrollTop?: number | null;
      scrollRatio?: number | null;
    }
  | { type: 'settings_updated' }
  | { type: 'kiosk_reset' };

export function emitKioskEvent(event: KioskEvent) {
  kioskEmitter.emit('kiosk', event);
}
