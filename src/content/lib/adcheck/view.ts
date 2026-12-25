import { failureText } from './fetch-post.ts';
import { activeFindings } from './scan-service.ts';
import type { PostRow, PostStatus, SourceRow } from './store.ts';
import type { Finding, FindingLevel } from './types.ts';

export interface PostView {
  readonly id: string;
  readonly kind: SourceRow['kind'];
  readonly url: string;
  readonly title: string;
  readonly publishedAt: string | null;
  readonly checkedAt: string | null;
  readonly status: PostStatus;
  readonly checking: boolean;
  readonly level: FindingLevel | null;
  readonly findings: readonly (Finding & { readonly dismissed: boolean })[];
  readonly truncated: boolean;
  readonly note: string | null;
}

/**
 * 화면에 보일 글 목록. 급한 글부터.
 * 홈페이지는 같은 문장이 여러 쪽에 되풀이된다. 처음 나온 쪽에만 보여 준다.
 */
export function toPostViews(posts: readonly PostRow[], sources: readonly SourceRow[]): readonly PostView[] {
  const kinds = new Map(sources.map((s) => [s.id, s.kind]));
  const shown = new Set<string>();
  const views = posts.flatMap((p): PostView[] => {
    const kind = kinds.get(p.source_id);
    if (!kind || p.status === 'gone') return [];
    const own = p.findings.filter((f) => {
      const key = `${p.source_id}:${f.id}`;
      if (kind !== 'website') return true;
      if (shown.has(key)) return false;
      shown.add(key);
      return true;
    });
    const active = activeFindings(own, p.dismissed);
    return [{
      id: p.id, kind, url: p.url, title: p.title || p.url, publishedAt: p.published_at, checkedAt: p.checked_at,
      status: p.status === 'open' && active.length === 0 ? 'clean' : p.status,
      checking: p.due,
      level: active.length === 0 ? null : active.some((f) => f.level === 'urgent') ? 'urgent' : 'fix',
      findings: own.map((f) => ({ ...f, dismissed: p.dismissed.includes(f.id) })),
      truncated: p.truncated,
      note: p.error ? failureText(p.error) : null,
    }];
  });
  const rank = (v: PostView) => (v.level === 'urgent' ? 0 : v.level === 'fix' ? 1 : v.status === 'failed' ? 2 : 3);
  return [...views].sort((a, b) => rank(a) - rank(b));
}
