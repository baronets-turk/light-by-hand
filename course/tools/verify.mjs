import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { makeRuntime } = require(join(root, 'src/runtime.js'));

const only = process.argv.slice(2).map(f => basename(f));
const files = readdirSync(join(root, 'lessons')).filter(f => f.endsWith('.js')).sort();
const lessons = [], glossary = {};
const errors = [], warnings = [];
const err = (where, msg) => errors.push(`✗ ${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`! ${where}: ${msg}`);

const ctx = vm.createContext({
  Course: {
    lesson(l) { l.__file = this.__file; lessons.push(l); },
    glossary(o) { for (const k in o) { const kk = k.toLowerCase(); if (glossary[kk] && glossary[kk] !== o[k]) warn('glossary', `term "${kk}" defined twice (${this.__file})`); glossary[kk] = o[k]; } },
    __file: '',
  },
  console,
});
for (const f of files) {
  ctx.Course.__file = f;
  try { vm.runInContext(readFileSync(join(root, 'lessons', f), 'utf8'), ctx, { filename: f }); }
  catch (e) { err(f, `file does not load: ${e.message} (remember: wrap the whole file in { ... } so top-level names do not clash with other lesson files)`); }
}

const TYPES = new Set(['text', 'h', 'math', 'callout', 'table', 'recap', 'steps', 'quiz', 'code', 'widget']);
const termRefs = [];
const collect = (where, s) => { if (typeof s !== 'string') return; for (const m of s.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) termRefs.push([where, m[1].trim().toLowerCase()]); };

async function runJS(b, code, withCheck) {
  const logs = [];
  const rt = makeRuntime({ width: 48, height: 27, fast: true, post: (t, d) => { if (t === 'log') logs.push(d); } });
  const g = Object.assign({}, rt.api, {
    __flush: () => rt.flush(),
    __phase: () => {},
    __checkErr: e => { rt.checks.push({ ok: false, msg: 'check crashed: ' + (e && e.message) }); },
    setTimeout, clearTimeout, console,
  });
  const c = vm.createContext(g);
  let body = (b.prelude ? b.prelude + '\n' : '') + code + '\n;await __flush();\n';
  if (withCheck && b.check) body += 'try {\n' + b.check + '\n;await __flush();\n} catch (__e) { __checkErr(__e); }\n';
  let error = null;
  try {
    const p = vm.runInContext('(async () => {\n' + body + '\n})()', c, { timeout: 20000 });
    await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out after 30 s (fast mode renders only 4 rows and 1 frame; is there an endless loop?)')), 30000))]);
  } catch (e) { error = e; }
  return { checks: rt.checks, logs, error };
}

function assembleCode(starter, slots, pick) {
  let s = starter;
  slots.forEach((sl, k) => {
    const ind = (sl.find.match(/^[ \t]*/) || [''])[0];
    s = s.replace(sl.find, () => pick(k).split('\n').map(l => ind + l).join('\n'));
  });
  return s;
}
function checkSlots(w, b) {
  if (b.slots === undefined) return false;
  if (!Array.isArray(b.slots) || !b.slots.length) { err(w, 'slots must be a non-empty array'); return false; }
  let pos = 0, ok = true;
  for (const [k, sl] of b.slots.entries()) {
    const at = typeof sl.find === 'string' && sl.find ? b.starter.indexOf(sl.find, pos) : -1;
    if (at < 0) { err(w, `slot ${k + 1}: find text not found in the starter after the previous slot: ${JSON.stringify(sl.find)}`); ok = false; continue; }
    if (b.starter.indexOf(sl.find, at + 1) >= 0) { err(w, `slot ${k + 1}: find text occurs more than once in the starter`); ok = false; }
    pos = at + sl.find.length;
    if (sl.given) { if (!Array.isArray(sl.options) || sl.options.length !== 1) { err(w, `slot ${k + 1}: a given slot has exactly one option`); ok = false; } continue; }
    if (!Array.isArray(sl.options) || sl.options.length < 3 || sl.options.length > 4) { err(w, `slot ${k + 1}: needs 3 or 4 options (first one right)`); ok = false; continue; }
    if (new Set(sl.options.map(o => o.replace(/\s+/g, ''))).size !== sl.options.length) { err(w, `slot ${k + 1}: options repeat`); ok = false; }
    if (sl.options.some(o => /TODO/.test(o))) { err(w, `slot ${k + 1}: an option contains TODO`); ok = false; }
  }
  return ok;
}

const nums = new Set(), ids = new Set();
for (const l of lessons) {
  const where = `${l.__file} ${l.id || '?'}`;
  if (!l.id || typeof l.num !== 'number' || !l.part || !l.title || !Array.isArray(l.blocks)) { err(where, 'lesson needs id, num, part, title, blocks'); continue; }
  if (ids.has(l.id)) err(where, `duplicate lesson id ${l.id}`);
  if (nums.has(l.num)) err(where, `duplicate lesson num ${l.num}`);
  ids.add(l.id); nums.add(l.num);
  collect(where, l.summary); (l.goals || []).forEach(g => collect(where, g));
  const bids = new Set();
  for (const [i, b] of l.blocks.entries()) {
    const w = `${where} block ${i}${b.id ? ' (' + b.id + ')' : ''}`;
    if (!TYPES.has(b.type)) { err(w, `unknown type "${b.type}"`); continue; }
    if (b.id) { if (bids.has(b.id)) err(w, 'duplicate block id'); bids.add(b.id); }
    ['html', 'task', 'q', 'explain', 'caption', 'title'].forEach(k => collect(w, b[k]));
    if (b.legend) b.legend.forEach(x => collect(w, x[1]));
    if (b.items) b.items.forEach(x => typeof x === 'string' ? collect(w, x) : (collect(w, x.html), collect(w, x.title)));
    if (b.options) b.options.forEach(o => typeof o === 'string' ? collect(w, o) : (collect(w, o.text), collect(w, o.why)));
    if (b.rows) b.rows.forEach(r => r.forEach(cell => collect(w, cell)));
    if (b.type === 'text' && typeof b.html !== 'string') err(w, 'text needs html');
    if (b.type === 'h' && typeof b.text !== 'string') err(w, 'h needs text');
    if (b.type === 'math' && typeof b.formula !== 'string') err(w, 'math needs formula');
    if (b.type === 'widget' && typeof b.setup !== 'function') err(w, 'widget needs setup(el, api)');
    if (b.type === 'quiz') {
      if (!Array.isArray(b.options) || b.options.length < 2) err(w, 'quiz needs options');
      else if (!(b.answer >= 0 && b.answer < b.options.length)) err(w, 'quiz answer index out of range');
      if (!b.explain) warn(w, 'quiz without explain');
    }
    if (b.type === 'steps' && (!Array.isArray(b.items) || !b.items.length)) err(w, 'steps needs items');
    if (b.type === 'code') {
      if (!b.id) err(w, 'code block needs an id');
      if (typeof b.starter !== 'string') err(w, 'code block needs starter');
      if (!b.optional && typeof b.solution !== 'string') err(w, 'required code block needs a solution');
      const slotsOk = checkSlots(w, b);
      if (!b.optional && !b.slots && /TODO/.test(b.starter || '')) warn(w, 'no slots: this exercise has no Assemble mode');
      if (b.lang === 'glsl') {
        for (const k of ['starter', 'solution']) if (b[k] && !/void\s+mainImage\s*\(/.test(b[k])) err(w, `${k} has no mainImage()`);
        continue;
      }
      if (only.length && !only.includes(l.__file)) continue;
      if (!b.optional && !b.check) warn(w, 'required JS block without check: it passes on any run without error');
      if (b.solution) {
        const r = await runJS(b, b.solution, true);
        if (r.error) err(w, `solution throws: ${r.error.message}`);
        else if (b.check && !r.checks.length) err(w, 'check ran but recorded no expect() calls');
        const bad = r.checks.filter(c => !c.ok);
        if (bad.length) err(w, `solution fails checks: ${bad.map(c => c.msg).join(' | ')}`);
      }
      if (b.starter) {
        const r = await runJS(b, b.starter, false);
        if (r.error && /SyntaxError/.test(r.error.name || '') ) err(w, `starter has a syntax error: ${r.error.message}`);
        else if (r.error) warn(w, `starter throws when run: ${r.error.message}`);
        if (b.check && b.solution) {
          const r2 = await runJS(b, b.starter, true);
          if (!r2.error && r2.checks.length && r2.checks.every(c => c.ok)) warn(w, 'starter already passes every check');
        }
      }
      if (slotsOk && b.check) {
        const good = assembleCode(b.starter, b.slots, k => b.slots[k].options[0]);
        const r = await runJS(b, good, true);
        const bad = r.checks.filter(c => !c.ok);
        if (r.error) err(w, `assembled with the right options it throws: ${r.error.message}`);
        else if (!r.checks.length || bad.length) err(w, `assembled with the right options it fails: ${bad.map(c => c.msg).join(' | ') || 'no checks ran'}`);
        for (const [k, sl] of b.slots.entries()) for (let j = 1; j < sl.options.length; j++) {
          const code = assembleCode(b.starter, b.slots, q => b.slots[q].options[q === k ? j : 0]);
          const rr = await runJS(b, code, true);
          if (rr.error && /SyntaxError/.test(rr.error.name || '')) err(w, `slot ${k + 1} option ${j + 1} is not valid JS: ${rr.error.message}`);
          else if (!rr.error && rr.checks.length && rr.checks.every(c => c.ok)) err(w, `slot ${k + 1} wrong option ${j + 1} passes every check: ${JSON.stringify(sl.options[j])}`);
        }
      }
    }
  }
}
for (const [w, k] of termRefs) if (!glossary[k]) err(w, `glossary term [[${k}]] is not defined (add it with Course.glossary)`);

const sorted = [...lessons].sort((a, b) => a.num - b.num);
console.log(`Lessons: ${sorted.map(l => `${l.num}:${l.id}`).join(', ')}`);
console.log(`Glossary terms: ${Object.keys(glossary).length}`);
warnings.forEach(w => console.log(w));
errors.forEach(e => console.log(e));
console.log(errors.length ? `\n${errors.length} error(s)` : '\nAll good.');
process.exit(errors.length ? 1 : 0);
