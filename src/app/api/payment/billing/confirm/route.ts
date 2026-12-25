import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { chargeWithBillingKey } from '@/payment/lib/billing-client'
import {
  findPaymentById,
  markPaymentPaid,
  markPaymentFailed,
  activateUserPlan,
  getProfile,
  createBillingKey,
  hasActiveBillingKey,
  takeCheckoutLock,
  releaseCheckoutLock,
  holdsCheckoutLock,
} from '@/payment/lib/repository'
import { isClearRejection, isPlanOn, openCheckout, readPgState } from '@/payment/lib/checkout'
import { getPayment } from '@/payment/lib/portone-client'
import { verifyAndActivate } from '@/payment/lib/verify'
import { PLANS } from '@/payment/lib/plans'
import type { PlanId } from '@/payment/lib/plans'
import { sendCAPIEvent } from '@/dev/lib/meta-capi'
import { recordFunnelEvent } from '@/dev/lib/funnel-server'
import { headers } from 'next/headers'

// 결제 표시가 5분 지나면 앞 요청은 끝난 것으로 본다. 그 전제를 지키려고 실행 시간을 묶는다.
export const maxDuration = 60

/** 승인은 됐는데 구독 저장까지 못 간 결제를 마무리한다. 카드는 다시 긁지 않는다. null 이면 이미 한 달이 지난 결제다. */
async function settle(userId: string, paymentId: string, billingKey: string) {
  const { plan, expiresAt } = await verifyAndActivate(paymentId)
  if (new Date(expiresAt).getTime() <= Date.now()) return null
  // 자동결제 등록이 마지막 단계다. 이 결제로 플랜이 이미 켜져 있으면 다시 켜지 않는다(켜면 사용량이 0 으로 돌아간다).
  if (!(await hasActiveBillingKey(userId))) {
    if (!isPlanOn(await getProfile(userId), plan, expiresAt)) await activateUserPlan({ userId, plan, expiresAt })
    await createBillingKey({ userId, billingKey, plan, cardName: null, cardLast4: null, nextBillingAt: expiresAt })
  }
  await releaseCheckoutLock(userId, paymentId)
  return { success: true, plan, expiresAt, paymentId }
}

function addOneMonth(isoDate: string): string {
  const d = new Date(isoDate)
  d.setMonth(d.getMonth() + 1)
  return d.toISOString()
}

export async function POST(req: NextRequest) {
  // 표시를 잡았고 아직 카드사에 요청하지 않은 동안만 값이 있다. 이때 난 오류는 표시를 풀어도 안전하다.
  let untouched: { userId: string; paymentId: string } | null = null
  try {
    const cookieStore = cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll() } },
    )

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 })
    }

    const body = await req.json()
    const { paymentId, billingKey } = body

    if (!paymentId || typeof paymentId !== 'string') {
      return NextResponse.json({ error: 'paymentId가 필요합니다' }, { status: 400 })
    }
    if (!billingKey || typeof billingKey !== 'string') {
      return NextResponse.json({ error: 'billingKey가 필요합니다' }, { status: 400 })
    }

    // 1. DB에서 결제 레코드 확인
    const dbPayment = await findPaymentById(paymentId)
    if (!dbPayment) {
      return NextResponse.json({ error: '결제 레코드를 찾을 수 없습니다' }, { status: 404 })
    }

    if (dbPayment.user_id !== user.id) {
      return NextResponse.json({ error: '결제 권한이 없습니다' }, { status: 403 })
    }

    // 멱등 처리: 이미 완료된 결제
    if (dbPayment.status === 'PAID') {
      // 결제만 되고 자동결제 등록이 빠졌으면 이어서 마무리한다.
      if (await holdsCheckoutLock(user.id, paymentId)) {
        const settled = await settle(user.id, paymentId, billingKey)
        if (settled) return NextResponse.json(settled)
      }
      const expiresAt = addOneMonth(dbPayment.paid_at ?? new Date().toISOString())
      // 표시가 없으면 이미 끝까지 처리된 결제다. 여기서 플랜을 다시 켜면 같은 요청을 되풀이해 사용량을 0 으로 돌릴 수 있다.
      return NextResponse.json({ success: true, plan: dbPayment.plan, expiresAt })
    }

    // BUG-02: 유효하지 않은 plan ID 방어 (DB 오염·마이그레이션 오류 대비)
    const plan = PLANS[dbPayment.plan as PlanId]
    if (!plan) {
      await markPaymentFailed(paymentId, `알 수 없는 플랜: ${dbPayment.plan}`)
      return NextResponse.json({ error: `처리할 수 없는 플랜입니다: ${dbPayment.plan}` }, { status: 400 })
    }

    // 창 두 개에서 결제를 준비해 두면 prepare 의 검사를 둘 다 지나온다. 승인을 하나로 줄 세운 뒤 구독 여부를 다시 본다.
    const take = (replace: string | null) => takeCheckoutLock(user.id, paymentId, replace)
    const turn = await openCheckout({ take, stateOf: (id) => readPgState(() => getPayment(id)) })
    if (turn.kind === 'settle') {
      const settled = await settle(user.id, turn.paymentId, billingKey)
      if (settled) return NextResponse.json(settled)
    }
    if (turn.kind === 'busy' || (turn.kind === 'settle' && !(await take(turn.paymentId)).acquired)) {
      return NextResponse.json({ error: '앞선 결제 결과를 확인하고 있습니다. 확인되기 전에는 새로 결제하지 않습니다. 5분 뒤 다시 시도해 주세요.' }, { status: 409 })
    }
    untouched = { userId: user.id, paymentId }
    if (await hasActiveBillingKey(user.id)) {
      await releaseCheckoutLock(user.id, paymentId)
      await markPaymentFailed(paymentId, '이미 구독 중')
      return NextResponse.json({ error: '이미 구독 중이십니다. 구독 관리에서 확인해 주세요.' }, { status: 409 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('phone')
      .eq('id', dbPayment.user_id)
      .single()

    const customerId = dbPayment.user_id.replace(/-/g, '').slice(0, 20)

    // 2026-07 프로모 전면 종료: 신규/기존 구분 없이 전원 첫 달부터 정상가 즉시 결제.
    // (6월 프로모 기간 가입자의 trial_until 잔여 처리는 cron/change-plan/cancel 에서 계속 존중된다)
    let chargeResult: Awaited<ReturnType<typeof chargeWithBillingKey>>
    untouched = null
    try {
      chargeResult = await chargeWithBillingKey({
        paymentId,
        billingKey,
        orderName: `닥터포스트 ${plan.name} 플랜 1개월`,
        amount: plan.price,
        customerId,
        customerEmail: user.email ?? '',
        customerPhone: profile?.phone ?? undefined,
      })
    } catch (e) {
      if (isClearRejection(e)) {
        await markPaymentFailed(paymentId, e instanceof Error ? e.message : '빌링키 결제 실패')
        await releaseCheckoutLock(user.id, paymentId)
        throw e
      }
      // 응답이 끊겼다. 이미 승인됐을 수 있으니 실패로 적지 않고 포트원에 물어본다.
      console.error('[billing/confirm] 결제 응답 불명:', paymentId, e instanceof Error ? e.message : e)
      if ((await readPgState(() => getPayment(paymentId))) === 'paid') {
        const settled = await settle(user.id, paymentId, billingKey)
        if (settled) return NextResponse.json(settled)
      }
      throw new Error('카드사 응답이 늦어 결제 결과를 확인하고 있습니다. 5분 뒤 다시 시도해 주세요. 이미 결제되었다면 새로 결제하지 않고 그대로 이어집니다.')
    }

    if (chargeResult.status !== 'PAID') {
      // FAILED 만 확실한 실패다. 나머지는 표시를 남겨 다음 시도가 포트원 결과를 보게 한다.
      if (chargeResult.status === 'FAILED') {
        await markPaymentFailed(paymentId, '결제 상태: FAILED')
        await releaseCheckoutLock(user.id, paymentId)
      }
      return NextResponse.json(
        { error: `결제가 완료되지 않았습니다 (상태: ${chargeResult.status})` },
        { status: 400 },
      )
    }

    const paidAt = chargeResult.paidAt ?? new Date().toISOString()
    const expiresAt = addOneMonth(paidAt)

    await markPaymentPaid({
      paymentId,
      pgTxId: chargeResult.transactionId,
      pgProvider: chargeResult.pgProvider,
      paymentMethod: 'CARD',
      cardName: chargeResult.cardName,
      receiptUrl: chargeResult.receiptUrl,
      paidAt,
      rawResponse: chargeResult,
    })

    await activateUserPlan({
      userId: dbPayment.user_id,
      plan: dbPayment.plan,
      expiresAt,
    })

    // 퍼널 계측(전환 완료 = 결제 성공). 서버 확정 지점에서 기록 —
    // 클라 리다이렉트/새로고침 중복 집계를 피한다. Meta 픽셀·CAPI 와 병행(우리 소유 데이터).
    // await: 서버리스에서 fire-and-forget 은 응답 종료 후 실행이 보장되지 않아
    // 성공 전환이 유실될 수 있다 — insert 1건이라 지연은 무시 수준.
    // recordFunnelEvent 는 절대 throw 하지 않지만, 결제 응답 보호를 위해 이중 방어.
    try {
      await recordFunnelEvent({
        event: 'payment_success',
        userId: dbPayment.user_id,
        meta: { plan: dbPayment.plan, value: plan.price },
      })
    } catch {
      /* 계측 실패는 무시 — 결제 응답에 영향 금지 */
    }

    await createBillingKey({
      userId: dbPayment.user_id,
      billingKey,
      plan: dbPayment.plan,
      cardName: chargeResult.cardName,
      cardLast4: null,
      nextBillingAt: expiresAt,
    })
    // 여기까지 와야 끝난 결제다. 앞에서 멈추면 표시가 남아 다음 시도가 이어서 마무리한다.
    await releaseCheckoutLock(user.id, paymentId)

    // Meta CAPI
    const headersList = await headers()
    sendCAPIEvent({
      eventName: 'Subscribe',
      eventSourceUrl: 'https://www.hospitalblog.kr/pricing',
      userData: {
        clientIpAddress: headersList.get('x-forwarded-for') || headersList.get('x-real-ip') || '',
        clientUserAgent: headersList.get('user-agent') || '',
      },
      customData: {
        currency: 'KRW',
        value: plan.price,
        predicted_ltv: plan.price * 12,
      },
    }).catch(err => console.error('[CAPI] Subscribe(billing) event failed:', err))

    return NextResponse.json({
      success: true,
      plan: dbPayment.plan,
      expiresAt,
      paymentId,
    })
  } catch (e) {
    if (untouched) await releaseCheckoutLock(untouched.userId, untouched.paymentId)
    const msg = e instanceof Error ? e.message : '결제 처리 실패'
    return NextResponse.json({ error: msg }, { status: 400 })
  }
}
