/**
 * 검출 규칙 → 원장이 바로 알아듣는 이유 한 문장.
 * 「위반입니다」「처분 대상」처럼 단정하지 않는다. 판단은 심의기구와 병원의 몫이다.
 */

export type ReasonKey =
  | 'product' | 'specialist' | 'certified' | 'review' | 'before_after' | 'free' | 'price'
  | 'celebrity' | 'compare' | 'safety' | 'guarantee' | 'superlative' | 'fear' | 'number'
  | 'newest' | 'insurance' | 'regen' | 'other';

const REASON_TEXT: Readonly<Record<ReasonKey, string>> = {
  product: '약이나 의료기기의 상품명이 그대로 나옵니다. 광고로 읽히면 심의에서 지적될 수 있습니다.',
  specialist: '전문의나 전문병원으로 오해할 수 있는 이름입니다. 실제 자격이나 지정이 있는지 확인이 필요합니다.',
  certified: '공적으로 인증받은 곳처럼 읽힐 수 있습니다. 누가 언제 무엇을 인증했는지 밝혀야 합니다.',
  review: '환자의 치료 경험이나 후기를 광고에 쓰는 표현입니다. 의료광고에서 쓰지 못하게 하는 유형입니다.',
  before_after: '치료 전후를 비교해 보여 주는 표현입니다. 심의에서 자주 지적되는 유형입니다.',
  free: '할인이나 무료 혜택으로 환자를 끌어들이는 표현으로 읽힐 수 있습니다.',
  price: '진료 비용을 함께 적은 광고입니다. 조건과 범위를 빠짐없이 적었는지 확인이 필요합니다.',
  celebrity: '유명인이나 추천인을 내세운 표현입니다. 보증하는 것처럼 읽힐 수 있습니다.',
  compare: '다른 병원과 견주는 표현입니다. 비교하는 광고는 의료광고에서 쓰지 못하게 하는 유형입니다.',
  safety: '부작용이나 통증이 없다고 단정하는 말입니다. 사람마다 다를 수 있어 그대로 쓰기 어렵습니다.',
  guarantee: '치료 결과를 약속하는 말로 읽힙니다. 결과는 환자마다 다를 수 있습니다.',
  superlative: '가장 낫다는 뜻의 말입니다. 객관적인 근거를 함께 보여 주기 어렵습니다.',
  fear: '환자를 불안하게 만들어 진료를 권하는 말로 읽힐 수 있습니다.',
  number: '성공률이나 효과를 숫자로 적은 표현입니다. 근거 자료가 필요합니다.',
  newest: '새롭거나 획기적이라는 말에는 확인할 수 있는 근거가 필요합니다.',
  insurance: '보험이 당연히 적용되는 것처럼 읽힐 수 있습니다.',
  regen: '재생의료 분야는 점검이 잦습니다. 효과를 단정하지 않았는지 확인이 필요합니다.',
  other: '의료광고 심의에서 자주 지적되는 표현입니다. 확인이 필요합니다.',
};

/** 의료법 제56조 제2항에서 가까운 호. 짝이 분명한 유형만 적는다. */
const LAW_ITEM: Readonly<Partial<Record<ReasonKey, number>>> = {
  review: 2, compare: 4, safety: 7, guarantee: 8, superlative: 8, specialist: 9, free: 13, certified: 14, celebrity: 14,
};

/** 조항이 막는 것을 쉬운 말로. */
const LAW_TITLE: Readonly<Record<number, string>> = {
  2: '환자 치료 경험담', 4: '다른 병원과의 비교', 7: '부작용 같은 중요한 정보 누락', 8: '사실을 부풀린 내용',
  9: '근거 없는 자격이나 명칭', 13: '비급여 진료비 할인·면제', 14: '상장·인증·추천',
};

/** 개수를 묶어 보여 줄 때 쓰는 짧은 이름. */
const KIND: Readonly<Record<ReasonKey, string>> = {
  product: '상품명', specialist: '자격·명칭', certified: '인증', review: '환자 후기', before_after: '치료 전후',
  free: '할인·무료', price: '진료비', celebrity: '추천·유명인', compare: '다른 병원과 비교', safety: '부작용·통증 없음',
  guarantee: '결과 약속', superlative: '최고·유일', fear: '불안감', number: '효과 수치', newest: '최신·획기적',
  insurance: '보험 적용', regen: '재생의료', other: '그 밖의 표현',
};

function keyOfReason(text: string): ReasonKey | undefined {
  return (Object.keys(REASON_TEXT) as ReasonKey[]).find((k) => REASON_TEXT[k] === text);
}

export function kindOfReason(text: string): string {
  return KIND[keyOfReason(text) ?? 'other'];
}

/** 이유 문장에 붙일 조항. 짝이 없으면 null. */
export function lawOfReason(text: string): string | null {
  const key = keyOfReason(text);
  const item = key ? LAW_ITEM[key] : undefined;
  return item ? `의료법 제56조 2항 ${item}호, ${LAW_TITLE[item]}` : null;
}

/** 앞에 있는 것이 먼저 걸린다. 좁은 것부터 넓은 것 순서. */
const RULES: readonly (readonly [RegExp, ReasonKey])[] = [
  [/상품명/, 'product'],
  [/전문의 오인|자격 과장|전문병원|인증의|인정의/, 'specialist'],
  [/공적 인증|공식인증|선정 주체/, 'certified'],
  [/후기|경험담|체험|개인 사례|환자 사례/, 'review'],
  [/전후/, 'before_after'],
  [/실손|실비/, 'insurance'],
  [/재생의료/, 'regen'],
  // 「평생 쓰실 수 있습니다」는 할인 규칙에 걸리지만 읽는 사람에게는 결과를 약속하는 말이다.
  [/\s평생$/, 'guarantee'],
  [/유인|할인|면제/, 'free'],
  [/비급여|구체 금액|진료비/, 'price'],
  [/유명인|추천/, 'celebrity'],
  [/다른 의료기관|비교 광고/, 'compare'],
  [/안전|무위해|부작용|무통|“없|제로|흉터/, 'safety'],
  [/공포|자극적|도입/, 'fear'],
  [/수치/, 'number'],
  [/보장|단정|호전|전칭|즉각/, 'guarantee'],
  [/최신|혁신/, 'newest'],
  [/최상급|유일|순위|배타|우월|대표성|명의|성지|잘하는 곳|과장/, 'superlative'],
];

export function reasonKeyOf(signal: string): ReasonKey {
  return RULES.find(([pattern]) => pattern.test(signal ?? ''))?.[1] ?? 'other';
}

export function isReasonKey(value: unknown): value is ReasonKey {
  return typeof value === 'string' && Object.hasOwn(REASON_TEXT, value);
}

export function reasonText(key: ReasonKey): string {
  return REASON_TEXT[key];
}
