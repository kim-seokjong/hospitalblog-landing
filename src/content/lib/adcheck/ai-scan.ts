import { readWithAi, type ReadOutcome } from './ai-read.ts';
import { dropRepeats, type ChannelScan, type ClinicPage } from './clinic-scan.ts';

/** 병원 이름 검수에서 AI 가 통째로 읽는 글 수. 소개글, 홈페이지 앞쪽, 블로그 순서로 고른다. */
export const AI_SITE_PAGES = 8;
export const AI_BLOG_PAGES = 20;
const AT_ONCE = 10;

type Read = (page: ClinicPage) => Promise<ReadOutcome>;

const limitOf = (scan: ChannelScan): number =>
  (scan.channel === 'website' ? AI_SITE_PAGES : scan.channel === 'naver_blog' ? AI_BLOG_PAGES : 1);

/** 시간이 다 되거나 AI 를 못 쓰면 남은 글은 규칙 결과 그대로 둔다. */
export async function readScans(scans: readonly ChannelScan[], deadline: number, read?: Read): Promise<readonly ChannelScan[]> {
  const run: Read = read ?? ((page) => readWithAi(page.text, page.findings, { deadline }));
  const queue = scans.flatMap((scan, s) => scan.pages.slice(0, limitOf(scan)).map((page, p) => ({ key: `${s}:${p}`, page })));
  const done = new Map<string, ReadOutcome>();
  let next = 0;
  let blocked = false;
  const work = async (): Promise<void> => {
    while (next < queue.length && !blocked && Date.now() < deadline) {
      const { key, page } = queue[next];
      next += 1;
      const got = await run(page);
      if (got.blocked) blocked = true;
      if (got.aiDone) done.set(key, got);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, work));
  return scans.map((scan, s) => ({
    ...scan,
    pages: dropRepeats(scan.pages.map((page, p) => {
      const got = done.get(`${s}:${p}`);
      return got ? { ...page, findings: got.findings, aiRead: got.whole } : page;
    })),
  }));
}
