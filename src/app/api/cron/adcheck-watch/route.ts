import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENCY_KEEP_DAYS, AGENCY_SOURCE } from '@/content/lib/adcheck/agency-lead';
import { alertMail } from '@/content/lib/adcheck/mail';
import { activeFindings, watchUser } from '@/content/lib/adcheck/scan-service';
import type { PostRow } from '@/content/lib/adcheck/store';
import { createSupabaseStore } from '@/content/lib/adcheck/supabase-store';
import { membersToWatch, PAGE_SIZE, type MemberProfile } from '@/content/lib/adcheck/watch-members';
import { isAuthorizedCron } from '@/dev/lib/cron-auth';
import { createAdminClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';
import { sendEmail } from '@/payment/email/client';
import { isActivePlan } from '@/payment/lib/plans';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 마지막 회원의 목록 읽기(최대 50초쯤)와 글 한 묶음(최대 140초쯤)이 끝날 시간을 남긴다.
const BUDGET_MS = 100_000;
const PER_USER_MS = 60_000;

async function readMembers(db: SupabaseClient): Promise<readonly MemberProfile[]> {
  return membersToWatch({
    // 오래 못 살핀 곳부터. 시간이 모자라 밀린 곳이 다음 날 먼저 온다.
    userIds: async (from) => {
      const { data, error } = await db.from('adcheck_sources').select('user_id')
        .order('last_listed_at', { ascending: true, nullsFirst: true }).order('id').range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(`회원 조회 실패: ${error.message}`);
      return data.map((r) => r.user_id as string);
    },
    profiles: async (ids) => {
      const { data, error } = await db.from('profiles').select('id, email, plan, plan_expires_at').in('id', [...ids]);
      if (error) throw new Error(`회원 정보 조회 실패: ${error.message}`);
      return data as MemberProfile[];
    },
  }, (p) => isAdmin(p.email) || isActivePlan(p.plan, p.plan_expires_at));
}

/** 보낸 뒤에 표시를 지운다. 중간에 끊기면 같은 알림이 한 번 더 갈 수 있지만, 알림이 사라지지는 않는다. */
async function notify(db: SupabaseClient, userId: string, email: string): Promise<boolean> {
  const waiting = await db.from('adcheck_posts').select('*').eq('user_id', userId).eq('alert', true).eq('due', false);
  if (waiting.error) throw new Error(`알림 조회 실패: ${waiting.error.message}`);
  const rows = waiting.data as PostRow[];
  if (rows.length === 0) return false;
  const posts = rows.filter((p) => p.status === 'open' && activeFindings(p.findings, p.dismissed).length > 0);
  if (posts.length > 0) {
    const sent = await sendEmail({ to: email, ...alertMail(posts), feature: 'adcheck-alert' });
    if (!sent.success) throw new Error('알림 메일 발송 실패. 다음 날 다시 보낸다.');
  }
  // 보내는 사이 다시 검사된 글(checked_at 이 바뀐 글)은 새 알림이므로 지우지 않는다.
  for (const p of rows) {
    const clear = db.from('adcheck_posts').update({ alert: false }).eq('id', p.id);
    const { error } = await (p.checked_at ? clear.eq('checked_at', p.checked_at) : clear.is('checked_at', null));
    if (error) throw new Error(`알림 표시 지우기 실패: ${error.message}`);
  }
  return posts.length > 0;
}

/** 개인정보처리방침에 적은 대로 1년 지난 대행사 문의를 지운다. 실패해도 회원 글 확인은 계속한다. */
async function dropOldAgencyLeads(db: SupabaseClient): Promise<boolean> {
  const before = new Date(Date.now() - AGENCY_KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await db.from('ebook_leads').delete().like('source', `${AGENCY_SOURCE}:%`).lt('created_at', before);
  if (error) console.error('[adcheck-watch] 지난 문의 삭제 실패:', error.message);
  return !error;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const deadline = Date.now() + BUDGET_MS;
  const tally = { watched: 0, mailed: 0, failed: 0, left: 0 };
  try {
    const db = createAdminClient();
    if (!(await dropOldAgencyLeads(db))) tally.failed += 1;
    const store = createSupabaseStore(db);
    for (const { id: userId, email } of await readMembers(db)) {
      if (Date.now() >= deadline) {
        tally.left += 1;
        continue;
      }
      try {
        await watchUser(userId, { store }, Math.min(deadline, Date.now() + PER_USER_MS));
        tally.watched += 1;
        if (email && (await notify(db, userId, email))) tally.mailed += 1;
      } catch (error) {
        tally.failed += 1;
        console.error('[adcheck-watch] 회원 처리 실패:', userId, error instanceof Error ? error.message : error);
      }
    }
    return NextResponse.json({ ok: tally.failed === 0, ...tally }, { status: tally.failed > 0 ? 500 : 200 });
  } catch (error) {
    console.error('[adcheck-watch] 실패:', error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, ...tally }, { status: 500 });
  }
}
