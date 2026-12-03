{
Course.glossary({
  'microfacet': 'One of the tiny flat mirror-like faces that a rough surface is made of when you zoom in far enough. Microfacet theory describes a surface by how these faces are tilted.',
  'half vector': 'The direction exactly halfway between the light direction l and the view direction v: h = normalize(l + v). Only microfacets whose normal equals h can reflect l into v.',
  'normal distribution function': 'D(h): how many microfacets point in direction h, per unit of solid angle. A smooth surface has all of them pointing along the macro normal; a rough one spreads them out.',
  'ggx': 'The most widely used normal distribution function (also called Trowbridge–Reitz). It has a sharp peak and long tails, which gives highlights a soft glow around a bright core.',
  'roughness': 'The artist-friendly slider from 0 (mirror) to 1 (very rough). The math uses α = roughness², which makes the slider feel even.',
  'masking-shadowing': 'G(l, v): the fraction of microfacets that are both lit by the light and visible to the viewer. Bumps hide other bumps, mostly at grazing angles.',
  'fresnel effect': 'Every surface reflects more light at grazing angles than when viewed head-on. A lake looks transparent below you and mirror-like near the horizon.',
  'dielectric': 'A non-metal (glass, water, plastic, wood, skin). It reflects only a few percent head-on, without tint; the rest of the light enters and may scatter back out as diffuse colour.',
  'conductor': 'A metal. Free electrons reflect most light right at the surface, often with a colour tint (gold, copper). Light that enters is absorbed within nanometres, so metals have no diffuse colour.',
  'cook-torrance': 'The microfacet BRDF f = D·G·F / (4 (n·l)(n·v)), published by Robert Cook and Kenneth Torrance in 1982. Almost every modern renderer and game engine uses a version of it.',
});

const L13 = {
  rng(seed) {
    let s = seed | 0;
    return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  },
  D(NoH, alpha) { const a2 = alpha * alpha, d = NoH * NoH * (a2 - 1) + 1; return a2 / (Math.PI * d * d); },
  G1(NoX, alpha) { const a2 = alpha * alpha; return 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX)); },
  schlick(f0, c) { const k = Math.pow(Math.min(1, Math.max(0, 1 - c)), 5); return f0 + (1 - f0) * k; },
  fresnelExact(ci, ior) {
    const eta = 1 / ior, s2 = eta * eta * (1 - ci * ci);
    if (s2 >= 1) return 1;
    const ct = Math.sqrt(1 - s2);
    const rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
    return 0.5 * (rs * rs + rp * rp);
  },
  srgb(v) { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; },
  hex(c) { return 'rgb(' + c.map(v => Math.round(255 * L13.srgb(v))).join(',') + ')'; },
  profile(seed, N) {
    const R = L13.rng(seed), g = [];
    for (let i = 0; i <= N + 4; i++) g.push(Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R()));
    const s = [];
    for (let i = 0; i <= N; i++) s.push((g[i] + 2 * g[i + 1] + 3 * g[i + 2] + 2 * g[i + 3] + g[i + 4]) / 9);
    let m2 = 0;
    for (let i = 0; i < N; i++) m2 += (s[i + 1] - s[i]) * (s[i + 1] - s[i]);
    const k = 1 / Math.sqrt(m2 / N);
    return s.map(v => v * k);
  },
  sampleH(alpha, u1, u2) {
    const a2 = alpha * alpha, ct = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1)), st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * Math.PI * u2;
    return [st * Math.cos(ph), ct, st * Math.sin(ph)];
  },
  deg(r) { return r * 180 / Math.PI; },
};

const PRE13_GEOM = `// ---- camera and geometry (lessons 4-6) ----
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
// checkerboard floor: material.color2 is the second tile colour
function albedoAt(hit) {
  var m = hit.obj.material;
  if (!m.color2) return m.color;
  var k = (Math.floor(hit.p[0]) + Math.floor(hit.p[2])) & 1;
  return k ? m.color : m.color2;
}`;

const PRE13_GGX = `// ---- microfacet terms (exercise 1) ----
function D_ggx(NoH, alpha) {
  var a2 = alpha * alpha;
  var d = NoH * NoH * (a2 - 1) + 1;
  return a2 / (PI * d * d);
}
function G1(NoX, alpha) {
  var a2 = alpha * alpha;
  return 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX));
}
function G_smith(NoL, NoV, alpha) {
  return G1(NoL, alpha) * G1(NoV, alpha);
}`;

const PRE13_SPHERES = PRE13_GEOM + '\n\n' + PRE13_GGX + `

// ---- the scene: two rows of spheres, roughness 0.05 ... 1 ----
var ROUGH = [0.05, 0.12, 0.22, 0.35, 0.5, 0.7, 1.0];
var GOLD = [1.0, 0.78, 0.34];
var scene = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.32, 0.32, 0.34], color2: [0.22, 0.22, 0.24], rough: 0.8, metal: false } },
] };
ROUGH.forEach(function (r, i) {
  var x = (i - 3) * 1.05;
  scene.objects.push({ type: 'sphere', center: [x, 0.45, -0.6], radius: 0.45, material: { color: GOLD, rough: r, metal: true } });
  scene.objects.push({ type: 'sphere', center: [x, 0.45, 0.8], radius: 0.45, material: { color: [0.75, 0.06, 0.04], rough: r, metal: false } });
});
var SUN_DIR = normalize([-0.45, 0.75, 0.6]);   // direction TOWARD the sun
var SUN_E = mul([1.0, 0.95, 0.88], 3.0);        // sunlight on a surface facing it
var FILL = 0.08;                                // fake flat fill light (no real sky yet)

function shade(hit, v) {
  var m = hit.obj.material, n = hit.n;
  var mat = { color: albedoAt(hit), rough: m.rough, metal: m.metal };
  var F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];
  var c = mul(add(mat.metal ? [0, 0, 0] : mat.color, F0), FILL);
  var nl = dot(n, SUN_DIR);
  if (nl > 0 && !intersect(scene, add(hit.p, mul(n, 1e-3)), SUN_DIR)) {
    c = add(c, mul(mul(brdf(n, SUN_DIR, v, mat), SUN_E), nl));
  }
  return c;
}
function trace(o, d) {
  var hit = intersect(scene, o, d);
  if (!hit) return mix([0.05, 0.06, 0.08], [0.12, 0.16, 0.24], Math.max(0, d[1]));
  return shade(hit, mul(d, -1));
}`;

const PRE13_PT = PRE13_GEOM + '\n\n' + PRE13_GGX + `
function F_schlick(F0, c) {
  var k = Math.pow(1 - Math.min(1, Math.max(0, c)), 5);
  return [F0[0] + (1 - F0[0]) * k, F0[1] + (1 - F0[1]) * k, F0[2] + (1 - F0[2]) * k];
}
// the full Cook-Torrance BRDF of a metal (used by the checks)
function brdfMetal(n, l, v, m) {
  var nl = dot(n, l), nv = dot(n, v);
  if (nl <= 0 || nv <= 0) return [0, 0, 0];
  var h = normalize(add(l, v)), alpha = Math.max(m.rough * m.rough, 1e-3);
  return mul(F_schlick(m.color, dot(v, h)), D_ggx(dot(n, h), alpha) * G_smith(nl, nv, alpha) / (4 * nl * nv));
}
// ---- lesson 13: tangent frame and cosine sampling ----
function onb(n) {
  var a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  var t = normalize(cross(a, n));
  return [t, cross(n, t)];
}
function sampleCosine(n) {
  var u1 = random(), u2 = random(), r = Math.sqrt(u1), phi = 2 * PI * u2;
  var tb = onb(n);
  return normalize(add(add(mul(tb[0], r * Math.cos(phi)), mul(tb[1], r * Math.sin(phi))), mul(n, Math.sqrt(Math.max(0, 1 - u1)))));
}
// ---- a soft sky with a glowing (not tiny!) sun ----
var GLOW_DIR = normalize([-0.5, 0.45, 0.75]);
function sky(d) {
  var y = Math.max(d[1], 0);
  var c = mix([0.95, 0.9, 0.85], [0.22, 0.4, 0.85], Math.sqrt(y));
  var s = Math.max(dot(d, GLOW_DIR), 0);
  return add(c, mul([1.0, 0.85, 0.6], 5 * Math.pow(s, 48)));
}
// ---- the scene ----
var scene = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.45, 0.45, 0.45], color2: [0.25, 0.25, 0.27] } },
  { type: 'sphere', center: [-1.15, 0.55, 0], radius: 0.55, material: { metal: true, color: [1.0, 0.78, 0.34], rough: 0.25 } },
  { type: 'sphere', center: [0.1, 0.55, -0.4], radius: 0.55, material: { metal: true, color: [0.95, 0.64, 0.54], rough: 0.5 } },
  { type: 'sphere', center: [1.3, 0.55, 0.2], radius: 0.55, material: { metal: true, color: [0.97, 0.96, 0.91], rough: 0.1 } },
] };
// ---- the path tracer: metals use YOUR sampleGGX and ggxWeight ----
function radiance(scene, o, d) {
  var T = [1, 1, 1];
  for (var depth = 0; depth < 8; depth++) {
    var hit = intersect(scene, o, d);
    if (!hit) return mul(T, sky(d));
    var m = hit.obj.material, n = hit.n, v = mul(d, -1);
    if (m.metal) {
      var h = sampleGGX(n, Math.max(m.rough * m.rough, 1e-3));
      var l = reflect(d, h);
      var w = ggxWeight(n, v, l, h, m);
      if (!(w[0] + w[1] + w[2] > 0)) return [0, 0, 0];
      T = mul(T, w);
      d = l;
    } else {
      T = mul(T, albedoAt(hit));
      d = sampleCosine(n);
    }
    o = add(hit.p, mul(n, 1e-4));
    if (depth >= 3) {
      var q = Math.min(Math.max(T[0], T[1], T[2]), 0.95);
      if (random() >= q) return [0, 0, 0];
      T = div(T, q);
    }
  }
  return [0, 0, 0];
}`;

Course.lesson({
  id: 'microfacets',
  num: 14,
  part: 'The physics of light',
  title: 'Microfacets: metals, plastic and everything glossy',
  minutes: 65,
  summary: 'Zoom into a surface until it is a field of tiny mirrors. Count them (D), let them hide each other (G), add Fresnel (F), and you have the Cook–Torrance BRDF that every film and game engine uses.',
  goals: [
    'explain why rough surfaces have broad dim highlights and smooth ones sharp bright highlights',
    'write the [[ggx|GGX]] distribution D, the Smith term G and Schlick\'s Fresnel F, and combine them into the [[cook-torrance|Cook–Torrance]] [[brdf]]',
    'tell metals from [[dielectric|dielectrics]] by their [[f0|F0]], and use the base colour / roughness / metallic workflow',
  ],
  blocks: [
    { type: 'h', text: 'Up close, everything is a mirror' },
    { type: 'text', html: `<p>So far your path tracer knows two kinds of surface. A <b>matte</b> one scatters light evenly in all directions (f = albedo / π). A <b>perfect mirror</b> sends each ray in exactly one direction. Look around you: almost nothing is either. A spoon, a phone, a varnished table, a car, a plastic cup: they all have a <b>highlight</b>, a blurry reflection of the light that is sharp on some objects and soft on others.</p>
<p>The trick that explains all of them: zoom into any surface far enough and it stops being smooth. It becomes a landscape of tiny flat faces called [[microfacet|microfacets]], each a perfect little mirror, each tilted a bit differently. A polished surface has almost all facets lying flat. A rough one has them tilted every which way. <b>Roughness is just the spread of facet tilts.</b></p>` },
    { type: 'widget', title: 'A surface under the microscope', caption: 'Parallel light rays (orange) arrive from the left. Each one reflects off whatever facet it hits, exactly like a mirror. Drag the roughness slider and watch the reflected rays fan out. Right: where 2,500 such rays end up; that shape is called the lobe. Violet rays hit a second facet before escaping.', setup(el, api) {
      const st = { rough: 0.35, inc: 40, seed: 11 };
      const N = 240, X0 = -1, DX = 0.0125, WIN = [0.375, 0.625];
      let base = [], surf = [], stats = null;
      function newBase() {
        const R = L13.rng(st.seed), g = [];
        for (let i = 0; i <= N + 4; i++) g.push(Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R()));
        const s = [];
        for (let i = 0; i <= N; i++) s.push((g[i] + 2 * g[i + 1] + 3 * g[i + 2] + 2 * g[i + 3] + g[i + 4]) / 9);
        let m2 = 0;
        for (let i = 0; i < N; i++) m2 += (s[i + 1] - s[i]) * (s[i + 1] - s[i]);
        const k = 1 / Math.sqrt(m2 / N);
        base = s.map(v => v * k);
      }
      function build() { surf = base.map((b, i) => [X0 + i * DX, b * st.rough * 0.6 * DX]); }
      function hitSeg(o, d) {
        let bt = Infinity, bi = -1;
        for (let i = 0; i < N; i++) {
          const ax = surf[i][0], ay = surf[i][1], ex = surf[i + 1][0] - ax, ey = surf[i + 1][1] - ay;
          const den = d[0] * ey - d[1] * ex;
          if (Math.abs(den) < 1e-14) continue;
          const wx = ax - o[0], wy = ay - o[1];
          const t = (wx * ey - wy * ex) / den, s = (wx * d[1] - wy * d[0]) / den;
          if (t > 1e-9 && s >= 0 && s <= 1 && t < bt) { bt = t; bi = i; }
        }
        return bi < 0 ? null : { t: bt, i: bi };
      }
      function shoot(x0) {
        const th = st.inc * Math.PI / 180, d0 = [Math.sin(th), -Math.cos(th)];
        let o = [x0 - d0[0] * 3, -d0[1] * 3], d = d0;
        const pts = [o];
        let bounces = 0;
        for (let k = 0; k < 8; k++) {
          const hh = hitSeg(o, d);
          if (!hh) return { pts, d, bounces, escaped: d[1] > 0 && bounces > 0 };
          const p = [o[0] + d[0] * hh.t, o[1] + d[1] * hh.t];
          const ex = surf[hh.i + 1][0] - surf[hh.i][0], ey = surf[hh.i + 1][1] - surf[hh.i][1], len = Math.hypot(ex, ey);
          const n = [-ey / len, ex / len], dn = d[0] * n[0] + d[1] * n[1];
          d = [d[0] - 2 * dn * n[0], d[1] - 2 * dn * n[1]];
          o = [p[0] + n[0] * 1e-9, p[1] + n[1] * 1e-9];
          pts.push(p); bounces++;
        }
        return { pts, d, bounces, escaped: false };
      }
      function simulate() {
        const R = L13.rng(99), bins = 36, single = new Array(bins).fill(0), multi = new Array(bins).fill(0);
        let n1 = 0, n2 = 0, lost = 0, sum = 0, sum2 = 0;
        const M = 2500;
        for (let k = 0; k < M; k++) {
          const r = shoot(0.2 + 0.6 * R());
          if (!r.escaped) { lost++; continue; }
          const ang = Math.atan2(r.d[0], r.d[1]) * 180 / Math.PI;
          const b = Math.min(bins - 1, Math.max(0, Math.floor((ang + 90) / 180 * bins)));
          if (r.bounces === 1) { single[b]++; n1++; } else { multi[b]++; n2++; }
          sum += ang; sum2 += ang * ang;
        }
        const ne = n1 + n2, mean = ne ? sum / ne : 0;
        stats = { single, multi, n1, n2, lost, M, mean, sd: ne ? Math.sqrt(Math.max(0, sum2 / ne - mean * mean)) : 0 };
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), lineC = api.css('--line');
        const PW = W * 0.6, sc = PW / (WIN[1] - WIN[0]), baseY = H * 0.68;
        const S = p => [(p[0] - WIN[0]) * sc, baseY - p[1] * sc];
        g.save(); g.beginPath(); g.rect(0, 0, PW, H); g.clip();
        g.beginPath();
        surf.forEach((p, i) => { const q = S(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
        g.lineTo(S(surf[N])[0], H); g.lineTo(S(surf[0])[0], H); g.closePath();
        g.fillStyle = lineC; g.fill();
        g.beginPath();
        surf.forEach((p, i) => { const q = S(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
        g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
        for (let i = 0; i < N; i++) {
          const a = surf[i], b = surf[i + 1];
          if (b[0] < WIN[0] || a[0] > WIN[1]) continue;
          const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey), m = S([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          api.line(g, m, [m[0] - ey / len * 14, m[1] - ex / len * 14], nrm, 1.2);
        }
        for (let k = 0; k < 15; k++) {
          const r = shoot(0.41 + 0.18 * k / 14);
          if (r.pts.length < 2) continue;
          const first = S(r.pts[1]);
          const th = st.inc * Math.PI / 180;
          api.line(g, [first[0] - Math.sin(th) * 900, first[1] - Math.cos(th) * 900], first, ray, 1.3);
          for (let j = 1; j < r.pts.length - 1; j++) api.line(g, S(r.pts[j]), S(r.pts[j + 1]), vio, 1.6);
          const last = S(r.pts[r.pts.length - 1]);
          api.line(g, last, [last[0] + r.d[0] * 900, last[1] - r.d[1] * 900], r.bounces > 1 ? vio : ray, 1.6);
        }
        g.restore();
        api.line(g, [PW, 8], [PW, H - 8], lineC, 1);
        api.text(g, 'magnified surface', 10, 14, mute, 'left', 12);
        const cx = PW + (W - PW) / 2, cy = H * 0.84, R = Math.min((W - PW) / 2 - 12, H * 0.66);
        g.beginPath(); g.arc(cx, cy, R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        api.line(g, [cx - R, cy], [cx + R, cy], mute, 1.5);
        api.line(g, [cx, cy], [cx, cy - R], nrm, 1, [3, 4]);
        const th = st.inc * Math.PI / 180;
        api.line(g, [cx, cy], [cx + Math.sin(th) * R, cy - Math.cos(th) * R], mute, 1, [6, 4]);
        if (stats) {
          const tot = stats.single.map((v, i) => v + stats.multi[i]);
          const mx = Math.max(1, ...tot);
          const poly = (arr, fill, stroke) => {
            g.beginPath(); g.moveTo(cx, cy);
            arr.forEach((v, i) => { const a = (-90 + (i + 0.5) * 5) * Math.PI / 180, r = R * v / mx; g.lineTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); });
            g.closePath();
            if (fill) { g.fillStyle = fill; g.fill(); }
            if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); }
          };
          g.globalAlpha = 0.45; poly(stats.single, ray, null); g.globalAlpha = 1;
          poly(stats.single, null, ray);
          if (stats.n2) poly(tot, null, vio);
        }
        api.text(g, 'where the light goes', cx, cy + 14, mute, 'center', 12);
        api.text(g, 'mirror direction', cx + Math.sin(th) * R * 0.7 + 6, cy - Math.cos(th) * R * 0.7 - 10, mute, 'left', 11);
      }, { height: 340 });
      const ro = api.readout(el);
      function update() {
        build(); simulate(); f.redraw();
        const s = stats, ne = s.n1 + s.n2;
        ro.innerHTML = `${s.M} rays: <b>${(100 * s.n1 / s.M).toFixed(1)}%</b> escape after one reflection, <b style="color:var(--vio)">${(100 * s.n2 / s.M).toFixed(1)}%</b> need 2 or more facets, ${(100 * s.lost / s.M).toFixed(1)}% get trapped.<br>Lobe: mean outgoing angle <b>${s.mean.toFixed(1)}°</b> (mirror would be ${st.inc}°), spread ±<b>${s.sd.toFixed(1)}°</b>${ne ? '' : ''}.`;
      }
      const c = api.controls(el);
      c.slider({ label: 'roughness (spread of facet slopes)', min: 0, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; update(); } });
      c.slider({ label: 'light angle from the normal', min: 0, max: 80, step: 1, value: st.inc, format: v => v + '°', onInput: v => { st.inc = v; update(); } });
      c.button({ label: 'New surface', onClick: () => { st.seed++; newBase(); update(); } });
      newBase(); update();
    } },
    { type: 'callout', kind: 'try', title: 'Three things to notice', html: `<p>1. At roughness 0 every ray leaves at the mirror angle: a single spike. 2. As roughness grows, the lobe widens and its peak drops: the same energy is spread over more directions. That is why a rough metal has a big, dim highlight and a polished one a small, blinding one. 3. Roughness 1, light from straight above: about one ray in five hits a second facet (violet) before escaping. Bumps hiding other bumps gets a name below (G).</p>` },
    { type: 'callout', kind: 'nerd', title: 'A fourth thing: the lobe leans', html: `<p>Roughness 0.6, light at 75°: the reflected rays lean toward the normal, well short of the mirror direction. The facets that face the light catch most of the rays, and they throw them upward. This widget counts <i>rays</i> (energy per direction). A camera measures [[radiance]], which also divides by how foreshortened the surface looks from that direction; the lobe widget further down shows that version, and its peak leans the other way.</p>` },
    { type: 'text', html: `<p>A real surface has billions of facets inside every [[pixel]], so we never trace them one by one. Instead we describe them <b>statistically</b>, with three functions. Together they make a [[brdf|BRDF]], the function f you already use in the rendering equation: "light arrives from one direction; how much of it leaves toward another?" Lessons 10 and 12 called the two directions ω<sub>i</sub> and ω<sub>o</sub>. Material formulas traditionally call them <b>l</b> (the unit vector toward the light) and <b>v</b> (toward the viewer), so here the BRDF is f(l, v).</p>
<ul><li><b>D</b>: how many facets point the right way to reflect l into v.</li><li><b>G</b>: how many of those are not hidden behind other bumps.</li><li><b>F</b>: how much light each facet reflects (the Fresnel effect).</li></ul>` },

    { type: 'h', text: 'Which facet sends the light into your eye?' },
    { type: 'text', html: `<p>Put a light on one side and your eye on the other. Each facet is a tiny mirror, so it sends the light in exactly one direction. Most facets send it somewhere else; only facets with one particular tilt send it into your eye. Find that tilt yourself.</p>` },
    { type: 'widget', title: 'Which facet connects the light and the eye?', caption: 'Drag the orange (light) and green (eye) handles. The blue bar is one facet and the blue arrow its normal. Tilt it with the slider until its reflection (violet) turns green: it lands in the eye.', setup(el, api) {
      const st = { tl: -50, tv: 20, tf: 0 };
      let geo = null;
      const rad = d => d * Math.PI / 180;
      const outAng = () => 2 * st.tf - st.tl;
      const lit = () => Math.abs(st.tl - st.tf) < 90 && Math.abs(outAng()) < 90;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok');
        const C = [W / 2, H * 0.86], R = Math.min(W * 0.42, H * 0.74);
        geo = { C, R };
        const dir = t => [Math.sin(rad(t)), -Math.cos(rad(t))];
        const P = (t, k) => [C[0] + dir(t)[0] * R * k, C[1] + dir(t)[1] * R * k];
        api.line(g, [C[0] - R * 1.1, C[1]], [C[0] + R * 1.1, C[1]], mute, 2);
        g.beginPath(); g.arc(C[0], C[1], R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        api.line(g, C, P(0, 0.3), mute, 1, [4, 4]);
        const fd = dir(st.tf), half = Math.min(34, R * 0.16), fl = [-fd[1] * half, fd[0] * half];
        g.lineCap = 'round'; api.line(g, [C[0] - fl[0], C[1] - fl[1]], [C[0] + fl[0], C[1] + fl[1]], nrm, 7); g.lineCap = 'butt';
        api.arrow(g, C, P(st.tf, 0.32), nrm, 2);
        api.arrow(g, P(st.tl, 1), C, ray, 2.5);
        api.line(g, C, P(st.tv, 1), ok, 1.5, [6, 4]);
        if (lit()) api.arrow(g, C, P(outAng(), 0.9), Math.abs(outAng() - st.tv) < 1 ? ok : vio, 2.5);
        api.knob(g, P(st.tl, 1), ray); api.knob(g, P(st.tv, 1), ok);
        api.text(g, 'light', P(st.tl, 1)[0], P(st.tl, 1)[1] - 16, ray, 'center', 12);
        api.text(g, 'eye', P(st.tv, 1)[0], P(st.tv, 1)[1] - 16, ok, 'center', 12);
      }, { height: 320 });
      const lim = t => Math.round(Math.max(-88, Math.min(88, t)));
      api.drag(f, () => {
        if (!geo) return [];
        const { C, R } = geo;
        const P = t => [C[0] + Math.sin(rad(t)) * R, C[1] - Math.cos(rad(t)) * R];
        const mk = key => ({ x: P(st[key])[0], y: P(st[key])[1], set(x, y) { st[key] = lim(Math.atan2(x - C[0], C[1] - y) * 180 / Math.PI); upd(); } });
        return [mk('tl'), mk('tv')];
      });
      const ro = api.readout(el);
      const v2 = a => [Math.sin(rad(a)), Math.cos(rad(a))];
      const fmt = p => '(' + p.map(x => x.toFixed(2)).join(', ') + ')';
      function upd() {
        const out = outAng(), miss = Math.abs(out - st.tv), mid = (st.tl + st.tv) / 2;
        const l = v2(st.tl), v = v2(st.tv), s = [l[0] + v[0], l[1] + v[1]], len = Math.hypot(s[0], s[1]), h = [s[0] / len, s[1] / len];
        let txt = `light at <b>${st.tl}°</b>, eye at <b>${st.tv}°</b>, facet tilted <b>${st.tf}°</b> → `;
        txt += lit() ? `the reflection leaves at <b>${out}°</b>` + (miss < 1 ? ' <b style="color:var(--ok)">and reaches the eye</b>' : `, ${miss}° away from the eye`) : 'the facet cannot reflect this light upward';
        txt += `<br>halfway between light and eye: (${st.tl}° + ${st.tv}°) / 2 = <b>${mid.toFixed(1)}°</b>`;
        txt += `<br>as vectors: l = ${fmt(l)}, v = ${fmt(v)}, l + v = ${fmt(s)}, length ${len.toFixed(3)}; divide by the length → <b>${fmt(h)}</b>, an arrow at ${L13.deg(Math.atan2(h[0], h[1])).toFixed(1)}°`;
        ro.innerHTML = txt;
        f.redraw();
      }
      const c = api.controls(el);
      const tilt = c.slider({ label: 'facet tilt', min: -70, max: 70, step: 1, value: st.tf, format: v => v + '°', onInput: v => { st.tf = v; upd(); } });
      c.button({ label: 'Put the facet halfway', onClick: () => { st.tf = Math.round((st.tl + st.tv) / 2); if (tilt && tilt.set) tilt.set(st.tf); upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Move the light and the eye anywhere, then tilt the facet until the reflection turns green. Every time, the right tilt is the average of the two angles: the facet normal points exactly halfway between the light and the eye. The last readout line computes the same halfway direction with vectors.</p>' },
    { type: 'text', html: `<p>That halfway direction is the [[half vector]] h, the same arrow that drove the Blinn–Phong highlight in <a href="?lesson=shading">lesson 7</a>. With vectors you get it without any angles: add the unit vector toward the light and the unit vector toward the eye, then normalize (divide by the length). The sum of two equally long arrows points exactly between them.</p>` },
    { type: 'math', formula: `h = <span class="hl">normalize(l + v)</span>`, legend: [
      ['l', 'unit vector from the surface point toward the light'],
      ['v', 'unit vector from the surface point toward the viewer (the camera)'],
      ['h', 'the half vector: the facet normal that mirrors l into v'],
    ], caption: 'Light at −50°, eye at 20°: l + v = (−0.42, 1.58), length 1.64, h = (−0.26, 0.97), an arrow at −15°, the average of the two angles.' },

    { type: 'h', text: 'Counting facets: D' },
    { type: 'text', html: `<p>For one light and one eye, only facets tilted along h matter. So the next question is: <i>how much</i> of the surface is made of facets with that tilt? Pick thousands of random spots on a rough surface, look straight down at each one, and note which way the facet under it points.</p>` },
    { type: 'widget', title: 'Count the facets by tilt', caption: 'Top: a few of the sampled facets, drawn with their real tilts. Bottom: every facet normal as one dot, seen from straight above. A dot in the centre is a flat facet; the rings mark tilts of 15°, 30°, 45°, 60° and 75°. Where the dots are dense, many facets point that way.', setup(el, api) {
      const st = { rough: 0.4, sq: true };
      const M = 4000, U = [], RNG = L13.rng(21);
      for (let i = 0; i < M; i++) U.push([RNG(), RNG()]);
      let H3 = [], alpha = 0.16;
      const rad = d => d * Math.PI / 180;
      function sample() {
        alpha = Math.max(st.sq ? st.rough * st.rough : st.rough, 1e-3);
        H3 = U.map(u => L13.sampleH(alpha, u[0], u[1]));
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), nrm = api.css('--nrm'), vio = api.css('--vio'), ink = api.css('--ink');
        const n = Math.max(8, Math.min(40, Math.floor(W / 16))), sw = W / n, sy = 34, hl = sw * 0.42;
        api.line(g, [0, sy + 14], [W, sy + 14], lineC, 1);
        for (let i = 0; i < n; i++) {
          const h = H3[i], a = Math.atan2(h[0], h[1]), cx = (i + 0.5) * sw;
          api.line(g, [cx - Math.cos(a) * hl, sy - Math.sin(a) * hl], [cx + Math.cos(a) * hl, sy + Math.sin(a) * hl], ink, 2);
        }
        api.text(g, 'a few of the facets, side view', 6, 10, mute, 'left', 11);
        const top = sy + 30, Rm = Math.min(W * 0.46, (H - top - 10) / 2), cx = W / 2, cy = top + Rm;
        for (const t of [15, 30, 45, 60, 75, 90]) { g.beginPath(); g.arc(cx, cy, Rm * Math.sin(rad(t)), 0, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke(); }
        g.fillStyle = vio; g.globalAlpha = 0.55;
        for (const h of H3) g.fillRect(cx + h[0] * Rm - 1, cy + h[2] * Rm - 1, 2, 2);
        g.globalAlpha = 1;
        for (const t of [30, 60]) api.text(g, t + '°', cx + Rm * Math.sin(rad(t)) + 3, cy - 6, mute, 'left', 10);
        api.circle(g, [cx, cy], 3, null, nrm);
      }, { height: 380 });
      const ro = api.readout(el);
      function upd() {
        sample();
        const tilts = H3.map(h => L13.deg(Math.acos(Math.min(1, h[1])))).sort((a, b) => a - b);
        const med = tilts[Math.floor(M / 2)], lt5 = tilts.filter(t => t < 5).length, gt45 = tilts.filter(t => t > 45).length;
        const r0 = 0.05, near0 = H3.filter(h => h[0] * h[0] + h[2] * h[2] < r0 * r0).length;
        ro.innerHTML = `roughness ${st.rough.toFixed(2)} → α = <b>${alpha.toFixed(4)}</b> · ${M.toLocaleString()} facets<br>half of them are tilted less than <b>${med.toFixed(1)}°</b> · flatter than 5°: <b>${(100 * lt5 / M).toFixed(1)}%</b> · steeper than 45°: ${(100 * gt45 / M).toFixed(1)}%<br>dot density in the small central disc (radius ${r0}): ${near0} dots / (${M} · π · ${r0}²) = <b>${(near0 / (M * Math.PI * r0 * r0)).toFixed(2)}</b>`;
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: '[[roughness]]', min: 0.02, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.select({ label: 'the slider sets', value: 'sq', options: [['sq', 'α = roughness² (the convention)'], ['lin', 'α = roughness']], onChange: v => { st.sq = v === 'sq'; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Slide roughness from 0.02 to 1. At the bottom the dots sit in a tight pile in the centre: almost every facet is flat, the surface is a mirror. At the top they fill the whole disc. Then switch the slider to <b>α = roughness</b> and set it to 0.25: half the facets are already tilted more than 14° (with the square: 3.6°), so the mirror-like end of the slider flashes past. Squaring stretches that end, which is where the eye notices small changes most. That is why nearly every engine uses α = roughness² (a convention from Disney, 2012).</p>' },
    { type: 'text', html: `<p>The dot density in that picture has a name: the [[normal distribution function]] D(h). Where the dots are crowded, D is large; where they are sparse, D is small. For a mirror all dots are in the centre and D is an infinitely thin spike at h = n. For a rough surface it is a wide hill.</p>
<p>You do not need to sample dots to know D: there is a formula. The one almost everyone uses today is [[ggx|GGX]], also known as Trowbridge–Reitz. Its single parameter is the width α you just played with:</p>` },
    { type: 'math', formula: `D(h) = <span class="hl">α²</span> / ( π · ( (n·h)² · (<span class="hl">α²</span> − 1) + 1 )² )

α = <span class="hb">roughness²</span>`, legend: [
      ['n', 'the surface normal (the "macro" normal of the smooth surface you model)'],
      ['n·h', 'cosine of the angle between the normal and the half vector: 1 when h = n'],
      ['α', 'alpha, the width of the distribution; 0 = mirror, 1 = very rough'],
      ['roughness', 'the slider artists use; squaring it makes equal slider steps look like equal visual steps'],
      ['D(h)', 'facet density in direction h, per steradian. Can be huge: at h = n it equals 1/(π α²)'],
    ], caption: 'Plug in n·h = 1 and the bracket becomes α², so D = α² / (π α⁴) = 1/(π α²). Roughness 0.4 gives α = 0.16 and D ≈ 12.4 at the exact centre. The small disc you counted gives about 10.5: a little less, because the dots already thin out toward its edge. Halve α and the peak gets 4 times taller.' },
    { type: 'widget', title: 'D for your light and eye', caption: 'Left: drag the orange (light) and green (eye) handles. The violet arrow is the half vector h, and the little violet bar is the facet that would reflect the light into your eye. Right: D for that facet tilt, on a logarithmic scale. Grey curves are other roughness values for comparison.', setup(el, api) {
      const st = { tl: -45, tv: 20, rough: 0.4 };
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), lineC = api.css('--line');
        const stack = W < 560;
        const A = stack ? { x: 0, y: 0, w: W, h: H * 0.5 } : { x: 0, y: 0, w: W * 0.45, h: H };
        const B = stack ? { x: 0, y: H * 0.5, w: W, h: H * 0.5 } : { x: W * 0.45, y: 0, w: W * 0.55, h: H };
        const C = [A.x + A.w / 2, A.y + A.h * 0.86], R = Math.min(A.w * 0.42, A.h * 0.72);
        geo = { C, R };
        api.line(g, [C[0] - R * 1.1, C[1]], [C[0] + R * 1.1, C[1]], mute, 2);
        g.beginPath(); g.arc(C[0], C[1], R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        const dir = t => [Math.sin(t * Math.PI / 180), -Math.cos(t * Math.PI / 180)];
        const P = t => [C[0] + dir(t)[0] * R, C[1] + dir(t)[1] * R];
        api.arrow(g, C, [C[0], C[1] - R * 0.55], nrm, 2); api.text(g, 'n', C[0] + 8, C[1] - R * 0.55, nrm, 'left');
        const th = (st.tl + st.tv) / 2;
        const hd = dir(th);
        const fl = [-hd[1] * 26, hd[0] * 26];
        g.lineCap = 'round'; api.line(g, [C[0] - fl[0], C[1] - fl[1]], [C[0] + fl[0], C[1] + fl[1]], vio, 6); g.lineCap = 'butt';
        api.arrow(g, C, P(st.tl), ray, 2.5); api.arrow(g, C, P(st.tv), ok, 2.5);
        api.arrow(g, C, [C[0] + hd[0] * R * 0.75, C[1] + hd[1] * R * 0.75], vio, 2.5);
        api.knob(g, P(st.tl), ray); api.knob(g, P(st.tv), ok);
        api.text(g, 'l (light)', P(st.tl)[0], P(st.tl)[1] - 16, ray, 'center', 12);
        api.text(g, 'v (eye)', P(st.tv)[0], P(st.tv)[1] - 16, ok, 'center', 12);
        api.text(g, 'h', C[0] + hd[0] * R * 0.75 + 10, C[1] + hd[1] * R * 0.75, vio, 'left', 13, 700);
        const px = B.x + 46, pw = B.w - 60, py = B.y + 16, ph = B.h - 44;
        const ymin = -3, ymax = 6.5;
        const X = d => px + d / 90 * pw, Y = lg => py + (ymax - Math.max(ymin, Math.min(ymax, lg))) / (ymax - ymin) * ph;
        for (let k = -3; k <= 6; k += 1) { api.line(g, [px, Y(k)], [px + pw, Y(k)], lineC, 1); if (k % 3 === 0) api.text(g, '1e' + k, px - 6, Y(k), mute, 'right', 11); }
        for (let d = 0; d <= 90; d += 30) api.text(g, d + '°', X(d), py + ph + 12, mute, 'center', 11);
        api.text(g, 'angle between n and h', px + pw, py + ph + 26, mute, 'right', 11);
        const curve = (r, color, w) => {
          const a = Math.max(r * r, 1e-4);
          g.beginPath();
          for (let i = 0; i <= 180; i++) { const d = i / 2, y = Y(Math.log10(L13.D(Math.cos(d * Math.PI / 180), a))); i ? g.lineTo(X(d), y) : g.moveTo(X(d), y); }
          g.strokeStyle = color; g.lineWidth = w; g.stroke();
        };
        [0.1, 0.25, 0.5, 1].forEach(r => { curve(r, lineC, 1.5); });
        [0.1, 0.25, 0.5, 1].forEach(r => { const a = r * r; api.text(g, String(r), X(3), Y(Math.log10(L13.D(Math.cos(3 * Math.PI / 180), a))) - 8, mute, 'left', 10); });
        curve(st.rough, vio, 2.5);
        const ath = Math.abs(th), a = Math.max(st.rough * st.rough, 1e-4), Dv = L13.D(Math.cos(ath * Math.PI / 180), a);
        api.line(g, [X(ath), py], [X(ath), py + ph], vio, 1, [4, 4]);
        api.circle(g, [X(ath), Y(Math.log10(Dv))], 5, null, vio);
      }, { height: 360 });
      const lim = t => Math.max(-88, Math.min(88, t));
      api.drag(f, () => {
        if (!geo) return [];
        const { C, R } = geo;
        const P = t => [C[0] + Math.sin(t * Math.PI / 180) * R, C[1] - Math.cos(t * Math.PI / 180) * R];
        const mk = key => ({ x: P(st[key])[0], y: P(st[key])[1], set(x, y) { st[key] = lim(Math.atan2(x - C[0], C[1] - y) * 180 / Math.PI); upd(); } });
        return [mk('tl'), mk('tv')];
      });
      const ro = api.readout(el);
      function upd() {
        const a = Math.max(st.rough * st.rough, 1e-4), th = Math.abs((st.tl + st.tv) / 2), c = Math.cos(th * Math.PI / 180);
        const t5 = Math.pow(Math.tan(5 * Math.PI / 180), 2);
        ro.innerHTML = `roughness ${st.rough.toFixed(2)} → α = <b>${a.toFixed(4)}</b> · angle n↔h = <b>${th.toFixed(1)}°</b> · n·h = ${c.toFixed(4)}<br>D(h) = <b>${L13.D(c, a).toPrecision(4)}</b> · peak D(n) = 1/(πα²) = ${(1 / (Math.PI * a * a)).toPrecision(4)} · facets tilted less than 5°: <b>${(100 * t5 / (t5 + a * a)).toFixed(1)}%</b>`;
        f.redraw();
      }
      api.controls(el).slider({ label: '[[roughness]]', min: 0.02, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'intuition', title: 'Why D can be 50,000', html: `<p>D is a <b>density</b> (facets per steradian), not a probability, so it can be far larger than 1 (about 51,000 at roughness 0.05). A near-mirror packs all its facets into a tiny cone of directions around n; a tiny cone has a tiny solid angle, so the density inside it is enormous. What is fixed is the total: the facets' areas, projected onto the surface, must add up to exactly the surface's own area. The widget below shows that rule on a slice of surface.</p>` },
    { type: 'widget', title: 'Projected facets cover the surface', caption: 'A slice of rough surface made of 48 facets. Under it, each facet\'s shadow straight down onto the flat line, in alternating colours. Make the surface rougher: the facets get steeper and longer, but their shadows still tile the line exactly, with no gaps and no overlaps.', setup(el, api) {
      const N = 48, st = { rough: 0.5, seed: 3 };
      let base = L13.profile(st.seed, N);
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
        const x0 = 14, w = W - 28, dx = w / N, midY = H * 0.42, by = H * 0.8;
        const pts = base.map((b, i) => [x0 + i * dx, midY - b * st.rough * 1.2 * dx]);
        for (let i = 0; i < N; i++) {
          const a = pts[i], b = pts[i + 1], col = i % 2 ? ray : nrm;
          g.globalAlpha = 0.18; g.fillStyle = col; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(b[0], by); g.lineTo(a[0], by); g.closePath(); g.fill(); g.globalAlpha = 1;
          api.line(g, a, b, col, 2.5);
          api.line(g, [a[0], by], [b[0], by], col, 6);
        }
        api.text(g, 'facets', x0, 14, mute, 'left', 11);
        api.text(g, 'their shadows on the flat surface', x0, by + 18, mute, 'left', 11);
        api.line(g, [x0, by + 30], [x0 + w, by + 30], ink, 1);
      }, { height: 300 });
      const ro = api.readout(el);
      function upd() {
        let len = 0, proj = 0, steep = 0;
        for (let i = 0; i < N; i++) {
          const dy = (base[i + 1] - base[i]) * st.rough * 1.2, l = Math.hypot(1, dy), cos = 1 / l;
          len += l; proj += l * cos; steep = Math.max(steep, Math.atan(Math.abs(dy)) * 180 / Math.PI);
        }
        ro.innerHTML = `steepest facet: ${steep.toFixed(0)}° · total facet length = <b>${(len / N).toFixed(3)}</b> × the width · sum of (facet length × cos tilt) = <b>${(proj / N).toFixed(3)}</b> × the width`;
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: '[[roughness]]', min: 0, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.button({ label: 'New surface', onClick: () => { st.seed++; base = L13.profile(st.seed, N); upd(); } });
      upd();
    } },
    { type: 'text', html: `<figure class="tfig" data-fig="facet-shadow"><svg viewBox="4 26 212 156" role="img" aria-label="One facet of length L tilted by angle theta above a flat surface; its shadow straight down has length L cos theta, and its normal h is tilted by the same theta from the surface normal n.">
<line x1="14" y1="150" x2="206" y2="150" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="28" y1="150" x2="150.87" y2="150" stroke="var(--vio)" stroke-width="3.5"/>
<line x1="150.87" y1="63.96" x2="150.87" y2="150" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3"/>
<line x1="28" y1="150" x2="150.87" y2="63.96" stroke="var(--ink)" stroke-width="2"/>
<path d="M54 150A26 26 0 0 0 49.3 135.09" fill="none" stroke="var(--mute)" stroke-width="1"/>
<text x="62" y="139" text-anchor="middle" dominant-baseline="central">θ</text>
<line x1="89.44" y1="106.98" x2="89.44" y2="55.98" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<path d="M89.44 48.98L85.94 55.98H92.94Z" fill="var(--mute)"/>
<line x1="89.44" y1="106.98" x2="60.19" y2="65.2" stroke="var(--nrm)" stroke-width="2"/>
<path d="M56.17 59.47L63.05 63.19L57.32 67.21Z" fill="var(--nrm)"/>
<path d="M89.44 82.98A24 24 0 0 0 75.67 87.32" fill="none" stroke="var(--mute)" stroke-width="1"/>
<text x="79" y="73" text-anchor="middle" dominant-baseline="central">θ</text>
<text x="89.44" y="42" text-anchor="middle">n</text>
<text x="50" y="57" text-anchor="end">h</text>
<text x="99" y="121">L</text>
<text class="strong" x="89.44" y="168" text-anchor="middle">L cos θ</text>
</svg><figcaption>One facet of length L, tilted by θ. Its shadow straight down (violet) is L cos θ long. Its normal h leans away from the surface normal n by the same angle θ, so that cosine is n·h.</figcaption></figure>
<p>A tilted facet's shadow is its length times the cosine of its tilt, and for the facet normal h that cosine is n·h <span class="nw">(see <button type="button" class="figref" data-fig="facet-shadow">the figure</button>).</span> So "the shadows tile the surface" becomes "add up facet area × (n·h) over all tilts and get exactly 1". In 3D, adding up over all tilts is an integral over directions, which is what the next formula writes down.</p>` },
    { type: 'math', formula: `∫  D(h) · (n·h)  dω<sub>h</sub>  =  1
hemisphere`, legend: [
      ['∫ … dω<sub>h</sub>', 'add up over all facet directions h in the upper hemisphere (dω is a tiny patch of solid angle)'],
      ['D(h) dω<sub>h</sub>', 'facet area (per unit of surface area) whose normal lies in that patch'],
      ['n·h', 'projects that tilted facet area down onto the flat surface'],
      ['= 1', 'the projected facets exactly cover the surface: no gaps, no overlaps'],
    ], caption: 'This is the normalization rule for every microfacet distribution. Your first exercise checks it numerically.' },
    { type: 'callout', kind: 'history', title: 'Trowbridge, Reitz, and a rediscovery', html: `<p>The idea of a surface as tilted mirror facets comes from optics: Kenneth Torrance and Ephraim Sparrow (1967) used it to explain why rough surfaces reflect strongest <i>past</i> the mirror angle. T. S. Trowbridge and K. P. Reitz published this exact distribution in 1975, modelling facets as tiny ellipsoids. Jim Blinn showed it to graphics in 1977, but for 30 years renderers mostly used the Beckmann distribution instead, until Bruce Walter, Steve Marschner, Hongsong Li and Ken Torrance (2007) derived it again for rough glass and named it GGX. Measured materials turned out to have its long tails: the soft glow around a highlight on chrome or a car's paint.</p>` },
    { type: 'code', id: 'ggx-terms', title: 'Write D', canvas: [320, 180],
      task: `<p>Write <code>D_ggx(NoH, alpha)</code>: the GGX formula above, where <code>NoH</code> is n·h and <code>alpha</code> is α = roughness² (not roughness).</p>
<p>The code underneath plots D for four roughness values, like the widget above. The check integrates D(h)(n·h) over the hemisphere and expects exactly 1: the shadows-tile-the-surface rule.</p>`,
      starter: `// alpha = roughness * roughness
function D_ggx(NoH, alpha) {
  // TODO: alpha² / (π · ((n·h)² · (alpha² − 1) + 1)²)
  return 0;
}

// Plot D against the angle between n and h for a few roughness values.
const lines = [0.1, 0.25, 0.5, 1].map(r => ({
  label: 'roughness ' + r,
  points: Array.from({ length: 90 }, (_, i) => [i, D_ggx(Math.cos(i * PI / 180), r * r)]),
}));
chart({ lines, logy: true, ymin: 1e-3, ymax: 1e4, xlabel: 'angle between n and h (degrees)', ylabel: 'D (log scale)' });`,
      solution: `// alpha = roughness * roughness
function D_ggx(NoH, alpha) {
  const a2 = alpha * alpha;
  const d = NoH * NoH * (a2 - 1) + 1;   // equals a2 when NoH = 1
  return a2 / (PI * d * d);
}

// Plot D against the angle between n and h for a few roughness values.
const lines = [0.1, 0.25, 0.5, 1].map(r => ({
  label: 'roughness ' + r,
  points: Array.from({ length: 90 }, (_, i) => [i, D_ggx(Math.cos(i * PI / 180), r * r)]),
}));
chart({ lines, logy: true, ymin: 1e-3, ymax: 1e4, xlabel: 'angle between n and h (degrees)', ylabel: 'D (log scale)' });`,
      hints: [
        'Compute <code>a2 = alpha * alpha</code> first.',
        'The denominator is <code>PI * d * d</code> with <code>d = NoH * NoH * (a2 - 1) + 1</code>. At NoH = 1, d equals a2.',
        '<code>const a2 = alpha * alpha; const d = NoH * NoH * (a2 - 1) + 1; return a2 / (PI * d * d);</code>',
      ],
      slots: [
        { find: `  // TODO: alpha² / (π · ((n·h)² · (alpha² − 1) + 1)²)
  return 0;`, options: [
          'const a2 = alpha * alpha;\nconst d = NoH * NoH * (a2 - 1) + 1;\nreturn a2 / (PI * d * d);',
          'const a2 = alpha * alpha;\nconst d = NoH * NoH * (a2 - 1) + 1;\nreturn a2 / (PI * d);',
          'const a2 = alpha;\nconst d = NoH * NoH * (a2 - 1) + 1;\nreturn a2 / (PI * d * d);',
          'const a2 = alpha * alpha;\nconst d = NoH * (a2 - 1) + 1;\nreturn a2 / (PI * d * d);',
        ] },
      ],
      check: `expect(near(D_ggx(1, 0.5), 1 / (PI * 0.25), 1e-4), 'D_ggx(1, 0.5) = 1/(π·0.25) ≈ 1.2732: facing straight up, the peak is 1/(πα²)');
expect(near(D_ggx(Math.cos(PI / 6), 0.5), 0.415752, 1e-4), 'D_ggx(cos 30°, 0.5) ≈ 0.4158');
const integ = a => { let s = 0; const N = 6000; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * PI / 2; s += D_ggx(Math.cos(t), a) * Math.cos(t) * Math.sin(t); } return s * 2 * PI * (PI / 2) / N; };
const i1 = integ(0.3), i2 = integ(0.05);
expect(near(i1, 1, 0.01) && near(i2, 1, 0.01), 'D(h)(n·h) integrates to 1 over the hemisphere (got ' + i1.toFixed(4) + ' for α = 0.3 and ' + i2.toFixed(4) + ' for α = 0.05)');
expect(D_ggx(1, 0.1) > 4 * D_ggx(1, 0.2) * 0.99, 'Halving α makes the peak 4 times taller');`,
    },

    { type: 'h', text: 'Bumps hide bumps: the G term' },
    { type: 'text', html: `<p>D counts facets with the right tilt, but some of them are useless. Look at a rough surface from a low angle: the bumps in front block your view of the valleys behind them. Play with it first.</p>` },
    { type: 'widget', title: 'Bumps hide bumps', caption: 'A slice of rough surface seen by an eye far away in the direction of the green arrow. Green facets face the eye and are visible. Red facets face the eye too but sit behind a bump. Grey facets face away. Bottom: Smith\'s formula for the visible share of a GGX surface, with a dot at your angle.', setup(el, api) {
      const N = 120, st = { rough: 0.6, ang: 70, seed: 5 };
      let base = L13.profile(st.seed, N), res = null;
      const rad = d => d * Math.PI / 180;
      function analyse() {
        const dx = 1 / N, sc = st.rough * 1.2 * dx;
        const pts = base.map((b, i) => [i * dx, b * sc]);
        const v = [Math.sin(rad(st.ang)), Math.cos(rad(st.ang))];
        const facets = [];
        let facing = 0, hidden = 0;
        for (let i = 0; i < N; i++) {
          const a = pts[i], b = pts[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey);
          const m = [-ey / len, ex / len], mv = m[0] * v[0] + m[1] * v[1];
          let state = 'away';
          if (mv > 0) {
            const o = [(a[0] + b[0]) / 2 + m[0] * 1e-9, (a[1] + b[1]) / 2 + m[1] * 1e-9];
            let blocked = false;
            for (let j = 0; j < N && !blocked; j++) {
              if (j === i) continue;
              const p = pts[j], q = pts[j + 1], fx = q[0] - p[0], fy = q[1] - p[1];
              const den = v[0] * fy - v[1] * fx;
              if (Math.abs(den) < 1e-14) continue;
              const wx = p[0] - o[0], wy = p[1] - o[1];
              const t = (wx * fy - wy * fx) / den, s = (wx * v[1] - wy * v[0]) / den;
              if (t > 1e-9 && s >= 0 && s <= 1) blocked = true;
            }
            const w = mv * len;
            facing += w; if (blocked) hidden += w;
            state = blocked ? 'hidden' : 'seen';
          }
          facets.push({ a, b, state });
        }
        res = { facets, facing, hidden };
      }
      const G1 = (c, a) => L13.G1(c, a);
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        if (!res) return;
        const mute = api.css('--mute'), lineC = api.css('--line'), ok = api.css('--ok'), bad = api.css('--bad'), vio = api.css('--vio');
        const ph = H * 0.5, x0 = 10, w = W - 20, midY = ph * 0.62;
        const S = p => [x0 + p[0] * w, midY - p[1] * w];
        for (const fc of res.facets) api.line(g, S(fc.a), S(fc.b), fc.state === 'seen' ? ok : fc.state === 'hidden' ? bad : mute, 2.5);
        const v = [Math.sin(rad(st.ang)), Math.cos(rad(st.ang))];
        for (let k = 0; k < 5; k++) { const p = [x0 + w * (0.2 + 0.15 * k), midY]; api.arrow(g, p, [p[0] + v[0] * ph * 0.45, p[1] - v[1] * ph * 0.45], ok, 1.5); }
        api.text(g, 'toward the eye', x0, 12, mute, 'left', 11);
        const px = 44, pw = W - 60, py = ph + 22, pH = H - py - 26;
        const X = d => px + d / 90 * pw, Y = val => py + (1 - val) * pH;
        api.line(g, [px, Y(0)], [px + pw, Y(0)], mute, 1);
        api.line(g, [px, Y(1)], [px + pw, Y(1)], lineC, 1);
        api.text(g, '1', px - 6, Y(1), mute, 'right', 11); api.text(g, '0', px - 6, Y(0), mute, 'right', 11);
        for (let d = 0; d <= 90; d += 30) api.text(g, d + '°', X(d), Y(0) + 12, mute, 'center', 11);
        api.text(g, 'G₁ (visible share)', px + 4, py - 8, mute, 'left', 11);
        const a = Math.max(st.rough * st.rough, 1e-3);
        g.beginPath();
        for (let i = 0; i <= 178; i++) { const d = i / 2, y = Y(G1(Math.cos(rad(d)), a)); i ? g.lineTo(X(d), y) : g.moveTo(X(d), y); }
        g.strokeStyle = vio; g.lineWidth = 2.5; g.stroke();
        api.circle(g, [X(st.ang), Y(G1(Math.cos(rad(st.ang)), a))], 5, null, vio);
      }, { height: 380 });
      const ro = api.readout(el);
      function upd() {
        analyse();
        const a = Math.max(st.rough * st.rough, 1e-3), c = Math.cos(rad(st.ang)), a2 = a * a, sq = Math.sqrt(a2 + (1 - a2) * c * c);
        const shareSeen = res.facing > 0 ? 1 - res.hidden / res.facing : 1;
        ro.innerHTML = `eye ${st.ang}° from the normal · in the picture, of the facets that face the eye, <b>${(100 * shareSeen).toFixed(0)}%</b> are visible (weighted by how big they look)<br>Smith for GGX, α = ${a.toFixed(3)}, cos ${st.ang}° = ${c.toFixed(3)}: G₁ = 2·${c.toFixed(3)} / (${c.toFixed(3)} + √(${a2.toFixed(4)} + ${(1 - a2).toFixed(4)}·${(c * c).toFixed(3)})) = 2·${c.toFixed(3)} / (${c.toFixed(3)} + ${sq.toFixed(3)}) = <b>${G1(c, a).toFixed(3)}</b>`;
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: 'eye angle from the normal', min: 0, max: 88, step: 1, value: st.ang, format: v => v + '°', onInput: v => { st.ang = v; upd(); } });
      c.slider({ label: '[[roughness]]', min: 0.05, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.button({ label: 'New surface', onClick: () => { st.seed++; base = L13.profile(st.seed, N); upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Look straight down (0°): every facet that faces you is visible, nothing is red. Lower the eye toward 80°: red facets appear behind the bumps, and the curve drops. Make the surface smoother: the bumps flatten, fewer facets hide, and the curve stays near 1 until very low angles. The picture is a 2D slice, so its percentage follows the same trend as the formula without matching it digit for digit.</p>' },
    { type: 'text', html: `<p>Hidden from the eye is called <b>masking</b>. The light has the same problem: a facet in the shadow of a neighbouring bump never gets lit at all, which is called <b>shadowing</b>. The [[masking-shadowing]] term G is the share of facets that survive both. In the microscope widget at the top, the violet rays that hit a second facet are exactly this effect.</p>
<p>Bruce Smith (1967) worked out the shadowing of a random rough surface for radio waves. His method, applied to GGX, gives the curve in the widget:</p>` },
    { type: 'math', formula: `G<sub>1</sub>(x) = 2 (n·x) / ( (n·x) + √( α² + (1 − α²)(n·x)² ) )

G(l, v) = <span class="hl">G<sub>1</sub>(l)</span> · <span class="hb">G<sub>1</sub>(v)</span>`, legend: [
      ['x', 'a direction: the light l or the view v'],
      ['n·x', 'cosine of the angle between the normal and that direction; small at grazing angles'],
      ['G<sub>1</sub>(x)', 'fraction of facets visible from direction x (between 0 and 1)'],
      ['G<sub>1</sub>(l)', 'shadowing: facets the light can reach'],
      ['G<sub>1</sub>(v)', 'masking: facets the viewer can see'],
    ], caption: 'Looking straight down (n·x = 1) gives G₁ = 1. Toward the horizon (n·x → 0), G₁ → 0, faster for rough surfaces.' },
    { type: 'callout', kind: 'nerd', title: 'Separable or height-correlated?', html: `<p>Multiplying G₁(l)·G₁(v) assumes being hidden from the light and from the eye are independent. They are not: a facet deep in a valley tends to be hidden from both. The "height-correlated" Smith form G = 1 / (1 + Λ(l) + Λ(v)) is slightly more accurate (Eric Heitz, 2014, "Understanding the masking-shadowing function"), and many engines use it. The difference is a few percent at grazing angles; we use the simpler product here, as the demo renderer does.</p>` },
    { type: 'code', id: 'smith-g', title: 'Write G', canvas: [320, 180],
      task: `<p>Write two functions. Both take <code>alpha</code> = roughness².</p>
<ul><li><code>G1(NoX, alpha)</code>: Smith's formula above, where <code>NoX</code> is n·x.</li>
<li><code>G_smith(NoL, NoV, alpha)</code>: <code>G1</code> for the light times <code>G1</code> for the viewer.</li></ul>
<p>The code underneath plots G₁ against the angle for four roughness values, like the curve in the widget.</p>`,
      starter: `function G1(NoX, alpha) {
  // TODO: 2·(n·x) / ((n·x) + √(alpha² + (1 − alpha²)·(n·x)²))
  return 1;
}

function G_smith(NoL, NoV, alpha) {
  // TODO: light side times view side
  return 1;
}

const lines = [0.1, 0.25, 0.5, 1].map(r => ({
  label: 'roughness ' + r,
  points: Array.from({ length: 90 }, (_, i) => [i, G1(Math.cos(i * PI / 180), r * r)]),
}));
chart({ lines, ymin: 0, ymax: 1.05, xlabel: 'angle between n and x (degrees)', ylabel: 'G1' });`,
      solution: `function G1(NoX, alpha) {
  const a2 = alpha * alpha;
  return 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX));
}

function G_smith(NoL, NoV, alpha) {
  return G1(NoL, alpha) * G1(NoV, alpha);
}

const lines = [0.1, 0.25, 0.5, 1].map(r => ({
  label: 'roughness ' + r,
  points: Array.from({ length: 90 }, (_, i) => [i, G1(Math.cos(i * PI / 180), r * r)]),
}));
chart({ lines, ymin: 0, ymax: 1.05, xlabel: 'angle between n and x (degrees)', ylabel: 'G1' });`,
      hints: [
        'Compute <code>a2 = alpha * alpha</code>, then the square root <code>Math.sqrt(a2 + (1 - a2) * NoX * NoX)</code>.',
        'At NoX = 1 the square root is 1, so G1 = 2 / (1 + 1) = 1. Use that to test your formula.',
        '<code>G_smith</code> is one line: <code>return G1(NoL, alpha) * G1(NoV, alpha);</code>',
      ],
      slots: [
        { find: `  // TODO: 2·(n·x) / ((n·x) + √(alpha² + (1 − alpha²)·(n·x)²))
  return 1;`, options: [
          'const a2 = alpha * alpha;\nreturn 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX));',
          'const a2 = alpha * alpha;\nreturn NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX));',
          'const a2 = alpha * alpha;\nreturn 2 * NoX / (NoX + (a2 + (1 - a2) * NoX * NoX));',
          'const a2 = alpha * alpha;\nreturn 2 * NoX / (NoX + Math.sqrt(a2 + (1 + a2) * NoX * NoX));',
        ] },
        { find: `  // TODO: light side times view side
  return 1;`, options: [
          'return G1(NoL, alpha) * G1(NoV, alpha);',
          'return G1(NoL, alpha) + G1(NoV, alpha);',
          'return G1(NoL, alpha) * G1(NoL, alpha);',
          'return G1(NoL * NoV, alpha);',
        ] },
      ],
      check: `expect(near(G1(1, 0.7), 1, 1e-6), 'G1 = 1 when looking straight down: nothing can hide anything');
expect(near(G1(0.1, 1), 0.2 / 1.1, 1e-4), 'G1(0.1, 1) = 0.2 / 1.1 ≈ 0.1818: at grazing angles on a rough surface most facets are hidden');
expect(near(G1(0.3, 0.001), 1, 1e-3), 'a nearly smooth surface hides nothing: G1 ≈ 1');
expect(near(G_smith(0.5, 0.8, 0.4), G1(0.5, 0.4) * G1(0.8, 0.4), 1e-9) && G_smith(0.5, 0.8, 0.4) < 0.99, 'G_smith multiplies the light-side and view-side terms');`,
    },

    { type: 'h', text: 'Fresnel: why edges shine' },
    { type: 'text', html: `<figure class="tfig" data-fig="fresnel-angle"><svg viewBox="2 26 216 136" role="img" aria-label="A facet with normal h at minus 15 degrees, the light direction l at minus 50 degrees and the eye direction v at 20 degrees; both l and v are 35 degrees from h.">
<line x1="12" y1="150" x2="208" y2="150" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="110" y1="144" x2="110" y2="74" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<path d="M79.36 118.29A40 40 0 0 1 99.65 105.36A40 40 0 0 1 123.68 106.41" fill="none" stroke="var(--mute)" stroke-width="1"/>
<line x1="110" y1="144" x2="38.76" y2="84.22" stroke="var(--ray)" stroke-width="2"/>
<path d="M33.4 79.72L41.01 81.54L36.51 86.9Z" fill="var(--ray)"/>
<line x1="110" y1="144" x2="141.81" y2="56.61" stroke="var(--ok)" stroke-width="2"/>
<path d="M144.2 50.03L145.1 57.81L138.52 55.41Z" fill="var(--ok)"/>
<line x1="110" y1="144" x2="93.69" y2="83.15" stroke="var(--nrm)" stroke-width="2"/>
<path d="M91.88 76.39L97.07 82.24L90.31 84.06Z" fill="var(--nrm)"/>
<line x1="88.75" y1="149.69" x2="131.25" y2="138.31" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>
<text class="halo" x="83" y="101" text-anchor="middle" dominant-baseline="central">θ</text>
<text class="halo" x="115" y="94" text-anchor="middle" dominant-baseline="central">θ</text>
<text x="26" y="72" text-anchor="middle" dominant-baseline="central">l</text>
<text x="148" y="40" text-anchor="middle" dominant-baseline="central">v</text>
<text class="strong" x="88" y="65" text-anchor="middle" dominant-baseline="central">h</text>
<text x="110" y="66" text-anchor="middle" dominant-baseline="central">n</text>
</svg><figcaption>Light (l) at −50°, eye (v) at 20°: the facet that connects them has its normal h at −15°. Fresnel measures the angle from h, not from the surface normal n, and it is the same 35° on both sides.</figcaption></figure>
<p>The third term is an old friend from <a href="?lesson=glass">lesson 9</a>: the [[fresnel effect|Fresnel effect]]. A surface reflects little light head-on and more and more toward grazing angles, up to a perfect mirror at 90°. The reading at 0° is [[f0|F0]], which lesson 9 computed from the index of refraction (0.04 for glass). For a microfacet, the angle that matters is measured from the <i>facet</i> normal h, not from the surface normal n. Since h lies exactly halfway between the light and the eye, both are at the same angle θ from it <span class="nw">(see <button type="button" class="figref" data-fig="fresnel-angle">the figure</button>),</span> so cos θ = v·h (or l·h, the same number).</p>
<p>What is new here is metals. Pick a few materials below, and compare the non-metals with the metals.</p>` },
    { type: 'widget', title: 'Fresnel curves of real materials', caption: 'Pick a material. For non-metals the dashed line is the exact Fresnel equation and the solid line Schlick\'s approximation. For metals each colour channel has its own curve. The strip under the plot is the colour the reflection actually takes at each angle. Drag on the plot to read values.', setup(el, api) {
      const MATS = {
        water: { name: 'water', ior: 1.33 }, glass: { name: 'glass', ior: 1.5 }, diamond: { name: 'diamond', ior: 2.42 },
        gold: { name: 'gold', f0: [1.0, 0.78, 0.34] }, silver: { name: 'silver', f0: [0.97, 0.96, 0.91] },
        copper: { name: 'copper', f0: [0.95, 0.64, 0.54] }, aluminium: { name: 'aluminium', f0: [0.91, 0.92, 0.92] },
      };
      const st = { m: 'glass', th: 60 };
      let box = null;
      const f0Of = m => m.f0 || [0, 0, 0].map(() => Math.pow((m.ior - 1) / (m.ior + 1), 2));
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), ink = api.css('--ink');
        const px = 44, pw = W - 60, py = 14, ph = H - 80;
        box = { px, pw };
        const X = d => px + d / 90 * pw, Y = v => py + (1 - v) * ph;
        for (let k = 0; k <= 4; k++) { api.line(g, [px, Y(k / 4)], [px + pw, Y(k / 4)], lineC, 1); api.text(g, (k / 4).toFixed(2), px - 6, Y(k / 4), mute, 'right', 11); }
        for (let d = 0; d <= 90; d += 15) api.text(g, d + '°', X(d), py + ph + 12, mute, 'center', 11);
        const m = MATS[st.m], f0 = f0Of(m);
        const plot = (fn, color, w, dash) => { g.beginPath(); for (let i = 0; i <= 180; i++) { const d = i / 2, y = Y(fn(Math.cos(d * Math.PI / 180))); i ? g.lineTo(X(d), y) : g.moveTo(X(d), y); } g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
        if (m.ior) {
          plot(c => L13.fresnelExact(c, m.ior), ink, 1.5, [5, 4]);
          plot(c => L13.schlick(f0[0], c), ray, 2.5);
        } else {
          ['#e5484d', '#2f9e5b', '#3e63dd'].forEach((col, k) => plot(c => L13.schlick(f0[k], c), col, 2.5));
        }
        const sy = py + ph + 24;
        for (let i = 0; i < 90; i++) {
          const c = Math.cos((i + 0.5) * Math.PI / 180);
          g.fillStyle = L13.hex(f0.map(v => L13.schlick(v, c)));
          g.fillRect(X(i), sy, pw / 90 + 0.6, 22);
        }
        api.text(g, 'reflected colour', px, sy + 34, mute, 'left', 11);
        api.line(g, [X(st.th), py], [X(st.th), sy + 22], mute, 1, [4, 4]);
        const c = Math.cos(st.th * Math.PI / 180);
        api.knob(g, [X(st.th), Y(L13.schlick(f0[1], c))], ray);
      }, { height: 330 });
      const setTh = x => { if (!box) return; st.th = Math.max(0, Math.min(90, (x - box.px) / box.pw * 90)); upd(); };
      api.drag(f, () => [], { onEmpty: (x) => setTh(x) });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1)) return; const r = f.canvas.getBoundingClientRect(); setTh(e.clientX - r.left); });
      const ro = api.readout(el);
      function upd() {
        const m = MATS[st.m], f0 = f0Of(m), c = Math.cos(st.th * Math.PI / 180);
        const fs = f0.map(v => L13.schlick(v, c));
        let s = `θ = <b>${st.th.toFixed(1)}°</b> (cos θ = ${c.toFixed(3)}) · `;
        if (m.ior) s += `F0 = ((${m.ior} − 1)/(${m.ior} + 1))² = <b>${f0[0].toFixed(4)}</b> · Schlick F = <b>${fs[0].toFixed(4)}</b> · exact F = <b>${L13.fresnelExact(c, m.ior).toFixed(4)}</b>`;
        else s += `F0 = (${f0.map(v => v.toFixed(2)).join(', ')}) · F = (<b>${fs.map(v => v.toFixed(3)).join(', ')}</b>) <span style="display:inline-block;width:14px;height:14px;vertical-align:middle;border-radius:3px;background:${L13.hex(fs)}"></span>`;
        ro.innerHTML = s;
        f.redraw();
      }
      api.controls(el).select({ label: 'material', value: st.m, options: Object.keys(MATS).map(k => [k, MATS[k].name + (MATS[k].ior ? ' (index of refraction ' + MATS[k].ior + ')' : ' (metal)')]), onChange: v => { st.m = v; upd(); } });
      upd();
    } },
    { type: 'text', html: `<p>Two things stand out. Non-metals start low (2–17%) and colourless, and all three channels share one curve. Metals start high, and each colour channel starts at its own height: gold reflects red almost fully and blue only by a third. So a metal's colour is its F0. Toward 90° every curve still climbs to 1.</p>
<p>The solid curves are [[schlick's approximation]] (Christophe Schlick, 1994), the formula you coded as <code>schlick()</code> in lesson 9. The only change: F0 is now one number per colour channel.</p>` },
    { type: 'math', formula: `F(θ) ≈ <span class="hl">F0</span> + (1 − <span class="hl">F0</span>) · (1 − cos θ)<sup>5</sup>`, legend: [
      ['θ', 'angle between the light and the facet normal; for a microfacet, cos θ = v·h (= l·h)'],
      ['F0', 'reflectance head-on (θ = 0), per colour channel. For a non-metal, lesson 9\'s formula from the index of refraction (glass, 1.5: 0.04); for a metal, a measured colour from the table below'],
      ['(1 − cos θ)⁵', 'stays near 0 until about 60°, then shoots up to 1 at 90°'],
      ['F(θ)', 'the fraction of light the facet reflects; the rest is refracted into the material'],
    ], caption: 'Gold, red channel, at 60°: cos θ = 0.5, so F = 1.00 + 0 · 0.5⁵ = 1.00; blue channel: 0.34 + 0.66 · 0.03125 ≈ 0.36.' },
    { type: 'table', head: ['Material', 'F0 (linear RGB)', 'Kind'], rows: [
      ['Water', '0.02', '[[dielectric|Dielectric]] (index of refraction 1.33)'],
      ['Glass, most plastics', '0.04', 'Dielectric (index about 1.5)'],
      ['Diamond', '0.17', 'Dielectric (index 2.42)'],
      ['Gold', '(1.00, 0.78, 0.34)', '[[conductor|Metal]]'],
      ['Silver', '(0.97, 0.96, 0.91)', 'Metal'],
      ['Copper', '(0.95, 0.64, 0.54)', 'Metal'],
      ['Aluminium', '(0.91, 0.92, 0.92)', 'Metal'],
    ], caption: 'Real F0 values. Non-metals sit in a narrow band (2% to 17%, colourless). Metals reflect 50% to 100%, and the colour of a metal lives in its F0.' },
    { type: 'callout', kind: 'nerd', title: 'Why metals are coloured and glass is not', html: `<p>In a [[dielectric]], electrons are bound to atoms; light mostly passes through, and the small reflection is nearly the same for all wavelengths. In a [[conductor|metal]], free electrons respond to the light's electric field and re-radiate it almost entirely. How well they keep up depends on wavelength: gold's electrons absorb part of the blue and violet light instead of sending it back, so gold reflects yellow. Exact metal Fresnel needs two numbers per wavelength (an index of refraction and an absorption strength); Schlick with a coloured F0 is a good stand-in, slightly off near grazing angles.</p>` },
    { type: 'quiz', q: 'You view a black plastic ball. Its centre looks dark, its rim looks bright and greyish-white. Which term explains the rim?', options: [
      { text: 'D: there are more facets near the rim', why: 'D depends on the angle between n and h, not on where on the ball you look; it does not brighten all rims.' },
      { text: 'G: masking makes the rim brighter', why: 'Masking can only remove light (G ≤ 1); it darkens grazing angles.' },
      'F: Fresnel reflectance rises toward 1 at grazing angles, and the rim is seen at grazing angles',
      { text: 'The plastic is a metal at the rim', why: 'Material does not change across the ball; only the viewing angle does.' },
    ], answer: 2, explain: 'At the rim the surface turns away from you, so you see its facets at a grazing angle: cos θ approaches 0 and (1 − cos θ)⁵ approaches 1. A 4% reflector becomes nearly a mirror and shows the bright environment.' },

    { type: 'h', text: 'Cook–Torrance: putting D, G and F together' },
    { type: 'text', html: `<p>Now combine the three. The result is the [[cook-torrance|Cook–Torrance]] BRDF for the light that bounces off the facets (the [[specular]] part):</p>` },
    { type: 'math', formula: `f(l, v) = <span class="hl">D(h)</span> · <span class="hb">G(l, v)</span> · <span class="hv">F(v·h)</span>  /  ( 4 (n·l)(n·v) )`, legend: [
      ['D(h)', 'how many facets point along the half vector (the shape of the highlight)'],
      ['G(l, v)', 'how many of them are neither shadowed nor masked'],
      ['F(v·h)', 'how much each of those facets reflects (Fresnel, per colour channel)'],
      ['4 (n·l)(n·v)', 'bookkeeping: the 4 comes from mirrors doubling angles, the two cosines convert from single facets to a patch of the whole surface (both explained below)'],
      ['f(l, v)', 'the BRDF: plug it into the rendering equation like f = albedo / π before'],
    ] },
    { type: 'text', html: `<p>D, G and F are counts and fractions you have already met. The new piece is the 4. It comes from one geometric fact about mirrors, and you can see it before reading any derivation.</p>` },
    { type: 'widget', title: 'Tilt a facet, the reflection turns twice as far', caption: 'Light comes from the orange arrow. The blue fan is a bundle of facet normals spread around the centre tilt; the violet fan is where those facets send the light. Widen the facet fan and compare the two widths.', setup(el, api) {
      const st = { tl: -35, spread: 8, tilt: 0 };
      const rad = d => d * Math.PI / 180;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio');
        const C = [W / 2, H * 0.88], R = Math.min(W * 0.44, H * 0.78);
        const P = (t, k) => [C[0] + Math.sin(rad(t)) * R * k, C[1] - Math.cos(rad(t)) * R * k];
        api.line(g, [C[0] - R * 1.1, C[1]], [C[0] + R * 1.1, C[1]], mute, 2);
        g.beginPath(); g.arc(C[0], C[1], R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        api.arrow(g, P(st.tl, 1), C, ray, 2.5);
        const lo = st.tilt - st.spread, hi = st.tilt + st.spread;
        const fan = (a, b, k, col) => { a = Math.max(-89, Math.min(89, a)); b = Math.max(-89, Math.min(89, b)); g.beginPath(); g.moveTo(C[0], C[1]); for (let i = 0; i <= 40; i++) { const p = P(a + (b - a) * i / 40, k); g.lineTo(p[0], p[1]); } g.closePath(); g.globalAlpha = 0.25; g.fillStyle = col; g.fill(); g.globalAlpha = 1; api.line(g, C, P(a, k), col, 1.5); api.line(g, C, P(b, k), col, 1.5); };
        fan(2 * lo - st.tl, 2 * hi - st.tl, 0.95, vio);
        fan(lo, hi, 0.45, nrm);
        api.text(g, 'facet normals', P(st.tilt, 0.5)[0], P(st.tilt, 0.5)[1] - 12, nrm, 'center', 11);
        api.text(g, 'reflected light', P(2 * st.tilt - st.tl, 1)[0], P(2 * st.tilt - st.tl, 1)[1] - 14, vio, 'center', 11);
      }, { height: 300 });
      const ro = api.readout(el);
      function upd() {
        const w = 2 * st.spread, lo = st.tilt - st.spread, hi = st.tilt + st.spread;
        ro.innerHTML = `facet normals from ${lo}° to ${hi}°: a fan <b>${w}°</b> wide → reflected light from ${2 * lo - st.tl}° to ${2 * hi - st.tl}°: a fan <b>${2 * w}°</b> wide, ${(2 * w / Math.max(w, 1e-9)).toFixed(0)} times wider<br>in 3D the cone is about twice as wide in both directions, so its solid angle is about 2 × 2 = <b>4</b> times bigger`;
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: 'facet fan half-width', min: 1, max: 15, step: 1, value: st.spread, format: v => '±' + v + '°', onInput: v => { st.spread = v; upd(); } });
      c.slider({ label: 'centre tilt', min: -20, max: 20, step: 1, value: st.tilt, format: v => v + '°', onInput: v => { st.tilt = v; upd(); } });
      c.slider({ label: 'light angle', min: -60, max: -10, step: 1, value: st.tl, format: v => v + '°', onInput: v => { st.tl = v; upd(); } });
      upd();
    } },
    { type: 'text', html: `<p>So the light caught by a small cone of facets is spread over an outgoing cone 4 times larger, and its radiance is 4 times weaker. That is the 4. The (n·l) and (n·v) convert between "per facet" and "per patch of the whole surface": a surface seen at a slant packs more facets into what you see. That is all you need to go on. The click-through below does the exact bookkeeping for the curious; you can skip it.</p>` },
    { type: 'steps', title: 'Optional: where the 4 (n·l)(n·v) comes from', items: [
      { title: 'Light lands on facets', html: `<p>Take a patch of surface with area A, lit by radiance L<sub>i</sub> arriving within a tiny cone dω<sub>l</sub> around l. Facets whose normal lies within a tiny cone dω<sub>h</sub> around h have total area <b>D(h) dω<sub>h</sub> · A</b>.</p>` },
      { title: 'Each facet catches light at an angle', html: `<p>A facet tilted to h meets the light at a slant (cosine l·h, Lambert's cosine law again), so the power it intercepts is L<sub>i</sub> dω<sub>l</sub> · (l·h) · D(h) dω<sub>h</sub> A. Multiply by G (the visible fraction) and F (the reflected fraction) to get the reflected power.</p>` },
      { title: 'Reflection spreads directions twice as much', html: `<p>When a facet tilts by an angle, its mirror reflection turns by twice that angle. So the cone of facet normals dω<sub>h</sub> becomes a cone of outgoing directions four times bigger in solid angle. Exactly four only when the light hits the facet head-on; at a slant the sideways widening shrinks by the cosine v·h: <b>dω<sub>v</sub> = 4 (v·h) dω<sub>h</sub></b>. (Mathematicians call such a stretch factor a Jacobian.)</p>` },
      { title: 'Turn power into radiance', html: `<p>Radiance is power per projected area per solid angle: L<sub>o</sub> = power / (A (n·v) dω<sub>v</sub>). Substituting and cancelling A, dω<sub>h</sub> and l·h = v·h (the half vector makes the two equal):<br>L<sub>o</sub> = L<sub>i</sub> dω<sub>l</sub> · D G F / (4 (n·v)).</p>` },
      { title: 'Divide by the incoming irradiance', html: `<p>A BRDF is outgoing radiance divided by incoming irradiance, and the irradiance from that cone is L<sub>i</sub> (n·l) dω<sub>l</sub>. Divide and you get f = D G F / (4 (n·l)(n·v)). Done: every factor is a count, a fraction or a geometric conversion. No fudge.</p>` },
    ] },
    { type: 'widget', title: 'The BRDF lobe, term by term', caption: 'Light arrives from the left (orange arrow). The shape is the radiance reflected toward each direction in the plane, f(l, v)·(n·l), scaled to fit. Turn G and Fresnel off to see what each contributes. The readout integrates over the whole hemisphere: how much of the incoming energy comes back out.', setup(el, api) {
      const st = { rough: 0.3, tl: 50, mat: 'gold', useG: true, useF: true };
      const F0S = { gold: [1.0, 0.78, 0.34], glass: [0.04, 0.04, 0.04], white: [1, 1, 1] };
      const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      function fval(l, v, f0, alpha, useG, useF) {
        const nl = l[1], nv = v[1];
        if (nl <= 0 || nv <= 0) return 0;
        const h = api.v.normalize([l[0] + v[0], l[1] + v[1], l[2] + v[2]]), vh = api.v.dot(v, h);
        const F = useF ? lum(f0.map(x => L13.schlick(x, vh))) : lum(f0);
        const G = useG ? L13.G1(nl, alpha) * L13.G1(nv, alpha) : 1;
        return L13.D(h[1], alpha) * G * F / (4 * nl * nv);
      }
      function albedo(l, f0, alpha, useG, useF) {
        const R = L13.rng(1234), N = 20000;
        let s = 0;
        for (let i = 0; i < N; i++) {
          const u1 = R(), u2 = R();
          const ct = Math.sqrt((1 - u1) / (1 + (alpha * alpha - 1) * u1)), sn = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * Math.PI * u2;
          const h = [sn * Math.cos(ph), ct, sn * Math.sin(ph)];
          const lh = api.v.dot(l, h);
          if (lh <= 0) continue;
          const v = [2 * lh * h[0] - l[0], 2 * lh * h[1] - l[1], 2 * lh * h[2] - l[2]];
          if (v[1] <= 0) continue;
          const F = useF ? lum(f0.map(x => L13.schlick(x, lh))) : lum(f0);
          const G = useG ? L13.G1(l[1], alpha) * L13.G1(v[1], alpha) : 1;
          s += F * G * lh / (l[1] * ct);
        }
        return s / N;
      }
      let res = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio');
        const cx = W / 2, cy = H * 0.88, R = Math.min(W * 0.46, H * 0.8);
        g.beginPath(); g.arc(cx, cy, R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        for (const a of [30, 60]) for (const s of [-1, 1]) api.line(g, [cx, cy], [cx + s * Math.sin(a * Math.PI / 180) * R, cy - Math.cos(a * Math.PI / 180) * R], lineC, 1, [2, 5]);
        api.line(g, [cx - R - 10, cy], [cx + R + 10, cy], mute, 2);
        api.line(g, [cx, cy], [cx, cy - R], nrm, 1, [4, 4]);
        const a = Math.max(st.rough * st.rough, 1e-3), f0 = F0S[st.mat], tl = st.tl * Math.PI / 180;
        const l = [-Math.sin(tl), Math.cos(tl), 0];
        const vals = [];
        let mx = 0, peak = 0;
        for (let i = 0; i <= 356; i++) {
          const to = (-89 + i * 0.5) * Math.PI / 180, v = [Math.sin(to), Math.cos(to), 0];
          const y = fval(l, v, f0, a, st.useG, st.useF) * l[1];
          vals.push([to, y]);
          if (y > mx) { mx = y; peak = to; }
        }
        g.beginPath(); g.moveTo(cx, cy);
        vals.forEach(([to, y]) => { const r = mx > 0 ? R * 0.95 * y / mx : 0; g.lineTo(cx + Math.sin(to) * r, cy - Math.cos(to) * r); });
        g.closePath(); g.globalAlpha = 0.3; g.fillStyle = vio; g.fill(); g.globalAlpha = 1; g.strokeStyle = vio; g.lineWidth = 2; g.stroke();
        api.arrow(g, [cx - Math.sin(tl) * R, cy - Math.cos(tl) * R], [cx - Math.sin(tl) * 14, cy - Math.cos(tl) * 14], ray, 2.5);
        api.line(g, [cx, cy], [cx + Math.sin(tl) * R, cy - Math.cos(tl) * R], mute, 1, [6, 4]);
        api.text(g, 'mirror', cx + Math.sin(tl) * R + 4, cy - Math.cos(tl) * R - 8, mute, 'left', 11);
        api.line(g, [cx, cy], [cx + Math.sin(peak) * R * 1.02, cy - Math.cos(peak) * R * 1.02], vio, 1.5);
        res = { mx, peak: peak * 180 / Math.PI };
      }, { height: 330 });
      const ro = api.readout(el);
      function upd() {
        f.redraw();
        const a = Math.max(st.rough * st.rough, 1e-3), tl = st.tl * Math.PI / 180, l = [-Math.sin(tl), Math.cos(tl), 0];
        const E = albedo(l, F0S[st.mat], a, st.useG, st.useF), Ew = albedo(l, [1, 1, 1], a, true, true);
        const pk = res ? res.peak : 0;
        let s = `peak of the lobe at <b>${pk.toFixed(1)}°</b> (mirror: ${st.tl}°) · peak f·(n·l) = ${res ? res.mx.toPrecision(3) : '?'}<br>`;
        s += `energy reflected (luminance): <b>${E.toFixed(3)}</b> of the incoming light`;
        if (E > 1.005) s += ` · <b style="color:var(--bad)">more than 1: without G the model creates energy</b>`;
        s += `<br>[[white furnace test]] (F0 = 1, G on): <b>${Math.min(1, Ew).toFixed(3)}</b> → ${(100 * Math.max(0, 1 - Ew)).toFixed(1)}% lost to light that bounces between facets`;
        ro.innerHTML = api.rich(s);
      }
      const c = api.controls(el);
      c.slider({ label: '[[roughness]]', min: 0.05, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.slider({ label: 'light angle', min: 0, max: 85, step: 1, value: st.tl, format: v => v + '°', onInput: v => { st.tl = v; upd(); } });
      c.select({ label: 'F0', value: st.mat, options: [['gold', 'gold'], ['glass', 'glass / plastic (0.04)'], ['white', 'perfect (1.0)']], onChange: v => { st.mat = v; upd(); } });
      c.check({ label: 'G (masking)', value: true, onChange: v => { st.useG = v; upd(); } });
      c.check({ label: 'Fresnel', value: true, onChange: v => { st.useF = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', title: 'The off-specular peak', html: `<p>Set roughness to 0.6 and the light to 70°. The lobe's peak is not at the mirror direction: it sits down near the horizon. That is the effect Torrance and Sparrow set out to explain in 1967. The main cause is the 1/(n·v) in the BRDF: seen edge-on, a patch of surface looks very thin, so the light of all its facets is packed into a tiny apparent area and the radiance goes up. Only G keeps this finite. Turn G off: the lobe shoots up at the horizon and with F0 set to "perfect" the readout shows more energy leaving than arriving (1.1 at 70°, 2.5 at 85°), which is physically impossible.</p>` },
    { type: 'callout', kind: 'nerd', title: 'The energy that goes missing', html: `<p>Set F0 to "perfect" and roughness to 1: the white furnace line of the readout shows the surface returning only 31% (light from straight above) to 57% (light at 85°) of the light, although perfect mirrors cannot absorb anything. The missing light is the violet rays from the microscope widget: light that hits two or more facets before leaving. The Cook–Torrance model counts only single reflections and simply drops the rest (G removes it). That is why very rough metals render a bit too dark. Fixes exist: Eric Heitz and colleagues (2016) simulate the multiple bounces exactly with a random walk on the microsurface, and Christopher Kulla and Alejandro Conty (Sony Imageworks, 2017) add back the missing energy with a small precomputed table. The loss is a few percent up to roughness 0.3, 10–15% at 0.5, 30% at 0.7, and it never turns into a gain: the model can lose energy but not create it.</p>` },

    { type: 'h', text: 'Metals, dielectrics and the PBR workflow' },
    { type: 'text', html: `<p>Cook–Torrance describes only the light that bounces off the facets. What about the rest, the 1 − F that Fresnel lets through? It depends on the material:</p>
<ul><li>In a [[dielectric]] (plastic, wood, paint) that light enters, scatters around under the surface, and comes back out in every direction, tinted by the material's colour. That is the matte part you already know, colour / π, but only the (1 − F) share of the light gets to take part: <b>diffuse = colour / π · (1 − F)</b> (a simple, widely used approximation). F0 is a colourless 0.04.</li>
<li>In a [[conductor|metal]] the light that enters is absorbed within nanometres. No diffuse part at all; the metal's colour lives in its F0.</li></ul>
<p>Game engines and 3D tools (Unreal, Unity, Godot, Blender) wrap this in three settings per material. This is the "metal/roughness PBR workflow" (PBR = physically based rendering), from Brent Burley's Disney principled BRDF (2012) and Brian Karis's Unreal Engine 4 shading talk (2013). Try it before reading the table.</p>` },
    { type: 'widget', title: 'A PBR sphere', caption: 'One sphere, lit by one sun (from the upper left) plus a weak flat fill. Change the three parameters of the workflow. Notice how the metal sphere goes dark away from the highlight: without an environment to reflect, a metal has nothing to show.', setup(el, api) {
      const COLS = { gold: [1.0, 0.78, 0.34], copper: [0.95, 0.64, 0.54], red: [0.7, 0.05, 0.04], white: [0.8, 0.8, 0.8], blue: [0.05, 0.2, 0.6] };
      const st = { col: 'red', rough: 0.35, metal: 0 };
      const RW = 150, RH = 110;
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const octx = off.getContext('2d');
      const img = octx.createImageData(RW, RH);
      const V = api.v, L = V.normalize([-0.55, 0.6, 0.6]);
      function shadePix(n, base, rough, metal) {
        const v = [0, 0, 1], nv = Math.max(n[2], 1e-4), nl = V.dot(n, L), a = Math.max(rough * rough, 1e-3);
        const f0 = base.map(b => 0.04 + (b - 0.04) * metal), kd = base.map(b => b * (1 - metal));
        const Fv = f0.map(x => L13.schlick(x, nv));
        let c = kd.map((d, i) => 0.12 * (d * (1 - Fv[i]) + Fv[i]));
        if (nl > 0) {
          const h = V.normalize(V.add(L, v)), vh = V.dot(v, h), D = L13.D(V.dot(n, h), a), G = L13.G1(nl, a) * L13.G1(nv, a);
          c = c.map((x, i) => { const F = L13.schlick(f0[i], vh); return x + 3.0 * nl * (F * D * G / (4 * nl * nv) + kd[i] * (1 - F) / Math.PI); });
        }
        return c;
      }
      function renderSphere() {
        const base = COLS[st.col], cx = RW / 2, cy = RH / 2, rad = RH * 0.44;
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const x = (i + 0.5 - cx) / rad, y = (cy - j - 0.5) / rad, r2 = x * x + y * y;
          let c;
          if (r2 >= 1) { const t = j / RH; c = [0.03 + 0.03 * t, 0.035 + 0.03 * t, 0.045 + 0.03 * t]; }
          else c = V.aces(shadePix([x, y, Math.sqrt(1 - r2)], base, st.rough, st.metal));
          const k = (j * RW + i) * 4;
          img.data[k] = 255 * L13.srgb(c[0]); img.data[k + 1] = 255 * L13.srgb(c[1]); img.data[k + 2] = 255 * L13.srgb(c[2]); img.data[k + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const s = Math.min(W / RW, H / RH);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, (W - RW * s) / 2, (H - RH * s) / 2, RW * s, RH * s);
      }, { height: 300 });
      const ro = api.readout(el);
      function upd() {
        renderSphere(); f.redraw();
        const base = COLS[st.col], f0 = base.map(b => 0.04 + (b - 0.04) * st.metal), kd = base.map(b => b * (1 - st.metal));
        const fmt = a => '(' + a.map(x => x.toFixed(3)).join(', ') + ')';
        const dif = kd.map((d, i) => d / Math.PI * (1 - f0[i]));
        ro.innerHTML = `F0 = mix(0.04, base, ${st.metal.toFixed(2)}) = <b>${fmt(f0)}</b> · diffuse colour = base · (1 − ${st.metal.toFixed(2)}) = <b>${fmt(kd)}</b> · α = ${Math.max(st.rough * st.rough, 1e-3).toFixed(3)}<br>head-on (F = F0): diffuse part of f = colour / π · (1 − F) = ${fmt(dif)}` + (st.metal > 0.05 && st.metal < 0.95 ? '<br>Half metal: physically this means "metal partly covered by something non-metallic". Real materials are 0 or 1.' : '');
      }
      const c = api.controls(el);
      c.select({ label: 'base colour', value: st.col, options: Object.keys(COLS).map(k => [k, k]), onChange: v => { st.col = v; upd(); } });
      c.slider({ label: '[[roughness]]', min: 0.02, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.slider({ label: 'metallic', min: 0, max: 1, step: 0.01, value: st.metal, onInput: v => { st.metal = v; upd(); } });
      upd();
    } },
    { type: 'table', head: ['Parameter', 'Meaning', 'Becomes'], rows: [
      ['base colour', 'the colour of the material', 'diffuse colour for non-metals, F0 for metals'],
      ['metallic', '0 = [[dielectric]], 1 = [[conductor|metal]] (in between only for blends like dust on metal)', 'F0 = mix(0.04, base colour, metallic); diffuse = base colour · (1 − metallic)'],
      ['roughness', '0 = mirror, 1 = chalk', 'α = roughness², used by D and G'],
    ], caption: 'Three intuitive numbers, and every combination gives a material that could exist: no setting produces a metal with a matte colour or a plastic with a coloured mirror reflection.' },
    { type: 'quiz', q: 'An artist sets base colour = gold (1.00, 0.78, 0.34), metallic = 1. What colour is the diffuse part of the BRDF?', options: [
      { text: 'Gold, the same as the base colour', why: 'That is what happens with metallic = 0 (a yellow plastic). Metals put the base colour into F0 instead.' },
      'Black: a metal has no diffuse part; all its colour comes from the tinted reflection F0',
      { text: 'White, because the 4% coating is white', why: 'The 0.04 coating belongs to dielectrics. With metallic = 1, F0 is the base colour.' },
    ], answer: 1, explain: 'Light that enters a metal is absorbed within a few nanometres, so nothing scatters back out. diffuse = base · (1 − metallic) = 0. Gold looks yellow only because its reflection is yellow.' },
    { type: 'quiz', q: 'Same sun, same gold. Sphere A has roughness 0.1, sphere B roughness 0.6. Which is true?', options: [
      { text: 'B reflects much less light in total because it is rough', why: 'Roughness redistributes light rather than absorbing it (apart from the light this model drops between facets at high roughness, which you saw in the lobe widget).' },
      'A has a small, very bright highlight; B a large, dim one; the total reflected light is about the same',
      { text: 'A and B have the same highlight; roughness only changes the colour', why: 'Roughness changes D, which is the shape of the highlight. F (the colour) is the same for both.' },
    ], answer: 1, explain: 'D is normalized: the integral of D(h)(n·h) is always 1. A narrow D has a tall peak, a wide D a low one. Same energy, different spread.' },
    { type: 'code', id: 'sphere-row', title: 'Fourteen spheres, one sun', canvas: [320, 180],
      task: `<p>Time to see it. The scene has a back row of gold spheres and a front row of red plastic spheres, roughness 0.05, 0.12, 0.22, 0.35, 0.5, 0.7, 1 from left to right, lit by one sun. Lighting is direct only (one [[ray]] to the sun per pixel), with a flat fill light so shadows are not pitch black. Your D_ggx, G1 and G_smith are in the prelude.</p>
<p>Write:</p>
<ul><li><code>F_schlick(F0, c)</code>: <code>F0</code> is an <code>[r, g, b]</code> array, <code>c</code> is cos θ. Return an <code>[r, g, b]</code> array. (Lesson 9's <code>schlick</code> computed F0 from two indices of refraction; this one takes F0 directly, because a metal's F0 is a measured colour.)</li>
<li><code>brdf(n, l, v, mat)</code> with <code>mat = { color, rough, metal }</code>: return the [[cook-torrance|Cook–Torrance]] specular term, plus for non-metals a diffuse term <code>color / π · (1 − F)</code>. Use α = max(rough², 0.001). F0 is <code>mat.color</code> for metals and 0.04 for non-metals. Return black if n·l ≤ 0 or n·v ≤ 0.</li></ul>`,
      prelude: PRE13_SPHERES,
      starter: `function F_schlick(F0, c) {
  // TODO: F0 + (1 − F0)·(1 − c)^5, for each of r, g, b
  return F0;
}

function brdf(n, l, v, mat) {
  const nl = dot(n, l), nv = dot(n, v);
  if (nl <= 0 || nv <= 0) return [0, 0, 0];
  // TODO: half vector, alpha, F0, then D·G·F / (4·nl·nv)
  // TODO: non-metals also get diffuse: color/π · (1 − F)
  return div(mat.color, PI);
}

const cam = makeCamera([0, 5.2, 6.2], [0, 0.2, 0.05], 36);
render((x, y) => {
  const r = cameraRay(cam, x, y);
  return trace(r.o, r.d);
}, { tonemap: 'aces', gamma: true });`,
      solution: `function F_schlick(F0, c) {
  const k = Math.pow(1 - clamp(c, 0, 1), 5);
  return [F0[0] + (1 - F0[0]) * k, F0[1] + (1 - F0[1]) * k, F0[2] + (1 - F0[2]) * k];
}

function brdf(n, l, v, mat) {
  const nl = dot(n, l), nv = dot(n, v);
  if (nl <= 0 || nv <= 0) return [0, 0, 0];
  const h = normalize(add(l, v));
  const alpha = Math.max(mat.rough * mat.rough, 1e-3);
  const F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];
  const F = F_schlick(F0, dot(v, h));
  const spec = mul(F, D_ggx(dot(n, h), alpha) * G_smith(nl, nv, alpha) / (4 * nl * nv));
  if (mat.metal) return spec;                     // metals: no diffuse at all
  const diffuse = div(mul(mat.color, sub(1, F)), PI); // light that was not reflected enters and scatters
  return add(spec, diffuse);
}

const cam = makeCamera([0, 5.2, 6.2], [0, 0.2, 0.05], 36);
render((x, y) => {
  const r = cameraRay(cam, x, y);
  return trace(r.o, r.d);
}, { tonemap: 'aces', gamma: true });`,
      hints: [
        'Fresnel: <code>const k = Math.pow(1 - c, 5);</code> then <code>F0[i] + (1 - F0[i]) * k</code> for i = 0, 1, 2. Clamp c to [0, 1] first so a tiny negative c cannot blow up.',
        'In <code>brdf</code>: <code>h = normalize(add(l, v))</code>, <code>F = F_schlick(F0, dot(v, h))</code>, and the specular colour is <code>mul(F, D_ggx(dot(n, h), alpha) * G_smith(nl, nv, alpha) / (4 * nl * nv))</code>.',
        'Diffuse for plastic: <code>div(mul(mat.color, sub(1, F)), PI)</code>. <code>sub(1, F)</code> gives [1 − F.r, 1 − F.g, 1 − F.b]. Add it to the specular part.',
      ],
      slots: [
        { find: `  // TODO: F0 + (1 − F0)·(1 − c)^5, for each of r, g, b
  return F0;`, options: [
          'const k = Math.pow(1 - clamp(c, 0, 1), 5);\nreturn [\n  F0[0] + (1 - F0[0]) * k,\n  F0[1] + (1 - F0[1]) * k,\n  F0[2] + (1 - F0[2]) * k,\n];',
          'const k = Math.pow(clamp(c, 0, 1), 5);\nreturn [\n  F0[0] + (1 - F0[0]) * k,\n  F0[1] + (1 - F0[1]) * k,\n  F0[2] + (1 - F0[2]) * k,\n];',
          'const k = Math.pow(1 - clamp(c, 0, 1), 5);\nreturn [\n  (1 - F0[0]) + F0[0] * k,\n  (1 - F0[1]) + F0[1] * k,\n  (1 - F0[2]) + F0[2] * k,\n];',
          'const k = Math.pow(1 - clamp(c, 0, 1), 5);\nreturn [\n  F0[0] + (1 - F0[0]) * (1 - k),\n  F0[1] + (1 - F0[1]) * (1 - k),\n  F0[2] + (1 - F0[2]) * (1 - k),\n];',
        ] },
        { find: `  // TODO: half vector, alpha, F0, then D·G·F / (4·nl·nv)`, options: [
          'const h = normalize(add(l, v));\nconst alpha = Math.max(mat.rough * mat.rough, 1e-3);\nconst F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];\nconst F = F_schlick(F0, dot(v, h));\nconst D = D_ggx(dot(n, h), alpha);\nconst G = G_smith(nl, nv, alpha);\nconst spec = mul(F, D * G / (4 * nl * nv));',
          'const h = normalize(sub(l, v));\nconst alpha = Math.max(mat.rough * mat.rough, 1e-3);\nconst F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];\nconst F = F_schlick(F0, dot(v, h));\nconst D = D_ggx(dot(n, h), alpha);\nconst G = G_smith(nl, nv, alpha);\nconst spec = mul(F, D * G / (4 * nl * nv));',
          'const h = normalize(add(l, v));\nconst alpha = Math.max(mat.rough, 1e-3);\nconst F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];\nconst F = F_schlick(F0, dot(v, h));\nconst D = D_ggx(dot(n, h), alpha);\nconst G = G_smith(nl, nv, alpha);\nconst spec = mul(F, D * G / (4 * nl * nv));',
          'const h = normalize(add(l, v));\nconst alpha = Math.max(mat.rough * mat.rough, 1e-3);\nconst F0 = mat.metal ? mat.color : [0.04, 0.04, 0.04];\nconst F = F_schlick(F0, dot(v, h));\nconst D = D_ggx(dot(n, h), alpha);\nconst G = G_smith(nl, nv, alpha);\nconst spec = mul(F, D * G / (nl * nv));',
        ] },
        { find: `  // TODO: non-metals also get diffuse: color/π · (1 − F)
  return div(mat.color, PI);`, options: [
          'if (mat.metal) return spec;\nconst diffuse = div(mul(mat.color, sub(1, F)), PI);\nreturn add(spec, diffuse);',
          'if (!mat.metal) return spec;\nconst diffuse = div(mul(mat.color, sub(1, F)), PI);\nreturn add(spec, diffuse);',
          'if (mat.metal) return spec;\nconst diffuse = div(mul(mat.color, F), PI);\nreturn add(spec, diffuse);',
          'if (mat.metal) return spec;\nconst diffuse = mul(mul(mat.color, sub(1, F)), PI);\nreturn add(spec, diffuse);',
        ] },
      ],
      check: `expect(near(F_schlick([0.04, 0.04, 0.04], 1), [0.04, 0.04, 0.04], 1e-6), 'Looking straight on (cos θ = 1), F = F0');
expect(near(F_schlick([0.04, 0.5, 1], 0), [1, 1, 1], 1e-6), 'At 90° (cos θ = 0), every material reflects everything: F = 1');
expect(near(F_schlick([1, 0.78, 0.34], 0.5), [1, 0.78 + 0.22 / 32, 0.34 + 0.66 / 32], 1e-5), 'Gold at 60°: F = F0 + (1 − F0)·0.5⁵');
const up = [0, 1, 0];
const gold = brdf(up, up, up, { color: [1, 0.78, 0.34], rough: 0.5, metal: true });
expect(near(gold, [1.27324, 0.99312, 0.43290], 1e-3), 'Gold, roughness 0.5, light and eye straight above: f = F0 · D/4 with D = 1/(π·0.0625) (got ' + gold.map(x => x.toFixed(4)).join(', ') + ')');
const red = brdf(up, up, up, { color: [0.75, 0.06, 0.04], rough: 0.5, metal: false });
expect(near(red, [0.05093 + 0.75 * 0.96 / PI, 0.05093 + 0.06 * 0.96 / PI, 0.05093 + 0.04 * 0.96 / PI], 1e-3), 'Red plastic: 0.04 · D/4 of white specular plus color · 0.96 / π of diffuse');
expect(near(brdf(up, [0, -1, 0], up, { color: [1, 1, 1], rough: 0.5, metal: false }), [0, 0, 0], 1e-9), 'Light from below the surface gives black');
const l2 = normalize([0.6, 0.8, 0]), v2 = normalize([-0.3, 0.9, 0.2]);
const ref = (function () { const h = normalize(add(l2, v2)), a = 0.09, F = F_schlick([0.95, 0.64, 0.54], dot(v2, h)); return mul(F, D_ggx(dot(up, h), a) * G_smith(dot(up, l2), dot(up, v2), a) / (4 * dot(up, l2) * dot(up, v2))); })();
expect(near(brdf(up, l2, v2, { color: [0.95, 0.64, 0.54], rough: 0.3, metal: true }), ref, 1e-4), 'Copper at an oblique angle matches D·G·F / (4 (n·l)(n·v)) with α = roughness²');`,
    },
    { type: 'callout', kind: 'try', title: 'Read your image', html: `<p>Left to right the highlights grow and dim; at roughness 0.05 the sun's reflection is a pin-point, because the sun here is an ideal point. The gold spheres are dark except the highlight: a metal has no diffuse colour, it only reflects, and there is nothing around to reflect but a dark sky. The red spheres keep their colour everywhere (diffuse) with a white highlight on top (the 4% coating). That is the visual difference between metal and plastic. In the next lesson you give the metals a whole sky to reflect.</p>` },

    { type: 'recap', items: [
      'A rough surface is a field of tiny mirrors ([[microfacet|microfacets]]); roughness is the spread of their tilts.',
      'Only facets aligned with the [[half vector]] h = normalize(l + v) reflect l into v.',
      'D (GGX): how many facets point along h. G (Smith): how many are not hidden. F (Schlick): how much each reflects.',
      'Cook–Torrance: f = D·G·F / (4 (n·l)(n·v)). The 4 comes from the reflection doubling angles.',
      'Dielectrics: F0 ≈ 0.02–0.17, colourless, plus diffuse colour. Metals: high F0, often tinted (that is the metal\'s colour), no diffuse. Engines encode this as base colour, metallic, roughness.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> your spheres are lit by one sun, where the direction to the light is known. A path tracer also has to <i>choose</i> bounce directions at random, and for a shiny surface almost every random choice is wasted. The next lesson teaches the path tracer to pick directions where the glossy BRDF is large.</p>` },
  ],
});

Course.lesson({
  id: 'ggx-sampling',
  num: 15,
  part: 'The physics of light',
  title: 'Sampling glossy surfaces',
  minutes: 30,
  summary: 'A path tracer has to choose where a shiny surface bounces light. Pick facet normals in proportion to D, reflect off them, and rough gold renders cleanly under an open sky.',
  goals: [
    'explain why cosine sampling fails on a near-mirror',
    'sample a facet normal h from the [[ggx|GGX]] distribution and turn it into a bounce direction',
    'compute the path weight F·G·(v·h) / ((n·v)(n·h)), so rough gold renders cleanly',
  ],
  blocks: [
    { type: 'text', html: `<p>The <a href="?lesson=microfacets">last lesson</a> built the [[cook-torrance|Cook–Torrance]] [[brdf|BRDF]] f(l, v) out of D, G and F, and used it under one sun. This lesson puts it inside the path tracer.</p>` },

    { type: 'h', text: 'Importance sampling GGX' },
    { type: 'text', html: `<p>For direct sunlight we can evaluate f(l, v) for the one known l. For indirect light the path tracer must <i>choose</i> a random bounce direction. With cosine sampling (lesson 13) a near-mirror is hopeless: almost every random direction lands where f is practically zero, and the rare lucky ones carry huge values. Noise everywhere.</p>
<p>The cure is [[importance sampling]]: pick directions where the BRDF is large. We cannot sample f exactly, but we can sample the facet normal h in proportion to D(h)(n·h), then reflect the view direction off that facet. The [[pdf]] of h comes from the normalization rule: D(h)(n·h) integrates to 1, so it already <i>is</i> a probability density.</p>
<p>You have already used such a sampler: the dots in "Count the facets by tilt" in <a href="?lesson=microfacets">lesson 14</a> were made by it. Here it is opened up. Two random numbers go in, one facet comes out, and the view direction bounces off it.</p>` },
    { type: 'widget', title: 'Two random numbers become a facet', caption: 'Left: side view. Green is the eye direction v, violet the sampled facet normal h, orange the bounce direction l = reflect(−v, h). Right: the sampled facet normal seen from above (violet), among 400 other samples (grey). u₁ sets how far the facet tilts, u₂ which way it turns.', setup(el, api) {
      const st = { u1: 0.5, u2: 0.1, rough: 0.3, tv: 40 };
      const RNG = L13.rng(77), CLOUD = [];
      for (let i = 0; i < 400; i++) CLOUD.push([RNG(), RNG()]);
      const rad = d => d * Math.PI / 180;
      const V = api.v;
      function calc() {
        const a = Math.max(st.rough * st.rough, 1e-3), h = L13.sampleH(a, st.u1, st.u2), v = [Math.sin(rad(st.tv)), Math.cos(rad(st.tv)), 0];
        const vh = V.dot(v, h), l = [2 * vh * h[0] - v[0], 2 * vh * h[1] - v[1], 2 * vh * h[2] - v[2]];
        return { a, h, v, l, vh, nl: l[1], nv: v[1], nh: h[1] };
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), lineC = api.css('--line'), ray = api.css('--ray'), ok = api.css('--ok'), vio = api.css('--vio'), nrm = api.css('--nrm');
        const s = calc(), stack = W < 560;
        const A = stack ? { x: 0, y: 0, w: W, h: H * 0.5 } : { x: 0, y: 0, w: W * 0.55, h: H };
        const B = stack ? { x: 0, y: H * 0.5, w: W, h: H * 0.5 } : { x: W * 0.55, y: 0, w: W * 0.45, h: H };
        const C = [A.x + A.w / 2, A.y + A.h * 0.88], R = Math.min(A.w * 0.42, A.h * 0.76);
        const P = (d, k) => [C[0] + d[0] * R * k, C[1] - d[1] * R * k];
        api.line(g, [C[0] - R * 1.1, C[1]], [C[0] + R * 1.1, C[1]], mute, 2);
        g.beginPath(); g.arc(C[0], C[1], R, Math.PI, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke();
        api.line(g, C, P([0, 1], 0.3), nrm, 1, [4, 4]);
        api.arrow(g, C, P(s.v, 1), ok, 2.5);
        api.arrow(g, C, P(s.h, 0.6), vio, 2.5);
        if (s.nl > 0 && s.vh > 0) api.arrow(g, C, P(s.l, 0.95), ray, 2.5);
        else api.text(g, 'bounce goes below the surface: path lost', C[0], A.y + 14, api.css('--bad'), 'center', 12);
        api.text(g, 'side view', A.x + 8, A.y + 12, mute, 'left', 11);
        const cx = B.x + B.w / 2, cy = B.y + B.h / 2, Rm = Math.min(B.w, B.h) * 0.42;
        for (const t of [30, 60, 90]) { g.beginPath(); g.arc(cx, cy, Rm * Math.sin(rad(t)), 0, 2 * Math.PI); g.strokeStyle = lineC; g.lineWidth = 1; g.stroke(); }
        g.fillStyle = mute; g.globalAlpha = 0.6;
        for (const u of CLOUD) { const h = L13.sampleH(s.a, u[0], u[1]); g.fillRect(cx + h[0] * Rm - 1, cy + h[2] * Rm - 1, 2, 2); }
        g.globalAlpha = 1;
        api.circle(g, [cx + s.h[0] * Rm, cy + s.h[2] * Rm], 6, null, vio);
        api.text(g, 'seen from above', B.x + 8, B.y + 12, mute, 'left', 11);
      }, { height: 340 });
      const ro = api.readout(el);
      function upd() {
        const s = calc(), a2 = s.a * s.a, ct = s.nh, th = L13.deg(Math.acos(Math.min(1, ct))), t2 = a2 * st.u1 / Math.max(1e-12, 1 - st.u1);
        let txt = `α = ${s.a.toFixed(3)} · tan²θ = α²·u₁/(1 − u₁) = ${a2.toFixed(4)}·${st.u1.toFixed(2)}/${(1 - st.u1).toFixed(2)} = ${t2.toFixed(4)} → cos θ = √((1 − u₁)/(1 + (α² − 1)·u₁)) = <b>${ct.toFixed(4)}</b>, tilt θ = <b>${th.toFixed(1)}°</b> · φ = 2π·u₂ = ${(360 * st.u2).toFixed(0)}°`;
        txt += `<br>a share u₁ = ${(100 * st.u1).toFixed(0)}% of all facets is flatter than this one`;
        if (s.nl > 0 && s.vh > 0) {
          const G = L13.G1(s.nl, s.a) * L13.G1(s.nv, s.a), D = L13.D(s.nh, s.a), fval = D * G / (4 * s.nl * s.nv);
          txt += `<br>white metal (F = 1): GGX-sampled weight = G·(v·h)/((n·v)(n·h)) = ${G.toFixed(3)}·${s.vh.toFixed(3)}/(${s.nv.toFixed(3)}·${s.nh.toFixed(3)}) = <b>${(G * s.vh / (s.nv * s.nh)).toFixed(3)}</b> · the same l from cosine sampling would weigh f·π = <b>${(fval * Math.PI).toPrecision(3)}</b>`;
        } else txt += '<br>n·l or v·h is not positive: weight 0, the path ends';
        ro.innerHTML = txt;
        f.redraw();
      }
      const c = api.controls(el);
      c.slider({ label: 'u₁ (tilt)', min: 0, max: 0.99, step: 0.01, value: st.u1, onInput: v => { st.u1 = v; upd(); } });
      c.slider({ label: 'u₂ (turn)', min: 0, max: 0.99, step: 0.01, value: st.u2, onInput: v => { st.u2 = v; upd(); } });
      c.slider({ label: '[[roughness]]', min: 0.02, max: 1, step: 0.01, value: st.rough, onInput: v => { st.rough = v; upd(); } });
      c.slider({ label: 'eye angle', min: 0, max: 85, step: 1, value: st.tv, format: v => v + '°', onInput: v => { st.tv = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Set u₁ = 0.5: the tilt is exactly the angle whose tangent is α (written arctan α), and half the grey dots lie inside it. Then set roughness to 0.05 and slide u₁ and u₂ around: the GGX weight stays near 1, while the cosine-sampling weight for the same direction is in the thousands or tens of thousands (17,000 at u₁ = 0.5). Cosine sampling would reach such a direction only rarely, and each time with a huge value: that is a [[firefly]]. The steps below derive the formulas the readout uses.</p>' },
    { type: 'steps', title: 'Turning two random numbers into a facet', items: [
      { title: 'The cumulative distribution', html: `<p>As in lesson 11, start from the [[cdf]]: the share of facets tilted less than θ. That means adding up the density D(h)(n·h) over all those facets. We skip the algebra of that integral; its answer is short:<br><b>P(tilt &lt; θ) = tan²θ / (tan²θ + α²)</b>.<br>Check: at tan θ = α it is exactly 1/2. Half of all facets are tilted less than arctan α.</p>` },
      { title: 'Invert it', html: `<p>Set P equal to a uniform random number u₁ and solve for θ (inverse transform sampling, lesson 11): tan²θ = α² u₁ / (1 − u₁). Converting to a cosine:<br><b>cos θ = √( (1 − u₁) / (1 + (α² − 1) u₁) )</b>.</p>` },
      { title: 'Spin around the normal', html: `<p>GGX is the same in every direction around n, so the turn around the normal φ is uniform over the full circle: <b>φ = 2π u₂</b>.</p>` },
      { title: 'Build the vector', html: `<p>In a local frame where n is "up": h = (sin θ cos φ, sin θ sin φ, cos θ). Rotate it to the world with the [[tangent frame]] from <code>onb(n)</code>, exactly as <code>sampleCosine</code> did in lesson 13: h = t·sinθ cosφ + b·sinθ sinφ + n·cosθ.</p>` },
      { title: 'Reflect', html: `<p>The new path direction is the mirror reflection of the incoming ray off that facet: <b>l = reflect(−v, h)</b> (in code: <code>reflect(d, h)</code> where d is the ray direction). If l points below the surface, the path is lost (the light would hit another facet, and the model counts only single reflections).</p>` },
    ] },
    { type: 'math', formula: `p<sub>h</sub>(h) = D(h) · (n·h)

p<sub>l</sub>(l) = D(h) · (n·h) / ( <span class="hl">4 (v·h)</span> )

weight = f · (n·l) / p<sub>l</sub>  =  <span class="hv">F(v·h) · G(l, v) · (v·h) / ( (n·v) (n·h) )</span>`, legend: [
      ['p<sub>h</sub>', 'the [[pdf]] of the sampled facet normal (per steradian of h)'],
      ['p<sub>l</sub>', 'the pdf of the bounce direction l, the one the path tracer needs. Reflection spreads the facet cone over a cone 4 (v·h) times bigger (the same factor as in the BRDF derivation of <a href="?lesson=microfacets">lesson 14</a>), so the same samples lie 4 (v·h) times thinner: divide by it'],
      ['f · (n·l) / p<sub>l</sub>', 'the usual Monte Carlo weight, BRDF × cosine / pdf, that multiplies the path [[throughput]] (lesson 12)'],
      ['weight', 'D cancels completely. No division by a spike: this is why GGX sampling is so clean'],
    ], caption: 'Plug f = DGF / (4 (n·l)(n·v)) into f·(n·l)/p: the 4, D and (n·l) cancel and only F·G·(v·h)/((n·v)(n·h)) survives.' },
    { type: 'callout', kind: 'warn', title: 'Three ways to get NaNs and black pixels', html: `<p><b>1.</b> α = 0 makes D = 0/0 at n·h = 1. Clamp α to at least 0.001. <b>2.</b> A sampled facet can face away from the viewer (v·h ≤ 0). Its weight would be negative. Return weight 0 and end the path. <b>3.</b> The reflected direction can point under the surface (n·l ≤ 0). Same: weight 0. Never let a negative or NaN weight into the throughput; one NaN pixel poisons the running average forever.</p>` },
    { type: 'code', id: 'ggx-sampling', title: 'Rough gold under an open sky', canvas: [240, 135],
      task: `<p>The prelude has a full progressive path tracer: a checkered floor, gold (roughness 0.25), copper (0.5) and silver (0.1) spheres, and a soft sky with a glowing sun. When a path hits a metal it calls your two functions:</p>
<ul><li><code>sampleGGX(n, alpha)</code>: return a random unit facet normal h, distributed as D(h)(n·h). Use <code>onb(n)</code>, which returns <code>[t, b]</code>.</li>
<li><code>ggxWeight(n, v, l, h, m)</code>: the path weight f·(n·l)/pdf for that sample, as an <code>[r, g, b]</code> array. <code>m.color</code> is F0, <code>m.rough</code> the roughness. Return <code>[0, 0, 0]</code> when n·l, n·v, v·h or n·h is not positive.</li></ul>
<p><code>D_ggx</code>, <code>G1</code>, <code>G_smith</code> and <code>F_schlick</code> are in the prelude. The check runs a white furnace test: with F0 = 1, the average weight must match a brute-force integral of the BRDF.</p>`,
      prelude: PRE13_PT,
      starter: `function sampleGGX(n, alpha) {
  const u1 = random(), u2 = random();
  // TODO: cos θ from u1 (see the steps above), φ = 2π·u2
  // TODO: build h from the tangent frame onb(n) = [t, b]
  return n;
}

function ggxWeight(n, v, l, h, m) {
  // TODO: return F · G · (v·h) / ((n·v)(n·h)) as [r, g, b]
  // (or [0, 0, 0] if n·l, n·v, v·h or n·h is not positive)
  return [0, 0, 0];
}

const cam = makeCamera([0.2, 1.4, 4.6], [0.1, 0.45, 0], 40);
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 32, tonemap: 'aces', gamma: true });`,
      solution: `function sampleGGX(n, alpha) {
  const u1 = random(), u2 = random();
  const a2 = alpha * alpha;
  const cosT = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1));
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const phi = 2 * PI * u2;
  const [t, b] = onb(n);
  return normalize(add(add(mul(t, sinT * Math.cos(phi)), mul(b, sinT * Math.sin(phi))), mul(n, cosT)));
}

function ggxWeight(n, v, l, h, m) {
  const nl = dot(n, l), nv = dot(n, v), vh = dot(v, h), nh = dot(n, h);
  if (nl <= 0 || nv <= 0 || vh <= 0 || nh <= 0) return [0, 0, 0];
  const alpha = Math.max(m.rough * m.rough, 1e-3);
  const F = F_schlick(m.color, vh);
  // f·cos/pdf = [D G F / (4 nl nv)] · nl / [D nh / (4 vh)]: D and the 4 cancel
  return mul(F, G_smith(nl, nv, alpha) * vh / (nv * nh));
}

const cam = makeCamera([0.2, 1.4, 4.6], [0.1, 0.45, 0], 40);
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 32, tonemap: 'aces', gamma: true });`,
      hints: [
        'Sampling: <code>cosT = Math.sqrt((1 - u1) / (1 + (alpha*alpha - 1) * u1))</code>, <code>sinT = Math.sqrt(1 - cosT*cosT)</code>, <code>phi = 2*PI*u2</code>.',
        'With <code>const [t, b] = onb(n)</code>: <code>h = t·sinT·cos(phi) + b·sinT·sin(phi) + n·cosT</code>. Use <code>add</code> and <code>mul</code>.',
        'Weight: compute <code>nl, nv, vh, nh</code> with <code>dot</code>; bail out with <code>[0, 0, 0]</code> if any is ≤ 0; then <code>mul(F_schlick(m.color, vh), G_smith(nl, nv, alpha) * vh / (nv * nh))</code> with alpha = max(rough², 0.001).',
      ],
      slots: [
        { find: `  // TODO: cos θ from u1 (see the steps above), φ = 2π·u2`, options: [
          'const a2 = alpha * alpha;\nconst cosT = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1));\nconst sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));\nconst phi = 2 * PI * u2;',
          'const a2 = alpha * alpha;\nconst cosT = (1 - u1) / (1 + (a2 - 1) * u1);\nconst sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));\nconst phi = 2 * PI * u2;',
          'const a2 = alpha;\nconst cosT = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1));\nconst sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));\nconst phi = 2 * PI * u2;',
          'const a2 = alpha * alpha;\nconst cosT = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1));\nconst sinT = Math.sqrt(Math.max(0, 1 - cosT));\nconst phi = 2 * PI * u2;',
        ] },
        { find: `  // TODO: build h from the tangent frame onb(n) = [t, b]
  return n;`, options: [
          'const [t, b] = onb(n);\nconst x = mul(t, sinT * Math.cos(phi));\nconst y = mul(b, sinT * Math.sin(phi));\nreturn normalize(add(add(x, y), mul(n, cosT)));',
          'const [t, b] = onb(n);\nconst x = mul(t, cosT * Math.cos(phi));\nconst y = mul(b, cosT * Math.sin(phi));\nreturn normalize(add(add(x, y), mul(n, sinT)));',
          'const [t, b] = onb(n);\nconst x = mul(t, sinT * Math.cos(phi));\nconst y = mul(b, sinT * Math.cos(phi));\nreturn normalize(add(add(x, y), mul(n, cosT)));',
          'const [t, b] = onb(n);\nconst x = mul([1, 0, 0], sinT * Math.cos(phi));\nconst y = mul([0, 0, 1], sinT * Math.sin(phi));\nreturn normalize(add(add(x, y), mul([0, 1, 0], cosT)));',
        ] },
        { find: `  // TODO: return F · G · (v·h) / ((n·v)(n·h)) as [r, g, b]
  // (or [0, 0, 0] if n·l, n·v, v·h or n·h is not positive)
  return [0, 0, 0];`, options: [
          'const nl = dot(n, l), nv = dot(n, v);\nconst vh = dot(v, h), nh = dot(n, h);\nif (nl <= 0 || nv <= 0 || vh <= 0 || nh <= 0) return [0, 0, 0];\nconst alpha = Math.max(m.rough * m.rough, 1e-3);\nconst F = F_schlick(m.color, vh);\nreturn mul(F, G_smith(nl, nv, alpha) * vh / (nv * nh));',
          'const nl = dot(n, l), nv = dot(n, v);\nconst vh = dot(v, h), nh = dot(n, h);\nif (nl <= 0 || nv <= 0 || vh <= 0 || nh <= 0) return [0, 0, 0];\nconst alpha = Math.max(m.rough * m.rough, 1e-3);\nconst F = F_schlick(m.color, vh);\nreturn mul(F, G_smith(nl, nv, alpha) * vh / (nl * nh));',
          'const nl = dot(n, l), nv = dot(n, v);\nconst vh = dot(v, h), nh = dot(n, h);\nif (nl <= 0 || nv <= 0 || vh <= 0 || nh <= 0) return [0, 0, 0];\nconst alpha = Math.max(m.rough, 1e-3);\nconst F = F_schlick(m.color, vh);\nreturn mul(F, G_smith(nl, nv, alpha) * vh / (nv * nh));',
          'const nl = dot(n, l), nv = dot(n, v);\nconst vh = dot(v, h), nh = dot(n, h);\nif (nl <= 0 || nv <= 0 || vh <= 0 || nh <= 0) return [0, 0, 0];\nconst alpha = Math.max(m.rough * m.rough, 1e-3);\nconst F = F_schlick(m.color, vh);\nreturn mul(F, G_smith(nl, nv, alpha) * nh / (nv * vh));',
        ] },
      ],
      check: `const up = [0, 1, 0];
let unit = true, below = 0, half = 0;
const N = 20000;
for (let i = 0; i < N; i++) {
  const h = sampleGGX(up, 0.3);
  if (!near(length(h), 1, 1e-6)) unit = false;
  if (h[1] < 0) below++;
  const c2 = h[1] * h[1];
  if ((1 - c2) / c2 < 0.09) half++;
}
expect(unit && below === 0, 'sampleGGX returns unit vectors in the hemisphere around n');
expect(Math.abs(half / N - 0.5) < 0.02, 'Half of the sampled facets tilt less than arctan(α) (got ' + (100 * half / N).toFixed(1) + '%; wrong if you used roughness instead of α, or forgot a square root)');
const n2 = normalize([1, 1, 0]);
let md = 1;
for (let i = 0; i < 2000; i++) md = Math.min(md, dot(sampleGGX(n2, 0.2), n2));
expect(md > 0, 'sampleGGX works for a tilted normal too (uses onb(n))');
const m = { color: [0.95, 0.64, 0.54], rough: 0.5 };
const v = normalize([-0.4, 0.8, 0.3]), hh = normalize([0.1, 1, -0.05]), l = reflect(mul(v, -1), hh);
const a = 0.25, pdf = D_ggx(dot(up, hh), a) * dot(up, hh) / (4 * dot(v, hh));
expect(near(ggxWeight(up, v, l, hh, m), div(mul(brdfMetal(up, l, v, m), dot(up, l)), pdf), 1e-4), 'ggxWeight equals f·(n·l)/pdf for a concrete sample');
expect(near(ggxWeight(up, v, reflect(mul(v, -1), normalize([0.9, 0.3, -0.4])), normalize([0.9, 0.3, -0.4]), m), [0, 0, 0], 1e-9), 'A facet facing away from the viewer (v·h ≤ 0) gives weight 0');
const white = { color: [1, 1, 1], rough: 0.7 }, vw = normalize([0.5, 0.6, 0]);
let sIS = 0;
for (let i = 0; i < 20000; i++) { const h = sampleGGX(up, 0.49); sIS += ggxWeight(up, vw, reflect(mul(vw, -1), h), h, white)[0]; }
sIS /= 20000;
let sU = 0;
for (let i = 0; i < 200000; i++) { const z = random(), r = Math.sqrt(1 - z * z), p = 2 * PI * random(); const ll = [r * Math.cos(p), z, r * Math.sin(p)]; sU += brdfMetal(up, ll, vw, white)[0] * z * 2 * PI; }
sU /= 200000;
expect(near(sIS, sU, 0.025), 'White furnace: average weight ' + sIS.toFixed(3) + ' matches the brute-force integral ' + sU.toFixed(3) + ' (an unbiased estimator)');`,
    },
    { type: 'callout', kind: 'try', title: 'Experiments', html: `<p>Add lines before <code>progressive</code> to change the scene: <code>scene.objects[1].material.rough = 0.02;</code> turns gold into a near-mirror, <code>= 1</code> into a dull satin metal. <code>scene.objects[2].material.color = [0.91, 0.92, 0.92];</code> turns copper into aluminium. Then a thought experiment: if you had sampled the bounce with cosine sampling instead and weighted it by f·(n·l)/((n·l)/π), the average would be the same, but the gold at roughness 0.02 would need tens of thousands of frames to stop sparkling. That difference is the whole point of importance sampling.</p>` },
    { type: 'quiz', q: 'Why does the weight F·G·(v·h)/((n·v)(n·h)) contain no D at all?', options: [
      { text: 'Because D is always 1 for sampled directions', why: 'D can be anything from tiny to 50,000. It does appear in both f and the pdf, which is the point.' },
      'Because we sampled h with density proportional to D(h)(n·h), so D appears in both the BRDF and the pdf and cancels',
      { text: 'Because G already includes D', why: 'G is a separate term about masking; it does not contain D.' },
    ], answer: 1, explain: 'Importance sampling puts the biggest, spikiest factor into the pdf. When the pdf matches a factor exactly, that factor cancels from the weight, and the variance it would cause disappears.' },
    { type: 'callout', kind: 'nerd', title: 'Find it in the demo renderer', html: `<p>Open the <a href="demo.html" target="_blank">demo path tracer</a> (<code>demo.html</code>) and search for <code>D_ggx</code>. Everything from this lesson and <a href="?lesson=microfacets">lesson 14</a> is there, in GLSL:</p>
<ul><li><code>D_ggx(NoH, a2)</code>, <code>G1(NoX, a2)</code> and <code>F_schlick(f0, c)</code> are your three functions from lesson 14. The demo passes <code>a2</code> = α² precomputed instead of α.</li>
<li><code>float a = max(m.rough * m.rough, 1e-3)</code>: α = roughness², clamped, exactly as here.</li>
<li><code>evalBsdf</code>, metal branch: <code>f = F_schlick(m.col, VoH) * D * G / (4.0 * NoL * NoV)</code> and <code>pdfSpec = D * NoH / (4.0 * VoH)</code>: Cook–Torrance and the GGX sampling pdf.</li>
<li><code>sampleGGX(n, a2)</code>: <code>ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2))</code>, the inverted CDF from the steps above.</li>
<li>Lacquer and plastic: <code>m.col / PI * (1.0 - Fs) + Fs * D * G / (4.0 * NoL * NoV)</code> with Fs from F0 = 0.04: the base-colour / metallic = 0 case. They choose the GGX lobe with probability <code>PSPEC</code> = 0.3 and the cosine lobe with 0.7, so their pdf is the mixture <code>PSPEC * pdfSpec + (1.0 - PSPEC) * NoL / PI</code>.</li></ul>` },
    { type: 'recap', items: [
      'Cosine sampling wastes almost every bounce on a shiny surface; sample where the BRDF is large instead.',
      'D(h)(n·h) adds up to 1 over all facet directions, so it is already a probability density for h.',
      'Importance sampling GGX: cos θ = √((1 − u₁)/(1 + (α² − 1)u₁)), φ = 2πu₂, l = reflect(−v, h), weight = F·G·(v·h)/((n·v)(n·h)).',
    ] },
    { type: 'text', html: `<p><b>Next:</b> your gold looks great under a big, soft glow. Now shrink that glow into a real sun, half a degree wide and 200,000 times brighter than the sky around it. Random bounces will almost never find it, and when one does, it lights up a single pixel like a camera flash. Lesson 16 fixes this with the two ideas inside every production renderer: aiming rays straight at the light, and multiple importance sampling.</p>` },
  ],
});
}
