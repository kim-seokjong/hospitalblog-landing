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

export type FreeUse = 'first' | 'again' | 'spent_visitor' | 'spent_clinic';

/** 처음 본 뒤 이 시간 안에는 같은 결과를 다시 볼 수 있다. */
export const FREE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * first=처음, again=방금 본 병원을 다시 봄(기록을 또 남기지 않는다),
 * spent_visitor=이미 다른 병원에 씀, spent_clinic=이 병원은 하루 전에 이미 무료로 봤음.
 * 병원으로도 세어야 같은 병원이 날마다, 또는 다른 브라우저로 계속 공짜로 보는 일이 없다.
 */
export function decideFreeUse(
  { mine, clinicFirstAt, mngNo, isInternal, now }:
  { mine: readonly string[]; clinicFirstAt: string | null; mngNo: string; isInternal: boolean; now: number },
): FreeUse {
  if (isInternal) return mine.includes(mngNo) ? 'again' : 'first';
  if (clinicFirstAt !== null && now - Date.parse(clinicFirstAt) > FREE_WINDOW_MS) return 'spent_clinic';
  if (mine.includes(mngNo)) return 'again';
  return mine.length > 0 ? 'spent_visitor' : 'first';
}

export async function freeUse(db: SupabaseClient, visitor: Visitor, mngNo: string): Promise<FreeUse> {
  const leads = () => db.from('clinic_diagnosis_leads').select('mng_no, created_at').eq('source', CLINIC_LEAD_SOURCE);
  const [mine, clinic] = await Promise.all([
    visitor.anonId ? leads().eq('anon_id', visitor.anonId).limit(50) : null,
    // 우리가 영업하려고 열어 본 것과 로봇은 병원이 쓴 것으로 치지 않는다.
    leads().eq('mng_no', mngNo).eq('is_internal', false).eq('is_bot', false).order('created_at', { ascending: true }).limit(1),
  ]);
  const failed = mine?.error ?? clinic.error;
  if (failed) throw new Error(`무료 검수 기록 조회 실패: ${failed.message}`);
  return decideFreeUse({
    mine: (mine?.data ?? []).map((row) => row.mng_no as string),
    clinicFirstAt: (clinic.data?.[0]?.created_at as string | undefined) ?? null,
    mngNo, isInternal: visitor.isInternal, now: Date.now(),
  });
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
