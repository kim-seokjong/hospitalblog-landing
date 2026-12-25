import { NextResponse } from 'next/server';
import { requireAdcheckMember, serverError } from '@/content/lib/adcheck/access';
import { scanBatch } from '@/content/lib/adcheck/scan-service';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** 기다리는 글을 한 묶음 검사한다. 화면이 processed 가 0 이 될 때까지 되풀이해 부른다. */
export async function POST() {
  try {
    const access = await requireAdcheckMember();
    if (!access.ok) return access.response;
    const processed = await scanBatch(access.member.userId, { store: createSupabaseStore(access.member.db) });
    return NextResponse.json({ processed });
  } catch (error) {
    return serverError('글 검사', error);
  }
}
