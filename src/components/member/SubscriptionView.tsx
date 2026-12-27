import Link from 'next/link';
import s from '@/components/adcheck/adcheck.module.css';
import { isActivePlan, isPaidPlanId, PLANS } from '@/payment/lib/plans';
import type { BillingKey, Payment, Profile } from '@/payment/lib/types';
import CancelButton from './CancelButton';
import MemberShell from './MemberShell';
import { koDate, paymentStatus, won } from './format';
import m from './member.module.css';

interface SubscriptionViewProps {
  admin: boolean;
  profile: Pick<Profile, 'plan' | 'plan_expires_at'> | null;
  billingKey: Pick<BillingKey, 'status' | 'trial_until' | 'next_billing_at' | 'card_name' | 'card_last4'> | null;
  payments: readonly Pick<Payment, 'id' | 'plan' | 'amount' | 'status' | 'paid_at' | 'created_at' | 'receipt_url'>[];
}

export default function SubscriptionView({ admin, profile, billingKey, payments }: SubscriptionViewProps) {
  const plan = isPaidPlanId(profile?.plan) ? PLANS[profile!.plan] : null;
  const until = profile?.plan_expires_at ?? null;
  const alive = isActivePlan(profile?.plan, until);
  const auto = billingKey?.status === 'ACTIVE';
  const trial = !!billingKey?.trial_until && new Date(billingKey.trial_until) > new Date();
  const state = auto ? (alive ? '매달 자동으로 결제됩니다' : '결제를 확인하고 있습니다') : alive ? '해지됨, 남은 기간 이용 중' : plan ? '이용 기간이 끝났습니다' : '구독하지 않음';

  return (
    <MemberShell page="subscription" admin={admin}>
      <h1 className={s.title}>구독과 결제</h1>

      <section className={s.panel}>
        <div className={s.h}><h2 className={m.head2}>지금 구독</h2><span>{state}</span></div>
        <div className={s.c}>
          {plan ? (
            <dl className={m.facts}>
              <div><dt>상품</dt><dd>{plan.name}</dd></div>
              <div><dt>한 달 요금</dt><dd>{won(plan.price)}</dd></div>
              <div><dt>{alive ? '이용 기간' : '이용 기간이 끝난 날'}</dt><dd>{koDate(until)}{alive && '까지'}</dd></div>
              {auto && <div><dt>{trial ? '첫 결제일' : '다음 결제일'}</dt><dd>{koDate(billingKey.next_billing_at)}</dd></div>}
              {auto && <div><dt>등록한 카드</dt><dd>{billingKey.card_name ?? '카드'}{billingKey.card_last4 ? `, 끝자리 ${billingKey.card_last4}` : ''}</dd></div>}
            </dl>
          ) : <p>병원을 등록하시면 블로그와 홈페이지 글을 매일 아침 검사합니다.</p>}
          {auto ? (
            <CancelButton
              consequence={trial
                ? '지금 해지하시면 요금은 청구되지 않고, 이용은 바로 끝납니다.'
                : `해지하시면 다음 결제부터 청구되지 않습니다. ${alive ? `${koDate(until)}까지는 그대로 쓰실 수 있습니다.` : ''}`}
            />
          ) : <div className={m.acts}><Link className={s.btn} href="/pricing">{plan ? '다시 구독하기' : '우리 병원 등록하기'}</Link></div>}
        </div>
      </section>

      <section className={s.panel}>
        <div className={s.h}><h2 className={m.head2}>결제 내역</h2></div>
        <div className={s.c}>
          {payments.length === 0 ? <p>아직 결제한 내역이 없습니다.</p> : (
            <div className={m.scroll}>
              <table>
                <thead><tr><th>날짜</th><th>상품</th><th className={m.num}>금액</th><th>상태</th><th>영수증</th></tr></thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td>{koDate(p.paid_at ?? p.created_at)}</td>
                      <td>{isPaidPlanId(p.plan) ? PLANS[p.plan].name : p.plan}</td>
                      <td className={m.num}>{won(p.amount)}</td>
                      <td>{paymentStatus(p.status)}</td>
                      <td>{p.receipt_url ? <a href={p.receipt_url} target="_blank" rel="noopener noreferrer">영수증 보기</a> : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={m.small}>
            결제 7일 전에 가입하신 이메일로 미리 알려 드립니다. 카드 결제가 되지 않으면 3일 뒤 한 번 더 시도하고, 그래도 되지 않으면 구독이 자동으로 해지됩니다.
            환불 기준은 <Link href="/refund">환불·해지정책</Link>에 있습니다.
          </p>
        </div>
      </section>
    </MemberShell>
  );
}
