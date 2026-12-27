'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { createClient } from '@/dev/lib/supabase/client';
import LogoutButton from '@/components/member/LogoutButton';
import AuthModal from '@/hr/components/AuthModal';
import s from './adcheck.module.css';
import { bodyFont } from './fonts';

/** 위쪽 메뉴의 로그인·회원가입. 로그인했으면 회원 화면 링크와 로그아웃으로 바뀐다. */
export default function AccountNav({ clinicName = '' }: { clinicName?: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [signedIn, setSignedIn] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup' | null>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setSignedIn(data.user !== null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(session?.user != null));
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!signedIn) { setAdmin(false); return; }
    let live = true;
    fetch('/api/auth/is-admin', { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((j: { admin?: boolean }) => { if (live) setAdmin(j.admin === true); })
      .catch((e: unknown) => console.error('[메뉴] 관리자 여부 확인 실패:', e));
    return () => { live = false; };
  }, [signedIn]);

  if (signedIn && !mode) return <>{admin && <Link className="keep" href="/admin">관리자</Link>}<Link className="keep" href="/check">{admin ? <><span className={s.wide}>우리 병원 </span>글 보기</> : '우리 병원 글 보기'}</Link><LogoutButton /></>;
  return (
    <>
      <button type="button" className={s.loginBtn} onClick={() => setMode('login')}>로그인</button>
      <button type="button" className={s.btn} onClick={() => setMode('signup')}>회원가입</button>
      {/* 머리글의 쌓임 순서에 갇히지 않게 화면 맨 바깥에 띄운다. */}
      {mode && createPortal(
        <div className={bodyFont}>
          <AuthModal
            initialMode={mode} initialHospitalName={clinicName} onClose={() => setMode(null)}
            onSuccess={(completed) => { setMode(null); router.push(completed === 'signup' ? '/pricing' : '/check'); }}
          />
        </div>, document.body)}
    </>
  );
}
