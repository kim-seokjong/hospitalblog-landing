/**
 * 블로그 글쓰기 서비스를 접으며(2026-12-27) 없앤 화면의 주소.
 * 메일·즐겨찾기에 남은 링크가 끊기지 않게 지금 쓰는 화면으로 넘긴다. 줄을 지우면 404 가 된다.
 * /app/subscription 은 결제 메일이 가리키는 살아 있는 주소라 여기에 넣지 않는다.
 */
const TO_CHECK = ['/app', '/app/analysis', '/app/multichannel', '/app/report/:path*', '/app/monthly-report/:path*', '/calendar', '/monitor', '/history', '/usage'];

const retiredPaths = [
  ...TO_CHECK.map((source) => ({ source, destination: '/check', permanent: false })),
  { source: '/settings/:path*', destination: '/mypage', permanent: false },
  { source: '/payment/history', destination: '/app/subscription', permanent: false },
  { source: '/sample', destination: '/', permanent: true },
];

module.exports = { retiredPaths };
