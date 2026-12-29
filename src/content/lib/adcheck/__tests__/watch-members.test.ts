import assert from 'node:assert/strict';
import test from 'node:test';
import { membersToWatch, PAGE_SIZE, type MemberProfile } from '../watch-members.ts';

const profile = (id: string): MemberProfile => ({ id, email: `${id}@x.kr`, plan: id.startsWith('on') ? 'adcheck' : 'free', plan_expires_at: null });
const reader = (ids: readonly string[]) => ({
  userIds: async (from: number) => ids.slice(from, from + PAGE_SIZE),
  profiles: async (chunk: readonly string[]) => [...chunk].reverse().map(profile),
});
const isMember = (p: MemberProfile) => p.plan === 'adcheck';

test('해지한 회원이 앞 1,000개를 채워도 쓰는 회원을 찾는다', async () => {
  const ids = [...Array.from({ length: 1500 }, (_, i) => `off${i}`), 'on1', 'on2'];
  assert.deepEqual((await membersToWatch(reader(ids), isMember)).map((p) => p.id), ['on1', 'on2']);
});

test('주소가 둘인 회원은 한 번만, 오래 못 살핀 순서대로', async () => {
  const ids = ['on2', 'off1', 'on1', 'on2'];
  assert.deepEqual((await membersToWatch(reader(ids), isMember)).map((p) => p.id), ['on2', 'on1']);
});

test('등록한 주소가 없으면 빈 목록', async () => {
  assert.deepEqual(await membersToWatch(reader([]), isMember), []);
});
