import { NextRequest, NextResponse } from 'next/server';
import { readJson, requireAdcheckMember, serverError, type AdcheckMember } from '@/content/lib/adcheck/access';
import { parseSourceAddress } from '@/content/lib/adcheck/address';
import { failureText, listPosts } from '@/content/lib/adcheck/fetch-post';
import { refreshSource } from '@/content/lib/adcheck/scan-service';
import type { SourceRow } from '@/content/lib/adcheck/store';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';
import { toPostViews } from '@/content/lib/adcheck/view';
import { kstDayKey } from '@/content/lib/blog-check-limits';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_CHANGES = 3;

async function monthRecord(member: AdcheckMember) {
  const today = kstDayKey();
  const { data, error } = await member.db.from('adcheck_daily').select('kind, count')
    .eq('user_id', member.userId).gte('day', `${today.slice(0, 7)}-01`);
  if (error) throw new Error(error.message);
  const total = (kind: string) => data.filter((r) => r.kind === kind).reduce((n, r) => n + r.count, 0);
  return { month: Number(today.slice(5, 7)), checked: total('checked'), pasted: total('paste'), found: total('found'), fixed: total('fixed') };
}

export async function GET() {
  try {
    const access = await requireAdcheckMember();
    if (!access.ok) return access.response;
    const store = createSupabaseStore(access.member.db);
    const [sources, posts, record] = await Promise.all([
      store.sources(access.member.userId), store.posts(access.member.userId), monthRecord(access.member),
    ]);
    return NextResponse.json({
      sources: sources.map((s) => ({ kind: s.kind, address: s.address, lastListedAt: s.last_listed_at, error: s.last_error ? failureText(s.last_error) : null })),
      posts: toPostViews(posts, sources),
      remaining: posts.filter((p) => p.due).length,
      record,
      writer: access.member.writer,
    });
  } catch (error) {
    return serverError('목록 조회', error);
  }
}

/** 병원 블로그·홈페이지 등록. 주소를 바꾸면 이전 주소의 검사 결과는 지운다. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const parsed = parseSourceAddress(body?.kind, body?.address);
  if (!parsed) {
    const hint = body?.kind === 'website' ? '홈페이지 주소를 확인해 주세요. 예: www.병원이름.com' : '네이버 블로그 주소를 확인해 주세요. 예: blog.naver.com/병원아이디';
    return NextResponse.json({ error: hint }, { status: 400 });
  }
  try {
    const access = await requireAdcheckMember();
    if (!access.ok) return access.response;
    const { userId, db } = access.member;
    const store = createSupabaseStore(db);
    // 새 주소를 읽어 본 뒤에 바꾼다. 열리지 않는 주소 때문에 지난 결과가 지워지면 안 된다.
    const listed = await listPosts(parsed);
    if (!listed.ok) {
      const same = (await store.sources(userId)).find((s) => s.kind === parsed.kind && s.address === parsed.address);
      if (same) await store.patchSource(same.id, { last_error: listed.reason });
      return NextResponse.json({ error: failureText(listed.reason) }, { status: 422 });
    }
    const { data, error } = await db.rpc('adcheck_set_source', {
      p_user: userId, p_kind: parsed.kind, p_address: parsed.address, p_day: kstDayKey(), p_limit: MAX_CHANGES,
    });
    if (error) throw new Error(error.message);
    const source = (data as SourceRow[])[0];
    if (!source) return NextResponse.json({ error: '주소는 30일에 세 번까지 바꾸실 수 있습니다.' }, { status: 429 });
    await refreshSource(source, { store, list: async () => listed });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError('주소 등록', error);
  }
}
