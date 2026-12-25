// 플랜 정의 (단일 소스). 결제·사용량 가드·마이페이지·관리자·SEO 가 모두 참조한다.
//
// 2026-12-25: 새로 파는 것은 adcheck(의료광고 문구 검수 월 49,000원) 하나다.
//   아래 글 생성 플랜은 모두 hidden. 기존 구독자만 유지한다.
//
// 이전 플랜 구조 (2026-07-31 개편: 무제한 2종 판매 중단 → 발행 대행 "케어" 2종 신설):
//   [블로그 전용 — DoctorPost]
//     standard       스탠다드      ₩199,000  블로그 20 + 이미지 (셀프 발행)
//     standard_care  스탠다드 케어 ₩399,000  블로그 20 + **네이버 발행 대행**
//   [번들 — ClinicFlix (블로그 + 영상 + 멀티채널)]
//     growth8_standard  올인원 그로스  ₩499,000  블로그 20 / 영상 6 / 채널 20 (셀프 발행)
//     growth_care       올인원 케어    ₩699,000  같은 구성 + **발행·게시 대행**
//   [레거시 — 공개 비노출·기존 구독자 유지]
//     basic      베이직     ₩99,000   블로그 10        ← 2026-06 판매 중단
//     pro        프로       ₩399,000  블로그 무제한    ← 2026-07-31 판매 중단
//     pro12_pro  올인원 프로 ₩699,000  블로그 무제한 외 ← 2026-07-31 판매 중단
//
// 무제한 2종을 내린 이유: 발행 대행과 "무제한"은 양립하지 않고(대행 노동이 캡 없이 늘어남),
// 무제한 플랜은 마진 변동 리스크만 있었다. 대행 티어가 같은 가격점(399k/699k)을 대체한다.

export type PlanId =
  | 'adcheck' // 2026-12-25 신설: 의료광고 문구 검수. 글 생성 한도는 없다(아래 isContentPlanId)
  | 'basic' // LEGACY (hidden)
  | 'standard'
  | 'standard_care'
  | 'pro' // LEGACY (hidden, 2026-07-31 판매 중단)
  | 'growth8_standard'
  | 'growth_care'
  | 'pro12_pro' // LEGACY (hidden, 2026-07-31 판매 중단)

export type PlanCategory = 'adcheck' | 'blog' | 'bundle'

/**
 * 분리된 사용 한도.
 *  -1 = 무제한, 0 = 미포함
 *   blog     월 블로그(AI 본문) 생성 건수
 *   video    월 영상 생성 건수      (ClinicFlix 연동 전까지 enforce 미구현)
 *   channels 월 멀티채널 세트 건수  (쓰레드·카드뉴스·인스타·스토리 등)
 */
export interface PlanLimits {
  blog: number
  video: number
  channels: number
}

export interface Plan {
  id: PlanId
  name: string
  category: PlanCategory
  price: number // KRW 월 구독료 (첫 달 포함 항상 정상가 — 2026-07 프로모 전면 종료)
  limits: PlanLimits
  /**
   * 채널 무제한 플랜의 월간 공정사용(fair-use) 소프트캡 (세트 기준).
   * limits.channels === -1 인 플랜에만 의미가 있다. 하드 차단이 아닌 안내/모니터링용.
   */
  fairUseCap?: number
  /**
   * @deprecated 하위호환 별칭. 항상 limits.blog 와 동일하게 설정한다.
   * 기존 코드(usage-guard, mypage, notification-service 등)가 `plan.usageLimit`(월 블로그 한도)
   * 을 참조하므로 제거하지 않는다. 신규 코드는 limits.blog 를 직접 사용할 것.
   */
  usageLimit: number
  features: string[]
  recommended?: boolean
  /** 공개 요금제(PricingSection)에 노출하지 않는 레거시/숨김 플랜 */
  hidden?: boolean
}

export const PLANS: Record<PlanId, Plan> = {
  // ───────────── 의료광고 문구 검수 (2026-12-25~ 유일한 공개 상품) ─────────────
  adcheck: {
    id: 'adcheck',
    name: '의료광고 문구 검수',
    category: 'adcheck',
    price: 49000,
    limits: { blog: 0, video: 0, channels: 0 },
    usageLimit: 0,
    features: [
      '글 붙여넣기 검수',
      '이미 올린 네이버 블로그·홈페이지 글 검사',
      '문장마다 이유와 고친 문장',
      '새 글이 올라오면 자동 검사, 고칠 문장이 있을 때만 메일 알림',
      '한 달 점검 기록',
    ],
  },

  // ──────────────────────────────────────────────────────────────
  // LEGACY: 베이직은 신규 공개 판매를 중단했다(2026-06 개편).
  // 기존 베이직 구독자(grandfathered)의 사용량/결제 enforce 를 위해 정의는 유지한다.
  // PricingSection 등 공개 UI 에는 hidden:true 로 노출하지 않는다.
  // DB profiles.plan / payments.plan 의 'basic' 행은 계속 유효해야 한다.
  // ──────────────────────────────────────────────────────────────
  basic: {
    id: 'basic',
    name: '베이직',
    category: 'blog',
    price: 99000,
    limits: { blog: 10, video: 0, channels: 0 },
    usageLimit: 10, // = limits.blog (deprecated alias)
    features: ['AI 블로그 월 10건', 'SEO 분석', '네이버 검색 트렌드'],
    hidden: true,
  },

  // ───────────── 블로그 전용 (DoctorPost) ─────────────
  standard: {
    id: 'standard',
    name: '스탠다드',
    category: 'blog',
    price: 199000,
    limits: { blog: 20, video: 0, channels: 0 },
    usageLimit: 20, // = limits.blog
    features: [
      'AI 블로그 월 20건',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수',
      'SEO 분석',
      '네이버 검색 트렌드',
    ],
    hidden: true,
  },
  standard_care: {
    id: 'standard_care',
    name: '스탠다드 케어',
    category: 'blog',
    price: 399000,
    limits: { blog: 20, video: 0, channels: 0 },
    usageLimit: 20, // = limits.blog
    features: [
      'AI 블로그 월 20건',
      '네이버 블로그 발행 대행 (월 20편)',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수 후 발행',
      'SEO 분석',
      '네이버 검색 트렌드',
      '우선 고객 지원',
    ],
    recommended: true,
    hidden: true,
  },

  // ──────────────────────────────────────────────────────────────
  // LEGACY: 프로(무제한)는 2026-07-31 신규 판매를 중단했다(케어 개편).
  // 기존 구독자 사용량/결제 enforce 를 위해 정의는 유지한다. hidden:true.
  // ──────────────────────────────────────────────────────────────
  pro: {
    id: 'pro',
    name: '프로',
    category: 'blog',
    price: 399000,
    limits: { blog: -1, video: 0, channels: 0 },
    usageLimit: -1, // = limits.blog
    features: [
      'AI 블로그 무제한',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수',
      'SEO 분석',
      '네이버 검색 트렌드',
      '우선 고객 지원',
    ],
    hidden: true,
  },

  // ───────────── 번들 (ClinicFlix: 블로그 + 영상 + 멀티채널) ─────────────
  growth8_standard: {
    id: 'growth8_standard',
    name: '올인원 그로스',
    category: 'bundle',
    price: 499000,
    limits: { blog: 20, video: 6, channels: 20 },
    usageLimit: 20, // = limits.blog
    features: [
      'AI 블로그 월 20건',
      'AI 영상 월 6건',
      '멀티채널 세트 월 20건 (쓰레드·카드뉴스·인스타·스토리)',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수',
      'SEO 분석',
      '네이버 검색 트렌드',
    ],
    hidden: true,
  },
  growth_care: {
    id: 'growth_care',
    name: '올인원 케어',
    category: 'bundle',
    price: 699000,
    limits: { blog: 20, video: 6, channels: 20 },
    usageLimit: 20, // = limits.blog
    features: [
      'AI 블로그 월 20건',
      'AI 영상 월 6건',
      '멀티채널 세트 월 20건 (쓰레드·카드뉴스·인스타·스토리)',
      '블로그·영상·멀티채널 발행 대행',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수 후 발행',
      'SEO 분석',
      '네이버 검색 트렌드',
      '우선 고객 지원',
    ],
    hidden: true,
  },

  // ──────────────────────────────────────────────────────────────
  // LEGACY: 올인원 프로(무제한)는 2026-07-31 신규 판매를 중단했다(케어 개편).
  // 기존 구독자 사용량/결제 enforce 를 위해 정의는 유지한다. hidden:true.
  // ──────────────────────────────────────────────────────────────
  pro12_pro: {
    id: 'pro12_pro',
    name: '올인원 프로',
    category: 'bundle',
    price: 699000,
    limits: { blog: -1, video: 10, channels: -1 },
    fairUseCap: 60, // 채널 무제한 공정사용 소프트캡 (월 60세트)
    usageLimit: -1, // = limits.blog
    features: [
      'AI 블로그 무제한',
      'AI 영상 월 10건',
      '멀티채널 세트 무제한 (공정사용 월 60세트)',
      '이미지 생성 (실사/카드뉴스)',
      '독창성 검사',
      '의료광고법 검수',
      'SEO 분석',
      '네이버 검색 트렌드',
      '우선 고객 지원',
    ],
    hidden: true,
  },
}

/**
 * 유효한 유료 플랜 ID 전체 (레거시 basic 포함).
 * 결제 검증·사용량 가드·정기결제 cron 이 참조한다. basic 구독자 enforce 를 위해 포함한다.
 */
export const PAID_PLAN_IDS: PlanId[] = [
  'adcheck',
  'basic', // LEGACY: 신규 판매 중단, 기존 구독자 enforce 위해 유지
  'standard',
  'standard_care',
  'pro', // LEGACY (2026-07-31 판매 중단)
  'growth8_standard',
  'growth_care',
  'pro12_pro', // LEGACY (2026-07-31 판매 중단)
]

/**
 * 공개 요금제(PricingSection / 랜딩)에 노출할 플랜 ID.
 * 레거시(basic·pro·pro12_pro)는 제외한다.
 */
export const PUBLIC_PLAN_IDS: PlanId[] = ['adcheck']

// ─────────────────────────────────────────────────────────────
// 프로모션 전면 종료 (2026-07-02 정책): 할인/무료체험 신규 부여 없음.
// 전 플랜이 첫 달부터 정상가(plan.price)로 결제된다.
// 6월 프로모 기간에 가입한 기존 무료체험 회원의 trial_until 처리(해지·cron·표시)는
// repository/cron/change-plan 에 남아 있으며 이는 기존 가입자 보호용 — 제거 금지.
// ─────────────────────────────────────────────────────────────

export function getPlan(id: PlanId): Plan {
  return PLANS[id]
}

/**
 * 발행 대행(케어) 플랜 여부 — 결제 진입 시 계정 위임·발행 대행 특약(약관 제8조의2)
 * 동의(careTermsAgreed)가 필수인 플랜. prepare/change-plan 서버 검증이 참조한다.
 */
export function isCarePlanId(id: PlanId): boolean {
  return id === 'standard_care' || id === 'growth_care'
}

// ─────────────────────────────────────────────────────────────
// 업그레이드 (마이페이지 인앱 플랜 상향)
// ─────────────────────────────────────────────────────────────

/**
 * 허용된 업그레이드 경로 맵 (명시적 화이트리스트).
 * 키 = 현재 플랜, 값 = 업그레이드 가능한 상위 플랜 목록.
 * 여기에 없는 경로(동일 플랜·다운그레이드 포함)는 업그레이드가 아니다.
 */
const ALLOWED_UPGRADES: Record<PlanId, PlanId[]> = {
  adcheck: [],
  basic: ['standard', 'standard_care', 'growth8_standard', 'growth_care'],
  standard: ['standard_care', 'growth8_standard', 'growth_care'],
  // 스탠다드 케어 → 그로스(499k)는 가격이 올라도 발행 대행이 빠지는 사이드그레이드라 제외
  standard_care: ['growth_care'],
  // 레거시 프로(무제한 399k): 신규 판매 중단 플랜(pro12_pro)으로의 경로 대신 케어 라인으로
  pro: ['growth8_standard', 'growth_care'],
  growth8_standard: ['growth_care'],
  growth_care: [],
  // 레거시 올인원 프로(699k) → 올인원 케어(699k)는 동액이라 업그레이드가 아님(전환은 별도 협의)
  pro12_pro: [],
}

/** from → to 가 허용된 업그레이드 경로인지 여부 (동일·다운그레이드는 false). */
export function isUpgrade(from: PlanId, to: PlanId): boolean {
  if (from === to) return false
  return (ALLOWED_UPGRADES[from] ?? []).includes(to)
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000

/**
 * 즉시 업그레이드 시 청구할 일할(prorated) 차액 (KRW, 0 이상 정수).
 *
 *  charge = round((to.price − from.price) × daysRemaining / cycleDays)
 *
 * - cycleDays    = round((cycleEnd − cycleStart)/일), 최소 1, 유효하지 않으면 30 fallback
 * - daysRemaining = clamp(ceil((cycleEnd − now)/일), 0, cycleDays)
 * - 음수면 0 으로 절삭한다 (다운그레이드 방어).
 */
export function proratedUpgradeCharge(
  from: Plan,
  to: Plan,
  now: Date,
  cycleStart: Date,
  cycleEnd: Date,
): number {
  const startMs = cycleStart.getTime()
  const endMs = cycleEnd.getTime()
  const nowMs = now.getTime()

  let cycleDays: number
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    cycleDays = 30
  } else {
    cycleDays = Math.max(1, Math.round((endMs - startMs) / ONE_DAY_MS))
  }

  let daysRemaining: number
  if (!Number.isFinite(endMs) || !Number.isFinite(nowMs)) {
    daysRemaining = cycleDays
  } else {
    daysRemaining = Math.min(cycleDays, Math.max(0, Math.ceil((endMs - nowMs) / ONE_DAY_MS)))
  }

  return Math.max(0, Math.round(((to.price - from.price) * daysRemaining) / cycleDays))
}

/**
 * 유효한 유료 플랜 ID인지 검사 (DB legacy 'free' / null 차단용).
 * 레거시 basic 도 유효한 유료 플랜으로 취급한다(기존 구독자 enforce).
 */
export function isPaidPlanId(value: string | null | undefined): value is PlanId {
  return value != null && (PAID_PLAN_IDS as string[]).includes(value)
}

/**
 * 만료일 기준 활성 여부 — 유료 플랜만 유효
 */
export function isActivePlan(plan: string | null | undefined, expiresAt: string | null): boolean {
  if (!isPaidPlanId(plan)) return false
  if (!expiresAt) return false
  return new Date(expiresAt) > new Date()
}

/**
 * 글·이미지 생성 기능이 포함된 유료 플랜인가.
 * adcheck 는 유료지만 생성 기능이 없다. 생성 비용이 드는 자리는 isPaidPlanId 가 아니라 이것으로 막는다.
 */
export function isContentPlanId(value: string | null | undefined): value is PlanId {
  return isPaidPlanId(value) && PLANS[value].category !== 'adcheck'
}

export const CONTENT_PLAN_IDS: PlanId[] = PAID_PLAN_IDS.filter((id) => isContentPlanId(id))

export function isActiveContentPlan(plan: string | null | undefined, expiresAt: string | null): boolean {
  return isContentPlanId(plan) && isActivePlan(plan, expiresAt)
}
