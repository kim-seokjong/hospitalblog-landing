import type { ClinicCandidate } from '../clinic-diagnosis/types.ts';
import type { BlogResolution } from '../clinic-diagnosis/types.ts';
import type { ClinicPlace, PlaceChannel } from '../clinic-diagnosis/place.ts';
import { parseBlogAddress, parseSiteAddress, type SourceKind } from './address.ts';
import type { ListResult, PostText } from './fetch-post.ts';
import { inspectText } from './inspect.ts';
import type { NewPost } from './store.ts';
import { needsFix, type Finding } from './types.ts';

/** 병원 이름 하나로 플레이스·홈페이지·블로그를 찾아 읽고 검사한다. */

export const CLINIC_BLOG_POSTS = 20;
export const CLINIC_SITE_PAGES = 20;
/** 한 화면에 문장까지 보여 줄 개수. 나머지는 개수로만 알린다. */
export const SHOWN_FINDINGS = 40;
const READ_AT_ONCE = 5;
/** 읽기에 쓰는 시간. 넘으면 그때까지 읽은 것으로 결과를 낸다. */
export const READ_BUDGET_MS = 40_000;
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

export type ClinicChannel = 'place' | 'website' | 'naver_blog' | 'instagram';
/** read=읽음, missing=주소를 못 찾음, unread=주소는 알지만 글을 못 읽음 */
export type ChannelState = 'read' | 'missing' | 'unread';

export interface ClinicPage {
  readonly url: string;
  readonly title: string;
  readonly text: string;
  readonly findings: readonly Finding[];
  readonly publishedAt?: string | null;
  /** 이 글에서 읽은 문장 수. */
  readonly sentences?: number;
  /** 앞에서 읽은 글과 똑같아 다시 세지 않은 고칠 문장 수. */
  readonly repeated?: number;
  /** AI 가 글 전체를 읽고 판단했다. */
  readonly aiRead?: boolean;
}

export interface ChannelScan {
  readonly channel: ClinicChannel;
  readonly state: ChannelState;
  readonly url: string | null;
  readonly pages: readonly ClinicPage[];
  /** 블로그에서만: 최근 30일에 올라온 글 수. 모르면 null. */
  readonly monthlyPosts: number | null;
  /** 플레이스에 등록된 주소가 아니라 이름과 지역으로 찾은 블로그. 남의 것일 수 있어 화면에 밝힌다. */
  readonly guessed?: boolean;
  /** 찾았지만 글을 못 읽은 블로그 주소. */
  readonly unreadUrls?: readonly string[];
  /** 열어 봤지만 글자가 없던 쪽 수. */
  readonly unreadPages?: number;
}

export interface ClinicScanDeps {
  readonly findPlace: (clinic: ClinicCandidate) => Promise<ClinicPlace | null>;
  /** 네이버 지역검색에 걸린 대표 주소. */
  readonly findLink: (clinic: ClinicCandidate) => Promise<string | null>;
  /** 병원 것이 확실한 블로그 아이디만. 비슷한 후보는 넣지 않는다. */
  readonly findBlogIds: (clinic: ClinicCandidate) => Promise<readonly string[]>;
  readonly list: (source: { kind: SourceKind; address: string }) => Promise<ListResult>;
  readonly read: (kind: SourceKind, url: string) => Promise<PostText>;
  readonly now: () => number;
}

/** 한 곳을 못 찾아도 나머지는 계속한다. 이유는 서버 기록에 남긴다. */
async function orNull<T>(what: string, work: Promise<T | null>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    console.error(`[adcheck] 병원 검수 ${what} 실패:`, error instanceof Error ? error.message : error);
    return null;
  }
}

export const MAX_BLOGS = 2;
const SURE_BLOG_SCORE = 70;

/**
 * 검색으로 찾은 후보 중 병원 블로그가 확실한 것. 한 병원이 블로그를 둘 쓰는 일이 흔해서
 * 점수가 비슷하다고 버리지 않는다. 대신 블로그 이름에 병원 이름이 있고 글에 지역이 나와야 한다.
 */
export function ownBlogs(found: BlogResolution): readonly string[] {
  const guesses = 'guesses' in found ? found.guesses : 'guess' in found ? [found.guess] : [];
  return guesses
    .filter((g) => g.nameInBloggerName && (g.regionMentions ?? 0) > 0 && g.confidence >= SURE_BLOG_SCORE)
    .slice(0, MAX_BLOGS).map((g) => g.blogId);
}

export interface ClinicAddresses {
  readonly site: string | null;
  readonly blogId: string | null;
  readonly instagram: string | null;
}

/** 병원이 직접 등록한 주소를 먼저 쓰고, 등록 칸 이름과 실제 주소가 다르면 주소를 믿는다. */
export function pickAddresses(channels: readonly PlaceChannel[], link: string | null): ClinicAddresses {
  const urls = [...channels.filter((c) => !c.dead).map((c) => c.url), ...(link ? [link] : [])];
  const first = <T>(pick: (url: string) => T | null): T | null => {
    for (const url of urls) {
      const hit = pick(url);
      if (hit) return hit;
    }
    return null;
  };
  return {
    site: first((url) => parseSiteAddress(url)?.address ?? null),
    blogId: first((url) => (/^(?:https?:\/\/)?(?:m\.)?blog\.naver\.com\//i.test(url) ? parseBlogAddress(url)?.address ?? null : null)),
    instagram: first((url) => (/^https?:\/\/(?:www\.)?instagram\.com\/[\w.]+\/?(?:\?|$)/i.test(url) ? url : null)),
  };
}

interface ReadPages {
  readonly pages: readonly ClinicPage[];
  readonly failed: number;
}

async function readPages(kind: SourceKind, posts: readonly NewPost[], deps: ClinicScanDeps): Promise<ReadPages> {
  const pages: ClinicPage[] = [];
  const started = deps.now();
  let tried = 0;
  for (let i = 0; i < posts.length; i += READ_AT_ONCE) {
    if (deps.now() - started > READ_BUDGET_MS) break;
    const batch = await Promise.all(posts.slice(i, i + READ_AT_ONCE).map(async (post): Promise<ClinicPage | null> => {
      const got = await orNull('글 읽기', deps.read(kind, post.url));
      if (!got?.ok) return null;
      const text = post.title ? `${post.title}\n\n${got.text}` : got.text;
      const { findings, sentenceCount } = inspectText(text);
      return { url: post.url, title: post.title ?? got.title ?? post.url, text, findings, publishedAt: post.published_at, sentences: sentenceCount };
    }));
    tried += batch.length;
    pages.push(...batch.filter((p): p is ClinicPage => p !== null));
  }
  return { pages, failed: tried - pages.length };
}

/** 쪽마다 되풀이되는 문장은 처음 나온 곳에서만 센다. */
export function dropRepeats(pages: readonly ClinicPage[]): readonly ClinicPage[] {
  const seen = new Set<string>();
  return pages.map((page) => {
    const findings = page.findings.filter((f) => !seen.has(f.id));
    const repeated = (page.repeated ?? 0) + page.findings.filter((f) => needsFix(f) && seen.has(f.id)).length;
    findings.forEach((f) => seen.add(f.id));
    return { ...page, findings, repeated };
  });
}

export function postsInMonth(posts: readonly NewPost[], now: number): number | null {
  const times = posts.map((p) => Date.parse(p.published_at ?? '')).filter(Number.isFinite);
  return times.length === 0 ? null : times.filter((t) => t <= now && now - t <= MONTH_MS).length;
}

const nothing = (channel: ClinicChannel, state: ChannelState, url: string | null): ChannelScan =>
  ({ channel, state, url, pages: [], monthlyPosts: null });

async function scanSource(kind: SourceKind, address: string | null, limit: number, deps: ClinicScanDeps): Promise<ChannelScan> {
  if (!address) return nothing(kind, 'missing', null);
  const url = kind === 'naver_blog' ? `https://blog.naver.com/${address}` : address;
  const listed = await orNull('글 목록', deps.list({ kind, address }));
  if (!listed?.ok) return nothing(kind, 'unread', url);
  const got = await readPages(kind, listed.posts.slice(0, limit), deps);
  const pages = dropRepeats(got.pages);
  if (pages.length === 0) return nothing(kind, 'unread', url);
  return { channel: kind, state: 'read', url, pages, unreadPages: got.failed, monthlyPosts: kind === 'naver_blog' ? postsInMonth(listed.posts, deps.now()) : null };
}

async function scanBlogs(ids: readonly string[], deps: ClinicScanDeps): Promise<ChannelScan> {
  if (ids.length === 0) return nothing('naver_blog', 'missing', null);
  const scans = await Promise.all(ids.map((id) => scanSource('naver_blog', id, CLINIC_BLOG_POSTS, deps)));
  const read = scans.filter((s) => s.state === 'read');
  if (read.length === 0) return scans[0];
  const counts = read.map((s) => s.monthlyPosts).filter((n): n is number => n !== null);
  const unreadUrls = scans.flatMap((s) => (s.state === 'unread' && s.url ? [s.url] : []));
  const unreadPages = read.reduce((sum, s) => sum + (s.unreadPages ?? 0), 0);
  return { ...read[0], unreadUrls, unreadPages, pages: dropRepeats(read.flatMap((s) => s.pages)), monthlyPosts: counts.length > 0 ? counts.reduce((a, b) => a + b, 0) : null };
}

function scanPlace(place: ClinicPlace | null): ChannelScan {
  if (!place) return nothing('place', 'missing', null);
  const url = `https://m.place.naver.com/hospital/${place.id}/information`;
  if (!place.intro) return nothing('place', 'unread', url);
  const { findings, sentenceCount } = inspectText(place.intro);
  const page = { url, title: '플레이스 소개글', text: place.intro, findings, sentences: sentenceCount };
  return { channel: 'place', state: 'read', url, pages: [page], monthlyPosts: null };
}

export async function scanClinic(clinic: ClinicCandidate, deps: ClinicScanDeps): Promise<readonly ChannelScan[]> {
  const [place, link] = await Promise.all([
    orNull('플레이스 찾기', deps.findPlace(clinic)),
    orNull('대표 주소 찾기', deps.findLink(clinic)),
  ]);
  const found = pickAddresses(place?.channels ?? [], link);
  const blogIds = found.blogId ? [found.blogId] : (await orNull('블로그 찾기', deps.findBlogIds(clinic))) ?? [];
  const [site, blog] = await Promise.all([
    scanSource('website', found.site, CLINIC_SITE_PAGES, deps),
    scanBlogs(blogIds, deps),
  ]);
  // 인스타 글은 로그인해야 보인다. 등록돼 있다는 사실과 못 읽었다는 사실만 알린다.
  const insta = found.instagram ? [nothing('instagram', 'unread', found.instagram)] : [];
  const guessed = !found.blogId && blogIds.length > 0;
  return [scanPlace(place), site, { ...blog, guessed }, ...insta];
}

/** 고친 문장을 하나만 풀어 보여 줄 자리: 급한 문장이 있는 쪽부터. */
export function samplePage(scans: readonly ChannelScan[]): ClinicPage | null {
  const pages = scans.flatMap((s) => s.pages);
  return pages.find((p) => p.findings.some((f) => f.level === 'urgent'))
    ?? pages.find((p) => p.findings.some(needsFix)) ?? null;
}
