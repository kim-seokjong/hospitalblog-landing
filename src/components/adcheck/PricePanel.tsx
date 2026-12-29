'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/dev/lib/supabase/client';
import AuthModal from '@/hr/components/AuthModal';
import BillingButton from '@/payment/components/BillingButton';
import { PLANS } from '@/payment/lib/plans';
import s from './adcheck.module.css';

const plan = PLANS.adcheck;

/** 요금 화면의 결제 칸. 로그인하지 않았으면 가입부터 받는다. */
export default function PricePanel() {
  const supabase = useMemo(() => createClient(), []);
  const [signedIn, setSignedIn] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [needAgree, setNeedAgree] = useState(false);
  const [clinic, setClinic] = useState('');
  const agreeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setClinic(new URLSearchParams(window.location.search).get('clinic')?.trim().slice(0, 60) ?? '');
  }, []);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setSignedIn(data.user !== null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(session?.user != null));
    return () => subscription.unsubscribe();
  }, [supabase]);

  const requestAgreement = () => {
    setNeedAgree(!agreed);
    if (!agreed) agreeRef.current?.focus();
    return agreed;
  };

  return (
    <>
      <section className={`${s.b} ${s.price} ${s.pricePage}`}>
        <div className={`${s.w} ${s.two}`}>
          <div>
            <h1>병원 요금은 하나입니다</h1>
            <div className={s.won} style={{ marginTop: 24 }}>{plan.price.toLocaleString('ko-KR')}<small>원 / 월</small></div>
            <p>부가세 포함 금액입니다. 매달 같은 날 자동으로 결제되고, 언제든 해지할 수 있습니다. 결제 7일 전에 메일로 먼저 알려드립니다.</p>
            <label className={s.agree}>
              <input
                ref={agreeRef} type="checkbox" checked={agreed} aria-describedby="agree-error"
                onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setNeedAgree(false); }}
              />
              <span>
                매월 {plan.price.toLocaleString('ko-KR')}원 자동결제와 <Link href="/terms" target="_blank">이용약관</Link>, <Link href="/refund" target="_blank">환불·해지정책</Link>, <Link href="/privacy" target="_blank">개인정보처리방침</Link>에 동의합니다. (필수)
              </span>
            </label>
            <p id="agree-error" className={s.err} role="alert" style={{ marginTop: 10 }}>{needAgree ? '결제하시려면 먼저 동의해 주세요.' : ''}</p>
            <div style={{ maxWidth: 360, marginTop: 16 }}>
              {signedIn ? (
                <BillingButton plan="adcheck" label="카드 등록하고 시작하기" requestAgreement={requestAgreement} className="bg-[#24366f] text-white text-lg !py-4 !rounded-[3px]" />
              ) : (
                <button type="button" className={s.btn} style={{ marginTop: 0 }} onClick={() => setShowAuth(true)}>우리 병원 등록하기</button>
              )}
            </div>
            <p className={s.source}>병원 여러 곳을 맡고 계신 대행사는 <Link href="/agency">대행사 이용 안내</Link>를 봐 주세요.</p>
          </div>
          <ul>{plan.features.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      </section>
      {showAuth && (
        <AuthModal initialMode="signup" initialHospitalName={clinic} onClose={() => setShowAuth(false)} onSuccess={() => { setShowAuth(false); setSignedIn(true); }} />
      )}
    </>
  );
}
