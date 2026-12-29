import type { Metadata } from 'next';
import Link from 'next/link';
import AccountNav from '@/components/adcheck/AccountNav';
import AgencyForm from '@/components/adcheck/AgencyForm';
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome';
import s from '@/components/adcheck/adcheck.module.css';
import { fontVars } from '@/components/adcheck/fonts';
import { AGENCY_CLINICS, AGENCY_PRICE } from '@/content/lib/adcheck/agency-lead';

const price = AGENCY_PRICE.toLocaleString('ko-KR');

export const metadata: Metadata = {
  title: '병원 마케팅 대행사 의료광고 검수',
  description: `병원 여러 곳의 글을 쓰는 대행사를 위한 의료광고 문구 검수입니다. 병원 ${AGENCY_CLINICS}곳까지 월 ${price}원이고, 병원별 결과지를 매주 보내 드립니다.`,
};

export default function AgencyPage() {
  return (
    <div className={`${s.page} ${fontVars}`}>
      <SiteHeader><Link href="/cases">처벌 사례</Link><AccountNav /></SiteHeader>
      <main>
        <section className={s.casesTop}>
          <div className={s.w}>
            <h1>맡고 계신 병원 글,<br />걸릴 문장은 저희가 찾겠습니다</h1>
            <p className={s.lead}>대행사가 쓴 글도 병원 이름으로 나가는 광고입니다. 올린 블로그 글에서 의료법에 걸릴 수 있는 문장을 찾아 드리고, 올리기 전 원고는 직접 검사하실 수 있습니다.</p>
          </div>
        </section>
        <section className={`${s.b} ${s.price}`}>
          <div className={`${s.w} ${s.two}`}>
            <div>
              <h2>병원 {AGENCY_CLINICS}곳까지</h2>
              <div className={s.won} style={{ marginTop: 14 }}>{price}<small>원 / 월</small></div>
              <p>부가세 포함입니다. 계좌로 받고 세금계산서를 끊어 드립니다. {AGENCY_CLINICS + 1}곳부터는 병원 수에 맞춰 따로 말씀드립니다. 결제일과 해지·환불 조건은 시작하기 전에 이메일로 먼저 보내 드립니다.</p>
            </div>
            <ul>
              <li>매주 월요일, 병원마다 지난주에 올라온 네이버 블로그 글을 검사한 결과지</li>
              <li>걸릴 수 있는 문장과 이유, 바꿔 쓸 문장</li>
              <li>병원에 그대로 전달하실 수 있게 대행사 이름으로 만든 결과지</li>
              <li>올리기 전 원고는 대행사 계정 하나로 직접 붙여넣어 검사, 하루 100번까지</li>
            </ul>
          </div>
        </section>
        <section className={s.b}>
          <div className={`${s.w} ${s.two}`}>
            <div>
              <h2>한 곳은 먼저<br />받아 보고 정하세요</h2>
              <p>업체당 한 번, 맡고 계신 병원 한 곳의 최근 네이버 블로그 글을 20편까지 검사해 결과지를 보내 드립니다. 비용은 없습니다.</p>
            </div>
            <AgencyForm />
          </div>
        </section>
        <Notice />
      </main>
      <SiteFooter />
    </div>
  );
}
