export interface MemberProfile {
  readonly id: string;
  readonly email: string | null;
  readonly plan: string | null;
  readonly plan_expires_at: string | null;
}

export interface MemberReader {
  /** 오래 못 살핀 주소부터, from 번째에서 최대 PAGE_SIZE 개의 회원 번호. */
  readonly userIds: (from: number) => Promise<readonly string[]>;
  readonly profiles: (ids: readonly string[]) => Promise<readonly MemberProfile[]>;
}

export const PAGE_SIZE = 1000;
const PROFILE_CHUNK = 100;

/**
 * 살필 회원을 오래 못 살핀 순서로 고른다.
 * 해지한 회원의 주소는 살핀 날짜가 다시 바뀌지 않아 늘 맨 앞에 선다. 앞 1,000개만 보면 쓰는 회원이 밀려나므로 끝까지 읽고 거른다.
 */
export async function membersToWatch(
  reader: MemberReader, isMember: (profile: MemberProfile) => boolean,
): Promise<readonly MemberProfile[]> {
  let ids: readonly string[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await reader.userIds(from);
    ids = [...ids, ...page];
    if (page.length < PAGE_SIZE) break;
  }
  const ordered = [...new Set(ids)];
  const chunks = Array.from({ length: Math.ceil(ordered.length / PROFILE_CHUNK) }, (_, i) =>
    ordered.slice(i * PROFILE_CHUNK, (i + 1) * PROFILE_CHUNK));
  const byId = new Map<string, MemberProfile>();
  for (const chunk of chunks) {
    for (const profile of await reader.profiles(chunk)) byId.set(profile.id, profile);
  }
  return ordered.flatMap((id) => {
    const profile = byId.get(id);
    return profile && isMember(profile) ? [profile] : [];
  });
}
