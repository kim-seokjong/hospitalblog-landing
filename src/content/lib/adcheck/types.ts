/** 의료광고 문구 검수(adcheck) 공용 타입. */

/** urgent=먼저 수정, fix=수정, look=문맥에 따라 괜찮을 수 있어 확인만 */
export type FindingLevel = 'urgent' | 'fix' | 'look';

export interface Finding {
  /** 문장으로 만든 고정 번호. 「문제없음」 처리를 기억하는 데 쓴다. */
  readonly id: string;
  readonly level: FindingLevel;
  readonly sentence: string;
  /** 문장 안에서 밑줄 그을 말. 위치를 모르면 빈 배열. */
  readonly phrases: readonly string[];
  readonly reasons: readonly string[];
  /** AI 가 이 문장을 앞뒤와 함께 읽고 쓴 이유. 있으면 화면에는 정해 둔 이유 대신 이것을 보여 준다. */
  readonly why?: string;
  /** 바꿔 넣을 문장. null 이면 빼는 것을 권한다. */
  readonly suggestion: string | null;
  readonly by: 'rule' | 'ai';
}

export interface InspectResult {
  readonly findings: readonly Finding[];
  readonly sentenceCount: number;
}

/** 고쳐야 하는 문장(확인만 할 문장 제외). */
export function needsFix(finding: Pick<Finding, 'level'>): boolean {
  return finding.level !== 'look';
}
