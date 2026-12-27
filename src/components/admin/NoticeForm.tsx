'use client';

import { useState, type FormEvent } from 'react';
import { callApi, messageOf } from '@/components/adcheck/api';
import s from '@/components/adcheck/adcheck.module.css';
import m from '@/components/member/member.module.css';

interface Target { readonly id: string; readonly hospital: string; readonly email: string }

const TITLE_MAX = 100;
const MESSAGE_MAX = 1000;

export default function NoticeForm({ members }: { members: readonly Target[] }) {
  const [target, setTarget] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [step, setStep] = useState<'edit' | 'confirm' | 'busy'>('edit');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const to = target === 'all' ? `회원 ${members.length}곳 모두` : members.find((x) => x.id === target)?.hospital ?? '';

  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setStep('edit');
    setResult(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (step === 'busy' || !target || !title.trim() || !message.trim()) return;
    if (step === 'edit') {
      setStep('confirm');
      return;
    }
    setStep('busy');
    setError(null);
    try {
      const { delivered } = await callApi<{ delivered: number }>('/api/admin/notices', { target, title: title.trim(), message: message.trim() });
      setResult(target === 'all' ? `${delivered}명에게 보냈습니다.` : `${to}에 보냈습니다.`);
      setTitle('');
      setMessage('');
      setTarget('');
    } catch (e) {
      setError(messageOf(e));
    }
    setStep('edit');
  };

  return (
    <section className={s.panel}>
      <div className={s.h}><h2 className={m.head2}>공지 보내기</h2><span>회원의 글 점검 화면 맨 위에 나옵니다</span></div>
      <form className={`${s.c} ${m.stack}`} onSubmit={(e) => void submit(e)}>
        <select className={s.field} aria-label="받는 회원" value={target} onChange={edit(setTarget)}>
          <option value="">받는 회원을 골라 주세요</option>
          <option value="all">모든 회원</option>
          {members.map((x) => <option key={x.id} value={x.id}>{x.hospital} ({x.email})</option>)}
        </select>
        <input className={s.field} aria-label="제목" placeholder="제목" maxLength={TITLE_MAX} value={title} onChange={edit(setTitle)} />
        <textarea className={s.area} style={{ minHeight: 140 }} aria-label="내용" placeholder="내용" maxLength={MESSAGE_MAX} value={message} onChange={edit(setMessage)} />
        <div className={m.acts} style={{ marginTop: 4 }}>
          <button type="submit" className={s.btn} disabled={step === 'busy' || !target || !title.trim() || !message.trim()}>
            {step === 'busy' ? '보내고 있습니다' : step === 'confirm' ? '네, 보냅니다' : '보내기'}
          </button>
          {step === 'confirm' && <span role="status">{to}에게 보냅니다. 보낸 공지는 거둘 수 없습니다.</span>}
          {result && <span role="status" className={m.ok}>{result}</span>}
        </div>
        {error && <p className={s.err} role="alert">{error}</p>}
      </form>
    </section>
  );
}
