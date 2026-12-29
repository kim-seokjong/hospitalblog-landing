import { SHOWN_FINDINGS, type ClinicPage, type ChannelScan, type ChannelState, type ClinicChannel } from './clinic-scan.ts';
import { kindOfReason, lawOfReason } from './reasons.ts';
import { needsFix, type Finding } from './types.ts';

/** 화면으로 내보내는 모양. 걸린 문장은 보여 주되, 본문 전체와 나머지 고친 문장은 내보내지 않는다. */

export interface ClinicFindingView {
  readonly id: string;
  readonly sentence: string;
  readonly phrases: readonly string[];
  readonly reasons: readonly string[];
  /** 관련 조항. 짝이 분명할 때만. */
  readonly law: string | null;
  readonly urgent: boolean;
  /** 문맥에 따라 괜찮을 수 있어 확인만 권하는 문장. 개수에는 넣지 않는다. */
  readonly look: boolean;
  /** 같은 글에서 같은 말이 같은 이유로 걸린 다른 문장 수. */
  readonly same: number;
  /** 맛보기 한 문장만 값이 있다. */
  readonly suggestion: string | null;
}

/** 읽은 글 하나. 본문은 내보내지 않고 얼마나 읽었고 무엇이 걸렸는지만 보여 준다. */
export interface ClinicPageView {
  readonly title: string;
  readonly url: string;
  readonly publishedAt: string | null;
  readonly chars: number;
  readonly sentences: number;
  readonly total: number;
  /** 앞에서 이미 보여 준 문장이 이 글에도 있는 개수. */
  readonly repeated: number;
  readonly findings: readonly ClinicFindingView[];
}

export interface ClinicChannelView {
  readonly channel: ClinicChannel;
  readonly state: ChannelState;
  readonly url: string | null;
  readonly pages: number;
  readonly badPages: number;
  readonly unreadPages: number;
  /** AI 가 글 전체를 읽고 판단한 글 수. 예전에 저장된 결과에는 없다. */
  readonly aiPages?: number;
  readonly total: number;
  /** 걸린 이유별 개수. 많은 것부터. */
  readonly kinds: readonly { readonly name: string; readonly count: number }[];
  /** 읽은 글 전부. 걸린 문장이 있는 글이 앞에 온다. */
  readonly readPages: readonly ClinicPageView[];
  /** 문장까지 보여 준 고칠 문장 수. */
  readonly shown: number;
  /** 이름과 지역으로 찾은 블로그라 병원 것이 아닐 수 있다. */
  readonly guessed: boolean;
  readonly unreadUrls: readonly string[];
}

export interface ClinicReport {
  readonly name: string;
  readonly address: string;
  readonly channels: readonly ClinicChannelView[];
  readonly total: number;
  readonly monthlyPosts: number | null;
}

/** 문장이 길면 걸린 말이 보이게 그 앞뒤만 남긴다. */
export function clip(sentence: string, phrase: string | undefined, max = 140): string {
  if (sentence.length <= max) return sentence;
  const at = phrase ? Math.max(0, sentence.indexOf(phrase)) : 0;
  const from = Math.max(0, Math.min(at - 50, sentence.length - max));
  return `${from > 0 ? '…' : ''}${sentence.slice(from, from + max)}${from + max < sentence.length ? '…' : ''}`;
}

function countKinds(findings: readonly Finding[]): readonly { readonly name: string; readonly count: number }[] {
  const counts = findings.reduce<ReadonlyMap<string, number>>((map, f) => {
    const name = kindOfReason(f.reasons[0] ?? '');
    return new Map([...map, [name, (map.get(name) ?? 0) + 1]]);
  }, new Map());
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

const weight = (f: Finding): number => (f.level === 'urgent' ? 2 : needsFix(f) ? 1 : 0);
const pageWeight = (p: ClinicPage): number => p.findings.reduce((top, f) => Math.max(top, weight(f)), -1);

/** 한 글에 같은 말이 수십 번 나오면 첫 문장만 보여 주고 나머지는 개수로 알린다. */
function groupSame(findings: readonly Finding[]): readonly { readonly finding: Finding; readonly same: number }[] {
  const groups = findings.reduce<ReadonlyMap<string, readonly Finding[]>>((map, f) => {
    const key = `${needsFix(f)}|${f.reasons[0] ?? ''}|${f.phrases[0] ?? f.id}`;
    return new Map([...map, [key, [...(map.get(key) ?? []), f]]]);
  }, new Map());
  return [...groups.values()].map((group) => ({ finding: group[0], same: group.length - 1 }));
}

/** 확인만 권하는 문장은 따로 센다. 고칠 문장이 보일 자리를 빼앗지 않게. */
const SHOWN_LOOKS = 10;

/** 급한 문장이 있는 글부터 정해진 개수까지만 문장을 보여 준다. */
function pageViews(pages: readonly ClinicPage[], sample: Finding | null): readonly ClinicPageView[] {
  const ordered = [...pages].sort((a, b) => pageWeight(b) - pageWeight(a));
  return ordered.reduce<{ left: number; looks: number; views: readonly ClinicPageView[] }>(({ left, looks, views }, page) => {
    const groups = groupSame([...page.findings].sort((a, b) => weight(b) - weight(a)));
    const fixes = groups.filter((g) => needsFix(g.finding)).slice(0, left);
    const others = groups.filter((g) => !needsFix(g.finding)).slice(0, looks);
    const view: ClinicPageView = {
      title: page.title.slice(0, 80),
      url: page.url,
      publishedAt: page.publishedAt ?? null,
      chars: page.text.replace(/\s/g, '').length,
      sentences: page.sentences ?? 0,
      total: page.findings.filter(needsFix).length,
      repeated: page.repeated ?? 0,
      findings: [...fixes, ...others].map(({ finding: f, same }) => ({
        id: f.id,
        sentence: clip(f.sentence, f.phrases[0]),
        phrases: f.phrases,
        reasons: f.why ? [f.why] : f.reasons,
        // 괜찮을 수도 있는 문장에 조항을 붙이면 걸린 것처럼 읽힌다.
        law: needsFix(f) ? lawOfReason(f.reasons[0] ?? '') : null,
        urgent: f.level === 'urgent',
        look: !needsFix(f),
        same,
        suggestion: sample?.id === f.id ? sample.suggestion : null,
      })),
    };
    return { left: left - fixes.length, looks: looks - others.length, views: [...views, view] };
  }, { left: SHOWN_FINDINGS, looks: SHOWN_LOOKS, views: [] }).views;
}

export function buildReport(
  clinic: { readonly name: string; readonly address: string },
  scans: readonly ChannelScan[],
  sample: Finding | null,
): ClinicReport {
  const channels = scans.map((scan): ClinicChannelView => {
    const all = scan.pages.flatMap((page) => page.findings.filter(needsFix));
    const readPages = pageViews(scan.pages, sample);
    return {
      channel: scan.channel,
      state: scan.state,
      url: scan.url,
      pages: scan.pages.length,
      badPages: scan.pages.filter((p) => p.findings.some(needsFix)).length,
      unreadPages: scan.unreadPages ?? 0,
      aiPages: scan.pages.filter((p) => p.aiRead).length,
      total: all.length,
      guessed: scan.guessed ?? false,
      unreadUrls: scan.unreadUrls ?? [],
      kinds: countKinds(all),
      readPages,
      shown: readPages.flatMap((p) => p.findings).filter((f) => !f.look).reduce((sum, f) => sum + 1 + f.same, 0),
    };
  });
  return {
    ...clinic,
    channels,
    total: channels.reduce((sum, c) => sum + c.total, 0),
    monthlyPosts: scans.find((s) => s.channel === 'naver_blog')?.monthlyPosts ?? null,
  };
}
