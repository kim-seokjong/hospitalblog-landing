import { parseBlogCheckInput } from '../blog-check-input.ts';
import { normalizeSiteUrl } from '../clinic-diagnosis/site-audit.ts';

export type SourceKind = 'naver_blog' | 'website';
export interface SourceAddress {
  readonly kind: SourceKind;
  /** 블로그는 아이디, 홈페이지는 https 주소(지점별 홈페이지는 하위 경로까지). */
  readonly address: string;
}

/** 다른 사람이 주인인 큰 서비스 주소는 병원 홈페이지로 등록하지 않는다. */
const NOT_A_CLINIC_SITE =
  /(?:^|\.)(?:naver\.com|naver\.me|google\.com|youtube\.com|youtu\.be|instagram\.com|facebook\.com|kakao\.com|daum\.net|tistory\.com|x\.com|twitter\.com|threads\.net|threads\.com)$/i;

export function parseBlogAddress(input: unknown): SourceAddress | null {
  const id = parseBlogCheckInput(input);
  return id ? { kind: 'naver_blog', address: id } : null;
}

export function parseSiteAddress(input: unknown): SourceAddress | null {
  if (typeof input !== 'string') return null;
  const site = normalizeSiteUrl(input);
  if (!site || NOT_A_CLINIC_SITE.test(site.hostname)) return null;
  const address = site.httpsUrl.replace(/\/+$/, '');
  return address.length <= 300 ? { kind: 'website', address } : null;
}

export function parseSourceAddress(kind: unknown, input: unknown): SourceAddress | null {
  if (kind === 'naver_blog') return parseBlogAddress(input);
  if (kind === 'website') return parseSiteAddress(input);
  return null;
}
