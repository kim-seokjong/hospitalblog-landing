'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { loadSession, saveSession } from '@/content/lib/adcheck/check-session';
import type { ClinicReport } from '@/content/lib/adcheck/clinic-view';
import type { FoundClinics } from '@/content/lib/adcheck/find-clinic';
import type { ClinicCandidate } from '@/content/lib/clinic-diagnosis/types';
import { ApiError, callApi, messageOf } from './api';
import ClinicReportView from './ClinicReportView';
import s from './adcheck.module.css';

type Step = 'idle' | 'finding' | 'reading';

/** 서버가 답을 못 주고 끊긴 채로 끝없이 기다리지 않는다(서버 제한 200초). */
const FIND_LIMIT_MS = 65_000;
const READ_LIMIT_MS = 210_000;
/** 연결이 끊겼거나 서버가 시간을 넘긴 때. 같은 병원을 다시 부르면 이어진다. */
const LOST = new Set([0, 502, 504]);

/** 탭을 쉬게 한 브라우저는 요청을 끊는다. 원장이 돌아와 화면이 보일 때까지 기다린다. */
function whenVisible(): Promise<void> {
  if (!document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', check);
      resolve();
    };
    document.addEventListener('visibilitychange', check);
  });
}

async function callWithin<T>(path: string, body: unknown, ms: number): Promise<T> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), ms);
  try {
    return await callApi<T>(path, body, stop.signal);
  } finally {
    window.clearTimeout(timer);
  }
}

/** 끊기면 화면이 다시 보일 때 한 번 더 부른다. */
async function callSteady<T>(path: string, body: unknown, ms: number): Promise<T> {
  try {
    return await callWithin<T>(path, body, ms);
  } catch (e) {
    if (!(e instanceof ApiError) || !LOST.has(e.status)) throw e;
    await whenVisible();
    return callWithin<T>(path, body, ms);
  }
}

/** 다른 창을 보는 동안에도 탭 이름으로 끝났는지 알 수 있게 한다. */
function useTabTitle(text: string | null): void {
  useEffect(() => {
    if (!text) return undefined;
    const before = document.title;
    document.title = text;
    return () => { document.title = before; };
  }, [text]);
}

export default function ClinicCheck({ initialName }: { initialName: string }) {
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<FoundClinics | null>(null);
  const [used, setUsed] = useState(false);
  const [picked, setPicked] = useState('');
  const [report, setReport] = useState<ClinicReport | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const restored = useRef(false);
  const [seconds, setSeconds] = useState(0);
  const [unseen, setUnseen] = useState(false);
  const busy = step !== 'idle';
  useTabTitle(step === 'reading' ? '읽는 중입니다 | 닥터포스트' : unseen ? '검수가 끝났습니다 | 닥터포스트' : null);

  useEffect(() => { if (initialName) setName(initialName); }, [initialName]);
  useEffect(() => { if (report && !restored.current) resultRef.current?.focus(); }, [report]);

  useEffect(() => {
    if (step !== 'reading') return undefined;
    const started = Date.now();
    setSeconds(0);
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (!unseen) return undefined;
    const seen = () => { if (!document.hidden) setUnseen(false); };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [unseen]);

  const read = async (clinic: ClinicCandidate, typed: { name: string; region: string }) => {
    restored.current = false;
    saveSession(sessionStorage, { step: 'reading', ...typed, clinic, at: Date.now() });
    setStep('reading');
    setPicked(clinic.name);
    setError(null);
    setUsed(false);
    try {
      // 네이버에서 찾은 세종 병원은 구가 없어 시 이름으로 다시 찾는다.
      const region = clinic.region || (clinic.mngNo.startsWith('naver:') ? clinic.province : '');
      const body = { mngNo: clinic.mngNo, name: clinic.name, region };
      const { report: next } = await callSteady<{ report: ClinicReport }>('/api/adcheck/clinic', body, READ_LIMIT_MS);
      saveSession(sessionStorage, { step: 'done', ...typed, report: next, at: Date.now() });
      setReport(next);
      setFound(null);
      setUnseen(document.hidden);
    } catch (e) {
      saveSession(sessionStorage, null);
      setError(messageOf(e));
      if (e instanceof ApiError && (e.code === 'free_used' || e.code === 'guest_limit')) { setUsed(true); setFound(null); }
    } finally {
      setStep('idle');
    }
  };

  const find = async (typed: { name: string; region: string }) => {
    restored.current = false;
    saveSession(sessionStorage, { step: 'finding', ...typed, at: Date.now() });
    setStep('finding');
    setError(null);
    setUsed(false);
    setFound(null);
    setReport(null);
    try {
      const body = { name: typed.name, ...(typed.region ? { region: typed.region } : {}) };
      setFound(await callSteady<FoundClinics>('/api/adcheck/find', body, FIND_LIMIT_MS));
    } catch (e) {
      saveSession(sessionStorage, null);
      setError(messageOf(e));
    }
    setStep('idle');
  };

  // 하던 검수가 있으면 잇는다. 영업 링크(?clinic=)로 다른 병원을 열었으면 건드리지 않는다.
  useEffect(() => {
    const saved = loadSession(sessionStorage, Date.now());
    const linked = new URLSearchParams(window.location.search).get('clinic')?.trim();
    if (!saved || (linked && linked !== saved.name)) {
      // 화면이 준비되기 전에 넣은 이름은 입력칸에만 있다.
      const early = inputRef.current?.value ?? '';
      if (early) setName(early);
      return;
    }
    const typed = { name: saved.name, region: saved.region };
    setName(saved.name);
    setRegion(saved.region);
    if (saved.step === 'done') {
      restored.current = true;
      setReport(saved.report);
    } else if (saved.step === 'reading') void read(saved.clinic, typed);
    else void find(typed);
    // 처음 한 번만 잇는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typed = { name: name.trim(), region: region.trim() };

  const list = found?.candidates ?? [];
  const askRegion = region !== '' || found !== null;

  return (
    <>
      <div className={s.hero}>
        <div className={s.w}>
          <h1>의료법, 원장님은<br />잘 지키고 계신가요?</h1>
          <p className={s.lead}>보건소에서 전화받고 일이 손에 안 잡히신가요?</p>
          <form className={s.ask} onSubmit={(e) => { e.preventDefault(); if (busy) return; if (typed.name.length > 1) void find(typed); else inputRef.current?.focus(); }}>
            <div className={s.askrow}>
              <label className={s.sr} htmlFor="adcheck-name">병원 이름</label>
              <input ref={inputRef} id="adcheck-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="병원 이름을 넣어 주세요" autoComplete="organization" />
              <button type="submit" disabled={busy}>{step === 'finding' ? '찾는 중' : step === 'reading' ? '읽는 중' : '의료법 검수하기'}</button>
            </div>
            {askRegion && (
              <div className={s.askregion}>
                <label htmlFor="adcheck-region">지역</label>
                <input id="adcheck-region" value={region} maxLength={30} onChange={(e) => setRegion(e.target.value)} placeholder="예: 수성구" />
              </div>
            )}
          </form>
          {step === 'reading' && <p className={s.clock} aria-hidden="true">{seconds}초째 읽는 중</p>}
          <div aria-live="polite">
            {step === 'reading' && <p className={s.state}>{picked}의 플레이스, 홈페이지, 블로그를 찾아 글 본문까지 읽고 있습니다. 앞뒤 뜻까지 따져 보느라 2분 넘게 걸릴 수 있습니다. 다른 창을 보고 오셔도 됩니다.</p>}
            {error && <p className={s.err} role="alert">{error}</p>}
            {used && !busy && <Link className={s.btn} style={{ marginTop: 14 }} href={`/pricing${picked ? `?clinic=${encodeURIComponent(picked)}` : ''}`}>우리 병원 등록하기</Link>}
            {found && !busy && <p className={s.state}>{found.message}</p>}
          </div>
          {list.length > 0 && !busy && (
            <ul className={s.picks}>
              {list.map((c) => (
                <li key={c.mngNo}>
                  <button type="button" disabled={!c.active} onClick={() => void read(c, typed)}>
                    <b>{c.name}</b><span>{c.roadAddress || c.lotAddress}{c.active ? '' : ` (${c.statusLabel})`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!found && !busy && !error && <p className={s.once}>병원 이름만 넣으시면 됩니다. 한 번은 무료이고 가입하지 않아도 됩니다.</p>}
        </div>
      </div>
      {report && <div ref={resultRef} tabIndex={-1} className={s.result}><ClinicReportView report={report} /></div>}
    </>
  );
}
