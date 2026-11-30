/**
 * makeRuntime builds the global API that learner JavaScript runs against.
 * It is used in three places: the Web Worker that runs exercises, the main-thread
 * fallback, and tools/verify.mjs (Node) that checks every lesson solution.
 * env = { ctx, width, height, post(type, data), fast }
 */
function makeRuntime(env) {
  const W = env.width | 0, H = env.height | 0;
  const post = env.post || (() => {});
  const ctx = env.ctx || null;
  const fast = !!env.fast;
  const checks = [];
  let queue = Promise.resolve();
  let lastYield = Date.now();
  let stopped = false;

  const isNum = v => typeof v === 'number';
  const vec = (x = 0, y = x, z = x) => [x, y, z];
  const add = (a, b) => isNum(a) ? (isNum(b) ? a + b : b.map(v => a + v)) : a.map((v, i) => v + (isNum(b) ? b : b[i]));
  const sub = (a, b) => isNum(a) ? (isNum(b) ? a - b : b.map(v => a - v)) : a.map((v, i) => v - (isNum(b) ? b : b[i]));
  const mul = (a, b) => isNum(a) ? (isNum(b) ? a * b : b.map(v => a * v)) : a.map((v, i) => v * (isNum(b) ? b : b[i]));
  const div = (a, b) => isNum(a) ? (isNum(b) ? a / b : b.map(v => a / v)) : a.map((v, i) => v / (isNum(b) ? b : b[i]));
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length = a => Math.sqrt(dot(a, a));
  const normalize = a => { const l = length(a); return l > 0 ? a.map(v => v / l) : a.slice(); };
  const reflect = (d, n) => sub(d, mul(n, 2 * dot(d, n)));
  const refract = (d, n, eta) => {
    const c = -dot(d, n), k = 1 - eta * eta * (1 - c * c);
    if (k < 0) return null;
    return add(mul(d, eta), mul(n, eta * c - Math.sqrt(k)));
  };
  const clamp = (x, lo = 0, hi = 1) => isNum(x) ? Math.min(hi, Math.max(lo, x)) : x.map(v => Math.min(hi, Math.max(lo, v)));
  const mix = (a, b, t) => isNum(a) ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t);
  const smoothstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const luminance = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const srgb1 = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  const toSRGB = c => isNum(c) ? srgb1(c) : c.map(srgb1);
  const rrt = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const aces = c0 => {
    const c = isNum(c0) ? [c0, c0, c0] : c0;
    const a = [0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2], 0.076 * c[0] + 0.90834 * c[1] + 0.01566 * c[2], 0.0284 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]].map(rrt);
    const o = [1.60475 * a[0] - 0.53108 * a[1] - 0.07367 * a[2], -0.10208 * a[0] + 1.10813 * a[1] - 0.00605 * a[2], -0.00327 * a[0] - 0.07276 * a[1] + 1.07602 * a[2]];
    return o.map(v => Math.min(1, Math.max(0, v)));
  };
  const reinhard = c => isNum(c) ? c / (1 + c) : c.map(v => v / (1 + v));
  const random = Math.random;

  const fmt = v => {
    if (typeof v === 'string') return v;
    if (isNum(v)) return Number.isInteger(v) ? String(v) : String(+v.toFixed(6));
    if (Array.isArray(v)) return '[' + v.map(fmt).join(', ') + ']';
    if (v === null || v === undefined) return String(v);
    if (typeof v === 'function') return 'function ' + (v.name || '(anonymous)');
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  };
  const log = (...a) => post('log', a.map(fmt).join(' '));

  const yieldNow = () => new Promise(r => setTimeout(r, 0));
  const maybeYield = async () => {
    if (Date.now() - lastYield > 40) { lastYield = Date.now(); await yieldNow(); }
  };

  function toByte(c, opts) {
    let v = isNum(c) ? [c, c, c] : c;
    if (!v || v.length < 3 || !isFinite(v[0]) || !isFinite(v[1]) || !isFinite(v[2])) v = [1, 0, 1];
    const e = opts.exposure === undefined ? 1 : Math.pow(2, opts.exposure);
    if (e !== 1) v = v.map(x => x * e);
    if (opts.tonemap === 'aces') v = aces(v);
    else if (opts.tonemap === 'reinhard') v = reinhard(v);
    if (opts.gamma) v = toSRGB(v);
    return [Math.round(255 * Math.min(1, Math.max(0, v[0]))), Math.round(255 * Math.min(1, Math.max(0, v[1]))), Math.round(255 * Math.min(1, Math.max(0, v[2])))];
  }

  function enqueue(job) {
    queue = queue.then(job).catch(e => { throw e; });
    return queue;
  }

  let lastFn = null;
  function render(fn, opts = {}) {
    lastFn = fn;
    return enqueue(async () => {
      if (typeof fn !== 'function') throw new Error('render() needs a function (x, y) => color');
      const img = ctx ? ctx.createImageData(W, H) : null;
      const t0 = Date.now();
      const rows = fast ? Math.min(H, 4) : H;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < W; x++) {
          const b = toByte(fn(x, y), opts);
          if (img) { const i = (y * W + x) * 4; img.data[i] = b[0]; img.data[i + 1] = b[1]; img.data[i + 2] = b[2]; img.data[i + 3] = 255; }
        }
        if (img && Date.now() - lastYield > 40) { ctx.putImageData(img, 0, 0); lastYield = Date.now(); await yieldNow(); }
        if (stopped) return;
      }
      if (img) ctx.putImageData(img, 0, 0);
      post('status', `Rendered ${W}×${H} = ${(W * H).toLocaleString()} pixels in ${Date.now() - t0} ms`);
    });
  }

  function progressive(fn, opts = {}) {
    lastFn = fn;
    return enqueue(async () => {
      if (typeof fn !== 'function') throw new Error('progressive() needs a function (x, y, frame) => color');
      const frames = fast ? 1 : (opts.frames || 64);
      const acc = new Float32Array(W * H * 3);
      const img = ctx ? ctx.createImageData(W, H) : null;
      const rows = fast ? Math.min(H, 4) : H;
      const t0 = Date.now();
      for (let f = 0; f < frames; f++) {
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < W; x++) {
            let c = fn(x, y, f);
            if (isNum(c)) c = [c, c, c];
            if (!c || !isFinite(c[0]) || !isFinite(c[1]) || !isFinite(c[2])) c = [0, 0, 0];
            const i = (y * W + x) * 3;
            acc[i] += c[0]; acc[i + 1] += c[1]; acc[i + 2] += c[2];
          }
          if (stopped) return;
          if (Date.now() - lastYield > 60) { if (img) flush(f + 1, y); lastYield = Date.now(); await yieldNow(); }
        }
        if (img) flush(f + 1, H);
        post('status', `Frame ${f + 1} / ${frames} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        await yieldNow();
      }
      function flush(n, upto) {
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 3, k = y < upto ? n : Math.max(1, n - 1);
          const b = toByte([acc[i] / k, acc[i + 1] / k, acc[i + 2] / k], opts);
          const j = (y * W + x) * 4;
          img.data[j] = b[0]; img.data[j + 1] = b[1]; img.data[j + 2] = b[2]; img.data[j + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }
    });
  }

  function draw(fn) {
    return enqueue(async () => { if (ctx) fn(ctx, W, H); });
  }

  function clear(color = '#000') {
    return draw(c => { c.fillStyle = color; c.fillRect(0, 0, W, H); });
  }

  function chart(spec) {
    return draw(c => {
      const pad = { l: 54, r: 14, t: 14, b: 34 };
      const lines = spec.lines || [];
      const tx = spec.logx ? v => Math.log10(Math.max(v, 1e-12)) : v => v;
      const ty = spec.logy ? v => Math.log10(Math.max(v, 1e-12)) : v => v;
      let xs = [], ys = [];
      lines.forEach(l => l.points.forEach(p => { xs.push(tx(p[0])); ys.push(ty(p[1])); }));
      if (!xs.length) return;
      let x0 = spec.xmin !== undefined ? tx(spec.xmin) : Math.min(...xs), x1 = spec.xmax !== undefined ? tx(spec.xmax) : Math.max(...xs);
      let y0 = spec.ymin !== undefined ? ty(spec.ymin) : Math.min(...ys), y1 = spec.ymax !== undefined ? ty(spec.ymax) : Math.max(...ys);
      if (x1 === x0) x1 = x0 + 1;
      if (y1 === y0) y1 = y0 + 1;
      const X = v => pad.l + (tx(v) - x0) / (x1 - x0) * (W - pad.l - pad.r);
      const Y = v => H - pad.b - (ty(v) - y0) / (y1 - y0) * (H - pad.t - pad.b);
      c.fillStyle = spec.background || '#111215'; c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
      c.font = '11px ui-monospace, Menlo, monospace'; c.fillStyle = 'rgba(255,255,255,.55)';
      for (let k = 0; k <= 4; k++) {
        const gy = pad.t + k / 4 * (H - pad.t - pad.b);
        c.beginPath(); c.moveTo(pad.l, gy); c.lineTo(W - pad.r, gy); c.stroke();
        const val = y1 - k / 4 * (y1 - y0);
        c.textAlign = 'right'; c.fillText(spec.logy ? '1e' + val.toFixed(1) : +val.toPrecision(3) + '', pad.l - 6, gy + 4);
      }
      for (let k = 0; k <= 4; k++) {
        const gx = pad.l + k / 4 * (W - pad.l - pad.r), val = x0 + k / 4 * (x1 - x0);
        c.textAlign = 'center'; c.fillText(spec.logx ? '1e' + val.toFixed(1) : +val.toPrecision(3) + '', gx, H - pad.b + 16);
      }
      if (spec.xlabel) { c.textAlign = 'right'; c.fillText(spec.xlabel, W - pad.r, H - 4); }
      if (spec.ylabel) { c.textAlign = 'left'; c.fillText(spec.ylabel, 4, 10); }
      const palette = ['#ff7a45', '#7d97ff', '#3fd089', '#f2c94c', '#d77dff'];
      lines.forEach((l, i) => {
        c.strokeStyle = l.color || palette[i % palette.length]; c.lineWidth = l.width || 2;
        c.setLineDash(l.dash ? [5, 5] : []);
        c.beginPath();
        l.points.forEach((p, k) => { const px = X(p[0]), py = Y(p[1]); k ? c.lineTo(px, py) : c.moveTo(px, py); });
        c.stroke(); c.setLineDash([]);
        if (l.label) { const p = l.points[l.points.length - 1]; c.fillStyle = l.color || palette[i % palette.length]; c.textAlign = 'right'; c.fillText(l.label, Math.min(W - pad.r, X(p[0])), Y(p[1]) - 6); }
      });
    });
  }

  function expect(cond, msg) {
    const ok = !!cond;
    checks.push({ ok, msg: String(msg) });
    post('check', { ok, msg: String(msg) });
    return ok;
  }
  function near(a, b, eps = 1e-3) {
    if (isNum(a) && isNum(b)) return Math.abs(a - b) <= eps;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= eps);
    return false;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const api = {
    width: W, height: H, PI: Math.PI,
    vec, add, sub, mul, div, dot, cross, length, normalize, reflect, refract, clamp, mix, smoothstep,
    luminance, toSRGB, aces, reinhard, random,
    log, render, progressive, draw, clear, chart, expect, near, sleep,
    lastRender: () => lastFn,
  };
  return {
    api,
    checks,
    flush: () => queue,
    stop: () => { stopped = true; },
    yieldNow: maybeYield,
  };
}
if (typeof module !== 'undefined') module.exports = { makeRuntime };
