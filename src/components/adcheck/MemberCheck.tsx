'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PostView } from '@/content/lib/adcheck/view';
import { needsFix } from '@/content/lib/adcheck/types';
import { createClient } from '@/dev/lib/supabase/client';
import AuthModal from '@/hr/components/AuthModal';
import { ApiError, callApi, messageOf } from './api';
import { Notice, SiteFooter, SiteHeader } from './Chrome';
import FindingCard from './FindingCard';
import PasteCheck from './PasteCheck';
import s from './adcheck.module.css';
import { bodyFont, fontVars } from './fonts';

type Kind = 'naver_blog' | 'website';

interface SourceView {
  readonly kind: Kind;
  readonly address: string;
  readonly lastListedAt: string | null;
  readonly error: string | null;
}

interface Overview {
  readonly sources: readonly SourceView[];
  readonly posts: readonly PostView[];
  readonly remaining: number;
  readonly writer: boolean;
  readonly record: { month: number; checked: number; pasted: number; found: number; fixed: number };
}

const MEMBER_TEXT_MAX = 20_000;
/** 한 번 화면을 열어 둔 동안 이어서 검사할 묶음 수의 한계. 나머지는 아침 검사가 처리한다. */
const MAX_ROUNDS = 40;
const KIND_LABEL: Readonly<Record<Kind, string>> = { naver_blog: '블로그', website: '홈페이지' };

function day(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' }) : '';
}

function SourceForm({ kind, current, onSaved }: { kind: Kind; current?: SourceView; onSaved: () => Promise<void> }) {
  const saved = current ? (kind === 'naver_blog' ? `blog.naver.com/${current.address}` : current.address) : '';
  const [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setValue(saved), [saved]);

  const changed = value.trim() !== saved;
  const save = async () => {
    if (current && changed && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    setError(null);
    try {
      await callApi('/api/adcheck/sources', { kind, address: value });
    } catch (e) {
      setError(messageOf(e));
    }
    await onSaved();
    setBusy(false);
  };
  const id = `adcheck-${kind}`;
  const problem = error ?? (changed ? null : current?.error ?? null);
  return (
    <>
      <form className={s.src} onSubmit={(e) => { e.preventDefault(); if (!busy) void save(); }}>
        <label htmlFor={id}>{KIND_LABEL[kind]}</label>
        <input
          id={id} className={s.field} value={value} onChange={(e) => { setValue(e.target.value); setConfirming(false); }}
          placeholder={kind === 'naver_blog' ? 'blog.naver.com/병원아이디' : 'www.병원이름.com'}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"
        />
        <button type="submit" className={s.btn} disabled={busy || value.trim().length < 3}>
          {busy ? '확인하고 있습니다' : !current ? '등록' : confirming ? '바꾸겠습니다' : changed ? '주소 바꾸기' : '새 글 확인'}
        </button>
      </form>
      {confirming && <p className={s.err}>주소를 바꾸면 지금 주소의 검사 결과는 지워집니다. 바꾸시려면 한 번 더 눌러 주세요.</p>}
      {problem && <p className={s.err} role="alert">{problem}</p>}
    </>
  );
}

function PostItem({ post, onAction }: { post: PostView; onAction: (id: string, body: object) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = post.findings.filter((f) => needsFix(f) && !f.dismissed);
  const looks = post.findings.filter((f) => !needsFix(f));
  const dismissed = post.findings.filter((f) => f.dismissed);
  const tag = post.checking && !post.checkedAt ? ['검사 기다리는 중', s.wait]
    : post.level === 'urgent' ? ['먼저 수정', '']
      : post.level === 'fix' ? ['수정', '']
        : post.status === 'failed' ? ['읽지 못함', s.wait] : ['찾은 문장 없음', s.ok];
  const act = async (body: object) => {
    setBusy(true);
    await onAction(post.id, body);
    setBusy(false);
  };
  return (
    <div className={s.item}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <b>{post.title}</b>
          <span className={s.date}>{[KIND_LABEL[post.kind], day(post.publishedAt), active.length > 0 ? `고칠 문장 ${active.length}곳` : ''].filter(Boolean).join(', ')}</span>
        </span>
        <span className={`${s.tag} ${tag[1]}`}>{tag[0]}</span>
      </button>
      {open && (
        <div className={s.body}>
          {post.note && <p className={s.plain} style={{ marginBottom: 14 }}>{post.note}</p>}
          {active.map((f, i) => <FindingCard key={f.id} finding={f} no={i + 1} onDismiss={busy ? undefined : () => void act({ action: 'dismiss', findingId: f.id })} />)}
          {looks.map((f) => <FindingCard key={f.id} finding={f} />)}
          {post.truncated && <p className={s.ex}>글이 길어 앞부분 30,000자까지만 읽었습니다.</p>}
          {dismissed.length > 0 && (
            <div className={s.ex}>
              문제없는 문장으로 표시한 것 {dismissed.length}곳
              {dismissed.map((f) => (
                <div key={f.id}>{f.sentence} <button type="button" className={s.link} disabled={busy} onClick={() => void act({ action: 'restore', findingId: f.id })}>되돌리기</button></div>
              ))}
            </div>
          )}
          <div className={s.acts} style={{ marginTop: 16 }}>
            <a className={s.link} href={post.url} target="_blank" rel="noopener noreferrer">글 열기</a>
            <button type="button" className={s.link} disabled={busy || post.checking} onClick={() => void act({ action: 'recheck' })}>
              {post.checking ? '검사하고 있습니다' : '고쳤으면 다시 검사하기'}
            </button>
            {post.checkedAt && <span className={s.date}>{day(post.checkedAt)}에 읽음</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MemberCheck() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [data, setData] = useState<Overview | null>(null);
  const [gate, setGate] = useState<'login' | 'plan' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const scanningRef = useRef(false);
  const aliveRef = useRef(true);

  const load = useCallback(async (): Promise<Overview | null> => {
    try {
      const next = await callApi<Overview>('/api/adcheck/sources');
      if (!aliveRef.current) return null;
      setData(next);
      setGate(null);
      setError(null);
      return next;
    } catch (e) {
      if (!aliveRef.current) return null;
      const code = e instanceof ApiError ? e.code : null;
      if (code === 'login' || code === 'plan') setGate(code);
      else setError(messageOf(e));
      return null;
    }
  }, []);

  /** 기다리는 글이 없어질 때까지 묶음으로 검사하고, 그때마다 목록을 새로 그린다. */
  const scan = useCallback(async () => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    try {
      for (let round = 0; round < MAX_ROUNDS && aliveRef.current; round += 1) {
        const { processed } = await callApi<{ processed: number }>('/api/adcheck/scan', {});
        const next = await load();
        if (processed === 0 || !next || next.remaining === 0) break;
      }
    } catch (e) {
      if (aliveRef.current) setError(messageOf(e));
    } finally {
      scanningRef.current = false;
      if (aliveRef.current) setScanning(false);
    }
  }, [load]);

  const refresh = useCallback(async () => {
    const next = await load();
    if (next && next.remaining > 0) void scan();
  }, [load, scan]);

  useEffect(() => {
    aliveRef.current = true;
    void refresh();
    return () => { aliveRef.current = false; };
  }, [refresh]);

  const act = async (id: string, body: object) => {
    try {
      await callApi(`/api/adcheck/posts/${id}`, body);
      await refresh();
    } catch (e) {
      setError(messageOf(e));
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const read = data?.posts.filter((p) => p.checkedAt).length ?? 0;
  const bad = data?.posts.filter((p) => p.level !== null).length ?? 0;

  return (
    <>
      {gate === 'login' && (
        <div className={bodyFont}><AuthModal
          initialMode="login" onClose={() => router.push('/')}
          onSuccess={(mode) => { if (mode === 'signup') router.push('/pricing'); else void refresh(); }}
        /></div>
      )}
      <div className={`${s.page} ${fontVars}`}>
        <SiteHeader>
          {data?.writer && <Link className={s.keep} href="/app">글 작성</Link>}
          <Link className={s.keep} href="/app/subscription">구독 관리</Link>
          <button type="button" className={s.link} onClick={() => void logout()}>로그아웃</button>
        </SiteHeader>
        <main className={s.main}>
          <div className={s.w}>
            <h1 className={s.title}>우리 병원 글 점검</h1>
            {error && <p className={s.err} role="alert">{error}</p>}
            {!data && !gate && !error && <p className={s.plain}>불러오고 있습니다.</p>}
            {gate === 'plan' && (
              <div className={s.join}>
                <p>병원을 등록하시면 이 화면에서 블로그와 홈페이지 글을 검사하실 수 있습니다.</p>
                <Link className={s.btn} href="/pricing">우리 병원 등록하기</Link>
              </div>
            )}
            {data && (
              <>
                <section className={s.panel}>
                  <div className={s.h}><h2 style={{ font: 'inherit', letterSpacing: 0 }}>검사할 주소</h2><span>매일 아침 새 글이 있는지 확인합니다</span></div>
                  <div className={s.c}>
                    {(['naver_blog', 'website'] as const).map((kind) => (
                      <SourceForm key={kind} kind={kind} current={data.sources.find((x) => x.kind === kind)} onSaved={refresh} />
                    ))}
                  </div>
                </section>

                <section className={s.panel}>
                  <div className={s.h}>
                    <h2 style={{ font: 'inherit', letterSpacing: 0 }}>{bad > 0 ? `고칠 글 ${bad}편` : '올린 글'}</h2>
                    <span aria-live="polite">{scanning ? `글을 읽고 있습니다. ${data.remaining}편 남았습니다` : `읽은 글 ${read}편`}</span>
                  </div>
                  {data.posts.length === 0
                    ? <div className={s.c}><p className={s.plain}>위에 블로그나 홈페이지 주소를 등록하시면 올라가 있는 글을 검사합니다.</p></div>
                    : data.posts.map((p) => <PostItem key={p.id} post={p} onAction={act} />)}
                </section>

                <section className={s.panel}>
                  <div className={s.h}><h2 style={{ font: 'inherit', letterSpacing: 0 }}>올리기 전 글 검사</h2><span>붙여넣은 글은 저장하지 않습니다</span></div>
                  <div className={s.pane}>
                    <PasteCheck maxChars={MEMBER_TEXT_MAX} before={<p className={s.plain}>글을 붙여넣고 검사하기를 누르시면 고칠 문장과 바꿔 쓸 문장이 여기에 나옵니다.</p>} />
                  </div>
                </section>

                <section className={s.panel}>
                  <div className={s.h}><h2 style={{ font: 'inherit', letterSpacing: 0 }}>{data.record.month}월 점검 기록</h2></div>
                  <div className={`${s.c} ${s.nums}`}>
                    <div><strong>{data.record.checked}</strong>글을 읽은 횟수</div>
                    <div><strong>{data.record.found}</strong>찾은 문장</div>
                    <div><strong>{data.record.fixed}</strong>고쳐진 문장</div>
                    <div><strong>{data.record.pasted}</strong>올리기 전 검사</div>
                  </div>
                </section>
              </>
            )}
          </div>
        </main>
        <Notice />
        <SiteFooter />
      </div>
    </>
  );
}
