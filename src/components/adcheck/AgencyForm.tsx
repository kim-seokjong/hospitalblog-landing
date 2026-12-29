'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CLINIC_COUNTS } from '@/content/lib/adcheck/agency-lead';
import s from './adcheck.module.css';
import { callApi, messageOf } from './api';

type State = 'idle' | 'sending' | 'done';

export default function AgencyForm() {
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state === 'sending') return;
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setState('sending');
    setError('');
    try {
      await callApi('/api/agency-lead', body);
      setState('done');
    } catch (err) {
      setError(messageOf(err));
      setState('idle');
    }
  };

  if (state === 'done') {
    return <p className={s.agencyDone} role="status">문의를 받았습니다. 적어 주신 이메일로 연락드리겠습니다. 결과지를 받아 보실 병원 한 곳을 정해 두시면 준비가 빨라집니다.</p>;
  }
  return (
    <form className={s.agencyForm} onSubmit={submit}>
      <label>업체 이름<input className={s.field} name="company" required minLength={2} maxLength={40} autoComplete="organization" /></label>
      <label>이메일<input className={s.field} name="email" type="email" required maxLength={120} autoComplete="email" /></label>
      <fieldset>
        <legend>맡고 계신 병원 수</legend>
        {Object.entries(CLINIC_COUNTS).map(([value, label]) => (
          <label key={value}><input type="radio" name="count" value={value} required />{label}</label>
        ))}
      </fieldset>
      <input className={s.sr} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <p className={s.source}>적어 주신 내용은 문의에 답하는 데만 쓰고 1년 뒤 지웁니다. <Link href="/privacy">개인정보처리방침</Link></p>
      <p className={s.err} role="alert">{error}</p>
      <button type="submit" className={s.btn} disabled={state === 'sending'}>{state === 'sending' ? '보내는 중입니다' : '한 곳 먼저 받아 보기'}</button>
    </form>
  );
}
