{
Course.glossary({
  'next event estimation': 'At every bounce, also send one ray straight toward a randomly chosen point of a light source and add its contribution if nothing blocks it. Small bright lights stop being a matter of luck.',
  'multiple importance sampling': 'MIS: combining several sampling strategies for the same integral by weighting each sample according to how likely every strategy was to produce it. The weights sum to 1, so the result stays correct, and each strategy covers the cases where it is good.',
  'balance heuristic': 'The MIS weight wᵢ = pᵢ / Σⱼ pⱼ: a sample is trusted in proportion to how likely its own strategy was to generate it.',
  'power heuristic': 'The MIS weight wᵢ = pᵢ² / Σⱼ pⱼ²: like the balance heuristic but more decisive; the strategy with the higher pdf gets almost all the weight. Veach recommended it as the default.',
  'delta distribution': 'A "function" that is zero everywhere except at a single point, where it is infinitely tall, with total area 1. Perfect mirrors, perfect glass and point lights are delta distributions in direction.',
  'penumbra': 'The soft edge of a shadow, where only part of the light source is visible. Its width grows with the angular size of the light.',
  'bsdf': 'Bidirectional scattering distribution function: the general name for the rule that says how a surface scatters light. For an opaque surface it is the BRDF of lessons 10 and 14; glass adds a transmitted part. "BSDF sampling" means picking the bounce direction from the material, as <code>sampleCosine</code> and <code>sampleGGX</code> do.',
});

const L14 = {
  rng(seed) {
    let s = seed | 0;
    return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  },
  srgb(v) { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; },
  build(sigma, c, w) {
    const N = 1500, a = -Math.PI / 2, b = Math.PI / 2, dx = (b - a) / N;
    const xs = [], pb = [], pl = [], f = [];
    let z = 0;
    for (let i = 0; i < N; i++) { const x = a + (i + 0.5) * dx, g = Math.exp(-0.5 * (x / sigma) * (x / sigma)); xs.push(x); pb.push(g); z += g * dx; }
    const lo = Math.max(a, c - w), hi = Math.min(b, c + w), plv = 1 / (hi - lo);
    for (let i = 0; i < N; i++) { pb[i] /= z; const inside = xs[i] >= lo && xs[i] <= hi; pl.push(inside ? plv : 0); f.push(inside ? pb[i] : 0); }
    return { xs, pb, pl, f, dx, lo, hi, N };
  },
  weight(pa, pb, power) { const A = power ? pa * pa : pa, B = power ? pb * pb : pb; return A + B > 0 ? A / (A + B) : 0; },
  variances(M) {
    const { pb, pl, f, dx, N } = M;
    let I = 0, sb = 0, sl = 0;
    for (let i = 0; i < N; i++) { I += f[i] * dx; if (pb[i] > 0) sb += f[i] * f[i] / pb[i] * dx; if (pl[i] > 0) sl += f[i] * f[i] / pl[i] * dx; }
    const mis = power => {
      let Il = 0, Ib = 0, Sl = 0, Sb = 0;
      for (let i = 0; i < N; i++) {
        if (f[i] === 0) continue;
        const wl = L14.weight(pl[i], pb[i], power), wb = 1 - wl;
        Il += wl * f[i] * dx; Ib += wb * f[i] * dx;
        if (pl[i] > 0) Sl += (wl * f[i]) * (wl * f[i]) / pl[i] * dx;
        if (pb[i] > 0) Sb += (wb * f[i]) * (wb * f[i]) / pb[i] * dx;
      }
      return Math.max(0, Sl - Il * Il) + Math.max(0, Sb - Ib * Ib);
    };
    return { I, bsdf: Math.max(0, sb - I * I) / 2, light: Math.max(0, sl - I * I) / 2, balance: mis(false), power: mis(true) };
  },
  noiseWidget(el, api, showMis) {
    const st = { sigma: 10, w: 3, c: 15 };
    let V = null, M = null;
    const f = api.fig(el, (g, W, H) => {
      g.clearRect(0, 0, W, H);
      if (!M) return;
      const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), ink = api.css('--ink');
      const px = 12, pw = W - 24, t0 = 10, th = H * 0.24;
      const X = i => px + i / M.N * pw, mx = Math.max(...M.pb, ...M.pl) * 1.05;
      const curve = (arr, color, fill) => {
        g.beginPath(); arr.forEach((v, i) => { const y = t0 + th - v / mx * th; i ? g.lineTo(X(i), y) : g.moveTo(X(i), y); });
        if (fill) { g.lineTo(X(M.N), t0 + th); g.lineTo(X(0), t0 + th); g.closePath(); g.globalAlpha = 0.3; g.fillStyle = color; g.fill(); g.globalAlpha = 1; } else { g.strokeStyle = color; g.lineWidth = 1.8; g.stroke(); }
      };
      curve(M.f, vio, true); curve(M.pb, nrm); curve(M.pl, ray);
      api.line(g, [px, t0 + th], [px + pw, t0 + th], mute, 1);
      const I = V.I;
      const items = [['BSDF × 2', V.bsdf, nrm], ['light × 2', V.light, ray]];
      if (showMis) items.push(['MIS balance', V.balance, vio], ['MIS power', V.power, ok]);
      const rel = items.map(it => I > 1e-12 ? Math.sqrt(it[1]) / I : NaN);
      const lo = -3, hi = 2, bx = Math.min(130, W * 0.3), bw = W - bx - 70, top = t0 + th + 30, rowH = (H - top - 26) / items.length;
      const XB = v => bx + (Math.max(lo, Math.min(hi, Math.log10(Math.max(v, 1e-6)))) - lo) / (hi - lo) * bw;
      for (let k = lo; k <= hi; k++) { api.line(g, [XB(Math.pow(10, k)), top - 6], [XB(Math.pow(10, k)), H - 22], lineC, 1); api.text(g, k === 0 ? '1' : '1e' + k, XB(Math.pow(10, k)), H - 12, mute, 'center', 10); }
      const best = Math.min(...rel.filter(isFinite));
      items.forEach((it, k) => {
        const y = top + k * rowH;
        api.text(g, it[0], bx - 8, y + rowH * 0.4, ink, 'right', 12);
        if (!isFinite(rel[k])) return;
        g.fillStyle = it[2]; g.globalAlpha = rel[k] === best ? 1 : 0.6; g.fillRect(bx, y + rowH * 0.12, Math.max(2, XB(rel[k]) - bx), rowH * 0.56); g.globalAlpha = 1;
        api.text(g, rel[k] < 0.001 ? '< 0.001' : rel[k].toPrecision(2), XB(rel[k]) + 6, y + rowH * 0.4, ink, 'left', 12, rel[k] === best ? 700 : 500);
      });
      api.text(g, 'noise (std / value), log scale', bx + bw, top - 14, mute, 'right', 11);
    }, { height: showMis ? 330 : 260 });
    const ro = api.readout(el);
    function upd() {
      M = L14.build(st.sigma * Math.PI / 180, st.c * Math.PI / 180, st.w * Math.PI / 180);
      V = L14.variances(M);
      f.redraw();
      if (V.I < 1e-12) { ro.innerHTML = 'The light is outside the BSDF lobe: the integral is practically zero.'; return; }
      const r = k => Math.sqrt(V[k]) / V.I, single = Math.min(r('bsdf'), r('light'));
      const show = v => v < 0.001 ? '&lt; 0.001' : v.toPrecision(2);
      let s = `true value ∫f = ${V.I.toPrecision(3)} · BSDF sampling: <b>${show(r('bsdf'))}</b> · light sampling: <b>${show(r('light'))}</b> · the better one here: <b>${r('bsdf') < r('light') ? 'BSDF' : 'light'}</b>, ${single < 0.001 ? 'practically free of noise' : (Math.max(r('bsdf'), r('light')) / single).toPrecision(2) + '× less noisy'}`;
      if (showMis) s += `<br>MIS power: <b>${show(r('power'))}</b>` + (single < 0.001 ? '' : ` = ${(r('power') / single).toFixed(2)}× the best single one`);
      ro.innerHTML = s;
    }
    const c = api.controls(el);
    c.slider({ label: 'BSDF lobe width', min: 1, max: 60, step: 0.5, value: st.sigma, format: v => v + '°', onInput: v => { st.sigma = v; upd(); } });
    c.slider({ label: 'light half-size', min: 0.5, max: 60, step: 0.5, value: st.w, format: v => v + '°', onInput: v => { st.w = v; upd(); } });
    c.slider({ label: 'light position', min: -70, max: 70, step: 1, value: st.c, format: v => v + '°', onInput: v => { st.c = v; upd(); } });
    upd();
  },
};

const PRE14_CORE = `// ---- camera and geometry (lessons 4-6) ----
function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * Math.PI / 360) };
}
function cameraRay(cam, x, y) {
  var sx = (2 * (x + 0.5) / width - 1) * (width / height) * cam.tanHalf;
  var sy = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, sx), mul(cam.up, sy)))) };
}
function hitSphere(o, d, s) {
  var oc = sub(o, s.center), b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius;
  var disc = b * b - c;
  if (disc < 0) return Infinity;
  var q = Math.sqrt(disc), t = -b - q;
  if (t > 1e-4) return t;
  t = -b + q;
  return t > 1e-4 ? t : Infinity;
}
function hitPlane(o, d, pl) {
  var den = dot(d, pl.normal);
  if (Math.abs(den) < 1e-9) return Infinity;
  var t = dot(sub(pl.point, o), pl.normal) / den;
  return t > 1e-4 ? t : Infinity;
}
function intersect(scene, o, d) {
  var best = Infinity, obj = null;
  for (var i = 0; i < scene.objects.length; i++) {
    var ob = scene.objects[i];
    var t = ob.type === 'sphere' ? hitSphere(o, d, ob) : hitPlane(o, d, ob);
    if (t < best) { best = t; obj = ob; }
  }
  if (!obj) return null;
  var p = add(o, mul(d, best));
  var n = obj.type === 'sphere' ? div(sub(p, obj.center), obj.radius) : obj.normal;
  if (dot(n, d) > 0) n = mul(n, -1);
  return { t: best, p: p, n: n, obj: obj };
}
// ---- sampling helpers (lessons 13-15) ----
function onb(n) {
  var a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  var t = normalize(cross(a, n));
  return [t, cross(n, t)];
}
function fromLocal(n, sinT, cosT, phi) {
  var tb = onb(n);
  return normalize(add(add(mul(tb[0], sinT * Math.cos(phi)), mul(tb[1], sinT * Math.sin(phi))), mul(n, cosT)));
}
function sampleCosine(n) {
  var u = random();
  return fromLocal(n, Math.sqrt(u), Math.sqrt(1 - u), 2 * PI * random());
}
function sampleGGX(n, alpha) {
  var u = random(), c = Math.sqrt((1 - u) / (1 + (alpha * alpha - 1) * u));
  return fromLocal(n, Math.sqrt(Math.max(0, 1 - c * c)), c, 2 * PI * random());
}
function D_ggx(NoH, alpha) { var a2 = alpha * alpha, d = NoH * NoH * (a2 - 1) + 1; return a2 / (PI * d * d); }
function G1(NoX, alpha) { var a2 = alpha * alpha; return 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX)); }
function F_schlick(F0, c) {
  var k = Math.pow(1 - Math.min(1, Math.max(0, c)), 5);
  return [F0[0] + (1 - F0[0]) * k, F0[1] + (1 - F0[1]) * k, F0[2] + (1 - F0[2]) * k];
}
// ---- materials: { type: 'diffuse' | 'metal' | 'mirror', color, rough } ----
// evalBsdf returns the BRDF value f and the pdf with which sampleBsdf would pick wi.
function evalBsdf(m, n, wo, wi) {
  var nl = dot(n, wi), nv = dot(n, wo);
  if (nl <= 0 || nv <= 0) return { f: [0, 0, 0], pdf: 0 };
  if (m.type === 'diffuse') return { f: div(m.color, PI), pdf: nl / PI };
  var alpha = Math.max(m.rough * m.rough, 1e-3);
  var h = normalize(add(wo, wi)), nh = dot(n, h), vh = Math.max(dot(wo, h), 1e-7);
  var D = D_ggx(nh, alpha);
  var f = mul(F_schlick(m.color, vh), D * G1(nl, alpha) * G1(nv, alpha) / (4 * nl * nv));
  return { f: f, pdf: D * nh / (4 * vh) };
}
function sampleBsdf(m, n, wo) {
  var wi = m.type === 'diffuse' ? sampleCosine(n) : reflect(mul(wo, -1), sampleGGX(n, Math.max(m.rough * m.rough, 1e-3)));
  return dot(wi, n) > 0 ? wi : null;
}
// ---- the sun: a small disc of directions around SUN.dir ----
function makeSun(dir, radiusDeg, irradiance, color) {
  var cosMax = Math.cos(radiusDeg * PI / 180);
  var solidAngle = 2 * PI * (1 - cosMax);
  // radiance chosen so that a surface facing the sun receives 'irradiance'
  var L = irradiance / (PI * (1 - cosMax * cosMax));
  return { dir: normalize(dir), cosMax: cosMax, radiance: mul(color, L), pdf: 1 / solidAngle };
}
function sampleSunDir() {
  var c = 1 - random() * (1 - SUN.cosMax);      // uniform in solid angle inside the cone
  return fromLocal(SUN.dir, Math.sqrt(Math.max(0, 1 - c * c)), c, 2 * PI * random());
}
var SUN = makeSun([-0.55, 0.5, 0.65], 3.0, 3.0, [1.0, 0.92, 0.82]);
function sky(d) {
  return mix([0.32, 0.36, 0.42], [0.1, 0.18, 0.4], Math.sqrt(Math.max(d[1], 0)));
}
// ---- the scene ----
var scene = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { type: 'diffuse', color: [0.5, 0.5, 0.5] } },
  { type: 'sphere', center: [-2.1, 0.45, 0.15], radius: 0.45, material: { type: 'diffuse', color: [0.8, 0.8, 0.8] } },
  { type: 'sphere', center: [-1.05, 0.45, -0.2], radius: 0.45, material: { type: 'metal', color: [1.0, 0.78, 0.34], rough: 0.05 } },
  { type: 'sphere', center: [0, 0.45, 0.1], radius: 0.45, material: { type: 'metal', color: [0.95, 0.64, 0.54], rough: 0.35 } },
  { type: 'sphere', center: [1.05, 0.45, -0.2], radius: 0.45, material: { type: 'metal', color: [0.97, 0.96, 0.91], rough: 0.03 } },
  { type: 'sphere', center: [2.1, 0.45, 0.15], radius: 0.45, material: { type: 'mirror', color: [0.97, 0.96, 0.91] } },
] };
var cam = makeCamera([0, 1.35, 4.8], [0, 0.45, 0], 38);`;

const PRE14_RADIANCE = `
// ---- the path tracer. It calls YOUR directSun and sunHitWeight. ----
function radiance(scene, o, d) {
  var L = [0, 0, 0], T = [1, 1, 1], lastPdf = 0, lastDelta = true;
  for (var depth = 0; depth < 6; depth++) {
    var hit = intersect(scene, o, d);
    if (!hit) {
      L = add(L, mul(T, sky(d)));
      if (dot(d, SUN.dir) > SUN.cosMax) {
        // the path flew into the sun by itself (BSDF sampling)
        var w = lastDelta ? 1 : sunHitWeight(lastPdf);
        L = add(L, mul(T, mul(SUN.radiance, w)));
      }
      return L;
    }
    var m = hit.obj.material, n = hit.n, wo = mul(d, -1), p = add(hit.p, mul(n, 1e-4));
    if (m.type === 'mirror') {
      T = mul(T, F_schlick(m.color, dot(n, wo)));
      d = reflect(d, n);
      lastDelta = true;
    } else {
      L = add(L, mul(T, directSun(scene, p, n, wo, m)));   // next event estimation
      var wi = sampleBsdf(m, n, wo);
      if (!wi) return L;
      var e = evalBsdf(m, n, wo, wi);
      if (e.pdf < 1e-12) return L;
      T = mul(T, mul(e.f, dot(n, wi) / e.pdf));
      d = wi;
      lastPdf = e.pdf;
      lastDelta = false;
    }
    o = p;
    if (depth >= 2) {
      var q = Math.min(Math.max(T[0], T[1], T[2]), 0.95);
      if (random() >= q) return L;
      T = div(T, q);
    }
  }
  return L;
}`;

const PRE14_REF = `
// ---- used by the checks: sunlight reflected at one point, plain NEE ----
function sunLightNEE(m, n, wo, N) {
  var s = 0;
  for (var i = 0; i < N; i++) {
    var wi = sampleSunDir(), nl = dot(n, wi);
    if (nl > 0) s += luminance(evalBsdf(m, n, wo, wi).f) * luminance(SUN.radiance) * nl / SUN.pdf;
  }
  return s / N;
}`;

const PRE14_E1 = PRE14_CORE + '\n' + PRE14_RADIANCE + PRE14_REF;

const PRE14_E2 = PRE14_CORE + '\n' + PRE14_RADIANCE + PRE14_REF + `
// ---- used by the checks: NEE part + BSDF part, with your weights ----
function sunLightMIS(m, n, wo, N) {
  var empty = { objects: [] }, s = 0;
  for (var i = 0; i < N; i++) {
    s += luminance(directSun(empty, [0, 0, 0], n, wo, m));
    var wi = sampleBsdf(m, n, wo);
    if (!wi || dot(wi, SUN.dir) <= SUN.cosMax) continue;
    var e = evalBsdf(m, n, wo, wi);
    if (e.pdf < 1e-12) continue;
    s += luminance(mul(e.f, dot(n, wi) / e.pdf)) * luminance(SUN.radiance) * sunHitWeight(e.pdf);
  }
  return s / N;
}`;

const PRE14_FULL = PRE14_CORE + `
// ---- three strategies for the sun: 'bsdf', 'nee' or 'mis' ----
var MODE = 'mis';
function misWeight(pa, pb) { return pa * pa / (pa * pa + pb * pb); }
function directSun(scene, p, n, wo, m) {
  if (MODE === 'bsdf') return [0, 0, 0];
  var wi = sampleSunDir(), nl = dot(n, wi);
  if (nl <= 0 || intersect(scene, p, wi)) return [0, 0, 0];
  var e = evalBsdf(m, n, wo, wi);
  var w = MODE === 'mis' ? misWeight(SUN.pdf, e.pdf) : 1;
  return mul(mul(e.f, SUN.radiance), nl / SUN.pdf * w);
}
function sunHitWeight(bsdfPdf) {
  if (MODE === 'bsdf') return 1;
  if (MODE === 'nee') return 0;
  return misWeight(bsdfPdf, SUN.pdf);
}` + PRE14_RADIANCE + `
// one sample of pixel (px, py) of a 240 x 135 image, with a given strategy
function samplePixel(px, py, mode) {
  MODE = mode;
  var sx = (2 * (px + random()) / 240 - 1) * (240 / 135) * cam.tanHalf;
  var sy = (1 - 2 * (py + random()) / 135) * cam.tanHalf;
  var d = normalize(add(cam.forward, add(mul(cam.right, sx), mul(cam.up, sy))));
  return radiance(scene, cam.pos, d);
}
// test pixels: lit floor (left and right), the white sphere, the gold, copper and silver highlights
var PIXELS = [[30, 118], [200, 110], [18, 62], [72, 62], [114, 64], [156, 62]];`;

Course.lesson({
  id: 'nee-mis',
  num: 16,
  part: 'The physics of light',
  title: 'Less noise: aim at the light, then mix strategies',
  minutes: 65,
  summary: 'Why a small sun turns path-traced images into confetti, how next event estimation aims rays straight at the light, and how Veach\'s multiple importance sampling combines two strategies so each covers the other\'s blind spot.',
  goals: [
    'compute how likely a random bounce is to find a small light, and why that makes [[firefly|fireflies]]',
    'add [[next event estimation]] for a sun, with the correct pdf 1/(2π(1 − cos θmax)), without counting the sun twice',
    'combine light sampling and [[bsdf|BSDF]] sampling with the [[power heuristic]] and explain why the result stays [[unbiased]]',
    'handle mirrors and other [[delta distribution|delta]] bounces, and measure noise to compare strategies',
  ],
  blocks: [
    { type: 'h', text: 'Fireflies: when the light is too small to find' },
    { type: 'text', html: `<p>Your path tracer finds light by luck. A path bounces in a random direction, and if that direction happens to hit a light (or the sky), the path picks up its [[radiance]]. That works beautifully for a big soft sky. It fails for the most important light on Earth.</p>
<p>The real sun covers a disc only 0.53° across: about 0.001% of the sky dome. To make up for being tiny, it is extremely bright, roughly 200,000 times brighter per [[solid angle|steradian]] than the blue sky beside it. So a random bounce almost never hits it, and when one does, it carries an enormous value. Average a handful of such samples and most pixels miss the sun entirely (too dark), while a few hit it once (far too bright). Those bright specks are [[firefly|fireflies]].</p>
<p>See it happen. Below, one point on a white floor bounces random directions the way your path tracer does. Start with a big sun, then shrink it.</p>` },
    { type: 'widget', title: 'Hunting the sun with random bounces', caption: 'Top: a white matte floor point shoots cosine-distributed bounces (grey lines); a bounce that finds the sun flashes yellow. Bottom: 160 pixels, each averaging N such samples. The correct value is the same for all of them, so any variation is pure noise. Shrink the sun and watch the strip turn into black with white sparks; then switch on next event estimation.', setup(el, api) {
      const st = { lg: Math.log10(10), elev: 55, nee: false, spp: 16, seed: 1 };
      const RHO = 0.8, EN = 2, LSKY = 0.15, NPX = 160;
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      let rays = [], flashes = [], shot = 0, found = 0, strip = [], sstat = null;
      const R = L14.rng(7);
      const geo = () => {
        const d = Math.pow(10, st.lg) / 2 * Math.PI / 180, ts = (90 - st.elev) * Math.PI / 180, s2 = Math.sin(d) * Math.sin(d);
        return { d, ts, axis: [Math.sin(ts), Math.cos(ts), 0], cosMax: Math.cos(d), P: s2 * Math.cos(ts), Lsun: EN / (Math.PI * s2), truth: RHO * LSKY * (1 - s2 * Math.cos(ts)) + RHO * EN * Math.cos(ts) / Math.PI };
      };
      const cosSample = r => { const u1 = r(), u2 = r(), q = Math.sqrt(u1), ph = 2 * Math.PI * u2; return [q * Math.cos(ph), Math.sqrt(1 - u1), q * Math.sin(ph)]; };
      const inSun = (w, G) => w[0] * G.axis[0] + w[1] * G.axis[1] > G.cosMax;
      function sample(r, G) {
        const w = cosSample(r), hit = inSun(w, G);
        let v = hit ? (st.nee ? 0 : RHO * G.Lsun) : RHO * LSKY;
        if (st.nee) {
          const ct = 1 - r() * (1 - G.cosMax), s = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * Math.PI * r();
          const t = [G.axis[1], -G.axis[0], 0];
          const y = t[1] * s * Math.cos(ph) + G.axis[1] * ct;
          if (y > 0) v += RHO / Math.PI * G.Lsun * y * 2 * Math.PI * (1 - G.cosMax);
        }
        return { v, hit };
      }
      function renderStrip() {
        const G = geo(), r = L14.rng(1000 + st.seed);
        strip = []; let lit = 0, sum = 0, sum2 = 0, mx = 0;
        for (let i = 0; i < NPX; i++) {
          let s = 0, any = false;
          for (let k = 0; k < st.spp; k++) { const q = sample(r, G); s += q.v; if (q.hit) any = true; }
          const v = s / st.spp;
          strip.push(v); if (any) lit++; sum += v; sum2 += v * v; mx = Math.max(mx, v);
        }
        const mean = sum / NPX;
        sstat = { lit, mean, sd: Math.sqrt(Math.max(0, sum2 / NPX - mean * mean)), mx, G };
      }
      function addRays(k) {
        const G = geo();
        for (let i = 0; i < k; i++) {
          const w = cosSample(R), hit = inSun(w, G);
          shot++; if (hit) { found++; flashes.push({ w, life: 1.5 }); }
          rays.push(w);
        }
        if (rays.length > 70) rays.splice(0, rays.length - 70);
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), ok = api.css('--ok'), ink = api.css('--ink');
        const G = geo(), cx = W / 2, cy = H * 0.56, R0 = Math.min(W * 0.42, H * 0.47);
        g.beginPath(); g.arc(cx, cy, R0, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        api.line(g, [cx - R0 - 10, cy], [cx + R0 + 10, cy], mute, 2);
        g.globalAlpha = 0.5;
        for (const w of rays) api.line(g, [cx, cy], [cx + w[0] * R0 * 0.97, cy - w[1] * R0 * 0.97], mute, 1);
        g.globalAlpha = 1;
        if (st.nee) for (let k = 0; k < 6; k++) { const a = G.ts + G.d * (2 * (k + 0.5) / 6 - 1); api.line(g, [cx, cy], [cx + Math.sin(a) * R0, cy - Math.cos(a) * R0], ok, 1.5, [5, 4]); }
        for (const fl of flashes) { g.globalAlpha = Math.min(1, fl.life); api.line(g, [cx, cy], [cx + fl.w[0] * R0, cy - fl.w[1] * R0], '#f5b301', 3); }
        g.globalAlpha = 1;
        const span = Math.max(G.d, 0.012);
        g.beginPath(); g.arc(cx, cy, R0 + 7, G.ts - span - Math.PI / 2, G.ts + span - Math.PI / 2); g.strokeStyle = '#f5b301'; g.lineWidth = 8; g.stroke();
        api.circle(g, [cx + Math.sin(G.ts) * (R0 + 22), cy - Math.cos(G.ts) * (R0 + 22)], 6, null, '#f5b301');
        api.circle(g, [cx, cy], 4, null, ink);
        api.text(g, `bounces shot: ${shot.toLocaleString()} · found the sun: ${found}`, 10, 14, ink, 'left', 12);
        const sy = H * 0.7, sh = H * 0.2, pw = (W - 20) / NPX;
        if (sstat) for (let i = 0; i < NPX; i++) {
          const c = Math.round(255 * L14.srgb(Math.min(1, strip[i] / (2 * sstat.G.truth))));
          g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(10 + i * pw, sy, pw + 0.5, sh);
        }
        api.text(g, `${NPX} pixels × ${st.spp} samples each (correct value = mid grey)`, 10, sy + sh + 12, mute, 'left', 11);
      }, { height: 340 });
      const ro = api.readout(el);
      const ro2 = api.readout(el);
      const showCount = () => { ro2.innerHTML = `bounces in the animation: <b>${found}</b> of ${shot.toLocaleString()} found the sun` + (found ? ` (1 in ${Math.round(shot / found).toLocaleString()})` : '') + ` · the long-run average is 1 in <b>${Math.round(1 / geo().P).toLocaleString()}</b>`; };
      function upd() {
        renderStrip();
        shot = 0; found = 0; rays = []; flashes = [];
        const G = sstat.G;
        let s = `sun diameter <b>${Math.pow(10, st.lg).toPrecision(2)}°</b>, height ${st.elev}° · chance that one bounce hits it: <b>${G.P.toExponential(2)}</b> = 1 in <b>${Math.round(1 / G.P).toLocaleString()}</b><br>`;
        s += `sun radiance ${(G.Lsun / LSKY).toExponential(1)} × the sky's · pixels where at least one bounce saw the sun: <b>${sstat.lit} / ${NPX}</b><br>`;
        s += `correct value ${G.truth.toFixed(3)} · strip average ${sstat.mean.toFixed(3)} · noise (std / value) <b>${(sstat.sd / G.truth).toFixed(2)}</b> · brightest pixel ${(sstat.mx / G.truth).toFixed(1)}× the correct value`;
        if (!st.nee) {
          const sunShare = RHO * EN * Math.cos(G.ts) / Math.PI / G.truth;
          s += `<br>noise predicted from the hit chance alone: ${sunShare.toFixed(2)} (sun's share of the light) × √((1 − P) / (P · ${st.spp})) = <b>${(sunShare * Math.sqrt((1 - G.P) / (G.P * st.spp))).toFixed(2)}</b>`;
        }
        ro.innerHTML = s;
        showCount();
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: 'sun diameter', min: Math.log10(0.5), max: Math.log10(60), step: 0.01, value: st.lg, format: v => Math.pow(10, v).toPrecision(2) + '°', onInput: v => { st.lg = v; upd(); } });
      c.slider({ label: 'sun height above horizon', min: 35, max: 90, step: 1, value: st.elev, format: v => v + '°', onInput: v => { st.elev = v; upd(); } });
      c.select({ label: 'samples per pixel', value: '16', options: [['1', '1'], ['4', '4'], ['16', '16'], ['64', '64'], ['256', '256']], onChange: v => { st.spp = +v; upd(); } });
      c.check({ label: '[[next event estimation]]', value: false, onChange: v => { st.nee = v; upd(); } });
      c.button({ label: 'New random numbers', onClick: () => { st.seed++; upd(); } });
      upd();
      if (reduce) { addRays(70); showCount(); f.redraw(); }
      else api.loop(dt => { addRays(3); flashes.forEach(fl => { fl.life -= dt; }); flashes = flashes.filter(fl => fl.life > 0); showCount(); f.redraw(); });
    } },
    { type: 'callout', kind: 'try', html: '<p>Start at a sun 10° across: about one bounce in 160 finds it, and the strip is grainy but usable. Shrink it to 0.5°: the second readout line counts thousands of bounces without a single hit, and the strip turns black with a few white sparks. Raise the samples per pixel: the sparks get denser, but the strip stays noisy for a long time. Leave next event estimation off for now.</p>' },
    { type: 'text', html: `<figure class="tfig" data-fig="sun-shadow"><svg viewBox="5 30 210 130" role="img" aria-label="Side view of the hemisphere of directions over a floor point: the sun is an orange cap of angular radius delta, at angle theta-s from the normal, and its shadow straight down on the flat base is an orange segment.">
<line x1="110" y1="150" x2="110" y2="55" stroke="var(--mute)" stroke-width="1" stroke-dasharray="4 3"/>
<path class="grid" d="M110 150L147.12 62.55M110 150L179.48 85.21"/>
<line x1="110" y1="150" x2="164.49" y2="72.18" stroke="var(--mute)" stroke-width="1" stroke-dasharray="4 3"/>
<path d="M15 150A95 95 0 0 1 205 150" fill="none" stroke="var(--ink)" stroke-width="1.25"/>
<line x1="15" y1="150" x2="205" y2="150" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M147.12 62.55V150M179.48 85.21V150" fill="none" stroke="var(--ray)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M147.12 62.55A95 95 0 0 1 179.48 85.21" fill="none" stroke="var(--ray)" stroke-width="4"/>
<line x1="147.12" y1="150" x2="179.48" y2="150" stroke="var(--ray)" stroke-width="4"/>
<path d="M110 120A30 30 0 0 1 127.21 125.43M145.56 99.21A62 62 0 0 1 155.34 107.72" fill="none" stroke="var(--mute)" stroke-width="1"/>
<text class="halo" x="122.6" y="110" text-anchor="middle" dominant-baseline="central">θ<tspan font-size="8" dy="2">s</tspan></text>
<text class="halo strong" x="158.5" y="94.2" text-anchor="middle" dominant-baseline="central">δ</text>
<text x="110" y="47" text-anchor="middle">n</text>
<circle cx="110" cy="150" r="3" fill="var(--ink)"/>
</svg><figcaption>The sun (orange cap) drawn far bigger than it is. A cosine-sampled bounce is a point thrown uniformly on the flat base, then lifted to the dome, so it finds the sun only if the point lands in the sun's shadow below.</figcaption></figure>
<p>The chance in the first readout line is easy to compute. Remember how cosine sampling works (lesson 13): throw a point uniformly onto the flat disc under the hemisphere, then lift it straight up to the dome. So a bounce finds the sun exactly when its point lands in the sun's shadow on that disc <span class="nw">(see <button type="button" class="figref" data-fig="sun-shadow">the figure</button>).</span> Call the sun's angular radius δ: the angle between its centre and its edge as seen from the floor, half of its 0.53°. The dome has radius 1, so a sun standing right overhead casts a round shadow of radius sin δ and area π sin²δ. Tilted θ<sub>s</sub> away from the normal, the shadow gets squashed by cos θ<sub>s</sub>, so a sun overhead is found more often than a sun near the horizon. Divide by the area π of the whole disc:</p>` },
    { type: 'math', formula: `P(cosine-sampled bounce hits the sun) = <span class="hl">sin²δ</span> · cos θ<sub>s</sub>

real sun overhead: δ = 0.265°  →  sin²δ ≈ 0.0000214  →  1 bounce in ~47,000`, legend: [
      ['δ', 'delta, the angular radius of the sun: half its apparent diameter'],
      ['θ<sub>s</sub>', 'angle between the surface normal and the direction to the sun'],
      ['sin²δ · cos θ<sub>s</sub>', 'the cosine-weighted share of the hemisphere that the sun disc covers (exact as long as the whole disc is above the horizon)'],
    ], caption: 'Cosine sampling (lesson 13) picks a direction with pdf cos θ / π. Integrating that over the sun disc gives π sin²δ cos θs / π.' },
    { type: 'callout', kind: 'intuition', title: 'The lottery', html: `<p>A firefly pixel is a lottery winner. The [[estimator]] is fair (it is right on average), but its payout is concentrated in rare, huge wins. With a sun 10° across standing overhead, about 1 bounce in 130 wins; with the real 0.53° sun, 1 in 47,000. More samples help only as 1/√N: to cut the noise of the real sun to 10% you would need around five million samples per pixel.</p>` },
    { type: 'math', formula: `relative noise of one sample = √( (1 − P) / P )  ≈  1/√P`, legend: [
      ['P', 'the chance that one sample hits the light'],
      ['relative noise', 'standard deviation divided by the true value, for a "hit or miss" estimate'],
      ['where it comes from', 'a sample is worth some value v with chance P and 0 otherwise. Its mean is P·v. Its [[variance]] (lesson 11: the average squared distance from the mean) is P·(v − P·v)² + (1 − P)·(P·v)² = P·(1 − P)·v². The square root of that, divided by the mean, is √((1 − P) / P). You met this rule in lesson 12.'],
    ], caption: 'The real sun overhead: P = 1/47,000 gives a relative noise of about 216 per sample. With N samples it drops to 216/√N, so a 10% error needs (216 / 0.1)² ≈ 4.7 million samples.' },

    { type: 'h', text: 'Next event estimation: aim at the light' },
    { type: 'text', html: `<figure class="tfig" data-fig="nee-path"><svg viewBox="2 0 216 176" role="img" aria-label="A path from the camera hits the floor at point 1, bounces to a ball at point 2 and leaves for the sky; from each of the two points a dashed green shadow ray goes straight to the sun.">
<line x1="12" y1="150" x2="208" y2="150" stroke="var(--ink)" stroke-width="1.5"/>
<circle cx="130" cy="124" r="26" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<circle cx="40" cy="18" r="9" fill="var(--ray)" fill-opacity=".35" stroke="var(--ray)" stroke-width="1.5"/>
<path d="M58 150L41.22 26.92M109.2 108.4L45.47 25.15" fill="none" stroke="var(--ok)" stroke-width="1.75" stroke-dasharray="5 3"/>
<path d="M14 96L53.58 144.57M58 150L103.77 112.81M109.2 108.4L136.5 35.36" fill="none" stroke="var(--mute)" stroke-width="1.5"/>
<path d="M58 150L56.29 142.36L50.87 146.78ZM109.2 108.4L105.98 115.53L101.56 110.09ZM138.95 28.8L139.78 36.58L133.22 34.13Z" fill="var(--mute)"/>
<circle cx="14" cy="96" r="4" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.25"/>
<circle cx="58" cy="150" r="3" fill="var(--ink)"/>
<circle cx="109.2" cy="108.4" r="3" fill="var(--ink)"/>
<text class="strong" x="58" y="165" text-anchor="middle">1</text>
<text class="halo strong" x="93" y="103" text-anchor="middle" dominant-baseline="central">2</text>
</svg><figcaption>A path from the camera (hollow dot) bounces off the floor at 1 and the ball at 2, then flies off to the sky. At each bounce, NEE also sends a shadow ray (dashed green) straight at the sun; if nothing blocks it, the sun's light is added there and then.</figcaption></figure>
<p>We know where the sun is. So why wait for luck? At every bounce, before choosing the next random direction, send one extra ray straight at a random point of the sun <span class="nw">(see <button type="button" class="figref" data-fig="nee-path">the figure</button>).</span> If nothing blocks it (a [[shadow ray]]), add the sun's contribution right away. This is [[next event estimation]] (NEE): we estimate the "next event" of the path, reaching the light, directly.</p>
<p>It is still Monte Carlo: we pick a random direction inside the sun's disc, so we divide by the [[pdf]] of that choice. The simplest choice is "every direction inside the sun equally likely". That sounds trivial, but the obvious code for it is wrong. Compare two ways below.</p>` },
    { type: 'widget', title: 'Pick a point on the sun', caption: 'The sun seen face-on, with 600 random directions inside it. The dashed circle is at half the sun\'s radius and holds a quarter of its area. Switch between picking the angle from the centre uniformly and picking its cosine uniformly, and watch where the dots crowd. The orange dot follows the u₁, u₂ sliders.', setup(el, api) {
      const st = { rad: 10, mode: 'cos', u1: 0.6, u2: 0.2 };
      const RNG = L14.rng(31), U = [];
      for (let i = 0; i < 600; i++) U.push([RNG(), RNG()]);
      const toR = d => d * Math.PI / 180;
      const pick = (u1, u2) => {
        const tm = toR(st.rad), cm = Math.cos(tm);
        const th = st.mode === 'cos' ? Math.acos(1 - u1 * (1 - cm)) : u1 * tm;
        return { th, ph: 2 * Math.PI * u2 };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), ray = api.css('--ray'), ink = api.css('--ink'), lineC = api.css('--line');
        const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44, tm = toR(st.rad);
        g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fillStyle = '#f5b301'; g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#f5b301'; g.lineWidth = 2; g.stroke();
        const rOf = th => R * Math.sin(th) / Math.sin(tm);
        g.setLineDash([5, 4]); g.beginPath(); g.arc(cx, cy, rOf(Math.acos(1 - 0.25 * (1 - Math.cos(tm)))), 0, 2 * Math.PI); g.strokeStyle = mute; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
        g.fillStyle = ink;
        for (const u of U) { const p = pick(u[0], u[1]), r = rOf(p.th); g.fillRect(cx + Math.cos(p.ph) * r - 1.2, cy + Math.sin(p.ph) * r - 1.2, 2.4, 2.4); }
        const p = pick(st.u1, st.u2), r = rOf(p.th);
        api.circle(g, [cx + Math.cos(p.ph) * r, cy + Math.sin(p.ph) * r], 6, null, ray);
        api.line(g, [cx, cy], [cx + Math.cos(p.ph) * r, cy + Math.sin(p.ph) * r], ray, 1.5);
        api.text(g, `sun radius θmax = ${st.rad}°`, 8, 12, mute, 'left', 11);
      }, { height: 320 });
      const ro = api.readout(el);
      function upd() {
        const tm = toR(st.rad), cm = Math.cos(tm), inner = Math.acos(1 - 0.25 * (1 - cm));
        const n = U.filter(u => pick(u[0], u[1]).th < inner).length, p = pick(st.u1, st.u2), om = 2 * Math.PI * (1 - cm);
        let s = `dots inside the dashed circle: <b>${n}</b> of ${U.length} = <b>${(100 * n / U.length).toFixed(0)}%</b> (fair share: 25%)<br>`;
        s += st.mode === 'cos' ? `this dot: cos θ = 1 − u₁·(1 − cos θmax) = 1 − ${st.u1.toFixed(2)}·${(1 - cm).toFixed(5)} = ${Math.cos(p.th).toFixed(5)} → θ = <b>${(p.th * 180 / Math.PI).toFixed(2)}°</b>` : `this dot: θ = u₁·θmax = ${st.u1.toFixed(2)}·${st.rad}° = <b>${(p.th * 180 / Math.PI).toFixed(2)}°</b>`;
        s += `, φ = 2π·u₂ = ${(360 * st.u2).toFixed(0)}°<br>the sun covers Ω = 2π·(1 − cos θmax) = <b>${om.toExponential(3)}</b> steradians (≈ π·θmax² = ${(Math.PI * tm * tm).toExponential(3)}) → with fair picking, pdf = 1 / Ω = <b>${(1 / om).toPrecision(4)}</b>`;
        ro.innerHTML = s;
        f.redraw();
      }
      const c = api.controls(el);
      c.select({ label: 'pick', value: st.mode, options: [['cos', 'cos θ uniform (correct)'], ['ang', 'angle θ uniform (wrong)']], onChange: v => { st.mode = v; upd(); } });
      c.slider({ label: 'sun radius θmax', min: 0.25, max: 40, step: 0.25, value: st.rad, format: v => v + '°', onInput: v => { st.rad = v; upd(); } });
      c.slider({ label: 'u₁', min: 0, max: 0.99, step: 0.01, value: st.u1, onInput: v => { st.u1 = v; upd(); } });
      c.slider({ label: 'u₂', min: 0, max: 0.99, step: 0.01, value: st.u2, onInput: v => { st.u2 = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>With "angle θ uniform", about half of the dots land inside the dashed circle, which holds only a quarter of the sun: the centre is over-sampled, because a ring near the centre is short and a ring near the edge is long, yet both get the same number of dots. With "cos θ uniform" the share drops to the fair 25%. Then shrink the sun to 0.25° and watch Ω: about π·θmax², the area of a tiny disc, in steradians.</p>' },
    { type: 'text', html: `<p>So: pick cos θ uniformly between cos θmax and 1, and φ uniformly around. Every direction in the sun is then equally likely, and the pdf is one over the sun's [[solid angle]] Ω. A sample's contribution is the usual Monte Carlo recipe: what the integrand is worth in that direction, divided by the pdf.</p>` },
    { type: 'math', formula: `cos θ = 1 − u₁ (1 − cos θ<sub>max</sub>)        φ = 2π u₂

pdf<sub>sun</sub> = 1 / Ω = 1 / ( <span class="hl">2π (1 − cos θ<sub>max</sub>)</span> )

L<sub>direct</sub> ≈ f(v, l) · L<sub>sun</sub> · (n·l) · V(l) / pdf<sub>sun</sub>`, legend: [
      ['θ<sub>max</sub>', 'the angular radius of the sun (δ above); every direction within θmax of SUN.dir points at the sun'],
      ['u₁, u₂', 'uniform random numbers in [0, 1)'],
      ['Ω', 'the solid angle of the sun: 2π(1 − cos θmax) steradians (≈ π θmax² for a small sun), the cone formula of lesson 10'],
      ['f(v, l)', 'the BRDF for the view direction v and the sampled sun direction l'],
      ['L<sub>sun</sub>', 'the radiance of the sun (the same in every direction inside its disc)'],
      ['V(l)', 'visibility: 1 if the shadow ray escapes to the sky, 0 if something blocks it'],
    ], caption: 'Picking cos θ uniformly between cos θmax and 1 gives directions that are uniform in solid angle, because equal height slices of a sphere have equal area (Archimedes\' hat-box theorem). It is the uniform hemisphere of lesson 11, cos θ = u₁, squeezed into the cap between cos θmax and 1.' },
    { type: 'widget', title: 'Shadow rays and soft shadows', caption: 'Drag the point on the floor and the ball. Each line is one shadow ray toward a random point of the sun: green reaches it, red is blocked. The floor strip shows the fraction of the sun visible at every point: the dark core is the umbra, the gradient around it the penumbra. Make the sun bigger and the shadow softens.', setup(el, api) {
      const st = { px: null, ox: 0.45, oy: 0.42, elev: 55, rad: 6 };
      const K = 18;
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), ray = api.css('--ray'), ok = api.css('--ok'), bad = api.css('--bad'), ink = api.css('--ink'), lineC = api.css('--line');
        const floorY = H * 0.8, r = H * 0.11;
        const O = [st.ox * W, Math.min(st.oy * H, floorY - r - 4)];
        if (st.px === null) { const e = st.elev * Math.PI / 180; st.px = Math.min(0.95, (O[0] + (floorY - O[1]) / Math.tan(e) + r / Math.sin(e)) / W); }
        const P = [st.px * W, floorY];
        geo = { O, P, floorY, r };
        const dirOf = deg => [-Math.cos(deg * Math.PI / 180), -Math.sin(deg * Math.PI / 180)];
        const blockedT = (p, u) => { const oc = [p[0] - O[0], p[1] - O[1]], b = oc[0] * u[0] + oc[1] * u[1], c = oc[0] * oc[0] + oc[1] * oc[1] - r * r, d = b * b - c; if (d < 0) return Infinity; const t = -b - Math.sqrt(d); return t > 0 ? t : (-b + Math.sqrt(d) > 0 ? 0 : Infinity); };
        const vis = p => { let s = 0; for (let k = 0; k < 120; k++) { const a = st.elev + st.rad * (2 * (k + 0.5) / 120 - 1); if (blockedT(p, dirOf(a)) === Infinity) s++; } return s / 120; };
        for (let x = 0; x < W; x += 3) {
          const v = vis([x + 1.5, floorY]) * Math.sin(st.elev * Math.PI / 180);
          const c = Math.round(255 * L14.srgb(0.04 + 0.8 * v));
          g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x, floorY, 3.5, H * 0.12);
        }
        api.line(g, [0, floorY], [W, floorY], mute, 2);
        const a0 = dirOf(st.elev - st.rad), a1 = dirOf(st.elev + st.rad);
        g.beginPath(); g.moveTo(P[0], P[1]); g.lineTo(P[0] + a0[0] * 3 * W, P[1] + a0[1] * 3 * W); g.lineTo(P[0] + a1[0] * 3 * W, P[1] + a1[1] * 3 * W); g.closePath();
        g.globalAlpha = 0.12; g.fillStyle = ray; g.fill(); g.globalAlpha = 1;
        let nvis = 0;
        for (let k = 0; k < K; k++) {
          const u = dirOf(st.elev + st.rad * (2 * (k + 0.5) / K - 1)), t = blockedT(P, u);
          if (t === Infinity) { nvis++; api.line(g, P, [P[0] + u[0] * 3 * W, P[1] + u[1] * 3 * W], ok, 1.3); }
          else api.line(g, P, [P[0] + u[0] * t, P[1] + u[1] * t], bad, 1.3);
        }
        api.circle(g, O, r, ink, api.css('--panel'), 2);
        api.knob(g, O, api.css('--nrm'));
        api.knob(g, P, ray);
        const ud = dirOf(st.elev), ts = (P[1] - 16) / -ud[1];
        const S = [P[0] + ud[0] * ts, P[1] + ud[1] * ts];
        api.circle(g, [Math.max(14, S[0]), Math.max(14, S[1])], 5 + st.rad * 0.7, null, '#f5b301');
        geo.vis = vis(P); geo.nvis = nvis;
      }, { height: 320 });
      api.drag(f, () => geo ? [
        { x: geo.P[0], y: geo.P[1], set(x) { st.px = Math.max(0.02, Math.min(0.98, x / f.W)); upd(); } },
        { x: geo.O[0], y: geo.O[1], set(x, y) { st.ox = Math.max(0.05, Math.min(0.95, x / f.W)); st.oy = Math.max(0.12, Math.min(0.8, y / f.H)); upd(); } },
      ] : []);
      const ro = api.readout(el);
      function upd() {
        f.redraw();
        if (!geo) return;
        const v = geo.vis, state = v > 0.999 ? 'fully lit' : v < 0.001 ? 'umbra (full shadow)' : '[[penumbra]] (part of the sun hidden)';
        ro.innerHTML = api.rich(`visible part of the sun: <b>${(100 * v).toFixed(1)}%</b> → ${state} · these ${K} shadow rays estimate <b>${(100 * geo.nvis / K).toFixed(1)}%</b>`);
      }
      const c = api.controls(el);
      c.slider({ label: 'sun angular radius', min: 0.5, max: 25, step: 0.5, value: st.rad, format: v => v + '°', onInput: v => { st.rad = v; upd(); } });
      c.slider({ label: 'sun height', min: 20, max: 85, step: 1, value: st.elev, format: v => v + '°', onInput: v => { st.elev = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'nerd', title: 'Why uniform in the cone?', html: `<p>Inside the sun every direction has the same radiance, so the only things that vary are f · (n·l) and visibility. For a small sun those barely change across the disc, so uniform cone sampling is close to perfect: the NEE estimate is almost noise-free wherever the sun is fully visible, and the only remaining noise is in the [[penumbra]]. For big area lights (a window, a ceiling panel) renderers sample points on the light's surface instead, with pdf = distance² / (area · cos θ<sub>light</sub>) converted to solid angle.</p>` },
    { type: 'callout', kind: 'warn', title: 'Shadow ray pitfalls', html: `<p>Start the shadow ray slightly above the surface (shadow acne otherwise; the prelude already lifts the point). For a sun "infinitely far away", any hit at all means blocked; for a lamp at a finite distance, only hits <i>closer than the lamp</i> count. And check n·l > 0 first: a sun below the local horizon contributes nothing, and the shadow ray would be wasted.</p>` },

    { type: 'h', text: 'The double-counting trap' },
    { type: 'text', html: `<p>Here is the bug almost everyone writes first. The path tracer now finds the sun in two ways: the shadow ray at each bounce, <i>and</i> the old way, when the random bounce direction happens to fly into the sun. Both are estimates of the same light. Add both and the sunlight is counted twice: the lit areas come out up to twice as bright.</p>
<p>The two ways need names. Aiming at the sun is <b>light sampling</b>. The old way, picking the bounce direction from the material as <code>sampleCosine</code> and <code>sampleGGX</code> do, is <b>[[bsdf|BSDF]] sampling</b>. BSDF is the general word for a surface's scattering rule; for the opaque materials of this lesson it is simply the BRDF you know.</p>
<p>The simplest fix: when a path that left a surface by BSDF sampling hits the sun, ignore the sun's radiance (but still add the sky's). The sun is now found only by NEE. One exception: after a perfect mirror bounce there was no NEE (more on this below), so then the sun must count in full.</p>` },
    { type: 'quiz', q: 'You add next event estimation but forget to stop counting the sun when random bounces hit it. What happens?', options: [
      { text: 'Nothing: the two estimates average out', why: 'They are not averaged, they are added. Each one alone already estimates all of the direct sunlight.' },
      'Directly sunlit areas get roughly twice too bright, while the image looks cleaner',
      { text: 'The image gets noisier', why: 'The NEE part is clean; the extra BSDF part adds a few fireflies, but the main visible error is the brightness.' },
      { text: 'Shadows disappear', why: 'NEE shadow rays still respect visibility; shadows remain, just with brighter lit areas around them.' },
    ], answer: 1, explain: 'Each strategy alone is an unbiased estimate of the sun\'s contribution. Adding them doubles it (minus a tiny amount for the rare BSDF hits that would only show up as specks). Every light must be counted exactly once in expectation.' },
    { type: 'code', id: 'nee', title: 'Shoot at the sun', canvas: [240, 135],
      task: `<p>The prelude contains a complete path tracer with five spheres (matte white, gold with roughness 0.05, copper 0.35, silver 0.03, and a perfect mirror), a matte floor, a dim sky and a sun 6° across (11 times wider than the real one, so the shadows are visibly soft). At every non-mirror bounce it calls your <code>directSun(scene, p, n, wo, m)</code> and adds the result (<code>p</code> is the hit point, <code>n</code> its normal, <code>wo</code> the direction back along the path, toward the viewer, <code>m</code> the material). Write it:</p>
<ol><li><code>const wi = sampleSunDir()</code>: a random direction inside the sun.</li>
<li>If <code>dot(n, wi) ≤ 0</code> or a shadow ray <code>intersect(scene, p, wi)</code> hits anything, return <code>[0, 0, 0]</code>. (<code>p</code> is already lifted off the surface.)</li>
<li>Otherwise <code>const e = evalBsdf(m, n, wo, wi)</code> and return f · L<sub>sun</sub> · (n·wi) / pdf<sub>sun</sub>, using <code>e.f</code>, <code>SUN.radiance</code> and <code>SUN.pdf</code>.</li></ol>
<p>Then fix the double counting: <code>sunHitWeight(bsdfPdf)</code> is the factor the path tracer applies when a BSDF-sampled bounce flies into the sun. Run the starter first to see the fireflies of pure BSDF sampling.</p>`,
      prelude: PRE14_E1,
      starter: `function directSun(scene, p, n, wo, m) {
  // TODO: sample a sun direction, test it with a shadow ray,
  //       return f · L_sun · (n·wi) / pdf_sun
  return [0, 0, 0];
}

function sunHitWeight(bsdfPdf) {
  // How much of the sun counts when a random bounce flies into it?
  // (Right now NEE does nothing, so 1 is correct. After your NEE works...?)
  return 1;
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 24, tonemap: 'aces', gamma: true });`,
      solution: `function directSun(scene, p, n, wo, m) {
  const wi = sampleSunDir();
  const nl = dot(n, wi);
  if (nl <= 0) return [0, 0, 0];                    // the sun is below this surface
  if (intersect(scene, p, wi)) return [0, 0, 0];   // shadow ray blocked
  const e = evalBsdf(m, n, wo, wi);
  return mul(mul(e.f, SUN.radiance), nl / SUN.pdf);
}

function sunHitWeight(bsdfPdf) {
  return 0;   // NEE already counted the sun; do not count it twice
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 24, tonemap: 'aces', gamma: true });`,
      hints: [
        'The shadow test is one line: <code>if (intersect(scene, p, wi)) return [0, 0, 0];</code> (intersect returns null when the ray escapes).',
        'The contribution is <code>mul(mul(e.f, SUN.radiance), nl / SUN.pdf)</code>: BRDF times radiance (per channel), times the cosine, divided by the pdf.',
        'With NEE on, a BSDF-sampled bounce that hits the sun must add nothing: <code>return 0;</code> in <code>sunHitWeight</code>. The mirror case is handled by the prelude.',
      ],
      slots: [
        { find: `  // TODO: sample a sun direction, test it with a shadow ray,
  //       return f · L_sun · (n·wi) / pdf_sun
  return [0, 0, 0];`, options: [
          'const wi = sampleSunDir();\nconst nl = dot(n, wi);\nif (nl <= 0) return [0, 0, 0];\nif (intersect(scene, p, wi)) return [0, 0, 0];\nconst e = evalBsdf(m, n, wo, wi);\nreturn mul(mul(e.f, SUN.radiance), nl / SUN.pdf);',
          'const wi = sampleSunDir();\nconst nl = dot(n, wi);\nif (nl <= 0) return [0, 0, 0];\nif (!intersect(scene, p, wi)) return [0, 0, 0];\nconst e = evalBsdf(m, n, wo, wi);\nreturn mul(mul(e.f, SUN.radiance), nl / SUN.pdf);',
          'const wi = sampleSunDir();\nconst nl = dot(n, wo);\nif (nl <= 0) return [0, 0, 0];\nif (intersect(scene, p, wi)) return [0, 0, 0];\nconst e = evalBsdf(m, n, wo, wi);\nreturn mul(mul(e.f, SUN.radiance), nl / SUN.pdf);',
          'const wi = sampleSunDir();\nconst nl = dot(n, wi);\nif (nl <= 0) return [0, 0, 0];\nif (intersect(scene, p, wi)) return [0, 0, 0];\nconst e = evalBsdf(m, n, wo, wi);\nreturn mul(mul(e.f, SUN.radiance), nl * SUN.pdf);',
        ] },
        { find: `  // How much of the sun counts when a random bounce flies into it?
  // (Right now NEE does nothing, so 1 is correct. After your NEE works...?)
  return 1;`, options: ['return 0;', 'return 1;', 'return 0.5;'] },
      ],
      check: `const keep = SUN;
SUN = makeSun([0.5, 1, 0.2], 5, 2, [1, 1, 1]);
const empty = { objects: [] }, up = [0, 1, 0], wo = normalize([0.2, 1, 0.1]);
const white = { type: 'diffuse', color: [0.8, 0.8, 0.8] };
let s = 0;
for (let i = 0; i < 4000; i++) s += directSun(empty, [0, 0, 0], up, wo, white)[0];
s /= 4000;
const exact = 0.8 * 2 * dot(up, SUN.dir) / PI;
expect(near(s, exact, 0.01 * exact), 'A white floor under a 10° sun: average ' + s.toFixed(4) + ', exact ρ·E·cos θs/π = ' + exact.toFixed(4));
const blocker = { objects: [{ type: 'sphere', center: mul(SUN.dir, 3), radius: 1 }] };
let b = 0;
for (let i = 0; i < 200; i++) b += luminance(directSun(blocker, [0, 0, 0], up, wo, white));
expect(b === 0, 'A ball between the point and the sun blocks every shadow ray: result 0');
let u = 0;
for (let i = 0; i < 200; i++) u += luminance(directSun(empty, [0, 0, 0], [0, -1, 0], [0, -1, 0], white));
expect(u === 0, 'A surface facing away from the sun gets nothing from it');
const gold = { type: 'metal', color: [1, 0.78, 0.34], rough: 0.4 };
let gs = 0;
for (let i = 0; i < 4000; i++) gs += luminance(directSun(empty, [0, 0, 0], up, wo, gold));
gs /= 4000;
const gref = sunLightNEE(gold, up, wo, 100000);
expect(near(gs, gref, 0.03 * gref), 'Rough gold: your estimate ' + gs.toFixed(4) + ' matches ' + gref.toFixed(4) + ' (uses evalBsdf(m, n, wo, wi).f)');
expect(sunHitWeight(0.3) === 0 && sunHitWeight(50) === 0, 'sunHitWeight returns 0: the sun is counted once, by NEE');
SUN = keep;`,
    },
    { type: 'callout', kind: 'try', title: 'Before and after', html: `<p>Run the starter (pure BSDF sampling) and then your solution, both at 24 frames. Same scene, same cost per frame within a factor of two, and the noise in the lit areas drops from "unusable" to "almost done". Look at the mirror sphere: it shows the sun's reflection in both versions, because mirror paths still find the sun by themselves.</p>
<p>Two kinds of speckle remain. The bright dots scattered over the floor are <b>caustics</b>: sunlight reflected by the mirror, silver and gold spheres onto the floor. To find them, a random floor bounce must hit exactly the right spot on a shiny sphere, which is the firefly problem one bounce later; neither strategy in this lesson fixes that (bidirectional path tracing does). The other is invisible at this size: the sun's tiny reflections in the near-mirror gold and silver spheres are 1–2 pixels that NEE alone estimates very badly. The next sections explain why, and the last exercise measures it.</p>` },

    { type: 'h', text: 'Two strategies, each blind somewhere' },
    { type: 'text', html: `<p>You now have two ways to find the sun from a surface point: sample the light (NEE), or sample the BSDF and hope to fly into the light. Which one is better? Shrink the whole question to one dimension: the angle around a surface point. The BSDF lobe is a bump around the mirror direction, the light is a band of angles, and the light reaching the eye is the overlap of the two.</p>` },
    { type: 'widget', title: 'Two strategies, one integral', caption: 'Top: the BSDF pdf (blue lobe), the light pdf (orange band) and the integrand f (violet, where both overlap). Bottom: how noisy each strategy is when it spends two samples, computed exactly. Shorter is better; the bar scale is logarithmic.', setup(el, api) { L14.noiseWidget(el, api, false); } },
    { type: 'callout', kind: 'try', html: '<p>Find a setting where each strategy fails. <b>Matte surface, small light:</b> lobe 60°, light half-size 0.5°. <b>Glossy surface, big light:</b> lobe 2°, light 40°. The losing strategy is often 10 to 100 times noisier than the winner.</p>' },
    { type: 'text', html: `<p>NEE picks directions uniformly inside the light. That is perfect for a matte surface, whose BRDF is the same across the whole light. But on a glossy surface the BRDF lobe can be <i>narrower than the light</i>. Then most NEE samples land where the BRDF is nearly zero, and the few that land in the narrow lobe carry big values: fireflies again, now on the highlights.</p>
<p>BSDF sampling is the opposite: on a glossy surface it fires almost every sample into the lobe, so if the light sits in that lobe, it finds it nearly every time. Its blind spot is the matte surface with a small light, where NEE shines.</p>` },
    { type: 'table', head: ['Situation', 'Light sampling (NEE)', 'BSDF sampling'], rows: [
      ['Matte floor, small sun', 'excellent', 'terrible (fireflies)'],
      ['Mirror-like metal, small sun', 'poor (narrow lobe missed)', 'good'],
      ['Mirror-like metal, big soft light', 'terrible', 'excellent'],
      ['Matte surface, big soft light', 'good', 'good'],
    ], caption: 'Neither strategy wins everywhere. We want the best of both, per sample, automatically.' },

    { type: 'h', text: 'Multiple importance sampling' },
    { type: 'text', html: `<p>The idea of [[multiple importance sampling]] (MIS): take one sample from each strategy, and give each sample a weight that depends on <i>how likely each strategy was to produce that same direction</i>. If a direction is one that BSDF sampling would pick often but light sampling rarely, BSDF sampling is the expert there, so its sample gets most of the weight, and the light sample that happened to land there gets almost none.</p>
<p>The simplest rule: a strategy's weight at a direction is its share of the two pdfs there. Drag the probe below and read the shares.</p>` },
    { type: 'widget', title: 'Two pdfs and their weights', caption: 'Top: the BSDF pdf (blue, a glossy lobe around the mirror direction at 0°) and the light pdf (orange, uniform over the light\'s extent). The violet area is the integrand f, nonzero only where the light is. Bottom: the MIS weight each strategy gets at each angle. Drag the probe line, or drag on the top half to move the light.', setup(el, api) {
      const st = { sigma: 8, w: 15, c: 20, power: false, probe: 12 };
      let box = null, M = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ink = api.css('--ink');
        M = L14.build(st.sigma * Math.PI / 180, st.c * Math.PI / 180, st.w * Math.PI / 180);
        const px = 40, pw = W - 56, t0 = 14, th = H * 0.5, b0 = H * 0.62, bh = H * 0.3;
        box = { px, pw, split: (t0 + th + b0) / 2 };
        const X = deg => px + (deg + 90) / 180 * pw;
        const mx = Math.max(...M.pb, ...M.pl) * 1.08;
        const Yt = v => t0 + th - v / mx * th, Yb = v => b0 + bh - v * bh;
        api.line(g, [px, t0 + th], [px + pw, t0 + th], mute, 1);
        api.line(g, [px, b0 + bh], [px + pw, b0 + bh], mute, 1);
        api.line(g, [px, b0], [px + pw, b0], lineC, 1, [3, 4]);
        api.text(g, '1', px - 6, b0, mute, 'right', 11); api.text(g, '0', px - 6, b0 + bh, mute, 'right', 11);
        for (const d of [-90, -45, 0, 45, 90]) api.text(g, d + '°', X(d), b0 + bh + 12, mute, 'center', 11);
        const curve = (arr, Y, color, wdt, fill) => {
          g.beginPath();
          arr.forEach((v, i) => { const x = X(M.xs[i] * 180 / Math.PI), y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); });
          if (fill) { g.lineTo(X(90), Y(0)); g.lineTo(X(-90), Y(0)); g.closePath(); g.globalAlpha = 0.25; g.fillStyle = color; g.fill(); g.globalAlpha = 1; }
          else { g.strokeStyle = color; g.lineWidth = wdt; g.stroke(); }
        };
        curve(M.f, Yt, vio, 0, true);
        curve(M.pb, Yt, nrm, 2.2);
        curve(M.pl, Yt, ray, 2.2);
        const wl = M.xs.map((x, i) => L14.weight(M.pl[i], M.pb[i], st.power));
        const wb = M.xs.map((x, i) => M.pl[i] > 0 || M.pb[i] > 0 ? 1 - wl[i] : 0);
        curve(wl, Yb, ray, 2.2); curve(wb, Yb, nrm, 2.2);
        api.text(g, 'pdfs', px + 4, t0 + 4, mute, 'left', 11);
        api.text(g, 'MIS weights', px + 4, b0 - 10, mute, 'left', 11);
        api.line(g, [X(st.probe), t0], [X(st.probe), b0 + bh], ink, 1, [4, 4]);
        api.knob(g, [X(st.probe), b0 + bh], ink);
        api.knob(g, [X(st.c), t0 + th], ray);
      }, { height: 360 });
      const toDeg = x => box ? Math.max(-90, Math.min(90, (x - box.px) / box.pw * 180 - 90)) : 0;
      let dragWhat = null;
      api.drag(f, () => [], { onEmpty: (x, y) => { dragWhat = box && y < box.split ? 'c' : 'probe'; setAt(x); } });
      function setAt(x) { const d = toDeg(x); if (dragWhat === 'c') st.c = Math.max(-75, Math.min(75, d)); else st.probe = d; upd(); }
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1) || !dragWhat) return; const r = f.canvas.getBoundingClientRect(); setAt(e.clientX - r.left); });
      const ro = api.readout(el);
      function upd() {
        M = L14.build(st.sigma * Math.PI / 180, st.c * Math.PI / 180, st.w * Math.PI / 180);
        f.redraw();
        const i = Math.max(0, Math.min(M.N - 1, Math.floor((st.probe + 90) / 180 * M.N)));
        const pl = M.pl[i], pb = M.pb[i], wl = L14.weight(pl, pb, st.power);
        const both = pl > 0 || pb > 0, sq = st.power ? '²' : '';
        const a = st.power ? pl * pl : pl, b = st.power ? pb * pb : pb;
        let s = `at ${st.probe.toFixed(1)}°: p<sub>light</sub> = <b style="color:var(--ray)">${pl.toFixed(3)}</b> · p<sub>bsdf</sub> = <b style="color:var(--nrm)">${pb.toPrecision(3)}</b>`;
        if (both) s += `<br>w<sub>light</sub> = p<sub>light</sub>${sq} / (p<sub>light</sub>${sq} + p<sub>bsdf</sub>${sq}) = ${a.toPrecision(3)} / (${a.toPrecision(3)} + ${b.toPrecision(3)}) = <b>${wl.toFixed(3)}</b> · w<sub>bsdf</sub> = <b>${(1 - wl).toFixed(3)}</b> · sum 1`;
        else s += '<br>neither strategy can produce this angle: both weights 0';
        ro.innerHTML = s;
      }
      const c = api.controls(el);
      c.slider({ label: 'BSDF lobe width (glossy ↔ matte)', min: 1, max: 60, step: 0.5, value: st.sigma, format: v => v + '°', onInput: v => { st.sigma = v; upd(); } });
      c.slider({ label: 'light half-size', min: 1, max: 60, step: 0.5, value: st.w, format: v => v + '°', onInput: v => { st.w = v; upd(); } });
      c.select({ label: 'weights', value: 'balance', options: [['balance', 'share of the pdfs (balance)'], ['power', 'share of the squared pdfs (power)']], onChange: v => { st.power = v === 'power'; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'intuition', title: 'Read the weights', html: `<p>Where the blue lobe towers over the orange box, BSDF sampling gets weight ≈ 1: it is the expert. Where the light pdf dominates (the flanks of the lobe, or everywhere if the lobe is wide), light sampling takes over. At every angle the two weights add up to 1, so every bit of light is still counted exactly once. Leave the selector on "balance" for now.</p>` },
    { type: 'text', html: `<p>Written as a formula: draw one direction x₁ by light sampling and one direction x₂ by BSDF sampling, and add their usual Monte Carlo contributions, each multiplied by its weight. The weight rule you just played with is the [[balance heuristic]].</p>` },
    { type: 'math', formula: `F  =  w<sub>light</sub>(x<sub>1</sub>) · f(x<sub>1</sub>) / p<sub>light</sub>(x<sub>1</sub>)  +  w<sub>bsdf</sub>(x<sub>2</sub>) · f(x<sub>2</sub>) / p<sub>bsdf</sub>(x<sub>2</sub>)

balance:  w<sub>i</sub>(x) = <span class="hl">p<sub>i</sub>(x) / (p<sub>light</sub>(x) + p<sub>bsdf</sub>(x))</span>`, legend: [
      ['x<sub>1</sub>', 'a direction drawn by light sampling (NEE)'],
      ['x<sub>2</sub>', 'a direction drawn by BSDF sampling'],
      ['f(x)', 'the integrand: BRDF · light radiance · cosine · visibility'],
      ['p<sub>light</sub>(x), p<sub>bsdf</sub>(x)', 'the pdf of each strategy for the same direction x: both must be evaluated for every sample'],
      ['w<sub>i</sub>(x)', 'the MIS weight; for every x the weights of all strategies add up to 1'],
    ], caption: 'Why it stays correct: the expected value is ∫ w_light f + ∫ w_bsdf f = ∫ (w_light + w_bsdf) f = ∫ f. Any weights that sum to 1 work; good weights also cut the noise.' },
    { type: 'text', html: `<p>One refinement. Switch the selector in the widget above to "power": the crossover between the two weights gets sharper. The [[power heuristic]] squares the pdfs before comparing, so the expert wins more decisively, which removes the leftover noise of the weaker strategy faster. Eric Veach recommended it as the default, and it is what renderers use.</p>` },
    { type: 'math', formula: `power:  w<sub>i</sub>(x) = <span class="hv">p<sub>i</sub>(x)² / (p<sub>light</sub>(x)² + p<sub>bsdf</sub>(x)²)</span>`, legend: [
      ['p<sub>i</sub>(x)²', 'the pdf of this sample\'s own strategy, squared'],
      ['p<sub>light</sub>(x)² + p<sub>bsdf</sub>(x)²', 'the same for both strategies; the weights still add up to 1'],
    ], caption: 'p_light = 3, p_bsdf = 1: balance gives 3/4 = 0.75, power gives 9/10 = 0.9.' },
    { type: 'widget', title: 'Which estimator is least noisy?', caption: 'The same 1D integral as before, now with MIS. Each bar is the noise (standard deviation / true value) of an estimator that spends two samples: two BSDF samples, two light samples, or one of each combined with MIS. Computed exactly by numerical integration, not by random trials. Find settings where each single strategy fails, and watch MIS stay close to the best one.', setup(el, api) { L14.noiseWidget(el, api, true); } },
    { type: 'callout', kind: 'try', title: 'Three settings to try', html: `<p><b>Glossy surface, big light:</b> lobe 2°, light half-size 40°, position 0°. Light sampling is awful (2.3: most samples land where the lobe is zero), BSDF sampling is perfect here, and MIS (0.15) is 15 times better than light sampling. It is not quite as good as BSDF alone, because half of its samples were spent on the light strategy and then mostly down-weighted. <b>Matte surface, small light:</b> lobe 60°, light 0.5°. Now BSDF sampling is awful (8.2), and MIS with the power heuristic (0.20) stays within a factor 1.4 of light sampling (0.14): that factor is the price of having spent one of its two samples on the BSDF strategy. <b>In between:</b> lobe 8°, light 10°, position 8°. Both strategies are fine, and MIS lands close to the better one. That is Veach's guarantee: MIS is never much worse than the best strategy, and you do not need to know in advance which one that will be. In a real image every pixel and every bounce is a different case.</p>` },
    { type: 'callout', kind: 'history', title: 'Eric Veach and an Oscar for a thesis', html: `<p>Multiple importance sampling was introduced by Eric Veach and Leonidas Guibas at SIGGRAPH 1995 ("Optimally combining sampling techniques for Monte Carlo rendering") and became a chapter of Veach's 1997 Stanford PhD thesis, <i>Robust Monte Carlo Methods for Light Transport Simulation</i>. The same thesis contains bidirectional path tracing and Metropolis light transport, and the path-integral way of thinking that underlies modern renderers. Veach proved that the balance heuristic is close to optimal: no other weighting can do much better. In 2014 the Academy of Motion Picture Arts and Sciences gave him a Technical Achievement Award for this work, which is in every major film renderer (Arnold, RenderMan, Cycles, Hyperion, Manuka). By then he had long left graphics for Google, where he became one of the lead engineers of its advertising system.</p>` },
    { type: 'text', html: `<p>In a path tracer with a sun, the two strategies meet exactly at the two places you already have:</p>
<ul><li>In <code>directSun</code> (light sampling): the direction came from <code>sampleSunDir</code> with pdf p<sub>sun</sub> = <code>SUN.pdf</code>. BSDF sampling could have produced it with p<sub>bsdf</sub> = <code>evalBsdf(...).pdf</code>. Weight: w = p<sub>sun</sub>² / (p<sub>sun</sub>² + p<sub>bsdf</sub>²).</li>
<li>When a BSDF-sampled bounce flies into the sun: its pdf was p<sub>bsdf</sub> (the path tracer stored it in <code>lastPdf</code>), and NEE could have produced the same direction with p<sub>sun</sub>. Weight: p<sub>bsdf</sub>² / (p<sub>bsdf</sub>² + p<sub>sun</sub>²). This is what <code>sunHitWeight</code> returns.</li></ul>
<p>The two weights for the same direction add up to exactly 1. That is the whole implementation.</p>` },
    { type: 'quiz', q: 'A light sample lands at a direction where p_light = 4 and p_bsdf = 1. What weight does the power heuristic give it, and what weight would a BSDF sample landing at the same direction get?', options: [
      { text: '0.8 and 0.2', why: 'Those are the balance heuristic weights: 4/(4+1) and 1/(4+1).' },
      '16/17 ≈ 0.94 and 1/17 ≈ 0.06',
      { text: '1 and 0', why: 'Weights only become exactly 0 or 1 where one pdf is 0 (or infinite, for delta distributions).' },
      { text: '0.94 and 0.94', why: 'The weights for the same direction must sum to 1, otherwise the estimate is biased.' },
    ], answer: 1, explain: 'Power heuristic: 4² / (4² + 1²) = 16/17 for the light sample, 1² / (4² + 1²) = 1/17 for the BSDF sample. They sum to 1, so the sun is still counted exactly once on average.' },
    { type: 'code', id: 'mis', title: 'Mix both strategies', canvas: [240, 135],
      task: `<p>Same scene. Now let both strategies count the sun, weighted by MIS. Write:</p>
<ul><li><code>misWeight(pa, pb)</code>: the [[power heuristic]] weight of strategy a, given both pdfs: pa² / (pa² + pb²).</li>
<li><code>directSun</code>: your NEE from before, but multiply the result by <code>misWeight(SUN.pdf, e.pdf)</code>.</li>
<li><code>sunHitWeight(bsdfPdf)</code>: <code>misWeight(bsdfPdf, SUN.pdf)</code>.</li></ul>
<p>The check also measures the total sunlight reflected at a test point (NEE part plus BSDF part) and compares it with plain NEE: MIS must not change the answer, only the noise. At this size the picture looks almost like the NEE version; the difference hides in a few highlight pixels, which the last exercise of this lesson measures.</p>`,
      prelude: PRE14_E2,
      starter: `function misWeight(pa, pb) {
  // TODO: power heuristic
  return 1;
}

function directSun(scene, p, n, wo, m) {
  const wi = sampleSunDir();
  const nl = dot(n, wi);
  if (nl <= 0) return [0, 0, 0];
  if (intersect(scene, p, wi)) return [0, 0, 0];
  const e = evalBsdf(m, n, wo, wi);
  // TODO: multiply by the MIS weight of the light strategy
  return mul(mul(e.f, SUN.radiance), nl / SUN.pdf);
}

function sunHitWeight(bsdfPdf) {
  // TODO: the MIS weight of the BSDF strategy
  return 0;
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 24, tonemap: 'aces', gamma: true });`,
      solution: `function misWeight(pa, pb) {
  const a = pa * pa, b = pb * pb;
  return a / (a + b);
}

function directSun(scene, p, n, wo, m) {
  const wi = sampleSunDir();
  const nl = dot(n, wi);
  if (nl <= 0) return [0, 0, 0];
  if (intersect(scene, p, wi)) return [0, 0, 0];
  const e = evalBsdf(m, n, wo, wi);
  const w = misWeight(SUN.pdf, e.pdf);   // how much light sampling is trusted here
  return mul(mul(e.f, SUN.radiance), nl / SUN.pdf * w);
}

function sunHitWeight(bsdfPdf) {
  return misWeight(bsdfPdf, SUN.pdf);    // the rest of the trust goes to BSDF sampling
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 24, tonemap: 'aces', gamma: true });`,
      hints: [
        '<code>misWeight</code>: square both pdfs, return the first square divided by the sum of the squares.',
        'In <code>directSun</code>, compute <code>const w = misWeight(SUN.pdf, e.pdf)</code> and multiply it into the factor: <code>nl / SUN.pdf * w</code>.',
        '<code>sunHitWeight</code> is the same function with the arguments swapped: <code>return misWeight(bsdfPdf, SUN.pdf);</code> For any direction, the two weights add up to 1.',
      ],
      slots: [
        { find: `  // TODO: power heuristic
  return 1;`, options: [
          'const a = pa * pa, b = pb * pb;\nreturn a / (a + b);',
          'const a = pa, b = pb;\nreturn a / (a + b);',
          'const a = pa * pa, b = pb * pb;\nreturn b / (a + b);',
          'const a = pa * pa, b = pb * pb;\nreturn a / ((pa + pb) * (pa + pb));',
        ] },
        { find: `  // TODO: multiply by the MIS weight of the light strategy
  return mul(mul(e.f, SUN.radiance), nl / SUN.pdf);`, options: [
          'const w = misWeight(SUN.pdf, e.pdf);\nreturn mul(mul(e.f, SUN.radiance), nl / SUN.pdf * w);',
          'const w = misWeight(e.pdf, SUN.pdf);\nreturn mul(mul(e.f, SUN.radiance), nl / SUN.pdf * w);',
          'const w = misWeight(SUN.pdf, e.pdf);\nreturn mul(mul(e.f, SUN.radiance), nl / e.pdf * w);',
          'const w = misWeight(SUN.pdf, e.pdf);\nreturn mul(mul(e.f, SUN.radiance), nl * w);',
        ] },
        { find: `  // TODO: the MIS weight of the BSDF strategy
  return 0;`, options: [
          'return misWeight(bsdfPdf, SUN.pdf);',
          'return misWeight(SUN.pdf, bsdfPdf);',
          'return misWeight(bsdfPdf, bsdfPdf);',
          'return bsdfPdf / (bsdfPdf + SUN.pdf);',
        ] },
      ],
      check: `expect(near(misWeight(1, 1), 0.5, 1e-9), 'misWeight(1, 1) = 0.5: equal pdfs share equally');
expect(near(misWeight(3, 1), 0.9, 1e-9) && near(misWeight(1, 3), 0.1, 1e-9), 'misWeight(3, 1) = 9/10 and misWeight(1, 3) = 1/10 (power heuristic, not balance)');
expect(near(misWeight(2, 0), 1, 1e-9), 'If the other strategy cannot produce the direction (pdf 0), this one gets all the weight');
expect(near(misWeight(0.37, 5.2) + misWeight(5.2, 0.37), 1, 1e-9), 'The two weights for one direction add up to 1');
expect(near(sunHitWeight(SUN.pdf), 0.5, 1e-9) && sunHitWeight(SUN.pdf / 100) < 0.001, 'sunHitWeight(bsdfPdf) uses misWeight(bsdfPdf, SUN.pdf)');
const keep = SUN;
SUN = makeSun([0.5, 1, 0.2], 6, 2, [1, 1, 1]);
const up = [0, 1, 0], wo = normalize([-0.5, 1, -0.2]);
const white = { type: 'diffuse', color: [0.8, 0.8, 0.8] };
const a1 = sunLightMIS(white, up, wo, 20000), r1 = sunLightNEE(white, up, wo, 20000);
expect(near(a1, r1, 0.03 * r1), 'Matte: NEE part + BSDF part = ' + a1.toFixed(4) + ', plain NEE = ' + r1.toFixed(4) + ' (counted once, not twice)');
const glossy = { type: 'metal', color: [1, 0.78, 0.34], rough: 0.25 };
const a2 = sunLightMIS(glossy, up, wo, 40000), r2 = sunLightNEE(glossy, up, wo, 200000);
expect(near(a2, r2, 0.05 * r2), 'Glossy gold facing the sun\\'s reflection: MIS total ' + a2.toFixed(3) + ' matches plain NEE ' + r2.toFixed(3));
SUN = keep;`,
    },

    { type: 'h', text: 'Mirrors, glass and point lights: delta distributions' },
    { type: 'text', html: `<p>Your path tracer skips NEE on the mirror sphere. Why? A perfect mirror reflects light from exactly <i>one</i> direction. Its BRDF is a [[delta distribution]]: zero everywhere except that single direction, where it is infinite. A random point on the sun hits that exact direction with probability zero, so NEE would always return 0 (f = 0 for every sampled direction). The mirror can see the sun only through its own sampling: follow the reflected ray and see whether it lands in the sun.</p>
<p>In MIS language: the BSDF pdf of a delta bounce is "infinite", so its weight is 1 and the light strategy's weight is 0. That is exactly the <code>lastDelta</code> flag in the prelude: after a mirror bounce, a sun hit counts in full. The same holds for perfect glass. The opposite case is the [[delta distribution|point light]]: a light with zero size can be found only by NEE, never by a random bounce, so its MIS weight is always 1 on the NEE side.</p>` },
    { type: 'callout', kind: 'warn', title: 'Near-delta is the dangerous case', html: `<p>A GGX surface with roughness 0.01 is not a delta, but its pdf near the mirror direction is astronomically large. MIS handles it automatically (the BSDF weight goes to 1), which is one reason to always use MIS rather than switching strategies by hand at some roughness threshold. Without MIS, renderers had to guess where to switch, and the guess always produced visible seams somewhere.</p>` },
    { type: 'quiz', q: 'Why does the path tracer not call directSun on the perfect mirror sphere?', options: [
      { text: 'Mirrors are never lit by the sun', why: 'They are: you can see the sun\'s reflection in the mirror sphere. It just arrives through the reflected ray.' },
      { text: 'To save time; it would give the same answer', why: 'It would give 0 every time, and if we then also ignored the BSDF hit, the sun\'s reflection would vanish entirely.' },
      'Its BRDF is a delta: a random sun direction matches the single reflection direction with probability zero, so NEE would always return 0',
    ], answer: 2, explain: 'Delta bounces can only be handled by sampling the BSDF. The prelude marks them (lastDelta) so the sun hit that follows counts with weight 1.' },

    { type: 'h', text: 'Measuring the difference' },
    { type: 'text', html: `<p>"Looks less noisy" is not engineering. Let us measure. The noise of a pixel is the standard deviation of its estimate: render the same pixel many times with N samples each, and see how much the results scatter. For an [[unbiased]] estimator the [[variance]] falls as 1/N, so the standard deviation falls as 1/√N. On a log–log chart (each step along either axis multiplies the value, as in lessons 10 and 13) that is a straight line with slope −1/2: four times the samples, half the noise. A better strategy is the same line shifted down.</p>` },
    { type: 'math', formula: `mean  m = (x₁ + … + x<sub>K</sub>) / K

std  σ = √( ((x₁ − m)² + … + (x<sub>K</sub> − m)²) / K )`, legend: [
      ['x<sub>k</sub>', 'the k-th independent estimate of the pixel (each the average of N samples)'],
      ['K', 'how many independent estimates we make (64 below)'],
      ['σ', 'the standard deviation: the typical size of the error of one estimate'],
    ] },
    { type: 'code', id: 'noise-chart', title: 'Noise versus samples, three strategies', canvas: [320, 180],
      task: `<p>The prelude has the full renderer with all three strategies: <code>samplePixel(px, py, mode)</code> returns one sample (an <code>[r, g, b]</code> colour) of pixel (px, py) of the 240×135 image, with mode <code>'bsdf'</code> (no NEE), <code>'nee'</code> (NEE only) or <code>'mis'</code>. <code>PIXELS</code> lists six test pixels: lit floor on the left and right, the white sphere, and the sun's reflection in the gold, copper and silver spheres.</p>
<p>Write <code>stdDev(xs)</code> (population standard deviation: divide by K) and finish <code>noiseCurve(mode)</code>: for N = 1, 2, 4, 8, 16, 32, make 64 independent estimates of each test pixel, each the average <code>luminance</code> of N samples. The pixels differ in brightness by a factor of 500, so the curve uses the <b>relative</b> noise std / mean, averaged over the six pixels. The code below charts all three strategies on log–log axes.</p>`,
      prelude: PRE14_FULL,
      starter: `function stdDev(xs) {
  // TODO: population standard deviation
  return 0;
}

function noiseCurve(mode) {
  const points = [];
  for (const N of [1, 2, 4, 8, 16, 32]) {
    let noise = 0;
    for (const [px, py] of PIXELS) {
      const estimates = [];
      // TODO: 64 times: push the average luminance of N samples of this pixel
      const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length;
      noise += stdDev(estimates) / mean;
    }
    points.push([N, noise / PIXELS.length]);
  }
  return points;
}

const lines = [['bsdf', 'BSDF only'], ['nee', 'NEE only'], ['mis', 'MIS']].map(([m, label]) => ({ label, points: noiseCurve(m) }));
for (const l of lines) log(l.label + ': ' + l.points.map(p => p[1].toFixed(3)).join('  '));
lines.push({ label: '1/√N', dash: true, color: '#888', points: [1, 32].map(N => [N, lines[2].points[0][1] / Math.sqrt(N)]) });
chart({ lines, logx: true, logy: true, xlabel: 'samples per pixel', ylabel: 'relative noise (std / mean)' });`,
      solution: `function stdDev(xs) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) * (x - m), 0) / xs.length);
}

function noiseCurve(mode) {
  const points = [];
  for (const N of [1, 2, 4, 8, 16, 32]) {
    let noise = 0;
    for (const [px, py] of PIXELS) {
      const estimates = [];
      for (let k = 0; k < 64; k++) {
        let s = 0;
        for (let i = 0; i < N; i++) s += luminance(samplePixel(px, py, mode));
        estimates.push(s / N);
      }
      const mean = estimates.reduce((a, b) => a + b, 0) / estimates.length;
      noise += stdDev(estimates) / mean;
    }
    points.push([N, noise / PIXELS.length]);
  }
  return points;
}

const lines = [['bsdf', 'BSDF only'], ['nee', 'NEE only'], ['mis', 'MIS']].map(([m, label]) => ({ label, points: noiseCurve(m) }));
for (const l of lines) log(l.label + ': ' + l.points.map(p => p[1].toFixed(3)).join('  '));
lines.push({ label: '1/√N', dash: true, color: '#888', points: [1, 32].map(N => [N, lines[2].points[0][1] / Math.sqrt(N)]) });
chart({ lines, logx: true, logy: true, xlabel: 'samples per pixel', ylabel: 'relative noise (std / mean)' });`,
      hints: [
        '<code>stdDev</code>: compute the mean <code>m</code> first, then the square root of the average of <code>(x - m)²</code>.',
        'Inside the pixel loop: <code>for (let k = 0; k < 64; k++) { let s = 0; for (let i = 0; i < N; i++) s += luminance(samplePixel(px, py, mode)); estimates.push(s / N); }</code>',
      ],
      slots: [
        { find: `  // TODO: population standard deviation
  return 0;`, options: [
          'const m = xs.reduce((a, b) => a + b, 0) / xs.length;\nconst sq = xs.reduce((a, x) => a + (x - m) * (x - m), 0);\nreturn Math.sqrt(sq / xs.length);',
          'const m = xs.reduce((a, b) => a + b, 0) / xs.length;\nconst sq = xs.reduce((a, x) => a + (x - m) * (x - m), 0);\nreturn Math.sqrt(sq / (xs.length - 1));',
          'const m = xs.reduce((a, b) => a + b, 0) / xs.length;\nconst sq = xs.reduce((a, x) => a + (x - m) * (x - m), 0);\nreturn sq / xs.length;',
          'const m = xs.reduce((a, b) => a + b, 0) / xs.length;\nconst sq = xs.reduce((a, x) => a + Math.abs(x - m), 0);\nreturn Math.sqrt(sq / xs.length);',
        ] },
        { find: `      // TODO: 64 times: push the average luminance of N samples of this pixel`, options: [
          'for (let k = 0; k < 64; k++) {\n  let s = 0;\n  for (let i = 0; i < N; i++) s += luminance(samplePixel(px, py, mode));\n  estimates.push(s / N);\n}',
          'let s = 0;\nfor (let k = 0; k < 64; k++) {\n  for (let i = 0; i < N; i++) s += luminance(samplePixel(px, py, mode));\n  estimates.push(s / N);\n}',
          'for (let k = 0; k < N; k++) {\n  let s = 0;\n  for (let i = 0; i < 64; i++) s += luminance(samplePixel(px, py, mode));\n  estimates.push(s / 64);\n}',
          'for (let k = 0; k < 64; k++) {\n  const L = luminance(samplePixel(px, py, mode));\n  let s = 0;\n  for (let i = 0; i < N; i++) s += L;\n  estimates.push(s / N);\n}',
        ] },
      ],
      check: `expect(near(stdDev([2, 4, 4, 4, 5, 5, 7, 9]), 2, 1e-9), 'stdDev([2, 4, 4, 4, 5, 5, 7, 9]) = 2 (population formula, divide by K)');
expect(near(stdDev([3, 3, 3]), 0, 1e-12), 'No spread, no noise: stdDev([3, 3, 3]) = 0');
const realSampler = samplePixel;
samplePixel = function () { const u = random(); return [u, u, u]; };
const t = noiseCurve('mis');
samplePixel = realSampler;
expect(t.length === 6 && t[0][0] === 1 && t[5][0] === 32, 'noiseCurve returns six points [N, noise] for N = 1 … 32');
expect(t.every(p => Math.abs(p[1] * Math.sqrt(p[0]) / 0.57735 - 1) < 0.25), 'With a test sampler whose brightness is uniform in [0, 1), your curve follows the exact answer 0.577/√N (got ' + t.map(p => p[1].toFixed(3)).join(', ') + ')');
const b = noiseCurve('bsdf'), m = noiseCurve('mis');
const sb = b.reduce((a, p) => a + p[1], 0), sm = m.reduce((a, p) => a + p[1], 0);
expect(sm < sb * 0.5, 'Over all sample counts, MIS is far less noisy than BSDF sampling alone (total ' + sm.toFixed(2) + ' vs ' + sb.toFixed(2) + ')');`,
    },
    { type: 'callout', kind: 'try', title: 'Read your chart', html: `<p>The MIS curve falls along the dashed 1/√N line and lies far below the others: several times lower at N = 1, and 10 times or more at N = 32. A curve shifted down by 10× is worth 100× more samples. BSDF-only is high because of the floor and the white sphere (the sun is a lottery there); NEE-only because of the sun's reflection in the near-mirror gold and silver (the uniform cone almost never lands in their needle-thin lobes).</p>
<p>Now the surprise: the BSDF and NEE curves fall much more slowly than 1/√N, and the BSDF one may even rise. That is not a bug. When a sample hits the jackpot with probability 1/700 (a floor bounce finding this sun), a test with 64 estimates of a few samples each usually sees no jackpot at all and <i>underestimates</i> the noise; with more samples it starts catching them and the measured noise climbs toward the truth. Fireflies hide from measurement as well as from averaging, until N is much larger than 1/P. Run it twice: those two curves jump around. The MIS curve is far steadier; when it does show a bump, a floor pixel caught one of the caustic paths you met after the first exercise, the one firefly source this lesson does not cure.</p>` },
    { type: 'code', id: 'side-by-side', optional: true, title: 'Bonus: the three strategies side by side', canvas: [240, 405],
      task: `<p>The same view rendered three times with the same number of samples: top BSDF sampling only, middle NEE only, bottom MIS. Look at the floor and the white sphere (top fails) and at the sun's tiny reflections in gold and silver (middle flickers). Then try a much bigger, softer sun, which favours BSDF sampling on the glossy spheres: add <code>SUN = makeSun([-0.55, 0.5, 0.65], 15, 3, [1, 0.92, 0.82]);</code> as the first line.</p>`,
      prelude: PRE14_FULL,
      starter: `const MODES = ['bsdf', 'nee', 'mis'];
progressive((x, y) => {
  const row = Math.floor(y / 135);
  return samplePixel(x, y - 135 * row, MODES[row]);
}, { frames: 16, tonemap: 'aces', gamma: true });
draw((ctx, w, h) => {
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#fff';
  ['BSDF only', 'NEE only', 'MIS'].forEach((t, i) => ctx.fillText(t, 6, 16 + 135 * i));
});`,
    },
    { type: 'callout', kind: 'nerd', title: 'Find it in the demo renderer', html: `<p>The <a href="demo.html" target="_blank">demo path tracer</a> (<code>demo.html</code>, function <code>radiance</code>) does exactly what you just wrote, in GLSL:</p>
<ul><li><code>float sunPdf = 1.0 / (2.0 * PI * (1.0 - uSunCos));</code>: the cone pdf, with <code>uSunCos</code> = cos θmax.</li>
<li><code>vec3 ld = sampleCone(uSunDir, uSunCos);</code> then a shadow ray <code>trace(p + n * EPS, ld, sh)</code>: next event estimation.</li>
<li><code>float w = sunPdf * sunPdf / (sunPdf * sunPdf + pb * pb); L += T * f * uSunRad * NoL / sunPdf * w;</code>: your <code>directSun</code> with the power heuristic, where <code>pb</code> comes from <code>evalBsdf</code>.</li>
<li>When a path misses everything and lands inside the sun: <code>w = lastNEE ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0</code>. That is your <code>sunHitWeight</code>; <code>lastNEE</code> is false after glass and perfect-mirror bounces, the delta case, so the sun then counts in full.</li></ul>` },
    { type: 'recap', items: [
      'A random bounce hits a sun of angular radius δ with probability sin²δ · cos θs: 1 in tens of thousands for the real sun. Rare, huge samples are [[firefly|fireflies]].',
      '[[next event estimation|Next event estimation]]: at each bounce, sample a direction in the sun\'s cone (pdf 1 / (2π(1 − cos θmax))), cast a [[shadow ray]], add f · L · cos / pdf.',
      'Every light must be counted exactly once: with NEE, BSDF-sampled sun hits must be removed or down-weighted.',
      '[[multiple importance sampling|MIS]]: weight each strategy\'s sample by its pdf relative to the others (balance pᵢ/Σp, power pᵢ²/Σp²). Weights sum to 1, so the result stays [[unbiased]], and each strategy covers the other\'s blind spot.',
      '[[delta distribution|Delta]] bounces (mirrors, glass) and point lights have only one usable strategy; give it weight 1.',
      'Noise is measurable: standard deviation over repeated renders falls as 1/√N; better strategies shift the curve down.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> you now have every ingredient of a real physically based path tracer: microfacet materials, importance sampling, next event estimation and MIS. They are also exactly what the demo renderer runs. The only problem is speed: a few hundred thousand paths per second on the CPU. In lesson 17 you move all of it to the [[gpu|GPU]], where the same code runs hundreds of millions of paths per second, and the image converges while you drag the camera.</p>` },
  ],
});
}
