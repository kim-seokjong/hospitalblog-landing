'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { callApi, messageOf } from '@/components/adcheck/api';
import s from '@/components/adcheck/adcheck.module.css';
import m from './member.module.css';

/** 해지. 누르면 무엇이 바뀌는지 먼저 보여 주고 한 번 더 눌러야 처리한다. */
export default function CancelButton({ consequence }: { consequence: string }) {
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'asking' | 'busy'>('idle');
  const [error, setError] = useState<string | null>(null);

  const cancel = async () => {
    setStep('busy');
    setError(null);
    try {
      await callApi('/api/subscription/cancel', {});
      router.refresh();
    } catch (e) {
      setError(messageOf(e));
    }
    setStep('idle');
  };

  return (
    <>
      {step === 'idle'
        ? <div className={m.acts}><button type="button" className={m.line} onClick={() => setStep('asking')}>구독 해지</button></div>
        : (
          <>
            <p className={m.small} role="status">{consequence} 해지하시겠습니까?</p>
            <div className={m.acts}>
              <button type="button" className={`${m.line} ${m.warn}`} disabled={step === 'busy'} onClick={() => void cancel()}>{step === 'busy' ? '해지하고 있습니다' : '해지하기'}</button>
              <button type="button" className={s.link} disabled={step === 'busy'} onClick={() => setStep('idle')}>계속 이용하기</button>
            </div>
          </>
        )}
      {error && <p className={s.err} role="alert">{error}</p>}
    </>
  );
}
