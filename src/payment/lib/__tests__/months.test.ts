import assert from 'node:assert/strict';
import test from 'node:test';
import { addMonths } from '../months.ts';

test('보통 날은 다음 달 같은 날 같은 시각이다', () => {
  assert.equal(addMonths('2026-12-29T05:00:00.000Z', 1), '2027-01-29T05:00:00.000Z');
});

test('그 날이 없는 달이면 마지막 날로 맞춘다', () => {
  assert.equal(addMonths('2027-01-31T03:00:00.000Z', 1), '2027-02-28T03:00:00.000Z');
  assert.equal(addMonths('2028-01-31T03:00:00.000Z', 1), '2028-02-29T03:00:00.000Z');
  assert.equal(addMonths('2027-03-31T03:00:00.000Z', 1), '2027-04-30T03:00:00.000Z');
});

test('날짜는 한국 시각으로 센다', () => {
  // 한국 3월 1일 08시 결제 → 4월 1일 08시. 서버 시각(UTC)으로 세면 3월 29일이 된다.
  assert.equal(addMonths('2027-02-28T23:00:00.000Z', 1), '2027-03-31T23:00:00.000Z');
});
