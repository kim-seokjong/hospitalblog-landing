import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient, createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';
import { isActiveContentPlan, isActivePlan } from '@/payment/lib/plans';

export interface AdcheckMember {
  readonly userId: string;
  readonly db: SupabaseClient;
  /** 예전 글 작성 요금제 회원(또는 관리자)인지. 글 작성 화면 길을 보여 줄 때 쓴다. */
  readonly writer: boolean;
}

export type AccessResult =
  | { readonly ok: true; readonly member: AdcheckMember }
  | { readonly ok: false; readonly response: NextResponse };

function deny(error: string, code: string, status: number): AccessResult {
  return { ok: false, response: NextResponse.json({ error, code }, { status }) };
}

/** 유료 구독이 살아 있는 회원만 통과한다. 예전 요금제 회원도 그대로 쓸 수 있다. */
export async function requireAdcheckMember(): Promise<AccessResult> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return deny('로그인이 필요합니다.', 'login', 401);
  const db = createAdminClient();
  if (isAdmin(user.email)) return { ok: true, member: { userId: user.id, db, writer: true } };
  const { data: profile, error } = await db.from('profiles').select('plan, plan_expires_at').eq('id', user.id).single();
  if (error || !profile) {
    console.error('[adcheck] 회원 정보 조회 실패:', error?.message);
    return deny('회원 정보를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'profile', 503);
  }
  if (!isActivePlan(profile.plan, profile.plan_expires_at)) return deny('구독을 시작하면 이용하실 수 있습니다.', 'plan', 402);
  return { ok: true, member: { userId: user.id, db, writer: isActiveContentPlan(profile.plan, profile.plan_expires_at) } };
}

export function serverError(where: string, error: unknown): NextResponse {
  console.error(`[adcheck] ${where}:`, error instanceof Error ? error.message : error);
  return NextResponse.json({ error: '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 });
}

/** 본문을 JSON 객체로 읽는다. 아니면 null. */
export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const data: unknown = await req.json();
    return data !== null && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
