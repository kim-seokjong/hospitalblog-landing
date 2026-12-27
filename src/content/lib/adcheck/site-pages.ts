import { decodeEntities } from './page-text.ts';
import { safeGet } from './safe-get.ts';

export const MAX_SITE_PAGES = 20;
const MAX_SITEMAPS = 4;

/** 글이 없거나 광고 문구와 상관없는 쪽. */
const SKIP_PATH =
  /\.(?:jpe?g|png|gif|webp|svg|pdf|zip|hwp|docx?|xlsx?|pptx?|mp4|css|js|xml|ico|woff2?)$|\/(?:login|logout|join|signup|register|write|password|member|mypage|cart|order|admin|wp-admin|wp-json|feed|search|privacy|policy|terms)(?:[/.]|$)/i;

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/** 같은 홈페이지의 읽을 만한 쪽이면 정리한 주소, 아니면 null. */
export function pageUrl(raw: string, base: string): string | null {
  let url: URL;
  try {
    url = new URL(decodeEntities(raw.trim()), base);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (bareHost(url.hostname) !== bareHost(new URL(base).hostname)) return null;
  if (SKIP_PATH.test(url.pathname)) return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_|fbclid|gclid|n_|nacn|napm)/i.test(key)) url.searchParams.delete(key);
  }
  return url.href.length <= 500 ? url.href : null;
}

export function locsOf(xml: string): readonly string[] {
  return [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]));
}

export function linksOf(html: string): readonly string[] {
  return [...html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((m) => m[1] ?? m[2] ?? '');
}

/** 첫 화면을 맨 앞에 두고, 같은 쪽의 다른 표기(끝 빗금·http)는 하나로 합친다. */
export function pickPages(home: string, candidates: readonly string[], limit = MAX_SITE_PAGES): readonly string[] {
  const seen = new Map<string, string>();
  for (const raw of [home, ...candidates]) {
    const url = pageUrl(raw, home);
    if (!url) continue;
    const u = new URL(url);
    const key = `${bareHost(u.hostname)}${u.pathname.replace(/\/(?:index\.\w+)?$/, '')}${u.search}`;
    if (!seen.has(key)) seen.set(key, url);
    if (seen.size >= limit) break;
  }
  return [...seen.values()];
}

async function sitemapUrls(home: string): Promise<readonly string[]> {
  const origin = new URL(home).origin;
  // robots.txt 는 남이 쓴 글이다. 거기 적힌 주소라도 이 홈페이지 밖으로는 나가지 않는다.
  const host = bareHost(new URL(home).hostname);
  const onlyHosts = [host, `www.${host}`];
  const robots = await safeGet(`${origin}/robots.txt`, { timeoutMs: 5_000, maxBytes: 64 * 1024, onlyHosts });
  const declared = robots.ok ? [...robots.body.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]) : [];
  const queue = declared.length > 0 ? declared.slice(0, MAX_SITEMAPS) : [`${origin}/sitemap.xml`];
  const pages: string[] = [];
  for (let i = 0; i < queue.length && i < MAX_SITEMAPS; i += 1) {
    const res = await safeGet(queue[i], { timeoutMs: 6_000, onlyHosts });
    if (!res.ok) continue;
    const locs = locsOf(res.body);
    if (/<sitemapindex/i.test(res.body)) queue.push(...locs);
    else pages.push(...locs);
  }
  return pages;
}

export type SitePagesResult =
  | { readonly ok: true; readonly pages: readonly string[] }
  | { readonly ok: false; readonly reason: string };

/** 하위 경로를 등록했으면(지점별 홈페이지) 그 아래 쪽을 먼저 담는다. */
export function preferBelow(start: string, home: string, links: readonly string[]): readonly string[] {
  const path = new URL(start).pathname.replace(/\/+$/, '');
  if (!path) return links;
  const isBelow = (raw: string) => {
    const url = pageUrl(raw, home);
    return url !== null && new URL(url).pathname.startsWith(`${path}/`);
  };
  return [...links.filter(isBelow), new URL(home).origin, ...links.filter((l) => !isBelow(l))];
}

export async function discoverSitePages(start: string): Promise<SitePagesResult> {
  const secure = await safeGet(start);
  const home = secure.ok || secure.reason === 'blocked' ? secure : await safeGet(start.replace(/^https:/, 'http:'));
  if (!home.ok) return { ok: false, reason: home.reason };
  // 메뉴에 걸린 쪽이 병원이 실제로 보여 주는 쪽이라 사이트맵보다 먼저 담는다.
  const links = linksOf(home.body);
  return { ok: true, pages: pickPages(home.url, preferBelow(start, home.url, [...links, ...(await sitemapUrls(home.url))])) };
}
