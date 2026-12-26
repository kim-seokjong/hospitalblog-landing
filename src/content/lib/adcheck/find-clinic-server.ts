import { discoverClinicBlog, searchBlogPosts, type NaverSearchEnv } from '../clinic-diagnosis/blog-discovery';
import { lookupClinicWithFallback, resolveClinicForDiagnosis } from '../clinic-diagnosis/lookup-service';
import { searchLocalPlaces, type LocalPlace } from '../clinic-diagnosis/naver-local';
import { splitRegionHint } from '../clinic-diagnosis/registry';
import type { ClinicCandidate, ClinicLookupOutcome } from '../clinic-diagnosis/types';
import { MAX_BLOGS, ownBlogs } from './clinic-scan';
import { linkAt, localClinics, mergeClinics, namedBlogs, NAVER_ID_PREFIX, regionToMatch, type FoundClinics } from './find-clinic';

/** 이름만, 지역을 붙여서 두 번 찾는다. 둘 중 하나만 잡히는 병원이 있다. */
async function searchNaver(rawName: string, rawRegion: string): Promise<readonly LocalPlace[]> {
  const { name, region } = splitRegionHint(rawName, rawRegion);
  const queries = [...new Set([name, `${region} ${name}`.trim()])];
  const results = await Promise.all(queries.map((q) => searchLocalPlaces(q.slice(0, 60), { env: process.env as NaverSearchEnv, fetchImpl: fetch })));
  if (results.every((r) => r === null)) console.error('[adcheck] 네이버 병원 찾기 실패');
  return results.flatMap((r) => r ?? []);
}

export async function findClinics(name: string, region: string): Promise<FoundClinics & { readonly kind: ClinicLookupOutcome['kind'] }> {
  const [{ outcome }, places] = await Promise.all([lookupClinicWithFallback(name, region), searchNaver(name, region)]);
  return { ...mergeClinics(outcome, localClinics(places, name, region)), kind: outcome.kind };
}

export async function findClinicLink(clinic: ClinicCandidate, region: string): Promise<string | null> {
  return linkAt(await searchNaver(clinic.name, region), clinic);
}

/** 병원 블로그 아이디. 확실한 것만, 두 개까지. */
export async function findClinicBlogs(clinic: ClinicCandidate): Promise<readonly string[]> {
  const region = regionToMatch(clinic);
  if (!region) return [];
  const [found, posts] = await Promise.all([
    discoverClinicBlog({ name: clinic.name, specialty: clinic.specialty, region, province: clinic.province }),
    searchBlogPosts(`${clinic.name} ${region}`, { env: process.env as NaverSearchEnv, fetchImpl: fetch }),
  ]);
  return [...new Set([...ownBlogs(found), ...namedBlogs(posts ?? [], clinic)])].slice(0, MAX_BLOGS);
}

/** 고른 병원을 서버에서 다시 확인한다. 화면이 보낸 주소는 믿지 않는다. */
export async function confirmClinic(mngNo: string, name: string, region: string): Promise<ClinicCandidate | null> {
  if (!mngNo.startsWith(NAVER_ID_PREFIX)) return resolveClinicForDiagnosis(mngNo, name, region);
  return localClinics(await searchNaver(name, region), name, region).find((c) => c.mngNo === mngNo) ?? null;
}
