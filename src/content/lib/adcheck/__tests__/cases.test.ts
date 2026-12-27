import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PENALTY_CASES } from '../cases.ts';

test('처벌 사례마다 기사 출처가 있고 취소된 처분은 취소됐다고 적는다', () => {
  for (const c of PENALTY_CASES) assert.match(c.source.url, /^https:\/\//, c.id);
  const text = (id: string): string => PENALTY_CASES.find((c) => c.id === id)?.body.join(' ') ?? '';
  assert.match(text('dental-trial-group'), /1억 9,923만원[^]*취소됐습니다/);
  assert.match(text('blog-trial-license'), /자격정지를 취소/);
  assert.match(text('drug-on-homepage'), /약사법/);
});
