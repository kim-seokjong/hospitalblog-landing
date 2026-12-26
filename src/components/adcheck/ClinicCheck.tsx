'use client';

import { useEffect, useRef, useState } from 'react';
import type { ClinicReport } from '@/content/lib/adcheck/clinic-view';
import type { FoundClinics } from '@/content/lib/adcheck/find-clinic';
import type { ClinicCandidate } from '@/content/lib/clinic-diagnosis/types';
import { callApi, messageOf } from './api';
import ClinicReportView from './ClinicReportView';
import s from './adcheck.module.css';

type Step = 'idle' | 'finding' | 'reading';

export default function ClinicCheck({ initialName }: { initialName: string }) {
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<FoundClinics | null>(null);
  const [picked, setPicked] = useState('');
  const [report, setReport] = useState<ClinicReport | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = step !== 'idle';

  useEffect(() => { if (initialName) setName(initialName); }, [initialName]);
  useEffect(() => { if (report) resultRef.current?.focus(); }, [report]);

  const read = async (clinic: ClinicCandidate) => {
    setStep('reading');
    setPicked(clinic.name);
    setError(null);
    try {
      // 네이버에서 찾은 세종 병원은 구가 없어 시 이름으로 다시 찾는다.
      const region = clinic.region || (clinic.mngNo.startsWith('naver:') ? clinic.province : '');
      const body = { mngNo: clinic.mngNo, name: clinic.name, region };
      setReport((await callApi<{ report: ClinicReport }>('/api/adcheck/clinic', body)).report);
      setFound(null);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setStep('idle');
    }
  };

  const find = async () => {
    setStep('finding');
    setError(null);
    setFound(null);
    setReport(null);
    try {
      const body = { name: name.trim(), ...(region.trim() ? { region: region.trim() } : {}) };
      setFound(await callApi<FoundClinics>('/api/adcheck/find', body));
    } catch (e) {
      setError(messageOf(e));
    }
    setStep('idle');
  };

  const list = found?.candidates ?? [];
  const askRegion = region !== '' || found !== null;

  return (
    <>
      <div className={s.hero}>
        <div className={s.w}>
          <h1>보건소에서 연락<br />몇 번 받으셨어요?</h1>
          <p className={s.lead}>병원 이름만 넣어 주세요. 플레이스, 홈페이지, 블로그에 지금 올라가 있는 글을 찾아 읽고 의료법에 걸릴 수 있는 문장을 짚어 드립니다.</p>
          <form className={s.ask} onSubmit={(e) => { e.preventDefault(); if (busy) return; if (name.trim().length > 1) void find(); else inputRef.current?.focus(); }}>
            <div className={s.askrow}>
              <label className={s.sr} htmlFor="adcheck-name">병원 이름</label>
              <input ref={inputRef} id="adcheck-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="병원 이름" autoComplete="organization" />
              <button type="submit" disabled={busy}>{step === 'finding' ? '찾는 중' : step === 'reading' ? '읽는 중' : '무료로 검수하기'}</button>
            </div>
            {askRegion && (
              <div className={s.askregion}>
                <label htmlFor="adcheck-region">지역</label>
                <input id="adcheck-region" value={region} maxLength={30} onChange={(e) => setRegion(e.target.value)} placeholder="예: 수성구" />
              </div>
            )}
          </form>
          <div aria-live="polite">
            {step === 'reading' && <p className={s.state}>{picked}의 플레이스, 홈페이지, 블로그를 찾아 읽고 있습니다. 1분 가까이 걸릴 수 있습니다.</p>}
            {error && <p className={s.err} role="alert">{error}</p>}
            {found && !busy && <p className={s.state}>{found.message}</p>}
          </div>
          {list.length > 0 && !busy && (
            <ul className={s.picks}>
              {list.map((c) => (
                <li key={c.mngNo}>
                  <button type="button" disabled={!c.active} onClick={() => void read(c)}>
                    <b>{c.name}</b><span>{c.roadAddress || c.lotAddress}{c.active ? '' : ` (${c.statusLabel})`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!found && !busy && !error && <p className={s.once}>한 병원에 한 번 무료입니다. 가입하지 않아도 됩니다.</p>}
        </div>
      </div>
      {report && <div ref={resultRef} tabIndex={-1} className={s.result}><ClinicReportView report={report} /></div>}
    </>
  );
}
