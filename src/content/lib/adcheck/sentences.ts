/**
 * 본문을 문장으로 나눈다.
 * 검출 엔진이 규칙마다 첫 번째 일치만 돌려주므로 문장별로 돌려야 전부 잡힌다.
 */

const MAX_SENTENCE = 400;

/** 마침표 뒤에 공백이 없어도 「…다.그리고」처럼 한글이 이어지면 문장이 끝난 것이다. */
const HANGUL_GLUED = /([다요죠까음임함됨])([.!?])(?=[가-힣])/g;
const TERMINATOR = /([.!?。？！]+["'”’」』)\]]*)\s+/g;
/** 「No. 1」「Dr. 김」은 문장 끝이 아니다. */
const ABBREVIATION = /(?:^|[\s(])(?:no|dr|vs|mr|ms|st)\.$/i;
/** 「1. 임플란트」 같은 번호 매김. */
const LIST_NUMBER = /^\s*\d{1,2}\.$/;

function splitLine(line: string): readonly string[] {
  const glued = line.replace(HANGUL_GLUED, '$1$2 ');
  const parts: string[] = [];
  let start = 0;
  for (const match of glued.matchAll(TERMINATOR)) {
    const end = (match.index ?? 0) + match[1].length;
    const piece = glued.slice(start, end);
    if (ABBREVIATION.test(piece) || LIST_NUMBER.test(piece)) continue;
    parts.push(piece);
    start = (match.index ?? 0) + match[0].length;
  }
  parts.push(glued.slice(start));
  return parts;
}

function chunkLong(sentence: string): readonly string[] {
  if (sentence.length <= MAX_SENTENCE) return [sentence];
  const cut = sentence.lastIndexOf(' ', MAX_SENTENCE);
  const at = cut > MAX_SENTENCE / 2 ? cut : MAX_SENTENCE;
  return [sentence.slice(0, at), ...chunkLong(sentence.slice(at).trim())];
}

/** 눈에 안 보이는 글자와 연속 공백을 정리한다. 줄바꿈은 남긴다. */
export function normalizeText(text: string): string {
  return (text ?? '')
    .normalize('NFC')
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

const WRAPPED_LINE = 36;
const LINE_DONE = /[.!?。？！~:]["'”’」』)\]]*$/;
const NEW_ITEM = /^(?:[-•·▶■□●○✔✅*※#]|\d{1,2}[.)]|[①-⑳]|Q\d?|A\d?[.:])/;

/**
 * 블로그는 한 문장을 짧은 줄 여러 개로 나눠 쓴다. 그대로 두면 문장이 토막 나 검사에서 빠진다.
 * 빈 줄 없이 붙어 있는 짧은 줄끼리, 앞 줄이 문장부호로 끝나지 않았을 때만 잇는다.
 */
function joinWrappedLines(block: string): readonly string[] {
  return block.split('\n').map((l) => l.trim()).filter(Boolean).reduce<{ last: number; lines: readonly string[] }>(
    ({ last, lines }, line) => {
      const prev = lines[lines.length - 1];
      const joins = prev !== undefined && last <= WRAPPED_LINE && line.length <= WRAPPED_LINE
        && !LINE_DONE.test(prev) && !NEW_ITEM.test(line);
      return { last: line.length, lines: joins ? [...lines.slice(0, -1), `${prev} ${line}`] : [...lines, line] };
    },
    { last: 0, lines: [] },
  ).lines;
}

export function splitSentences(text: string): readonly string[] {
  return normalizeText(text)
    .split(/\n[^\S\n]*\n+/)
    .flatMap(joinWrappedLines)
    .flatMap(splitLine)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s))
    .flatMap(chunkLong);
}
