import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';

export const dynamic = 'force-dynamic';

/** 지금 로그인한 사람에게 관리자 메뉴를 보일지만 알려 준다. 권한 검사는 /admin 이 따로 한다. */
export async function GET(): Promise<NextResponse> {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  return NextResponse.json({ admin: isAdmin(user?.email) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
