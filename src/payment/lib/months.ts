const KST_MS = 9 * 60 * 60 * 1000;

/**
 * 한국 날짜로 달을 더한다. 그 날이 없는 달이면 그 달 마지막 날로 맞춘다(1월 31일 → 2월 28일).
 * Date#setMonth 만 쓰면 1월 31일이 3월 3일로 넘어간다.
 */
export function addMonths(iso: string, months: number): string {
  const from = new Date(new Date(iso).getTime() + KST_MS);
  const year = from.getUTCFullYear();
  const month = from.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const moved = Date.UTC(
    year, month, Math.min(from.getUTCDate(), lastDay),
    from.getUTCHours(), from.getUTCMinutes(), from.getUTCSeconds(), from.getUTCMilliseconds(),
  );
  return new Date(moved - KST_MS).toISOString();
}
