import type { Metadata } from 'next';
import Link from 'next/link';
import s from '@/components/adcheck/adcheck.module.css';
import MemberShell from '@/components/member/MemberShell';
import m from '@/components/member/member.module.css';

export const metadata: Metadata = { title: '결제 실패', robots: { index: false, follow: false } };

export default function PaymentFailPage({ searchParams }: { searchParams: { message?: string } }) {
  return (
    <MemberShell page="subscription">
      <div className={m.end}>
        <h1 className={s.title}>결제가 되지 않았습니다</h1>
        <p>{searchParams.message || '결제를 처리하는 중에 문제가 생겼습니다.'}</p>
        <p>다시 하셔도 되지 않으면 010-2558-1115로 연락해 주세요.</p>
        <div className={m.acts}><Link href="/pricing" className={s.btn}>다시 결제하기</Link></div>
      </div>
    </MemberShell>
  );
}
