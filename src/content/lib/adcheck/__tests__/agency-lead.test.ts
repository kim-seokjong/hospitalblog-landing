import assert from 'node:assert/strict';
import test from 'node:test';
import { agencyLeadNotice, parseAgencyLead } from '../agency-lead.ts';

const good = { company: ' 좋은  광고\n가짜: 줄 ', email: ' A@B.co.kr ', count: '6-10' };

test('문의 내용을 다듬어 받고 알림에는 연락처를 넣지 않는다', () => {
  const r = parseAgencyLead(good);
  assert.ok(r.ok);
  assert.deepEqual(r.lead, { company: '좋은 광고 가짜: 줄', email: 'a@b.co.kr', count: '6-10' });
  const notice = agencyLeadNotice(r.lead);
  assert.match(notice, /6~10곳/);
  assert.doesNotMatch(notice, /a@b|좋은 광고/);
});

test('빈 이름, 틀린 이메일, 없는 병원 수는 받지 않는다', () => {
  for (const bad of [{ company: ' ' }, { company: 'a'.repeat(41) }, { email: 'a@b' }, { email: 3 }, { email: 'a@..com' }, { email: 'a@b..com' }, { count: '99' }, { count: 'toString' }, { count: undefined }]) {
    assert.equal(parseAgencyLead({ ...good, ...bad }).ok, false, JSON.stringify(bad));
  }
});
