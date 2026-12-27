import { NextRequest, NextResponse } from 'next/server';
import { readJson, requireAdcheckMember, serverError } from '@/content/lib/adcheck/access';
import { improveWithAi } from '@/content/lib/adcheck/ai-rewrite';
import { inspectText } from '@/content/lib/adcheck/inspect';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 90;

const MEMBER_TEXT_MAX = 20_000;
const MEMBER_DAILY = 100;

/** 글 붙여넣기 검수. 구독 회원만 쓴다(2026-12-27 대표: 공짜로 매번 넣으면 아무도 결제하지 않는다). 붙여넣은 글은 저장하지 않는다. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (text.length < 5) return NextResponse.json({ error: '검사할 글을 붙여넣어 주세요.' }, { status: 400 });
  try {
    const access = await requireAdcheckMember();
    if (!access.ok) return access.response;
    if (text.length > MEMBER_TEXT_MAX) {
      return NextResponse.json({ error: `한 번에 ${MEMBER_TEXT_MAX.toLocaleString('ko-KR')}자까지 검사합니다. 지금 ${text.length.toLocaleString('ko-KR')}자입니다.` }, { status: 413 });
    }
    const used = await createSupabaseStore(access.member.db).bump(access.member.userId, 'paste', 1);
    if (used > MEMBER_DAILY) return NextResponse.json({ error: '오늘 검사 횟수를 모두 쓰셨습니다. 내일 다시 이용해 주세요.' }, { status: 429 });
    const ruled = inspectText(text);
    const { findings } = await improveWithAi(text, ruled.findings);
    return NextResponse.json({ sentenceCount: ruled.sentenceCount, findings });
  } catch (error) {
    return serverError('글 검수', error);
  }
}
