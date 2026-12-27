import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { isRetiredApi } from '../retired-api.ts';

const root = path.resolve(import.meta.dirname, '../../../..');
const { retiredPaths } = createRequire(import.meta.url)(path.join(root, 'retired-paths.js')) as {
  retiredPaths: { source: string; destination: string }[];
};

const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? (name === '__tests__' ? [] : walk(full)) : [full];
});

test('글쓰기 API 는 막고 지금 쓰는 API 는 막지 않는다', () => {
  for (const p of ['/api/generate-content', '/api/generate-content/stream', '/api/clinicflix/convert', '/api/posts/1', '/api/clinic/free-sample']) {
    assert.equal(isRetiredApi(p), true, p);
  }
  for (const p of ['/api/adcheck/text', '/api/clinic/lookup', '/api/clinic-diagnosis', '/api/health/deps', '/api/payment/billing/confirm',
    '/api/payment/webhook', '/api/cron/billing-charge', '/api/cron/adcheck-watch', '/api/profile', '/api/notifications', '/api/admin/sync-payment',
    '/api/auth/register', '/api/subscription/cancel', '/api/funnel-event', '/api/postscript', '/api/usage-report']) {
    assert.equal(isRetiredApi(p), false, p);
  }
});

test('남아 있는 화면은 막힌 API 를 부르지 않는다', () => {
  const screens = walk(path.join(root, 'src')).filter((f) => f.endsWith('.tsx'));
  assert.ok(screens.length > 20);
  for (const file of screens) {
    for (const [, url] of readFileSync(file, 'utf8').matchAll(/['"`](\/api\/[a-z0-9/-]+)/g)) {
      assert.equal(isRetiredApi(url.replace(/\/$/, '')), false, `${path.relative(root, file)} 가 ${url} 을 부른다`);
    }
  }
});

test('자동 작업 주소는 모두 실제로 있고 막혀 있지 않다', () => {
  const { crons } = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')) as { crons: { path: string }[] };
  for (const c of crons) {
    assert.equal(isRetiredApi(c.path), false, c.path);
    assert.ok(existsSync(path.join(root, 'src/app', c.path, 'route.ts')), c.path);
  }
});

test('없앤 화면의 주소는 실제로 있는 화면으로 보낸다', () => {
  for (const r of retiredPaths) {
    assert.ok(existsSync(path.join(root, 'src/app', r.destination, 'page.tsx')), `${r.source} → ${r.destination}`);
    const own = r.source.replace('/:path*', '');
    assert.ok(!existsSync(path.join(root, 'src/app', own, 'page.tsx')), `${own} 화면이 남아 있는데 넘기고 있다`);
  }
});
