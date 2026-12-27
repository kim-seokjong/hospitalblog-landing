import type { Metadata } from 'next';
import MemberCheck from '@/components/adcheck/MemberCheck';
import { createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '우리 병원 글 점검', robots: { index: false, follow: false } };

export default async function CheckPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  return <MemberCheck initialAdmin={isAdmin(user?.email)} />;
}
