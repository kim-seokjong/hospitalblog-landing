import { fetchBlogCheckFeed } from '../blog-check-rss.ts';
import type { SourceKind } from './address.ts';
import { MAX_PAGE_CHARS, naverPostText, pageTitle, sitePageText } from './page-text.ts';
import { safeGet, type GetFailure } from './safe-get.ts';
import { discoverSitePages } from './site-pages.ts';
import type { NewPost, SourceRow } from './store.ts';

const NAVER_HOSTS = ['m.blog.naver.com', 'blog.naver.com'] as const;
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 DoctorPostAdCheck/1.0';
/** 이보다 짧으면 글을 읽은 것이 아니라 빈 껍데기를 받은 것이다. */
const MIN_CHARS = 20;

export type PostText =
  | { readonly ok: true; readonly text: string; readonly title: string | null; readonly truncated: boolean }
  | { readonly ok: false; readonly reason: GetFailure | 'no_text' };

export async function fetchPostText(kind: SourceKind, url: string): Promise<PostText> {
  const naver = kind === 'naver_blog';
  const res = await safeGet(
    naver ? url.replace('//blog.naver.com/', '//m.blog.naver.com/') : url,
    naver ? { headers: { 'User-Agent': MOBILE_UA }, onlyHosts: NAVER_HOSTS } : {},
  );
  if (!res.ok) return res;
  if (naver && /삭제되었거나 존재하지 않는|존재하지 않는 (?:게시물|포스트)/.test(res.body)) {
    return { ok: false, reason: 'not_found' };
  }
  const full = naver ? naverPostText(res.body) : sitePageText(res.body);
  if (!full || full.replace(/\s/g, '').length < MIN_CHARS) return { ok: false, reason: 'no_text' };
  return {
    ok: true,
    text: full.slice(0, MAX_PAGE_CHARS),
    title: naver ? null : pageTitle(res.body),
    truncated: full.length > MAX_PAGE_CHARS,
  };
}

export type ListResult =
  | { readonly ok: true; readonly posts: readonly NewPost[] }
  | { readonly ok: false; readonly reason: string };

export async function listPosts(source: Pick<SourceRow, 'kind' | 'address'>): Promise<ListResult> {
  if (source.kind === 'website') {
    const found = await discoverSitePages(source.address);
    if (!found.ok) return found;
    return { ok: true, posts: found.pages.map((url) => ({ url, title: null, published_at: null })) };
  }
  const res = await fetchBlogCheckFeed(source.address);
  if (!res.ok) return { ok: false, reason: res.reason };
  const posts = res.feed.items.flatMap((item): NewPost[] =>
    item.logNo
      ? [{ url: `https://blog.naver.com/${source.address}/${item.logNo}`, title: item.title, published_at: item.publishedAt }]
      : []);
  return posts.length > 0 ? { ok: true, posts } : { ok: false, reason: 'empty' };
}

const FAILURE_TEXT: Readonly<Record<string, string>> = {
  blocked: '열 수 없는 주소입니다.',
  not_found: '글이 없습니다. 지웠거나 비공개로 바꾼 글일 수 있습니다.',
  denied: '홈페이지가 자동 접속을 막고 있어 읽지 못했습니다. 글을 복사해 붙여넣으면 검사할 수 있습니다.',
  unreachable: '주소가 열리지 않아 읽지 못했습니다. 잠시 뒤 다시 시도합니다.',
  not_text: '글이 아닌 파일입니다.',
  no_text: '글자를 읽지 못했습니다. 그림으로만 된 글이거나 화면이 나중에 채워지는 홈페이지입니다. 글을 복사해 붙여넣으면 검사할 수 있습니다.',
  invalid_id: '블로그 주소를 다시 확인해 주세요.',
  fetch_failed: '블로그 글 목록을 읽지 못했습니다. 블로그가 공개 상태인지 확인해 주세요.',
  empty: '공개된 글이 없습니다.',
};

export function failureText(reason: string | null): string {
  return FAILURE_TEXT[reason ?? ''] ?? FAILURE_TEXT.unreachable;
}
