import type { Metadata } from 'next';
import Link from 'next/link';
import s from '@/components/adcheck/adcheck.module.css';
import MemberShell from '@/components/member/MemberShell';
import m from '@/components/member/member.module.css';

export const metadata: Metadata = { title: '결제 완료', robots: { index: false, follow: false } };

export default function PaymentSuccessPage({ searchParams }: { searchParams: { paymentId?: string } }) {
  return (
    <MemberShell page="subscription">
      <div className={m.end}>
        <h1 className={s.title}>결제가 끝났습니다</h1>
        <p>이제 병원 블로그와 홈페이지 주소를 등록해 주세요. 등록하시면 올라가 있는 글부터 검사하고, 그다음부터는 매일 아침 새 글을 확인합니다.</p>
        <p>요금은 한 달마다 자동으로 결제되고, 결제 7일 전에 이메일로 미리 알려 드립니다. 해지는 구독과 결제 화면에서 언제든 하실 수 있습니다.</p>
        <div className={m.acts}><Link href="/check" className={s.btn}>우리 병원 주소 등록하기</Link></div>
        {searchParams.paymentId && <p className={s.date}>결제 번호 {searchParams.paymentId}</p>}
      </div>
    </MemberShell>
  );
}
