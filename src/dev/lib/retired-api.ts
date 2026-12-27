/**
 * 닥터포스트가 블로그 글쓰기 서비스에서 의료광고 문구 검수로 바뀌면서 쓰지 않게 된 API.
 *
 * 화면이 없어져도 주소를 직접 부르면 AI 비용이 나가므로 미들웨어에서 막는다. 코드는 병원 진단과
 * 함께 쓰는 부분이 있어 남겨 두었다. 새 API 를 만들 때 이 목록의 이름을 다시 쓰지 않는다.
 */
const RETIRED_PREFIXES = [
  '/api/blog-audit', '/api/care-onboarding', '/api/check-originality', '/api/churn-reason',
  '/api/clinic/free-sample', '/api/clinic/profile-suggest', '/api/clinicflix',
  '/api/competitor-keywords', '/api/competitor-monitor', '/api/competitor-place', '/api/competitor-social', '/api/competitor-video',
  '/api/content-plan', '/api/credentials',
  '/api/generate-cardnews-slides', '/api/generate-content', '/api/generate-images', '/api/generate-style',
  '/api/generate-tags', '/api/generate-thumbnail', '/api/generate-titles',
  '/api/keyword-trend', '/api/keyword-volume', '/api/keywords', '/api/mypage', '/api/posts', '/api/proxy-image',
  '/api/publish-naver', '/api/recommendations', '/api/regenerate-image', '/api/team', '/api/thumbnail-copy',
  '/api/usage', '/api/voice-dna',
] as const;

export function isRetiredApi(pathname: string): boolean {
  return RETIRED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
