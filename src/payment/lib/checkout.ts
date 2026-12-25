/**
 * 첫 결제의 문지기. 카드를 긁기 전에 회원별 표시를 잡고, 앞선 결제가 끝맺지 못했으면
 * 포트원에 결과를 물어본 뒤에만 넘겨받는다. 시간이 지났다는 이유만으로 새로 긁지 않는다.
 */
export interface CheckoutLock {
  readonly acquired: boolean
  /** 지금 표시를 쥔 결제 */
  readonly holder: string
  /** 앞선 요청이 이미 끝났다고 볼 만큼(5분) 지났는가. 함수 최대 실행 시간보다 길다. */
  readonly stale: boolean
}

export type PgState = 'paid' | 'dead' | 'unknown'

export interface CheckoutDeps {
  readonly take: (replace: string | null) => Promise<CheckoutLock>
  readonly stateOf: (paymentId: string) => Promise<PgState>
}

export type CheckoutTurn =
  | { readonly kind: 'charge' }
  | { readonly kind: 'busy' }
  | { readonly kind: 'settle'; readonly paymentId: string }

/** 조회 결과를 셋으로 나눈다. 모르는 상태는 'unknown' — 긁지 않는 쪽이 안전하다. */
export async function readPgState(lookup: () => Promise<{ status: string }>): Promise<PgState> {
  try {
    const { status } = await lookup()
    if (status === 'PAID') return 'paid'
    return status === 'FAILED' || status === 'CANCELLED' || status === 'PARTIAL_CANCELLED' ? 'dead' : 'unknown'
  } catch (e) {
    // 404 = 승인 요청이 포트원에 닿지 않았다.
    return e instanceof Error && /조회 실패 \[404\]/.test(e.message) ? 'dead' : 'unknown'
  }
}

export async function openCheckout(deps: CheckoutDeps): Promise<CheckoutTurn> {
  const first = await deps.take(null)
  if (first.acquired) return { kind: 'charge' }
  if (!first.stale) return { kind: 'busy' }
  const state = await deps.stateOf(first.holder)
  if (state === 'paid') return { kind: 'settle', paymentId: first.holder }
  if (state === 'unknown') return { kind: 'busy' }
  const second = await deps.take(first.holder)
  return second.acquired ? { kind: 'charge' } : { kind: 'busy' }
}

/** 포트원이 거절이라고 답한 경우만 true. 409 는 「이미 결제됨」일 수 있어 뺀다. */
export function isClearRejection(e: unknown): boolean {
  return e instanceof Error && /결제 실패 \[4(?!09)\d\d\]/.test(e.message)
}

/** 이 결제의 플랜이 이미 켜져 있는가. 저장을 거치며 1초 안쪽으로 어긋날 수 있다. */
export function isPlanOn(
  profile: { readonly plan: string; readonly plan_expires_at: string | null } | null,
  plan: string,
  expiresAt: string,
): boolean {
  if (!profile?.plan_expires_at || profile.plan !== plan) return false
  return new Date(profile.plan_expires_at).getTime() >= new Date(expiresAt).getTime() - 1000
}
