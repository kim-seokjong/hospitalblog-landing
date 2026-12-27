import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import SubscriptionView from '@/components/member/SubscriptionView';
import { createServerSupabaseClient } from '@/dev/lib/supabase/server';
import { isAdmin } from '@/hr/lib/admin';
import { getActiveBillingKey, getProfile, getUserPayments } from '@/payment/lib/repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '구독과 결제', robots: { index: false, follow: false } };

export default async function SubscriptionPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/check');

  const [profile, billingKey, payments] = await Promise.all([
    getProfile(user.id), getActiveBillingKey(user.id), getUserPayments(user.id),
  ]);
  return <SubscriptionView admin={isAdmin(user.email)} profile={profile} billingKey={billingKey} payments={payments} />;
}
