import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPost, pickRechecks, refreshSource, scanBatch, watchUser, type ScanDeps } from '../scan-service.ts';
import type { AdcheckStore, PostRow, SourceRow } from '../store.ts';
import type { PostText } from '../fetch-post.ts';

const SRC: SourceRow = { id: 's1', user_id: 'u', kind: 'naver_blog', address: 'abc', last_listed_at: null, last_error: null };
const post = (o: Partial<PostRow> = {}): PostRow => ({
  id: 'p1', source_id: 's1', user_id: 'u', url: 'https://blog.naver.com/abc/1', title: '안내', published_at: null, status: 'waiting',
  findings: [], dismissed: [], truncated: false, ai_done: false, body_hash: null, due: true, claimed_at: 't', checked_at: null,
  fail_count: 0, error: null, watch_new: false, alert: false, ...o,
});
const page = (text: string): PostText => ({ ok: true, text, title: null, truncated: false });
const noAi: ScanDeps['improve'] = async (_t, findings) => ({ findings, aiDone: true });
const deps = (text: PostText, extra: Partial<ScanDeps> = {}): ScanDeps => ({ store: {} as AdcheckStore, fetchText: async () => text, improve: noAi, ...extra });
const BAD = '저희는 대구 최고의 치과입니다. 상담은 7시까지 합니다.';
const read = async (p: PostRow, text: string, extra: Partial<ScanDeps> = {}) => {
  const out = await inspectPost(p, 'naver_blog', deps(page(text), extra));
  return { out, next: { ...p, ...out.patch, dismissed: p.dismissed } as PostRow };
};

test('첫 검사는 찾기만 하고 알리지 않는다. 새 글이면 알린다', async () => {
  const first = await read(post(), BAD);
  assert.equal(first.next.status, 'open'); assert.equal(first.out.found, 1); assert.equal(first.next.alert, false);
  assert.equal((await read(post({ watch_new: true }), BAD)).next.alert, true);
});
test('고친 글은 고침으로 센다', async () => {
  const { next } = await read(post(), BAD);
  const again = await read(next, '저희는 대구에 있는 치과입니다. 상담은 7시까지 합니다.');
  assert.equal(again.out.fixed, 1); assert.equal(again.next.status, 'clean');
});
test('글이 그대로면 AI를 다시 부르지 않는다', async () => {
  const { next } = await read(post(), BAD);
  let calls = 0;
  await read(next, BAD, { improve: async (_t, f) => { calls += 1; return { findings: f, aiDone: true }; } });
  assert.equal(calls, 0);
});
test('AI가 찾은 문장은 글에 남아 있으면 다음 검사에서도 남는다', async () => {
  const ai = { id: 'x', level: 'fix', sentence: '상담은 7시까지 합니다.', phrases: [], reasons: ['이유'], suggestion: null, by: 'ai' } as const;
  const { next } = await read(post(), BAD, { improve: async (_t, f) => ({ findings: [...f, ai], aiDone: true }) });
  const again = await read(next, `${BAD} 주차가 됩니다.`);
  assert.ok(again.next.findings.some((f) => f.id === 'x')); assert.equal(again.out.fixed, 0);
  assert.ok(!(await read(next, '저희는 대구 최고의 치과입니다.')).next.findings.some((f) => f.id === 'x'));
});
test('글이 바뀐 뒤 AI가 풀어 준 문장은 되살리지 않고, 고침으로도 세지 않는다', async () => {
  const { next } = await read(post(), BAD);
  const again = await read(next, `${BAD} 주차가 됩니다.`, { improve: async () => ({ findings: [], aiDone: true }) });
  assert.equal(again.next.findings.length, 0); assert.equal(again.out.fixed, 0);
});
test('문제없음 처리한 문장만 남으면 clean 이고 고침으로 세지 않는다', async () => {
  const { next } = await read(post(), BAD);
  const p = { ...next, dismissed: [next.findings[0].id] };
  assert.equal((await read(p, BAD)).next.status, 'clean');
  assert.equal((await read(p, '바뀐 글입니다. 안내합니다. 오시는 길을 확인하세요.')).out.fixed, 0);
});
test('안 열리면 지난 결과를 지키고, 처음부터 안 열리면 세 번 뒤 멈춘다', async () => {
  const { next } = await read(post(), BAD);
  const kept = await inspectPost(next, 'naver_blog', deps({ ok: false, reason: 'unreachable' }));
  assert.equal(kept.patch.status, 'open'); assert.equal(kept.patch.findings, undefined);
  const first = await inspectPost(post(), 'naver_blog', deps({ ok: false, reason: 'unreachable' }));
  assert.equal(first.patch.status, 'waiting'); assert.equal(first.patch.due, true);
  const third = await inspectPost(post({ fail_count: 2 }), 'naver_blog', deps({ ok: false, reason: 'unreachable' }));
  assert.equal(third.patch.status, 'failed'); assert.equal(third.patch.due, false);
  assert.equal((await inspectPost(post(), 'naver_blog', deps({ ok: false, reason: 'no_text' }))).patch.status, 'failed');
  assert.equal((await inspectPost(next, 'naver_blog', deps({ ok: false, reason: 'not_found' }))).patch.status, 'gone');
});

function memory(rows: PostRow[], sources: SourceRow[]): AdcheckStore & { daily: Record<string, number>; rows: PostRow[] } {
  const m = {
    daily: {} as Record<string, number>, rows,
    sources: async () => sources,
    patchSource: async (id: string, patch: object) => { const i = sources.findIndex((s) => s.id === id); sources[i] = { ...sources[i], ...patch }; },
    addPosts: async (s: SourceRow, list: readonly { url: string; title: string | null }[], watch: boolean) => {
      for (const n of list) if (!m.rows.some((r) => r.url === n.url)) m.rows.push(post({ id: n.url, url: n.url, title: n.title, source_id: s.id, claimed_at: null, watch_new: watch }));
    },
    posts: async () => m.rows,
    claim: async (_u: string, n: number) => m.rows.filter((r) => r.due).slice(0, n),
    finish: async (p: PostRow, patch: object) => { m.rows = m.rows.map((r) => (r.id === p.id ? { ...r, ...patch } : r)); return true; },
    markDue: async (ids: readonly string[]) => { m.rows = m.rows.map((r) => (ids.includes(r.id) ? { ...r, due: true } : r)); },
    bump: async (_u: string, k: string, n: number) => (m.daily[k] = (m.daily[k] ?? 0) + n),
  };
  return m as never;
}
test('하루 살피기: 첫 목록은 조용히, 다음 날 새 글만 알림 대상', async () => {
  const store = memory([], [SRC]);
  const list = (n: number) => async () => ({ ok: true as const, posts: Array.from({ length: n }, (_, i) => ({ url: `u${i}`, title: null, published_at: null })) });
  const d: ScanDeps = { store, improve: noAi, fetchText: async () => page(BAD) };
  await watchUser('u', { ...d, list: list(5) }, Date.now() + 5000);
  assert.equal(store.daily.checked, 5); assert.equal(store.rows.filter((r) => r.alert).length, 0);
  await watchUser('u', { ...d, list: list(6) }, Date.now() + 5000);
  assert.deepEqual(store.rows.filter((r) => r.alert).map((r) => r.id), ['u5']);
});
test('목록을 못 읽으면 이유를 남기고 기존 글은 그대로 둔다', async () => {
  const store = memory([], [{ ...SRC }]);
  assert.equal(await refreshSource(SRC, { store, list: async () => ({ ok: false, reason: 'fetch_failed' }) }), false);
  assert.equal((await store.sources('u'))[0].last_error, 'fetch_failed');
});
test('검사 도중 예외가 나도 묶음 전체가 멈추지 않는다', async () => {
  const store = memory([post({ id: 'a', url: 'a' }), post({ id: 'b', url: 'b' })], [SRC]);
  await scanBatch('u', { store, improve: noAi, fetchText: async (_k, u) => { if (u === 'a') throw new Error('x'); return page(BAD); } });
  assert.equal(store.rows.find((r) => r.id === 'b')?.status, 'open');
  assert.equal(store.rows.find((r) => r.id === 'a')?.fail_count, 1);
});
test('다시 볼 글: 고칠 글과 오래된 홈페이지 쪽만', () => {
  const now = new Date('2026-12-25T00:00:00Z'); const old = '2026-12-20T00:00:00Z';
  const site: SourceRow = { ...SRC, id: 's2', kind: 'website' };
  const ids = pickRechecks([
    post({ id: 'open', status: 'open', due: false, checked_at: old }), post({ id: 'recent', status: 'open', due: false, checked_at: now.toISOString() }),
    post({ id: 'clean', status: 'clean', due: false, checked_at: old }), post({ id: 'site', source_id: 's2', status: 'clean', due: false, checked_at: old }),
  ], [SRC, site], now);
  assert.deepEqual([...ids].sort(), ['open', 'site']);
});
