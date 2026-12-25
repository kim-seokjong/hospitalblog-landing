import { NextRequest, NextResponse } from 'next/server';
import { readJson, requireAdcheckMember, serverError } from '@/content/lib/adcheck/access';
import { activeFindings } from '@/content/lib/adcheck/scan-service';
import type { PostRow } from '@/content/lib/adcheck/store';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';

export const dynamic = 'force-dynamic';

const RECHECK_DAILY = 100;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** recheck=다시 읽기, dismiss=이 문장은 문제없음, restore=되돌리기 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await readJson(req);
  const action = body?.action;
  if (!UUID.test(params.id) || (action !== 'recheck' && action !== 'dismiss' && action !== 'restore')) {
    return NextResponse.json({ error: '요청을 다시 확인해 주세요.' }, { status: 400 });
  }
  try {
    const access = await requireAdcheckMember();
    if (!access.ok) return access.response;
    const { userId, db } = access.member;
    const read = async (): Promise<PostRow | null> => {
      const found = await db.from('adcheck_posts').select('*').eq('id', params.id).eq('user_id', userId).maybeSingle();
      if (found.error) throw new Error(found.error.message);
      return found.data as PostRow | null;
    };
    let post = await read();
    if (!post) return NextResponse.json({ error: '글을 찾지 못했습니다.' }, { status: 404 });

    if (action === 'recheck') {
      const store = createSupabaseStore(db);
      if ((await store.bump(userId, 'recheck', 1)) > RECHECK_DAILY) {
        return NextResponse.json({ error: '오늘 다시 검사할 수 있는 횟수를 모두 쓰셨습니다.' }, { status: 429 });
      }
      await store.markDue([post.id]);
      return NextResponse.json({ ok: true });
    }

    const findingId = body?.findingId;
    // 창 두 개에서 동시에 누르면 나중 것이 앞의 표시를 지운다. 읽은 그대로일 때만 쓰고, 아니면 다시 읽는다.
    for (let attempt = 0; attempt < 4 && post; attempt += 1) {
      if (typeof findingId !== 'string' || !post.findings.some((f) => f.id === findingId)) {
        return NextResponse.json({ error: '문장을 찾지 못했습니다. 화면을 새로 고쳐 주세요.' }, { status: 404 });
      }
      const others = post.dismissed.filter((id) => id !== findingId);
      const dismissed = action === 'dismiss' ? [...others, findingId] : others;
      const status = post.status === 'open' || post.status === 'clean'
        ? (activeFindings(post.findings, dismissed).length > 0 ? 'open' : 'clean') : post.status;
      const before = `{${post.dismissed.map((id) => JSON.stringify(id)).join(',')}}`;
      const saved = await db.from('adcheck_posts').update({ dismissed, status })
        .eq('id', post.id).eq('user_id', userId).eq('status', post.status).filter('dismissed', 'eq', before).select('id');
      if (saved.error) throw new Error(saved.error.message);
      if (saved.data.length > 0) return NextResponse.json({ ok: true });
      post = await read();
    }
    return NextResponse.json({ error: '검사 결과가 방금 바뀌었습니다. 다시 눌러 주세요.' }, { status: 409 });
  } catch (error) {
    return serverError('글 처리', error);
  }
}
