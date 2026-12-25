import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANS, PUBLIC_PLAN_IDS, isActiveContentPlan, isActivePlan, isContentPlanId } from '../plans.ts';

const later = new Date(Date.now() + 86_400_000).toISOString();

test('새로 파는 것은 문구 검수 하나, 월 49,000원', () => {
  assert.deepEqual([...PUBLIC_PLAN_IDS], ['adcheck']);
  assert.equal(PLANS.adcheck.price, 49_000);
  assert.deepEqual(Object.values(PLANS).filter((p) => !p.hidden).map((p) => p.id), ['adcheck']);
});
test('문구 검수 회원은 유료지만 글 생성 권한은 없다', () => {
  assert.equal(isActivePlan('adcheck', later), true);
  assert.equal(isContentPlanId('adcheck'), false);
  assert.equal(isActiveContentPlan('adcheck', later), false);
  assert.equal(isActiveContentPlan('standard', later), true);
});
test('DB 제약에 모든 유료 플랜이 들어 있다', () => {
  const sql = readFileSync(new URL('../../../../supabase/migrations/20261225_065_adcheck.sql', import.meta.url), 'utf8');
  for (const id of Object.keys(PLANS)) assert.equal(sql.split(`'${id}'`).length - 1 >= 2, true, id);
});
test('구독 중인 회원의 두 번째 결제를 서버가 막는다', () => {
  for (const [route, charge] of [['prepare', 'await createPendingPayment('], ['billing/confirm', 'await chargeWithBillingKey(']]) {
    const file = readFileSync(new URL(`../../../app/api/payment/${route}/route.ts`, import.meta.url), 'utf8');
    const src = file.slice(file.indexOf('export async function POST'));
    if (route !== 'prepare') assert.ok(src.indexOf('await openCheckout(') < src.indexOf('await hasActiveBillingKey('));
    const guard = src.indexOf('await hasActiveBillingKey(');
    assert.ok(guard > 0 && guard < src.indexOf(charge), route);
  }
});
test('문구 검수 회원은 남은 무료 횟수로도 글을 만들지 못한다', () => {
  const src = readFileSync(new URL('../usage-guard.ts', import.meta.url), 'utf8');
  assert.equal(src.split("if (profile.plan === 'adcheck') return NO_WRITING_IN_ADCHECK").length - 1, 3);
  assert.ok(src.indexOf('return NO_WRITING_IN_ADCHECK') < src.indexOf('return consumeFreeCredit('));
});
test('환불된 옛 결제가 새 구독을 끄지 않고, 웹훅 실패는 실패로 답한다', () => {
  const verify = readFileSync(new URL('../verify.ts', import.meta.url), 'utf8');
  assert.ok(verify.indexOf('await hasNewerPaidPayment(') > 0 && verify.indexOf('await hasNewerPaidPayment(') < verify.indexOf('await expireUserPlan('));
  const hook = readFileSync(new URL('../../../app/api/payment/webhook/route.ts', import.meta.url), 'utf8');
  assert.equal(hook.split('return retryLater()').length - 1, 2);
});
test('정기 청구는 직전에 해지 여부를 다시 보고, 활성 자동결제는 회원당 하나다', () => {
  const dunning = readFileSync(new URL('../dunning-repository.ts', import.meta.url), 'utf8');
  const claim = dunning.slice(dunning.indexOf('function claimChargeAttempt'), dunning.indexOf('function claimRetryAttempt'));
  assert.match(claim, /\.eq\('status', 'ACTIVE'\)/);
  const sql = readFileSync(new URL('../../../../supabase/migrations/20261225_065_adcheck.sql', import.meta.url), 'utf8');
  assert.match(sql, /create unique index[^;]+billing_keys \(user_id\) where status = 'ACTIVE'/);
});
