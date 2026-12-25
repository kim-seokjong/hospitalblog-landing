export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function callApi<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError('인터넷 연결을 확인하고 다시 눌러 주세요.', 0, null);
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (!res.ok || !data) {
    throw new ApiError(data?.error ?? '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', res.status, data?.code ?? null);
  }
  return data;
}

export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
}
