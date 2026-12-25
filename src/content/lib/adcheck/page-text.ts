import { sliceMainContainer } from '../blog-check-rss.ts';

/** 검사 한 번에 볼 본문 최대 길이. 넘으면 잘린 사실을 함께 돌려준다. */
export const MAX_PAGE_CHARS = 30_000;

const NAMED: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', bull: '•', copy: '©',
};

function fromCodePoint(code: number): string {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
}

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (/^#x/i.test(name)) return fromCodePoint(Number.parseInt(name.slice(2), 16));
    if (name.startsWith('#')) return fromCodePoint(Number.parseInt(name.slice(1), 10));
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

/** 글자 꾸밈 태그는 빈칸 없이 지운다. 「최<b>고</b>의」가 「최 고 의」가 되면 검사에서 빠진다. */
const INLINE = /<\/?(?:a|abbr|b|big|em|font|i|ins|mark|s|small|span|strike|strong|sub|sup|u|wbr)\b[^>]*>/gi;
const LINE_END = /<\/(?:p|div|dt|dd|blockquote|label)>|<br\s*\/?>/gi;
/** 목록·제목·칸은 앞뒤 글과 이어지지 않는다. 빈 줄로 끊는다. */
const BLOCK_END = /<\/(?:li|h[1-6]|tr|td|th|section|article|figcaption|option|button|ul|ol|table)>|<h[1-6]\b[^>]*>|<hr\s*\/?>/gi;

export function htmlToPlain(html: string): string {
  const stripped = html
    .replace(/<(script|style|noscript|template|svg|iframe|select)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    // 원본 HTML 의 줄바꿈은 화면에서는 빈칸이다. 문장이 중간에 끊기지 않게 먼저 없앤다.
    .replace(/\s+/g, ' ')
    .replace(BLOCK_END, '\n\n')
    .replace(LINE_END, '\n')
    .replace(INLINE, '')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped)
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 네이버 글 본문. 본문 상자를 못 찾으면 null (안내 화면·비공개 글을 본문으로 착각하지 않는다). */
export function naverPostText(html: string): string | null {
  const box = sliceMainContainer(html) ?? sliceLegacyContainer(html);
  return box === null ? null : htmlToPlain(box);
}

/** 스마트에디터 2.0 시절 글은 상자 이름이 다르다. */
function sliceLegacyContainer(html: string): string | null {
  const open = html.search(/<div[^>]*(?:class="[^"]*post_ct[^"]*"|id="viewTypeSelector")[^>]*>/i);
  if (open === -1) return null;
  const tags = /<\/?div\b[^>]*>/gi;
  tags.lastIndex = open;
  let depth = 0;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth <= 0) return html.slice(open, tags.lastIndex);
  }
  return null;
}

/** 홈페이지 한 쪽의 글. 메뉴와 맨 아래 주소 칸은 쪽마다 되풀이되므로 뺀다. */
export function sitePageText(html: string): string {
  return htmlToPlain(html.replace(/<(head|nav|header|footer)\b[\s\S]*?<\/\1\s*>/gi, ' '));
}

export function pageTitle(html: string): string | null {
  const raw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const title = raw ? decodeEntities(raw).replace(/\s+/g, ' ').trim() : '';
  return title ? title.slice(0, 200) : null;
}
