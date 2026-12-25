import { getPayment } from './portone-client'
import {
  findPaymentById,
  markPaymentPaid,
  markPaymentFailed,
  activateUserPlan,
  markPaymentCancelled,
  expireUserPlan,
  cancelActiveBillingKeys,
  hasNewerPaidPayment,
} from './repository'
import { PLANS } from './plans'
import type { PlanId } from './plans'
import type { ConfirmResponse } from './types'

// 결제 검증 후 플랜 활성화 (멱등: 이미 PAID면 즉시 반환)
export async function verifyAndActivate(paymentId: string): Promise<ConfirmResponse> {
  const dbPayment = await findPaymentById(paymentId)
  if (!dbPayment) throw new Error('결제 레코드를 찾을 수 없습니다')

  // 이미 처리된 결제 — 멱등 반환
  if (dbPayment.status === 'PAID') {
    const expiresAt = addOneMonth(dbPayment.paid_at ?? new Date().toISOString())
    return {
      success: true,
      plan: dbPayment.plan,
      expiresAt,
      receiptUrl: dbPayment.receipt_url,
    }
  }

  // 포트원에서 실제 결제 상태 조회
  const pgPayment = await getPayment(paymentId)

  if (pgPayment.status !== 'PAID') {
    await markPaymentFailed(paymentId, `포트원 상태: ${pgPayment.status}`)
    throw new Error(`결제가 완료되지 않았습니다 (상태: ${pgPayment.status})`)
  }

  // 금액 검증 — 서버 상수(PLANS[plan].price)와 일치하는지 확인.
  // 2026-07 프로모 전면 종료: 할인가가 없으므로 정상가 단일 비교.
  // (6월 프로모 기간 결제는 이미 PAID 확정 — 이 검증은 PENDING 신규 결제에만 적용된다)
  const planInfo = PLANS[dbPayment.plan as PlanId]
  const allowedAmounts = [planInfo.price]
  const actualAmount = pgPayment.amount.total
  if (!allowedAmounts.includes(actualAmount)) {
    await markPaymentFailed(
      paymentId,
      `금액 불일치: 허용 ${allowedAmounts.join('/')}, 실제 ${actualAmount}`,
    )
    throw new Error('결제 금액이 일치하지 않습니다')
  }

  const paidAt = pgPayment.paidAt ?? new Date().toISOString()
  const expiresAt = addOneMonth(paidAt)

  await markPaymentPaid({
    paymentId,
    pgTxId: pgPayment.transactionId,
    pgProvider: pgPayment.pgProvider,
    paymentMethod: pgPayment.method?.type ?? 'CARD',
    cardName: pgPayment.method?.card?.name ?? null,
    receiptUrl: pgPayment.receiptUrl ?? null,
    paidAt,
    rawResponse: {
      id: pgPayment.id,
      status: pgPayment.status,
      pgProvider: pgPayment.pgProvider,
      amount: pgPayment.amount,
      paidAt: pgPayment.paidAt,
    },
  })

  await activateUserPlan({
    userId: dbPayment.user_id,
    plan: dbPayment.plan,
    expiresAt,
  })

  return {
    success: true,
    plan: dbPayment.plan,
    expiresAt,
    receiptUrl: pgPayment.receiptUrl ?? null,
  }
}

function addOneMonth(isoDate: string): string {
  const d = new Date(isoDate)
  d.setMonth(d.getMonth() + 1)
  return d.toISOString()
}

export interface CancelAndDeactivateResult {
  paymentId: string
  alreadyCancelled: boolean
  userId: string
  cancelledAt: string
}

/**
 * 결제 취소 동기화 — 포트원에서 실제로 CANCELLED 상태인 결제를
 * DB에 반영하고 해당 사용자의 플랜을 즉시 만료시킨다.
 *
 * 멱등: 이미 CANCELLED인 결제도 안전하게 다시 호출 가능 (중복 만료 OK).
 *
 * Why: 포트원에서 환불해도 우리 DB는 그대로라서 사용자가 만료일까지
 * 글 생성을 계속할 수 있는 버그 방지용.
 */
export async function cancelAndDeactivate(
  paymentId: string,
  options: { cancellationId?: string | null; reason?: string | null } = {},
): Promise<CancelAndDeactivateResult> {
  const dbPayment = await findPaymentById(paymentId)
  if (!dbPayment) throw new Error('결제 레코드를 찾을 수 없습니다')

  const alreadyCancelled = dbPayment.status === 'CANCELLED'

  if (!alreadyCancelled) {
    const pgPayment = await getPayment(paymentId)
    if (pgPayment.status !== 'CANCELLED' && pgPayment.status !== 'PARTIAL_CANCELLED') {
      throw new Error(`포트원 결제가 취소되지 않았습니다 (상태: ${pgPayment.status})`)
    }

    const cancelledAt = pgPayment.cancelledAt ?? new Date().toISOString()

    await markPaymentCancelled({
      paymentId,
      cancellationId: options.cancellationId ?? null,
      cancelledAt,
      reason: options.reason ?? null,
    })
  }

  // 지난 결제의 환불 알림이 늦게 오면 그 사이 새로 낸 구독까지 꺼진다. 나중 결제가 살아 있으면 구독은 둔다.
  if (!(await hasNewerPaidPayment(dbPayment))) {
    await expireUserPlan(dbPayment.user_id)
    await cancelActiveBillingKeys(dbPayment.user_id)
  }

  return {
    paymentId,
    alreadyCancelled,
    userId: dbPayment.user_id,
    cancelledAt: dbPayment.cancelled_at ?? new Date().toISOString(),
  }
}
