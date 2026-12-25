import { NextRequest, NextResponse } from 'next/server';
import { readJson, requireAdcheckMember, serverError } from '@/content/lib/adcheck/access';
import { improveWithAi } from '@/content/lib/adcheck/ai-rewrite';
import { GUEST_LIMIT_TEXT, GUEST_TEXT_MAX, lockFixes, takeGuestTurn } from '@/content/lib/adcheck/guest';
import { inspectText } from '@/content/lib/adcheck/inspect';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 90;

const MEMBER_TEXT_MAX = 20_000;
const MEMBER_DAILY = 100;

/** 글 붙여넣기 검수. 회원이 아니면 체험으로 처리한다. 붙여넣은 글은 저장하지 않는다. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (text.length < 5) return NextResponse.json({ error: '검사할 글을 붙여넣어 주세요.' }, { status: 400 });
  try {
    const access = await requireAdcheckMember();
    // 회원인지 확인하지 못한 것은 비회원이 아니다.
    if (!access.ok && access.response.status >= 500) return access.response;
    const max = access.ok ? MEMBER_TEXT_MAX : GUEST_TEXT_MAX;
    if (text.length > max) {
      return NextResponse.json({ error: `한 번에 ${max.toLocaleString('ko-KR')}자까지 검사합니다. 지금 ${text.length.toLocaleString('ko-KR')}자입니다.` }, { status: 413 });
    }
    if (access.ok) {
      const used = await createSupabaseStore(access.member.db).bump(access.member.userId, 'paste', 1);
      if (used > MEMBER_DAILY) return NextResponse.json({ error: '오늘 검사 횟수를 모두 쓰셨습니다. 내일 다시 이용해 주세요.' }, { status: 429 });
      const ruled = inspectText(text);
      const { findings } = await improveWithAi(text, ruled.findings);
      return NextResponse.json({ member: true, sentenceCount: ruled.sentenceCount, findings });
    }
    const turn = await takeGuestTurn(req.headers);
    if (turn === 'ip' || turn === 'total') return NextResponse.json({ error: GUEST_LIMIT_TEXT[turn], code: 'guest_limit' }, { status: 429 });
    const ruled = inspectText(text);
    // 횟수를 셀 수 없으면 비용이 드는 단계는 건너뛰고 규칙 검사만 보여 준다.
    const { findings } = turn === 'ok' ? await improveWithAi(text, ruled.findings) : ruled;
    return NextResponse.json({ member: false, sentenceCount: ruled.sentenceCount, findings: lockFixes(findings) });
  } catch (error) {
    return serverError('글 검수', error);
  }
}
