import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaceIntro, parsePlaceRoadAddress, type PlaceChannel } from '../../clinic-diagnosis/place.ts';
import type { ClinicCandidate } from '../../clinic-diagnosis/types.ts';
import { dropRepeats, pickAddresses, postsInMonth, samplePage, scanClinic, type ClinicScanDeps } from '../clinic-scan.ts';
import { buildReport, clip } from '../clinic-view.ts';
import { freeUse } from '../clinic-lead.ts';
import { inspectText } from '../inspect.ts';
import { lawOfReason, reasonText } from '../reasons.ts';

const NOW = Date.parse('2026-12-26T00:00:00Z');
const clinic = { mngNo: 'm1', name: '가나의원', region: '수성구', province: '대구광역시', roadAddress: '대구 수성구 1', lotAddress: '', specialty: '', phone: '' } as unknown as ClinicCandidate;
const channel = (kind: PlaceChannel['kind'], url: string, dead = false): PlaceChannel => ({ kind, url, dead, label: '' });
const BAD = '저희 병원은 대구 최고의 임플란트 병원입니다.';

function deps(over: Partial<ClinicScanDeps> = {}): ClinicScanDeps {
  return {
    findPlace: async () => ({ id: '1', roadAddress: '', intro: BAD, channels: [channel('homepage', 'https://gana.co.kr'), channel('blog', 'https://blog.naver.com/gana')] }),
    findLink: async () => null,
    findBlogId: async () => null,
    list: async ({ kind }) => ({ ok: true, posts: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ url: `https://x/${kind}/${n}`, title: `글 ${n}`, published_at: new Date(NOW - n * 5 * 86_400_000).toISOString() })) }),
    read: async () => ({ ok: true, text: '진료 시간을 안내해 드립니다. 부작용이 전혀 없는 시술입니다.', title: null, truncated: false }),
    now: () => NOW,
    ...over,
  };
}

test('소개글은 병원 정보 바로 아래 것만 읽는다', () => {
  const page = (detail: string) => `<script>window.__APOLLO_STATE__ = {"A":{"description":"남의 글 } {"},"ROOT_QUERY":{"placeDetail({\\"id\\":1})":${detail}}};window.x={}</script>`;
  assert.equal(parsePlaceIntro(page('{"parking":{"description":"주차"},"description":" 소개 \\"글\\" "}')), '소개 "글"');
  assert.equal(parsePlaceIntro(page('{"description":null}')), '');
  assert.equal(parsePlaceIntro(page('{"name":"x"}')), null);
  assert.equal(parsePlaceIntro('<html></html>'), null);
  const road = 'window.__APOLLO_STATE__ = {"PlaceDetailBase:7":{"roadAddress":"대구 중구 달구벌대로 1"}}';
  assert.equal(parsePlaceRoadAddress(road, '7'), '대구 중구 달구벌대로 1');
  assert.equal(parsePlaceRoadAddress(road, '8'), '');
  assert.equal(parsePlaceIntro('window.__APOLLO_STATE__ = {"a":'), null);
});
test('주소는 칸 이름이 아니라 실제 주소로 가른다', () => {
  assert.deepEqual(pickAddresses([channel('homepage', 'https://blog.naver.com/gana'), channel('blog', 'https://www.gana.co.kr/')], null), { site: 'https://www.gana.co.kr', blogId: 'gana' });
  assert.deepEqual(pickAddresses([channel('homepage', 'https://dead.co.kr', true), channel('instagram', 'https://instagram.com/gana')], 'https://live.co.kr'), { site: 'https://live.co.kr', blogId: null });
});
test('세 곳을 읽고 되풀이되는 문장은 한 번만 센다', async () => {
  const scans = await scanClinic(clinic, deps());
  assert.deepEqual(scans.map((s) => [s.channel, s.state, s.pages.length]), [['place', 'read', 1], ['website', 'read', 6], ['naver_blog', 'read', 5]]);
  const report = buildReport({ name: 'a', address: 'b' }, scans, null);
  assert.deepEqual(report.channels.map((c) => [c.total, c.badPages]), [[1, 1], [1, 1], [1, 1]]);
  assert.equal(report.total, 3);
  assert.equal(report.monthlyPosts, 6);
});
test('한 곳이 실패해도 나머지는 나온다. 못 찾음과 못 읽음은 다르다', async () => {
  const scans = await scanClinic(clinic, deps({
    findPlace: async () => { throw new Error('x'); },
    findLink: async () => 'https://gana.co.kr',
    read: async () => ({ ok: false, reason: 'no_text' }),
  }));
  assert.deepEqual(scans.map((s) => s.state), ['missing', 'unread', 'missing']);
  const noIntro = await scanClinic(clinic, deps({ findPlace: async () => ({ id: '1', roadAddress: '', intro: '', channels: [] }), findBlogId: async () => 'gana' }));
  assert.deepEqual(noIntro.map((s) => s.state), ['unread', 'missing', 'read']);
});
test('고친 문장은 맛보기 하나만 나가고 본문은 나가지 않는다', async () => {
  const scans = await scanClinic(clinic, deps());
  const page = samplePage(scans);
  const sample = page?.findings[0] ?? null;
  assert.ok(sample?.suggestion);
  const report = buildReport({ name: 'a', address: 'b' }, scans, sample);
  assert.equal(report.channels.flatMap((c) => c.findings).filter((f) => f.suggestion !== null).length, 1);
  assert.doesNotMatch(JSON.stringify(report), /진료 시간을 안내해/);
});
test('찾은 문장이 없으면 맛보기도 없다', async () => {
  const clean = await scanClinic(clinic, deps({ findPlace: async () => null, findBlogId: async () => 'gana', read: async () => ({ ok: true, text: '진료 시간을 안내해 드립니다.', title: null, truncated: false }) }));
  assert.equal(samplePage(clean), null);
  assert.equal(buildReport({ name: 'a', address: 'b' }, clean, null).total, 0);
});
test('긴 문장은 걸린 말이 보이게 자른다', () => {
  const long = `${'가'.repeat(200)}최고${'나'.repeat(200)}`;
  const cut = clip(long, '최고');
  assert.ok(cut.includes('최고') && cut.length <= 142);
  assert.equal(clip('짧은 글', undefined), '짧은 글');
});
test('날짜를 모르면 글 수를 지어내지 않는다', () => {
  assert.equal(postsInMonth([{ url: 'u', title: null, published_at: null }], NOW), null);
  assert.equal(dropRepeats([{ url: 'u', title: 't', text: BAD, findings: inspectText(BAD).findings }]).length, 1);
});
test('무료 검수는 다른 병원으로 두 번째일 때만 막는다', async () => {
  const db = (rows: { mng_no: string }[] | null, error: { message: string } | null = null) => {
    const chain = { select: () => chain, eq: () => chain, limit: async () => ({ data: rows, error }) };
    return { from: () => chain } as unknown as Parameters<typeof freeUse>[0];
  };
  const visitor = { anonId: 'a'.repeat(32), isBot: false, isInternal: false };
  assert.equal(await freeUse(db([]), visitor, 'm1'), 'first');
  assert.equal(await freeUse(db([{ mng_no: 'm1' }]), visitor, 'm1'), 'again');
  assert.equal(await freeUse(db([{ mng_no: 'm2' }]), visitor, 'm1'), 'spent');
  assert.equal(await freeUse(db([{ mng_no: 'm2' }]), { ...visitor, isInternal: true }, 'm1'), 'first');
  assert.equal(await freeUse(db([{ mng_no: 'm2' }]), { ...visitor, anonId: null }, 'm1'), 'first');
  await assert.rejects(freeUse(db(null, { message: 'x' }), visitor, 'm1'));
});
test('묻는 말과 시설 이름은 고칠 문장으로 세지 않고, 단정은 그대로 센다', () => {
  const urgent = (t: string) => inspectText(t).findings.some((f) => f.level !== 'look');
  assert.equal(urgent('음식을 먹을 때 통증이 없다면 진료를 받지 않아도 될까요?'), false);
  assert.equal(urgent('저희 시술은 통증이 없다고 자신합니다.'), true);
  assert.equal(urgent('부작용이 없다면 믿으시겠습니까.') , true);
});
test('조항은 짝이 분명한 이유에만 붙는다', () => {
  assert.equal(lawOfReason(reasonText('review')), '의료법 제56조 2항 2호');
  assert.equal(lawOfReason(reasonText('other')), null);
  assert.equal(lawOfReason('없는 말'), null);
});
