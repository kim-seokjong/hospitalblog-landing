import { checkCompliance } from '../medical-compliance.ts';
import type { ReasonKey } from './reasons.ts';

/**
 * AI 없이 고친 문장을 만든다. 단어만 바꾸면 문장이 깨지므로(「우수한의」)
 * ① 꾸밈말을 떼어도 문장이 되는 경우만 떼고 ② 아니면 안전한 문장 틀을 권하고
 * ③ 둘 다 안 되면 null(빼는 편이 안전)이다. 결과는 반드시 검출 엔진에 다시 넣어 본다.
 */

/** 뒤 말을 꾸미기만 해서 떼어도 문장이 되는 말. */
const MODIFIERS: readonly RegExp[] = [
  /(?:국내|세계|업계|전국|지역|동양)\s*(?:최고|최초|최대|유일|제일)(?:의|로|인|에서)?\s+/g,
  /(?:최고|최상|최대|최초|최우수|최고급|최첨단)(?:의|급의|수준의)\s+/g,
  /(?:유일한|유일의|완벽한|획기적인|혁신적인|압도적인|독보적인|확실한)\s+/g,
  /(?:무조건|반드시|확실하게|확실히|완벽하게|완벽히|100%|가장|제일)\s+/g,
  /(?:no\.?\s?1|넘버원|1등|1위|best)\s+/gi,
];

const TEMPLATES: Partial<Readonly<Record<ReasonKey, string>>> = {
  safety: '시술 뒤에는 붓거나 아플 수 있어, 받으시기 전에 주의하실 점을 설명해 드립니다.',
  guarantee: '치료 결과는 사람마다 다를 수 있어, 진료 때 예상되는 경과를 설명해 드립니다.',
  number: '치료 결과는 사람마다 다를 수 있어, 진료 때 예상되는 경과를 설명해 드립니다.',
  fear: '불편한 증상이 이어지면 진료를 받아 보시는 것이 좋습니다.',
  compare: '진료 과정과 비용은 상담 때 자세히 설명해 드립니다.',
};

/** 제목·메뉴처럼 짧고 서술어가 없는 문장에는 설명 문장 틀을 넣지 않는다. */
const PREDICATE_END = /(?:다|요|죠|까|니다|세요)["'”’」』)]*[.!?~]*$/;

export function isCleanSentence(sentence: string): boolean {
  const result = checkCompliance(sentence);
  return result.violations.length === 0 && result.warnings.length === 0;
}

function stripModifiers(sentence: string): string {
  return MODIFIERS.reduce((text, pattern) => text.replace(pattern, ''), sentence)
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function ruleRewrite(sentence: string, keys: readonly ReasonKey[]): string | null {
  const stripped = stripModifiers(sentence);
  if (stripped !== sentence && stripped.length >= 6 && isCleanSentence(stripped)) return stripped;
  if (!PREDICATE_END.test(sentence.trim())) return null;
  if (keys.some((key) => key === 'review' || key === 'before_after')) return null;
  const template = keys.map((key) => TEMPLATES[key]).find(Boolean) ?? null;
  return template && isCleanSentence(template) ? template : null;
}
