import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/dev/lib/supabase/server';
import { sendTelegram } from '@/dev/lib/telegram';
import { readJson, serverError } from '@/content/lib/adcheck/access';
import { AGENCY_SOURCE, agencyLeadNotice, parseAgencyLead } from '@/content/lib/adcheck/agency-lead';
import { consumeAgencyLeadQuota, extractClientIp, publicLimitMessage } from '@/content/lib/public-endpoint-limits';

export const dynamic = 'force-dynamic';

/** 대행사 문의를 저장하고 대표에게 알린다. 연락처는 저장된 기록에만 있으므로 저장이 실패하면 접수로 치지 않는다. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  if (!body) return NextResponse.json({ error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  // 사람에게는 보이지 않는 칸이다. 채워져 있으면 로봇이므로 저장하지 않는다.
  if (typeof body.website === 'string' && body.website.trim() !== '') return NextResponse.json({ ok: true });
  const parsed = parseAgencyLead(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const quota = consumeAgencyLeadQuota(extractClientIp(req.headers));
  if (!quota.allowed) return NextResponse.json({ error: publicLimitMessage(quota.reason) }, { status: 429 });
  const { lead } = parsed;
  try {
    const { error } = await createAdminClient().from('ebook_leads').insert({
      hospital_name: lead.company, email: lead.email, source: `${AGENCY_SOURCE}:${lead.count}`, marketing_consent: false,
    });
    if (error) return serverError('대행사 문의', error);
    // 알림이 실패해도 문의는 저장돼 있다. 기록만 남기고 접수로 답한다.
    if ((await sendTelegram(agencyLeadNotice(lead))) === 'failed') console.error('[agency-lead] 알림을 보내지 못했습니다.');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError('대행사 문의', error);
  }
}
