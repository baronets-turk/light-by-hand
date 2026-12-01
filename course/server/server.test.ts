import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle, mergeProgress } from './server';

const tmpFile = () => join(mkdtempSync(join(tmpdir(), 'lbh-')), 'progress.json');
const put = (file: string, body: unknown) => handle(new Request('http://x/api/progress', { method: 'PUT', body: JSON.stringify(body) }), file);

test('empty server returns an empty snapshot', async () => {
  const r = await handle(new Request('http://x/api/progress'), tmpFile());
  expect(await r.json()).toEqual({ done: {}, code: {}, codeT: {}, asm: {}, asmT: {}, last: null, lastT: 0 });
});

test('two browsers never erase each other', async () => {
  const f = tmpFile();
  await put(f, { done: { 'a:1': true }, code: { 'a:1': 'old' }, codeT: { 'a:1': 100 }, last: 'a', lastT: 100 });
  const r = await put(f, { done: { 'b:2': true }, code: { 'a:1': 'stale' }, codeT: { 'a:1': 50 }, last: 'b', lastT: 200 });
  const m = await r.json();
  expect(m.done).toEqual({ 'a:1': true, 'b:2': true });
  expect(m.code['a:1']).toBe('old');
  expect(m.last).toBe('b');
});

test('newer code wins', () => {
  const m = mergeProgress({ done: {}, code: { k: 'v1' }, codeT: { k: 1 }, last: null, lastT: 0 }, { code: { k: 'v2' }, codeT: { k: 2 } });
  expect(m.code.k).toBe('v2');
});

test('data is written to disk with a daily backup', async () => {
  const f = tmpFile();
  await put(f, { done: { x: true } });
  await put(f, { done: { y: true } });
  expect(existsSync(f)).toBe(true);
  expect(readdirSync(join(f, '..')).some(n => /^progress-\d{4}-\d\d-\d\d\.json$/.test(n))).toBe(true);
});

test('bad body is rejected', async () => {
  const r = await handle(new Request('http://x/api/progress', { method: 'PUT', body: 'nope' }), tmpFile());
  expect(r.status).toBe(400);
});

test('serves the course and blocks path escapes and dotfiles', async () => {
  expect((await handle(new Request('http://x/'))).status).toBe(200);
  expect((await handle(new Request('http://x/demo.html'))).status).toBe(200);
  expect((await handle(new Request('http://x/%2e%2e/%2e%2e/etc/passwd'))).status).toBe(404);
  expect((await handle(new Request('http://x/.git/config'))).status).toBe(404);
});
