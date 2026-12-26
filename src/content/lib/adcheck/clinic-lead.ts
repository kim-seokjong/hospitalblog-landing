import type { NextRequest } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isBotUserAgent } from '../bot-user-agent.ts';
import { ANON_ID_COOKIE, isValidAnonId } from '../funnel-events.ts';
import { INTERNAL_COOKIE, INTERNAL_COOKIE_VALUE } from '../internal-traffic.ts';
import type { ClinicCandidate } from '../clinic-diagnosis/types.ts';

/** 병원 이름 검수를 돌린 기록. 「1회 무료」도 이 기록으로 센다. */
export const CLINIC_LEAD_SOURCE = 'adcheck-name';

export interface Visitor {
  readonly anonId: string | null;
  readonly isBot: boolean;
  readonly isInternal: boolean;
}

export function readVisitor(req: NextRequest): Visitor {
  const anon = req.cookies.get(ANON_ID_COOKIE)?.value ?? '';
  return {
    anonId: isValidAnonId(anon) ? anon : null,
    isBot: isBotUserAgent(req.headers.get('user-agent') ?? ''),
    isInternal: req.cookies.get(INTERNAL_COOKIE)?.value === INTERNAL_COOKIE_VALUE,
  };
}

/**
 * first=처음, again=같은 병원을 다시 봄(기록을 또 남기지 않는다), spent=이미 다른 병원에 씀.
 * 통신사 공용 주소를 쓰는 다른 원장까지 막지 않으려고 IP 로는 세지 않는다.
 */
export async function freeUse(db: SupabaseClient, visitor: Visitor, mngNo: string): Promise<'first' | 'again' | 'spent'> {
  if (!visitor.anonId) return 'first';
  const { data, error } = await db.from('clinic_diagnosis_leads').select('mng_no')
    .eq('anon_id', visitor.anonId).eq('source', CLINIC_LEAD_SOURCE).limit(50);
  if (error) throw new Error(`무료 검수 기록 조회 실패: ${error.message}`);
  const used = (data ?? []).map((row) => row.mng_no as string);
  if (used.includes(mngNo)) return 'again';
  return used.length > 0 && !visitor.isInternal ? 'spent' : 'first';
}

export async function saveClinicLead(
  db: SupabaseClient, visitor: Visitor, clinic: ClinicCandidate, found: { blogId: string | null; siteUrl: string | null },
): Promise<void> {
  const { error } = await db.from('clinic_diagnosis_leads').insert({
    mng_no: clinic.mngNo,
    clinic_name: clinic.name.slice(0, 120),
    region: `${clinic.province} ${clinic.region}`.trim().slice(0, 60),
    specialty: clinic.specialty.slice(0, 40),
    phone: clinic.phone.slice(0, 30),
    blog_id: found.blogId,
    site_url: found.siteUrl,
    source: CLINIC_LEAD_SOURCE,
    anon_id: visitor.anonId,
    is_bot: visitor.isBot,
    is_internal: visitor.isInternal,
  });
  // 기록을 못 남겨도 원장이 볼 결과까지 버리지는 않는다.
  if (error) console.error('[adcheck] 병원 검수 기록 저장 실패:', error.message);
}
