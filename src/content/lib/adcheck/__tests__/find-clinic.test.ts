import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LocalPlace } from '../../clinic-diagnosis/naver-local.ts';
import type { ClinicCandidate } from '../../clinic-diagnosis/types.ts';
import { fromLocalPlace, isElsewhere, linkAt, localClinics, namedBlogs, mergeClinics, regionToMatch, roadKey } from '../find-clinic.ts';

const place = (name: string, roadAddress: string, category = '한의원'): LocalPlace => ({ name, category, roadAddress, address: '', link: '' });
const DAEGU = place('정토한의원', '대구광역시 수성구 달구벌대로 2450 3층');
const SEJONG = place('정토한의원', '세종특별자치시 보듬3로 92 303호');
const listed = { mngNo: 'hira:1', name: '정토한의원', roadAddress: '세종특별자치시 보듬3로 92, 303호 (아름동)', lotAddress: '', region: '', province: '세종특별자치시', active: true } as unknown as ClinicCandidate;

test('명부에 없는 병원을 더하고 같은 자리는 겹치지 않는다', () => {
  const found = mergeClinics({ kind: 'resolved', clinic: listed }, localClinics([DAEGU, SEJONG, DAEGU], '정토한의원', ''));
  assert.deepEqual(found.candidates.map((c) => c.province), ['세종특별자치시', '대구광역시']);
});
test('지역을 넣으면 그 지역 병원이 먼저 나온다', () => {
  const local = localClinics([DAEGU, SEJONG], '정토한의원', '수성구');
  assert.deepEqual(local.map((c) => c.region), ['수성구']);
  const found = mergeClinics({ kind: 'region_miss', region: '수성구', candidates: [listed] } as never, local);
  assert.equal(found.candidates[0]?.region, '수성구');
  assert.equal(localClinics([DAEGU, SEJONG], '대구 정토한의원', '').length, 1);
});
test('이름이 다르거나 병원이 아닌 곳은 뺀다', () => {
  assert.equal(localClinics([place('정토약국', '대구광역시 수성구 달구벌대로 1', '약국'), place('정토마을', '대구광역시 수성구 달구벌대로 2', '병원')], '정토한의원', '').length, 0);
  assert.equal(fromLocalPlace(place('가', '')), null);
});
test('지역 대조 값은 비지 않는다', () => {
  assert.equal(regionToMatch(listed), '세종');
  assert.equal(regionToMatch({ region: '중구', province: '대구광역시' }), '중구');
  assert.equal(roadKey('대구 중구 달구벌대로 2094, 7층'), roadKey('대구광역시 중구 달구벌대로 2094 (남산동)'));
  assert.equal(roadKey('주소 없음'), '');
});
test('대표 주소는 이름과 자리가 모두 같을 때만 쓴다', () => {
  const at = (p: LocalPlace, link: string) => ({ ...p, link });
  assert.equal(linkAt([at(DAEGU, 'https://daegu.kr')], listed), null);
  assert.equal(linkAt([at(DAEGU, 'https://daegu.kr'), at(SEJONG, 'https://sejong.kr')], listed), 'https://sejong.kr');
  assert.equal(linkAt([at(place('정토한의원미소', SEJONG.roadAddress), 'https://x.kr')], listed), null);
  assert.equal(linkAt([at(place('다른의원', SEJONG.roadAddress), 'https://x.kr')], listed), null);
  assert.equal(isElsewhere('대구 중구 달구벌대로 1', '대구광역시 중구 달구벌대로 2'), true);
  assert.equal(isElsewhere('', '대구광역시 중구 달구벌대로 2'), false);
});
test('블로그 이름이 문장이어도 병원 이름이 통째로 있고 지역이 나오면 병원 블로그다', () => {
  const posts = (id: string, bloggerName: string, description: string, n = 3) => Array.from({ length: n }, (_, i) => ({ title: `글 ${i}`, link: `https://blog.naver.com/${id}/${i}`, description, bloggerName, bloggerLink: `https://blog.naver.com/${id}` }));
  const own = '고생하셨죠? 정토한의원에서 끝내세요';
  const items = [...posts('mine', own, '세종 아름동'), ...posts('away', own, '대구 범어동'), ...posts('few', own, '세종', 2), ...posts('fan', '정토한의원 후기', '세종'), ...posts('other', '새정토한의원', '세종')];
  assert.deepEqual(namedBlogs(items as never, listed), ['mine']);
});
test('지역은 구로 대조하고, 세 글자 이름도 찾는다', () => {
  const posts = (id: string, bloggerName: string, title: string) => [1, 2, 3].map((i) => ({ title, link: `https://blog.naver.com/${id}/${i}`, description: '', bloggerName, bloggerLink: `https://blog.naver.com/${id}` }));
  const spring = { ...listed, name: '봄의원', region: '강남구', province: '서울특별시' };
  const items = [...posts('mine', '강남 봄 의원', '강남역 진료'), ...posts('seoul', '봄의원', '서울 은평 진료'), ...posts('other', '새봄의원', '강남')];
  assert.deepEqual(namedBlogs(items as never, spring), ['mine']);
  const amp = { ...listed, name: 'A&B(더)의원', region: '중구', province: '대구광역시' };
  const both = [...posts('daegu', 'A&B(더)의원', '대구 중구 진료'), ...posts('seoul', 'A&B(더)의원', '서울 중구 진료')];
  assert.deepEqual(namedBlogs(both as never, amp), ['daegu']);
});
