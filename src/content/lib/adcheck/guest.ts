import { createHmac } from 'node:crypto';
import { createAdminClient } from '@/dev/lib/supabase/server';
import { extractClientIp, kstDayKey } from '../blog-check-limits.ts';
import type { Finding } from './types.ts';

export const GUEST_TEXT_MAX = 2_000;
export const GUEST_BLOG_POSTS = 3;
/** 가입 전에는 고친 문장을 여기까지만 보여 준다. 찾은 문장과 이유는 모두 보여 준다. */
export const GUEST_FIXES = 2;
const PER_VISITOR = 3;
const PER_DAY = 100;

export type GuestTurn = 'ok' | 'ip' | 'total' | 'error';

/** 병원 이름 검수는 붙여넣기 체험과 횟수를 따로 센다. */
export const CLINIC_TURN = { bucket: 'clinic', perVisitor: 10 } as const;

export async function takeGuestTurn(
  headers: Headers, { bucket, perVisitor }: { bucket: string; perVisitor: number } = { bucket: '', perVisitor: PER_VISITOR },
): Promise<GuestTurn> {
  try {
    const day = kstDayKey();
    const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
    const who = createHmac('sha256', salt).update(`${bucket}${day}:${extractClientIp(headers)}`).digest('hex').slice(0, 32);
    const { data, error } = await createAdminClient().rpc('adcheck_guest_take', {
      p_day: day, p_who: who, p_who_limit: perVisitor, p_total_limit: PER_DAY,
    });
    if (error) throw new Error(error.message);
    return data === 'ok' || data === 'ip' ? data : 'total';
  } catch (error) {
    console.error('[adcheck] 체험 횟수 확인 실패:', error instanceof Error ? error.message : error);
    return 'error';
  }
}

export const GUEST_LIMIT_TEXT: Readonly<Record<'ip' | 'total', string>> = {
  ip: '오늘 체험 횟수를 모두 쓰셨습니다. 병원을 등록하시면 계속 검사하실 수 있습니다.',
  total: '오늘은 체험 검사가 모두 찼습니다. 내일 다시 이용하시거나 병원을 등록해 주세요.',
};

export type GuestFinding = Finding & { readonly locked: boolean };

export function lockFixes(findings: readonly Finding[], free = GUEST_FIXES): readonly GuestFinding[] {
  let left = free;
  return findings.map((f) => {
    if (f.level === 'look') return { ...f, locked: false };
    left -= 1;
    return left >= 0 ? { ...f, locked: false } : { ...f, suggestion: null, locked: true };
  });
}
