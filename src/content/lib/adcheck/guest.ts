import { createHmac } from 'node:crypto';
import { createAdminClient } from '@/dev/lib/supabase/server';
import { extractClientIp, kstDayKey } from '../blog-check-limits.ts';

const PER_DAY = 100;

export type GuestTurn = 'ok' | 'ip' | 'total' | 'error';

const PER_VISITOR = 10;

/** 가입 전 병원 이름 검수가 하루에 도는 횟수를 센다. */
export async function takeGuestTurn(headers: Headers): Promise<GuestTurn> {
  try {
    const day = kstDayKey();
    const salt = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
    const who = createHmac('sha256', salt).update(`clinic${day}:${extractClientIp(headers)}`).digest('hex').slice(0, 32);
    const { data, error } = await createAdminClient().rpc('adcheck_guest_take', {
      p_day: day, p_who: who, p_who_limit: PER_VISITOR, p_total_limit: PER_DAY,
    });
    if (error) throw new Error(error.message);
    return data === 'ok' || data === 'ip' ? data : 'total';
  } catch (error) {
    console.error('[adcheck] 체험 횟수 확인 실패:', error instanceof Error ? error.message : error);
    return 'error';
  }
}

export const GUEST_LIMIT_TEXT: Readonly<Record<'ip' | 'total', string>> = {
  ip: '오늘 무료 검수 횟수를 모두 쓰셨습니다. 병원을 등록하시면 계속 검사하실 수 있습니다.',
  total: '오늘은 무료 검수가 모두 찼습니다. 내일 다시 이용하시거나 병원을 등록해 주세요.',
};
