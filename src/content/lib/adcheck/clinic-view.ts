import { SHOWN_FINDINGS, type ChannelScan, type ChannelState, type ClinicChannel } from './clinic-scan.ts';
import { lawOfReason } from './reasons.ts';
import { needsFix, type Finding } from './types.ts';

/** 화면으로 내보내는 모양. 걸린 문장은 보여 주되, 본문 전체와 나머지 고친 문장은 내보내지 않는다. */

export interface ClinicFindingView {
  readonly id: string;
  readonly sentence: string;
  readonly phrases: readonly string[];
  readonly reason: string;
  /** 관련 조항. 짝이 분명할 때만. */
  readonly law: string | null;
  readonly urgent: boolean;
  /** 맛보기 한 문장만 값이 있다. */
  readonly suggestion: string | null;
  readonly pageTitle: string;
  readonly pageUrl: string;
}

export interface ClinicChannelView {
  readonly channel: ClinicChannel;
  readonly state: ChannelState;
  readonly url: string | null;
  readonly pages: number;
  readonly badPages: number;
  readonly total: number;
  /** 실제로 읽은 쪽. 걸린 문장이 없을 때 무엇을 읽었는지 보여 준다. */
  readonly readPages: readonly { readonly title: string; readonly url: string }[];
  readonly findings: readonly ClinicFindingView[];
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

export function buildReport(
  clinic: { readonly name: string; readonly address: string },
  scans: readonly ChannelScan[],
  sample: Finding | null,
): ClinicReport {
  const channels = scans.map((scan): ClinicChannelView => {
    const all = scan.pages.flatMap((page) => page.findings.filter(needsFix).map((finding) => ({ page, finding })));
    // 급한 문장을 앞에. 같은 급이면 읽은 순서 그대로 둔다.
    const ordered = [...all].sort((a, b) => Number(b.finding.level === 'urgent') - Number(a.finding.level === 'urgent'));
    return {
      channel: scan.channel,
      state: scan.state,
      url: scan.url,
      pages: scan.pages.length,
      badPages: scan.pages.filter((p) => p.findings.some(needsFix)).length,
      total: all.length,
      guessed: scan.guessed ?? false,
      unreadUrls: scan.unreadUrls ?? [],
      readPages: scan.pages.map(({ title, url }) => ({ title: title.slice(0, 80), url })),
      findings: ordered.slice(0, SHOWN_FINDINGS).map(({ page, finding }) => ({
        id: finding.id,
        sentence: clip(finding.sentence, finding.phrases[0]),
        phrases: finding.phrases,
        reason: finding.reasons[0] ?? '',
        law: lawOfReason(finding.reasons[0] ?? ''),
        urgent: finding.level === 'urgent',
        suggestion: sample?.id === finding.id ? sample.suggestion : null,
        pageTitle: page.title,
        pageUrl: page.url,
      })),
    };
  });
  return {
    ...clinic,
    channels,
    total: channels.reduce((sum, c) => sum + c.total, 0),
    monthlyPosts: scans.find((s) => s.channel === 'naver_blog')?.monthlyPosts ?? null,
  };
}
