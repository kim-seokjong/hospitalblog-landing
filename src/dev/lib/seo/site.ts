// 사이트 공통 SEO 상수 (개발팀 소관)
// 프로덕션 도메인: hospitalblog.kr (이메일 템플릿·관리자 페이지에서 사용 중인 도메인과 동일)

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://www.hospitalblog.kr'

export const SITE_NAME = '닥터포스트'

export const SITE_TITLE = '닥터포스트 — 병원 글 의료광고 문구 검수'

// 첫 화면 문구와 어긋나지 않게 한다. 다르면 검색에서 들어온 사람이 바로 나간다.
export const SITE_DESCRIPTION =
  '병원 글에서 의료광고로 문제가 되기 쉬운 문장을 찾아 바꿔 쓸 문장까지 알려드립니다. 올리기 전 글은 붙여넣고, 이미 올린 네이버 블로그와 홈페이지 글은 주소만 넣으면 검사합니다.'

export const SITE_KEYWORDS = [
  '의료광고법 검수',
  '의료광고 문구 검수',
  '의료광고법',
  '의료광고 심의',
  '병원 블로그 검수',
  '병원 블로그 의료법',
  '병원 홈페이지 의료광고',
  '의료법 제56조',
  '병원 마케팅',
  '닥터포스트',
] as const

/**
 * 쉼표 구분 verification 코드 env 파싱.
 * 네이버 서치어드바이저는 속성(non-www/www)마다 다른 코드를 발급하므로 다중 코드를 지원한다.
 * - 빈 값/공백만 있는 env → undefined (meta 태그 미출력)
 * - 코드 1개 → 문자열, 2개 이상 → 배열 (Next Metadata verification 타입 호환)
 */
export function parseVerificationCodes(
  raw: string | undefined
): string | string[] | undefined {
  if (!raw) return undefined
  const codes = raw
    .split(',')
    .map((code) => code.trim())
    .filter((code) => code.length > 0)
  if (codes.length === 0) return undefined
  return codes.length === 1 ? codes[0] : codes
}

/** 검색 노출 대상 공개 페이지 경로 */
export const PUBLIC_PATHS = [
  '/',
  '/clinic-check',
  // /sample 은 PRIVATE_PATHS 에 없어 이미 크롤링·색인 대상이고 sitemap.ts 에도 있다.
  // 여기서만 빠져 있어 "공개 페이지 목록"이 사실과 어긋났다(2026-08-03 점검).
  '/sample',
  '/pricing',
  '/terms',
  '/privacy',
  '/refund',
] as const

/** 검색 제외 대상 비공개 경로 (robots disallow) */
export const PRIVATE_PATHS = [
  '/admin',
  '/api',
  '/app',
  '/check',
  '/settings',
  '/mypage',
  '/payment',
  '/usage',
  '/history',
  '/calendar',
  '/monitor',
] as const
