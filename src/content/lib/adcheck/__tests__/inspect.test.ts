import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences } from '../sentences.ts';
import { inspectText, findingId, phraseIn } from '../inspect.ts';
import { isCleanSentence } from '../rule-rewrite.ts';

test('문장 나누기: 소수점·No.1·주소·번호는 끊지 않는다', () => {
  assert.deepEqual(splitSentences('두께 3.5mm입니다. No. 1 병원. a.co.kr 참고'), ['두께 3.5mm입니다.', 'No. 1 병원.', 'a.co.kr 참고']);
  assert.deepEqual(splitSentences('1. 임플란트 안내'), ['1. 임플란트 안내']);
});
test('문장 나누기: 마침표 뒤 공백이 없어도 나눈다', () => {
  assert.deepEqual(splitSentences('진료합니다.상담하세요!\n\n끝'), ['진료합니다.', '상담하세요!', '끝']);
});
test('문장 나누기: 아주 긴 줄은 자르되 글자를 잃지 않는다', () => {
  const long = '가나다 '.repeat(300).trim();
  const parts = splitSentences(long);
  assert.ok(parts.every((p) => p.length <= 400));
  assert.equal(parts.join(' '), long);
});
test('같은 규칙이 여러 문장에 있으면 전부 찾는다', () => {
  const r = inspectText('저희는 대구 최고의 치과입니다. 상담은 7시까지 합니다. 지역 최고의 장비를 갖췄습니다.');
  assert.equal(r.findings.length, 2);
  assert.ok(r.findings.every((f) => f.level === 'urgent' && f.phrases.length > 0));
});
test('문제없는 문장은 찾지 않는다', () => {
  const r = inspectText('상담은 평일 저녁 7시까지 가능합니다. 시술 뒤 붓거나 아플 수 있어, 받으시기 전에 부작용부터 설명해 드립니다.');
  assert.deepEqual(r.findings, []);
});
test('일상적인 쓰임은 확인으로만 내린다', () => {
  assert.equal(inspectText('저희 병원은 100% 예약제로 운영합니다.').findings[0].level, 'look');
  assert.equal(inspectText('최고 혈압을 재고 최고의 진료를 약속합니다.').findings[0].level, 'urgent');
});
test('고친 문장은 다시 검사해도 걸리지 않는다', () => {
  const r = inspectText([
    '저희 병원은 대구 최고의 임플란트 병원입니다.', '부작용이 없는 시술이라 누구나 받으실 수 있습니다.',
    '이 치료로 완치됩니다.', '실제 치료 후기를 보시면 만족도를 확인하실 수 있습니다.', '무조건 좋아집니다.',
  ].join('\n\n'));
  assert.ok(r.findings.length >= 5);
  for (const f of r.findings) if (f.suggestion) assert.ok(isCleanSentence(f.suggestion), f.suggestion);
  assert.equal(r.findings.find((f) => f.sentence.includes('대구 최고'))?.suggestion, '저희 병원은 대구 임플란트 병원입니다.');
  assert.equal(r.findings.find((f) => f.sentence.includes('후기'))?.suggestion, null);
});
test('이유에 단정하는 말을 쓰지 않는다', () => {
  const r = inspectText('최고의 병원. 완치 보장. 부작용 없음. 치료 전후 사진. 타 병원보다 낫다. 50% 할인 이벤트');
  for (const f of r.findings) for (const t of f.reasons) assert.doesNotMatch(t, /위반입니다|처벌|처분|불법/);
});
test('번호는 공백 차이에 흔들리지 않고 문구는 원문 모양으로 찾는다', () => {
  assert.equal(findingId('부작용 없음'), findingId('부작용  없음'));
  assert.equal(phraseIn('부작용없음 시술', '부작용 없음'), '부작용없음');
});
test('빈 글·기호만 있는 글', () => {
  assert.deepEqual(inspectText('  \n ... ').findings, []);
});
test('짧은 줄로 나눠 쓴 한 문장을 잇고, 빈 줄과 목록에서는 끊는다', () => {
  assert.deepEqual(splitSentences('저희 병원은 대구\n최고의 임플란트를\n합니다.\n\n오시는 길\n\n- 1층\n- 2층'), ['저희 병원은 대구 최고의 임플란트를 합니다.', '오시는 길', '- 1층', '- 2층']);
  assert.equal(inspectText('이 시술은 부작용이\n없는 시술입니다').findings.length, 1);
});

test('단정하지 않는 말은 고칠 문장이 아니라 확인만으로 둔다', () => {
  for (const text of [
    '점막에 염증이나 궤양이 없다는데 불편함이 계속된다면, 상태를 살펴봐야 합니다.',
    '여러 음식을 무조건 제한하기보다는 식사 내용을 기록하는 것이 좋아요.',
    '불편을 줄이도록 관리하지만, 통증이 전혀 없다고 보장할 수는 없습니다.',
    '수술 목표를 정하는 유일한 기준으로 쓰기 어렵습니다.',
    '그렇다고 평생 유지되는 기구도 아닙니다.',
    '실제 환자의 수술 전후 사진이 아닙니다.',
  ]) assert.ok(inspectText(text).findings.every((f) => f.level === 'look'), text);
  for (const text of ['시술 뒤 통증이 전혀 없다.', '무조건 좋아집니다.', '대구에서 유일한 방법입니다.', '평생 유지되는 시술입니다.', '수술 전후 사진을 확인하세요.', '염증이 없다고 보장합니다.'])
    assert.ok(inspectText(text).findings.some((f) => f.level !== 'look'), text);
});

test('후기를 보러 오라는 말은 고칠 문장이고, 후기를 믿지 말라는 말은 확인만이다', () => {
  for (const text of ['만족후기를 리얼셀카리뷰에서 만나보세요', '시술 후기를 블로그에서 확인하세요'])
    assert.ok(inspectText(text).findings.some((f) => f.level === 'fix'), text);
  assert.ok(inspectText('블로그에서 본 후기만 믿고 결정하지 마세요').findings.every((f) => f.level === 'look'));
});

test('이벤트 검색 칸의 이름은 확인만, 이벤트를 알리는 말은 고칠 문장', () => {
  for (const text of ['이벤트·시술 검색', '시술 · 이벤트 검색', '이벤트 검색'])
    assert.ok(inspectText(text).findings.every((f) => f.level === 'look'), text);
  for (const text of ['시술 이벤트 진행 중입니다', '이벤트', '네이버에서 이벤트 검색하고 할인 받으세요'])
    assert.ok(inspectText(text).findings.some((f) => f.level === 'fix'), text);
});
