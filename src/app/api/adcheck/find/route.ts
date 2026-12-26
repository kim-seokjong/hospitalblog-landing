import { NextRequest, NextResponse } from 'next/server';
import { readJson, serverError } from '@/content/lib/adcheck/access';
import { findClinics } from '@/content/lib/adcheck/find-clinic-server';
import type { FoundClinics } from '@/content/lib/adcheck/find-clinic';
import { consumeLookupQuota, extractClientIp, limitMessage, lookupCacheKey } from '@/content/lib/clinic-diagnosis/limits';
import { cacheGet, cacheSet } from '@/content/lib/scoreboard/cache';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const FOUND_MS = 6 * 60 * 60 * 1000;

/** 병원 이름(+지역)으로 주소가 붙은 목록을 준다. 공개된 병원 정보만 다룬다. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const region = typeof body?.region === 'string' ? body.region.trim() : '';
  if (name.length < 2 || name.length > 60 || region.length > 30) {
    return NextResponse.json({ error: '병원 이름을 두 글자 이상 넣어 주세요.' }, { status: 400 });
  }
  try {
    const key = `adcheck-${lookupCacheKey(name, region)}`;
    const cached = cacheGet<FoundClinics>(key);
    if (cached) return NextResponse.json(cached);
    const quota = consumeLookupQuota(extractClientIp(req.headers));
    if (!quota.allowed) return NextResponse.json({ error: limitMessage(quota.reason) }, { status: 429 });
    const { kind, ...found } = await findClinics(name, region);
    // 명부가 잠깐 멈췄거나 못 찾은 결과는 남겨 두지 않는다.
    if (found.candidates.length > 0 && kind !== 'unavailable') cacheSet(key, found, FOUND_MS);
    return NextResponse.json(found);
  } catch (error) {
    return serverError('병원 찾기', error);
  }
}
