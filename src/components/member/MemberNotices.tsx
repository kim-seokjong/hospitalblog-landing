'use client';

import { useEffect, useState } from 'react';
import s from '@/components/adcheck/adcheck.module.css';
import { koDate } from './format';
import m from './member.module.css';

interface Notice {
  readonly id: string;
  readonly title: string;
  readonly message: string;
  readonly is_read: boolean;
  readonly created_at: string;
}

const SHOWN = 3;

/** 관리자가 보낸 공지 가운데 아직 확인하지 않은 것. 못 불러오면 글 점검을 막지 않고 조용히 비운다. */
export default function MemberNotices() {
  const [notices, setNotices] = useState<readonly Notice[]>([]);

  useEffect(() => {
    let alive = true;
    fetch('/api/notifications', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<{ notifications?: Notice[] }>) : null))
      .then((data) => { if (alive) setNotices((data?.notifications ?? []).filter((n) => !n.is_read)); })
      .catch((error: unknown) => console.error('[알림] 불러오지 못함:', error));
    return () => { alive = false; };
  }, []);

  const confirm = async (id: string) => {
    try {
      const res = await fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      if (res.ok) setNotices((list) => list.filter((n) => n.id !== id));
    } catch (error) {
      console.error('[알림] 확인 처리 실패:', error);
    }
  };

  return (
    <>
      {notices.slice(0, SHOWN).map((n) => (
        <section key={n.id} className={m.notice}>
          <b>{n.title}</b> <span className={s.date}>{koDate(n.created_at)}</span>
          <p>{n.message}</p>
          <button type="button" className={s.link} onClick={() => void confirm(n.id)}>확인했습니다</button>
        </section>
      ))}
    </>
  );
}
