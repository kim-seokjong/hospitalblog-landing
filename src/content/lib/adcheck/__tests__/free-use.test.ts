import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FREE_WINDOW_MS, decideFreeUse } from '../clinic-lead.ts';

const now = Date.parse('2026-12-27T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const base = { mine: [] as string[], clinicFirstAt: null as string | null, mngNo: 'A', isInternal: false, now };

test('처음 온 병원은 무료로 본다', () => assert.equal(decideFreeUse(base), 'first'));
test('방금 본 병원은 하루 안에 다시 볼 수 있다', () =>
  assert.equal(decideFreeUse({ ...base, mine: ['A'], clinicFirstAt: ago(60_000) }), 'again'));
test('같은 병원을 다음 날 또 공짜로 볼 수 없다', () =>
  assert.equal(decideFreeUse({ ...base, mine: ['A'], clinicFirstAt: ago(FREE_WINDOW_MS + 1) }), 'spent_clinic'));
test('다른 브라우저로 와도 하루가 지난 병원은 막는다', () =>
  assert.equal(decideFreeUse({ ...base, clinicFirstAt: ago(FREE_WINDOW_MS + 1) }), 'spent_clinic'));
test('한 병원에 쓴 방문자는 다른 병원을 못 본다', () =>
  assert.equal(decideFreeUse({ ...base, mine: ['B'] }), 'spent_visitor'));
test('우리 직원 브라우저는 막지 않는다', () =>
  assert.equal(decideFreeUse({ ...base, mine: ['B'], clinicFirstAt: ago(FREE_WINDOW_MS + 1), isInternal: true }), 'first'));

test('붙여넣기 검사는 구독 회원이 아니면 검사 전에 돌려보낸다', () => {
  const src = readFileSync(new URL('../../../../app/api/adcheck/text/route.ts', import.meta.url), 'utf8');
  const gate = src.indexOf('if (!access.ok) return access.response;');
  assert.ok(gate > 0 && gate < src.indexOf('inspectText(text)'));
  assert.doesNotMatch(src, /guest/i);
});
