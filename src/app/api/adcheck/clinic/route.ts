import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/dev/lib/supabase/server';
import { readJson, serverError } from '@/content/lib/adcheck/access';
import { improveWithAi } from '@/content/lib/adcheck/ai-rewrite';
import { freeUse, readVisitor, saveClinicLead } from '@/content/lib/adcheck/clinic-lead';
import { samplePage, scanClinic, type ClinicScanDeps } from '@/content/lib/adcheck/clinic-scan';
import { buildReport, type ClinicReport } from '@/content/lib/adcheck/clinic-view';
import { fetchPostText, listPosts } from '@/content/lib/adcheck/fetch-post';
import { isElsewhere, regionToMatch } from '@/content/lib/adcheck/find-clinic';
import { confirmClinic, findClinicLink } from '@/content/lib/adcheck/find-clinic-server';
import { CLINIC_TURN, GUEST_LIMIT_TEXT, takeGuestTurn } from '@/content/lib/adcheck/guest';
import { needsFix, type Finding } from '@/content/lib/adcheck/types';
import { discoverClinicBlog } from '@/content/lib/clinic-diagnosis/blog-discovery';
import { findClinicPlace } from '@/content/lib/clinic-diagnosis/place';
import { shortProvinceOf } from '@/content/lib/clinic-diagnosis/run';
import type { ClinicCandidate } from '@/content/lib/clinic-diagnosis/types';
import { cacheGet, cacheSet } from '@/content/lib/scoreboard/cache';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const CACHE_MS = 24 * 60 * 60 * 1000;
/** 읽는 데 이보다 오래 걸렸으면 문장 다듬기는 건너뛰고 규칙으로 고친 문장을 쓴다. */
const SLOW_MS = 50_000;
const USED_TEXT = '무료 검수는 병원 한 곳에 한 번입니다. 다른 병원도 보시려면 등록해 주세요.';

interface Saved {
  readonly clinic: ClinicCandidate;
  readonly report: ClinicReport;
  readonly found: { readonly blogId: string | null; readonly siteUrl: string | null };
}

/** 같은 병원을 동시에 누르면 한 번만 읽는다. */
const running = new Map<string, Promise<Saved>>();

const deps: ClinicScanDeps = {
  findPlace: async (c) => {
    const address = c.roadAddress || c.lotAddress;
    const place = await findClinicPlace({ clinicName: c.name, lotAddress: c.lotAddress, region: regionToMatch(c), shortProvince: shortProvinceOf(c.province) });
    // 같은 구에 이름이 같은 병원이 또 있으면 남의 소개글을 읽게 된다.
    if (!place || isElsewhere(place.roadAddress, address)) return null;
    // 주소를 못 읽었으면 이 병원 것인지 모른다. 소개글도 등록된 주소도 쓰지 않는다.
    return place.roadAddress ? place : { ...place, intro: null, channels: [] };
  },
  findLink: (c) => findClinicLink(c, regionToMatch(c)),
  findBlogId: async (c) => {
    const region = regionToMatch(c);
    if (!region) return null;
    const found = await discoverClinicBlog({ name: c.name, specialty: c.specialty, region, province: c.province });
    // 이름이 같은 다른 지역 병원 블로그가 있다. 확실하고, 글에 우리 지역이 나올 때만 쓴다.
    return found.kind === 'confident' && (found.guess.regionMentions ?? 0) > 0 ? found.guess.blogId : null;
  },
  list: listPosts,
  read: fetchPostText,
  now: Date.now,
};

/** 고친 문장은 한 곳만 맛보기로 보여 준다. */
async function sampleFix(scans: Awaited<ReturnType<typeof scanClinic>>, inTime: boolean): Promise<Finding | null> {
  const page = samplePage(scans);
  const target = page?.findings.find(needsFix);
  if (!page || !target) return null;
  if (!inTime) return target;
  const { findings } = await improveWithAi(page.text, [target]);
  return findings.find((f) => f.id === target.id) ?? target;
}

async function run(clinic: ClinicCandidate): Promise<Saved> {
  const started = Date.now();
  const scans = await scanClinic(clinic, deps);
  const report = buildReport({ name: clinic.name, address: clinic.roadAddress || clinic.lotAddress }, scans, await sampleFix(scans, Date.now() - started < SLOW_MS));
  const urlOf = (channel: string) => scans.find((s) => s.channel === channel)?.url ?? null;
  return { clinic, report, found: { blogId: urlOf('naver_blog')?.split('/').pop() ?? null, siteUrl: urlOf('website') } };
}

/** 병원 이름 검수: 플레이스·홈페이지·블로그를 찾아 읽고 고칠 문장을 알려 준다. 가입 전 1회. */
export async function POST(req: NextRequest) {
  const body = await readJson(req);
  const text = (key: string) => (typeof body?.[key] === 'string' ? (body[key] as string).trim() : '');
  const mngNo = text('mngNo');
  const name = text('name');
  const region = text('region');
  if (!mngNo || mngNo.length > 60 || name.length < 2 || name.length > 60 || region.length > 30) {
    return NextResponse.json({ error: '병원을 먼저 골라 주세요.' }, { status: 400 });
  }
  try {
    const db = createAdminClient();
    const visitor = readVisitor(req);
    const use = await freeUse(db, visitor, mngNo);
    if (use === 'spent') {
      return NextResponse.json({ error: USED_TEXT, code: 'free_used' }, { status: 429 });
    }
    const key = `adcheck-clinic:${mngNo}`;
    let saved = cacheGet<Saved>(key);
    if (!saved) {
      const turn = await takeGuestTurn(req.headers, CLINIC_TURN);
      if (turn === 'ip' || turn === 'total') return NextResponse.json({ error: GUEST_LIMIT_TEXT[turn], code: 'guest_limit' }, { status: 429 });
      if (turn === 'error') return NextResponse.json({ error: '지금은 검수할 수 없습니다. 잠시 뒤 다시 눌러 주세요.' }, { status: 503 });
      const clinic = await confirmClinic(mngNo, name, region);
      if (!clinic) return NextResponse.json({ error: '고르신 병원을 다시 확인하지 못했습니다. 이름부터 다시 찾아 주세요.' }, { status: 422 });
      const joined = running.get(mngNo) ?? run(clinic).finally(() => running.delete(mngNo));
      running.set(mngNo, joined);
      saved = await joined;
      // 하나도 못 읽은 결과는 잠깐의 접속 문제일 수 있어 남겨 두지 않는다.
      if (saved.report.channels.some((c) => c.state === 'read')) cacheSet(key, saved, CACHE_MS);
    }
    if (use === 'first' && saved.report.channels.some((c) => c.state === 'read')) await saveClinicLead(db, visitor, saved.clinic, saved.found);
    return NextResponse.json({ report: saved.report });
  } catch (error) {
    return serverError('병원 이름 검수', error);
  }
}
