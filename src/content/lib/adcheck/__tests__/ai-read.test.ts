import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWithAi, reviewWithAi } from '../ai-read.ts';
import { readScans } from '../ai-scan.ts';
import type { ChannelScan } from '../clinic-scan.ts';
import { inspectText } from '../inspect.ts';
import { lawOfReason } from '../reasons.ts';

const TEXT = '부산치과 잘하는곳 저희 치과입니다. 이 아이는 신경치료 없이 당일에 나았습니다. 주차가 됩니다. 이 시술은 부작용이 없습니다.';
const ruled = inspectText(TEXT).findings;
const answers = (...list: readonly unknown[]) => {
  const seen: string[] = [];
  let i = 0;
  const create = async (body: Record<string, unknown>) => {
    seen.push(JSON.stringify(body.messages));
    const answer = list[Math.min(i, list.length - 1)];
    i += 1;
    if (answer instanceof Error) throw answer;
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: typeof answer === 'string' ? answer : JSON.stringify(answer), citations: null }] } as never;
  };
  return { create, seen };
};
const find = (list: readonly { sentence: string; level: string }[], part: string) => list.find((f) => f.sentence.includes(part));

test('놓친 문장은 두 번 다 걸려야 더하고, 쓴 이유는 따로 담는다', async () => {
  const { create } = answers({ hits: [{ n: 2, kind: 'review' }, { n: 3, kind: 'free' }] }, { checks: [
    { n: 1, kind: 'superlative', verdict: 'fix', why: '가장 낫다는 뜻으로 읽힙니다.' },
    { n: 2, kind: 'review', verdict: 'fix', why: '한 환자의 결과로 기대를 줍니다.' },
    { n: 3, kind: 'free', verdict: 'no', why: '안내입니다.' }, { n: 4, kind: 'safety', verdict: 'fix', why: '의료법 위반입니다' },
  ] });
  const out = await readWithAi(TEXT, ruled, { create });
  assert.equal(out.aiDone, true);
  const added = out.findings.find((f) => f.sentence.includes('이 아이는'));
  assert.equal(added?.level, 'fix'); assert.equal(added?.by, 'ai'); assert.ok(lawOfReason(added?.reasons[0] ?? ''));
  assert.equal(added?.why, '한 환자의 결과로 기대를 줍니다.');
  assert.equal(find(out.findings, '주차'), undefined);
  assert.equal(find(out.findings, '부작용')?.level, 'urgent');
  assert.ok(!JSON.stringify(out.findings).includes('위반'));
});
test('규칙이 고치라고 한 문장은 AI 가 고르지 않아도 다시 따진다. 두 번 다 아니면 빼고, 갈리면 확인으로 내린다', async () => {
  const { create, seen } = answers({ hits: [] }, { checks: [{ n: 1, kind: 'superlative', verdict: 'no', why: '' }, { n: 4, kind: 'safety', verdict: 'fix', why: '' }] });
  const out = await readWithAi(TEXT, ruled, { create });
  assert.ok(seen[1].includes('고른문장'));
  assert.equal(find(out.findings, '잘하는곳'), undefined);
  const split = answers({ hits: [{ n: 1, kind: 'superlative' }] }, { checks: [{ n: 1, kind: 'superlative', verdict: 'no', why: '' }, { n: 4, kind: 'safety', verdict: 'no', why: '' }] });
  const both = (await readWithAi(TEXT, ruled, { create: split.create })).findings;
  assert.equal(find(both, '잘하는곳')?.level, 'look'); assert.equal(find(both, '부작용')?.level, 'look');
  // 하나라도 답이 빠지면 규칙 결과로 돌아간다.
  const part = answers({ hits: [] }, { checks: [{ n: 1, kind: 'superlative', verdict: 'no', why: '' }] });
  assert.deepEqual((await readWithAi(TEXT, ruled, { create: part.create })).findings, ruled);
  assert.equal(find(out.findings, '부작용')?.level, 'urgent');
});
test('묻지 않은 번호나 없는 번호는 무시한다', async () => {
  const { create } = answers({ hits: [{ n: 1, kind: 'x' }] }, { checks: [{ n: 3, kind: 'free', verdict: 'fix', why: 'x' }, { n: 0, verdict: 'fix' }] });
  assert.equal(find((await readWithAi(TEXT, ruled, { create })).findings, '주차'), undefined);
});
test('실패하면 규칙 결과 그대로. 잔액이 없으면 더 부르지 않는다', async () => {
  for (const bad of ['죄송합니다', { a: 1 }, new Error('timeout')]) {
    assert.deepEqual(await readWithAi(TEXT, ruled, { create: answers(bad).create }), { findings: ruled, aiDone: false, blocked: false, whole: false });
  }
  assert.deepEqual((await readWithAi(TEXT, ruled, { create: answers({ hits: [] }, '깨짐').create })).findings, ruled);
  assert.equal((await readWithAi(TEXT, ruled, { create: answers({ hits: [] }, { checks: [{ n: 999, verdict: 'no' }] }).create })).aiDone, false);
  assert.equal((await readWithAi(TEXT, [], { create: answers({ hits: [{ n: 99, kind: 'free' }] }).create })).aiDone, false);
  const long = await readWithAi(`${'진료 시간을 안내합니다. '.repeat(1600)}`, [], { create: answers({ hits: [] }).create });
  assert.equal(long.aiDone, true); assert.equal(long.whole, false);
  assert.equal((await readWithAi(TEXT, ruled, { create: answers({ hits: [] }).create, deadline: Date.now() })).aiDone, false);
  const broke = answers(Object.assign(new Error('Your credit balance is too low'), { status: 400 }));
  assert.deepEqual(await reviewWithAi(TEXT, ruled, broke.create), { findings: ruled, aiDone: false });
  assert.equal(broke.seen.length, 1);
});
test('회원 글은 판단을 지키면서 바꿔 쓸 문장만 붙인다', async () => {
  const { create } = answers({ hits: [] }, { checks: [{ n: 1, kind: 'superlative', verdict: 'fix', why: '' }, { n: 4, kind: 'safety', verdict: 'no', why: '' }] },
    { rewrites: [{ n: 1, ok: true, text: null }], missed: [{ sentence: '주차가 됩니다.', reason: '이유', text: null }] });
  const out = await reviewWithAi(TEXT, ruled, create);
  assert.ok(['fix', 'urgent'].includes(find(out.findings, '잘하는곳')?.level ?? ''));
  assert.equal(find(out.findings, '주차'), undefined);
});

const scan = (n: number): ChannelScan => ({
  channel: 'naver_blog', state: 'read', url: 'u', monthlyPosts: null,
  pages: Array.from({ length: n }, (_, i) => ({ url: `u/${i}`, title: `${i}`, text: `${TEXT} ${i}번 글입니다.`, findings: i === 0 ? ruled : [] })),
});
test('여러 글을 읽고, 잔액이 없으면 멈추고, 시간이 지나면 규칙 결과를 쓴다', async () => {
  let calls = 0;
  const all = await readScans([scan(23)], Date.now() + 9999, async (p) => { calls += 1; return { findings: p.findings, aiDone: true, blocked: false, whole: true }; });
  assert.equal(calls, 20); assert.equal(all[0].pages.filter((p) => p.aiRead).length, 20); assert.equal(all[0].pages.length, 23);
  calls = 0;
  await readScans([scan(20)], Date.now() + 9999, async (p) => { calls += 1; return { findings: p.findings, aiDone: false, blocked: true, whole: false }; });
  assert.equal(calls, 10);
  assert.deepEqual((await readScans([scan(3)], Date.now() - 1))[0].pages.map((p) => p.findings.length), [ruled.length, 0, 0]);
});
