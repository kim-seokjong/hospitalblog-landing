import type { SourceKind } from './address.ts';
import type { Finding } from './types.ts';

export type PostStatus = 'waiting' | 'clean' | 'open' | 'failed' | 'gone';
export type DailyKind = 'checked' | 'found' | 'fixed' | 'paste' | 'recheck' | 'source_changed';

export interface SourceRow {
  readonly id: string;
  readonly user_id: string;
  readonly kind: SourceKind;
  readonly address: string;
  readonly last_listed_at: string | null;
  readonly last_error: string | null;
}

export interface PostRow {
  readonly id: string;
  readonly source_id: string;
  readonly user_id: string;
  readonly url: string;
  readonly title: string | null;
  readonly published_at: string | null;
  readonly status: PostStatus;
  readonly findings: readonly Finding[];
  readonly dismissed: readonly string[];
  readonly truncated: boolean;
  readonly ai_done: boolean;
  readonly body_hash: string | null;
  readonly due: boolean;
  readonly claimed_at: string | null;
  readonly checked_at: string | null;
  readonly fail_count: number;
  readonly error: string | null;
  readonly watch_new: boolean;
  readonly alert: boolean;
}

export interface NewPost {
  readonly url: string;
  readonly title: string | null;
  readonly published_at: string | null;
}

export type PostPatch = Partial<Omit<PostRow, 'id' | 'source_id' | 'user_id' | 'url' | 'dismissed'>>;

/** 검수 데이터 저장소. 실제는 Supabase, 테스트는 메모리. */
export interface AdcheckStore {
  sources(userId: string): Promise<readonly SourceRow[]>;
  patchSource(id: string, patch: Partial<Pick<SourceRow, 'last_listed_at' | 'last_error'>>): Promise<void>;
  /** 이미 있는 주소는 건드리지 않는다. */
  addPosts(source: SourceRow, posts: readonly NewPost[], watchNew: boolean): Promise<void>;
  posts(userId: string): Promise<readonly PostRow[]>;
  claim(userId: string, limit: number): Promise<readonly PostRow[]>;
  /** 집어 갔을 때의 claimed_at 이 그대로일 때만 저장한다. 저장했으면 true. */
  finish(post: PostRow, patch: PostPatch): Promise<boolean>;
  markDue(ids: readonly string[]): Promise<void>;
  bump(userId: string, kind: DailyKind, count: number): Promise<number>;
}
