import type { ReasonKey } from './reasons.ts';

/**
 * 걸린 낱말이 정말 병원의 광고 주장인지 그 문장, 다음 문장, 글 전체를 보고 가른다.
 * claim=그대로 둔다, look=괜찮아 보이지만 확인만 권한다, clear=주장이 아니라 보여 주지 않는다.
 * clear 는 낱말만 같고 뜻이 다른 자리에만 쓴다. 조금이라도 애매하면 look 이다.
 */
export type Verdict = 'claim' | 'look' | 'clear';

export interface Around {
  readonly sentence: string;
  readonly phrase: string | null;
  readonly key: ReasonKey;
  /** 바로 다음 문장. */
  readonly next: string | null;
  /** 글 어딘가에서 이 병원의 할인이나 행사를 알리고 있는가. */
  readonly hasOffer: boolean;
}

/** 병원이 자기 이야기를 하는 문장. 이때는 조건이 붙어도 주장으로 본다. */
const ABOUT_US = /저희|(?:우리|이|본|당)\s*(?:병원|의원|치과|한의원)|본원|당원|[가-힣]{2,12}(?:병원|의원|치과|안과|한의원)(?:은|는|에서|만의|의|이|가)(?=\s)/;
const TREATED = /시술|수술|치료|주사|교정|마취|발치|레이저|임플란트|리프팅|이식|내시경|회복|통원|입원|진단/;

/** 낱말만 같고 뜻이 다른 자리. 걸린 말이 이 안에 들어 있어야 한다. */
const OTHER_MEANING: readonly RegExp[] = [
  // 근거를 밝히는 말이지 우리 장비가 새것이라는 말이 아니다.
  /최신\s*(?:의학\s*)?(?:논문|연구(?![용소실])|문헌|권고|지침|가이드라인|진료\s*지침|의학\s*(?:정보|지식))/,
  /주차[^.!?]{0,12}무료|무료\s*(?:주차|와이파이)/,
  // 「IGF-1 등」은 순위가 아니다.
  /[A-Za-z]-?\d+\s+등(?=[\s),.·]|$)/,
  /후기\s*(?:증식기|분비기|배란기|임신|합병증)|(?:임신|증식기|분비기)\s*후기/,
  // 낫지 않는다는 설명이다.
  /염증[^.!?]{0,8}(?:해결|호전|치유)되지\s*않/,
];

/** 「평생 눈 건강을 좌우합니다」는 병 설명이다. 설명하는 말이 붙어 있을 때만 뺀다. */
const LIFELONG_EXPLAINS = /평생(?:의|\s*지켜야\s*할)?\s*(?:[가-힣]{1,4}\s*)?건강(?:을|에|의|과|까지)?[^.!?]{0,12}?(?:좌우|위협|해치|해칠|토대|기초|기반|밑거름|영향|연결|까지)/;
const LIFELONG_HEALTH = /평생(?:의|\s*지켜야\s*할)?\s*(?:[가-힣]{1,4}\s*)?(?:건강|습관|질환)/;
const LIFELONG_PROMISE = /보장|책임|약속|선물|완성|무료|무상|할인|유지|지속|효과|영구|걱정|재발|A\/?S|혜택|이용|쓰실|쓸\s*수|쓰는|사용하|드립니다|드리|드려|지켜\s*(?:주|줍)|해방|안경\s*없|한\s*번|않|없/i;
/** 앞에 붙는 약속: 「한 번으로 평생」 「효과가 평생」. */
const PROMISED_BEFORE = /보장|책임|무료|무상|효과|유지|한\s*번/;

/** 걸린 말 바로 뒤에서 그 말을 뒤집거나 의심하는 표현. */
const TURNED_AFTER = new RegExp([
  // 「…인 것은 아닙니다」
  String.raw`^\s*(?:은|는|이|가|을|를)?\s*(?:것|건|뜻|의미)?\s*(?:은|는|이|가)?\s*(?:절대\s*|결코\s*)?(?:아닙|아니|아녜|아닌\s)`,
  String.raw`^[^.!?,]{0,24}?(?:것|건)(?:은|는|이|도)?\s*(?:아니|아닙|다릅|다르)`,
  // 「…다고 해서」 「…다고 말씀드릴 순 없습니다」
  String.raw`^[^.!?,]{0,8}?(?:다|라|것이라)고\s*(?:해서|하여|하더라도|안심|방심|바로)[^.!?]*(?:안\s*[되됩돼]|않|없|아니|아닙|금물|마세요|마시|말아|위험|주의)`,
  String.raw`^[^.!?,]{0,8}?(?:다|라|것이라)고[^.!?,]{0,20}?(?:수(?:는|도)?\s*없|순(?:은)?\s*없|지\s*않|어렵|안\s*됩|안\s*돼)`,
  String.raw`^[^.!?,]{0,16}?(?:기보다|것\s*보다)`,
  String.raw`^\s*(?:은|는|이|가|을|를)?\s*(?:보장|단정|장담|의미|약속|동일|일정)?(?:하지|되지|드리지)(?:는|도)?\s*않(?!으면)`,
  String.raw`^[^.!?,]{0,24}?(?:말하기|단정하기|장담하기|보기)(?:는|가|도)?\s*어렵`,
  // 「흉터가 남지는 않을지 걱정」 「확실하게 개선하고 싶은데」
  String.raw`^을(?:지|까)`,
  String.raw`^하고\s*싶(?:은|어|지)`,
].join('|'));

/** 걸린 말 자체를 묻고 바로 끝나는 문장. 「통증 없는 임플란트, 어디서 할까요?」는 여기 들지 않는다. */
const ASKED = /^[^.!?？,]{0,10}(?:[?？]|까요|나요|가요)["'”’」』)\]\s]*$/;
/** 바로 다음 문장이 앞말을 뒤집는다. 「부작용이 없다. 사실이 아닙니다.」 */
const NEXT_REFUTES = /^(?:하지만\s*|그러나\s*|꼭\s*|반드시\s*)*(?:그렇지(?:는|만은)?\s*않|그런\s*것은\s*아|아닙니다(?!라)|아니에요|사실이\s*아|사실과\s*다|오해입|잘못된\s*(?:정보|상식|생각)|틀린\s*(?:말|정보))/;

/** 「목 통증 없이 팔만 저린」처럼 환자 상태를 적은 말. */
const SYMPTOM_TALK = /(?:없이|없는|없더라도|없어도)\s*[^.!?]{0,24}(?:저림|저리|발견|진행되|여성|남성|환자(?:에서|에게|가|는|도)|나타[나날][^.!?]{0,6}(?:수\s*있|경우|기도))/;
/** 사용법 안내: 「제대로 넣어야 효과도 좋고 부작용도 없습니다」. */
const HOW_TO_USE = /(?:제대로|올바르게|바르게|정확히)\s*(?:넣|사용|복용|바르|발라|착용)[^.!?]{0,8}(?:야|면)\s/;

/** 값만 보고 고르지 말라는 안내. 할인을 알리는 말이 같은 문장에 있으면 주장으로 본다. */
const PRICE_ADVICE = /(?:이벤트|할인|가격|비용|특가)[^.!?]{0,14}만(?:을)?\s*(?:보고|비교|따지|믿고|기준)[^.!?]{0,24}(?:보다|않|마세요|위험|주의|어렵)/;
/** 지금 신청하라고 권하는 말. 병원마다 다르다는 설명이 붙어도 광고다. */
const CALL_TO_ACT = /지금|신청하세요|예약하세요|놓치지|드립니다|드려요|진행\s*(?:합니다|중)/;
const GENERAL_PRICE = /병원(?:마다|별)|다를\s*수|달라질\s*수|살펴|주의/;
/** 이 병원이 할인이나 행사를 알리는 말. */
const OFFER = /(?:이벤트|할인|특가|무료|혜택|선착순)[^.!?]{0,30}(?:진행|예약|신청|제공|드립니다|드려요|적용|마감|기간|놓치)|(?:예약|내원|신청)[^.!?]{0,20}(?:할인|혜택|무료)|\d+\s*(?:%|만\s*원|원)[^.!?]{0,8}(?:할인|이벤트|특가)/;

const NEWEST_IS_NOT_ALL = /최신[^.!?]{0,30}(?:인지가\s*아|(?:만으로|여부만)[^.!?]{0,30}(?:보다|않|아닙|아니|없|어렵))/;
const PHOTO_ADVICE = /전후\s*사진[^.!?]{0,20}만\s*(?:비교|보고|믿고)[^.!?]{0,14}(?:보다|말고|마세요|않)/;
const NOT_A_CASE = /(?:환자|개인)\s*사례(?:가|는)?\s*아(?:닙|니|닌)/;
const BLIND_ADVICE = /무조건[^.!?]{0,40}(?:해서는|하면\s*안|할\s*필요는|마세요)/;

export function announcesOffer(sentences: readonly string[]): boolean {
  return sentences.some((s) => OFFER.test(s) && (CALL_TO_ACT.test(s) || (!PRICE_ADVICE.test(s) && !GENERAL_PRICE.test(s))));
}

function lifelong(sentence: string, at: number): Verdict {
  if (LIFELONG_PROMISE.test(sentence.slice(at, at + 26))) return 'claim';
  if (PROMISED_BEFORE.test(sentence.slice(Math.max(0, at - 14), at))) return 'claim';
  const explains = LIFELONG_EXPLAINS.test(sentence);
  if (ABOUT_US.test(sentence)) return explains && !TREATED.test(sentence) ? 'look' : 'claim';
  if (explains) return 'clear';
  return LIFELONG_HEALTH.test(sentence) ? 'look' : 'claim';
}

/** 결과나 안전을 약속하는 말인데, 이 자리에서는 약속이 아닌가. */
function notPromise({ sentence, key, next }: Around, after: string): boolean {
  if (TURNED_AFTER.test(after) || ASKED.test(after) || BLIND_ADVICE.test(sentence)) return true;
  if (next && NEXT_REFUTES.test(next)) return true;
  if (key !== 'safety' || TREATED.test(sentence) || ABOUT_US.test(sentence)) return false;
  return SYMPTOM_TALK.test(sentence) || HOW_TO_USE.test(sentence);
}

function isLook(around: Around, after: string): boolean {
  const { sentence, key, hasOffer } = around;
  switch (key) {
    case 'safety':
    case 'guarantee': return notPromise(around, after);
    case 'free': return (PRICE_ADVICE.test(sentence) && !OFFER.test(sentence)) || (!hasOffer && GENERAL_PRICE.test(sentence));
    case 'newest': return NEWEST_IS_NOT_ALL.test(sentence);
    case 'before_after': return PHOTO_ADVICE.test(sentence);
    case 'review': return NOT_A_CASE.test(sentence);
    default: return false;
  }
}

export function judge(around: Around): Verdict {
  const { sentence, phrase } = around;
  // 같은 낱말이 다른 자리에 또 있으면 그 자리는 주장일 수 있다.
  if (!phrase || sentence.split(phrase).length !== 2) return 'claim';
  // 낱말 뜻이 달라도 병원이 자기를 내세우는 문장이면 확인은 권한다.
  if (OTHER_MEANING.some((p) => p.exec(sentence)?.[0].includes(phrase))) return ABOUT_US.test(sentence) ? 'look' : 'clear';
  const at = sentence.indexOf(phrase);
  if (phrase === '평생') return lifelong(sentence, at);
  // 걸린 말이 「없다」로 끝나면 뒤의 「고 해서」와 이어서 읽어야 한다.
  const end = at + phrase.length;
  return isLook(around, sentence.slice(/[다라]$/.test(phrase) ? end - 1 : end)) ? 'look' : 'claim';
}
