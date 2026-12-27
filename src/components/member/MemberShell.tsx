import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/adcheck/Chrome';
import s from '@/components/adcheck/adcheck.module.css';
import { fontVars } from '@/components/adcheck/fonts';
import LogoutButton from './LogoutButton';
import m from './member.module.css';

export type MemberPage = 'check' | 'clinic' | 'subscription' | 'admin';

const PAGES: readonly { readonly id: MemberPage; readonly href: string; readonly label: string }[] = [
  { id: 'check', href: '/check', label: '글 점검' },
  { id: 'clinic', href: '/mypage', label: '병원 정보' },
  { id: 'subscription', href: '/app/subscription', label: '구독과 결제' },
];
const ADMIN_PAGE = { id: 'admin', href: '/admin', label: '관리자' } as const;

/** 로그인한 회원이 쓰는 화면의 틀. 어느 화면에서나 같은 메뉴가 같은 자리에 있다. */
export default function MemberShell({ page, admin = false, signedIn = true, children }: {
  page: MemberPage; admin?: boolean; signedIn?: boolean; children: ReactNode;
}) {
  return (
    <div className={`${s.page} ${fontVars}`}>
      <header className={m.bar}>
        <div className={`${s.w} ${m.top}`}>
          <Link href="/" className={s.logo} aria-label="닥터포스트 첫 화면">닥터포스트</Link>
          {signedIn && <LogoutButton />}
        </div>
        <nav className={`${s.w} ${m.menu}`} aria-label="회원 메뉴">
          {[...PAGES, ...(admin ? [ADMIN_PAGE] : [])].map((p) => (
            <Link key={p.id} href={p.href} aria-current={p.id === page ? 'page' : undefined}>{p.label}</Link>
          ))}
        </nav>
      </header>
      <main className={s.main}><div className={s.w}>{children}</div></main>
      <SiteFooter />
    </div>
  );
}
