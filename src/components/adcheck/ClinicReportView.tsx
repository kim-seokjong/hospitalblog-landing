import Link from 'next/link';
import type { ClinicChannelView, ClinicFindingView, ClinicPageView, ClinicReport } from '@/content/lib/adcheck/clinic-view';
import { PLANS } from '@/payment/lib/plans';
import s from './adcheck.module.css';

const LABEL = { place: '네이버 플레이스', website: '홈페이지', naver_blog: '네이버 블로그', instagram: '인스타그램' } as const;

function readText(c: ClinicChannelView): string {
  if (c.state === 'missing') return '주소를 찾지 못했습니다.';
  if (c.channel === 'instagram') return '계정은 찾았지만 글은 읽지 못했습니다. 인스타는 로그인해야 글이 보입니다. 병원을 등록하시면 올리신 글을 복사해 넣어 검사하실 수 있습니다.';
  if (c.state === 'unread') {
    return c.channel === 'place' ? '올려 두신 소개글을 읽지 못했습니다.' : '주소는 찾았지만 글을 읽지 못했습니다. 글자가 그림으로 들어가 있으면 읽지 못합니다.';
  }
  const what = c.channel === 'place' ? '소개글을' : c.channel === 'website' ? `${c.readPages.length}쪽을` : `최근 글 ${c.readPages.length}편을`;
  const chars = c.readPages.reduce((sum, p) => sum + p.chars, 0);
  const sentences = c.readPages.reduce((sum, p) => sum + p.sentences, 0);
  const size = `모두 ${num(chars)}자, 문장 ${num(sentences)}개입니다.`;
  return `${what} 열어 제목부터 본문까지 읽었습니다. ${size} ${c.total > 0 ? `걸릴 수 있는 문장이 ${num(c.total)}곳 있습니다.` : '걸릴 만한 문장을 찾지 못했습니다.'}`;
}

const num = (n: number): string => n.toLocaleString('ko-KR');

function day(at: string | null): string {
  const time = Date.parse(at ?? '');
  return Number.isFinite(time) ? `${new Date(time).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })}에 올린 글, ` : '';
}

function Marked({ text, phrase }: { text: string; phrase?: string }) {
  const at = phrase ? text.indexOf(phrase) : -1;
  if (!phrase || at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{phrase}</mark>{text.slice(at + phrase.length)}</>;
}

function Line({ f }: { f: ClinicFindingView }) {
  // 낱말만 걸리고 뜻은 괜찮아 보이는 문장에 「약속하는 말」 같은 이유를 붙이면 틀린 지적이 된다.
  const wordOnly = f.look && f.phrases.length > 0;
  const reasons = wordOnly ? ['표시한 말은 광고에서 자주 지적됩니다. 이 문장에서는 뜻이 달라 보여 고칠 문장으로 세지 않았습니다.'] : f.reasons;
  return (
    <li>
      {f.look && <p className={s.lookTag}>괜찮을 수 있지만 확인해 보실 문장</p>}
      <p className={s.quote}><Marked text={f.sentence} phrase={f.phrases[0]} /></p>
      {reasons.map((reason) => <p key={reason} className={s.because}>{reason}</p>)}
      {f.law && !wordOnly && <p className={s.lawline}>{f.law}</p>}
      {f.same > 0 && <p className={s.because}>같은 표현이 여기에 {num(f.same)}곳 더 있습니다.</p>}
      {f.suggestion && <p className={s.instead}><b>이렇게 바꿔 쓰실 수 있습니다</b>{f.suggestion}</p>}
    </li>
  );
}

function PageHead({ p }: { p: ClinicPageView }) {
  return (
    <div className={s.pagehead}>
      <h4><a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a></h4>
      <p>{day(p.publishedAt)}{num(p.chars)}자, 문장 {num(p.sentences)}개{p.total > 0 && `, 고칠 문장 ${num(p.total)}곳`}</p>
      {p.repeated > 0 && <p>앞에서 보여 드린 문장이 여기에도 {num(p.repeated)}곳 있습니다.</p>}
    </div>
  );
}

function Pages({ c }: { c: ClinicChannelView }) {
  const shown = c.readPages.filter((p) => p.findings.length > 0);
  const rest = c.readPages.filter((p) => p.findings.length === 0);
  const more = c.total - c.shown;
  const unit = c.channel === 'website' ? '쪽' : '편';
  return (
    <div>
      {c.kinds.length > 0 && <p className={s.kinds}>{c.kinds.map((k) => `${k.name} ${num(k.count)}곳`).join(', ')}</p>}
      {shown.map((p) => (
        <article key={p.url} className={s.readpage}>
          <PageHead p={p} />
          <ol>{p.findings.map((f) => <Line key={f.id} f={f} />)}</ol>
        </article>
      ))}
      {more > 0 && <p className={s.more}>이 밖에 {num(more)}곳이 더 있습니다.</p>}
      {rest.length > 0 && c.channel !== 'place' && (
        <details className={s.rest} open={shown.length === 0}>
          <summary>{more > 0 ? `그 밖에 읽은 ${rest.length}${unit}` : `새로 걸린 문장이 없는 ${rest.length}${unit}`}</summary>
          {rest.map((p) => <PageHead key={p.url} p={p} />)}
        </details>
      )}
    </div>
  );
}

function Channel({ c }: { c: ClinicChannelView }) {
  return (
    <section className={s.chan}>
      <div>
        <h3>{LABEL[c.channel]}</h3>
        <p>{readText(c)}</p>
        {(c.aiPages ?? 0) > 0 && <p>{c.channel === 'place' ? '낱말만 보지 않고 글 전체의 뜻을 따져 골랐습니다.' : `그중 ${num(c.aiPages ?? 0)}${c.channel === 'website' ? '쪽' : '편'}은 낱말만 보지 않고 글 전체의 뜻을 따져 골랐습니다.`}</p>}
        {c.unreadPages > 0 && <p>{num(c.unreadPages)}{c.channel === 'website' ? '쪽' : '편'}은 열어 봤지만 글자를 읽지 못했습니다. 글이 그림으로 들어가 있으면 읽지 못합니다.</p>}
        {c.guessed && <p>네이버에서 병원 이름과 지역으로 찾은 블로그입니다. 원장님 블로그가 아니면 이 부분은 빼고 봐 주세요.</p>}
        {c.unreadUrls.length > 0 && <p>블로그 한 곳은 글을 읽지 못했습니다.</p>}
        {c.unreadUrls.map((url) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">못 읽은 블로그 열기</a>)}
        {c.url && <a href={c.url} target="_blank" rel="noopener noreferrer">{c.state === 'read' ? '읽은 곳 열기' : '주소 열기'}</a>}
      </div>
      {c.readPages.length > 0 && <Pages c={c} />}
    </section>
  );
}

/** 새 글이 계속 올라온다는 사실을 이 병원의 수치로 말한다. 모르는 수치는 쓰지 않는다. */
function whyAgain(report: ClinicReport): string {
  const posts = report.monthlyPosts ?? 0;
  const fresh = posts > 0 ? `최근 한 달 동안 블로그에 새 글이 ${posts}편 올라왔습니다. ` : '';
  return report.total > 0
    ? `${fresh}오늘 찾은 문장을 다 고쳐도, 다음 글에서 같은 말이 또 나오면 처음으로 돌아갑니다.`
    : `${fresh}오늘 읽은 글은 괜찮았지만, 다음에 올라올 글까지 괜찮다는 뜻은 아닙니다.`;
}

export default function ClinicReportView({ report }: { report: ClinicReport }) {
  const read = report.channels.some((c) => c.state === 'read');
  const heading = !read ? '읽을 수 있는 글을 찾지 못했습니다'
    : report.total > 0 ? `걸릴 수 있는 문장이 ${report.total}곳 있습니다` : '걸릴 만한 문장을 찾지 못했습니다';
  const join = `/pricing?clinic=${encodeURIComponent(report.name)}`;
  return (
    <div className={s.w}>
      <p className={s.who}>{report.name}, {report.address}</p>
      <h2>{heading}</h2>
      {report.channels.map((c) => <Channel key={c.channel} c={c} />)}
      <div className={s.again}>
        <h2>{read ? '또 연락받지 않으시려면' : '주소를 알려 주시면 직접 읽겠습니다'}</h2>
        {read && <p>{whyAgain(report)}</p>}
        <p>직원이 쓴 글도, 대행사가 쓴 글도 저희가 매일 아침 확인합니다. 고칠 문장이 있으면 바꿔 쓸 문장과 함께 메일로 알려 드립니다.{report.total > 1 && ` 오늘 찾은 나머지 ${report.total - 1}곳을 어떻게 고칠지도 바로 보실 수 있습니다.`}</p>
        <Link className={s.btn} href={join}>월 {PLANS.adcheck.price.toLocaleString('ko-KR')}원으로 맡기기</Link>
      </div>
    </div>
  );
}
