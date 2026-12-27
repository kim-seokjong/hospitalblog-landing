import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaceIntro, parsePlaceRoadAddress, type PlaceChannel } from '../../clinic-diagnosis/place.ts';
import type { ClinicCandidate } from '../../clinic-diagnosis/types.ts';
import { dropRepeats, ownBlogs, pickAddresses, postsInMonth, samplePage, scanClinic, type ClinicScanDeps } from '../clinic-scan.ts';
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
    findBlogIds: async () => [],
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
  assert.deepEqual(pickAddresses([channel('homepage', 'https://blog.naver.com/gana'), channel('blog', 'https://www.gana.co.kr/')], null), { site: 'https://www.gana.co.kr', blogId: 'gana', instagram: null });
  assert.deepEqual(pickAddresses([channel('homepage', 'https://dead.co.kr', true), channel('instagram', 'https://instagram.com/gana')], 'https://live.co.kr'), { site: 'https://live.co.kr', blogId: null, instagram: 'https://instagram.com/gana' });
});
test('세 곳을 읽고 되풀이되는 문장은 한 번만 센다', async () => {
  const scans = await scanClinic(clinic, deps());
  assert.deepEqual(scans.map((s) => [s.channel, s.state, s.pages.length]), [['place', 'read', 1], ['website', 'read', 8], ['naver_blog', 'read', 8]]);
  const report = buildReport({ name: 'a', address: 'b' }, scans, null);
  assert.deepEqual(report.channels.map((c) => [c.total, c.badPages]), [[1, 1], [1, 1], [1, 1]]);
  assert.equal(report.total, 3);
  assert.equal(report.monthlyPosts, 6);
  const blog = report.channels[2];
  assert.deepEqual([blog.readPages.length, blog.shown, blog.kinds], [8, 1, [{ name: '부작용·통증 없음', count: 1 }]]);
  assert.ok(blog.readPages.every((p) => p.chars > 20 && p.sentences >= 3));
  assert.deepEqual(blog.readPages.map((p) => p.repeated), [0, 1, 1, 1, 1, 1, 1, 1]);
});
test('한 곳이 실패해도 나머지는 나온다. 못 찾음과 못 읽음은 다르다', async () => {
  const scans = await scanClinic(clinic, deps({
    findPlace: async () => { throw new Error('x'); },
    findLink: async () => 'https://gana.co.kr',
    read: async () => ({ ok: false, reason: 'no_text' }),
  }));
  assert.deepEqual(scans.map((s) => s.state), ['missing', 'unread', 'missing']);
  const noIntro = await scanClinic(clinic, deps({ findPlace: async () => ({ id: '1', roadAddress: '', intro: '', channels: [] }), findBlogIds: async () => ['gana'] }));
  assert.deepEqual(noIntro.map((s) => s.state), ['unread', 'missing', 'read']);
});
test('고친 문장은 맛보기 하나만 나가고 본문은 나가지 않는다', async () => {
  const scans = await scanClinic(clinic, deps());
  const page = samplePage(scans);
  const sample = page?.findings[0] ?? null;
  assert.ok(sample?.suggestion);
  const report = buildReport({ name: 'a', address: 'b' }, scans, sample);
  assert.equal(report.channels.flatMap((c) => c.readPages).flatMap((p) => p.findings).filter((f) => f.suggestion !== null).length, 1);
  assert.doesNotMatch(JSON.stringify(report), /진료 시간을 안내해/);
});
test('한 글에 같은 말이 여러 번 나오면 한 번만 보여 주고 개수는 그대로 센다', async () => {
  const text = '대구 최고의 병원입니다. 최고의 장비를 씁니다. 최고의 의료진이 봅니다. 부작용이 전혀 없는 시술입니다.';
  const report = buildReport({ name: 'a', address: 'b' }, await scanClinic(clinic, deps({ findPlace: async () => null, findLink: async () => 'https://gana.co.kr', read: async () => ({ ok: true, text, title: null, truncated: false }) })), null);
  const site = report.channels.find((c) => c.channel === 'website');
  const [first] = site?.readPages ?? [];
  assert.equal(site?.total, 4);
  assert.equal(site?.shown, 4);
  assert.ok(first.findings.length < 4 && first.findings.some((f) => f.same > 0));
});
test('찾은 문장이 없으면 맛보기도 없다', async () => {
  const clean = await scanClinic(clinic, deps({ findPlace: async () => null, findBlogIds: async () => ['gana'], read: async () => ({ ok: true, text: '진료 시간을 안내해 드립니다.', title: null, truncated: false }) }));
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
test('무료 검수는 방문자로도 병원으로도 한 번만 센다', async () => {
  type Row = Record<string, string | boolean>;
  const row = (over: Row): Row => ({ source: 'adcheck-name', anon_id: 'other', is_internal: false, is_bot: false, created_at: new Date().toISOString(), ...over });
  /** 실제처럼 eq 조건으로 걸러 준다. */
  const db = (rows: Row[], error: { message: string } | null = null) => ({
    from: () => {
      let left = rows;
      const chain = {
        select: () => chain, order: () => chain,
        eq: (key: string, value: unknown) => { left = left.filter((r) => r[key] === value); return chain; },
        limit: async (n: number) => ({ data: error ? null : left.slice(0, n), error }),
      };
      return chain;
    },
  }) as unknown as Parameters<typeof freeUse>[0];
  const me = 'a'.repeat(32);
  const old = '2026-01-01T00:00:00Z';
  const visitor = { anonId: me, isBot: false, isInternal: false };
  assert.equal(await freeUse(db([]), visitor, 'm1'), 'first');
  assert.equal(await freeUse(db([row({ mng_no: 'm1', anon_id: me })]), visitor, 'm1'), 'again');
  assert.equal(await freeUse(db([row({ mng_no: 'm2', anon_id: me })]), visitor, 'm1'), 'spent_visitor');
  assert.equal(await freeUse(db([row({ mng_no: 'm1', created_at: old })]), { ...visitor, anonId: null }, 'm1'), 'spent_clinic');
  assert.equal(await freeUse(db([row({ mng_no: 'm1', created_at: old, is_internal: true })]), visitor, 'm1'), 'first');
  assert.equal(await freeUse(db([row({ mng_no: 'm2', anon_id: me })]), { ...visitor, isInternal: true }, 'm1'), 'first');
  await assert.rejects(freeUse(db([], { message: 'x' }), visitor, 'm1'));
});
test('묻는 말과 시설 이름은 고칠 문장으로 세지 않고, 단정은 그대로 센다', () => {
  const urgent = (t: string) => inspectText(t).findings.some((f) => f.level !== 'look');
  assert.equal(urgent('음식을 먹을 때 통증이 없다면 진료를 받지 않아도 될까요?'), false);
  assert.equal(urgent('저희 시술은 통증이 없다고 자신합니다.'), true);
  assert.equal(urgent('부작용이 없다면 믿으시겠습니까.') , true);
});
test('조항은 짝이 분명한 이유에만 붙는다', () => {
  assert.equal(lawOfReason(reasonText('review')), '의료법 제56조 2항 2호, 환자 치료 경험담');
  assert.equal(lawOfReason(reasonText('other')), null);
  assert.equal(lawOfReason('없는 말'), null);
});
test('블로그가 둘인 병원은 둘 다 읽고, 남의 블로그는 뺀다', async () => {
  const guess = (blogId: string, over = {}) => ({ blogId, bloggerName: '', hits: 5, nameInBloggerName: true, titleMentions: 0, regionMentions: 2, confidence: 80, ...over });
  assert.deepEqual(ownBlogs({ kind: 'uncertain', guesses: [guess('a'), guess('b'), guess('c')] }), ['a', 'b']);
  assert.deepEqual(ownBlogs({ kind: 'uncertain', guesses: [guess('a', { regionMentions: 0 }), guess('b', { nameInBloggerName: false }), guess('c', { confidence: 60 })] }), []);
  assert.deepEqual(ownBlogs({ kind: 'none' }), []);
  const [, , blog] = await scanClinic(clinic, deps({ findPlace: async () => null, findBlogIds: async () => ['a', 'b'], list: async ({ address }) => ({ ok: true, posts: [{ url: `https://x/${address}/1`, title: '글', published_at: new Date(NOW).toISOString() }] }) }));
  assert.equal(blog.pages.length, 2);
  assert.equal(blog.monthlyPosts, 2);
  assert.equal(blog.pages.flatMap((p) => p.findings).length, 1);
});
test('플레이스에 등록된 인스타는 찾았다고 알리되 읽었다고 하지 않는다', async () => {
  const place = (url: string) => deps({ findPlace: async () => ({ id: '1', roadAddress: '', intro: BAD, channels: [channel('instagram', url)] }) });
  const last = (await scanClinic(clinic, place('https://www.instagram.com/gana.clinic/'))).at(-1);
  assert.deepEqual([last?.channel, last?.state, last?.pages.length], ['instagram', 'unread', 0]);
  assert.equal((await scanClinic(clinic, place('https://evil.com/?instagram.com/gana'))).some((s) => s.channel === 'instagram'), false);
});
test('이름으로 찾은 블로그는 그렇다고 밝히고, 못 읽은 블로그를 숨기지 않는다', async () => {
  const one = deps({ findPlace: async () => null, findBlogIds: async () => ['a', 'b'], list: async ({ address }) => (address === 'b' ? { ok: false, reason: 'unreachable' } as never : { ok: true, posts: [{ url: 'https://x/a/1', title: '글', published_at: null }] }) });
  const blog = buildReport({ name: 'a', address: 'b' }, await scanClinic(clinic, one), null).channels.find((c) => c.channel === 'naver_blog');
  assert.deepEqual([blog?.state, blog?.guessed, blog?.unreadUrls], ['read', true, ['https://blog.naver.com/b']]);
  const listed = buildReport({ name: 'a', address: 'b' }, await scanClinic(clinic, deps()), null).channels.find((c) => c.channel === 'naver_blog');
  assert.deepEqual([listed?.guessed, listed?.unreadUrls], [false, []]);
});

test('확인만 권하는 문장이 많아도 고칠 문장은 빠지지 않는다', () => {
  const finding = (id: string, level: 'fix' | 'look') => ({ id, level, sentence: id, phrases: [id], reasons: [], suggestion: null, by: 'rule' as const });
  const page = (url: string, findings: ReturnType<typeof finding>[]) => ({ url, title: url, text: 'x', findings });
  const looks = Array.from({ length: 45 }, (_, i) => finding(`l${i}`, 'look'));
  const report = buildReport({ name: 'a', address: 'b' }, [{ channel: 'website', state: 'read', url: 'u', monthlyPosts: null, pages: [page('1', [finding('f1', 'fix'), ...looks]), page('2', [finding('f2', 'fix')])] }], null);
  assert.deepEqual([report.channels[0].total, report.channels[0].shown], [2, 2]);
});
