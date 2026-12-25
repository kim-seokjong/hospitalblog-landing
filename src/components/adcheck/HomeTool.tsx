'use client';

import Link from 'next/link';
import { useState, type KeyboardEvent } from 'react';
import { needsFix, type Finding } from '@/content/lib/adcheck/types';
import { callApi, messageOf } from './api';
import FindingCard from './FindingCard';
import PasteCheck from './PasteCheck';
import s from './adcheck.module.css';

const GUEST_TEXT_MAX = 2_000;

const EXAMPLES = [
  { why: '「최고」는 최상급 표현입니다', old: '저희 병원은 대구 최고의 임플란트 병원입니다.', next: '저희 병원은 대구에서 임플란트 진료를 하고 있습니다.' },
  { why: '부작용이 없다고 단정했습니다', old: '부작용이 없는 시술이라 누구나 안심하고 받으실 수 있습니다.', next: '시술 뒤 붓거나 아플 수 있어, 받으시기 전에 부작용부터 설명해 드립니다.' },
  { why: '치료 후기를 광고에 썼습니다', old: '실제 치료 후기를 보시면 만족도를 확인하실 수 있습니다.', next: '치료 과정과 주의하실 점은 상담 때 자세히 안내해 드립니다.' },
] as const;

function PasteExample() {
  return (
    <>
      <div className={s.lab}>이렇게 알려 드립니다</div>
      {EXAMPLES.map((x, i) => (
        <div className={s.fix} key={x.old}>
          <div className={s.why}>{i + 1}. {x.why}</div>
          <div className={s.old}>{x.old}</div>
          <div className={s.new}>{x.next}</div>
        </div>
      ))}
      <p className={s.ex}>가상의 병원 글로 만든 예시입니다.</p>
    </>
  );
}

function PostsExample() {
  return (
    <>
      <div className={s.lab}>이렇게 알려 드립니다</div>
      <div className={s.post}>
        <div className={s.t}>임플란트 100% 성공, 이제 걱정하지 마세요<span>먼저 수정</span></div>
        <div className={s.why} style={{ marginTop: 6 }}>치료 결과를 보장하는 말입니다</div>
        <div className={s.new}>임플란트를 오래 쓰려면 알아 둘 관리 방법</div>
      </div>
      <div className={s.post}>
        <div className={s.t}>우리 치과를 소개합니다<span>수정</span></div>
        <div className={s.why} style={{ marginTop: 6 }}>「최고」는 최상급 표현입니다</div>
        <div className={s.new}>저희 병원은 대구에서 임플란트 진료를 하고 있습니다.</div>
      </div>
      <div className={s.post}><div className={s.t}>스케일링 받기 전에 알아 둘 점<span className={s.ok}>찾은 문장 없음</span></div></div>
      <p className={s.ex}>가상의 병원으로 만든 예시입니다.</p>
    </>
  );
}

interface PreviewPost {
  readonly url: string;
  readonly title: string;
  readonly findings: readonly (Finding & { locked: boolean })[];
}

function BlogCheck() {
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<readonly PreviewPost[] | null>(null);

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      setPosts((await callApi<{ posts: PreviewPost[] }>('/api/adcheck/preview-blog', { address })).posts);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const bad = posts?.filter((p) => p.findings.some(needsFix)).length ?? 0;

  return (
    <>
      <div className={s.in}>
        <form onSubmit={(e) => { e.preventDefault(); if (!busy) void check(); }}>
          <div className={s.lab}><label htmlFor="adcheck-blog">병원 네이버 블로그 주소</label></div>
          <input
            id="adcheck-blog" className={s.field} value={address} onChange={(e) => setAddress(e.target.value)}
            placeholder="blog.naver.com/병원아이디" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"
          />
          <div className={s.row}>
            <span className={s.count}>최근 글 3편을 읽어 봅니다</span>
            <button type="submit" className={s.btn} disabled={busy || address.trim().length < 3}>{busy ? '글을 읽고 있습니다' : '검사하기'}</button>
          </div>
        </form>
        {error && <p className={s.err} role="alert">{error}</p>}
        <p style={{ marginTop: 22, color: '#3d4149' }}>병원을 등록하시면 블로그와 홈페이지 글을 더 많이 열어 보고, 급한 글부터 위에 보여 드립니다.</p>
      </div>
      <div className={s.out} aria-live="polite" aria-busy={busy}>
        {!posts ? <PostsExample /> : (
          <>
            <div className={s.lab}>{bad > 0 ? `최근 글 ${posts.length}편 가운데 ${bad}편에 고칠 문장이 있습니다` : `최근 글 ${posts.length}편에서 고칠 문장을 찾지 못했습니다`}</div>
            {posts.map((p) => {
              const fixes = p.findings.filter(needsFix);
              const label = fixes.some((f) => f.level === 'urgent') ? '먼저 수정' : '수정';
              return (
                <div className={s.post} key={p.url}>
                  <div className={s.t}>
                    <a href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a>
                    {fixes.length > 0 ? <span>{label}</span> : <span className={s.ok}>찾은 문장 없음</span>}
                  </div>
                  {fixes.length > 0 && <div style={{ marginTop: 12 }}>{fixes.map((f) => <FindingCard key={f.id} finding={f} />)}</div>}
                </div>
              );
            })}
            <div className={s.join}>
              <p>병원을 등록하시면 지난 글과 홈페이지까지 검사하고, 새 글도 지켜봅니다.</p>
              <Link className={s.btn} href="/pricing">우리 병원 등록하기</Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}

const TABS = ['글 붙여넣기', '이미 올린 글 검사'] as const;

export default function HomeTool() {
  const [tab, setTab] = useState(0);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = 1 - tab;
    setTab(next);
    document.getElementById(`adcheck-tab-${next}`)?.focus();
  };
  return (
    <div className={s.tool} id="tool">
      <div className={s.tabs} role="tablist" aria-label="검사 방법">
        {TABS.map((label, i) => (
          <button
            key={label} type="button" role="tab" id={`adcheck-tab-${i}`} aria-controls={`adcheck-pane-${i}`}
            aria-selected={tab === i} tabIndex={tab === i ? 0 : -1} onClick={() => setTab(i)} onKeyDown={onKey}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={s.pane} id="adcheck-pane-0" role="tabpanel" aria-labelledby="adcheck-tab-0" hidden={tab !== 0}>
        <PasteCheck maxChars={GUEST_TEXT_MAX} before={<PasteExample />} />
      </div>
      <div className={s.pane} id="adcheck-pane-1" role="tabpanel" aria-labelledby="adcheck-tab-1" hidden={tab !== 1}>
        <BlogCheck />
      </div>
    </div>
  );
}
