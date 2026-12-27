import Link from 'next/link';

// 제목 접미사는 루트 layout 의 title.template('%s | 닥터포스트')이 붙인다 — 직접 붙이면 중복된다.
export const metadata = {
  title: '이용약관',
  description: '닥터포스트 이용약관',
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-[#eaeef4] text-[#4a4f55]">
      <div className="max-w-3xl mx-auto px-6 py-16">

        <div className="mb-12">
          <Link href="/" className="text-sm text-[#ff4628] hover:text-[#e63a1c] transition-colors mb-6 inline-block">
            ← 홈으로
          </Link>
          <h1 className="text-3xl font-bold text-[#202020] mb-3">이용약관</h1>
          <p className="text-sm text-[#5b6573]">시행일: 2026년 5월 8일 &nbsp;|&nbsp; 최종 수정: 2026년 12월 27일</p>
        </div>

        <div className="space-y-10 text-sm leading-relaxed">

          <p>
            닥터포스트(이하 "서비스")는 병원 글의 의료광고 문구를 검사하는 서비스입니다.
            본 약관은 서비스 이용에 관한 조건과 절차, 이용자와 운영자의 권리·의무·책임에 대해 규정합니다.
            서비스 이용 시 본 약관에 동의한 것으로 간주됩니다.
          </p>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제1조 (목적 및 적용 범위)
            </h2>
            <p className="text-[#4a4f55]">
              본 약관은 닥터포스트가 제공하는 의료광고 문구 검수 서비스의 이용과 관련하여
              회사와 이용자 사이의 권리, 의무 및 책임 사항, 기타 필요한 사항을 규정함을 목적으로 합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제2조 (이용자 자격)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>본 서비스는 병원·의원·한의원 등 의료기관 관계자(원장, 부원장, 간호사, 원무, 마케터 등)를 대상으로 합니다.</li>
              <li>만 19세 이상인 자만 이용할 수 있습니다.</li>
              <li>허위 정보로 가입한 경우 서비스 이용이 제한될 수 있습니다.</li>
              <li>1인 1계정 원칙을 준수해야 합니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제3조 (서비스 내용)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>의료광고 문구 검수: 이용자가 붙여넣거나 등록한 공개 블로그·홈페이지 글에서 문제가 되기 쉬운 문장을 찾아 이유와 고친 문장 예시를 안내</li>
              <li>등록한 주소의 새 글 확인 및 이메일 알림, 월간 점검 기록</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제4조 (요금과 이용 범위)
            </h2>
            <div className="overflow-x-auto mb-4">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#eef2f6]">
                    <th className="text-left px-4 py-3 text-[#202020] font-medium border border-[#b4bfce]">상품</th>
                    <th className="text-left px-4 py-3 text-[#202020] font-medium border border-[#b4bfce]">요금</th>
                    <th className="text-left px-4 py-3 text-[#202020] font-medium border border-[#b4bfce]">이용 범위</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['의료광고 문구 검수', '49,000원/월', '블로그 1곳·홈페이지 1곳, 붙여넣기 검사 하루 100회'],
                  ].map(([plan, price, limit]) => (
                    <tr key={plan} className="border-b border-[#b4bfce]">
                      <td className="px-4 py-3 text-[#4a4f55] border border-[#b4bfce]">{plan}</td>
                      <td className="px-4 py-3 text-[#4a4f55] border border-[#b4bfce]">{price}</td>
                      <td className="px-4 py-3 text-[#4a4f55] border border-[#b4bfce]">{limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>표기된 모든 요금은 부가가치세(VAT)가 포함된 가격입니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제5조 (자동갱신 결제)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>본 서비스는 매월 동일한 날짜에 자동 청구되는 <strong className="text-[#202020]">자동갱신 구독 방식</strong>으로만 운영됩니다.</li>
              <li>최초 결제 시 등록한 카드(빌링키)로 매월 결제일에 자동으로 요금이 청구됩니다.</li>
              <li>다음 결제일 7일 전 등록된 이메일로 사전 안내를 발송합니다(「전자상거래법」 등 관련 법령 준수).</li>
              <li>결제일에 카드 한도 초과·유효기간 만료 등으로 결제가 실패할 경우, 3일 후 1회 재시도 후에도 실패 시 구독이 자동 해지될 수 있습니다.</li>
              <li>이용자는 마이페이지(<code className="text-[#ff4628]">/app/subscription</code>)에서 언제든지 1클릭으로 해지할 수 있습니다.</li>
              <li>해지하더라도 마지막 결제일로부터 1개월(이미 결제한 기간) 동안은 서비스를 계속 이용할 수 있습니다.</li>
              <li>해지 후 다음 결제일이 도래하면 더 이상 청구되지 않습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제6조 (청약철회 및 환불)
            </h2>
            <p className="text-[#4a4f55] mb-3">
              「전자상거래 등에서의 소비자보호에 관한 법률」에 따른 청약철회권 및 환불 정책을 준수합니다.
            </p>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>최초 결제일로부터 <strong className="text-[#202020]">7일 이내, 문구 검사를 1건도 사용하지 않은 경우</strong> 100% 환불됩니다.</li>
              <li>이미 검사를 사용한 경우 해당 사용분에 대해서는 환불이 제한될 수 있으며(동법 제17조 제2항 제5호), 미사용분이 명확히 구분되는 경우 회사가 정한 기준에 따라 부분 환불이 가능합니다.</li>
              <li>자동갱신 결제 후에도 마지막 결제일 기준 7일 이내 사용분이 없다면 동일 기준으로 환불 가능합니다.</li>
              <li>구체적인 환불 절차와 기준은{' '}
                <Link href="/refund" className="text-[#ff4628] underline hover:text-[#e63a1c]">환불정책</Link>{' '}
                페이지를 따릅니다.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제7조 (이용 제한 및 금지 행위)
            </h2>
            <p className="text-[#4a4f55] mb-3">다음 행위는 금지되며, 위반 시 서비스 이용이 즉시 제한될 수 있습니다.</p>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>의료광고법·의료법 등 관련 법령을 위반하는 글을 만들거나 게시하기 위한 이용</li>
              <li>타인의 계정을 도용하거나 허위 정보로 가입</li>
              <li>서비스 API를 무단으로 자동화하거나 과부하를 유발하는 행위</li>
              <li>검수 결과를 제3자에게 재판매하는 행위</li>
              <li>서비스 시스템을 역공학하거나 비정상적인 방법으로 접근하는 행위</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제8조 (검수 결과와 글에 대한 책임)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>문구 검수 결과와 고친 문장은 참고용이며 의료광고 심의나 법률 판단을 대신하지 않습니다. 모든 문제를 찾아낸다고 보증하지 않고, 그림·영상 속 글자는 검사하지 못할 수 있습니다.</li>
              <li>이용자는 본인이 운영하거나 관리 권한이 있는 블로그·홈페이지 주소만 등록해야 합니다.</li>
              <li>글의 사실 정확성과 게시 여부에 대한 최종 확인과 책임은 이용자에게 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제9조 (지적재산권)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>서비스의 소프트웨어, UI/UX 디자인, 알고리즘 등의 지적재산권은 회사에 귀속됩니다.</li>
              <li>이용자가 입력한 병원 정보와 검사한 글의 저작권은 이용자에게 귀속됩니다.</li>
              <li>회사는 서비스 개선을 위해 익명화된 통계 데이터를 활용할 수 있습니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제10조 (서비스 중단 및 변경)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>회사는 시스템 점검, 장애, 천재지변 등의 사유로 서비스를 일시 중단할 수 있습니다.</li>
              <li>서비스 내용, 요금제, 기능은 회사의 판단에 따라 변경될 수 있으며, 변경 7일 전 공지합니다.</li>
              <li>단, 이용자에게 불리한 변경은 30일 이전에 공지합니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제11조 (면책조항)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>회사는 문구 검수 결과의 정확성, 완전성, 법적 적합성을 보증하지 않습니다.</li>
              <li>이용자가 글을 블로그 등 외부 채널에 게시함으로써 발생하는 문제에 대해 회사는 책임을 지지 않습니다.</li>
              <li>회사의 귀책 사유 없이 발생한 손해(이용자 과실, 해킹, 불가항력 등)에 대해서는 책임을 지지 않습니다.</li>
              <li>단, 회사의 고의 또는 중대한 과실로 인한 손해에 대해서는 관련 법령에 따라 책임을 집니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              제12조 (분쟁 해결 및 준거법)
            </h2>
            <ul className="list-disc list-inside space-y-2 text-[#4a4f55] ml-2">
              <li>서비스 이용과 관련한 분쟁은 먼저 이메일(<a href="mailto:terro6936@naver.com" className="text-[#ff4628] hover:text-[#e63a1c] underline">terro6936@naver.com</a>)로 협의를 시도합니다.</li>
              <li>협의가 이루어지지 않는 경우 대한민국 법률을 준거법으로 하며, 관할법원은 민사소송법에 따릅니다.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-[#202020] mb-4 pb-2 border-b border-[#b4bfce]">
              사업자 정보
            </h2>
            <div className="bg-[#eef2f6] border border-[#b4bfce] rounded-xl p-5 space-y-2 text-[#4a4f55]">
              <p><span className="text-[#202020]">상호:</span> 광고진정성</p>
              <p><span className="text-[#202020]">대표자:</span> 김석종</p>
              <p><span className="text-[#202020]">사업자등록번호:</span> 570-60-00560</p>
              <p><span className="text-[#202020]">주소:</span> 대구광역시 수성구 청호로422 2층</p>
              <p><span className="text-[#202020]">전화:</span> 010-2558-1115</p>
              <p><span className="text-[#202020]">이메일:</span>{' '}
                <a href="mailto:terro6936@naver.com" className="text-[#ff4628] hover:text-[#e63a1c] underline">
                  terro6936@naver.com
                </a>
              </p>
              <p><span className="text-[#202020]">통신판매업 신고번호:</span> 제2026-대구수성구-0497호</p>
            </div>
          </section>

          <p className="text-xs text-[#5b6573] pt-6 border-t border-[#b4bfce]">
            본 약관은 2026년 5월 8일부터 적용됩니다. (최종 수정: 2026년 12월 27일)
          </p>
        </div>
      </div>
    </main>
  );
}
