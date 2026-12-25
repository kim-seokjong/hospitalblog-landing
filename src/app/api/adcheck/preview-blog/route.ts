import { NextRequest, NextResponse } from 'next/server';
import { parseBlogAddress } from '@/content/lib/adcheck/address';
import { readJson, serverError } from '@/content/lib/adcheck/access';
import { improveWithAi } from '@/content/lib/adcheck/ai-rewrite';
import { failureText, fetchPostText, listPosts } from '@/content/lib/adcheck/fetch-post';
import { GUEST_BLOG_POSTS, GUEST_LIMIT_TEXT, lockFixes, takeGuestTurn } from '@/content/lib/adcheck/guest';
import { inspectText } from '@/content/lib/adcheck/inspect';
import { needsFix, type Finding } from '@/content/lib/adcheck/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 90;

interface Read {
  readonly url: string;
  readonly title: string;
  readonly text: string;
  readonly findings: readonly Finding[];
}

/** 가입 전 체험: 네이버 블로그 최근 글 몇 편을 검사해 본다. 저장하지 않는다. */
export async function POST(req: NextRequest) {
  const address = parseBlogAddress((await readJson(req))?.address);
  if (!address) return NextResponse.json({ error: '네이버 블로그 주소를 확인해 주세요. 예: blog.naver.com/병원아이디' }, { status: 400 });
  try {
    const turn = await takeGuestTurn(req.headers);
    if (turn === 'ip' || turn === 'total') return NextResponse.json({ error: GUEST_LIMIT_TEXT[turn], code: 'guest_limit' }, { status: 429 });
    if (turn === 'error') return NextResponse.json({ error: '지금은 블로그 체험을 할 수 없습니다. 글을 붙여넣어 검사해 주세요.' }, { status: 503 });
    const listed = await listPosts(address);
    if (!listed.ok) return NextResponse.json({ error: failureText(listed.reason) }, { status: 422 });
    const reads = await Promise.all(listed.posts.slice(0, GUEST_BLOG_POSTS).map(async (p): Promise<Read | null> => {
      const page = await fetchPostText('naver_blog', p.url);
      if (!page.ok) return null;
      const text = p.title ? `${p.title}\n\n${page.text}` : page.text;
      return { url: p.url, title: p.title ?? p.url, text, findings: inspectText(text).findings };
    }));
    const read = reads.filter((r): r is Read => r !== null);
    if (read.length === 0) return NextResponse.json({ error: '글을 읽지 못했습니다. 글을 복사해 붙여넣으면 검사할 수 있습니다.' }, { status: 422 });
    // 문장 다듬기는 고칠 문장이 있는 첫 글에만 쓴다.
    const target = read.findIndex((r) => r.findings.some(needsFix));
    const posts = await Promise.all(read.map(async (r, i) => {
      const improved = i === target ? (await improveWithAi(r.text, r.findings)).findings : r.findings;
      return { url: r.url, title: r.title, findings: lockFixes(improved, i === target ? undefined : 0) };
    }));
    return NextResponse.json({ posts, listed: listed.posts.length });
  } catch (error) {
    return serverError('블로그 체험', error);
  }
}
