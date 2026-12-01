import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, normalize, sep } from 'node:path';

const SITE_ROOT = normalize(join(import.meta.dir, '..', '..'));
const DATA_DIR = process.env.LBH_DATA || join(homedir(), '.light-by-hand');
const DATA_FILE = join(DATA_DIR, 'progress.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

type Progress = {
  done: Record<string, boolean>;
  code: Record<string, string>;
  codeT: Record<string, number>;
  asm: Record<string, number[]>;
  asmT: Record<string, number>;
  asmMode?: boolean;
  last: string | null;
  lastT: number;
};

const empty = (): Progress => ({ done: {}, code: {}, codeT: {}, asm: {}, asmT: {}, last: null, lastT: 0 });

/** Merges two progress snapshots: finished items are never lost, and for code, Assemble choices and the last opened lesson the newer edit wins. */
export function mergeProgress(base: Progress, incoming: Partial<Progress>): Progress {
  const out: Progress = {
    done: { ...base.done },
    code: { ...base.code },
    codeT: { ...base.codeT },
    asm: { ...(base.asm || {}) },
    asmT: { ...(base.asmT || {}) },
    last: base.last,
    lastT: base.lastT || 0,
  };
  for (const [k, v] of Object.entries(incoming.done || {})) if (v === true) out.done[k] = true;
  const inT = incoming.codeT || {};
  for (const [k, v] of Object.entries(incoming.code || {})) {
    if (typeof v !== 'string') continue;
    const t = Number(inT[k]) || 0;
    if (out.code[k] === undefined || t > (out.codeT[k] || 0)) { out.code[k] = v; out.codeT[k] = t; }
  }
  const inA = incoming.asmT || {};
  for (const [k, v] of Object.entries(incoming.asm || {})) {
    if (!Array.isArray(v) || !v.every(x => Number.isInteger(x))) continue;
    const t = Number(inA[k]) || 0;
    if (out.asm[k] === undefined || t > (out.asmT[k] || 0)) { out.asm[k] = v; out.asmT[k] = t; }
  }
  if ((Number(incoming.lastT) || 0) > out.lastT && typeof incoming.last === 'string') { out.last = incoming.last; out.lastT = Number(incoming.lastT); }
  return out;
}

/** Reads the saved progress file, or returns an empty snapshot when there is none yet. */
export function loadProgress(file = DATA_FILE): Progress {
  if (!existsSync(file)) return empty();
  return mergeProgress(empty(), JSON.parse(readFileSync(file, 'utf8')));
}

/** Writes progress atomically and keeps one backup copy per day next to it. */
export function saveProgress(p: Progress, file = DATA_FILE) {
  const dir = join(file, '..');
  mkdirSync(dir, { recursive: true });
  if (existsSync(file)) {
    const backup = join(dir, `progress-${new Date().toISOString().slice(0, 10)}.json`);
    if (!existsSync(backup)) copyFileSync(file, backup);
  }
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(p, null, 1));
  renameSync(tmp, file);
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

/** Handles one HTTP request: the progress API plus static files of the course. */
export async function handle(req: Request, file = DATA_FILE): Promise<Response> {
  const url = new URL(req.url);
  if (url.pathname === '/api/progress') {
    if (req.method === 'GET') return json(loadProgress(file));
    if (req.method === 'PUT' || req.method === 'POST') {
      let body: Partial<Progress>;
      try { body = await req.json(); } catch { return json({ error: 'body must be JSON' }, 400); }
      if (!body || typeof body !== 'object') return json({ error: 'body must be an object' }, 400);
      const merged = mergeProgress(loadProgress(file), body);
      saveProgress(merged, file);
      return json(merged);
    }
    return json({ error: 'method not allowed' }, 405);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('method not allowed', { status: 405 });
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const path = normalize(join(SITE_ROOT, rel));
  if (!path.startsWith(SITE_ROOT + sep) || rel.split('/').some(s => s.startsWith('.'))) return new Response('not found', { status: 404 });
  const f = Bun.file(path);
  if (!(await f.exists())) return new Response('not found', { status: 404 });
  return new Response(f, { headers: { 'cache-control': 'no-cache' } });
}

if (import.meta.main) {
  Bun.serve({ hostname: HOST, port: PORT, fetch: req => handle(req) });
  console.log(`Light by Hand: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`);
  console.log(`Progress file: ${DATA_FILE}`);
}
