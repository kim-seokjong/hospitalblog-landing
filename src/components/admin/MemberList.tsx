'use client';

import { useMemo, useState } from 'react';
import type { AdminMember, MemberState } from '@/content/lib/adcheck/admin-view';
import s from '@/components/adcheck/adcheck.module.css';
import { koDate, paymentStatus, won } from '@/components/member/format';
import m from '@/components/member/member.module.css';

const STATE: Readonly<Record<MemberState, { readonly label: string; readonly tone: string }>> = {
  paying: { label: '구독 중', tone: m.paying },
  unpaid: { label: '결제 안 됨', tone: m.unpaid },
  ending: { label: '해지, 기간 남음', tone: '' },
  ended: { label: '이용 끝남', tone: m.quiet },
  joined: { label: '가입만 함', tone: m.quiet },
  admin: { label: '관리자', tone: m.quiet },
};
const KIND = { naver_blog: '블로그', website: '홈페이지' } as const;

function Detail({ member }: { member: AdminMember }) {
  const rows: readonly (readonly [string, string])[] = [
    ['이메일', member.email], ['연락처', member.phone], ['담당자', member.person], ['진료과', member.kind], ['주소', member.address],
    ['가입한 날', koDate(member.joinedAt)],
    ['상품', member.product ? `${member.product}, ${koDate(member.until)}까지` : ''],
    ['다음 결제일', koDate(member.nextBillingAt)],
    ...member.sources.map((x) => [KIND[x.kind], `${x.address}${x.failed ? ' (마지막 확인 때 열리지 않음)' : ''}`] as const),
    ['마지막 점검', koDate(member.lastCheckedAt)],
  ];
  return (
    <div className={m.open}>
      <dl className={m.facts}>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '없음'}</dd></div>)}</dl>
      {member.payments.length > 0 && (
        <>
          <h3>결제 내역</h3>
          <div className={m.scroll}><table><tbody>
            {member.payments.map((p) => <tr key={p.id}><td>{koDate(p.at)}</td><td>{p.product}</td><td className={m.num}>{won(p.amount)}</td><td>{paymentStatus(p.status)}</td></tr>)}
          </tbody></table></div>
        </>
      )}
    </div>
  );
}

export default function MemberList({ members }: { members: readonly AdminMember[] }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<MemberState | ''>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((x) => (!state || x.state === state)
      && (!q || [x.hospital, x.person, x.phone, x.email, x.address, ...x.sources.map((y) => y.address)].join(' ').toLowerCase().includes(q)));
  }, [members, query, state]);

  return (
    <section className={s.panel}>
      <div className={s.h}><h2 className={m.head2}>회원</h2><span aria-live="polite">{shown.length}명</span></div>
      <div className={m.tools}>
        <input className={s.field} type="search" aria-label="회원 찾기" placeholder="병원, 담당자, 연락처, 이메일로 찾기" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={s.field} aria-label="구독 상태" value={state} onChange={(e) => setState(e.target.value as MemberState | '')}>
          <option value="">구독 상태 전체</option>
          {(Object.keys(STATE) as MemberState[]).map((k) => <option key={k} value={k}>{STATE[k].label}</option>)}
        </select>
      </div>
      {shown.length === 0 && <div className={s.c}><p>찾는 회원이 없습니다.</p></div>}
      {shown.map((x) => {
        const open = openId === x.id;
        const until = x.state === 'unpaid' ? `${koDate(x.nextBillingAt)} 결제 예정이었음` : x.state === 'paying' ? `다음 결제 ${koDate(x.nextBillingAt)}` : x.state === 'ending' || x.state === 'ended' ? `${koDate(x.until)}까지` : `${koDate(x.joinedAt)} 가입`;
        return (
          <div key={x.id} className={m.member}>
            <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : x.id)}>
              <span><b>{x.hospital}</b><span>{[x.kind, x.person].filter(Boolean).join(', ')}</span></span>
              <span>{x.phone || x.email}<br /><span>{until}</span></span>
              <span className={`${m.state} ${STATE[x.state].tone}`}>{STATE[x.state].label}</span>
              <span><span>{x.sources.length === 0 ? '검사할 주소 등록 전' : `읽은 글 ${x.read}편, 고칠 글 ${x.toFix}편`}</span></span>
            </button>
            {open && <Detail member={x} />}
          </div>
        );
      })}
    </section>
  );
}
