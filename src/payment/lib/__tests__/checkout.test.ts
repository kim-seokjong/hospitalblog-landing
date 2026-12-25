import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlanOn, isClearRejection, openCheckout, readPgState, type CheckoutLock, type PgState } from '../checkout.ts';

function run(locks: readonly CheckoutLock[], state: PgState = 'unknown') {
  const calls: (string | null)[] = [];
  const asked: string[] = [];
  const turn = openCheckout({
    take: async (replace) => { calls.push(replace); return locks[calls.length - 1]; },
    stateOf: async (id) => { asked.push(id); return state; },
  });
  return turn.then((t) => ({ t, calls, asked }));
}
const held = (stale: boolean): CheckoutLock => ({ acquired: false, holder: 'old', stale });
const mine: CheckoutLock = { acquired: true, holder: 'new', stale: false };

test('아무도 안 쥐고 있으면 결제한다', async () => {
  assert.deepEqual((await run([mine])).t, { kind: 'charge' });
});
test('앞 결제가 진행 중이면 기다리게 하고 포트원에 묻지도 않는다', async () => {
  const r = await run([held(false)]);
  assert.deepEqual([r.t, r.asked], [{ kind: 'busy' }, []]);
});
test('앞 결제가 실제로 승인됐으면 새로 긁지 않고 그 결제를 마무리한다', async () => {
  const r = await run([held(true)], 'paid');
  assert.deepEqual([r.t, r.calls], [{ kind: 'settle', paymentId: 'old' }, [null]]);
});
test('결과를 모르면 시간이 지나도 긁지 않는다', async () => {
  assert.deepEqual((await run([held(true)], 'unknown')).t, { kind: 'busy' });
});
test('앞 결제가 실패로 확인되면 넘겨받는다. 둘이 동시에 넘겨받으면 하나만 된다', async () => {
  const r = await run([held(true), mine], 'dead');
  assert.deepEqual([r.t, r.calls], [{ kind: 'charge' }, [null, 'old']]);
  assert.deepEqual((await run([held(true), held(false)], 'dead')).t, { kind: 'busy' });
});
test('포트원 상태 읽기', async () => {
  const of = (status: string) => readPgState(async () => ({ status }));
  assert.deepEqual(await Promise.all(['PAID', 'FAILED', 'CANCELLED', 'PENDING', 'READY', ''].map(of)), ['paid', 'dead', 'dead', 'unknown', 'unknown', 'unknown']);
  const err = (m: string) => readPgState(async () => { throw new Error(m); });
  assert.equal(await err('포트원 결제 조회 실패 [404]: x'), 'dead');
  assert.equal(await err('포트원 결제 조회 실패 [500]: x'), 'unknown');
  assert.equal(await err('fetch failed'), 'unknown');
});
test('확실한 거절만 거절로 본다', () => {
  const e = (n: number) => isClearRejection(new Error(`포트원 빌링키 결제 실패 [${n}]: x`));
  assert.deepEqual([e(400), e(402), e(409), e(500), isClearRejection(new Error('fetch failed'))], [true, true, false, false, false]);
});

test('이 결제로 켜진 플랜만 켜진 것으로 본다', () => {
  const end = '2027-01-25T03:00:00.000Z';
  assert.equal(isPlanOn({ plan: 'adcheck', plan_expires_at: '2027-01-25T03:00:00+00:00' }, 'adcheck', end), true);
  assert.equal(isPlanOn({ plan: 'adcheck', plan_expires_at: '2026-12-25T03:00:00Z' }, 'adcheck', end), false);
  assert.equal(isPlanOn({ plan: 'free', plan_expires_at: end }, 'adcheck', end), false);
  assert.equal(isPlanOn({ plan: 'adcheck', plan_expires_at: null }, 'adcheck', end), false);
  assert.equal(isPlanOn(null, 'adcheck', end), false);
});
