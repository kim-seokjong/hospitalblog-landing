import { isPaidPlanId, PLANS } from '../../../payment/lib/plans.ts';
import { kstDayKey } from '../blog-check-limits.ts';
import type { PostRow, SourceRow } from './store.ts';
import { toPostViews } from './view.ts';

export interface AdminProfile {
  readonly id: string;
  readonly email: string | null;
  readonly full_name: string | null;
  readonly phone: string | null;
  readonly position: string | null;
  readonly hospital_name: string | null;
  readonly hospital_type: string | null;
  readonly hospital_address: string | null;
  readonly plan: string | null;
  readonly plan_expires_at: string | null;
  readonly created_at: string;
}

export interface AdminPayment {
  readonly id: string;
  readonly user_id: string;
  readonly plan: string | null;
  readonly amount: number;
  readonly status: string;
  readonly created_at: string;
  readonly paid_at: string | null;
}

export interface AdminBillingKey {
  readonly user_id: string;
  readonly status: string;
  readonly next_billing_at: string | null;
  readonly failure_count: number | null;
  readonly created_at: string;
}

export interface AdminInput {
  readonly profiles: readonly AdminProfile[];
  readonly payments: readonly AdminPayment[];
  readonly keys: readonly AdminBillingKey[];
  readonly sources: readonly SourceRow[];
  readonly posts: readonly PostRow[];
  readonly isAdmin: (email: string | null) => boolean;
  readonly now: number;
}

/** admin=운영자, paying=자동 결제 중, ending=해지했지만 기간이 남음, unpaid=결제가 안 됨, ended=끝남, joined=가입만 함 */
export type MemberState = 'admin' | 'paying' | 'ending' | 'unpaid' | 'ended' | 'joined';

export interface AdminPaymentView {
  readonly id: string;
  readonly at: string;
  readonly hospital: string;
  readonly product: string;
  readonly amount: number;
  readonly status: string;
}

export interface AdminMember {
  readonly id: string;
  readonly hospital: string;
  readonly kind: string;
  readonly address: string;
  readonly person: string;
  readonly phone: string;
  readonly email: string;
  readonly joinedAt: string;
  readonly state: MemberState;
  readonly product: string | null;
  readonly until: string | null;
  readonly nextBillingAt: string | null;
  readonly sources: readonly { readonly kind: SourceRow['kind']; readonly address: string; readonly failed: boolean }[];
  readonly read: number;
  readonly toFix: number;
  readonly lastCheckedAt: string | null;
  readonly payments: readonly AdminPaymentView[];
}

export interface AdminOverview {
  readonly month: number;
  readonly revenue: number;
  readonly paying: number;
  readonly unpaid: number;
  readonly members: readonly AdminMember[];
  readonly joinedThisMonth: number;
  readonly totalMembers: number;
  readonly recentPayments: readonly AdminPaymentView[];
}

const monthOf = (iso: string): string => kstDayKey(Date.parse(iso)).slice(0, 7);

function groupBy<T>(rows: readonly T[], key: (row: T) => string): ReadonlyMap<string, readonly T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(key(row));
    if (list) list.push(row);
    else map.set(key(row), [row]);
  }
  return map;
}

/** 예전 글쓰기 요금제는 이름 뒤에 표시해 지금 상품과 섞이지 않게 한다. */
function productName(plan: string | null): string | null {
  if (!isPaidPlanId(plan)) return null;
  return plan === 'adcheck' ? PLANS.adcheck.name : `${PLANS[plan].name} (예전 글쓰기 상품)`;
}

function stateOf(profile: AdminProfile, key: AdminBillingKey | undefined, admin: boolean, now: number): MemberState {
  if (admin) return 'admin';
  const alive = isPaidPlanId(profile.plan) && !!profile.plan_expires_at && Date.parse(profile.plan_expires_at) > now;
  const auto = key?.status === 'ACTIVE';
  if (auto && (!alive || (key.failure_count ?? 0) > 0)) return 'unpaid';
  if (alive) return auto ? 'paying' : 'ending';
  return isPaidPlanId(profile.plan) ? 'ended' : 'joined';
}

export function buildAdminOverview(input: AdminInput): AdminOverview {
  const { profiles, isAdmin, now } = input;
  const adminIds = new Set(profiles.filter((p) => isAdmin(p.email)).map((p) => p.id));
  const hospitalOf = new Map(profiles.map((p) => [p.id, p.hospital_name || '병원 이름 없음']));
  const toView = (p: AdminPayment): AdminPaymentView => ({
    id: p.id, at: p.paid_at ?? p.created_at, hospital: hospitalOf.get(p.user_id) ?? '탈퇴한 회원',
    product: productName(p.plan) ?? (p.plan || '알 수 없음'), amount: p.amount, status: p.status,
  });
  const newest = (a: AdminPaymentView, b: AdminPaymentView) => Date.parse(b.at) - Date.parse(a.at);

  const payments = groupBy(input.payments, (p) => p.user_id);
  const sources = groupBy(input.sources, (s) => s.user_id);
  const posts = groupBy(input.posts, (p) => p.user_id);
  const keys = groupBy(input.keys, (k) => k.user_id);

  const members = profiles.map((p): AdminMember => {
    const own = [...(keys.get(p.id) ?? [])].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const key = own.find((k) => k.status === 'ACTIVE') ?? own[0];
    const mySources = sources.get(p.id) ?? [];
    // 회원이 자기 화면에서 보는 숫자와 같아야 하므로 같은 계산을 쓴다.
    const views = toPostViews(posts.get(p.id) ?? [], mySources);
    const checked = views.flatMap((v) => (v.checkedAt ? [v.checkedAt] : [])).sort();
    return {
      id: p.id,
      hospital: hospitalOf.get(p.id) ?? '',
      kind: p.hospital_type ?? '',
      address: p.hospital_address ?? '',
      person: [p.full_name, p.position].filter(Boolean).join(' '),
      phone: p.phone ?? '',
      email: p.email ?? '',
      joinedAt: p.created_at,
      state: stateOf(p, key, adminIds.has(p.id), now),
      product: productName(p.plan),
      until: isPaidPlanId(p.plan) ? p.plan_expires_at : null,
      nextBillingAt: key?.status === 'ACTIVE' ? key.next_billing_at : null,
      sources: mySources.map((s) => ({ kind: s.kind, address: s.address, failed: s.last_error !== null })),
      read: checked.length,
      toFix: views.filter((v) => v.level !== null).length,
      lastCheckedAt: checked[checked.length - 1] ?? null,
      payments: (payments.get(p.id) ?? []).map(toView).sort(newest),
    };
  }).sort((a, b) => Date.parse(b.joinedAt) - Date.parse(a.joinedAt));

  const customers = members.filter((m) => m.state !== 'admin');
  const thisMonth = kstDayKey(now).slice(0, 7);
  const paid = input.payments.filter((p) => p.status === 'PAID' && p.amount > 0);
  return {
    month: Number(thisMonth.slice(5)),
    revenue: paid.filter((p) => monthOf(p.paid_at ?? p.created_at) === thisMonth).reduce((n, p) => n + p.amount, 0),
    paying: customers.filter((m) => m.state === 'paying').length,
    unpaid: customers.filter((m) => m.state === 'unpaid').length,
    members,
    joinedThisMonth: customers.filter((m) => monthOf(m.joinedAt) === thisMonth).length,
    totalMembers: customers.length,
    recentPayments: input.payments.filter((p) => p.amount > 0).map(toView).sort(newest).slice(0, 10),
  };
}
