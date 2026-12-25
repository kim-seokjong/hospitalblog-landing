'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { markText } from '@/content/lib/adcheck/mark';
import { needsFix, type Finding } from '@/content/lib/adcheck/types';
import { callApi, messageOf } from './api';
import FindingCard from './FindingCard';
import s from './adcheck.module.css';

interface TextResult {
  readonly member: boolean;
  readonly sentenceCount: number;
  readonly findings: readonly (Finding & { locked?: boolean })[];
}

interface PasteCheckProps {
  readonly maxChars: number;
  /** 검사하기 전 오른쪽 칸에 보일 내용 */
  readonly before: ReactNode;
}

export default function PasteCheck({ maxChars, before }: PasteCheckProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(TextResult & { text: string }) | null>(null);

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const sent = text.trim();
      setResult({ ...(await callApi<TextResult>('/api/adcheck/text', { text: sent })), text: sent });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const fixes = result?.findings.filter(needsFix).length ?? 0;
  const locked = result?.findings.some((f) => f.locked) ?? false;
  const over = text.trim().length > maxChars;

  return (
    <>
      <div className={s.in}>
        <div className={s.lab}><label htmlFor="adcheck-text">{result ? '검사한 글' : '올리기 전 글'}</label></div>
        {result ? (
          <>
            <div className={s.docfull} id="adcheck-text" tabIndex={0}>
              {markText(result.text, result.findings).map((p, i) =>
                p.no === null ? <span key={i}>{p.text}</span> : <span key={i}><mark>{p.text}</mark><sup>{p.no}</sup></span>)}
            </div>
            <div className={s.row}>
              <button type="button" className={s.copy} style={{ marginTop: 0 }} onClick={() => setResult(null)}>글 고치거나 새로 붙여넣기</button>
            </div>
          </>
        ) : (
          <>
            <textarea
              id="adcheck-text" className={s.area} value={text} disabled={busy}
              onChange={(e) => setText(e.target.value)}
              placeholder="블로그나 홈페이지에 올릴 글을 여기에 붙여넣으세요."
            />
            <div className={s.row}>
              <span className={s.count}>{text.trim().length.toLocaleString('ko-KR')} / {maxChars.toLocaleString('ko-KR')}자</span>
              <button type="button" className={s.btn} disabled={busy || over || text.trim().length < 5} onClick={() => void check()}>
                {busy ? '문장을 읽고 있습니다' : '검사하기'}
              </button>
            </div>
            {over && <p className={s.err}>한 번에 {maxChars.toLocaleString('ko-KR')}자까지 검사합니다. 글을 나누어 붙여넣어 주세요.</p>}
          </>
        )}
        {error && <p className={s.err} role="alert">{error}</p>}
      </div>
      <div className={s.out} aria-live="polite" aria-busy={busy}>
        {!result ? before : (
          <>
            <div className={s.lab}>{fixes > 0 ? `고칠 문장 ${fixes}곳` : `${result.sentenceCount}문장을 읽었습니다`}</div>
            {fixes === 0 && <p className={s.none}>고칠 문장을 찾지 못했습니다.</p>}
            {result.findings.map((f, i) => <FindingCard key={f.id} finding={f} no={i + 1} />)}
            {!result.member && (
              <div className={s.join}>
                <p>{locked
                  ? '병원을 등록하시면 나머지 고친 문장도 모두 보고, 이미 올린 글까지 검사할 수 있습니다.'
                  : '병원을 등록하시면 이미 올린 글까지 모두 검사하고, 새 글도 지켜봅니다.'}</p>
                <Link className={s.btn} href="/pricing">우리 병원 등록하기</Link>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
