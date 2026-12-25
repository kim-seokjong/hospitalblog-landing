import type { Finding } from './types.ts';

export interface MarkPiece {
  readonly text: string;
  /** 아래 목록의 번호. 표시가 없는 부분은 null. */
  readonly no: number | null;
}

interface Span {
  readonly from: number;
  readonly to: number;
  readonly no: number;
}

/** 원문에서 찾은 문장의 자리에 번호를 붙인다. 줄이 바뀌었거나 띄어쓰기가 달라도 찾는다. */
export function markText(raw: string, findings: readonly Pick<Finding, 'sentence'>[]): readonly MarkPiece[] {
  const kept: number[] = [];
  let flat = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (/[\s\u200b\ufeff]/.test(raw[i])) continue;
    flat += raw[i];
    kept.push(i);
  }
  const spans = findings.flatMap((f, i): Span[] => {
    const needle = f.sentence.replace(/[\s\u200b\ufeff]/g, '');
    const at = needle ? flat.indexOf(needle) : -1;
    return at < 0 ? [] : [{ from: kept[at], to: kept[at + needle.length - 1] + 1, no: i + 1 }];
  }).sort((a, b) => a.from - b.from);

  const pieces: MarkPiece[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.from < cursor) continue;
    if (span.from > cursor) pieces.push({ text: raw.slice(cursor, span.from), no: null });
    pieces.push({ text: raw.slice(span.from, span.to), no: span.no });
    cursor = span.to;
  }
  if (cursor < raw.length) pieces.push({ text: raw.slice(cursor), no: null });
  return pieces;
}
