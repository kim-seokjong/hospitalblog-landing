import { createHash } from 'node:crypto';
import { reviewWithAi } from './ai-read.ts';
import type { AiOutcome } from './ai-rewrite.ts';
import { fetchPostText, listPosts, type ListResult, type PostText } from './fetch-post.ts';
import { inspectText, sortFindings } from './inspect.ts';
import { normalizeText } from './sentences.ts';
import type { AdcheckStore, PostPatch, PostRow, SourceRow } from './store.ts';
import { needsFix, type Finding } from './types.ts';

export const SCAN_BATCH = 3;
export const MAX_FAILS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 하루에 다시 읽어 볼 글 수. */
const RECHECK_OPEN = 30;
const RECHECK_SITE = 5;

export interface ScanDeps {
  readonly store: AdcheckStore;
  readonly now?: () => Date;
  readonly fetchText?: (kind: SourceRow['kind'], url: string) => Promise<PostText>;
  readonly list?: (source: SourceRow) => Promise<ListResult>;
  readonly improve?: (text: string, findings: readonly Finding[]) => Promise<AiOutcome>;
}

export function activeFindings(findings: readonly Finding[], dismissed: readonly string[]): readonly Finding[] {
  const hidden = new Set(dismissed);
  return findings.filter((f) => needsFix(f) && !hidden.has(f.id));
}

function hashOf(text: string): string {
  return createHash('sha256').update(text.replace(/\s+/g, '')).digest('hex');
}

/**
 * 전에 다듬어 둔 결과를 이어받는다.
 * AI 답은 매번 조금씩 다르다. 문장이 그대로인데 결과가 바뀌거나 사라지면 「고쳤다」로 잘못 센다.
 */
export function carryOver(text: string, fresh: readonly Finding[], previous: readonly Finding[]): readonly Finding[] {
  const before = new Map(previous.map((f) => [f.id, f]));
  const flat = normalizeText(text).replace(/\s+/g, ' ');
  const freshIds = new Set(fresh.map((f) => f.id));
  const kept = previous.filter((f) => f.by === 'ai' && !freshIds.has(f.id) && flat.includes(f.sentence));
  return sortFindings([...fresh.map((f) => before.get(f.id) ?? f), ...kept]);
}

export interface PostOutcome {
  readonly patch: PostPatch;
  readonly checked: boolean;
  readonly found: number;
  readonly fixed: number;
}

function failedOutcome(post: PostRow, reason: string, now: string): PostOutcome {
  if (reason === 'not_found') {
    const open = activeFindings(post.findings, post.dismissed).length;
    return {
      patch: { status: 'gone', due: false, claimed_at: null, checked_at: now, error: reason, alert: false },
      checked: false, found: 0, fixed: open,
    };
  }
  const fails = post.fail_count + 1;
  // 한 번이라도 읽은 글은 지난 결과를 그대로 둔다. 잠깐 안 열린 것을 「문제없음」으로 바꾸지 않는다.
  const status = post.checked_at && post.status !== 'failed' ? post.status : fails >= MAX_FAILS || reason !== 'unreachable' ? 'failed' : 'waiting';
  return {
    patch: { status, due: status === 'waiting', claimed_at: null, fail_count: fails, error: reason },
    checked: false, found: 0, fixed: 0,
  };
}

export async function inspectPost(post: PostRow, kind: SourceRow['kind'], deps: ScanDeps): Promise<PostOutcome> {
  const now = (deps.now?.() ?? new Date()).toISOString();
  const page = await (deps.fetchText ?? fetchPostText)(kind, post.url);
  if (!page.ok) return failedOutcome(post, page.reason, now);

  const text = post.title && kind === 'naver_blog' ? `${post.title}\n\n${page.text}` : page.text;
  const hash = hashOf(text);
  const base = {
    due: false, claimed_at: null, checked_at: now, fail_count: 0, error: null,
    truncated: page.truncated, body_hash: hash, title: post.title ?? page.title,
  } as const;
  const wasRead = post.body_hash !== null;
  const same = post.body_hash === hash;
  const carried = carryOver(text, inspectText(text).findings, wasRead ? post.findings : []);
  const skipAi = same && post.ai_done;
  const improved = skipAi
    ? { findings: carried, aiDone: true }
    : await (deps.improve ?? reviewWithAi)(text, carried);
  // 문장이 그대로면 전에 보여 준 판정과 고친 문장을 유지한다. 글이 바뀌어 AI 가 풀어 준 문장까지 되살리지는 않는다.
  const judged = new Map(improved.findings.map((f) => [f.id, needsFix(f)]));
  const standing = post.findings.filter((f) => judged.has(f.id) && (judged.get(f.id) || !needsFix(f)));
  const findings = wasRead && post.ai_done ? carryOver(text, improved.findings, standing) : improved.findings;

  const active = activeFindings(findings, post.dismissed);
  const known = new Set(post.findings.map((f) => f.id));
  const present = new Set(findings.map((f) => f.id));
  const added = active.filter((f) => !known.has(f.id)).length;
  // 판단이 바뀌어 빠진 문장은 원장이 고친 것이 아니다.
  const flat = normalizeText(text).replace(/\s+/g, ' ');
  const fixed = activeFindings(post.findings, post.dismissed).filter((f) => !present.has(f.id) && !flat.includes(f.sentence)).length;
  const isNewsworthy = added > 0 && (post.watch_new || wasRead);
  return {
    patch: {
      ...base, findings, ai_done: improved.aiDone, status: active.length > 0 ? 'open' : 'clean',
      watch_new: false, alert: active.length > 0 && (post.alert || isNewsworthy),
    },
    checked: true, found: added, fixed,
  };
}

/** 검사할 글을 한 묶음 처리한다. 남은 것이 있으면 화면이나 크론이 다시 부른다. */
export async function scanBatch(userId: string, deps: ScanDeps, limit = SCAN_BATCH): Promise<number> {
  const { store } = deps;
  const [claimed, sources] = await Promise.all([store.claim(userId, limit), store.sources(userId)]);
  const kinds = new Map(sources.map((s) => [s.id, s.kind]));
  const results = await Promise.all(claimed.map(async (post) => {
    const kind = kinds.get(post.source_id);
    if (!kind) return null;
    const outcome = await inspectPost(post, kind, deps).catch((error: unknown) => {
      console.error('[adcheck] 글 검사 실패:', post.id, error instanceof Error ? error.message : error);
      return failedOutcome(post, 'unreachable', (deps.now?.() ?? new Date()).toISOString());
    });
    return (await store.finish(post, outcome.patch)) ? outcome : null;
  }));
  const done = results.filter((r): r is PostOutcome => r !== null);
  const sum = (pick: (r: PostOutcome) => number) => done.reduce((n, r) => n + pick(r), 0);
  for (const [kind, count] of [
    ['checked', sum((r) => (r.checked ? 1 : 0))], ['found', sum((r) => r.found)], ['fixed', sum((r) => r.fixed)],
  ] as const) {
    if (count > 0) await store.bump(userId, kind, count);
  }
  return claimed.length;
}

/** 새 글이 있는지 목록을 읽는다. 첫 목록은 「새 글」로 치지 않는다. */
export async function refreshSource(source: SourceRow, deps: ScanDeps): Promise<boolean> {
  const listed = await (deps.list ?? listPosts)(source);
  if (!listed.ok) {
    await deps.store.patchSource(source.id, { last_error: listed.reason });
    return false;
  }
  await deps.store.addPosts(source, listed.posts, source.last_listed_at !== null);
  await deps.store.patchSource(source.id, { last_error: null, last_listed_at: (deps.now?.() ?? new Date()).toISOString() });
  return true;
}

/** 고쳤는지 볼 글과, 슬쩍 바뀌었을 수 있는 홈페이지 쪽을 고른다. */
export function pickRechecks(posts: readonly PostRow[], sources: readonly SourceRow[], now: Date): readonly string[] {
  const site = new Set(sources.filter((s) => s.kind === 'website').map((s) => s.id));
  const age = (p: PostRow) => now.getTime() - new Date(p.checked_at ?? 0).getTime();
  const old = posts.filter((p) => !p.due && age(p) > DAY_MS * 0.8).sort((a, b) => age(b) - age(a));
  const open = old.filter((p) => p.status === 'open').slice(0, RECHECK_OPEN);
  const quiet = old.filter((p) => p.status !== 'open' && p.status !== 'gone' && site.has(p.source_id)).slice(0, RECHECK_SITE);
  return [...open, ...quiet].map((p) => p.id);
}

/** 매일 아침 회원 한 곳을 살핀다. deadline 이 지나면 남은 글은 다음 차례로 넘긴다. */
export async function watchUser(userId: string, deps: ScanDeps, deadline: number): Promise<void> {
  const { store } = deps;
  const sources = await store.sources(userId);
  await Promise.all(sources.map((source) => refreshSource(source, deps)));
  const rechecks = pickRechecks(await store.posts(userId), sources, deps.now?.() ?? new Date());
  if (rechecks.length > 0) await store.markDue(rechecks);
  while (Date.now() < deadline) {
    if ((await scanBatch(userId, deps)) === 0) break;
  }
}
