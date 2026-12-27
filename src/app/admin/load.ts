import type { SupabaseClient } from '@supabase/supabase-js';
import { buildAdminOverview, type AdminBillingKey, type AdminOverview, type AdminPayment, type AdminProfile } from '@/content/lib/adcheck/admin-view';
import { CLINIC_LEAD_SOURCE } from '@/content/lib/adcheck/clinic-lead';
import type { PostRow, SourceRow } from '@/content/lib/adcheck/store';
import { isAdmin } from '@/hr/lib/admin';

const PAGE = 1000;
const MAX_PAGES = 30;
const LEADS_SHOWN = 20;

export interface FreeCheck {
  readonly id: string;
  readonly clinic: string;
  readonly region: string;
  readonly specialty: string;
  readonly phone: string;
  readonly at: string;
}

export interface AdminData {
  readonly overview: AdminOverview;
  readonly freeChecks: readonly FreeCheck[];
  readonly freeCheckTotal: number;
}

/** 한 번에 1,000줄까지만 오므로 끝까지 이어 읽는다. 조용히 잘리면 회원 수와 결제액이 틀린다. */
async function all<T>(db: SupabaseClient, table: string, columns: string, order = 'id'): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await db.from(table).select(columns).order(order).range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw new Error(`${table} 조회 실패: ${error.message}`);
    rows.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) return rows;
  }
  throw new Error(`${table} 이 ${PAGE * MAX_PAGES}줄을 넘었습니다. 집계 방식을 바꿔야 합니다.`);
}

export async function loadAdminData(db: SupabaseClient, now: number = Date.now()): Promise<AdminData> {
  const [profiles, payments, keys, sources, posts, leads] = await Promise.all([
    all<AdminProfile>(db, 'profiles', 'id,email,full_name,phone,position,hospital_name,hospital_type,hospital_address,plan,plan_expires_at,created_at'),
    all<AdminPayment>(db, 'payments', 'id,user_id,plan,amount,status,created_at,paid_at'),
    all<AdminBillingKey>(db, 'billing_keys', 'user_id,status,next_billing_at,failure_count,created_at'),
    all<SourceRow>(db, 'adcheck_sources', 'id,user_id,kind,address,last_listed_at,last_error'),
    all<PostRow>(db, 'adcheck_posts', 'id,source_id,user_id,url,title,published_at,status,findings,dismissed,truncated,due,checked_at,error'),
    db.from('clinic_diagnosis_leads').select('id,clinic_name,region,specialty,phone,created_at', { count: 'exact' })
      .eq('source', CLINIC_LEAD_SOURCE).eq('is_bot', false).eq('is_internal', false)
      .order('created_at', { ascending: false }).limit(LEADS_SHOWN),
  ]);
  if (leads.error) throw new Error(`무료 검수 기록 조회 실패: ${leads.error.message}`);
  return {
    overview: buildAdminOverview({ profiles, payments, keys, sources, posts, isAdmin, now }),
    freeChecks: (leads.data ?? []).map((r) => ({
      id: String(r.id), clinic: r.clinic_name ?? '', region: r.region ?? '', specialty: r.specialty ?? '', phone: r.phone ?? '', at: r.created_at,
    })),
    freeCheckTotal: leads.count ?? 0,
  };
}
