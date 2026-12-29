import { createHash } from 'node:crypto';
import { checkCompliance } from '../medical-compliance.ts';
import { classifyComplianceRisk } from '../clinic-diagnosis/compliance-scan.ts';
import { announcesOffer, judge, type Around } from './context.ts';
import { reasonKeyOf, reasonText, type ReasonKey } from './reasons.ts';
import { ruleRewrite } from './rule-rewrite.ts';
import { normalizeText, splitSentences } from './sentences.ts';
import type { Finding, FindingLevel, InspectResult } from './types.ts';

export const MAX_FINDINGS = 60;

/** 같은 낱말이지만 광고 주장이 아닌 흔한 쓰임. 지우지 않고 「확인」으로만 내린다. */
const EVERYDAY_USE: readonly RegExp[] = [
  /100%\s*(?:사전\s*)?(?:예약|면\b|순면)/,
  /최고\s*(?:혈압|기온|온도|체온)/,
  /최초\s*(?:방문|내원|진료|1회|검사|발병|증상)/,
  // 「통증이 없다면 진료를 안 받아도 될까요?」는 단정이 아니라 묻는 말이다.
  /(?:통증|증상)이\s*없(?:다면|으면|더라도)/,
  /평생\s*관리\s*센터/,
  // 검사 결과를 옮긴 말이다. 「염증이나 궤양이 없다는데 불편함이 계속된다면」
  /(?:염증|궤양)[^.!?]{0,10}없다(?:는데|고\s*(?:하는데|했는데|들었))/,
  // 오히려 단정하지 않겠다는 말들.
  /무조건\s*\S{1,10}기보다/,
  /[^.!?]{0,16}없다고\s*(?:일률적으로\s*)?(?:보장|단정|장담)(?:할\s*수는?\s*없|하기보다|하지\s*않)/,
  /유일한\s*(?:기준|방법|원인|이유)[^.!?]{0,6}(?:아니|아닙|어렵)/,
  /평생\s*[^.!?,]{0,14}(?:것|기구|시술|수술|보형물)[은는이가도]?\s*아닙니다/,
  /전후\s*사진[이은]?\s*아닙니다/,
  /제일\s*먼저|제일\s*(?:아프|힘들|불편|걱정|무서|앞)/,
  // 검색 칸의 이름이다. 「이벤트·시술 검색」
  /^\s*(?:시술\s*[·/&,|]\s*)?이벤트\s*(?:[·/&,|]\s*시술\s*)?검색\s*$/,
];

/** 「후기를 만나보세요」는 남의 이야기가 아니라 병원이 후기를 내세우는 말이다. */
const SHOWS_REVIEWS = /후기[^.!?]{0,20}(?:만나\s*보세요|만나\s*보실|확인하세요|확인해\s*보세요|보러\s*가기)/;

const LEVEL_ORDER: Readonly<Record<FindingLevel, number>> = { urgent: 0, fix: 1, look: 2 };

interface Signal {
  readonly level: FindingLevel;
  readonly phrase: string | null;
  readonly key: ReasonKey;
}

/** 공백 차이는 같은 문장으로 본다. */
export function findingId(sentence: string): string {
  return createHash('sha256').update(sentence.replace(/\s+/g, '')).digest('hex').slice(0, 16);
}

function levelOf(severity: string): FindingLevel {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'urgent';
  return severity === 'MEDIUM' ? 'fix' : 'look';
}

/** 엔진의 word 는 규칙어라 띄어쓰기가 원문과 다를 수 있다. 원문에 있는 모양으로 되돌린다. */
export function phraseIn(sentence: string, word: string): string | null {
  if (!word.trim()) return null;
  if (sentence.includes(word)) return word;
  const loose = [...word.replace(/\s+/g, '')]
    .map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s*');
  return new RegExp(loose, 'i').exec(sentence)?.[0] ?? null;
}

type Context = Pick<Around, 'next' | 'hasOffer'>;

/** 앞뒤 문맥을 보고 등급을 정한다. 주장이 아니면 null. */
function levelInContext(
  sentence: string, context: Context, phrase: string | null, key: ReasonKey, level: FindingLevel,
): FindingLevel | null {
  const verdict = judge({ sentence, phrase, key, ...context });
  if (verdict === 'clear') return null;
  return verdict === 'look' ? 'look' : level;
}

function signalsOf(sentence: string, context: Context): readonly Signal[] {
  const { violations, warnings } = checkCompliance(sentence);
  const fromViolations = violations.flatMap((v): Signal[] => {
    const phrase = phraseIn(sentence, v.word);
    const reason = classifyComplianceRisk(`${v.rule} ${v.word}`, sentence, v.word).demoted;
    const demoted = reason === 'third_party' && SHOWS_REVIEWS.test(sentence) ? null : reason;
    const everyday = isEverydayUse(sentence, phrase);
    const key = reasonKeyOf(`${v.rule} ${v.word}`);
    const level = levelInContext(sentence, context, phrase, key, demoted || everyday ? 'look' : levelOf(v.severity));
    return level ? [{ level, phrase, key }] : [];
  });
  const fromWarnings = warnings.map((w): Signal => ({ level: 'look', phrase: null, key: reasonKeyOf(w) }));
  return [...fromViolations, ...fromWarnings];
}

function isEverydayUse(sentence: string, phrase: string | null): boolean {
  if (!phrase) return false;
  return EVERYDAY_USE.some((pattern) => {
    const hit = pattern.exec(sentence)?.[0];
    // 같은 낱말이 다른 자리에 또 있으면(「최고 혈압… 최고의 병원」) 내리지 않는다.
    return Boolean(hit?.includes(phrase)) && sentence.split(phrase).length === 2;
  });
}

function toFinding(sentence: string, signals: readonly Signal[]): Finding {
  const level = signals.reduce<FindingLevel>(
    (top, s) => (LEVEL_ORDER[s.level] < LEVEL_ORDER[top] ? s.level : top),
    'look',
  );
  // 이유는 등급을 정한 신호의 것을 먼저 보여 준다.
  const ordered = [...signals].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const keys = [...new Set(ordered.map((s) => s.key))];
  const phrases = [...new Set(ordered.flatMap((s) => (s.phrase ? [s.phrase] : [])))];
  return {
    id: findingId(sentence),
    level,
    sentence,
    phrases,
    reasons: keys.slice(0, 3).map(reasonText),
    suggestion: level === 'look' ? null : ruleRewrite(sentence, keys),
    by: 'rule',
  };
}

export function sortFindings(findings: readonly Finding[]): readonly Finding[] {
  return [...findings].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

/** 문장마다 바로 다음 문장. 같은 문장이 여러 번 나오고 뒤가 서로 다르면 어느 쪽도 믿지 않는다. */
function nextSentences(all: readonly string[]): ReadonlyMap<string, string | null> {
  const nexts = new Map<string, string | null>();
  all.forEach((sentence, i) => {
    const next = all[i + 1] ?? null;
    nexts.set(sentence, nexts.has(sentence) && nexts.get(sentence) !== next ? null : next);
  });
  return nexts;
}

/** 규칙만으로 검사한다. 결과는 급한 순서. */
export function inspectText(raw: string): InspectResult {
  const all = splitSentences(raw);
  const sentences = [...new Set(all)];
  const bySentence = new Map<string, readonly Signal[]>();
  const nexts = nextSentences(all);
  const hasOffer = announcesOffer(sentences);
  const contextOf = (sentence: string): Context => ({ next: nexts.get(sentence) ?? null, hasOffer });
  for (const sentence of sentences) {
    const signals = signalsOf(sentence, contextOf(sentence));
    if (signals.length > 0) bySentence.set(sentence, signals);
  }

  // 문장 경계를 넘어야 잡히는 규칙이 있어 본문 전체로 한 번 더 본다.
  const whole = normalizeText(raw);
  const found = [...bySentence.keys()];
  for (const v of checkCompliance(whole).violations) {
    const phrase = v.word.trim();
    if (!phrase || found.some((s) => phraseIn(s, phrase))) continue;
    const near = sentences.find((s) => phraseIn(s, phrase));
    const sentence = near ?? whole.slice(v.index, v.index + 120).replace(/\s+/g, ' ').trim();
    if (!sentence) continue;
    const inSentence = phraseIn(sentence, phrase);
    const key = reasonKeyOf(`${v.rule} ${v.word}`);
    const level = levelInContext(sentence, contextOf(sentence), inSentence, key, levelOf(v.severity));
    if (level) bySentence.set(sentence, [...(bySentence.get(sentence) ?? []), { level, phrase: inSentence, key }]);
  }

  const findings = [...bySentence].map(([sentence, signals]) => toFinding(sentence, signals));
  return { findings: sortFindings(findings).slice(0, MAX_FINDINGS), sentenceCount: sentences.length };
}
