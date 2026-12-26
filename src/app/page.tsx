'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome';
import ClinicCheck from '@/components/adcheck/ClinicCheck';
import PasteCheck from '@/components/adcheck/PasteCheck';
import s from '@/components/adcheck/adcheck.module.css';
import { trackFunnel } from '@/dev/lib/funnel';
import JsonLd from '@/dev/lib/seo/JsonLd';
import { HOME_FAQS } from '@/dev/lib/seo/homeFaq';
import { buildFaqPageJsonLd, buildOrganizationJsonLd, buildSoftwareApplicationJsonLd } from '@/dev/lib/seo/schemas';
import { createClient } from '@/dev/lib/supabase/client';
import AuthModal from '@/hr/components/AuthModal';
import { PLANS } from '@/payment/lib/plans';

const GUEST_TEXT_MAX = 2_000;

/** 의료법 제56조 제2항 각 호와 흔한 예. */
const KINDS = [
  ['치료 후기와 경험담', '실제 치료 후기, 환자 후기 모음', '2호'],
  ['다른 병원과 견주는 말', '다른 병원보다, 타 병원 대비', '4호'],
  ['부작용이 없다는 말', '부작용이 없는 시술, 완전히 안전한', '7호'],
  ['부풀린 말, 결과를 약속하는 말', '국내 최고, 100% 성공, 완치', '8호'],
  ['비급여 진료비 할인', '오늘만 50%, 선착순 무료', '13호'],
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
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [clinicName, setClinicName] = useState('');

  useEffect(() => {
    trackFunnel('landing_view');
  }, []);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, [supabase]);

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
          <a href="#price">요금</a>
          {user
            ? <Link className={s.link} href="/check">우리 병원 글 보기</Link>
            : <button type="button" className={s.link} onClick={() => setAuthMode('login')}>로그인</button>}
        </SiteHeader>
        <main>
          <ClinicCheck initialName={clinicName} />
          <section className={s.b}>
            <div className={s.w}>
              <h2>연락은 글이 올라간 뒤에 옵니다</h2>
              <p className={s.para}>블로그 글 한 줄, 플레이스 소개글 한 줄도 의료광고로 볼 수 있습니다. 의료법 제56조를 어기면 1년 이하의 징역이나 1천만 원 이하의 벌금에 처할 수 있고, 광고를 멈추거나 바로잡으라는 명령을 받을 수도 있습니다. 대행사가 쓴 글이어도 병원 이름으로 나간 글입니다.</p>
              <table>
                <caption>특히 자주 나오는 말</caption>
                <tbody>{KINDS.map(([kind, examples, item]) => <tr key={kind}><th scope="row">{kind}</th><td>{examples}</td><td className={s.law}>제56조 2항 {item}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
          <section className={`${s.b} ${s.price}`} id="price">
            <div className={`${s.w} ${s.two}`}>
              <div>
                <h2>원장님이 매번<br />읽지 않으셔도 됩니다</h2>
                <p>블로그와 홈페이지를 등록해 두시면 매일 아침 새 글이 있는지 봅니다. 고칠 문장이 있으면 바꿔 쓸 문장과 함께 메일로 알려 드리고, 고쳐졌는지 다시 읽어 봅니다. 올리기 전 글도 미리 넣어 보실 수 있습니다.</p>
              </div>
              <div>
                <div className={s.won}>{PLANS.adcheck.price.toLocaleString('ko-KR')}<small>원 / 월</small></div>
                <p>부가세 포함입니다. 매달 자동으로 결제되고, 언제든 해지할 수 있습니다.</p>
                <Link className={s.btn} href="/pricing">우리 병원 등록하기</Link>
              </div>
            </div>
          </section>
          <section className={s.b} id="paste">
            <div className={s.w}>
              <h2>아직 올리지 않은 글이라면</h2>
              <p className={s.para}>붙여넣어 보세요. 올리기 전에 고치는 편이 가장 쉽습니다.</p>
              <div className={s.pane}>
                <PasteCheck maxChars={GUEST_TEXT_MAX} before={<p className={s.plain}>고칠 문장과 이유가 여기에 나옵니다. 붙여넣은 글은 저장하지 않습니다.</p>} />
              </div>
            </div>
          </section>
          <section className={s.b} style={{ paddingTop: 0, paddingBottom: 30 }}>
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
