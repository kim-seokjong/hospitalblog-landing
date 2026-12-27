import type { ClinicCandidate } from '../clinic-diagnosis/types.ts';
import type { ClinicReport } from './clinic-view.ts';

/**
 * 첫 화면 검수의 진행 상태를 이 탭에 남긴다.
 * 읽는 동안 다른 페이지로 갔다 오거나, 브라우저가 쉬고 있던 탭을 비우면 화면의 기억이 사라진다.
 * 남겨 둔 것이 있으면 하던 검수를 잇고, 끝난 결과는 그대로 다시 보여 준다.
 */
const KEY = 'dp_adcheck_v1';
/** 이보다 오래전에 멈춘 검수는 원장이 이미 잊은 것이라 저절로 다시 돌리지 않는다. */
const RESUME_MS = 15 * 60 * 1000;
const REPORT_MS = 24 * 60 * 60 * 1000;

export type CheckSession =
  | { readonly step: 'finding'; readonly name: string; readonly region: string; readonly at: number }
  | { readonly step: 'reading'; readonly name: string; readonly region: string; readonly clinic: ClinicCandidate; readonly at: number }
  | { readonly step: 'done'; readonly name: string; readonly region: string; readonly report: ClinicReport; readonly at: number };

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isSession(value: unknown): value is CheckSession {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.name !== 'string' || typeof v.region !== 'string' || typeof v.at !== 'number') return false;
  if (v.step === 'finding') return v.name.length > 1;
  if (v.step === 'reading') return typeof (v.clinic as ClinicCandidate | undefined)?.mngNo === 'string';
  const channels: unknown = (v.report as ClinicReport | undefined)?.channels;
  // 화면을 새로 올린 뒤 예전 모양으로 저장된 결과를 열면 깨진다.
  return v.step === 'done' && Array.isArray(channels)
    && channels.every((c) => Array.isArray(c?.readPages) && Array.isArray(c?.kinds) && Array.isArray(c?.unreadUrls));
}

export function loadSession(store: Store, now: number): CheckSession | null {
  try {
    const value: unknown = JSON.parse(store.getItem(KEY) ?? 'null');
    if (!isSession(value)) return null;
    return now - value.at <= (value.step === 'done' ? REPORT_MS : RESUME_MS) ? value : null;
  } catch {
    // 저장소를 막아 둔 브라우저이거나 값이 깨졌다. 처음부터 하면 된다.
    return null;
  }
}

export function saveSession(store: Store, session: CheckSession | null): void {
  try {
    if (session) store.setItem(KEY, JSON.stringify(session));
    else store.removeItem(KEY);
  } catch {
    // 저장하지 못해도 지금 화면의 검수는 그대로 된다.
  }
}
