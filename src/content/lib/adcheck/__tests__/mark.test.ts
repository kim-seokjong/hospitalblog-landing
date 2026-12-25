import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markText } from '../mark.ts';
import { inspectText } from '../inspect.ts';

test('줄이 바뀐 문장도 원문 자리에 번호를 붙이고, 이어 붙이면 원문 그대로다', () => {
  const raw = '안내드립니다.\n저희는 대구\n최고의 치과입니다. 주차가 됩니다.';
  const findings = inspectText(raw).findings;
  const pieces = markText(raw, findings);
  assert.equal(pieces.map((p) => p.text).join(''), raw);
  assert.equal(pieces.find((p) => p.no === 1)?.text, '저희는 대구\n최고의 치과입니다.');
});
test('원문에 없는 문장은 건너뛴다', () => {
  assert.deepEqual(markText('가나다', [{ sentence: '라마바' }]), [{ text: '가나다', no: null }]);
});
