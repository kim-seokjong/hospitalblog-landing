'use client';

import { useState } from 'react';
import s from '@/components/adcheck/adcheck.module.css';
import { createClient } from '@/dev/lib/supabase/client';

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  const logout = async () => {
    setBusy(true);
    try {
      await createClient().auth.signOut();
    } finally {
      // 다른 회원의 화면이 남지 않게 통째로 새로 연다.
      window.location.assign('/');
    }
  };
  return <button type="button" className={s.link} disabled={busy} onClick={() => void logout()}>로그아웃</button>;
}
