import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPublicIp, allowedUrl, decodeBody, safeGet } from '../safe-get.ts';
import { htmlToPlain, naverPostText, sitePageText } from '../page-text.ts';
import { parseSourceAddress } from '../address.ts';
import { pickPages, preferBelow, locsOf, pageUrl } from '../site-pages.ts';

test('내부망 주소는 공인 주소가 아니다', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::ffff:10.0.0.1', 'fe80::1', 'fc00::1', 'fd00::1', '2002:7f00:1::', '2001:db8::1', '2001::1', '64:ff9b::a00:1', 'abc']) assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ['8.8.8.8', '223.130.195.200', '2404:6800:4004::1', '2001:4860:4860::8888']) assert.equal(isPublicIp(ip), true, ip);
});
test('열면 안 되는 주소를 거른다', () => {
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://a.com:8080/', 'ftp://a.com/', 'http://u:p@a.com/', 'http://[::1]/', 'file:///etc/passwd', 'http://2130706433/']) assert.equal(allowedUrl(u), null, u);
  assert.ok(allowedUrl('https://a.co.kr/x'));
  assert.equal(allowedUrl('https://evil.com', undefined, ['m.blog.naver.com']), null);
});
test('이름은 멀쩡한데 내부망으로 풀리는 주소는 막는다', async () => {
  const r = await safeGet('http://localtest.me/', { timeoutMs: 5000 });
  assert.equal(r.ok, false);
});
test('euc-kr 문서를 읽는다', () => {
  const buf = Buffer.concat([Buffer.from('<meta charset="euc-kr">'), Buffer.from([0xb0, 0xa1])]);
  assert.match(decodeBody(buf, 'text/html'), /가$/);
});
test('꾸밈 태그로 쪼개진 낱말을 붙인다', () => {
  assert.equal(htmlToPlain('<p>최<b>고</b>의\n 병원</p><p>둘&amp;셋</p>'), '최고의 병원\n둘&셋');
});
test('본문 상자가 없으면 네이버 글로 보지 않는다', () => {
  assert.equal(naverPostText('<div>삭제된 게시물입니다</div>'), null);
  assert.equal(naverPostText('<div class="se-main-container"><div>안녕</div></div><div>댓글</div>'), '안녕');
});
test('메뉴와 바닥글은 뺀다', () => {
  assert.equal(sitePageText('<head><title>a</title></head><nav>치료후기</nav><main>본문</main><footer>주소</footer>'), '본문');
});
test('주소 판별', () => {
  assert.deepEqual(parseSourceAddress('naver_blog', 'https://blog.naver.com/abc_1/223'), { kind: 'naver_blog', address: 'abc_1' });
  assert.deepEqual(parseSourceAddress('website', 'www.abc.co.kr/about'), { kind: 'website', address: 'https://www.abc.co.kr/about' });
  assert.deepEqual(parseSourceAddress('website', 'www.abc.co.kr/'), { kind: 'website', address: 'https://www.abc.co.kr' });
  assert.equal(parseSourceAddress('website', 'https://blog.naver.com/abc'), null);
  assert.equal(parseSourceAddress('website', 'http://127.0.0.1'), null);
  assert.equal(parseSourceAddress('x', 'abc'), null);
});
test('지점 경로를 등록하면 그 아래 쪽이 먼저다', () => {
  const links = ['/seoul/a', '/daegu/b', '/daegu'];
  assert.deepEqual(preferBelow('https://a.kr/daegu', 'https://a.kr/daegu/', links), ['/daegu/b', 'https://a.kr', '/seoul/a', '/daegu']);
  assert.deepEqual(preferBelow('https://a.kr', 'https://a.kr/', links), links);
});

test('홈페이지 쪽 고르기', () => {
  const pages = pickPages('https://a.co.kr/', ['/about', '/about/', 'http://www.a.co.kr/about', '/a.pdf', '/login', 'https://b.com/', '/x?utm_source=n&id=2', '#top', 'javascript:void(0)']);
  assert.deepEqual(pages, ['https://a.co.kr/', 'https://a.co.kr/about', 'https://a.co.kr/x?id=2']);
  assert.deepEqual(locsOf('<loc> https://a.co.kr/x?a=1&amp;b=2 </loc>'), ['https://a.co.kr/x?a=1&b=2']);
  assert.equal(pageUrl('http://[', 'https://a.co.kr/'), null);
});
