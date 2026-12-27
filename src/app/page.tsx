'use client';

export const dynamic = 'force-dynamic';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome';
import ClinicCheck from '@/components/adcheck/ClinicCheck';
import PasteCheck from '@/components/adcheck/PasteCheck';
import s from '@/components/adcheck/adcheck.module.css';
import { bodyFont, fontVars } from '@/components/adcheck/fonts';
import { trackFunnel } from '@/dev/lib/funnel';
import JsonLd from '@/dev/lib/seo/JsonLd';
import { HOME_FAQS } from '@/dev/lib/seo/homeFaq';
import { buildFaqPageJsonLd, buildOrganizationJsonLd, buildSoftwareApplicationJsonLd } from '@/dev/lib/seo/schemas';
import { createClient } from '@/dev/lib/supabase/client';
import AuthModal from '@/hr/components/AuthModal';
import { PLANS } from '@/payment/lib/plans';

const GUEST_TEXT_MAX = 2_000;

/** 보건복지부 2024년 3월 발표. 한 광고에 여러 개가 겹칠 수 있어 합이 366보다 크다. */
const KINDS = [
  ['치료 후기와 경험담', '183개'],
  ['비급여 진료비 할인', '135개'],
  ['거짓이거나 부풀린 말', '126개'],
] as const;
const SOURCES = [
  ['2024년 3월 11일 데일리팜', 'https://www.dailypharm.com/user/news/19044'],
  ['2022년 4월 18일 뉴시스', 'https://mobile.newsis.com/view/NISX20220418_0001837193'],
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
        <div className={bodyFont}>
          <AuthModal
            initialMode={authMode}
            initialHospitalName={clinicName}
            onClose={() => setAuthMode(null)}
            onSuccess={(completed) => {
              setAuthMode(null);
              router.push(completed === 'signup' ? '/pricing' : '/check');
            }}
          />
        </div>
      )}
      <div className={`${s.page} ${s.home} ${fontVars}`}>
        <SiteHeader>
          <a href="#price">요금</a>
          {user
            ? <Link className={s.link} href="/check">우리 병원 글 보기</Link>
            : <button type="button" className={s.link} onClick={() => setAuthMode('login')}>로그인</button>}
        </SiteHeader>
        <main>
          <ClinicCheck initialName={clinicName} />
          <section className={s.b}>
            <div className={`${s.w} ${s.two}`}>
              <h2>의료법 검수해서<br />걸리는 부분 잡아드립니다</h2>
              <div className={s.how}>
                <p>병원 이름을 넣으시면 네이버 플레이스에서 병원을 찾습니다. 플레이스에 등록된 홈페이지와 블로그로 들어가 지금 올라가 있는 글을 읽습니다.</p>
                <p>걸리는 문장과 이유, 의료법 몇 조인지까지 바로 보여 드립니다.</p>
              </div>
            </div>
          </section>
          <section className={s.staff}>
            <Image src="/adcheck-staff.jpg" alt="" width={1024} height={1536} sizes="(max-width: 820px) 100vw, 42vw" />
            <div>
              <h2>의료법에 걸리는 문장<br />다 알려드립니다</h2>
              <p className={s.para}>인터넷 의료광고 409건을 봤더니 366건이 문제였습니다. 보건복지부가 2023년 12월부터 두 달 동안 인터넷 의료광고를 살펴본 결과입니다. 복지부는 관할 보건소를 통해 행정처분과 형사고발을 하겠다고 밝혔습니다.</p>
              <p className={s.para}>2022년 단속에서는 걸린 286건 가운데 239건이 블로그였습니다. 직원이나 대행사가 쓴 글이어도 연락은 병원으로 옵니다.</p>
              <table>
                <caption>366건에서 많이 나온 문제</caption>
                <tbody>{KINDS.map(([kind, item]) => <tr key={kind}><th scope="row">{kind}</th><td className={s.found}>{item}</td></tr>)}</tbody>
              </table>
              <p className={s.source}>한 광고에 문제가 여러 개인 경우 각각 셌습니다. 출처 {SOURCES.map(([label, url], i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noopener noreferrer">{label}</a></span>)}</p>
            </div>
          </section>
          <Image className={s.morning} src="/adcheck-morning.jpg" alt="" width={1536} height={1024} sizes="100vw" />
          <section className={`${s.b} ${s.price}`} id="price">
            <div className={`${s.w} ${s.two}`}>
              <div>
                <h2>의료법 지적에서<br />이젠 걱정을 미루세요</h2>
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
            <div className={`${s.w} ${s.qa}`}>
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
