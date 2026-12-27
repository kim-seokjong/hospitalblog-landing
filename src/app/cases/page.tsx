import type { Metadata } from 'next';
import Link from 'next/link';
import AccountNav from '@/components/adcheck/AccountNav';
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome';
import s from '@/components/adcheck/adcheck.module.css';
import { fontVars } from '@/components/adcheck/fonts';
import { PENALTY_CASES, PENALTY_LAWS, PENALTY_RULES } from '@/content/lib/adcheck/cases';

export const metadata: Metadata = {
  title: '의료광고 처벌 사례',
  description: '병원 블로그 글, 체험단 후기, 홈페이지 사진 때문에 원장님들이 벌금과 과징금을 낸 실제 사건과 지금 시행 중인 처분 기준을 정리했습니다.',
};

export default function CasesPage() {
  return (
    <div className={`${s.page} ${fontVars}`}>
      <SiteHeader><Link href="/pricing">요금</Link><AccountNav /></SiteHeader>
      <main>
        <section className={s.casesTop}>
          <div className={s.w}>
            <h1>글은 직원과 업체가 올렸는데<br />벌금은 원장님도 냈습니다</h1>
            <p className={s.lead}>실제로 처벌받은 다섯 건을 모았습니다. 네 건은 직원이나 업체에 맡긴 광고였고, 한 건은 의사가 환자 가족인 척 직접 쓴 후기였습니다.</p>
          </div>
        </section>
        <div className={s.w}>
          {PENALTY_CASES.map((c) => (
            <article key={c.id} className={s.case}>
              <p className={s.sum}><strong>{c.harm}</strong>{c.also}</p>
              <div>
                <h2>{c.title}</h2>
                {c.body.map((text) => <p key={text} className={s.para}>{text}</p>)}
                <p className={s.lookAt}><b>우리 병원에서 볼 것</b>{c.look}</p>
                <p className={s.source}><a href={c.source.url} target="_blank" rel="noopener noreferrer">{c.source.label}</a></p>
              </div>
            </article>
          ))}
          <p className={s.source}>보도된 때의 판결이며, 그 뒤 항소 결과는 담지 않았습니다.</p>
        </div>
        <section className={s.b}>
          <div className={`${s.w} ${s.two}`}>
            <div>
              <h2>벌금으로<br />끝나지 않을 수 있습니다</h2>
              <p>형사처벌과 별개로 보건소가 업무정지를 내릴 수 있습니다. 위반한 사실을 알리거나 정정광고를 내라는 명령도 받을 수 있습니다.</p>
            </div>
            <div>
              <table style={{ marginTop: 0 }}>
                <caption>2026년 12월 24일부터 시행 중인 기준</caption>
                <tbody>{PENALTY_RULES.map((r) => <tr key={r.what}><th scope="row" style={{ width: '46%' }}>{r.what}</th><td>{r.result}</td></tr>)}</tbody>
              </table>
              <p className={s.source}>출처 {PENALTY_LAWS.map(([label, url], i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noopener noreferrer">{label}</a></span>)}</p>
            </div>
          </div>
        </section>
        <div className={s.w}>
          <section className={s.again}>
            <h2>우리 병원 글은 괜찮은지<br />지금 확인해 보세요</h2>
            <p>병원 이름만 넣으시면 지금 올라가 있는 홈페이지와 블로그 글을 읽고 걸리는 문장을 보여 드립니다. 한 번은 무료이고 가입하지 않아도 됩니다.</p>
            <Link className={s.btn} href="/">의료법 검수하기</Link>
          </section>
        </div>
        <Notice />
      </main>
      <SiteFooter />
    </div>
  );
}
