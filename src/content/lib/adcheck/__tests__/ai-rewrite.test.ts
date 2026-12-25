import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAdcheckReply, improveWithAi, isUsableRewrite, parseAdcheckReply } from '../ai-rewrite.ts';
import { inspectText } from '../inspect.ts';

const TEXT = '저희는 대구 최고의 치과입니다. 많은 분이 멀리서 찾아와 만족하고 가십니다.';
const base = inspectText(TEXT).findings;
const reply = (obj: unknown, stop = 'end_turn') => async () => ({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(obj), citations: null }] }) as never;

test('답 모양이 어긋나면 null', () => {
  assert.equal(parseAdcheckReply('죄송합니다'), null);
  assert.equal(parseAdcheckReply('{"a":1}'), null);
  assert.equal(parseAdcheckReply('```json\n{"rewrites":[{"n":1,"text":"가"}]}\n```')?.rewrites.length, 1);
});
test('또 걸리는 문장·없던 숫자·지나치게 긴 문장은 버린다', () => {
  assert.equal(isUsableRewrite('최고의 병원', '제일 좋은 최고의 병원입니다'), false);
  assert.equal(isUsableRewrite('최고의 병원입니다', '20년 동안 진료했습니다'), false);
  assert.equal(isUsableRewrite('최고', '가'.repeat(200)), false);
  assert.equal(isUsableRewrite('저희는 대구 최고의 치과입니다.', '저희는 대구에서 진료하는 치과입니다.'), true);
});
test('고친 문장을 넣고 놓친 문장은 글에 있을 때만 더한다', () => {
  const out = applyAdcheckReply(TEXT, base, parseAdcheckReply(JSON.stringify({
    rewrites: [{ n: 1, ok: false, text: '저희는 대구에서 진료하는 치과입니다.' }, { n: 99, text: 'x' }],
    missed: [
      { sentence: '많은 분이 멀리서 찾아와 만족하고 가십니다.', reason: '환자 경험을 내세운 말로 읽힙니다.', text: null },
      { sentence: '글에 없는 문장입니다.', reason: '없음', text: null },
      { sentence: '많은 분이 멀리서 찾아와', reason: '의료법 위반입니다', text: null },
    ],
  }))!);
  assert.equal(out.length, 2);
  assert.equal(out[0].suggestion, '저희는 대구에서 진료하는 치과입니다.');
  assert.equal(out[1].by, 'ai');
});
test('ok 는 지우지 않고 확인으로만 내린다', () => {
  const out = applyAdcheckReply(TEXT, base, { rewrites: [{ n: 1, ok: true, text: null }], missed: [] });
  assert.equal(out[0].level, 'look');
});
test('실패·잘림·거절이면 규칙 결과 그대로', async () => {
  const failed = await improveWithAi(TEXT, base, async () => { throw new Error('credit'); });
  assert.deepEqual(failed, { findings: base, aiDone: false });
  assert.equal((await improveWithAi(TEXT, base, reply({ rewrites: [], missed: [] }, 'max_tokens'))).aiDone, false);
  assert.equal((await improveWithAi(TEXT, base, reply({ rewrites: [], missed: [] }))).aiDone, true);
});
