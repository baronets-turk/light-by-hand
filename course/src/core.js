(() => {
'use strict';

const LS_KEY = 'lightbyhand.v1';
const store = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { s = {}; }
  s.done = s.done || {};
  s.code = s.code || {};
  s.codeT = s.codeT || {};
  s.asm = s.asm || {};
  s.asmT = s.asmT || {};
  s.last = s.last || null;
  s.lastT = s.lastT || 0;
  return s;
})();

const API = 'api/progress';
const sync = { mode: 'local', timer: 0 };
function mergeInto(remote) {
  if (!remote || typeof remote !== 'object') return;
  for (const k in remote.done || {}) if (remote.done[k] === true) store.done[k] = true;
  const rt = remote.codeT || {};
  for (const k in remote.code || {}) {
    const t = Number(rt[k]) || 0;
    if (typeof remote.code[k] === 'string' && (store.code[k] === undefined || t > (store.codeT[k] || 0))) { store.code[k] = remote.code[k]; store.codeT[k] = t; }
  }
  const at = remote.asmT || {};
  for (const k in remote.asm || {}) {
    const t = Number(at[k]) || 0;
    if (Array.isArray(remote.asm[k]) && (store.asm[k] === undefined || t > (store.asmT[k] || 0))) { store.asm[k] = remote.asm[k]; store.asmT[k] = t; }
  }
  if ((Number(remote.lastT) || 0) > store.lastT && typeof remote.last === 'string') { store.last = remote.last; store.lastT = Number(remote.lastT); }
}
function setSync(mode) {
  if (sync.mode === mode) return;
  sync.mode = mode;
  const el = document.getElementById('syncState');
  if (el) paintSync(el);
}
function paintSync(el) {
  const txt = { server: 'Progress saved on your server', offline: 'Server unreachable · saved in this browser', local: 'Progress saved in this browser' }[sync.mode];
  el.className = 'sync s-' + sync.mode;
  el.textContent = txt;
}
async function push(keepalive) {
  clearTimeout(sync.timer); sync.timer = 0;
  try {
    const r = await fetch(API, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(store), keepalive: !!keepalive });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (!keepalive) { mergeInto(await r.json()); try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {} }
    setSync('server');
  } catch (e) { setSync('offline'); }
}
async function initSync() {
  if (location.protocol === 'file:') return;
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 2000);
    const r = await fetch(API, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
    mergeInto(await r.json());
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {}
    sync.mode = 'server';
    push();
    addEventListener('pagehide', () => { if (sync.timer) push(true); });
    setInterval(() => { if (sync.mode === 'offline') push(); }, 30000);
  } catch (e) {}
}
const save = () => {
  try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) {}
  if (sync.mode !== 'local') { clearTimeout(sync.timer); sync.timer = setTimeout(() => push(), 700); }
};

const lessons = [];
const glossary = {};
let disposers = [];
const onDispose = fn => disposers.push(fn);

const Course = window.Course = {
  /** Registers one lesson. See AUTHORING.md for the object shape. */
  lesson(l) { lessons.push(l); },
  /** Adds glossary terms: { key: 'definition html' }. Keys are matched case-insensitively. */
  glossary(obj) { for (const k in obj) glossary[k.toLowerCase()] = obj[k]; },
  /** Starts the app once every lesson script has registered. */
  boot,
};

const $ = (sel, root = document) => root.querySelector(sel);
function h(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IS_MAC = /Mac|iPhone|iPad|iPod/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '');
const MOD = IS_MAC ? '⌘' : 'Ctrl';
const rich = s => String(s || '').replace(/⌘\s*\/\s*Ctrl/g, MOD).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, k, t) => `<button type="button" class="term" data-k="${esc(k.trim().toLowerCase())}">${t || k}</button>`);

function toast(msg, kind = 'ok') {
  const t = h('div', 'toast ' + kind, msg);
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 400); }, 2600);
}

const probeEl = h('i');
probeEl.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
const css = name => {
  if (!probeEl.isConnected) document.body.appendChild(probeEl);
  probeEl.style.color = `var(${name})`;
  return getComputedStyle(probeEl).color;
};

/* ---------------- syntax highlighting ---------------- */
const KW = {
  js: new Set('const let var function return if else for while do break continue new of in typeof instanceof await async class this switch case default try catch throw finally yield'.split(' ')),
  glsl: new Set('in out inout uniform const return if else for while do break continue struct discard precision highp mediump lowp layout flat smooth'.split(' ')),
};
const TYPES = {
  js: new Set('true false null undefined NaN Infinity Math Array Float32Array Float64Array Uint8Array Number String Object'.split(' ')),
  glsl: new Set('void bool int uint float vec2 vec3 vec4 ivec2 ivec3 ivec4 uvec2 uvec3 uvec4 bvec2 bvec3 mat2 mat3 mat4 sampler2D true false'.split(' ')),
};
function highlight(src, lang) {
  const kw = KW[lang] || KW.js, ty = TYPES[lang] || TYPES.js;
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+\.?\d*(?:[eE][+-]?\d+)?[uf]?\b|\.\d+(?:[eE][+-]?\d+)?\b)|(#\s*\w+)|([A-Za-z_$][\w$]*)/g;
  let out = '', last = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index));
    const tok = esc(m[0]);
    if (m[1]) out += `<span class="t-c">${tok}</span>`;
    else if (m[2]) out += `<span class="t-s">${tok}</span>`;
    else if (m[3]) out += `<span class="t-n">${tok}</span>`;
    else if (m[4]) out += `<span class="t-k">${tok}</span>`;
    else {
      const w = m[0];
      if (kw.has(w)) out += `<span class="t-k">${tok}</span>`;
      else if (ty.has(w)) out += `<span class="t-t">${tok}</span>`;
      else if (/^\s*\(/.test(src.slice(re.lastIndex, re.lastIndex + 40))) out += `<span class="t-f">${tok}</span>`;
      else out += tok;
    }
    last = re.lastIndex;
  }
  return out + esc(src.slice(last));
}

function bracketHint(code) {
  const st = [], pairs = { ')': '(', ']': '[', '}': '{' };
  let line = 1, i = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i += 2; while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) { if (code[i] === '\n') line++; i++; } i += 2; continue; }
    if (c === '"' || c === "'" || c === '`') { const q = c; i++; while (i < code.length && code[i] !== q) { if (code[i] === '\\') i++; else if (code[i] === '\n') { if (q !== '`') break; line++; } i++; } i++; continue; }
    if ('([{'.includes(c)) st.push({ c, line });
    else if (')]}'.includes(c)) {
      const top = st.pop();
      if (!top) return { line, msg: `Unexpected "${c}" with no matching opening bracket.` };
      if (top.c !== pairs[c]) return { line, msg: `"${c}" closes "${top.c}" opened on line ${top.line}.` };
    }
    i++;
  }
  if (st.length) { const t = st[st.length - 1]; return { line: t.line, msg: `"${t.c}" opened here is never closed.` }; }
  return null;
}

/* ---------------- editor ---------------- */
const LH = 21, PAD = 12;
let charW = 0;
function measureChar() {
  if (charW) return charW;
  const s = h('span', 'ed-measure', 'x'.repeat(100));
  document.body.appendChild(s);
  charW = s.getBoundingClientRect().width / 100 || 8;
  s.remove();
  return charW;
}

/** A lightweight code editor: textarea over a highlighted <pre>, with gutter, smart indent and shortcuts. */
function Editor(parent, opts) {
  const lang = opts.lang || 'js';
  const root = h('div', 'ed');
  const gut = h('div', 'ed-gut');
  const scroller = h('div', 'ed-scroll');
  const layer = h('div', 'ed-layer');
  const band = h('div', 'ed-band');
  const pre = h('pre', 'ed-hl');
  const ta = h('textarea', 'ed-ta');
  ta.spellcheck = false;
  ['autocapitalize', 'autocomplete', 'autocorrect'].forEach(a => ta.setAttribute(a, 'off'));
  ta.setAttribute('wrap', 'off');
  ta.setAttribute('aria-label', 'Code editor');
  layer.append(band, pre, ta);
  scroller.append(layer);
  root.append(gut, scroller);
  parent.append(root);
  let errLine = 0, nLines = 0;

  function sync() {
    const v = ta.value;
    pre.innerHTML = highlight(v, lang) + '\n';
    const lines = v.split('\n');
    if (lines.length !== nLines) {
      nLines = lines.length;
      gut.innerHTML = lines.map((_, i) => `<div>${i + 1}</div>`).join('');
    }
    const cw = measureChar();
    const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const hgt = nLines * LH + PAD * 2;
    layer.style.height = hgt + 'px';
    gut.style.height = hgt + 'px';
    layer.style.width = `max(100%, ${Math.ceil(longest * cw + PAD * 2 + 24)}px)`;
    paintErr();
  }
  function paintErr() {
    [...gut.children].forEach((d, i) => d.classList.toggle('err', i + 1 === errLine));
    band.style.display = errLine ? 'block' : 'none';
    band.style.top = (PAD + (errLine - 1) * LH) + 'px';
  }
  function insert(text) {
    ta.focus();
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
    changed();
  }
  function changed() { sync(); if (opts.onChange) opts.onChange(ta.value); }
  function lineBounds() {
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    let le = v.indexOf('\n', e - (e > s && v[e - 1] === '\n' ? 1 : 0));
    if (le < 0) le = v.length;
    return { ls, le, v };
  }
  function mapLines(fn) {
    const { ls, le, v } = lineBounds();
    const block = v.slice(ls, le), out = block.split('\n').map(fn).join('\n');
    ta.setSelectionRange(ls, le);
    insert(out);
    ta.setSelectionRange(ls, ls + out.length);
  }
  ta.addEventListener('input', changed);
  ta.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === 'Enter') { e.preventDefault(); if (opts.onRun) opts.onRun(); return; }
    if (mod && e.key === 's') { e.preventDefault(); if (opts.onRun) opts.onRun(); return; }
    if (mod && e.key === '/') {
      e.preventDefault();
      const { ls, le, v } = lineBounds();
      const ls2 = v.slice(ls, le).split('\n');
      const allC = ls2.filter(l => l.trim()).every(l => /^\s*\/\//.test(l));
      mapLines(l => allC ? l.replace(/^(\s*)\/\/ ?/, '$1') : (l.trim() ? l.replace(/^(\s*)/, '$1// ') : l));
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (ta.selectionStart !== ta.selectionEnd && ta.value.slice(ta.selectionStart, ta.selectionEnd).includes('\n')) {
        mapLines(l => e.shiftKey ? l.replace(/^ {1,2}/, '') : '  ' + l);
      } else if (e.shiftKey) {
        const { ls } = lineBounds();
        const v = ta.value;
        const n = v.slice(ls, ls + 2) === '  ' ? 2 : v[ls] === ' ' ? 1 : 0;
        if (n) { const s = ta.selectionStart; ta.setSelectionRange(ls, ls + n); insert(''); ta.setSelectionRange(s - n, s - n); }
      } else insert('  ');
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const v = ta.value, s = ta.selectionStart;
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      const cur = v.slice(ls, s), ind = (cur.match(/^\s*/) || [''])[0];
      const prev = cur.trimEnd().slice(-1), next = v[ta.selectionEnd];
      if ('{(['.includes(prev) && prev && '})]'.includes(next || ' ') && next) {
        insert('\n' + ind + '  ' + '\n' + ind);
        const p = ls + cur.length + 1 + ind.length + 2;
        ta.setSelectionRange(p, p);
      } else insert('\n' + ind + ('{(['.includes(prev) && prev ? '  ' : ''));
      return;
    }
    if ((e.key === '}' || e.key === ')' || e.key === ']') && !mod) {
      const v = ta.value, s = ta.selectionStart;
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      if (/^\s+$/.test(v.slice(ls, s)) && v.slice(ls, s).length >= 2 && ta.selectionStart === ta.selectionEnd) {
        e.preventDefault();
        ta.setSelectionRange(s - 2, s);
        insert(e.key);
      }
    }
  });
  ta.value = opts.value || '';
  sync();
  const ro = new ResizeObserver(() => sync());
  ro.observe(scroller);
  onDispose(() => ro.disconnect());
  return {
    root,
    get value() { return ta.value; },
    set(v) { ta.focus(); ta.select(); insert(v); ta.setSelectionRange(0, 0); ta.scrollTop = 0; scroller.scrollLeft = 0; },
    setError(line) { errLine = line || 0; paintErr(); if (line && root.offsetParent) { const r = root.getBoundingClientRect(); const y = r.top + PAD + (line - 1) * LH; if (y < 60 || y > innerHeight - 60) window.scrollBy({ top: y - innerHeight / 2, behavior: 'smooth' }); } },
    focus() { ta.focus(); },
  };
}

/* ---------------- JS runner ---------------- */
async function __runCode(rt, m, post, useWith) {
  const AsyncFunction = (async () => {}).constructor;
  const pre = m.prelude ? m.prelude + '\n' : '';
  const preLines = m.prelude ? m.prelude.split('\n').length : 0;
  const userLines = m.code.split('\n').length;
  let phase = 'code';
  const api = Object.assign({}, rt.api, {
    __flush: () => rt.flush(),
    __phase: p => { phase = p; },
    __checkErr: e => { rt.checks.push({ ok: false }); post('check', { ok: false, msg: 'The check itself crashed: ' + (e && e.message ? e.message : String(e)) + ' (is a function missing or misnamed?)' }); },
  });
  let body = pre + m.code + '\n;await __flush();\n';
  if (m.check) body += '__phase("check");\ntry {\n' + m.check + '\n;await __flush();\n} catch (__e) { __checkErr(__e); }\n';
  let fn;
  try {
    if (useWith) fn = new AsyncFunction('__api', 'with (__api) {\n' + body + '\n}');
    else { for (const k in api) self[k] = api[k]; fn = new AsyncFunction(body); }
  } catch (e) { post('error', { message: e.message, line: null, phase: 'syntax' }); return; }
  try { await (useWith ? fn(api) : fn()); }
  catch (e) {
    let line = null;
    const mm = /(?:<anonymous>|AsyncFunction|eval):(\d+):(\d+)/.exec((e && e.stack) || '');
    if (mm) { const L = +mm[1] - 2 - (useWith ? 1 : 0) - preLines; if (L >= 1 && L <= userLines) line = L; }
    post('error', { message: (e && e.message) || String(e), line, phase });
    return;
  }
  post('done', { checks: rt.checks.length, failed: rt.checks.filter(c => !c.ok).length });
}

let workerURL = null;
function getWorkerURL() {
  if (workerURL) return workerURL;
  const src = `${makeRuntime.toString()}\n${__runCode.toString()}\n` +
    `self.onmessage = async e => { const m = e.data; const post = (t, d) => self.postMessage({ t, d });` +
    ` const ctx = m.canvas ? m.canvas.getContext('2d') : null;` +
    ` const rt = makeRuntime({ ctx, width: m.width, height: m.height, post });` +
    ` await __runCode(rt, m, post, false); };`;
  workerURL = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  return workerURL;
}

function startJS(m, canvas, on) {
  let worker = null, rt = null;
  try {
    const off = canvas.transferControlToOffscreen();
    worker = new Worker(getWorkerURL());
    worker.onmessage = e => on(e.data.t, e.data.d);
    worker.onerror = e => { e.preventDefault(); on('error', { message: e.message || 'Worker error', line: null, phase: 'code' }); };
    worker.postMessage(Object.assign({}, m, { canvas: off }), [off]);
    return { stop() { worker.terminate(); } };
  } catch (err) {
    if (worker) worker.terminate();
    const c2 = h('canvas');
    c2.width = canvas.width; c2.height = canvas.height;
    c2.className = canvas.className;
    canvas.replaceWith(c2);
    rt = makeRuntime({ ctx: c2.getContext('2d'), width: m.width, height: m.height, post: (t, d) => on(t, d) });
    __runCode(rt, m, (t, d) => on(t, d), true);
    return { stop() { rt.stop(); }, canvas: c2 };
  }
}

/* ---------------- GLSL runner ---------------- */
const GLSL_PRE = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform int iFrame;
uniform vec4 iMouse;
#define PI 3.14159265359
uint _seed;
uint _pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float random() { _seed = _pcg(_seed); return float(_seed >> 8u) * (1.0 / 16777216.0); }
`;
const GLSL_POST = `
uniform sampler2D _prev;
uniform int _accum;
out vec4 _out;
void main() {
  _seed = _pcg(uint(gl_FragCoord.x) * 1973u + _pcg(uint(gl_FragCoord.y) * 9277u + _pcg(uint(iFrame) * 26699u)));
  vec4 c = vec4(0.0, 0.0, 0.0, 1.0);
  mainImage(c, gl_FragCoord.xy);
  vec3 col = c.rgb;
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  if (_accum == 1) {
    vec4 p = iFrame == 0 ? vec4(0.0) : texelFetch(_prev, ivec2(gl_FragCoord.xy), 0);
    _out = p + vec4(col, 1.0);
  } else _out = vec4(col, 1.0);
}
`;
const GLSL_SHOW = `#version 300 es
precision highp float;
uniform sampler2D _t;
uniform int _mode;
uniform float _exposure;
out vec4 o;
vec3 rrt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  return clamp(O * rrt(I * c), 0.0, 1.0);
}
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec4 a = texelFetch(_t, ivec2(gl_FragCoord.xy), 0);
  vec3 c = a.rgb / max(a.a, 1.0) * _exposure;
  if (_mode == 2) c = srgb(aces(c / 0.6));
  else if (_mode == 1) c = srgb(c);
  else c = clamp(c, 0.0, 1.0);
  o = vec4(c, 1.0);
}
`;
const GLSL_VS = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

function GLRunner(canvas, block, on) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw new Error('WebGL2 is not available in this browser.');
  const floatOK = !!gl.getExtension('EXT_color_buffer_float');
  const W = canvas.width, H = canvas.height;
  const preLines = (GLSL_PRE + (block.glslPrelude ? block.glslPrelude + '\n' : '')).split('\n').length - 1;
  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s) || 'compile error'; gl.deleteShader(s); throw { glsl: log }; }
    return s;
  }
  function prog(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw { glsl: gl.getProgramInfoLog(p) || 'link error' };
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  const show = prog(GLSL_VS, GLSL_SHOW);
  gl.bindVertexArray(gl.createVertexArray());
  const tex = [], fbo = [];
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (floatOK) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, H, 0, gl.RGBA, gl.FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    tex.push(t); fbo.push(f);
  }
  let main = null, cur = 0, frame = 0, t0 = performance.now(), raf = 0, running = false, mouse = [0, 0, 0, 0], probed = false;
  const accum = !!block.accumulate;
  const maxFrames = accum ? (block.frames || 4096) : Infinity;
  const mode = { raw: 0, srgb: 1, aces: 2 }[block.display || (accum ? 'aces' : 'raw')];
  let exposure = 1;

  function compile(src) {
    try {
      const p = prog(GLSL_VS, GLSL_PRE + (block.glslPrelude ? block.glslPrelude + '\n' : '') + src + GLSL_POST);
      if (main) gl.deleteProgram(main.p);
      main = p;
      return { ok: true };
    } catch (e) {
      const log = e.glsl || String(e.message || e);
      const errs = [];
      log.split('\n').forEach(l => {
        const mm = /ERROR:\s*\d+:(\d+):\s*(.*)/.exec(l);
        if (mm) { const L = +mm[1] - preLines; errs.push({ line: L >= 1 ? L : null, msg: mm[2] }); }
      });
      if (!errs.length) errs.push({ line: null, msg: log.trim() });
      return { ok: false, errs };
    }
  }
  function draw() {
    const u = main.u;
    gl.useProgram(main.p);
    gl.uniform3f(u.iResolution, W, H, 1);
    gl.uniform1f(u.iTime, (performance.now() - t0) / 1000);
    gl.uniform1i(u.iFrame, frame);
    gl.uniform4fv(u.iMouse, mouse);
    gl.uniform1i(u._accum, accum ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
    gl.uniform1i(u._prev, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - cur]);
    gl.viewport(0, 0, W, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    cur = 1 - cur;
    frame++;
    present();
  }
  function present() {
    gl.useProgram(show.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
    gl.uniform1i(show.u._t, 0);
    gl.uniform1i(show.u._mode, mode);
    gl.uniform1f(show.u._exposure, exposure);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  let lastStat = 0, statFrames = 0;
  function loop(now) {
    raf = 0;
    if (!running) return;
    const spf = accum ? (block.samplesPerFrame || 1) : 1;
    for (let i = 0; i < spf && frame < maxFrames; i++) draw();
    statFrames += spf;
    if (!probed && block.probes && frame >= (block.probeFrame || 1)) { probed = true; on('probe', readProbes()); }
    if (!lastStat) lastStat = now;
    else if (now - lastStat > 500) {
      on('status', accum ? `${frame.toLocaleString()} samples per pixel · ${(statFrames * 1000 / (now - lastStat || 1)).toFixed(0)} /s` : `frame ${frame.toLocaleString()} · ${(statFrames * 1000 / (now - lastStat || 1)).toFixed(0)} fps`);
      lastStat = now; statFrames = 0;
    }
    if (frame >= maxFrames) { on('status', `Done: ${frame.toLocaleString()} samples per pixel`); running = false; return; }
    if (accum || block.animate || frame < 2) raf = requestAnimationFrame(loop);
    else { on('status', 'Drawn on the GPU'); running = false; }
  }
  function readProbes() {
    const px = new Uint8Array(4);
    return block.probes.map(p => {
      const x = Math.min(W - 1, Math.max(0, Math.floor(p.at[0] * W))), y = Math.min(H - 1, Math.max(0, Math.floor(p.at[1] * H)));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const got = [px[0] / 255, px[1] / 255, px[2] / 255];
      const tol = p.tol === undefined ? 0.1 : p.tol;
      const ok = p.rgb.every((v, i) => Math.abs(v - got[i]) <= tol);
      return { ok, msg: (p.msg || `pixel at (${p.at[0]}, ${p.at[1]})`) + (ok ? '' : ` · expected ≈ (${p.rgb.map(v => v.toFixed(2)).join(', ')}), got (${got.map(v => v.toFixed(2)).join(', ')})`) };
    });
  }
  function reset() { frame = 0; probed = false; t0 = performance.now(); }
  function start() { running = true; if (!raf) raf = requestAnimationFrame(loop); }
  const pt = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (1 - (e.clientY - r.top) / r.height) * H]; };
  let down = false;
  canvas.addEventListener('pointerdown', e => { down = true; canvas.setPointerCapture(e.pointerId); const p = pt(e); mouse = [p[0], p[1], p[0], p[1]]; if (accum) reset(); start(); });
  canvas.addEventListener('pointermove', e => { if (!down) return; const p = pt(e); mouse[0] = p[0]; mouse[1] = p[1]; if (accum) reset(); start(); });
  canvas.addEventListener('pointerup', () => { down = false; mouse[2] = -Math.abs(mouse[2]); });
  return {
    floatOK,
    run(src) { const r = compile(src); if (r.ok) { reset(); start(); } return r; },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    setExposure(ev) { exposure = Math.pow(2, ev); if (main) present(); },
    dispose() { running = false; if (raf) cancelAnimationFrame(raf); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); },
  };
}

/* ---------------- blocks ---------------- */
const blockKey = (lesson, b, i) => `${lesson.id}:${b.id || i}`;
const isRequired = b => (b.type === 'code' && !b.optional) || b.type === 'quiz';
function lessonProgress(l) {
  const req = l.blocks.map((b, i) => [b, i]).filter(([b]) => isRequired(b));
  const done = req.filter(([b, i]) => store.done[blockKey(l, b, i)]).length;
  return { done, total: req.length };
}
function markDone(key, lesson) {
  if (store.done[key]) return;
  store.done[key] = true;
  save();
  refreshSidebar();
  const p = lessonProgress(lesson);
  const lp = document.querySelector('.l-prog');
  if (lp) lp.textContent = `${p.done} / ${p.total} done`;
  if (p.done === p.total) toast(`Lesson ${lesson.num} complete. ${lesson.num < lessons[lessons.length - 1].num ? 'On to the next one.' : 'You finished the course!'}`, 'big');
}

/** Numbers the text figures of a lesson (`<figure class="tfig" data-fig="id">`) as "Figure N.k" and turns every `<button class="figref" data-fig="id">` into a link that scrolls to it. */
function numberFigures(root, num) {
  root.querySelectorAll('figure.tfig[data-fig]').forEach((f, i) => {
    const name = `Figure ${num}.${i + 1}`;
    const cap = f.querySelector('figcaption');
    if (cap) cap.insertAdjacentHTML('afterbegin', `<b>${name}.</b> `);
    root.querySelectorAll(`.figref[data-fig="${f.dataset.fig}"]`).forEach(r => {
      r.textContent = name;
      r.onclick = () => { cancelRestore(); f.scrollIntoView({ behavior: 'smooth', block: 'center' }); f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); };
    });
  });
}
function renderText(b) { const d = h('div', 'b-text prose', rich(b.html)); return d; }
function renderH(b, lesson, i) {
  const e = h('h2', 'b-h', esc(b.text));
  e.id = `s-${lesson.id}-${i}`;
  return e;
}
function renderMath(b) {
  const d = h('div', 'b-math');
  d.append(h('div', 'formula', b.formula));
  if (b.legend && b.legend.length) {
    const t = h('dl', 'legend');
    b.legend.forEach(([sym, meaning]) => { t.append(h('dt', '', sym), h('dd', '', rich(meaning))); });
    d.append(t);
  }
  if (b.caption) d.append(h('div', 'cap', rich(b.caption)));
  return d;
}
const CALLOUT = { tip: 'Tip', warn: 'Watch out', nerd: 'Nerd corner', history: 'History', intuition: 'Intuition', try: 'Try this' };
function renderCallout(b) {
  const d = h('aside', 'b-callout k-' + (b.kind || 'tip'));
  d.append(h('div', 'co-k', CALLOUT[b.kind] || 'Note'));
  if (b.title) d.append(h('div', 'co-t', rich(b.title)));
  d.append(h('div', 'prose', rich(b.html)));
  return d;
}
function renderTable(b) {
  const w = h('div', 'b-table');
  const t = h('table');
  if (b.head) t.append(h('thead', '', '<tr>' + b.head.map(c => `<th>${rich(c)}</th>`).join('') + '</tr>'));
  t.append(h('tbody', '', b.rows.map(r => '<tr>' + r.map(c => `<td>${rich(c)}</td>`).join('') + '</tr>').join('')));
  w.append(t);
  if (b.caption) w.append(h('div', 'cap', rich(b.caption)));
  return w;
}
function renderRecap(b) {
  const d = h('div', 'b-recap');
  d.append(h('div', 'co-k', b.title || 'What you now know'));
  d.append(h('ul', '', b.items.map(x => `<li>${rich(x)}</li>`).join('')));
  return d;
}
function renderSteps(b) {
  const d = h('div', 'b-steps');
  if (b.title) d.append(h('div', 'st-title', rich(b.title)));
  const nav = h('div', 'st-nav'), body = h('div', 'st-body prose'), foot = h('div', 'st-foot');
  let k = 0;
  const prev = h('button', 'btn', '← Back'), next = h('button', 'btn pri', 'Next →');
  const show = () => {
    [...nav.children].forEach((c, i) => c.classList.toggle('on', i === k));
    body.innerHTML = `<h4>${rich(b.items[k].title)}</h4>` + rich(b.items[k].html);
    prev.disabled = k === 0; next.disabled = k === b.items.length - 1;
  };
  b.items.forEach((it, i) => { const p = h('button', 'st-pill', `<span>${i + 1}</span>${rich(it.title)}`); p.onclick = () => { k = i; show(); }; nav.append(p); });
  prev.onclick = () => { if (k > 0) { k--; show(); } };
  next.onclick = () => { if (k < b.items.length - 1) { k++; show(); } };
  foot.append(prev, next);
  d.append(nav, body, foot);
  show();
  return d;
}
function renderQuiz(b, lesson, i) {
  const key = blockKey(lesson, b, i);
  const d = h('div', 'b-quiz' + (store.done[key] ? ' solved' : ''));
  d.append(h('div', 'co-k', 'Check yourself'));
  d.append(h('div', 'q', rich(b.q)));
  const opts = h('div', 'opts'), ex = h('div', 'explain prose');
  b.options.forEach((o, k) => {
    const text = typeof o === 'string' ? o : o.text, why = typeof o === 'string' ? '' : (o.why || '');
    const btn = h('button', 'opt', `<span class="mk">${String.fromCharCode(65 + k)}</span><span>${rich(text)}</span>`);
    btn.onclick = () => {
      const right = k === b.answer;
      btn.classList.add(right ? 'right' : 'wrong');
      ex.innerHTML = (right ? '<b class="ok">Correct.</b> ' : '<b class="bad">Not quite.</b> ') + rich(right ? (b.explain || '') : (why || 'Think again, then try another option.'));
      ex.classList.add('in');
      if (right) { d.classList.add('solved'); markDone(key, lesson); [...opts.children].forEach(c => { c.disabled = true; }); }
    };
    opts.append(btn);
  });
  d.append(opts, ex);
  if (store.done[key]) { const rb = opts.children[b.answer]; rb.classList.add('right'); [...opts.children].forEach(c => { c.disabled = true; }); ex.innerHTML = '<b class="ok">Solved.</b> ' + rich(b.explain || ''); ex.classList.add('in'); }
  return d;
}

/** Builds the program for Assemble mode: each slot's `find` text in the starter is replaced by the chosen option, indented like `find`. pick(k) returns the option text for slot k, or null for an empty slot. */
function assembleCode(starter, slots, pick) {
  let s = starter;
  slots.forEach((sl, k) => {
    const ind = (sl.find.match(/^[ \t]*/) || [''])[0];
    const opt = pick(k);
    const txt = opt === null ? ind + '/* choose */' : opt.split('\n').map(l => ind + l).join('\n');
    s = s.replace(sl.find, () => txt);
  });
  return s;
}
function seededOrder(seed, n) {
  let x = 0;
  for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { x = (x * 1103515245 + 12345) >>> 0; const j = (x >>> 8) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const COARSE = matchMedia('(pointer: coarse)').matches;
const asmPreferred = () => store.asmMode !== undefined ? store.asmMode : COARSE;

function AsmView(parent, b, key, lang, onChange) {
  const root = h('div', 'asm');
  const pre = h('pre', 'hl asm-code');
  const menu = h('div', 'asm-menu');
  root.append(pre, menu);
  parent.append(root);
  const n = b.slots.length;
  let picks = Array.isArray(store.asm[key]) && store.asm[key].length === n ? store.asm[key].slice() : Array(n).fill(-1);
  let reveal = false, open = -1;
  const orders = b.slots.map((sl, k) => seededOrder(key + ':' + k, sl.options.length));
  const chosen = k => reveal || b.slots[k].given ? 0 : picks[k];
  function paint() {
    let html = '', pos = 0, vis = 0;
    b.slots.forEach((sl, k) => {
      const at = b.starter.indexOf(sl.find, pos);
      const ind = (sl.find.match(/^[ \t]*/) || [''])[0];
      html += highlight(b.starter.slice(pos, at), lang) + ind;
      const c = chosen(k);
      if (sl.given) { html += `<span class="asm-given">${highlight(sl.options[0].split('\n').join('\n' + ind), lang)}</span>`; pos = at + sl.find.length; return; }
      const body = c < 0 ? '<span class="asm-empty">tap to choose</span>' : highlight(sl.options[c].split('\n').join('\n' + ind), lang);
      html += `<button class="asm-slot${c < 0 ? ' empty' : ''}${open === k ? ' open' : ''}${reveal ? ' sol' : ''}" data-k="${k}"><span class="asm-n">${++vis}</span>${body}</button>`;
      pos = at + sl.find.length;
    });
    html += highlight(b.starter.slice(pos), lang);
    pre.innerHTML = html;
    pre.querySelectorAll('.asm-slot').forEach(btn => { btn.onclick = () => toggle(+btn.dataset.k); });
    placeMenu();
  }
  function placeMenu() {
    if (open < 0) { menu.classList.remove('in'); menu.innerHTML = ''; root.style.minHeight = ''; return; }
    const sl = b.slots[open];
    menu.innerHTML = `<div class="asm-mh">Slot ${b.slots.slice(0, open + 1).filter(s => !s.given).length}: pick the line that fits</div>`;
    orders[open].forEach(j => {
      const o = h('button', 'asm-opt' + (picks[open] === j ? ' on' : ''), `<pre class="hl">${highlight(sl.options[j], lang)}</pre>`);
      o.dataset.i = j;
      o.onclick = () => { picks[open] = j; store.asm[key] = picks.slice(); store.asmT[key] = Date.now(); save(); const nx = b.slots.findIndex((_, q) => chosen(q) < 0); open = -1; paint(); onChange(); if (nx >= 0) toggle(nx); };
      menu.append(o);
    });
    const btn = pre.querySelector(`.asm-slot[data-k="${open}"]`);
    menu.style.top = (btn.offsetTop + btn.offsetHeight + 4) + 'px';
    menu.classList.add('in');
    root.style.minHeight = (menu.offsetTop + menu.offsetHeight + 12) + 'px';
  }
  function toggle(k) { if (reveal) return; open = open === k ? -1 : k; paint(); }
  paint();
  return {
    root,
    get value() { return assembleCode(b.starter, b.slots, k => chosen(k) < 0 ? null : b.slots[k].options[chosen(k)]); },
    get complete() { return b.slots.every((_, k) => chosen(k) >= 0); },
    reveal(on) { reveal = on; open = -1; paint(); },
    reset() { picks = Array(n).fill(-1); store.asm[key] = picks.slice(); store.asmT[key] = Date.now(); save(); open = -1; paint(); },
  };
}

function renderCode(b, lesson, i) {
  const key = blockKey(lesson, b, i);
  const lang = b.lang || 'js';
  const d = h('div', 'b-code' + (store.done[key] ? ' passed' : ''));
  const head = h('div', 'cb-head');
  head.append(h('span', 'cb-lang', lang === 'glsl' ? 'GLSL · GPU' : 'JavaScript'));
  head.append(h('b', 'cb-title', esc(b.title || 'Exercise')));
  const state = h('span', 'cb-state', b.optional ? 'optional' : (store.done[key] ? 'passed' : 'to do'));
  head.append(state);
  const hasAsm = Array.isArray(b.slots) && b.slots.length > 0;
  let asmOn = hasAsm && asmPreferred();
  let modeSw = null;
  if (hasAsm) {
    modeSw = h('div', 'cb-mode', '<button data-m="0">⌨️ Write</button><button data-m="1">🧩 Assemble</button>');
    head.append(modeSw);
  }
  d.append(head);
  if (b.task) d.append(h('div', 'cb-task prose', rich(b.task)));
  if (b.prelude) {
    const det = h('details', 'cb-prelude');
    det.append(h('summary', '', `Code already written for you (${b.prelude.split('\n').length} lines, runs before yours)`));
    det.append(h('pre', 'hl', highlight(b.prelude, lang)));
    d.append(det);
  }
  if (b.glslPrelude) {
    const det = h('details', 'cb-prelude');
    det.append(h('summary', '', `Shader code already written for you (${b.glslPrelude.split('\n').length} lines)`));
    det.append(h('pre', 'hl', highlight(b.glslPrelude, 'glsl')));
    d.append(det);
  }
  const body = h('div', 'cb-body');
  const left = h('div', 'cb-left'), right = h('div', 'cb-right');
  body.append(left, right);
  d.append(body);
  let mine = store.code[key] !== undefined ? store.code[key] : b.starter;
  let showingSolution = false;
  const ed = Editor(left, {
    value: mine, lang,
    onChange: v => { if (!showingSolution) { mine = v; store.code[key] = v; store.codeT[key] = Date.now(); save(); } },
    onRun: () => run(),
  });
  const asm = hasAsm ? AsmView(left, b, key, lang, () => {}) : null;
  const setMode = on => {
    asmOn = on;
    ed.root.style.display = on ? 'none' : '';
    asm.root.style.display = on ? '' : 'none';
    modeSw.querySelectorAll('button').forEach(x => x.classList.toggle('on', (x.dataset.m === '1') === on));
    d.classList.toggle('asm-on', on);
  };
  if (hasAsm) {
    modeSw.querySelectorAll('button').forEach(x => { x.onclick = () => { const on = x.dataset.m === '1'; store.asmMode = on; save(); setMode(on); }; });
    setMode(asmOn);
  }
  const [cw, ch] = b.canvas || (lang === 'glsl' ? [480, 270] : [320, 180]);
  const outWrap = h('div', 'cb-out');
  let canvas = null;
  const newCanvas = () => {
    const c = h('canvas', 'cb-canvas' + ((b.pixelated !== undefined ? b.pixelated : cw <= 200) ? ' px' : ''));
    c.width = cw; c.height = ch;
    if (canvas) canvas.replaceWith(c); else outWrap.append(c);
    canvas = c;
    return c;
  };
  newCanvas();
  const status = h('div', 'cb-status', lang === 'glsl' ? `Press Run (or ${MOD} + Enter) to compile on the GPU.` : `Press Run (or ${MOD} + Enter).`);
  const coord = h('div', 'cb-coord', lang === 'glsl'
    ? `canvas ${cw} × ${ch} · fragCoord starts at the bottom-left · hover to inspect`
    : `canvas ${cw} × ${ch} · x 0…${cw - 1} → right, y 0…${ch - 1} ↓ down · hover to inspect`);
  const coordIdle = coord.textContent;
  outWrap.addEventListener('pointermove', e => {
    const r = outWrap.getBoundingClientRect();
    const x = Math.min(cw - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * cw)));
    const y = Math.min(ch - 1, Math.max(0, Math.floor((e.clientY - r.top) / r.height * ch)));
    coord.textContent = lang === 'glsl'
      ? `fragCoord = (${x + 0.5}, ${ch - y - 0.5}) of ${cw} × ${ch}   uv = (${((x + 0.5) / cw).toFixed(3)}, ${((ch - y - 0.5) / ch).toFixed(3)})`
      : `x = ${x}, y = ${y} of ${cw} × ${ch}   x / width = ${(x / cw).toFixed(3)}, y / height = ${(y / ch).toFixed(3)}`;
  });
  outWrap.addEventListener('pointerleave', () => { coord.textContent = coordIdle; });
  right.append(outWrap, coord, status);
  let expoInput = null;
  if (lang === 'glsl' && b.accumulate) {
    const row = h('label', 'cb-expo', 'Exposure ');
    expoInput = h('input'); expoInput.type = 'range'; expoInput.min = -3; expoInput.max = 3; expoInput.step = 0.1; expoInput.value = 0;
    row.append(expoInput);
    right.append(row);
  }
  const bar = h('div', 'cb-bar');
  const bRun = h('button', 'btn pri', `▶ Run <kbd>${IS_MAC ? '⌘↵' : 'Ctrl+Enter'}</kbd>`);
  const bStop = h('button', 'btn', '■ Stop');
  const bHint = h('button', 'btn', 'Hint');
  const bSol = h('button', 'btn', 'Show solution');
  const bReset = h('button', 'btn ghost', 'Reset');
  bar.append(bRun, bStop);
  if (b.hints && b.hints.length) bar.append(bHint);
  if (b.solution) bar.append(bSol);
  bar.append(bReset);
  d.append(bar);
  const hintBox = h('div', 'cb-hints');
  d.append(hintBox);
  const cons = h('div', 'cb-console');
  d.append(cons);
  let hintN = 0;
  const updHint = () => { bHint.textContent = hintN < (b.hints || []).length ? `Hint (${(b.hints || []).length - hintN} left)` : 'No more hints'; bHint.disabled = hintN >= (b.hints || []).length; };
  updHint();
  bHint.onclick = () => { if (hintN < b.hints.length) { hintBox.append(h('div', 'hint prose', `<b>Hint ${hintN + 1}.</b> ` + rich(b.hints[hintN]))); hintN++; updHint(); } };
  bSol.onclick = () => {
    showingSolution = !showingSolution;
    if (asm && asmOn) asm.reveal(showingSolution);
    else ed.set(showingSolution ? b.solution : mine);
    bSol.textContent = showingSolution ? 'Back to my code' : 'Show solution';
    d.classList.toggle('sol', showingSolution);
  };
  let armed = 0;
  bReset.onclick = () => {
    if (Date.now() - armed > 3000) { armed = Date.now(); bReset.textContent = 'Click again to reset'; setTimeout(() => { bReset.textContent = 'Reset'; }, 3000); return; }
    armed = 0; bReset.textContent = 'Reset';
    showingSolution = false; bSol.textContent = 'Show solution'; d.classList.remove('sol');
    if (asm && asmOn) { asm.reveal(false); asm.reset(); return; }
    mine = b.starter; store.code[key] = b.starter; store.codeT[key] = Date.now(); save(); ed.set(b.starter);
  };

  let job = null, gl = null, watchdog = 0;
  const line = (cls, html) => { const e = h('div', 'cl ' + cls, html); cons.append(e); cons.scrollTop = cons.scrollHeight; return e; };
  function passed() {
    if (b.optional) { state.textContent = 'ran'; return; }
    d.classList.add('passed'); state.textContent = 'passed';
    if (!store.done[key]) { toast('✓ Exercise passed'); markDone(key, lesson); }
  }
  function stop() {
    if (job) { job.stop(); job = null; }
    if (gl) gl.stop();
    clearTimeout(watchdog);
    bRun.classList.remove('busy');
  }
  function run() {
    stop();
    ed.setError(0);
    cons.innerHTML = '';
    if (asm && asmOn && !asm.complete) { line('mute', 'Pick a line for every numbered slot first: tap a slot to see the choices.'); return; }
    const code = asm && asmOn ? asm.value : ed.value;
    if (lang === 'glsl') {
      if (!gl) {
        try { gl = GLRunner(canvas, b, (t, data) => {
          if (t === 'status') status.textContent = data;
          if (t === 'probe') {
            data.forEach(r => line(r.ok ? 'ok' : 'bad', (r.ok ? '✓ ' : '✗ ') + esc(r.msg)));
            if (data.every(r => r.ok)) passed(); else line('mute', 'Not all checks pass yet. Read the messages above and try again.');
          }
        }); } catch (e) { line('bad', esc(e.message || String(e))); return; }
        if (expoInput) expoInput.oninput = () => gl.setExposure(parseFloat(expoInput.value));
        onDispose(() => gl && gl.dispose());
      }
      const r = gl.run(code);
      if (!r.ok) {
        status.textContent = 'Compile error';
        r.errs.forEach(e => line('bad', (e.line ? `Line ${e.line}: ` : '') + esc(e.msg)));
        const first = r.errs.find(e => e.line);
        if (first) ed.setError(first.line);
        return;
      }
      line('ok', '✓ Compiled on the GPU' + (b.accumulate ? '. Samples keep adding up; drag on the image if the shader uses iMouse.' : '.'));
      if (!b.probes) passed();
      return;
    }
    const c = newCanvas();
    bRun.classList.add('busy');
    status.textContent = 'Running…';
    let gotChecks = 0, failed = 0;
    const t0 = performance.now();
    watchdog = setTimeout(() => line('mute', 'Still running after 15 s. If you suspect an endless loop, press Stop.'), 15000);
    job = startJS({ code, prelude: b.prelude || '', check: b.check || '', width: cw, height: ch }, c, (t, data) => {
      if (t === 'log') line('log', esc(data));
      else if (t === 'status') status.textContent = data;
      else if (t === 'check') { gotChecks++; if (!data.ok) failed++; line(data.ok ? 'ok' : 'bad', (data.ok ? '✓ ' : '✗ ') + rich(esc(data.msg))); }
      else if (t === 'error') {
        bRun.classList.remove('busy'); clearTimeout(watchdog);
        if (data.phase === 'syntax') {
          const hint = bracketHint(code);
          line('bad', `Syntax error: ${esc(data.message)}` + (hint ? `<br>Probably line ${hint.line}: ${esc(hint.msg)}` : ''));
          if (hint) ed.setError(hint.line);
        } else {
          line('bad', `${data.phase === 'check' ? 'Error while checking' : 'Error'}${data.line ? ` on line ${data.line}` : ''}: ${esc(data.message)}`);
          if (data.line) ed.setError(data.line);
        }
        status.textContent = 'Stopped with an error';
        job = null;
      } else if (t === 'done') {
        bRun.classList.remove('busy'); clearTimeout(watchdog);
        if (!status.textContent.startsWith('Rendered') && !status.textContent.startsWith('Frame')) status.textContent = `Finished in ${((performance.now() - t0) / 1000).toFixed(2)} s`;
        if (b.check) {
          if (gotChecks > 0 && failed === 0) { line('ok', '<b>All checks passed.</b>'); passed(); }
          else if (gotChecks === 0) line('mute', 'No checks ran. Did your code define everything the task asks for?');
          else line('mute', `${failed} of ${gotChecks} checks failed. Fix them and run again. Stuck? Try a hint.`);
        } else passed();
        job = null;
      }
    });
    if (job && job.canvas) canvas = job.canvas;
  }
  bRun.onclick = run;
  bStop.onclick = () => { stop(); status.textContent = 'Stopped'; };
  onDispose(stop);
  if (b.autorun) setTimeout(run, 60);
  return d;
}

/* ---------------- widget API ---------------- */
function widgetAPI(el, own = onDispose) {
  const onDispose = own;
  const api = {};
  api.css = css;
  api.h = h;
  api.esc = esc;
  api.rich = rich;
  api.v = makeRuntime({ width: 1, height: 1 }).api;
  api.fig = (parent, draw, opt = {}) => {
    const box = h('div', 'fig');
    box.style.height = (opt.height || 340) + 'px';
    const c = h('canvas');
    box.append(c);
    parent.append(box);
    const g = c.getContext('2d');
    const f = { canvas: c, ctx: g, box, W: 0, H: 0, redraw() { if (f.W > 0) draw(g, f.W, f.H, f); } };
    const ro = new ResizeObserver(() => {
      const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      f.W = r.width; f.H = r.height;
      c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d));
      g.setTransform(d, 0, 0, d, 0, 0);
      f.redraw();
    });
    ro.observe(c);
    onDispose(() => ro.disconnect());
    themeFigs.push(f);
    return f;
  };
  api.drag = (f, handles, opt = {}) => {
    let act = null;
    const pos = e => { const r = f.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    f.canvas.style.touchAction = 'none';
    f.canvas.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    f.canvas.addEventListener('pointerdown', e => {
      const [x, y] = pos(e);
      let best = opt.radius || 30; act = null;
      for (const hd of handles()) { const dd = Math.hypot(hd.x - x, hd.y - y); if (dd < best) { best = dd; act = hd; } }
      if (!act && opt.onEmpty) { opt.onEmpty(x, y); f.redraw(); }
      if (act) { f.canvas.setPointerCapture(e.pointerId); e.preventDefault(); document.body.classList.add('dragging'); act.set(x, y); f.redraw(); }
    });
    f.canvas.addEventListener('pointermove', e => {
      const [x, y] = pos(e);
      if (!act) { const near = handles().some(hd => Math.hypot(hd.x - x, hd.y - y) < (opt.radius || 30)); f.canvas.style.cursor = near ? 'grab' : ''; return; }
      act.set(x, y); f.redraw();
    });
    const end = () => { act = null; document.body.classList.remove('dragging'); };
    f.canvas.addEventListener('pointerup', end);
    f.canvas.addEventListener('pointercancel', end);
  };
  api.controls = parent => {
    const row = h('div', 'ctl');
    parent.append(row);
    const c = {
      row,
      slider({ label, min = 0, max = 1, step = 0.01, value = 0, format = v => (+v).toFixed(2), onInput }) {
        const l = h('label', 'ctl-s');
        const top = h('span', 'ctl-top', `<span>${rich(label)}</span>`);
        const out = h('b', '', esc(format(value)));
        top.append(out);
        const inp = h('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = value;
        inp.addEventListener('input', () => { out.textContent = format(parseFloat(inp.value)); if (onInput) onInput(parseFloat(inp.value)); });
        l.append(top, inp); row.append(l);
        return { input: inp, get value() { return parseFloat(inp.value); }, set(v) { inp.value = v; out.textContent = format(v); } };
      },
      check({ label, value = false, onChange }) {
        const l = h('label', 'ctl-c');
        const inp = h('input'); inp.type = 'checkbox'; inp.checked = value;
        inp.addEventListener('change', () => onChange && onChange(inp.checked));
        l.append(inp, h('span', '', rich(label))); row.append(l);
        return { input: inp, get value() { return inp.checked; } };
      },
      select({ label, options, value, onChange }) {
        const l = h('label', 'ctl-c', `<span>${rich(label)}</span>`);
        const s = h('select');
        options.forEach(o => { const op = h('option', '', esc(Array.isArray(o) ? o[1] : o)); op.value = Array.isArray(o) ? o[0] : o; s.append(op); });
        if (value !== undefined) s.value = value;
        s.addEventListener('change', () => onChange && onChange(s.value));
        l.append(s); row.append(l);
        return { input: s, get value() { return s.value; } };
      },
      button({ label, primary, onClick }) {
        const bt = h('button', 'btn' + (primary ? ' pri' : ''), rich(label));
        bt.onclick = onClick; row.append(bt);
        return bt;
      },
    };
    return c;
  };
  api.readout = parent => { const r = h('div', 'readout'); parent.append(r); return r; };
  api.line = (g, a, b, color, w = 2, dash) => { g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); };
  api.arrow = (g, a, b, color, w = 2.5) => {
    api.line(g, a, b, color, w);
    const an = Math.atan2(b[1] - a[1], b[0] - a[0]), s = 8 + w * 1.2;
    g.fillStyle = color; g.beginPath(); g.moveTo(b[0], b[1]);
    g.lineTo(b[0] - s * Math.cos(an - 0.42), b[1] - s * Math.sin(an - 0.42));
    g.lineTo(b[0] - s * Math.cos(an + 0.42), b[1] - s * Math.sin(an + 0.42));
    g.closePath(); g.fill();
  };
  api.circle = (g, c, r, stroke, fill, w = 2) => { g.beginPath(); g.arc(c[0], c[1], r, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
  api.knob = (g, p, color) => { api.circle(g, p, 8, css('--panel'), color, 2.5); };
  api.text = (g, s, x, y, color, align = 'left', size = 13, weight = 500) => {
    g.font = `${weight} ${size}px -apple-system, "Segoe UI", system-ui, sans-serif`;
    g.textAlign = align; g.textBaseline = 'middle';
    g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = css('--panel'); g.strokeText(s, x, y);
    g.fillStyle = color; g.fillText(s, x, y);
  };
  api.loop = fn => {
    let raf = 0, vis = false, last = performance.now(), alive = true;
    const io = new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf && alive) { last = performance.now(); raf = requestAnimationFrame(tick); } });
    io.observe(el);
    function tick(now) {
      raf = 0;
      if (!alive || !vis) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (fn(dt, now / 1000) === false) return;
      raf = requestAnimationFrame(tick);
    }
    const ctl = { stop() { alive = false; if (raf) cancelAnimationFrame(raf); raf = 0; }, start() { if (!alive) { alive = true; } if (!raf && vis) { last = performance.now(); raf = requestAnimationFrame(tick); } } };
    onDispose(() => { alive = false; io.disconnect(); if (raf) cancelAnimationFrame(raf); });
    return ctl;
  };
  api.onDispose = onDispose;
  api.lightRoom = (parent, opt) => lightRoom(parent, Object.assign({}, opt, { onDispose }));
  return api;
}
let themeFigs = [];
function renderWidget(b) {
  const d = h('figure', 'b-widget');
  const head = h('div', 'w-head');
  head.append(h('div', 'w-title', b.title ? rich(b.title) : ''));
  const bReset = h('button', 'w-reset', '↺ Reset');
  bReset.type = 'button';
  bReset.title = 'Put everything back as it was at the start';
  head.append(bReset);
  d.append(head);
  const el = h('div', 'w-body');
  d.append(el);
  if (b.caption) d.append(h('figcaption', '', rich(b.caption)));
  let mine = [];
  const stopMine = () => { mine.forEach(fn => { try { fn(); } catch (e) {} }); mine = []; };
  onDispose(stopMine);
  const start = () => {
    try { b.setup(el, widgetAPI(el, fn => mine.push(fn))); }
    catch (e) { console.error(e); el.append(h('div', 'cl bad', 'This experiment failed to start: ' + esc(e.message))); }
  };
  bReset.onclick = () => {
    const hgt = el.offsetHeight;
    el.style.minHeight = hgt + 'px';
    stopMine();
    el.innerHTML = '';
    themeFigs = themeFigs.filter(f => f.canvas.isConnected);
    start();
    requestAnimationFrame(() => { el.style.minHeight = ''; });
  };
  setTimeout(start, 0);
  return d;
}

/* ---------------- 2D light room (landing hero) ---------------- */
function lightRoom(parent, opt = {}) {
  const box = h('div', 'room');
  const rays = h('canvas'), geo = h('canvas');
  box.append(rays, geo);
  parent.append(box);
  const gr = rays.getContext('2d'), gg = geo.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAX = opt.max || 40000;
  const v = { add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, s) => [a[0] * s, a[1] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] };
  const norm = a => v.mul(a, 1 / Math.hypot(a[0], a[1]));
  const segs = [];
  const S = (a, b, kind, alb, cen) => { let n = norm([-(b[1] - a[1]), b[0] - a[0]]); if (cen && v.dot(n, v.sub(v.mul(v.add(a, b), 0.5), cen)) < 0) n = v.mul(n, -1); segs.push({ a, b, kind, alb, n }); };
  S([0.4, 0.4], [15.6, 0.4], 'd', 0.55); S([15.6, 0.4], [15.6, 8.6], 'd', 0.55); S([15.6, 8.6], [0.4, 8.6], 'd', 0.7); S([0.4, 8.6], [0.4, 0.4], 'd', 0.55);
  S([13.4, 0.9], [15.2, 3.6], 'm', 0.95);
  const pr = [[6.7, 2.9], [8.4, 6.1], [5.0, 6.1]], pc = [(6.7 + 8.4 + 5.0) / 3, (2.9 + 6.1 + 6.1) / 3];
  for (let i = 0; i < 3; i++) S(pr[i], pr[(i + 1) % 3], 'g', 0, pc);
  const circ = { c: [11.4, 6.0], r: 1.25 };
  let light = [2.4, 3.3];
  const fres = (ci, eta) => { const s2 = eta * eta * (1 - ci * ci); if (s2 >= 1) return 1; const ct = Math.sqrt(1 - s2); const rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct); return 0.5 * (rs * rs + rp * rp); };
  function hit(o, d) {
    let best = null;
    for (const sg of segs) {
      const e = v.sub(sg.b, sg.a), den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) continue;
      const w = v.sub(sg.a, o), t = (w[0] * e[1] - w[1] * e[0]) / den, s = (w[0] * d[1] - w[1] * d[0]) / den;
      if (t > 1e-7 && s >= 0 && s <= 1 && (!best || t < best.t)) best = { t, n: sg.n, kind: sg.kind, alb: sg.alb };
    }
    const oc = v.sub(o, circ.c), b = v.dot(oc, d), q = b * b - (v.dot(oc, oc) - circ.r * circ.r);
    if (q >= 0) { const sq = Math.sqrt(q); let t = -b - sq; if (t < 1e-7) t = -b + sq; if (t > 1e-7 && (!best || t < best.t)) { const p = v.add(o, v.mul(d, t)); best = { t, n: v.mul(v.sub(p, circ.c), 1 / circ.r), kind: 'g', alb: 0 }; } }
    return best;
  }
  function wl(l) {
    let r = 0, g = 0, b = 0;
    if (l < 440) { r = (440 - l) / 60; b = 1; } else if (l < 490) { g = (l - 440) / 50; b = 1; } else if (l < 510) { g = 1; b = (510 - l) / 20; } else if (l < 580) { r = (l - 510) / 70; g = 1; } else if (l < 645) { r = 1; g = (645 - l) / 65; } else r = 1;
    const f = l < 420 ? 0.3 + 0.7 * (l - 400) / 20 : l > 645 ? 0.3 + 0.7 * (700 - l) / 55 : 1;
    return [Math.round(255 * r * f), Math.round(255 * g * f), Math.round(255 * b * f)];
  }
  let W = 0, H = 0, s = 1, ox = 0, oy = 0, count = 0, raf = 0, alive = true;
  const X = p => [ox + p[0] * s, oy + p[1] * s];
  function drawGeo() {
    gg.clearRect(0, 0, W, H);
    for (const sg of segs) {
      if (sg.kind === 'g') continue;
      gg.strokeStyle = sg.kind === 'm' ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.16)'; gg.lineWidth = sg.kind === 'm' ? 3 : 1.5;
      gg.beginPath(); gg.moveTo(...X(sg.a)); gg.lineTo(...X(sg.b)); gg.stroke();
    }
    gg.strokeStyle = 'rgba(200,225,255,.55)'; gg.fillStyle = 'rgba(160,200,255,.05)'; gg.lineWidth = 1.5;
    gg.beginPath(); pr.forEach((p, i) => { const q = X(p); i ? gg.lineTo(q[0], q[1]) : gg.moveTo(q[0], q[1]); }); gg.closePath(); gg.fill(); gg.stroke();
    const cc = X(circ.c); gg.beginPath(); gg.arc(cc[0], cc[1], circ.r * s, 0, 7); gg.fill(); gg.stroke();
    const L = X(light), rg = gg.createRadialGradient(L[0], L[1], 0, L[0], L[1], 26);
    rg.addColorStop(0, 'rgba(255,250,235,1)'); rg.addColorStop(0.25, 'rgba(255,220,170,.6)'); rg.addColorStop(1, 'rgba(255,200,150,0)');
    gg.fillStyle = rg; gg.beginPath(); gg.arc(L[0], L[1], 26, 0, 7); gg.fill();
    gg.font = '500 13px -apple-system, system-ui, sans-serif'; gg.fillStyle = 'rgba(255,255,255,.75)'; gg.textAlign = 'center';
    gg.fillText('lamp · drag me', L[0], L[1] + 34);
  }
  function restart() { count = 0; gr.globalCompositeOperation = 'source-over'; gr.fillStyle = '#08080a'; gr.fillRect(0, 0, W, H); drawGeo(); if (!raf && alive) raf = requestAnimationFrame(step); }
  function step() {
    raf = 0;
    if (!alive || count >= MAX || !W) return;
    const n = reduce ? MAX : 320;
    gr.globalCompositeOperation = 'lighter'; gr.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, lam = 400 + 300 * Math.random(), c = wl(lam), ior = 1.5 + 0.1 * (302500 / (lam * lam) - 1);
      let o = light, d = [Math.cos(a), Math.sin(a)], T = 1;
      for (let bnc = 0; bnc < 12 && T > 0.02; bnc++) {
        const hh = hit(o, d);
        if (!hh) break;
        const p = v.add(o, v.mul(d, hh.t));
        gr.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0.002, 0.008 * T).toFixed(3)})`;
        const A = X(o), B = X(p); gr.beginPath(); gr.moveTo(A[0], A[1]); gr.lineTo(B[0], B[1]); gr.stroke();
        const front = v.dot(d, hh.n) < 0, nn = front ? hh.n : v.mul(hh.n, -1);
        if (hh.kind === 'g') {
          const eta = front ? 1 / ior : ior, ci = -v.dot(d, nn);
          let nd = null;
          if (Math.random() >= fres(ci, eta)) { const k = 1 - eta * eta * (1 - ci * ci); if (k >= 0) nd = v.add(v.mul(d, eta), v.mul(nn, eta * ci - Math.sqrt(k))); }
          d = nd || v.sub(d, v.mul(nn, 2 * v.dot(d, nn)));
        } else if (hh.kind === 'm') { d = v.sub(d, v.mul(nn, 2 * v.dot(d, nn))); T *= hh.alb; }
        else { T *= hh.alb; const th = Math.asin(2 * Math.random() - 1), cs = Math.cos(th), sn = Math.sin(th); d = [nn[0] * cs - nn[1] * sn, nn[0] * sn + nn[1] * cs]; }
        o = v.add(p, v.mul(d, 1e-6));
      }
    }
    count += n;
    if (opt.onCount) opt.onCount(count);
    if (count < MAX) raf = requestAnimationFrame(step);
  }
  function size() {
    const r = rays.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    for (const c of [rays, geo]) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    gr.setTransform(d, 0, 0, d, 0, 0); gg.setTransform(d, 0, 0, d, 0, 0);
    s = Math.min(W / 16, H / 9); ox = (W - 16 * s) / 2; oy = (H - 9 * s) / 2;
    restart();
  }
  let dragging = false;
  const move = e => {
    const r = geo.getBoundingClientRect();
    const p = [Math.min(15.3, Math.max(0.7, (e.clientX - r.left - ox) / s)), Math.min(8.3, Math.max(0.7, (e.clientY - r.top - oy) / s))];
    if (Math.hypot(p[0] - circ.c[0], p[1] - circ.c[1]) < circ.r + 0.2) return;
    light = p; restart();
  };
  geo.addEventListener('pointerdown', e => { dragging = true; geo.setPointerCapture(e.pointerId); move(e); });
  geo.addEventListener('pointermove', e => { if (dragging) move(e); });
  geo.addEventListener('pointerup', () => { dragging = false; });
  const ro = new ResizeObserver(size);
  ro.observe(rays);
  (opt.onDispose || onDispose)(() => { alive = false; ro.disconnect(); if (raf) cancelAnimationFrame(raf); });
  return box;
}

/* ---------------- glossary popover ---------------- */
const pop = h('div', 'pop');
pop.hidden = true;
let popFor = null;
function showPop(btn) {
  const k = btn.dataset.k, def = glossary[k];
  pop.innerHTML = `<b>${esc(btn.textContent)}</b>${def ? rich(def) : '<i>No definition yet.</i>'}<a href="${GLOSSARY_HREF}">All terms →</a>`;
  pop.hidden = false;
  popFor = btn;
  const r = btn.getBoundingClientRect(), pw = Math.min(340, innerWidth - 24);
  pop.style.width = pw + 'px';
  let x = r.left + r.width / 2 - pw / 2 + scrollX;
  x = Math.max(12 + scrollX, Math.min(x, scrollX + innerWidth - pw - 12));
  pop.style.left = x + 'px';
  const below = r.bottom + 10 + scrollY;
  pop.style.top = below + 'px';
  const ph = pop.getBoundingClientRect().height;
  if (r.bottom + 10 + ph > innerHeight && r.top - ph - 10 > 0) pop.style.top = (r.top - ph - 10 + scrollY) + 'px';
}
function hidePop() { pop.hidden = true; popFor = null; }
document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('.term'); if (t) showPop(t); else if (popFor && !e.target.closest('.pop')) hidePop(); });
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.term'); if (t) { e.preventDefault(); if (popFor === t && !pop.hidden) hidePop(); else showPop(t); } else if (!e.target.closest('.pop')) hidePop(); });
document.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('.term'); if (t) showPop(t); });
addEventListener('keydown', e => { if (e.key === 'Escape') hidePop(); });

/* ---------------- layout & routing ---------------- */
let sideEl, mainEl;
const lessonHref = id => '?lesson=' + encodeURIComponent(id);
const GLOSSARY_HREF = '?glossary';
const HOME_HREF = '?';
function currentRoute() {
  const q = new URLSearchParams(location.search);
  if (q.has('lesson')) return { kind: 'lesson', id: q.get('lesson') };
  if (q.has('glossary')) return { kind: 'glossary' };
  return { kind: 'home' };
}
const routeKey = r => r.kind === 'lesson' ? 'lesson:' + r.id : r.kind;
const SCROLL_KEY = LS_KEY + '.scroll.';
const pageBlocks = () => mainEl ? [...mainEl.querySelectorAll(':scope > * > *')] : [];
function saveScroll() {
  const bl = pageBlocks();
  const i = bl.findIndex(e => e.getBoundingClientRect().bottom > 0);
  const pos = { y: Math.round(scrollY), b: i, o: i >= 0 ? Math.round(bl[i].getBoundingClientRect().top) : 0 };
  try { sessionStorage.setItem(SCROLL_KEY + routeKey(currentRoute()), JSON.stringify(pos)); } catch (e) {}
}
function savedScroll() { try { return JSON.parse(sessionStorage.getItem(SCROLL_KEY + routeKey(currentRoute()))) || { y: 0, b: -1 }; } catch (e) { return { y: 0, b: -1 }; } }
let restoreTimers = [];
function cancelRestore() { restoreTimers.forEach(clearTimeout); restoreTimers = []; }
function restoreScroll(pos) {
  cancelRestore();
  if (!pos.y) return window.scrollTo(0, 0);
  let mine = null;
  const go = () => {
    if (mine !== null && Math.abs(scrollY - mine) > 2) return cancelRestore();
    const el = pageBlocks()[pos.b];
    const y = el ? scrollY + el.getBoundingClientRect().top - pos.o : pos.y;
    if (Math.abs(scrollY - y) > 2) window.scrollTo(0, y);
    mine = scrollY;
  };
  go();
  [50, 200, 500, 1000, 2000].forEach(ms => restoreTimers.push(setTimeout(go, ms)));
}
function navigate(url) {
  saveScroll();
  try { history.pushState(null, '', url); } catch (e) { location.href = url; return; }
  route(false);
}
function upgradeLegacyHash() {
  const m = location.hash.match(/^#\/?(lesson|glossary)(?:\/([^/?#]+))?/);
  if (!m) { if (location.hash === '#/' || location.hash === '#') history.replaceState(null, '', location.pathname + location.search); return; }
  const url = m[1] === 'lesson' ? lessonHref(decodeURIComponent(m[2] || '')) : GLOSSARY_HREF;
  try { history.replaceState(null, '', url); } catch (e) {}
}
function closeNav() { document.body.classList.remove('nav-open'); }
function partsOf() {
  const parts = [];
  lessons.forEach(l => { let p = parts.find(x => x.name === l.part); if (!p) { p = { name: l.part, items: [] }; parts.push(p); } p.items.push(l); });
  return parts;
}
function ring(p) {
  const f = p.total ? p.done / p.total : 0, C = 2 * Math.PI * 7;
  return `<svg class="ring${f >= 1 ? ' full' : ''}" viewBox="0 0 18 18" width="18" height="18"><circle cx="9" cy="9" r="7" class="r0"/><circle cx="9" cy="9" r="7" class="r1" stroke-dasharray="${(f * C).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 9 9)"/></svg>`;
}
function refreshSidebar() {
  if (!sideEl) return;
  const cur = routeKey(currentRoute());
  const total = lessons.reduce((s, l) => { const p = lessonProgress(l); return [s[0] + p.done, s[1] + p.total]; }, [0, 0]);
  sideEl.innerHTML = `
    <a class="brand" href="${HOME_HREF}"><span class="dot"></span>Light by Hand</a>
    <div class="overall"><div class="bar"><i style="width:${total[1] ? (100 * total[0] / total[1]).toFixed(1) : 0}%"></i></div><span>${total[0]} / ${total[1]} exercises and quizzes</span><div id="syncState"></div></div>
    ${partsOf().map(p => `<div class="part"><div class="pn">${esc(p.name)}</div>${p.items.map(l => `<a class="li${cur === 'lesson:' + l.id ? ' on' : ''}" href="${lessonHref(l.id)}">${ring(lessonProgress(l))}<span class="n">${l.num}</span><span class="t">${esc(l.title)}</span></a>`).join('')}</div>`).join('')}
    <div class="part"><div class="pn">Extras</div><a class="li${cur === 'glossary' ? ' on' : ''}" href="${GLOSSARY_HREF}"><span class="n">Aa</span><span class="t">Glossary (${Object.keys(glossary).length} terms)</span></a></div>
    <div class="side-foot"><button class="btn ghost" id="themeBtn">Theme: ${document.documentElement.dataset.theme || 'auto'}</button></div>`;
  paintSync($('#syncState', sideEl));
  $('#themeBtn', sideEl).onclick = () => {
    const order = ['auto', 'light', 'dark'], curT = document.documentElement.dataset.theme || 'auto';
    const next = order[(order.indexOf(curT) + 1) % 3];
    if (next === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
    try { localStorage.setItem(LS_KEY + '.theme', next); } catch (e) {}
    refreshSidebar();
    themeFigs.forEach(f => f.redraw());
  };
}
function dispose() { disposers.forEach(fn => { try { fn(); } catch (e) {} }); disposers = []; themeFigs = []; hidePop(); }

function showHome() {
  const counts = lessons.reduce((s, l) => { l.blocks.forEach(b => { if (b.type === 'code') s.code++; if (b.type === 'quiz') s.quiz++; if (b.type === 'widget') s.wid++; }); return s; }, { code: 0, quiz: 0, wid: 0 });
  const last = store.last && lessons.find(l => l.id === store.last);
  const firstOpen = lessons.find(l => { const p = lessonProgress(l); return p.done < p.total; }) || lessons[0];
  const go = last || firstOpen;
  mainEl.innerHTML = '';
  const hero = h('section', 'hero');
  hero.innerHTML = `<div class="hero-top"><div><h1>Light by Hand</h1><p class="sub">Learn 3D rendering from zero by writing a physically based path tracer yourself, right here in the page. Math, physics and code, one small step at a time.</p><div class="hero-cta"><a class="btn pri big" href="${lessonHref(go ? go.id : '')}">${last ? `Continue: lesson ${go.num}` : 'Start lesson 0'}</a><a class="btn big" href="demo.html" target="_blank">See the final demo</a><a class="btn big" href="${GLOSSARY_HREF}">Glossary</a></div></div>
    <div class="facts"><div><b>${lessons.length}</b><span>lessons</span></div><div><b>${counts.code}</b><span>coding exercises</span></div><div><b>${counts.wid}</b><span>experiments</span></div><div><b>${counts.quiz}</b><span>quizzes</span></div></div></div>`;
  const stage = h('div', 'hero-stage');
  hero.append(stage);
  const cap = h('div', 'hero-cap', '<span>This is real light simulation: rays leave the lamp, bounce off walls, reflect in a mirror and split into colours in a prism and a lens. By lesson 20 you will understand every line that makes this. Drag the lamp.</span><span id="hc">0 rays</span>');
  hero.append(cap);
  mainEl.append(hero);
  lightRoom(stage, { onCount: n => { const e = $('#hc'); if (e) e.textContent = n.toLocaleString() + ' light paths'; } });
  const how = h('section', 'home-sec');
  how.innerHTML = `<h2>How this course works</h2><div class="how">
    <div><b>Read a little</b><span>Short explanations in plain words. Any <button type="button" class="term" data-k="term">dotted word</button> opens a definition.</span></div>
    <div><b>Play with it</b><span>Every idea has an experiment: drag, slide and watch the math move.</span></div>
    <div><b>Write the code</b><span>Exercises run right here. The editor checks your answer and tells you what is wrong.</span></div>
    <div><b>Keep it</b><span>Your code and progress are saved in this browser. Nothing leaves your machine.</span></div></div>`;
  mainEl.append(how);
  const map = h('section', 'home-sec');
  map.innerHTML = '<h2>The map</h2>' + partsOf().map(p => `<div class="map-part"><div class="pn">${esc(p.name)}</div><div class="map">${p.items.map(l => { const pr = lessonProgress(l); return `<a href="${lessonHref(l.id)}" class="${pr.total && pr.done === pr.total ? 'done' : ''}"><small>Lesson ${l.num} · ${l.minutes || 30} min</small><b>${esc(l.title)}</b><span>${esc(l.summary || '')}</span><i class="mbar"><i style="width:${pr.total ? 100 * pr.done / pr.total : 0}%"></i></i></a>`; }).join('')}</div></div>`).join('');
  mainEl.append(map);
}

function showGlossary() {
  mainEl.innerHTML = '';
  const s = h('section', 'lesson');
  s.append(h('div', 'l-kicker', 'Reference'));
  s.append(h('h1', '', 'Glossary'));
  const inp = h('input', 'gl-search'); inp.placeholder = 'Filter terms…'; inp.type = 'search';
  s.append(inp);
  const list = h('dl', 'gl');
  const keys = Object.keys(glossary).sort();
  const paint = q => { list.innerHTML = keys.filter(k => !q || k.includes(q) || glossary[k].toLowerCase().includes(q)).map(k => `<dt id="g-${esc(k)}">${esc(k)}</dt><dd>${rich(glossary[k])}</dd>`).join(''); };
  inp.oninput = () => paint(inp.value.trim().toLowerCase());
  paint('');
  s.append(list);
  mainEl.append(s);
}

function showLesson(id) {
  const idx = lessons.findIndex(l => l.id === id);
  if (idx < 0) return showHome();
  const l = lessons[idx];
  if (store.last !== l.id) { store.last = l.id; store.lastT = Date.now(); save(); }
  mainEl.innerHTML = '';
  const s = h('article', 'lesson');
  s.append(h('div', 'l-kicker', `${esc(l.part)} · Lesson ${l.num} · about ${l.minutes || 30} minutes`));
  s.append(h('h1', '', esc(l.title)));
  if (l.summary) s.append(h('p', 'l-sum', rich(l.summary)));
  if (l.goals && l.goals.length) {
    const g = h('div', 'l-goals');
    g.append(h('div', 'co-k', 'By the end you will'));
    g.append(h('ul', '', l.goals.map(x => `<li>${rich(x)}</li>`).join('')));
    s.append(g);
  }
  const heads = l.blocks.map((b, i) => [b, i]).filter(([b]) => b.type === 'h');
  if (heads.length > 2) {
    const toc = h('nav', 'l-toc');
    toc.innerHTML = '<span>On this page</span>' + heads.map(([b, i]) => `<a href="${lessonHref(l.id)}" data-to="s-${l.id}-${i}">${esc(b.text)}</a>`).join('');
    toc.addEventListener('click', e => { const a = e.target.closest('a[data-to]'); if (!a) return; e.preventDefault(); cancelRestore(); const t = document.getElementById(a.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    s.append(toc);
  }
  l.blocks.forEach((b, i) => {
    let el;
    try {
      switch (b.type) {
        case 'text': el = renderText(b); break;
        case 'h': el = renderH(b, l, i); break;
        case 'math': el = renderMath(b); break;
        case 'callout': el = renderCallout(b); break;
        case 'table': el = renderTable(b); break;
        case 'recap': el = renderRecap(b); break;
        case 'steps': el = renderSteps(b); break;
        case 'quiz': el = renderQuiz(b, l, i); break;
        case 'code': el = renderCode(b, l, i); break;
        case 'widget': el = renderWidget(b); break;
        default: el = h('div', 'cl bad', 'Unknown block type: ' + esc(b.type));
      }
    } catch (e) { console.error(e); el = h('div', 'cl bad', `Block ${i} failed: ${esc(e.message)}`); }
    s.append(el);
  });
  numberFigures(s, l.num);
  const nav = h('div', 'l-nav');
  const prev = lessons[idx - 1], next = lessons[idx + 1];
  const pr = lessonProgress(l);
  nav.innerHTML = `${prev ? `<a class="btn" href="${lessonHref(prev.id)}">← ${prev.num}. ${esc(prev.title)}</a>` : '<span></span>'}<span class="l-prog">${pr.done} / ${pr.total} done</span>${next ? `<a class="btn pri" href="${lessonHref(next.id)}">${next.num}. ${esc(next.title)} →</a>` : '<span></span>'}`;
  s.append(nav);
  mainEl.append(s);
}

function route(restore) {
  dispose();
  cancelRestore();
  const r = currentRoute();
  if (r.kind === 'lesson') showLesson(r.id);
  else if (r.kind === 'glossary') showGlossary();
  else showHome();
  refreshSidebar();
  closeNav();
  if (restore) restoreScroll(savedScroll());
  else window.scrollTo(0, 0);
}

async function boot() {
  lessons.sort((a, b) => a.num - b.num);
  await initSync();
  try { const t = localStorage.getItem(LS_KEY + '.theme'); if (t && t !== 'auto') document.documentElement.dataset.theme = t; } catch (e) {}
  document.body.innerHTML = '';
  const top = h('header', 'topbar', `<button class="btn ghost" id="navBtn">☰ Lessons</button><a href="${HOME_HREF}" class="brand"><span class="dot"></span>Light by Hand</a>`);
  sideEl = h('nav', 'side');
  mainEl = h('main', 'main');
  const scrim = h('div', 'scrim');
  document.body.append(top, sideEl, scrim, mainEl, pop);
  $('#navBtn').onclick = () => document.body.classList.toggle('nav-open');
  scrim.addEventListener('click', closeNav);
  addEventListener('keydown', e => { if (e.key === 'Escape') closeNav(); });
  if (!glossary.term) Course.glossary({ term: 'Words like this one are glossary terms. Hover or tap them for a short definition. The full list is on the Glossary page.' });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => themeFigs.forEach(f => f.redraw()));
  try { history.scrollRestoration = 'manual'; } catch (e) {}
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target) return;
    const href = a.getAttribute('href');
    if (!href.startsWith('?')) return;
    e.preventDefault();
    hidePop();
    navigate(href);
  });
  addEventListener('popstate', () => route(true));
  addEventListener('hashchange', () => { if (/^#\/(lesson|glossary)?/.test(location.hash)) { saveScroll(); upgradeLegacyHash(); route(false); } });
  let scrollT = 0;
  addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(saveScroll, 150); }, { passive: true });
  ['wheel', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, cancelRestore, { passive: true }));
  addEventListener('pagehide', saveScroll);
  const inInteractive = e => { const t = e.target && (e.target.nodeType === 1 ? e.target : e.target.parentElement); return !!(t && t.closest('.fig, .room, .ctl, .cb-out')); };
  document.addEventListener('selectstart', e => { if (document.body.classList.contains('dragging') || inInteractive(e)) e.preventDefault(); });
  document.addEventListener('contextmenu', e => { if (inInteractive(e) && e.target.tagName === 'CANVAS') e.preventDefault(); });
  upgradeLegacyHash();
  route(true);
}
})();
