import { createAdminClient, createServerSupabaseClient } from '@/dev/lib/supabase/server'
import { isAdmin } from '@/hr/lib/admin'
import { PLANS, isContentPlanId } from './plans'
import {
  FREE_TRIAL_ACCESSORY_FEATURES,
  FREE_TRIAL_ACCESSORY_WINDOW_MS,
  FREE_TRIAL_DAILY_TITLE_CAP,
  freeTrialAccessoryVerdict,
  freeTrialPreBodyVerdict,
} from './free-trial-gate'

const NO_WRITING_IN_ADCHECK = {
  ok: false,
  reason: 'plan_required',
  message: '지금 이용 중인 요금제는 의료광고 문구 검수입니다. 글 작성 기능은 들어 있지 않습니다.',
  status: 402,
} as const

export type UsageGuardFailReason =
  | 'unauthenticated'
  | 'no_profile'
  | 'plan_required'
  | 'plan_expired'
  | 'limit_exceeded'
  | 'profile_required'   // 무료 체험 전 병원 프로필(병원명) 입력 필요

export interface UsageGuardSuccess {
  ok: true
  userId: string
  isAdmin: boolean
  newCount: number
  monthlyLimit: number  // -1 = 무제한
  // 무료 체험(가입 2회) 크레딧으로 소비된 생성 — 환불 시 free 경로로 복구해야 한다
  freeCredit?: boolean
  freeRemaining?: number
}

export interface UsageGuardFailure {
  ok: false
  reason: UsageGuardFailReason
  message: string
  status: number
  userId?: string
  newCount?: number
  monthlyLimit?: number
}

export type UsageGuardResult = UsageGuardSuccess | UsageGuardFailure

interface ConsumeUsageRpcResult {
  ok: boolean
  reason?: 'no_profile' | 'limit_exceeded'
  new_count?: number
  monthly_limit?: number
}

/**
 * 본문 1건 생성 직전 호출. 인증·플랜·사용량을 원자적으로 체크하고 1 증가시킨다.
 * 관리자(ADMIN_EMAILS 환경변수)는 플랜·만료·한도 체크를 모두 우회한다.
 */
export async function checkAndConsumeUsage(): Promise<UsageGuardResult> {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return {
      ok: false,
      reason: 'unauthenticated',
      message: '로그인이 필요합니다.',
      status: 401,
    }
  }

  const userIsAdmin = isAdmin(user.email)
  const admin = createAdminClient()

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('plan, plan_expires_at, hospital_name, phone, free_credits')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    return {
      ok: false,
      reason: 'no_profile',
      message: '프로필 정보를 불러올 수 없습니다.',
      status: 403,
      userId: user.id,
    }
  }

  let monthlyLimit: number

  if (userIsAdmin) {
    // 관리자는 플랜·만료·한도 체크 모두 우회 (통계용 카운트만 증가)
    monthlyLimit = -1
  } else {
    // 문구 검수 회원은 무료 체험으로도 넘기지 않는다. 남은 체험 횟수가 있어도 글 생성은 이 상품에 없다.
    if (profile.plan === 'adcheck') return NO_WRITING_IN_ADCHECK
    // free/null/unknown → 가입 무료 2회 크레딧 경로 (2026-07-04 정책, 소진 시 결제 유도)
    if (!isContentPlanId(profile.plan)) {
      return consumeFreeCredit(admin, user.id, profile)
    }

    // 만료 검사
    if (!profile.plan_expires_at || new Date(profile.plan_expires_at) <= new Date()) {
      return {
        ok: false,
        reason: 'plan_expired',
        message: '구독이 만료되었습니다. 요금제 페이지에서 갱신해주세요.',
        status: 402,
        userId: user.id,
      }
    }

    // 블로그(본문) 월 한도. plan.limits.blog 와 동일(usageLimit 는 deprecated 별칭).
    monthlyLimit = PLANS[profile.plan].limits.blog
  }

  // TODO(clinicflix-integration): 번들 플랜(growth8_standard / pro12_pro)의 영상·채널
  // 사용량은 별도 카운터로 enforce 해야 한다. ClinicFlix 생성 파이프라인이 아직
  // 없으므로 여기서는 블로그 한도만 검사한다. 연동 시:
  //   - plan.limits.video      (월 영상 생성 한도, -1=무제한)
  //   - plan.limits.channels   (월 멀티채널 세트 한도, -1=무제한)
  //   - plan.fairUseCap        (채널 무제한 플랜의 공정사용 소프트캡)
  // 을 각각 별도 consume_usage 류 RPC(예: consume_video_usage / consume_channel_usage)로
  // 원자적 체크+증가하도록 추가한다.

  const { data, error } = await admin.rpc('consume_usage', {
    p_user_id: user.id,
    p_monthly_limit: monthlyLimit,
  })

  if (error) {
    return {
      ok: false,
      reason: 'no_profile',
      message: '사용량 처리 중 오류가 발생했습니다.',
      status: 500,
      userId: user.id,
    }
  }

  const result = data as ConsumeUsageRpcResult

  if (!result.ok) {
    if (result.reason === 'limit_exceeded') {
      return {
        ok: false,
        reason: 'limit_exceeded',
        message: `이번 달 사용 한도(${result.monthly_limit}건)에 도달했습니다. 상위 플랜으로 업그레이드해주세요.`,
        status: 429,
        userId: user.id,
        newCount: result.new_count,
        monthlyLimit: result.monthly_limit,
      }
    }
    return {
      ok: false,
      reason: 'no_profile',
      message: '프로필 정보를 불러올 수 없습니다.',
      status: 403,
      userId: user.id,
    }
  }

  return {
    ok: true,
    userId: user.id,
    isAdmin: userIsAdmin,
    newCount: result.new_count ?? 0,
    monthlyLimit: result.monthly_limit ?? monthlyLimit,
  }
}

/**
 * 가입 무료 2회 크레딧 소비 (비유료 계정 전용, 2026-07-04 정책).
 *
 * 순서: 잔여 확인 → 병원 프로필 게이트(개인화+악용 문턱) → 병원명·전화 중복
 * 소프트 방어(본인인증 DI 머지 전 임시) → RPC 원자적 차감.
 */
interface FreeCreditProfile {
  hospital_name?: string | null
  phone?: string | null
  free_credits?: number | null
}

const FREE_CREDITS_TOTAL = 2
const FREE_EXHAUSTED_MESSAGE =
  '무료 체험 2회를 모두 사용하셨어요. 요금제에서 구독하시면 매달 계속 이용할 수 있습니다.'
/** 기한(가입 후 7일, migration 062)이 지난 경우 — 아직 안 쓴 회원이라 문구가 달라야 한다. */
const FREE_EXPIRED_MESSAGE =
  '가입 시 드린 무료 체험 2회의 사용 기한이 지났어요. 요금제에서 구독하시면 바로 이어서 이용할 수 있습니다.'

async function consumeFreeCredit(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  profile: FreeCreditProfile,
): Promise<UsageGuardResult> {
  const credits = profile.free_credits ?? 0
  if (credits <= 0) {
    return {
      ok: false,
      reason: 'plan_required',
      message: FREE_EXHAUSTED_MESSAGE,
      status: 402,
      userId,
    }
  }

  // ① 프로필 게이트 — 병원명이 있어야 "우리 병원 글" 경험이 되고, 악용 문턱도 된다
  if (!profile.hospital_name || !profile.hospital_name.trim()) {
    return {
      ok: false,
      reason: 'profile_required',
      message: '무료 체험은 병원 정보 입력 후 이용할 수 있어요. 마이페이지 → 프로필에서 병원명을 먼저 입력해주세요.',
      status: 403,
      userId,
    }
  }

  // ② 중복 가입 소프트 방어 — 같은 병원명+전화로 이미 무료를 소진한 다른 계정이 있으면 차단
  //    (본인인증 DI 머지 전 임시 방어. 전화 미입력 계정은 이 검사를 통과하지만
  //     병원명 게이트+원가 소액이라 감수 — DI 도입 시 완전 차단으로 대체)
  if (profile.phone && profile.phone.trim()) {
    const { data: dup } = await admin
      .from('profiles')
      .select('id')
      .eq('hospital_name', profile.hospital_name.trim())
      .eq('phone', profile.phone.trim())
      .neq('id', userId)
      .eq('free_credits', 0)
      .limit(1)
    if (dup && dup.length > 0) {
      return {
        ok: false,
        reason: 'plan_required',
        message: '이미 무료 체험을 사용한 병원입니다. 요금제에서 구독 후 이용해주세요.',
        status: 402,
        userId,
      }
    }
  }

  // ③ 원자적 차감 (잔여 > 0 조건부 UPDATE — 동시 요청 이중차감 방지)
  const { data, error } = await admin.rpc('consume_free_credit', { p_user_id: userId })
  const result = data as { ok?: boolean; remaining?: number; reason?: string } | null
  if (error || !result?.ok) {
    // 만료와 소진은 다른 사유다 (migration 062). 뭉뚱그리면 한 번도 안 쓴 회원에게
    // "2회를 모두 사용하셨어요"라는 틀린 말이 나간다.
    const expired = result?.reason === 'expired'
    return {
      ok: false,
      reason: 'plan_required',
      message: expired ? FREE_EXPIRED_MESSAGE : FREE_EXHAUSTED_MESSAGE,
      status: 402,
      userId,
    }
  }

  const remaining = result.remaining ?? 0
  return {
    ok: true,
    userId,
    isAdmin: false,
    newCount: FREE_CREDITS_TOTAL - remaining,
    monthlyLimit: FREE_CREDITS_TOTAL,
    freeCredit: true,
    freeRemaining: remaining,
  }
}

/**
 * 본문 생성이 실패했을 때 사용량을 1 차감한다 (롤백).
 * freeCredit=true 면 월 사용량이 아니라 무료 크레딧을 복구한다.
 */
export async function refundUsage(
  userId: string,
  opts?: { freeCredit?: boolean },
): Promise<void> {
  try {
    const admin = createAdminClient()
    if (opts?.freeCredit) {
      await admin.rpc('refund_free_credit', { p_user_id: userId })
    } else {
      await admin.rpc('decrement_usage', { p_user_id: userId })
    }
  } catch {
    // 롤백 실패는 조용히 무시 (사용자에게는 이미 에러를 반환한 상태)
  }
}

export type PlanGateFailReason = 'unauthenticated' | 'no_profile' | 'plan_required' | 'plan_expired'

export interface PlanGateSuccess {
  ok: true
  userId: string
  isAdmin: boolean
}

export interface PlanGateFailure {
  ok: false
  reason: PlanGateFailReason
  message: string
  status: number
}

export type PlanGateResult = PlanGateSuccess | PlanGateFailure

/**
 * 사용량 차감 없이 인증·유료플랜·만료만 검사한다. 본문 생성과 함께 호출되는
 * 이미지 라우트(generate-images, regenerate-image)처럼 차감 책임이 다른 라우트에
 * 있는 경우에 사용한다. 비인증·비결제 사용자의 외부 API 비용 발생을 차단한다.
 */
/**
 * 본문 전 단계용 게이트 — 유료 플랜이거나, 무료 체험이 남아 있는 계정.
 * 쓰는 곳: generate-titles · keywords/recommend · keyword-trend (본문을 쓰려면 반드시 지나는 단계).
 * 이미지·태그 같은 **본문 뒤 부속 기능**은 그대로 requirePaidPlan(본문 1회 이상)을 쓴다.
 */
export async function requirePlanOrFreeTrial(opts: { capTitles?: boolean } = {}): Promise<PlanGateResult> {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { ok: false, reason: 'unauthenticated', message: '로그인이 필요합니다.', status: 401 }
  }
  if (isAdmin(user.email)) return { ok: true, userId: user.id, isAdmin: true }

  const admin = createAdminClient()
  const { data: profile, error } = await admin
    .from('profiles')
    .select('plan, free_credits, free_credits_expires_at')
    .eq('id', user.id)
    .single()
  if (error || !profile) {
    return { ok: false, reason: 'no_profile', message: '프로필 정보를 불러올 수 없습니다.', status: 403 }
  }
  // 유료 플랜은 기존 판정(만료 포함) 그대로
  if (isContentPlanId(profile.plan)) return requirePaidPlan()
  if (profile.plan === 'adcheck') return NO_WRITING_IN_ADCHECK

  const verdict = freeTrialPreBodyVerdict(profile as { free_credits?: number | null; free_credits_expires_at?: string | null })
  if (verdict !== 'ok') {
    return {
      ok: false,
      reason: 'plan_required',
      message:
        verdict === 'expired' ? FREE_EXPIRED_MESSAGE
          : verdict === 'exhausted' ? FREE_EXHAUSTED_MESSAGE
            : '구독 플랜이 필요합니다. 요금제 페이지에서 결제 후 이용해주세요.',
      status: 402,
    }
  }

  // 하루 상한 — 본문을 안 쓰고 제목만 반복하는 비용 방어. 조회 실패는 통과(체험을 막는 쪽이 더 나쁘다).
  //   제목 라우트에서만 센다(키워드 추천까지 같이 막지 않게 — 코덱스 10/8 2차).
  //   ⚠️조회 후 통과라 동시 요청 몇 건은 넘을 수 있다 — 연타 방지용 느슨한 상한이다(원자 선점은 마이그레이션이 필요해 보류).
  if (!opts.capTitles) return { ok: true, userId: user.id, isAdmin: false }
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count } = await admin
    .from('usage_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('feature', 'generate-titles')
    .gte('created_at', since)
  if (typeof count === 'number' && count >= FREE_TRIAL_DAILY_TITLE_CAP) {
    return {
      ok: false,
      reason: 'plan_required',
      // 한도는 「오늘 0시」가 아니라 최근 24시간 기준이다 — 문구도 그대로 말한다(10/13 대표 결정 ③)
      message: `무료 체험 제목 생성은 24시간에 ${FREE_TRIAL_DAILY_TITLE_CAP}회까지예요. 가장 처음 만든 때로부터 24시간이 지나면 다시 쓸 수 있고, 요금제에서 구독하시면 바로 이어서 이용할 수 있습니다.`,
      status: 429,
    }
  }
  return { ok: true, userId: user.id, isAdmin: false }
}

const PLAN_REQUIRED_MESSAGE = '구독 플랜이 필요합니다. 요금제 페이지에서 결제 후 이용해주세요.'

async function freeTrialAccessoryGate(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  freeCredits: number | null | undefined,
): Promise<PlanGateResult> {
  // 크레딧을 한 번도 안 쓴 계정은 로그를 볼 필요도 없다
  if (typeof freeCredits !== 'number' || freeCredits >= FREE_CREDITS_TOTAL) {
    return { ok: false, reason: 'plan_required', message: PLAN_REQUIRED_MESSAGE, status: 402 }
  }
  const since = new Date(Date.now() - FREE_TRIAL_ACCESSORY_WINDOW_MS).toISOString()
  const countFeature = (features: readonly string[]) =>
    admin
      .from('usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .in('feature', features as string[])
      .gte('created_at', since)
  const [bodies, accessories] = await Promise.all([
    countFeature(['generate-content']),
    countFeature(FREE_TRIAL_ACCESSORY_FEATURES),
  ])
  // 비용 문턱이라 조회 실패는 닫는다(제목 상한과 반대) — 유료 계정은 이 경로를 지나지 않는다
  if (bodies.error || accessories.error || typeof bodies.count !== 'number' || typeof accessories.count !== 'number') {
    console.error('무료 체험 부속 기능 판정 조회 실패:', userId, bodies.error?.message ?? accessories.error?.message)
    return { ok: false, reason: 'no_profile', message: '잠시 후 다시 시도해주세요.', status: 503 }
  }
  const verdict = freeTrialAccessoryVerdict({
    freeCredits,
    recentBodies: bodies.count,
    recentAccessories: accessories.count,
  })
  if (verdict === 'ok') return { ok: true, userId, isAdmin: false }
  return {
    ok: false,
    reason: 'plan_required',
    message:
      verdict === 'capped'
        ? '무료 체험으로 쓸 수 있는 이미지·부가 기능 횟수를 다 쓰셨어요. 요금제에서 구독하시면 계속 이용할 수 있습니다.'
        : PLAN_REQUIRED_MESSAGE,
    status: 402,
  }
}

export async function requirePaidPlan(): Promise<PlanGateResult> {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, reason: 'unauthenticated', message: '로그인이 필요합니다.', status: 401 }
  }

  const userIsAdmin = isAdmin(user.email)
  if (userIsAdmin) {
    return { ok: true, userId: user.id, isAdmin: true }
  }

  const admin = createAdminClient()
  const { data: profile, error } = await admin
    .from('profiles')
    .select('plan, plan_expires_at, free_credits')
    .eq('id', user.id)
    .single()

  if (error || !profile) {
    return {
      ok: false,
      reason: 'no_profile',
      message: '프로필 정보를 불러올 수 없습니다.',
      status: 403,
    }
  }

  if (profile.plan === 'adcheck') return NO_WRITING_IN_ADCHECK
  if (!isContentPlanId(profile.plan)) {
    // 무료 체험 계정: 최근에 실제로 쓴 무료 본문이 있을 때만 그 글의 부속 기능(이미지 등)을
    // 본문당 상한까지 허용 — 반쪽 체험은 전환이 안 되지만, 소진·회수 계정의 무제한 사용은 막는다(10/13).
    return freeTrialAccessoryGate(admin, user.id, (profile as { free_credits?: number | null }).free_credits)
  }

  if (!profile.plan_expires_at || new Date(profile.plan_expires_at) <= new Date()) {
    return {
      ok: false,
      reason: 'plan_expired',
      message: '구독이 만료되었습니다. 요금제 페이지에서 갱신해주세요.',
      status: 402,
    }
  }

  return { ok: true, userId: user.id, isAdmin: false }
}
