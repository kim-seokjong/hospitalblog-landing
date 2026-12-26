import { createHash } from 'node:crypto';
import { extractBlogId, type BlogSearchItem } from '../clinic-diagnosis/blog-discovery.ts';
import type { LocalPlace } from '../clinic-diagnosis/naver-local.ts';
import { normalizeClinicName, splitAddress, splitRegionHint } from '../clinic-diagnosis/registry.ts';
import type { ClinicCandidate, ClinicLookupOutcome } from '../clinic-diagnosis/types.ts';

/**
 * 병원 이름 → 주소가 붙은 목록.
 *
 * 병원 명부에는 최근 연 곳이 빠져 있다(2026-12-26 실측: 대구 정토한의원이 없어 세종의 같은 이름
 * 병원 하나로 정해졌다). 그래서 네이버에 등록된 같은 이름 병원을 합치고, 한 곳뿐이어도 고르게 한다.
 */

export const NAVER_ID_PREFIX = 'naver:';
const MEDICAL = /병원|의원|한의원|치과|한방|의료/;

export interface FoundClinics {
  readonly candidates: readonly ClinicCandidate[];
  readonly message: string;
}

/** 시·도 표기와 층·호가 달라도 같은 자리면 같은 값. 길 이름을 못 읽으면 ''. */
export function roadKey(address: string): string {
  const hit = /([가-힣0-9·.]+(?:로|길))\s*(\d+(?:-\d+)?)/.exec(address ?? '');
  return hit ? `${hit[1]}${hit[2]}` : '';
}

export function fromLocalPlace(place: LocalPlace): ClinicCandidate | null {
  const address = place.roadAddress || place.address;
  const { province, region } = splitAddress(address);
  if (!MEDICAL.test(place.category) || !province) return null;
  const hash = createHash('sha256').update(`${place.name}|${address}`).digest('hex').slice(0, 16);
  return {
    mngNo: `${NAVER_ID_PREFIX}${hash}`,
    name: place.name, roadAddress: place.roadAddress, lotAddress: place.address, region, province,
    subjects: [], specialty: '', institutionType: '', phone: '', active: true, statusLabel: '', openedOn: '', closedOn: '',
  };
}

/** 이름과 지역이 맞는 네이버 등록 병원. */
export function localClinics(places: readonly LocalPlace[], rawName: string, rawRegion: string): readonly ClinicCandidate[] {
  const query = splitRegionHint(rawName, rawRegion);
  const target = normalizeClinicName(query.name);
  if (target.length < 2) return [];
  const byId = new Map<string, ClinicCandidate>();
  for (const place of places) {
    const clinic = fromLocalPlace(place);
    if (!clinic || !normalizeClinicName(clinic.name).includes(target)) continue;
    // 「대구광역시」와 「대구」처럼 표기가 달라 줄인 이름으로 견준다.
    const where = query.region.replace(/(특별자치도|특별자치시|특별시|광역시)/g, '').split(/\s+/).filter(Boolean);
    if (where.every((w) => `${clinic.roadAddress} ${clinic.lotAddress}`.includes(w))) byId.set(clinic.mngNo, clinic);
  }
  return [...byId.values()];
}

function messageOf(outcome: ClinicLookupOutcome, hasLocal: boolean): string {
  if (hasLocal) return '우리 병원 주소를 골라 주세요.';
  switch (outcome.kind) {
    case 'resolved': return '우리 병원 주소를 골라 주세요. 다르면 지역을 함께 넣어 다시 찾아 주세요.';
    case 'ambiguous': return outcome.truncated ? '같은 이름이 많습니다. 안 보이면 지역을 함께 넣어 주세요.' : '우리 병원 주소를 골라 주세요.';
    case 'region_miss': return `${outcome.region}에는 없고, 다른 지역에 같은 이름이 있습니다.`;
    case 'closed_only': return '같은 이름이 폐업으로 등록되어 있습니다. 지금 쓰는 이름으로 다시 넣어 주세요.';
    case 'needs_region': return '같은 이름이 많습니다. 구나 시를 함께 넣어 주세요.';
    case 'unavailable': return '그 이름으로 병원을 찾지 못했습니다. 정식 이름인지 보시고, 지역을 함께 넣어 다시 찾아 주세요.';
    default: return '그 이름으로 등록된 병원을 찾지 못했습니다. 간판 이름과 등록된 이름이 다를 수 있으니 정식 이름으로 넣어 주세요.';
  }
}

/** 명부에서 찾은 곳에 네이버에만 있는 곳을 더한다. */
export function mergeClinics(outcome: ClinicLookupOutcome, local: readonly ClinicCandidate[]): FoundClinics {
  const listed = outcome.kind === 'resolved' ? [outcome.clinic] : 'candidates' in outcome ? outcome.candidates : [];
  const known = new Set(listed.filter((c) => c.active).map((c) => roadKey(c.roadAddress || c.lotAddress)).filter(Boolean));
  const added = local.filter((c) => !known.has(roadKey(c.roadAddress || c.lotAddress)));
  // 지역이 어긋난 명부 결과보다 지역까지 맞는 네이버 결과가 먼저다.
  const candidates = outcome.kind === 'region_miss' || outcome.kind === 'closed_only' ? [...added, ...listed] : [...listed, ...added];
  return { candidates, message: messageOf(outcome, added.length > 0) };
}

/** 두 주소가 서로 다른 자리임이 분명한가. 하나라도 못 읽으면 모르는 것이라 false. */
export function isElsewhere(a: string, b: string): boolean {
  const [x, y] = [roadKey(a), roadKey(b)];
  return x !== '' && y !== '' && x !== y;
}

/** 이름과 자리가 모두 같은 네이버 등록 병원의 대표 주소. 같은 건물의 다른 병원은 이름에서 걸러진다. */
export function linkAt(places: readonly LocalPlace[], clinic: ClinicCandidate): string | null {
  // 「라스트치과의원」과 「라스트치과」는 같은 곳으로 본다.
  const plain = (value: string) => normalizeClinicName(value).replace(/(의원|병원)$/u, '');
  const name = plain(clinic.name);
  const spot = roadKey(clinic.roadAddress || clinic.lotAddress);
  if (!name || !spot) return null;
  return places.find((p) => Boolean(p.link) && plain(p.name) === name && roadKey(p.roadAddress || p.address) === spot)?.link ?? null;
}

const NOT_OWN_BLOG = /체험단|리뷰|후기|추천|맛집|모음/;
const OWN_BLOG_POSTS = 3;
/** 여러 도시에 있는 구. 시·도 이름까지 나와야 같은 곳으로 본다. */
const SHARED_GU = /^(?:[중동서남북]구|강서구)$/;

/**
 * 블로그 이름에 병원 이름이 통째로 들어 있는 블로그. 「고생 많으셨죠? 가나한의원에서 끝내세요」처럼
 * 이름이 문장이고 글 제목에 병원 이름을 안 쓰는 곳은 이렇게만 찾아진다. 글에 지역이 나와야 한다.
 */
export function namedBlogs(items: readonly BlogSearchItem[], clinic: ClinicCandidate): readonly string[] {
  const name = normalizeClinicName(clinic.name);
  const last = regionToMatch(clinic).split(/\s+/).pop() ?? '';
  const area = last.length > 2 ? last.replace(/[구군시]$/u, '') : last;
  const city = SHARED_GU.test(last) ? regionToMatch({ region: '', province: clinic.province }) : '';
  if (name.length < 3 || area.length < 2) return [];
  // 「봄의원」이 「새봄의원」에 걸리지 않게 앞 글자가 한글이면 다른 이름으로 본다.
  const whole = new RegExp(`(?<![가-힣])${[...name].map((ch) => ch.replace(/[.*+?^${}()|[\]\\/]/, '\\$&')).join('\\s*')}`, 'iu');
  const found = new Map<string, { posts: number; here: number }>();
  for (const item of items) {
    const id = extractBlogId(item.bloggerLink) ?? extractBlogId(item.link);
    if (!id || NOT_OWN_BLOG.test(item.bloggerName) || !whole.test(item.bloggerName)) continue;
    const seen = found.get(id) ?? { posts: 0, here: 0 };
    const text = `${item.title} ${item.description ?? ''}`;
    const here = text.includes(area) && text.includes(city);
    found.set(id, { posts: seen.posts + 1, here: seen.here + (here ? 1 : 0) });
  }
  return [...found].filter(([, v]) => v.posts >= OWN_BLOG_POSTS && v.here > 0).sort((a, b) => b[1].posts - a[1].posts).map(([id]) => id);
}

/** 구·군이 없는 세종 같은 곳은 시·도 이름으로 지역을 대조한다. 빈 값으로 두면 다른 지역 병원이 섞인다. */
export function regionToMatch(clinic: Pick<ClinicCandidate, 'region' | 'province'>): string {
  return clinic.region || clinic.province.replace(/(특별자치도|특별자치시|특별시|광역시|도)$/u, '');
}
