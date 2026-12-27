import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AdminDashboard from '@/components/admin/AdminDashboard';
import { aggregateFunnelStats } from '@/content/lib/funnel-admin-stats';
import { fetchFunnelStatRows } from '@/dev/lib/funnel-admin-server';
import { createAdminClient, createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';
import { loadAdminData } from './load';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const metadata: Metadata = { title: '관리자', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isAdmin(user.email)) redirect('/');

  const [data, funnel] = await Promise.all([loadAdminData(createAdminClient()), fetchFunnelStatRows()]);
  return <AdminDashboard data={data} funnel={{ stats: aggregateFunnelStats(funnel.rows), complete: funnel.ok && !funnel.truncated }} />;
}
