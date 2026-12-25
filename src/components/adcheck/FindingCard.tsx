'use client';

import { useState } from 'react';
import type { Finding } from '@/content/lib/adcheck/types';
import s from './adcheck.module.css';

export function CopyButton({ text, label = '고친 문장 복사' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('done');
    } catch {
      setState('fail');
    }
    setTimeout(() => setState('idle'), 1800);
  };
  return (
    <button type="button" className={s.copy} onClick={() => void copy()} aria-live="polite">
      {state === 'done' ? '복사했습니다' : state === 'fail' ? '글을 직접 선택해 복사해 주세요' : label}
    </button>
  );
}

interface FindingCardProps {
  readonly finding: Finding & { readonly locked?: boolean };
  readonly no?: number;
  readonly onDismiss?: () => void;
}

export default function FindingCard({ finding, no, onDismiss }: FindingCardProps) {
  const look = finding.level === 'look';
  return (
    <div className={s.fix}>
      <div className={look ? s.look : s.why}>
        {no ? `${no}. ` : ''}{finding.reasons.join(', ')}
      </div>
      {look ? (
        <div className={s.plain}>{finding.sentence}<br />쓰임에 따라 괜찮을 수 있는 문장입니다. 한 번 확인해 주세요.</div>
      ) : (
        <>
          <div className={s.old}>{finding.sentence}</div>
          {finding.locked ? (
            <div className={s.plain}>고친 문장은 병원을 등록하시면 볼 수 있습니다.</div>
          ) : finding.suggestion ? (
            <div className={s.new}>{finding.suggestion}</div>
          ) : (
            <div className={s.new}>이 문장은 빼시는 것이 좋습니다.</div>
          )}
        </>
      )}
      <div className={s.acts}>
        {!look && finding.suggestion && <CopyButton text={finding.suggestion} />}
        {onDismiss && !look && (
          <button type="button" className={s.link} style={{ marginTop: 9 }} onClick={onDismiss}>
            문제없는 문장으로 표시
          </button>
        )}
      </div>
    </div>
  );
}
