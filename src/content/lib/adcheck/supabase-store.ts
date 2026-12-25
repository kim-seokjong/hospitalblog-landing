import type { SupabaseClient } from '@supabase/supabase-js';
import { kstDayKey } from '../blog-check-limits.ts';
import type { AdcheckStore, PostRow, SourceRow } from './store.ts';

const MAX_ROWS = 300;

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error || result.data === null) throw new Error(`${what} 실패: ${result.error?.message ?? '빈 응답'}`);
  return result.data;
}

function check(result: { error: { message: string } | null }, what: string): void {
  if (result.error) throw new Error(`${what} 실패: ${result.error.message}`);
}

/** db 는 service role 클라이언트여야 한다. 회원 구분은 전부 userId 조건으로 한다. */
export function createSupabaseStore(db: SupabaseClient): AdcheckStore {
  return {
    async sources(userId) {
      return unwrap(await db.from('adcheck_sources').select('*').eq('user_id', userId).order('kind'), '주소 조회') as SourceRow[];
    },
    async patchSource(id, patch) {
      check(await db.from('adcheck_sources').update(patch).eq('id', id), '주소 갱신');
    },
    async addPosts(source, posts, watchNew) {
      const rows = posts.map((p) => ({ ...p, title: p.title?.slice(0, 300) ?? null, source_id: source.id, user_id: source.user_id, watch_new: watchNew }));
      if (rows.length === 0) return;
      check(await db.from('adcheck_posts').upsert(rows, { onConflict: 'source_id,url', ignoreDuplicates: true }), '글 추가');
    },
    async posts(userId) {
      return unwrap(
        await db.from('adcheck_posts').select('*').eq('user_id', userId)
          .order('published_at', { ascending: false, nullsFirst: false }).order('created_at').limit(MAX_ROWS),
        '글 조회',
      ) as PostRow[];
    },
    async claim(userId, limit) {
      return unwrap(await db.rpc('adcheck_claim_posts', { p_user: userId, p_limit: limit }), '글 선점') as PostRow[];
    },
    async finish(post, patch) {
      const rows = unwrap(
        await db.from('adcheck_posts').update(patch).eq('id', post.id).eq('claimed_at', post.claimed_at ?? '').select('id'),
        '검사 결과 저장',
      ) as { id: string }[];
      return rows.length > 0;
    },
    async markDue(ids) {
      if (ids.length === 0) return;
      check(await db.from('adcheck_posts').update({ due: true, claimed_at: null }).in('id', [...ids]), '다시 검사 예약');
    },
    async bump(userId, kind, count) {
      return unwrap(await db.rpc('adcheck_bump', { p_user: userId, p_day: kstDayKey(), p_kind: kind, p_count: count }), '점검 기록') as number;
    },
  };
}
