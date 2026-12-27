import type { AdminData } from '@/app/admin/load';
import s from '@/components/adcheck/adcheck.module.css';
import MemberShell from '@/components/member/MemberShell';
import { koDate, paymentStatus, won } from '@/components/member/format';
import m from '@/components/member/member.module.css';
import type { FunnelStats } from '@/content/lib/funnel-admin-stats';
import type { FunnelEvent } from '@/content/lib/funnel-events';
import MemberList from './MemberList';
import NoticeForm from './NoticeForm';

const FLOW: readonly { readonly stage: FunnelEvent; readonly label: string }[] = [
  { stage: 'landing_view', label: '사이트 방문' },
  { stage: 'pricing_view', label: '요금 확인' },
  { stage: 'signup_start', label: '가입 시작' },
  { stage: 'signup_complete', label: '가입 완료' },
  { stage: 'payment_success', label: '결제' },
];

export default function AdminDashboard({ data, funnel }: { data: AdminData; funnel: { stats: FunnelStats; complete: boolean } }) {
  const { overview, freeChecks, freeCheckTotal } = data;
  const flow = FLOW.map((f) => ({ ...f, count: funnel.stats.weekly.find((w) => w.stage === f.stage)?.count ?? 0 }));
  const top = Math.max(1, ...flow.map((f) => f.count));
  return (
    <MemberShell page="admin" admin>
      <h1 className={s.title}>회원 관리</h1>
      <div className={m.sum}>
        <div><strong>{won(overview.revenue)}</strong>{overview.month}월에 결제된 금액</div>
        <div><strong>{overview.paying}곳</strong>{overview.unpaid > 0 ? `구독 중, 결제 안 된 곳 ${overview.unpaid}` : '구독 중인 병원'}</div>
        <div><strong>{overview.totalMembers}곳</strong>가입한 병원, 이번 달 {overview.joinedThisMonth}</div>
        <div><strong>{freeCheckTotal}곳</strong>무료 검수를 받은 병원</div>
      </div>

      <MemberList members={overview.members} />

      <div className={m.pair}>
        <section className={s.panel}>
          <div className={s.h}><h2 className={m.head2}>최근 7일 방문과 가입</h2><span>오늘 방문 {funnel.stats.todayVisitors}명</span></div>
          <div className={s.c}>
            <ol className={m.flow}>
              {flow.map((f) => <li key={f.stage}><span>{f.label}</span><i style={{ width: `${(f.count / top) * 100}%` }} /><b>{f.count}명</b></li>)}
            </ol>
            {!funnel.complete && <p className={s.err}>방문 기록을 일부만 읽었습니다. 실제보다 적게 나올 수 있습니다.</p>}
          </div>
        </section>
        <section className={s.panel}>
          <div className={s.h}><h2 className={m.head2}>최근 결제</h2></div>
          <div className={s.c}>
            {overview.recentPayments.length === 0 ? <p>아직 결제가 없습니다.</p> : (
              <div className={m.scroll}><table>
                <thead><tr><th>날짜</th><th>병원</th><th className={m.num}>금액</th><th>상태</th></tr></thead>
                <tbody>{overview.recentPayments.map((p) => (
                  <tr key={p.id}><td>{koDate(p.at)}</td><td>{p.hospital}</td><td className={m.num}>{won(p.amount)}</td><td>{paymentStatus(p.status)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </section>
      </div>

      <section className={s.panel}>
        <div className={s.h}><h2 className={m.head2}>첫 화면에서 무료 검수를 받은 병원</h2><span>{freeCheckTotal > freeChecks.length ? `최근 ${freeChecks.length}곳` : ''}</span></div>
        <div className={s.c}>
          {freeChecks.length === 0 ? <p>아직 없습니다. 원장이 첫 화면에서 병원 이름으로 검수를 받으면 여기에 나옵니다.</p> : (
            <div className={m.scroll}><table>
              <thead><tr><th>날짜</th><th>병원</th><th>진료과</th><th>지역</th><th>병원 전화</th></tr></thead>
              <tbody>{freeChecks.map((f) => <tr key={f.id}><td>{koDate(f.at)}</td><td>{f.clinic}</td><td>{f.specialty}</td><td>{f.region}</td><td>{f.phone}</td></tr>)}</tbody>
            </table></div>
          )}
        </div>
      </section>

      <NoticeForm members={overview.members.filter((x) => x.state !== 'admin').map(({ id, hospital, email }) => ({ id, hospital, email }))} />
    </MemberShell>
  );
}
