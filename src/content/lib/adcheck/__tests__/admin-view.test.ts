import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminOverview, type AdminBillingKey, type AdminInput, type AdminPayment, type AdminProfile } from '../admin-view.ts';
import type { PostRow, SourceRow } from '../store.ts';

const NOW = Date.parse('2027-01-10T03:00:00Z');
const profile = (id: string, over: Partial<AdminProfile> = {}): AdminProfile => ({
  id, email: `${id}@test.kr`, full_name: '홍길동', phone: null, position: '원장', hospital_name: `${id}의원`, hospital_type: '내과',
  hospital_address: null, plan: 'free', plan_expires_at: null, created_at: '2026-12-01T00:00:00Z', ...over,
});
const key = (user_id: string, over: Partial<AdminBillingKey> = {}): AdminBillingKey => ({
  user_id, status: 'ACTIVE', next_billing_at: '2027-02-01T00:00:00Z', failure_count: 0, created_at: '2027-01-01T00:00:00Z', ...over,
});
const pay = (id: string, over: Partial<AdminPayment> = {}): AdminPayment => ({
  id, user_id: 'a', plan: 'adcheck', amount: 49000, status: 'PAID', created_at: '2027-01-05T00:00:00Z', paid_at: null, ...over,
});
const build = (over: Partial<AdminInput>) => buildAdminOverview({
  profiles: [], payments: [], keys: [], sources: [], posts: [], isAdmin: (e) => e === 'boss@test.kr', now: NOW, ...over,
});
const live = { plan: 'adcheck', plan_expires_at: '2027-02-01T00:00:00Z' };

test('구독 상태를 결제 정보와 만료일로 가른다', () => {
  const r = build({
    profiles: [
      profile('boss', live), profile('paying', live), profile('ending', live), profile('failed', live),
      profile('late', { plan: 'adcheck', plan_expires_at: '2027-01-01T00:00:00Z' }),
      profile('ended', { plan: 'standard', plan_expires_at: '2026-07-08T00:00:00Z' }), profile('joined'),
    ],
    keys: [key('paying'), key('ending', { status: 'CANCELLED' }), key('failed', { failure_count: 1 }), key('late'), key('ended', { status: 'CANCELLED' })],
  });
  assert.deepEqual(Object.fromEntries(r.members.map((m) => [m.id, m.state])), {
    boss: 'admin', paying: 'paying', ending: 'ending', failed: 'unpaid', late: 'unpaid', ended: 'ended', joined: 'joined',
  });
  assert.equal(r.paying, 1);
  assert.equal(r.unpaid, 2);
  assert.equal(r.totalMembers, 6, '운영자 계정은 회원 수에 넣지 않는다');
});

test('해지했다가 다시 등록한 회원은 살아 있는 카드로 판정한다', () => {
  const r = build({ profiles: [profile('a', live)], keys: [key('a', { status: 'CANCELLED', created_at: '2027-01-09T00:00:00Z' }), key('a')] });
  assert.equal(r.members[0].state, 'paying');
  assert.equal(r.members[0].nextBillingAt, '2027-02-01T00:00:00Z');
});

test('이번 달 결제액은 한국 날짜로 세고 0원·대기 결제는 뺀다', () => {
  const r = build({
    profiles: [profile('a', live)],
    payments: [
      pay('1', { paid_at: '2026-12-31T15:30:00Z' }), // 한국 시각 1월 1일 00:30
      pay('2', { paid_at: '2026-12-31T14:30:00Z' }), // 한국 시각 12월 31일
      pay('3', { status: 'PENDING', amount: 199000 }), pay('4', { amount: 0 }),
    ],
  });
  assert.equal(r.month, 1);
  assert.equal(r.revenue, 49000);
  assert.deepEqual(r.recentPayments.map((p) => p.id), ['3', '1', '2']);
});

test('이번 달 가입도 한국 날짜로 센다', () => {
  const r = build({ profiles: [profile('a', { created_at: '2026-12-31T16:00:00Z' }), profile('b', { created_at: '2026-12-31T14:00:00Z' })] });
  assert.equal(r.joinedThisMonth, 1);
});

test('읽은 글과 고칠 글은 회원 화면과 같은 기준으로 센다', () => {
  const source: SourceRow = { id: 's', user_id: 'a', kind: 'naver_blog', address: 'clinic', last_listed_at: null, last_error: 'timeout' };
  const post = (id: string, over: Partial<PostRow>): PostRow => ({
    id, source_id: 's', user_id: 'a', url: `https://x/${id}`, title: null, published_at: null, status: 'open',
    findings: [{ id: 'f', level: 'fix', sentence: '문장', phrases: [], reasons: [], suggestion: null, by: 'rule' }], dismissed: [],
    truncated: false, ai_done: true, body_hash: null, due: false, claimed_at: null, checked_at: '2027-01-09T00:00:00Z', fail_count: 0,
    error: null, watch_new: false, alert: false, ...over,
  });
  const r = build({
    profiles: [profile('a', live)], sources: [source],
    posts: [post('1', {}), post('2', { dismissed: ['f'], checked_at: '2027-01-10T00:00:00Z' }), post('3', { status: 'gone' }), post('4', { status: 'waiting', findings: [], checked_at: null })],
  });
  const m = r.members[0];
  assert.deepEqual([m.read, m.toFix, m.lastCheckedAt], [2, 1, '2027-01-10T00:00:00Z']);
  assert.deepEqual(m.sources, [{ kind: 'naver_blog', address: 'clinic', failed: true }]);
});

test('예전 글쓰기 상품은 이름으로 구별된다', () => {
  const r = build({ profiles: [profile('a', live), profile('b', { plan: 'standard', plan_expires_at: '2027-02-01T00:00:00Z' })] });
  const product = (id: string) => r.members.find((m) => m.id === id)?.product;
  assert.equal(product('a'), '의료광고 문구 검수');
  assert.match(product('b') ?? '', /예전 글쓰기 상품/);
  assert.equal(r.members.find((m) => m.id === 'b')?.payments.length, 0);
});
