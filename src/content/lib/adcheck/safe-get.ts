import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import zlib from 'node:zlib';
import { isSafePublicHost } from '../clinic-diagnosis/site-audit.ts';

/**
 * 회원이 적은 주소를 서버가 대신 여는 자리다. 내부망으로 새지 않게
 * 이름 검사(isSafePublicHost) → 실제로 연결할 IP 검사(lookup) 두 겹으로 막고,
 * 리다이렉트는 한 칸씩 같은 검사를 다시 거친다.
 */

const MAX_HOPS = 4;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (compatible; DoctorPostAdCheck/1.0; +https://www.hospitalblog.kr)';

export type GetFailure = 'blocked' | 'not_found' | 'denied' | 'unreachable' | 'not_text';
export type GetResult =
  | { readonly ok: true; readonly url: string; readonly body: string }
  | { readonly ok: false; readonly reason: GetFailure };

export interface GetOptions {
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
  readonly headers?: Readonly<Record<string, string>>;
  /** 지정하면 이 호스트들 밖으로는 나가지 않는다. */
  readonly onlyHosts?: readonly string[];
}

const PRIVATE = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) PRIVATE.addSubnet(address, prefix, 'ipv4');

/** 공인 인터넷 주소인가. IPv6 는 전역 유니캐스트(2000::/3)만, 그 안의 터널 대역은 제외. */
export function isPublicIp(ip: string): boolean {
  if (net.isIPv4(ip)) return !PRIVATE.check(ip, 'ipv4');
  if (!net.isIPv6(ip)) return false;
  const low = ip.toLowerCase();
  if (!/^[23][0-9a-f]{3}:/.test(low)) return false;
  return !/^(?:2002:|2001:(?:0{0,4}:|0?db8:|:))/.test(low);
}

const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (error, found) => {
    const list = Array.isArray(found) ? found : [];
    const blocked = list.length === 0 || list.some((a) => !isPublicIp(a.address));
    if (error || blocked) {
      callback(error ?? Object.assign(new Error('blocked address'), { code: 'EBLOCKED' }), '', 0);
      return;
    }
    if (options.all) callback(null, list);
    else callback(null, list[0].address, list[0].family);
  });
};

/** 접속해도 되는 주소면 URL, 아니면 null. */
export function allowedUrl(raw: string, base?: string, onlyHosts?: readonly string[]): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  if (!isSafePublicHost(url.hostname)) return null;
  if (onlyHosts && !onlyHosts.includes(url.hostname)) return null;
  return url;
}

interface RawResponse {
  readonly status: number;
  readonly headers: http.IncomingHttpHeaders;
  readonly body: Buffer;
}

function decoded(res: http.IncomingMessage): NodeJS.ReadableStream {
  const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();
  if (encoding === 'gzip' || encoding === 'x-gzip') return res.pipe(zlib.createGunzip());
  if (encoding === 'deflate') return res.pipe(zlib.createInflate());
  if (encoding === 'br') return res.pipe(zlib.createBrotliDecompress());
  return res;
}

function requestOnce(url: URL, headers: Record<string, string>, ms: number, maxBytes: number): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.request(url, { method: 'GET', headers, lookup: guardedLookup }, (res) => {
      const status = res.statusCode ?? 0;
      const finish = (body: Buffer) => {
        clearTimeout(timer);
        resolve({ status, headers: res.headers, body });
        req.destroy();
      };
      if (status < 200 || status >= 300) {
        finish(Buffer.alloc(0));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      const stream = decoded(res);
      stream.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size >= maxBytes) finish(Buffer.concat(chunks).subarray(0, maxBytes));
      });
      stream.on('end', () => finish(Buffer.concat(chunks)));
      stream.on('error', fail);
      res.on('error', fail);
      res.on('aborted', () => fail(new Error('aborted')));
    });
    const fail = (error: Error) => {
      clearTimeout(timer);
      reject(error);
      req.destroy();
    };
    const timer = setTimeout(() => fail(new Error('timeout')), ms);
    req.on('error', fail);
    req.end();
  });
}

/** 한글 사이트에는 아직 euc-kr 이 남아 있다. 머리글 → 문서 안 선언 순으로 본다. */
export function decodeBody(body: Buffer, contentType: string): string {
  const head = body.subarray(0, 2048).toString('latin1');
  const label = (/charset=["']?([\w-]+)/i.exec(contentType) ?? /charset=["']?([\w-]+)/i.exec(head))?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(/^(?:ks_c_5601.*|ksc5601|cp949|ms949|euc-kr)$/i.test(label) ? 'euc-kr' : label).decode(body);
  } catch {
    return new TextDecoder('utf-8').decode(body);
  }
}

function failureOf(status: number): GetFailure {
  if (status === 404 || status === 410) return 'not_found';
  if (status === 401 || status === 403 || status === 429) return 'denied';
  return 'unreachable';
}

export async function safeGet(raw: string, options: GetOptions = {}): Promise<GetResult> {
  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const headers = {
    'User-Agent': USER_AGENT,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8',
    'Accept-Language': 'ko,en;q=0.5',
    'Accept-Encoding': 'gzip, deflate, br',
    ...options.headers,
  };
  let url = allowedUrl(raw, undefined, options.onlyHosts);
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    if (!url) return { ok: false, reason: 'blocked' };
    const left = deadline - Date.now();
    if (left <= 0) return { ok: false, reason: 'unreachable' };
    let res: RawResponse;
    try {
      res = await requestOnce(url, headers, left, options.maxBytes ?? DEFAULT_MAX_BYTES);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return { ok: false, reason: code === 'EBLOCKED' ? 'blocked' : 'unreachable' };
    }
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      url = allowedUrl(res.headers.location, url.href, options.onlyHosts);
      continue;
    }
    if (res.status < 200 || res.status >= 300) return { ok: false, reason: failureOf(res.status) };
    const type = String(res.headers['content-type'] ?? '');
    if (type && !/text|html|xml/i.test(type)) return { ok: false, reason: 'not_text' };
    return { ok: true, url: url.href, body: decodeBody(res.body, type) };
  }
  return { ok: false, reason: 'unreachable' };
}
