import Link from 'next/link';
import type { ReactNode } from 'react';
import s from './adcheck.module.css';

export function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className={s.head}>
      <div className={s.w}>
        <Link href="/" className={s.logo} aria-label="닥터포스트 첫 화면">닥터포스트</Link>
        <nav className={s.nav} aria-label="주 메뉴">{children}</nav>
      </div>
    </header>
  );
}

export function Notice() {
  return (
    <div className={`${s.w} ${s.note}`}>
      닥터포스트의 검사는 참고용입니다. 의료광고 심의나 법률 판단을 대신하지 않으며, 그림 속 글자는 검사하지 못할 수 있습니다.
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className={s.foot}>
      <div className={s.w}>
        <p>광고진정성, 대표 김석종, 사업자등록번호 570-60-00560, 통신판매업 신고번호 제2026-대구수성구-0497호</p>
        <p>대구광역시 수성구 청호로422 2층, 전화 010-2558-1115, 이메일 terro6936@naver.com</p>
        <p style={{ marginTop: 12 }}>
          <Link href="/terms">이용약관</Link>
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/refund">환불·해지정책</Link>
          <Link href="/cases">의료광고 처벌 사례</Link>
          <Link href="/agency">대행사 이용 안내</Link>
          <Link href="/clinic-check">병원 온라인 노출 진단</Link>
        </p>
      </div>
    </footer>
  );
}
