'use client';

import s from '@/components/adcheck/adcheck.module.css';
import { fontVars } from '@/components/adcheck/fonts';

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={`${s.page} ${fontVars}`}><main className={s.main}><div className={s.w}>
      <h1 className={s.title}>회원 관리를 불러오지 못했습니다</h1>
      <p className={s.err} role="alert">{error.message}{error.digest ? ` (오류 번호 ${error.digest})` : ''}</p>
      <button type="button" className={s.btn} onClick={reset}>다시 불러오기</button>
    </div></main></div>
  );
}
