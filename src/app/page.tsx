'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome';
import HomeTool from '@/components/adcheck/HomeTool';
import s from '@/components/adcheck/adcheck.module.css';
import { trackFunnel } from '@/dev/lib/funnel';
import JsonLd from '@/dev/lib/seo/JsonLd';
import { HOME_FAQS } from '@/dev/lib/seo/homeFaq';
import { buildFaqPageJsonLd, buildOrganizationJsonLd, buildSoftwareApplicationJsonLd } from '@/dev/lib/seo/schemas';
import { createClient } from '@/dev/lib/supabase/client';
import AuthModal from '@/hr/components/AuthModal';
import { PLANS } from '@/payment/lib/plans';

const KINDS = [
  ['결과를 보장하는 말', '100% 성공, 완치, 반드시 낫는'],
  ['부작용이 없다는 말', '부작용이 없는 시술, 완전히 안전한'],
  ['환자 후기와 경험담', '실제 치료 후기, 환자 후기 모음'],
  ['최고, 최초 같은 말', '국내 최고, 유일한, 1위'],
  ['다른 병원과 비교', '다른 병원보다, 타 병원 대비'],
] as const;

/** 영업 링크(?clinic=병원명)를 읽는다. useSearchParams 는 Suspense 안에서만 쓸 수 있다. */
function ClinicParamReader({ onClinic }: { onClinic: (name: string) => void }) {
  const name = useSearchParams().get('clinic')?.trim() ?? '';
  useEffect(() => {
    if (name) onClinic(name);
  }, [name, onClinic]);
  return null;
}

export default function LandingPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [clinicName, setClinicName] = useState('');
  const [clinicOpened, setClinicOpened] = useState(false);

  useEffect(() => {
    trackFunnel('landing_view');
  }, []);

  useEffect(() => {
    const apply = (next: User | null) => {
      setUser(next);
      setAuthChecked(true);
    };
    void supabase.auth.getUser().then(({ data }) => apply(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => apply(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    if (!authChecked || clinicOpened || !clinicName || user) return;
    setAuthMode('signup');
    setClinicOpened(true);
  }, [authChecked, clinicOpened, clinicName, user]);

  return (
    <>
      <JsonLd data={buildFaqPageJsonLd(HOME_FAQS)} />
      <JsonLd data={buildOrganizationJsonLd()} />
      <JsonLd data={buildSoftwareApplicationJsonLd()} />
      <Suspense fallback={null}>
        <ClinicParamReader onClinic={setClinicName} />
      </Suspense>
      {authMode && (
        <AuthModal
          initialMode={authMode}
          initialHospitalName={clinicName}
          onClose={() => setAuthMode(null)}
          onSuccess={(completed) => {
            setAuthMode(null);
            router.push(completed === 'signup' ? '/pricing' : '/check');
          }}
        />
      )}
      <div className={s.page}>
        <SiteHeader>
          <a href="#watch">새 글 지켜보기</a>
          <a href="#price">요금</a>
          {user
            ? <Link className={s.btn} href="/check">우리 병원 글 보기</Link>
            : <button type="button" className={s.link} onClick={() => setAuthMode('login')}>로그인</button>}
          {!user && <a className={`${s.btn} ${s.wide}`} href="#tool">내 글 검사하기</a>}
        </SiteHeader>
        <main>
          <div className={s.hero}>
            <div className={s.w}>
              <h1>병원 글, 어느 문장이 걸리는지<br />고칠 문장까지 알려드립니다</h1>
              <p className={s.lead}>올리기 전 글은 붙여넣고, 이미 올린 글은 블로그 주소만 넣으세요. 의료광고에서 문제가 되기 쉬운 문장을 찾아 바꿔 쓸 문장을 드립니다.</p>
              <HomeTool />
            </div>
          </div>
          <section className={s.b} id="watch">
            <div className={`${s.w} ${s.two}`}>
              <div>
                <h2>한 번 등록하면<br />새 글은 저희가<br />먼저 읽습니다</h2>
                <p>직원이 올린 글, 대행사가 올린 글을 원장님이 매번 읽기는 어렵습니다. 매일 아침 새 글이 있는지 보고, 고칠 문장이 있을 때만 메일로 알려드립니다.</p>
                <p>매달 무엇을 찾았고 무엇을 고쳤는지 기록도 남깁니다.</p>
              </div>
              <div className={s.msg}>
                <div className={s.c}><div className={s.d}>새 글 알림 예시</div><b>고칠 문장이 있는 글이 1편 있습니다</b><br />「부작용이 없는 시술이라」는 단정하는 말이라 바꾸시는 것이 좋습니다. 고친 문장을 준비해 두었습니다.</div>
                <div className={s.c}><div className={s.d}>한 달 기록 예시</div><b>글 12편을 읽었습니다</b><br />고칠 문장 5곳을 찾았고 4곳이 고쳐졌습니다. 1곳은 아직 그대로입니다.</div>
              </div>
            </div>
          </section>
          <section className={s.b} style={{ paddingTop: 0 }}>
            <div className={s.w}>
              <h2>이런 문장을 찾습니다</h2>
              <table><tbody>{KINDS.map(([kind, examples]) => <tr key={kind}><th scope="row">{kind}</th><td>{examples}</td></tr>)}</tbody></table>
            </div>
          </section>
          <section className={`${s.b} ${s.price}`} id="price">
            <div className={`${s.w} ${s.two}`}>
              <div>
                <h2>요금은 하나입니다</h2>
                <div className={s.won} style={{ marginTop: 24 }}>{PLANS.adcheck.price.toLocaleString('ko-KR')}<small>원 / 월</small></div>
                <p>부가세 포함 금액입니다. 매달 자동으로 결제되고, 언제든 해지할 수 있습니다.</p>
                <Link className={s.btn} href="/pricing">우리 병원 등록하기</Link>
              </div>
              <ul>
                <li>글 붙여넣어 검사하기</li>
                <li>이미 올린 블로그와 홈페이지 글 검사</li>
                <li>바꿔 쓸 문장</li>
                <li>새 글이 올라오면 검사하고 알림</li>
                <li>매달 점검 기록</li>
              </ul>
            </div>
          </section>
          <section className={s.b} style={{ paddingBottom: 30 }}>
            <div className={s.w}>
              <h2>자주 묻는 질문</h2>
              <dl className={s.faq}>{HOME_FAQS.map((f) => <div key={f.question}><dt>{f.question}</dt><dd>{f.answer}</dd></div>)}</dl>
            </div>
          </section>
          <Notice />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}
