import type { Metadata } from 'next'
import Link from 'next/link'
import Script from 'next/script'
import AccountNav from '@/components/adcheck/AccountNav'
import { Notice, SiteFooter, SiteHeader } from '@/components/adcheck/Chrome'
import PricePanel from '@/components/adcheck/PricePanel'
import s from '@/components/adcheck/adcheck.module.css'
import { fontVars } from '@/components/adcheck/fonts'
import PricingTracker from '@/dev/components/PricingTracker'
import JsonLd from '@/dev/lib/seo/JsonLd'
import { buildFaqPageJsonLd, buildPricingJsonLd } from '@/dev/lib/seo/schemas'
import { PRICING_FAQS } from '@/payment/lib/pricingFaq'

export const metadata: Metadata = {
  title: '요금',
  description:
    '닥터포스트 의료광고 문구 검수는 병원 한 곳에 월 49,000원입니다. 글 붙여넣기 검사, 이미 올린 블로그·홈페이지 글 검사, 새 글 알림이 모두 들어 있습니다.',
}

export default function PricingPage() {
  return (
    <>
      <JsonLd data={buildPricingJsonLd()} />
      <JsonLd data={buildFaqPageJsonLd(PRICING_FAQS)} />
      <PricingTracker />
      <Script src="https://cdn.portone.io/v2/browser-sdk.js" strategy="lazyOnload" />
      <div className={`${s.page} ${fontVars}`}>
        <SiteHeader><Link href="/">병원 이름으로 확인하기</Link><AccountNav /></SiteHeader>
        <main>
          <PricePanel />
          <section className={s.b} style={{ paddingBottom: 30 }}>
            <div className={`${s.w} ${s.qa}`}>
              <h2>결제와 해지</h2>
              <dl className={s.faq}>{PRICING_FAQS.map((f) => <div key={f.question}><dt>{f.question}</dt><dd>{f.answer}</dd></div>)}</dl>
            </div>
          </section>
          <Notice />
        </main>
        <SiteFooter />
      </div>
    </>
  )
}
