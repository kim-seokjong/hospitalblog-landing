import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSession, saveSession, type CheckSession } from '../check-session.ts';
import type { ClinicCandidate } from '../../clinic-diagnosis/types.ts';
import type { ClinicReport } from '../clinic-view.ts';

const MIN = 60_000;
function memory() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}
const clinic = { mngNo: 'm1', name: '가나의원' } as unknown as ClinicCandidate;
const reading: CheckSession = { step: 'reading', name: '가나', region: '', clinic, at: 0 };
const done: CheckSession = { step: 'done', name: '가나', region: '', report: { channels: [{ readPages: [], kinds: [], unreadUrls: [] }] } as unknown as ClinicReport, at: 0 };

test('하던 검수는 잠깐 동안 잇고, 끝난 결과는 하루 동안 다시 보여 준다', () => {
  const store = memory();
  saveSession(store, reading);
  assert.deepEqual(loadSession(store, 10 * MIN), reading);
  assert.equal(loadSession(store, 16 * MIN), null);
  saveSession(store, done);
  assert.deepEqual(loadSession(store, 23 * 60 * MIN), done);
  assert.equal(loadSession(store, 25 * 60 * MIN), null);
  saveSession(store, null);
  assert.equal(loadSession(store, 0), null);
});
test('깨진 값이나 막힌 저장소에서도 화면이 멈추지 않는다', () => {
  const store = memory();
  for (const bad of ['{', '3', '{"step":"reading","name":"가","region":"","at":0}', '{"step":"done","name":"가","region":"","at":0}', '{"step":"done","name":"가","region":"","at":0,"report":{"channels":[null]}}']) {
    store.map.set('dp_adcheck_v1', bad);
    assert.equal(loadSession(store, 0), null);
  }
  const blocked = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
  assert.equal(loadSession(blocked, 0), null);
  assert.doesNotThrow(() => saveSession(blocked, reading));
});
