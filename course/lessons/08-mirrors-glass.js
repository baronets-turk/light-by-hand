{
Course.glossary({
  'reflection': 'Light bouncing off a surface. A perfect mirror sends each incoming ray out in exactly one direction, mirrored around the surface normal.',
  'recursion': 'A function that calls itself on a smaller problem. A mirror ray asks “what do I see?”, which is the same question the camera ray asked.',
  'refraction': 'The bending of light when it crosses from one transparent material into another, because light travels at different speeds in them.',
  'index of refraction': 'How much a material slows light: n = (speed of light in vacuum) / (speed in the material). Air ≈ 1.0003, water 1.33, glass about 1.5, diamond 2.42.',
  "snell's law": 'n₁ · sin θ₁ = n₂ · sin θ₂: the rule that says how much a ray bends when it crosses from a material with index n₁ into one with index n₂.',
  'total internal reflection': 'When light inside a dense material (glass, water) hits the surface at more than the critical angle, none of it can get out: the surface becomes a perfect mirror.',
  'critical angle': 'The angle of incidence beyond which total internal reflection happens: sin θc = n₂ / n₁. About 41.8° for glass to air, 48.6° for water to air.',
  'fresnel equations': 'The exact formulas (Fresnel, 1823) for how much light a smooth boundary between two transparent materials reflects, depending on the angle and the indices of refraction.',
  "schlick's approximation": 'A cheap formula for Fresnel reflectance: F ≈ F0 + (1 − F0)(1 − cos θ)⁵. It stays within about 4 percentage points of the exact equations for glass and 6 for water; the largest gap is near 85°.',
  'f0': 'The reflectance of a surface when you look at it head-on (θ = 0). F0 = ((n₁ − n₂) / (n₁ + n₂))²: 2% for water, 4% for glass, 17% for diamond.',
  'polarization': 'The direction in which a light wave’s electric field oscillates. Reflection treats the two directions (called s and p) differently, which is why polarized sunglasses cut glare.',
  'whitted ray tracer': 'The classic recursive ray tracer (Turner Whitted, 1980): at each hit, shade with direct light and shadow rays, then recursively follow perfect reflection and refraction rays.',
  'beer-lambert law': 'Light travelling a distance x through an absorbing material is reduced by the factor e^(−σx), where e ≈ 2.718 and σ is the absorption strength per unit length, separately for each colour. Every extra unit of distance removes the same fraction of what is left.',
  'caustic': 'A bright pattern made by light focused by a curved mirror or lens: the bright line in a coffee cup, the dancing net on a pool floor, the bright spot under a glass ball.',
  'dispersion': 'The index of refraction depends slightly on wavelength (colour), so a prism or a diamond splits white light into a rainbow.',
});

const P8_GEOM = `// ---------- camera (lesson 4) ----------
function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  var u = (2 * (x + 0.5) / width - 1) * cam.tanHalf * (width / height);
  var v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, u), mul(cam.up, v)))) };
}

// ---------- shapes (lessons 5 and 6) ----------
function hitSphere(o, d, s) {
  var oc = sub(o, s.center);
  var b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius;
  var disc = b * b - c;
  if (disc < 0) return Infinity;
  var sq = Math.sqrt(disc);
  if (-b - sq > 1e-4) return -b - sq;
  if (-b + sq > 1e-4) return -b + sq;
  return Infinity;
}
function hitPlane(o, d, pl) {
  var denom = dot(d, pl.normal);
  if (Math.abs(denom) < 1e-9) return Infinity;
  var t = dot(sub(pl.point, o), pl.normal) / denom;
  return t > 1e-4 ? t : Infinity;
}
function hitBox(o, d, b) {
  var t0 = -Infinity, t1 = Infinity;
  for (var i = 0; i < 3; i++) {
    var ta = (b.min[i] - o[i]) / d[i], tb = (b.max[i] - o[i]) / d[i];
    if (ta > tb) { var s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
  }
  if (t0 > t1) return Infinity;
  if (t0 > 1e-4) return t0;
  if (t1 > 1e-4) return t1;
  return Infinity;
}
function boxNormal(b, p) {
  var best = Infinity, n = [0, 1, 0];
  for (var i = 0; i < 3; i++) {
    var lo = Math.abs(p[i] - b.min[i]), hi = Math.abs(p[i] - b.max[i]);
    if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = -1; }
    if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = 1; }
  }
  return n;
}
// nearest hit: { t, p, n, obj, front }; n always faces against d,
// front = true when the ray hit the OUTSIDE of the object (entering it)
function intersect(scene, o, d) {
  var best = null, bt = Infinity;
  for (var i = 0; i < scene.objects.length; i++) {
    var ob = scene.objects[i], t = Infinity;
    if (ob.type === 'sphere') t = hitSphere(o, d, ob);
    else if (ob.type === 'plane') t = hitPlane(o, d, ob);
    else if (ob.type === 'box') t = hitBox(o, d, ob);
    if (t < bt) { bt = t; best = ob; }
  }
  if (!best) return null;
  var p = add(o, mul(d, bt));
  var n = best.type === 'sphere' ? div(sub(p, best.center), best.radius)
        : best.type === 'plane' ? best.normal : boxNormal(best, p);
  var front = dot(n, d) < 0;
  return { t: bt, p: p, n: front ? n : mul(n, -1), obj: best, front: front };
}
`;

const P8_SHADE = `
// ---------- lighting from lesson 7 ----------
var EPS = 1e-3;
var MAX_DEPTH = 5;
var SUN_DIR = normalize([-0.5, 0.75, -0.35]);
function sky(d) {
  var c = mix([0.85, 0.88, 0.95], [0.3, 0.5, 0.9], clamp(d[1] * 1.6 + 0.1));
  return add(c, mul([1, 0.9, 0.7], 8 * Math.pow(Math.max(0, dot(d, SUN_DIR)), 800)));
}
function albedoAt(obj, p) {
  var m = obj.material;
  if (m.checker) {
    var s = Math.floor(p[0] / m.checker) + Math.floor(p[2] / m.checker);
    return (s & 1) ? m.color2 : m.color;
  }
  return m.color;
}
function inShadow(scene, p, n, toLight, maxDist) {
  var hit = intersect(scene, add(p, mul(n, EPS)), toLight);
  return hit !== null && hit.t < maxDist;
}
function lightAt(light, p) {
  if (light.dir) return { toL: light.dir, dist: Infinity, E: light.color };
  var v = sub(light.pos, p), dist = length(v);
  return { toL: div(v, dist), dist: dist, E: div(light.power, dist * dist) };
}
// Lambert + shadows + ambient: the whole of lesson 7 in one function
function directLight(scene, hit) {
  var total = scene.ambient.slice();
  for (var i = 0; i < scene.lights.length; i++) {
    var L = lightAt(scene.lights[i], hit.p);
    var cosine = Math.max(0, dot(hit.n, L.toL));
    if (cosine > 0 && !inShadow(scene, hit.p, hit.n, L.toL, L.dist)) total = add(total, mul(L.E, cosine));
  }
  return mul(albedoAt(hit.obj, hit.p), total);
}
var FLOOR = { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.8, 0.8, 0.8], color2: [0.12, 0.12, 0.14], checker: 0.7 } };
var SUN = { dir: SUN_DIR, color: [1.0, 0.95, 0.85] };
`;

const P8_LAKE = `
// ---------- a still lake ----------
var scene = { ambient: [0.12, 0.14, 0.2], lights: [{ dir: normalize([-0.5, 0.6, 0.65]), color: [1.0, 0.95, 0.85] }], objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.3, 0.35, 0.4], mirror: 1 } },
  { type: 'sphere', center: [-1.3, 0.75, -1.2], radius: 0.6, material: { color: [0.85, 0.15, 0.1] } },
  { type: 'sphere', center: [0.2, 1.0, -2.2], radius: 0.8, material: { color: [0.9, 0.75, 0.2] } },
  { type: 'sphere', center: [1.5, 0.55, -0.6], radius: 0.45, material: { color: [0.15, 0.35, 0.85] } },
] };
var cam = makeCamera([0, 1.1, 3.5], [0, 0.6, -1], 45);
`;

const P8_MIRRORS = `
// ---------- the mirror scene ----------
var scene = { ambient: [0.1, 0.12, 0.17], lights: [SUN], objects: [
  FLOOR,
  { type: 'sphere', center: [-1.0, 0.75, -0.5], radius: 0.75, material: { color: [0.95, 0.95, 0.95], mirror: 0.92 } },
  { type: 'sphere', center: [0.95, 0.6, 0.05], radius: 0.6, material: { color: [1.0, 0.76, 0.33], mirror: 1 } },
  { type: 'sphere', center: [0.25, 0.35, -1.55], radius: 0.35, material: { color: [0.85, 0.15, 0.1] } },
  { type: 'sphere', center: [-0.05, 0.22, 0.95], radius: 0.22, material: { color: [0.15, 0.35, 0.85] } },
] };
var cam = makeCamera([0, 1.3, 4.2], [0, 0.55, 0], 42);
`;

const P8_POOL = `
// ---------- a pool: posts standing in water ----------
var POOL_FLOOR = { type: 'plane', point: [0, -1.5, 0], normal: [0, 1, 0], material: { color: [0.8, 0.9, 0.9], color2: [0.15, 0.4, 0.5], checker: 0.5 } };
var posts = [
  { type: 'box', min: [-1.9, -1.5, -0.6], max: [-1.5, 0.8, -0.2], material: { color: [0.85, 0.2, 0.1] } },
  { type: 'box', min: [-0.2, -1.5, -1.6], max: [0.2, 1.0, -1.2], material: { color: [0.95, 0.8, 0.25] } },
  { type: 'sphere', center: [1.4, 0.0, 0.0], radius: 0.55, material: { color: [0.9, 0.9, 0.9] } },
];
var WATER = { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [1, 1, 1], water: 1.33 } };
// above the water: posts + water surface. Below: posts + pool floor.
var scene = { ambient: [0.14, 0.16, 0.2], lights: [SUN], objects: posts.concat([WATER]) };
var pool = { ambient: [0.14, 0.16, 0.2], lights: [SUN], objects: posts.concat([POOL_FLOOR]) };
var cam = makeCamera([0, 1.3, 3.6], [0, -0.35, -0.4], 55);
`;

const P8_GLASS = `
// ---------- the Whitted scene: mirror, glass, checkerboard ----------
var scene = { ambient: [0.1, 0.12, 0.17], lights: [SUN], objects: [
  FLOOR,
  { type: 'sphere', center: [-1.05, 0.75, -0.6], radius: 0.75, material: { color: [0.95, 0.95, 0.95], mirror: 0.92 } },
  { type: 'sphere', center: [0.85, 0.7, 0.35], radius: 0.7, material: { color: [1, 1, 1], glass: 1.5 } },
  { type: 'sphere', center: [0.45, 0.35, -1.7], radius: 0.35, material: { color: [0.85, 0.15, 0.1] } },
  { type: 'sphere', center: [-0.35, 0.22, 0.95], radius: 0.22, material: { color: [0.15, 0.35, 0.85] } },
] };
var cam = makeCamera([0, 1.3, 4.2], [0, 0.55, 0], 42);
`;

const P8_SCHLICK = `
// ---------- your Fresnel from the previous exercise ----------
function schlick(cosTheta, n1, n2) {
  var r0 = (n1 - n2) / (n1 + n2);
  r0 = r0 * r0;
  return r0 + (1 - r0) * Math.pow(1 - cosTheta, 5);
}
`;

const P8_COLORED = `
// ---------- coloured glass ----------
scene.objects[2].material = { color: [1, 1, 1], glass: 1.5, absorb: [1.1, 0.12, 0.8] };          // green glass
scene.objects.push({ type: 'sphere', center: [-0.12, 0.3, -0.15], radius: 0.3, material: { color: [1, 1, 1], glass: 1.5, absorb: [0.05, 0.7, 2.2] } });  // amber glass
`;

const sh = api => ({ ink: api.css('--ink'), mute: api.css('--mute'), line: api.css('--line'), ray: api.css('--ray'), nrm: api.css('--nrm'), ok: api.css('--ok'), bad: api.css('--bad'), vio: api.css('--vio'), panel: api.css('--panel') });
const f2 = v => (+v).toFixed(2);
const f3 = v => (+v).toFixed(3);
const fIdx = n => (Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 ? n.toFixed(2) : n.toFixed(3));
const vec2s = v => `(${f2(v[0])}, ${f2(v[1])})`;
const fresnel = (n1, n2, cosI) => {
  const sinT = n1 / n2 * Math.sqrt(Math.max(0, 1 - cosI * cosI));
  if (sinT >= 1) return { R: 1, Rs: 1, Rp: 1, tir: true, cosT: 0 };
  const cosT = Math.sqrt(1 - sinT * sinT);
  const rs = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
  const rp = (n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI);
  return { Rs: rs * rs, Rp: rp * rp, R: (rs * rs + rp * rp) / 2, tir: false, cosT };
};
const schlickW = (n1, n2, cosI) => {
  const r0 = ((n1 - n2) / (n1 + n2)) ** 2;
  let c = cosI;
  if (n1 > n2) {
    const s2 = (n1 / n2) ** 2 * (1 - cosI * cosI);
    if (s2 >= 1) return 1;
    c = Math.sqrt(1 - s2);
  }
  return r0 + (1 - r0) * Math.pow(1 - c, 5);
};

Course.lesson({
  id: 'mirrors-glass',
  num: 8,
  part: 'Ray tracing',
  title: 'Mirrors and recursion',
  minutes: 40,
  summary: 'The mirror formula, and a shading function that calls itself: a mirror ball over a checkerboard that reflects the whole scene.',
  goals: [
    'derive and code the mirror formula r = d − 2(d · n)n',
    'trace rays recursively and explain why a depth limit is needed',
    'blend a surface\'s own colour with what its mirror ray sees',
  ],
  blocks: [
    { type: 'text', html: `<p>In the last lesson every ray died at the first surface it touched: shade, done. That is enough for chalk and paint. It is useless for a mirror, because a mirror has no colour of its own: <b>what you see in a mirror is whatever its reflected ray sees</b>.</p>
<p>So the trick of this lesson is tiny in code and huge in effect: when a ray hits a mirror, the shading function calls <i>itself</i> with a new ray. The next lesson uses the same trick for glass.</p>` },

    { type: 'h', text: 'The mirror formula' },
    { type: 'text', html: `<p>A flat mirror obeys one rule you learned in school: <b>angle in = angle out</b>, measured from the [[surface normal]]. In vector form, think of the incoming direction <b>d</b> as two pieces: a part sliding <i>along</i> the surface, and a part going <i>into</i> it. The mirror keeps the sliding part and flips the into part. That is all a mirror does.</p>` },
    { type: 'widget', title: 'Take a ray apart', caption: 'Drag the orange knob to change the incoming ray; tilt the mirror with the slider. Green: the part of d along the surface (kept). Violet: the part of d along the normal (flipped). The reflected ray r is green + flipped violet.', setup(el, api) {
      const st = { a: -50, tilt: 0 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'mirror tilt', min: -30, max: 30, step: 1, value: 0, format: v => Math.round(v) + '°', onInput: v => { st.tilt = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const vecs = () => {
        const tr = st.tilt * Math.PI / 180, n = [Math.sin(tr), Math.cos(tr)];
        const ar = (st.a + st.tilt) * Math.PI / 180, from = [Math.sin(ar), Math.cos(ar)];
        const d = [-from[0], -from[1]];
        const dn = d[0] * n[0] + d[1] * n[1];
        const dp = [dn * n[0], dn * n[1]], dl = [d[0] - dp[0], d[1] - dp[1]];
        const r = [d[0] - 2 * dn * n[0], d[1] - 2 * dn * n[1]];
        return { n, d, dn, dp, dl, r, from };
      };
      const upd = () => {
        const v = vecs();
        ro.innerHTML = `d = <b>${vec2s(v.d)}</b> · n = <b>${vec2s(v.n)}</b> · d · n = <b>${f3(v.dn)}</b> · (d·n)n = <b>${vec2s(v.dp)}</b> · r = d − 2(d·n)n = <b>${vec2s(v.r)}</b> · |r| = <b>${f3(Math.hypot(v.r[0], v.r[1]))}</b> · angle in = angle out = <b>${Math.abs(st.a).toFixed(0)}°</b>`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const C = [W * 0.5, H * 0.62], R = Math.min(W * 0.36, H * 0.52);
        f.C = C; f.R = R;
        const v = vecs();
        const P = (x, y, s = R) => [C[0] + x * s, C[1] - y * s];
        const tg = [v.n[1], -v.n[0]];
        api.line(g, P(-tg[0] * 1.4, -tg[1] * 1.4), P(tg[0] * 1.4, tg[1] * 1.4), k.ink, 3);
        for (let i = -10; i <= 10; i++) {
          const a = P(tg[0] * i * 0.13, tg[1] * i * 0.13), b = P(tg[0] * i * 0.13 - v.n[0] * 0.08 - tg[0] * 0.06, tg[1] * i * 0.13 - v.n[1] * 0.08 - tg[1] * 0.06);
          api.line(g, a, b, k.mute, 1);
        }
        api.line(g, P(0, 0), P(v.n[0] * 1.1, v.n[1] * 1.1), k.mute, 1, [4, 4]);
        api.arrow(g, P(0, 0), P(v.n[0] * 0.45, v.n[1] * 0.45), k.nrm, 2.5);
        api.text(g, 'n', ...P(v.n[0] * 0.53, v.n[1] * 0.53), k.nrm, 'center', 14, 700);
        const K = P(v.from[0], v.from[1]);
        api.arrow(g, K, P(0, 0), k.ray, 3);
        api.text(g, 'd', ...P(v.from[0] * 0.55 - v.n[0] * 0.0 + 0.06, v.from[1] * 0.55 + 0.06), k.ray, 'center', 14, 700);
        api.line(g, P(0, 0), P(v.d[0], v.d[1]), k.ray, 1.2, [5, 5]);
        api.arrow(g, P(0, 0), P(v.dl[0], v.dl[1]), k.ok, 2.5);
        api.arrow(g, P(v.dl[0], v.dl[1]), P(v.d[0], v.d[1]), k.vio, 2);
        api.arrow(g, P(v.dl[0], v.dl[1]), P(v.r[0], v.r[1]), k.vio, 2);
        api.text(g, '(d·n)n', ...P(v.dl[0] + 0.1, (v.dl[1] + v.d[1]) / 2), k.vio, 'left', 12);
        api.text(g, '−(d·n)n', ...P(v.dl[0] + 0.1, (v.dl[1] + v.r[1]) / 2), k.vio, 'left', 12);
        api.arrow(g, P(0, 0), P(v.r[0], v.r[1]), k.ray, 3);
        api.text(g, 'r', ...P(v.r[0] * 1.08, v.r[1] * 1.08), k.ray, 'center', 14, 700);
        api.knob(g, K, k.ray);
      }, { height: 340 });
      api.drag(f, () => f.C ? [{ x: f.C[0] + vecs().from[0] * f.R, y: f.C[1] - vecs().from[1] * f.R, set: (x, y) => {
        const a = Math.atan2(x - f.C[0], f.C[1] - y) * 180 / Math.PI - st.tilt;
        st.a = Math.max(-85, Math.min(85, a)); upd();
      } }] : []);
      upd();
    } },
    { type: 'steps', title: 'Deriving r = d − 2(d · n)n', items: [
      { title: 'Split d in two', html: `<p>The part of <b>d</b> along the normal is <code>(d · n) n</code>: the dot product says <i>how much</i> of d points along n (a negative number here, since d goes into the surface), and multiplying by n turns that amount back into a vector. Call it <b>d⊥</b> (the mark ⊥ means "perpendicular to the surface"; this is the violet arrow in the widget). What is left, <b>d∥ = d − d⊥</b> (∥ means "parallel to the surface"; the green arrow), slides along the surface.</p>` },
      { title: 'The mirror rule', html: `<p>A mirror keeps the sliding part and reverses the into-the-surface part: <code>r = d∥ − d⊥</code>.</p>` },
      { title: 'Substitute', html: `<p><code>r = (d − d⊥) − d⊥ = d − 2 d⊥ = d − 2 (d · n) n</code>. One dot product, one multiply, one subtract. It needs <b>n</b> to be a unit vector, otherwise d·n is not "how much".</p>` },
      { title: 'Check with numbers', html: `<p>A ray going down-right at 45°: d = (0.707, −0.707), floor normal n = (0, 1). Then d · n = −0.707, and r = (0.707, −0.707) − 2 · (−0.707) · (0, 1) = (0.707, 0.707). It leaves up-right at 45°, same length. Angle in = angle out.</p>` },
    ] },
    { type: 'math', formula: `r = d − 2 <span class="hl">(d · n)</span> n`, legend: [
      ['d', 'the incoming ray direction (unit vector, pointing <i>towards</i> the surface)'],
      ['n', 'the unit [[surface normal]] at the hit point'],
      ['d · n', 'how much of d points along the normal (negative when d goes into the surface)'],
      ['r', 'the reflected direction; also a unit vector'],
    ], caption: 'The reflection formula. It works with either orientation of n (try replacing n by −n: the two minus signs cancel).' },
    { type: 'code', id: 'reflect', title: 'Write reflect()', canvas: [320, 180],
      task: `<p>Write <code>reflect(d, n)</code> returning <code>d − 2 (d · n) n</code>. (The runtime has a built-in <code>reflect</code>; yours replaces it.)</p>
<p>The render code below shows a "still lake": the ground is a perfect mirror. For each ray that hits it, the code reflects the ray once and shows what the reflected ray sees. With the placeholder <code>reflect</code> (which returns <code>d</code> unchanged), the ray just carries on into the ground.</p>`,
      prelude: P8_GEOM + P8_SHADE + P8_LAKE,
      starter: `function reflect(d, n) {
  // TODO: d minus 2 times (d · n) times n
  return d;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (hit.obj.material.mirror) {
    // one bounce: what does the mirror's reflected ray see?
    var r = reflect(ray.d, hit.n);
    var hit2 = intersect(scene, add(hit.p, mul(hit.n, EPS)), r);
    var seen = hit2 ? directLight(scene, hit2) : sky(r);
    return mul(seen, 0.8);
  }
  return directLight(scene, hit);
}, { gamma: true });`,
      solution: `function reflect(d, n) {
  return sub(d, mul(n, 2 * dot(d, n)));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (hit.obj.material.mirror) {
    var r = reflect(ray.d, hit.n);
    var hit2 = intersect(scene, add(hit.p, mul(hit.n, EPS)), r);
    var seen = hit2 ? directLight(scene, hit2) : sky(r);
    return mul(seen, 0.8);
  }
  return directLight(scene, hit);
}, { gamma: true });`,
      hints: [
        '<code>dot(d, n)</code> is a number; <code>mul(n, number)</code> scales the normal.',
        '<code>return sub(d, mul(n, 2 * dot(d, n)));</code>',
      ],
      slots: [
        { find: `  // TODO: d minus 2 times (d · n) times n
  return d;`, options: ['return sub(d, mul(n, 2 * dot(d, n)));', 'return add(d, mul(n, 2 * dot(d, n)));', 'return sub(d, mul(n, dot(d, n)));', 'return sub(n, mul(d, 2 * dot(d, n)));'] },
      ],
      check: `const __s = Math.SQRT1_2;
expect(near(reflect([__s, -__s, 0], [0, 1, 0]), [__s, __s, 0]), 'A ray going down-right at 45° onto a floor leaves up-right at 45°');
expect(near(reflect([0, -1, 0], [0, 1, 0]), [0, 1, 0]), 'Straight down onto a floor: straight back up');
expect(near(reflect([1, 0, 0], [0, 1, 0]), [1, 0, 0]), 'A ray sliding exactly along the floor is unchanged');
expect(near(reflect([0, 0, -1], [0, __s, __s]), [0, 1, 0]), 'A mirror tilted at 45° turns a horizontal ray straight up: a periscope');
const __r = reflect(normalize([0.3, -0.8, 0.5]), normalize([0.2, 1, -0.1]));
expect(near(length(__r), 1), 'The reflected direction is still a unit vector');`,
    },

    { type: 'h', text: 'Recursion: what does the mirror see?' },
    { type: 'text', html: `<p>Your lake reflects once. But what if the reflected ray hits <i>another</i> mirror? Then we need what <i>that</i> mirror sees, and so on. The question "what colour comes along this ray?" is the same at every bounce, so the natural code is a function that calls itself: [[recursion]].</p>` },
    { type: 'steps', title: 'trace(scene, o, d, depth)', items: [
      { title: '1. Too deep? Stop.', html: `<p><code>depth</code> counts the bounces so far: the camera ray starts with 0, and every recursive call passes <code>depth + 1</code>. If <code>depth &gt; MAX_DEPTH</code>, return black. Without this, two facing mirrors would send a ray back and forth forever, and the program would crash with "maximum call stack size exceeded".</p>` },
      { title: '2. Find the hit', html: `<p><code>hit = intersect(scene, o, d)</code>. Nothing hit? Return <code>sky(d)</code>.</p>` },
      { title: '3. Local light', html: `<p>Compute the lesson 7 shading at the hit: <code>directLight(scene, hit)</code> (Lambert, shadows, ambient).</p>` },
      { title: '4. Mirror? Recurse.', html: `<p>If the material is a mirror, compute <code>r = reflect(d, n)</code> and ask the same question again for the new ray: <code>trace(scene, p + n·EPS, r, depth + 1)</code>. The start point is lifted off the surface by <code>EPS</code>, as for the shadow rays of lesson 7, so the new ray does not hit the mirror it starts on. What comes back is what the mirror shows.</p>` },
    ] },
    { type: 'widget', title: 'Depth limit, live', caption: 'Three mirror balls reflecting each other. Slide the maximum depth: at 0, mirrors show nothing; each extra level adds one more generation of reflections inside reflections. Magenta marks rays that were cut off by the limit.', setup(el, api) {
      const V = api.v;
      const RW = 176, RH = 99;
      const st = { max: 2, mark: true };
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const octx = off.getContext('2d');
      const camPos = [0, 1.25, 3.2], look = [0, 0.45, -0.35];
      const fw = V.normalize(V.sub(look, camPos)), rt = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), th = Math.tan(21 * Math.PI / 180);
      const sph = [
        { c: [-0.56, 0.5, 0], r: 0.5, m: 1 }, { c: [0.56, 0.5, 0], r: 0.5, m: 1 }, { c: [0, 0.5, -0.97], r: 0.5, m: 1 },
        { c: [0.0, 0.18, 0.75], r: 0.18, m: 0, col: [0.85, 0.15, 0.1] }, { c: [-1.25, 0.25, 0.6], r: 0.25, m: 0, col: [0.15, 0.35, 0.85] },
      ];
      const Ld = V.normalize([-0.4, 0.8, 0.45]);
      let rays = 0, cut = 0;
      const hit = (o, d) => {
        let best = Infinity, obj = null;
        for (const s of sph) {
          const oc = V.sub(o, s.c), b = V.dot(oc, d), q = b * b - (V.dot(oc, oc) - s.r * s.r);
          if (q < 0) continue;
          const t = -b - Math.sqrt(q);
          if (t > 1e-4 && t < best) { best = t; obj = s; }
        }
        if (d[1] < -1e-9) { const t = -o[1] / d[1]; if (t > 1e-4 && t < best) { best = t; obj = 'floor'; } }
        return obj ? { t: best, obj } : null;
      };
      const trace = (o, d, depth) => {
        rays++;
        const h = hit(o, d);
        if (!h) return V.mix([0.85, 0.88, 0.95], [0.3, 0.5, 0.9], Math.min(1, Math.max(0, d[1] * 1.6 + 0.1)));
        const p = V.add(o, V.mul(d, h.t));
        if (h.obj === 'floor') {
          const c = (Math.floor(p[0] / 0.5) + Math.floor(p[2] / 0.5)) & 1 ? [0.12, 0.12, 0.14] : [0.8, 0.8, 0.8];
          return V.mul(c, Math.max(0, Ld[1]) * 0.9 + 0.15);
        }
        const n = V.div(V.sub(p, h.obj.c), h.obj.r);
        if (!h.obj.m) return V.mul(h.obj.col, Math.max(0, V.dot(n, Ld)) * 0.9 + 0.15);
        if (depth >= st.max) { cut++; return st.mark ? [1, 0, 1] : [0, 0, 0]; }
        const r = V.sub(d, V.mul(n, 2 * V.dot(d, n)));
        return V.mul(trace(V.add(p, V.mul(n, 1e-4)), r, depth + 1), 0.9);
      };
      const paint = () => {
        rays = 0; cut = 0;
        const img = octx.createImageData(RW, RH);
        for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
          const u = (2 * (x + 0.5) / RW - 1) * th * RW / RH, v = (1 - 2 * (y + 0.5) / RH) * th;
          const d = V.normalize(V.add(fw, V.add(V.mul(rt, u), V.mul(up, v))));
          const s = V.toSRGB(trace(camPos, d, 0)), i = (y * RW + x) * 4;
          img.data[i] = s[0] * 255; img.data[i + 1] = s[1] * 255; img.data[i + 2] = s[2] * 255; img.data[i + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      };
      const ctl = api.controls(el);
      ctl.slider({ label: 'MAX_DEPTH (bounces allowed)', min: 0, max: 8, step: 1, value: st.max, format: v => String(Math.round(v)), onInput: v => { st.max = Math.round(v); paint(); f.redraw(); upd(); } });
      ctl.check({ label: 'show cut-off rays in magenta', value: true, onChange: v => { st.mark = v; paint(); f.redraw(); } });
      const ro = api.readout(el);
      const upd = () => { ro.innerHTML = `rays traced: <b>${rays.toLocaleString()}</b> for ${(RW * RH).toLocaleString()} pixels (<b>${(rays / RW / RH).toFixed(2)}</b> per pixel) · rays cut off by the limit: <b>${cut.toLocaleString()}</b>`; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const s = Math.min(W / RW, H / RH), w = RW * s, h = RH * s;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, (W - w) / 2, (H - h) / 2, w, h);
      }, { height: 300 });
      paint(); upd();
    } },
    { type: 'callout', kind: 'intuition', title: 'Why a small depth is enough', html: `<p>Each bounce off a real mirror loses some light (a good silvered mirror keeps about 95%, polished steel about 60%), and each generation of reflections is smaller on screen. After four or five bounces, what is left is tiny and dim. In the widget, look how few magenta pixels remain at depth 5. Renderers typically stop at 5–10 bounces, or decide randomly when to stop (a trick called Russian roulette that you will meet with path tracing).</p>` },
    { type: 'text', html: `<p>One more piece before you code it. Real mirrors are not perfect: a silver ball keeps 92% of the light, and a gold ball reflects red and green much more than blue. So the colour of a mirror hit is a blend of two things: the ordinary lesson 7 shading at that point ("local"), and the reflection multiplied by the material colour. The material stores the share of the reflection as a number <code>mirror</code> from 0 (matte) to 1 (perfect mirror):</p>
<p><code>(1 − mirror) · local + mirror · colour ⊙ reflected</code></p>
<p>(⊙ is the channel-by-channel product from lesson 7: red times red, green times green, blue times blue.) Play with the blend:</p>` },
    { type: 'widget', title: 'Mirror strength', caption: 'Left: the ordinary shading at the hit (“local”). Middle: what the reflected ray sees, multiplied by the mirror’s tint (the material colour). Right: the blend. Slide the mirror strength from 0 (matte) to 1 (perfect mirror) and change the tint.', setup(el, api) {
      const seenP = { sky: ['blue sky', [0.5, 0.68, 1]], red: ['a red ball', [0.7, 0.1, 0.07]], white: ['a white floor tile', [0.8, 0.8, 0.8]] };
      const tintP = { white: ['white (perfect)', [1, 1, 1]], silver: ['silver', [0.95, 0.95, 0.95]], gold: ['gold', [1, 0.76, 0.33]], copper: ['copper', [0.95, 0.64, 0.54]] };
      const local = [0.3, 0.3, 0.32];
      const st = { k: 0.5, seen: 'sky', tint: 'gold' };
      const ctl = api.controls(el);
      ctl.slider({ label: 'mirror strength', min: 0, max: 1, step: 0.01, value: st.k, format: v => (+v).toFixed(2), onInput: v => { st.k = v; f.redraw(); upd(); } });
      ctl.select({ label: 'the mirror sees', options: Object.keys(seenP).map(k => [k, seenP[k][0]]), value: st.seen, onChange: v => { st.seen = v; f.redraw(); upd(); } });
      ctl.select({ label: 'tint (material colour)', options: Object.keys(tintP).map(k => [k, tintP[k][0]]), value: st.tint, onChange: v => { st.tint = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const calc = () => {
        const s = seenP[st.seen][1], t = tintP[st.tint][1];
        const refl = s.map((v, i) => v * t[i]);
        return { s, t, refl, res: local.map((v, i) => (1 - st.k) * v + st.k * refl[i]) };
      };
      const css = c => { const s = api.v.toSRGB(c); return `rgb(${Math.round(s[0] * 255)},${Math.round(s[1] * 255)},${Math.round(s[2] * 255)})`; };
      const upd = () => {
        const c = calc();
        ro.innerHTML = ['red', 'green', 'blue'].map((nm, i) => `${nm}: (1 − ${f2(st.k)}) · ${f2(local[i])} + ${f2(st.k)} · ${f2(c.t[i])} × ${f2(c.s[i])} = <b>${f3(c.res[i])}</b>`).join('<br>');
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const c = calc();
        const s = Math.min(H * 0.5, W * 0.17), y0 = H * 0.45 - s / 2, gap = (W - 3 * s) / 4;
        [[local, 'local', `× ${f2(1 - st.k)}`], [c.refl, 'tint ⊙ seen', `× ${f2(st.k)}`], [c.res, 'result', '']].forEach(([col, lab, w], i) => {
          const x = gap + i * (s + gap);
          g.fillStyle = css(col); g.fillRect(x, y0, s, s);
          g.strokeStyle = k.line; g.lineWidth = 1; g.strokeRect(x, y0, s, s);
          api.text(g, lab, x + s / 2, y0 + s + 16, k.ink, 'center', 12);
          if (w) api.text(g, w, x + s / 2, y0 + s + 32, k.mute, 'center', 12);
        });
        api.text(g, '+', gap + s + gap / 2, y0 + s / 2, k.ink, 'center', 18, 700);
        api.text(g, '=', gap + 2 * s + gap * 1.5, y0 + s / 2, k.ink, 'center', 18, 700);
      }, { height: 200 });
      upd();
    } },
    { type: 'code', id: 'mirror-trace', title: 'A recursive mirror tracer', canvas: [320, 180],
      task: `<p>Write <code>trace(scene, o, d, depth)</code> as in the steps above. The scene has a silver ball (<code>mirror: 0.92</code>), a gold ball (<code>mirror: 1</code> with a gold colour), two matte balls and a checkerboard floor. Available: <code>intersect</code>, <code>sky(d)</code>, <code>directLight(scene, hit)</code>, <code>reflect</code>, <code>EPS</code> and <code>MAX_DEPTH = 5</code>.</p>
<p>For a material with <code>mirror</code>, return <code>(1 − mirror) · local + mirror · color ⊙ trace(reflected ray, depth + 1)</code>; for other materials just <code>local</code>. In code ⊙ is <code>mul(a, b)</code> with two colours.</p>`,
      prelude: P8_GEOM + P8_SHADE + P8_MIRRORS,
      starter: `function trace(scene, o, d, depth) {
  // TODO 1: if depth > MAX_DEPTH, return black
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;
  var local = directLight(scene, hit);
  // TODO 2: if m.mirror, reflect d around hit.n, trace that ray from
  //         hit.p + hit.n * EPS with depth + 1, and blend:
  //         (1 - m.mirror) * local + m.mirror * (m.color ⊙ reflected)
  return local;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      solution: `function trace(scene, o, d, depth) {
  if (depth > MAX_DEPTH) return [0, 0, 0];          // stop runaway recursion
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;
  var local = directLight(scene, hit);
  if (!m.mirror) return local;
  var r = reflect(d, hit.n);
  var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), r, depth + 1);
  return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      hints: [
        'First line: <code>if (depth &gt; MAX_DEPTH) return [0, 0, 0];</code>',
        'The reflected ray: <code>var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1);</code>',
        '<code>return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));</code> (and return <code>local</code> early when there is no mirror).',
      ],
      slots: [
        { find: `  // TODO 1: if depth > MAX_DEPTH, return black`, options: ['if (depth > MAX_DEPTH) return [0, 0, 0];', 'if (depth < MAX_DEPTH) return [0, 0, 0];', 'if (depth > MAX_DEPTH) return sky(d);', 'if (depth > MAX_DEPTH) return [1, 1, 1];'] },
        { find: `  // TODO 2: if m.mirror, reflect d around hit.n, trace that ray from
  //         hit.p + hit.n * EPS with depth + 1, and blend:
  //         (1 - m.mirror) * local + m.mirror * (m.color ⊙ reflected)
  return local;`, options: [
          'if (!m.mirror) return local;\nvar origin = add(hit.p, mul(hit.n, EPS));\nvar seen = trace(scene, origin, reflect(d, hit.n), depth + 1);\nvar tinted = mul(m.color, seen);\nreturn add(mul(local, 1 - m.mirror), mul(tinted, m.mirror));',
          'if (!m.mirror) return local;\nvar origin = sub(hit.p, mul(hit.n, EPS));\nvar seen = trace(scene, origin, reflect(d, hit.n), depth + 1);\nvar tinted = mul(m.color, seen);\nreturn add(mul(local, 1 - m.mirror), mul(tinted, m.mirror));',
          'if (!m.mirror) return local;\nvar origin = add(hit.p, mul(hit.n, EPS));\nvar seen = trace(scene, origin, reflect(d, hit.n), depth + 1);\nvar tinted = mul(m.color, seen);\nreturn add(mul(local, m.mirror), mul(tinted, 1 - m.mirror));',
          'if (!m.mirror) return local;\nvar origin = add(hit.p, mul(hit.n, EPS));\nvar seen = trace(scene, origin, reflect(d, hit.n), depth + 1);\nvar tinted = mul(seen, m.mirror);\nreturn add(mul(local, 1 - m.mirror), mul(tinted, m.mirror));',
        ] },
      ],
      check: `const __mir = (k) => ({ type: 'sphere', center: [0, 0, -3], radius: 1, material: { color: [1, 1, 1], mirror: k } });
const __sc = { ambient: [0, 0, 0], lights: [], objects: [__mir(1)] };
expect(near(trace(__sc, [0, 0, 0], [0, 0, -1], 0), sky([0, 0, 1]), 1e-4), 'A perfect white mirror ball hit head-on shows the sky behind the camera');
expect(near(trace(__sc, [0, 0, 0], [0, 0, -1], MAX_DEPTH + 1), [0, 0, 0]), 'Past MAX_DEPTH, trace returns black without looking');
const __half = { ambient: [0.2, 0.2, 0.2], lights: [], objects: [__mir(0.5)] };
expect(near(trace(__half, [0, 0, 0], [0, 0, -1], 0), add(mul([0.2, 0.2, 0.2], 0.5), mul(sky([0, 0, 1]), 0.5)), 1e-4), 'mirror: 0.5 blends half the local light (0.2 ambient) with half the reflection');
const __gold = { ambient: [0, 0, 0], lights: [], objects: [{ type: 'sphere', center: [0, 0, -3], radius: 1, material: { color: [1, 0.5, 0], mirror: 1 } }] };
expect(near(trace(__gold, [0, 0, 0], [0, 0, -1], 0), mul(sky([0, 0, 1]), [1, 0.5, 0]), 1e-4), 'A coloured mirror tints what it reflects (gold: no blue)');
const __hall = { ambient: [0, 0, 0], lights: [], objects: [
  { type: 'plane', point: [0, 0, -1], normal: [0, 0, 1], material: { color: [1, 1, 1], mirror: 1 } },
  { type: 'plane', point: [0, 0, 1], normal: [0, 0, -1], material: { color: [1, 1, 1], mirror: 1 } }] };
const __inf = trace(__hall, [0, 0, 0], [0, 0, -1], 0);
expect(Array.isArray(__inf) && __inf.every(isFinite), 'Two facing mirrors: the recursion stops at the depth limit instead of running forever');`,
    },
    { type: 'quiz', q: 'A ray going in direction d = (0.6, −0.8, 0) hits a floor with normal n = (0, 1, 0). Where does it go next?', options: [
      { text: '(−0.6, 0.8, 0)', why: 'That is −d: the ray straight back where it came from. Only a ray hitting head-on does that.' },
      '(0.6, 0.8, 0)',
      { text: '(0.6, −0.8, 0)', why: 'That is d unchanged: the ray would pass through the floor.' },
      { text: '(0, 1, 0)', why: 'That is the normal. A mirror keeps the sideways part of the ray.' },
    ], answer: 1, explain: 'd · n = −0.8, so r = d − 2(−0.8)(0, 1, 0) = (0.6, −0.8 + 1.6, 0) = (0.6, 0.8, 0). Sideways part kept, vertical part flipped.' },
    { type: 'quiz', q: 'Two mirrors face each other and a ray bounces between them forever. What does the depth limit do?', options: [
      { text: 'It makes the mirrors less shiny', why: 'The mirror strength is a separate number. The depth limit only counts how many times trace() has called itself.' },
      'It stops trace() from calling itself after a fixed number of bounces, so the program ends',
      { text: 'It moves the ray origin off the surface', why: 'That is the small EPS step, which stops a new ray from hitting the surface it starts on.' },
    ], answer: 1, explain: 'Each call passes depth + 1. When depth reaches the limit, trace() returns a colour without making a new ray. The deepest reflections lose a little light, which you cannot see after a few bounces.' },

    { type: 'recap', items: [
      'A mirror keeps the sideways part of a ray and flips the part along the normal: r = d − 2(d · n)n.',
      'A mirror has no colour of its own; trace() calls itself to find what the mirror sees. That is [[recursion]].',
      'A depth limit stops the recursion, and the new ray starts a small step EPS off the surface.',
      'The colour of a shiny surface is a blend: its own shaded colour and what the mirror ray returns.',
    ] },
    { type: 'text', html: `<p><b>Next: glass.</b> A mirror sends the ray back. Glass lets most of it through, and bends it on the way. The next lesson has three new ideas, one per section: how a ray bends, how much of the light is reflected instead, and how the two combine into a glass ball.</p>` },
  ],
});

Course.lesson({
  id: 'glass',
  num: 9,
  part: 'Ray tracing',
  title: 'Glass',
  minutes: 55,
  summary: 'Snell’s law, Fresnel and absorption: the 1980 Whitted ray tracer, with a mirror ball and a glass ball over a checkerboard.',
  goals: [
    'bend rays with [[snell\'s law]] and detect [[total internal reflection]]',
    'compute how much glass reflects with the [[fresnel equations]] and [[schlick\'s approximation]]',
    'build a [[whitted ray tracer]] with a glass sphere, and tint glass with the [[beer-lambert law]]',
  ],
  blocks: [
    { type: 'text', html: `<p>In <a href="?lesson=mirrors-glass">lesson 8</a> a mirror had no colour of its own, so <code>trace()</code> called itself to find what the mirror sees. Glass works the same way, with one difference: the ray goes <i>through</i> and bends. By the end of this lesson you will have rebuilt one of the most famous images in graphics.</p>` },

    { type: 'h', text: 'Refraction: light changes speed' },
    { type: 'text', html: `<p>Put a straw in a glass of water and it looks broken at the surface. Light is not taking a shortcut; it is <b>changing speed</b>. In water light travels at about 225,000 km/s instead of 300,000. The ratio is the material's [[index of refraction]]: 300,000 / 225,000 ≈ 1.33. The slower the light, the higher the index.</p>
<figure class="tfig" data-fig="beam-swings"><svg viewBox="2 17 216 143" role="img" aria-label="A beam of light enters water at a slant; the lines across it, one per wave crest, bunch up in the water, and the beam turns towards the dashed normal.">
<rect x="12" y="85" width="196" height="65" fill="var(--nrm)" fill-opacity=".08"/>
<line x1="12" y1="85" x2="208" y2="85" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="90" y1="52" x2="90" y2="118" stroke="var(--nrm)" stroke-width="1.25" stroke-dasharray="4 3"/>
<path d="M62.4 61.9L85.6 34.3M76.2 73.4L99.4 45.9M90 85L113.1 57.4M97.8 96.1L113.5 85L126.9 69M105.6 107.1L137 85L140.7 80.6M113.4 118.2L150.8 91.8M121.2 129.3L158.6 102.9" fill="none" stroke="var(--ink)" stroke-width="1.25"/>
<path d="M21.1 27.1L90 85L126.3 136.5M77.1 27.1L146 85L182.3 136.5" fill="none" stroke="var(--ray)" stroke-width="2"/>
<path d="M130.3 142.2L123.4 138.5L129.1 134.5ZM186.3 142.2L179.4 138.5L185.1 134.5Z" fill="var(--ray)"/>
<text x="204" y="78" text-anchor="end">air</text>
<text x="204" y="100" text-anchor="end">water</text>
</svg><figcaption>Each line across the beam is one wave crest. The left edge reaches the water first and slows down while the right edge is still in air, so the crests bunch up and tilt, and the beam turns towards the normal (dashed): 50° in air, 35° in water.</figcaption></figure>
<p>When a beam enters the slower material at a slant, the side that enters first slows down first, and the whole beam swings towards the normal, like a car whose wheels on one side hit mud first <span class="nw">(see <button type="button" class="figref" data-fig="beam-swings">the figure</button>).</span> Going back out into air, it swings away from the normal again. This is [[refraction]].</p>
<p>Drag the incoming ray below and pick the two materials. Watch the two angles, and the number n · sin θ on each side in the readout.</p>` },
    { type: 'widget', title: 'Bend a ray', caption: 'Drag the knob to change the angle of the incoming ray; choose the two materials. A part of the light also bounces back; the thickness of each ray shows how the light splits (more on that split later). Try glass → air beyond 42°.', setup(el, api) {
      const media = [['1', 'air (1.00)'], ['1.333', 'water (1.333)'], ['1.5', 'glass (1.50)'], ['2.42', 'diamond (2.42)']];
      const st = { th: 40, n1: 1, n2: 1.5 };
      const ctl = api.controls(el);
      const s1 = ctl.select({ label: 'from', options: media, value: '1', onChange: v => { st.n1 = +v; f.redraw(); upd(); } });
      const s2 = ctl.select({ label: 'into', options: media, value: '1.5', onChange: v => { st.n2 = +v; f.redraw(); upd(); } });
      ctl.button({ label: 'swap', onClick: () => { const a = st.n1; st.n1 = st.n2; st.n2 = a; s1.input.value = String(st.n1); s2.input.value = String(st.n2); f.redraw(); upd(); } });
      const ro = api.readout(el);
      const calc = () => {
        const t1 = st.th * Math.PI / 180, s = st.n1 / st.n2 * Math.sin(t1);
        const fr = fresnel(st.n1, st.n2, Math.cos(t1));
        return { t1, s, t2: s < 1 ? Math.asin(s) : null, fr };
      };
      const upd = () => {
        const c = calc();
        const crit = st.n1 > st.n2 ? ` · critical angle: sin θ₁ = ${fIdx(st.n2)} / ${fIdx(st.n1)} at <b>${(Math.asin(st.n2 / st.n1) * 180 / Math.PI).toFixed(1)}°</b>` : '';
        ro.innerHTML = `θ₁ = <b>${st.th.toFixed(0)}°</b> · n₁ sin θ₁ = ${fIdx(st.n1)} × ${f3(Math.sin(c.t1))} = <b>${f3(st.n1 * Math.sin(c.t1))}</b> · ` +
          (c.t2 === null ? `sin θ₂ would be ${f3(st.n1 * Math.sin(c.t1))} / ${fIdx(st.n2)} = <b>${f3(c.s)}</b> &gt; 1, and no angle has a sine above 1: <b>total internal reflection</b>, 100% reflected` : `θ₂ = <b>${(c.t2 * 180 / Math.PI).toFixed(1)}°</b>, n₂ sin θ₂ = ${fIdx(st.n2)} × ${f3(c.s)} = <b>${f3(st.n2 * c.s)}</b> (the same number) · reflected <b>${(c.fr.R * 100).toFixed(1)}%</b>, transmitted <b>${((1 - c.fr.R) * 100).toFixed(1)}%</b>`) + crit;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const C = [W * 0.5, H * 0.5], R = Math.min(W * 0.4, H * 0.46);
        f.C = C; f.R = R;
        g.fillStyle = k.nrm; g.globalAlpha = Math.min(0.45, (st.n1 - 1) * 0.22 + 0.03); g.fillRect(0, 0, W, C[1]);
        g.globalAlpha = Math.min(0.45, (st.n2 - 1) * 0.22 + 0.03); g.fillRect(0, C[1], W, H - C[1]); g.globalAlpha = 1;
        api.line(g, [0, C[1]], [W, C[1]], k.ink, 1.5);
        api.line(g, [C[0], C[1] - R * 1.05], [C[0], C[1] + R * 1.05], k.mute, 1, [4, 4]);
        const name = n => media.find(m => +m[0] === n)[1];
        api.text(g, name(st.n1), 10, 16, k.ink, 'left', 12, 600);
        api.text(g, name(st.n2), 10, H - 14, k.ink, 'left', 12, 600);
        const c = calc();
        const K = [C[0] - Math.sin(c.t1) * R, C[1] - Math.cos(c.t1) * R];
        api.arrow(g, K, C, k.ray, 3);
        const Rr = c.fr.R;
        api.arrow(g, C, [C[0] + Math.sin(c.t1) * R * 0.9, C[1] - Math.cos(c.t1) * R * 0.9], k.ray, 0.8 + 5 * Rr);
        if (c.t2 !== null) {
          api.arrow(g, C, [C[0] + Math.sin(c.t2) * R, C[1] + Math.cos(c.t2) * R], k.ray, 0.8 + 3.5 * (1 - Rr));
          g.strokeStyle = k.vio; g.lineWidth = 2; g.beginPath(); g.arc(C[0], C[1], 42, Math.PI / 2 - c.t2, Math.PI / 2); g.stroke();
          api.text(g, 'θ₂', C[0] + Math.sin(c.t2 / 2) * 58, C[1] + Math.cos(c.t2 / 2) * 58, k.vio, 'center', 13, 700);
        } else {
          api.text(g, 'total internal reflection', C[0] + 12, C[1] + 24, k.bad, 'left', 13, 700);
        }
        g.strokeStyle = k.vio; g.lineWidth = 2; g.beginPath(); g.arc(C[0], C[1], 42, -Math.PI / 2 - c.t1, -Math.PI / 2); g.stroke();
        api.text(g, 'θ₁', C[0] - Math.sin(c.t1 / 2) * 58, C[1] - Math.cos(c.t1 / 2) * 58, k.vio, 'center', 13, 700);
        api.knob(g, K, k.ray);
      }, { height: 340 });
      api.drag(f, () => f.C ? [{ x: f.C[0] - Math.sin(st.th * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.th * Math.PI / 180) * f.R, set: (x, y) => {
        const a = Math.atan2(f.C[0] - x, f.C[1] - y) * 180 / Math.PI;
        st.th = Math.max(0, Math.min(89, a)); upd();
      } }] : []);
      upd();
    } },
    { type: 'text', html: `<p>Whatever angle you picked, the readout showed the same number on both sides: the index times the sine of the angle. That is the whole law.</p>` },
    { type: 'math', formula: `n₁ · sin θ₁ = n₂ · sin θ₂`, legend: [
      ['n₁, n₂', 'indices of refraction of the material the ray comes from and goes into'],
      ['θ₁', 'angle between the incoming ray and the normal'],
      ['θ₂', 'angle between the refracted ray and the normal (on the other side)'],
    ], caption: '[[snell\'s law]]. Careful with the letter n: with a subscript (n₁, n₂) it is an index of refraction, a plain number. The <b>n</b> without a subscript is still the surface normal, a vector.' },
    { type: 'text', html: `<p>When the ray goes from the slower material into the faster one (n₁ &gt; n₂), sin θ₂ = (n₁ / n₂) · sin θ₁ is bigger than sin θ₁, and at a steep enough angle it would pass 1. No angle has a sine above 1, so no light gets through: [[total internal reflection]]. The angle where this starts, where sin θ₂ is exactly 1, is the [[critical angle]]: sin θ₁ = n₂ / n₁.</p>
<p>For glass into air that is 1 / 1.5 = 0.667, and the angle whose sine is 0.667 is 41.8°. In code: <code>Math.asin(1 / 1.5)</code>. It undoes the sine, as <code>Math.acos</code> undid the cosine in <a href="?lesson=dot-cross">lesson 3</a>, and like it returns radians.</p>` },
    { type: 'table', head: ['Material', 'Index of refraction n', 'Critical angle to air'], rows: [
      ['Vacuum', '1 (by definition)', '—'],
      ['Air', '1.0003', '—'],
      ['Ice', '1.31', '49.8°'],
      ['Water', '1.333', '48.6°'],
      ['Window glass', '1.5 – 1.52', '41.8°'],
      ['Diamond', '2.42', '24.4°'],
    ], caption: 'Indices for yellow light. The critical angle is for light going from the material into air. Diamond’s tiny critical angle traps light inside and bounces it around the facets: that is its sparkle.' },
    { type: 'callout', kind: 'history', title: 'Who found the law', html: `<p>The Persian mathematician <b>Ibn Sahl</b> described the law correctly in Baghdad in 984, in a treatise on burning mirrors and lenses. It was rediscovered by Thomas Harriot (1602), then by the Dutch astronomer <b>Willebrord Snellius</b> in 1621 (neither published), and first printed by Descartes in 1637. In France it is still called the Snell–Descartes law.</p>` },
    { type: 'callout', kind: 'nerd', title: 'The lifeguard', html: `<p>A lifeguard on the beach sees a swimmer in trouble, out in the water and further along the shore. Running is faster than swimming, so the fastest route is not a straight line: run a longer way on sand, then swim a shorter way. The best bending point satisfies exactly sin θ₁ / v₁ = sin θ₂ / v₂, which is Snell’s law. Light takes the path of least time (Fermat’s principle, 1662).</p>` },
    { type: 'text', html: `<p>Snell's law talks about angles, but a ray tracer needs the new direction as a vector. Use the same trick as for the mirror in <a href="?lesson=mirrors-glass">lesson 8</a>: split the incoming direction <b>d</b> into a part sliding along the surface and a part going into it. The mirror flipped the into part. Refraction does something else: it <b>stretches or shrinks the sliding part</b>, then rebuilds the into part so the result is a unit vector again. Play with it first:</p>` },
    { type: 'widget', title: 'Take a refracted ray apart', caption: 'Drag the knob to change the incoming ray. Thin green: the sliding part of d (length sin θ₁). Thick green: the same part scaled by the ratio of the two indices, n₁ / n₂, which gets the Greek letter η (“eta”). Violet: the into part, rebuilt so the refracted ray t (orange) ends on the dashed circle of radius 1. Try glass → air at a steep angle: the green part grows past the circle and no refracted ray exists. The readout does the same in numbers; the steps below explain each line of it.', setup(el, api) {
      const media = [['1', 'air (1.00)'], ['1.333', 'water (1.333)'], ['1.5', 'glass (1.50)'], ['2.42', 'diamond (2.42)']];
      const st = { th: 45, n1: 1, n2: 1.5 };
      const ctl = api.controls(el);
      ctl.select({ label: 'from', options: media, value: '1', onChange: v => { st.n1 = +v; f.redraw(); upd(); } });
      ctl.select({ label: 'into', options: media, value: '1.5', onChange: v => { st.n2 = +v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const calc = () => {
        const t1 = st.th * Math.PI / 180, d = [Math.sin(t1), -Math.cos(t1)], cosI = Math.cos(t1);
        const dpar = [d[0] + cosI * 0, d[1] + cosI * 1], eta = st.n1 / st.n2;
        const k = 1 - eta * eta * (1 - cosI * cosI);
        const tpar = [eta * dpar[0], eta * dpar[1]];
        const t = k >= 0 ? [tpar[0], tpar[1] - Math.sqrt(k)] : null;
        return { d, cosI, dpar, eta, k, tpar, t };
      };
      const upd = () => {
        const c = calc();
        let s = `d = ${vec2s(c.d)}, n = (0, 1) · cos θ₁ = −d · n = <b>${f3(c.cosI)}</b> · sliding part d∥ = d + cos θ₁ · n = ${vec2s(c.dpar)}, length sin θ₁ = <b>${f3(Math.abs(c.dpar[0]))}</b><br>` +
          `η = n₁ / n₂ = ${fIdx(st.n1)} / ${fIdx(st.n2)} = <b>${f3(c.eta)}</b> · η · d∥ = ${vec2s(c.tpar)}, length <b>${f3(Math.abs(c.tpar[0]))}</b> = sin θ₂<br>` +
          `k = 1 − η² (1 − cos²θ₁) = 1 − ${f3(c.eta * c.eta)} × ${f3(1 - c.cosI * c.cosI)} = <b>${f3(c.k)}</b> · `;
        s += c.t ? `√k = <b>${f3(Math.sqrt(c.k))}</b> = cos θ₂ · t = η d∥ − √k n = <b>${vec2s(c.t)}</b>, length ${f3(Math.hypot(c.t[0], c.t[1]))}` : `k &lt; 0: the sliding part alone is already longer than 1, so no unit vector can contain it: <b>total internal reflection</b>`;
        ro.innerHTML = s;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const C = [W * 0.5, H * 0.45], R = Math.min(W * 0.32, H * 0.4);
        fig.C = C; fig.R = R;
        g.fillStyle = k.nrm; g.globalAlpha = Math.min(0.45, (st.n1 - 1) * 0.22 + 0.03); g.fillRect(0, 0, W, C[1]);
        g.globalAlpha = Math.min(0.45, (st.n2 - 1) * 0.22 + 0.03); g.fillRect(0, C[1], W, H - C[1]); g.globalAlpha = 1;
        api.line(g, [0, C[1]], [W, C[1]], k.ink, 1.5);
        g.beginPath(); g.arc(C[0], C[1], R, 0, Math.PI); g.setLineDash([5, 5]); g.strokeStyle = k.mute; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
        const c = calc();
        const P = v => [C[0] + v[0] * R, C[1] - v[1] * R];
        api.arrow(g, C, P([0, 0.45]), k.nrm, 2.5);
        api.text(g, 'n', ...P([0.06, 0.52]), k.nrm, 'center', 13, 700);
        const K = P([-c.d[0], -c.d[1]]);
        api.arrow(g, K, C, k.ray, 3);
        api.text(g, 'd', ...P([-c.d[0] * 0.55 - 0.08, -c.d[1] * 0.55]), k.ray, 'center', 14, 700);
        api.arrow(g, C, P([c.dpar[0], 0.02]), k.ok, 2);
        api.text(g, 'd∥', ...P([c.dpar[0] / 2, 0.1]), k.ok, 'center', 12, 700);
        const tp = P(c.tpar);
        api.arrow(g, [C[0], C[1] + 6], [tp[0], tp[1] + 6], k.ok, 3.5);
        api.text(g, 'η·d∥', tp[0] + (c.tpar[0] >= 0 ? 8 : -8), tp[1] + 18, k.ok, c.tpar[0] >= 0 ? 'left' : 'right', 12, 700);
        if (c.t) {
          api.arrow(g, [tp[0], tp[1] + 6], P(c.t), k.vio, 2.5);
          api.text(g, '−√k·n', tp[0] + 8, (tp[1] + P(c.t)[1]) / 2, k.vio, 'left', 12, 700);
          api.arrow(g, C, P(c.t), k.ray, 3);
          api.text(g, 't', ...P([c.t[0] * 1.1 - 0.06, c.t[1] * 1.1]), k.ray, 'center', 14, 700);
        } else {
          api.text(g, 'no refracted ray: total internal reflection', C[0], C[1] + R * 0.6, k.bad, 'center', 13, 700);
        }
        api.knob(g, K, k.ray);
      }, { height: 320 });
      api.drag(f, () => f.C ? [{ x: f.C[0] - Math.sin(st.th * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.th * Math.PI / 180) * f.R, set: (x, y) => {
        const a = Math.atan2(f.C[0] - x, f.C[1] - y) * 180 / Math.PI;
        st.th = Math.max(0, Math.min(89, a)); upd();
      } }] : []);
      upd();
    } },
    { type: 'steps', title: 'Snell’s law as vectors: refract(d, n, η)', items: [
      { title: 'Set up', html: `<p>Let <code>η = n₁ / n₂</code> (Greek "eta"): the index the ray leaves divided by the index it enters. Unit d goes into the surface; unit n faces against d. The incoming angle θ₁ is measured between n and the way back along the ray, −d, so <code>cos θ₁ = −d · n</code>, a positive number. The refracted direction is called <b>t</b>, for "transmitted" (not the distance t along a ray).</p>` },
      { title: 'Split d', html: `<p>As for reflection, the part along the normal is <code>(d · n) n = −cos θ₁ · n</code>, and what is left slides along the surface: <code>d∥ = d + cos θ₁ · n</code>. Its length is sin θ₁.</p>` },
      { title: 'Scale the sliding part', html: `<p>Snell's law, divided by n₂ on both sides, says <code>sin θ₂ = η · sin θ₁</code>. So the refracted ray's sliding part has the same direction and is η times as long: <code>t∥ = η · d∥</code>.</p>` },
      { title: 'Rebuild the into part', html: `<p>t must be a unit vector. Its two parts are the two shadows of lesson 3, so <code>cos²θ₂ + sin²θ₂ = 1</code> (Pythagoras), and the part along −n has length <code>cos θ₂ = √(1 − sin²θ₂)</code>. Put in sin²θ₂ = η² sin²θ₁ and sin²θ₁ = 1 − cos²θ₁: <code>cos θ₂ = √(1 − η²(1 − cos²θ₁))</code>. Call the number under the root <b>k</b>.</p>` },
      { title: 'Combine', html: `<p><code>t = η d∥ − √k · n</code>. Replace d∥ by <code>d + cos θ₁ · n</code> and collect the two n terms: <code>t = η d + (η cos θ₁ − √k) n</code>. If k is negative, sin θ₂ would be above 1: no refracted ray exists, which is total internal reflection. Return <code>null</code>.</p>` },
    ] },
    { type: 'math', formula: `k = 1 − η² (1 − cos²θ₁)
t = η d + (η cos θ₁ − <span class="hl">√k</span>) n        (no refraction if k &lt; 0)`, legend: [
      ['η', 'n₁ / n₂: the index you leave divided by the index you enter. Air into glass: 1 / 1.5 ≈ 0.667'],
      ['d, n', 'unit incoming direction, and the unit surface normal facing against it'],
      ['cos θ₁', '−d · n, the cosine of the incoming angle'],
      ['k', 'cos²θ₂, the squared cosine of the refracted angle; negative means total internal reflection'],
      ['t', 'the refracted ("transmitted") direction, a unit vector'],
    ], caption: 'The refraction formula every ray tracer uses. The runtime has it built in as refract(d, n, eta); now write your own.' },
    { type: 'code', id: 'refract', title: 'Write refract()', canvas: [320, 180],
      task: `<p>Write <code>refract(d, n, eta)</code> using the formula above. <code>d</code> and <code>n</code> are unit vectors with <code>n</code> facing against <code>d</code>; return the refracted unit direction, or <code>null</code> when <code>k &lt; 0</code>.</p>
<p>The render shows posts and a ball standing in a pool. Rays that hit the water surface are refracted into the pool (<code>eta = 1 / 1.33</code>). With the placeholder, rays go straight and nothing looks bent. With your version, everything under the water looks broken at the waterline, and the pool looks shallower than it is.</p>`,
      prelude: P8_GEOM + P8_SHADE + P8_POOL,
      starter: `function refract(d, n, eta) {
  var cosI = -dot(d, n);
  // TODO 1: k = 1 - eta² (1 - cosI²); if k < 0 return null
  // TODO 2: return eta·d + (eta·cosI - √k)·n
  return d;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (hit.obj.material.water) {
    var t = refract(ray.d, hit.n, 1 / 1.33);
    var below = intersect(pool, sub(hit.p, mul(hit.n, EPS)), t);
    var seen = below ? directLight(pool, below) : [0, 0, 0];
    // blue-green water tint, plus a faint reflection of the sky
    return add(mul(seen, [0.5, 0.78, 0.85]), mul(sky(reflect(ray.d, hit.n)), 0.06));
  }
  return directLight(scene, hit);
}, { gamma: true });`,
      solution: `function refract(d, n, eta) {
  var cosI = -dot(d, n);
  var k = 1 - eta * eta * (1 - cosI * cosI);
  if (k < 0) return null;                      // total internal reflection
  return add(mul(d, eta), mul(n, eta * cosI - Math.sqrt(k)));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (hit.obj.material.water) {
    var t = refract(ray.d, hit.n, 1 / 1.33);
    var below = intersect(pool, sub(hit.p, mul(hit.n, EPS)), t);
    var seen = below ? directLight(pool, below) : [0, 0, 0];
    return add(mul(seen, [0.5, 0.78, 0.85]), mul(sky(reflect(ray.d, hit.n)), 0.06));
  }
  return directLight(scene, hit);
}, { gamma: true });`,
      hints: [
        '<code>var k = 1 - eta * eta * (1 - cosI * cosI);</code> then <code>if (k &lt; 0) return null;</code>',
        '<code>return add(mul(d, eta), mul(n, eta * cosI - Math.sqrt(k)));</code>',
      ],
      slots: [
        { find: `  // TODO 1: k = 1 - eta² (1 - cosI²); if k < 0 return null`, options: [
          'var k = 1 - eta * eta * (1 - cosI * cosI);\nif (k < 0) return null;',
          'var k = 1 - eta * (1 - cosI * cosI);\nif (k < 0) return null;',
          'var k = 1 - eta * eta * (1 - cosI);\nif (k < 0) return null;',
          'var k = 1 - eta * eta * cosI * cosI;\nif (k < 0) return null;',
        ] },
        { find: `  // TODO 2: return eta·d + (eta·cosI - √k)·n
  return d;`, options: ['return add(mul(d, eta), mul(n, eta * cosI - Math.sqrt(k)));', 'return add(mul(d, eta), mul(n, eta * cosI + Math.sqrt(k)));', 'return add(mul(d, eta), mul(n, eta * cosI - k));', 'return add(mul(d, eta), mul(n, cosI - Math.sqrt(k)));'] },
      ],
      check: `expect(near(refract([0, 0, -1], [0, 0, 1], 1 / 1.5), [0, 0, -1]), 'A ray hitting glass head-on goes straight through');
const __d45 = normalize([1, 0, -1]);
const __t = refract(__d45, [0, 0, 1], 1 / 1.5);
expect(__t !== null && near(__t[0], Math.sin(PI / 4) / 1.5), 'Air into glass at 45°: sin θ₂ = sin 45° / 1.5 = 0.471, so the sideways part is 0.471');
expect(__t !== null && near(length(__t), 1), 'The refracted direction is a unit vector');
expect(refract([Math.sin(PI / 3), 0, -0.5], [0, 0, 1], 1.5) === null, 'Glass into air at 60° (beyond the 41.8° critical angle): total internal reflection, return null');
const __t40 = refract([Math.sin(40 * PI / 180), 0, -Math.cos(40 * PI / 180)], [0, 0, 1], 1.5);
expect(__t40 !== null && near(__t40[0], 1.5 * Math.sin(40 * PI / 180)), 'Glass into air at 40°, just under the critical angle: it gets out, bent to sin θ₂ = 0.964');
expect(near(refract(__d45, [0, 0, 1], 1), __d45), 'With eta = 1 (same material on both sides) nothing bends');`,
    },
    { type: 'callout', kind: 'warn', title: 'Which side to step off?', html: `<p>A reflected ray stays on the side the ray came from, so its origin is <code>p + n·EPS</code>. A refracted ray goes <b>through</b> the surface, so its origin must be <code>p − n·EPS</code> (remember: our <code>n</code> faces against d, towards the side we came from). Get this sign wrong and the refracted ray immediately hits the same surface again; the glass turns into a noisy mess.</p>` },
    { type: 'callout', kind: 'intuition', title: 'Snell’s window', html: `<p>Dive into a calm pool and look up. Light from the whole sky, horizon to horizon, enters the water bent into a cone only 2 × 48.6° = 97° wide. You see the sky through a bright circular "window" overhead; outside it, the surface is a silvery mirror reflecting the pool floor, because rays from there hit the surface beyond the [[critical angle]]. Optical fibres use the same [[total internal reflection]] to carry light (and the internet) around corners for kilometres.</p>` },
    { type: 'quiz', q: 'A ray inside water (n = 1.33) hits the surface at 60° from the normal. What happens?', options: [
      { text: 'It leaves the water, bent away from the normal', why: 'n₁ sin θ₁ = 1.33 × 0.866 = 1.15. That would need sin θ₂ = 1.15, which is impossible.' },
      { text: 'It leaves the water, bent towards the normal', why: 'Going from slow to fast light bends away from the normal, never towards.' },
      'It is totally reflected back into the water',
      { text: 'It goes straight through', why: 'Only a ray along the normal (θ = 0) goes straight.' },
    ], answer: 2, explain: 'The critical angle of water is about 49° (see the table). At 60° Snell’s law would need sin θ₂ = 1.33 × 0.866 = 1.15, so there is no refracted ray at all: total internal reflection.' },

    { type: 'h', text: 'Fresnel: how much is reflected?' },
    { type: 'text', html: `<p>Look at a window from inside at night: you see yourself. Glass both transmits and reflects. A clear surface swallows nothing, so the two shares always add up to 100%, and the split depends on the angle. In the "Bend a ray" widget you already saw it in the thickness of the two rays. Here is that split as a curve: how much is reflected, for every angle. Slide the angle and the index of refraction.</p>` },
    { type: 'widget', title: 'Reflectance versus angle', caption: 'The orange curve: the fraction of light reflected at each angle (the rest goes through). Slide the angle marker and the index of refraction; tick “leaving the material” to see light trying to get out of glass. The two other tickboxes add curves the text below explains.', setup(el, api) {
      const st = { n: 1.5, inside: false, ang: 60, schlick: false, pol: false };
      const ctl = api.controls(el);
      ctl.slider({ label: 'index of refraction n', min: 1.0, max: 3.0, step: 0.01, value: st.n, onInput: v => { st.n = v; f.redraw(); upd(); } });
      ctl.slider({ label: 'angle θ', min: 0, max: 90, step: 0.5, value: st.ang, format: v => (+v).toFixed(1) + '°', onInput: v => { st.ang = v; f.redraw(); upd(); } });
      ctl.check({ label: 'light leaving the material (inside → air)', value: false, onChange: v => { st.inside = v; f.redraw(); upd(); } });
      ctl.check({ label: 'show Schlick’s shortcut', value: false, onChange: v => { st.schlick = v; f.redraw(); upd(); } });
      ctl.check({ label: 'show the two polarizations', value: false, onChange: v => { st.pol = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const nn = () => st.inside ? [st.n, 1] : [1, st.n];
      const upd = () => {
        const [n1, n2] = nn();
        const c = Math.cos(st.ang * Math.PI / 180), ex = fresnel(n1, n2, c), sc = schlickW(n1, n2, c);
        const F0 = ((n1 - n2) / (n1 + n2)) ** 2;
        const brew = Math.atan(n2 / n1) * 180 / Math.PI;
        const crit = n1 > n2 ? ` · critical angle <b>${(Math.asin(n2 / n1) * 180 / Math.PI).toFixed(1)}°</b>` : '';
        let s = `n₁ = ${n1.toFixed(2)} → n₂ = ${n2.toFixed(2)} · head-on (0°): <b>${(F0 * 100).toFixed(2)}%</b> reflected · at ${st.ang.toFixed(1)}°: <b>${(ex.R * 100).toFixed(2)}%</b> reflected, <b>${((1 - ex.R) * 100).toFixed(2)}%</b> goes through${crit}`;
        if (st.schlick) s += ex.tir ? `<br>Schlick: beyond the critical angle everything is reflected, <b>100%</b>` : `<br>Schlick at ${st.ang.toFixed(1)}°: ${(F0 * 100).toFixed(2)}% + (100% − ${(F0 * 100).toFixed(2)}%) · (1 − ${f3(st.inside ? ex.cosT : c)})⁵ = <b>${(sc * 100).toFixed(2)}%</b> (off by ${((sc - ex.R) * 100).toFixed(2)} points)`;
        if (st.pol) s += `<br>s: <b>${(ex.Rs * 100).toFixed(2)}%</b>, p: <b>${(ex.Rp * 100).toFixed(2)}%</b>, average = the orange curve · Brewster angle (p = 0) <b>${brew.toFixed(1)}°</b>`;
        ro.innerHTML = s;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const pl = 44, pr = 14, pt = 14, pb = 34;
        const X = a => pl + a / 90 * (W - pl - pr), Y = r => H - pb - r * (H - pt - pb);
        g.strokeStyle = k.line; g.lineWidth = 1;
        for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(pl, Y(i / 4)); g.lineTo(W - pr, Y(i / 4)); g.stroke(); api.text(g, (i * 25) + '%', pl - 6, Y(i / 4), k.mute, 'right', 11); }
        for (let a = 0; a <= 90; a += 15) { api.text(g, a + '°', X(a), H - pb + 14, k.mute, 'center', 11); }
        api.text(g, 'angle from the normal', W - pr, H - 6, k.mute, 'right', 11);
        const [n1, n2] = nn();
        const curve = (fn, color, w, dash) => {
          g.beginPath();
          for (let i = 0; i <= 360; i++) { const a = i / 4, r = fn(Math.cos(a * Math.PI / 180)); const x = X(a), y = Y(Math.min(1, r)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
        };
        if (st.pol) {
          curve(c => fresnel(n1, n2, c).Rs, k.nrm, 1.5, [5, 4]);
          curve(c => fresnel(n1, n2, c).Rp, k.vio, 1.5, [5, 4]);
        }
        if (st.schlick) curve(c => schlickW(n1, n2, c), k.ok, 2.5);
        curve(c => fresnel(n1, n2, c).R, k.ray, 2.5);
        const ax = X(st.ang);
        api.line(g, [ax, pt], [ax, H - pb], k.ink, 1, [3, 3]);
        const cc = Math.cos(st.ang * Math.PI / 180);
        api.circle(g, [ax, Y(fresnel(n1, n2, cc).R)], 4.5, null, k.ray);
        if (st.schlick) api.circle(g, [ax, Y(schlickW(n1, n2, cc))], 4.5, null, k.ok);
        const lx = pl + 10;
        let ly = pt + 10;
        api.text(g, 'reflected (exact)', lx, ly, k.ray, 'left', 12, 700);
        if (st.schlick) { ly += 16; api.text(g, 'Schlick', lx, ly, k.ok, 'left', 12, 700); }
        if (st.pol) { ly += 16; api.text(g, 's-polarized', lx, ly, k.nrm, 'left', 12); ly += 16; api.text(g, 'p-polarized', lx, ly, k.vio, 'left', 12); }
      }, { height: 300 });
      upd();
    } },
    { type: 'text', html: `<p>Two numbers describe that curve well. The first is where it starts: the reflectance head-on, at 0°. It has a name, <b>[[f0|F0]]</b>: about 4% for glass, 2% for water, 17% for diamond. The second is where it ends: at a grazing 90°, everything is reflected. In between the curve stays almost flat for a long time, then shoots up near the end.</p>` },
    { type: 'callout', kind: 'try', title: 'Read the curve', html: `<p>In the widget above set n = 1.33 (water), light coming from air: 2.0% at 0°, 6% at 60°, 35% at 80°, 58% at 85°. Now tick "light leaving the material": the curve hits 100% at the critical angle (48.8° for n = 1.33) and stays there. Push n to 2.42 (diamond): F0 = 17%, and the critical angle from inside drops to 24.4°.</p>` },
    { type: 'text', html: `<p>The exact curve comes from the wave theory of light, worked out by Augustin-Jean Fresnel in 1823 (the [[fresnel equations]]; see the box below if you are curious). A renderer does not need that much arithmetic per hit. In 1994 Christophe Schlick noticed that <code>(1 − cos θ)⁵</code> has nearly the same shape: 0 head-on, 1 at 90°, flat for a long time and steep at the end. Stretch it to run from F0 up to 1 and you have his formula. Tick "show Schlick's shortcut" above and compare the green curve with the orange one: for glass they never differ by more than 4 percentage points.</p>` },
    { type: 'math', formula: `F(θ) ≈ <span class="hb">F0</span> + (1 − F0) (1 − cos θ)⁵        F0 = ( (n₁ − n₂) / (n₁ + n₂) )²`, legend: [
      ['F0', 'reflectance head-on ([[f0]]): 0.04 for glass, 0.02 for water'],
      ['(1 − cos θ)⁵', '0 head-on (cos 0° = 1), 1 at 90° (cos 90° = 0); it stretches the curve from F0 up to 1'],
      ['cos θ', 'the cosine of the angle on the side with the <b>lower index</b> (the air side): θ₁ when entering glass from air, θ₂ when leaving glass into air. Leaving, the air-side angle reaches 90° exactly at the critical angle, so the formula arrives at 1 where total internal reflection takes over; with the inside angle it would still say 4% there'],
      ['F(θ)', 'fraction of light reflected; the rest, 1 − F, is refracted'],
    ], caption: '[[schlick\'s approximation]]. When light tries to leave the glass beyond the critical angle, F = 1.' },
    { type: 'callout', kind: 'nerd', title: 'The exact Fresnel equations', html: `<p>Light is a wave whose electric field oscillates sideways. The boundary treats the two possible oscillation directions ([[polarization]] s and p) differently, so there are two formulas; ordinary unpolarized light gets their average. Tick "show the two polarizations" in the widget to see them.</p>
<pre>Rs = ( (n₁ cos θ₁ − n₂ cos θ₂) / (n₁ cos θ₁ + n₂ cos θ₂) )²
Rp = ( (n₁ cos θ₂ − n₂ cos θ₁) / (n₁ cos θ₂ + n₂ cos θ₁) )²
R  = (Rs + Rp) / 2        T = 1 − R</pre>
<p>θ₂ comes from Snell's law. Nothing is lost at a clear surface, so the transmitted fraction T is simply 1 − R. At θ = 0 both formulas reduce to F0 = ((n₁ − n₂) / (n₁ + n₂))², which is where Schlick's F0 comes from.</p>` },
    { type: 'code', id: 'glass', title: 'Write schlick()', canvas: [320, 180],
      task: `<p>Write <code>schlick(cosTheta, n1, n2)</code>: first <code>r0 = ((n1 − n2) / (n1 + n2))²</code>, then return <code>r0 + (1 − r0)(1 − cosTheta)⁵</code>. The code below prints a few values and draws the curve for glass and water against the angle, like the widget. For water at 85° it prints 0.641 where the exact curve says 58%: that is about as far off as Schlick gets for water, and close enough for a picture. You will use this function in the glass ball in a moment.</p>`,
      starter: `function schlick(cosTheta, n1, n2) {
  // TODO: r0 = ((n1 - n2) / (n1 + n2))²; return r0 + (1 - r0)(1 - cosTheta)^5
  return 0;
}

log('glass head-on: ' + schlick(1, 1, 1.5).toFixed(3));
log('glass at 60°: ' + schlick(Math.cos(PI / 3), 1, 1.5).toFixed(3));
log('water at 85°: ' + schlick(Math.cos(85 * PI / 180), 1, 1.333).toFixed(3));
var glassPts = [], waterPts = [];
for (var deg = 0; deg <= 90; deg += 2) {
  glassPts.push([deg, schlick(Math.cos(deg * PI / 180), 1, 1.5)]);
  waterPts.push([deg, schlick(Math.cos(deg * PI / 180), 1, 1.333)]);
}
chart({ lines: [{ points: glassPts, label: 'glass' }, { points: waterPts, label: 'water' }], xlabel: 'angle from the normal (degrees)', ylabel: 'reflected fraction', ymin: 0, ymax: 1 });`,
      solution: `function schlick(cosTheta, n1, n2) {
  var r0 = (n1 - n2) / (n1 + n2);
  r0 = r0 * r0;
  return r0 + (1 - r0) * Math.pow(1 - cosTheta, 5);
}

log('glass head-on: ' + schlick(1, 1, 1.5).toFixed(3));
log('glass at 60°: ' + schlick(Math.cos(PI / 3), 1, 1.5).toFixed(3));
log('water at 85°: ' + schlick(Math.cos(85 * PI / 180), 1, 1.333).toFixed(3));
var glassPts = [], waterPts = [];
for (var deg = 0; deg <= 90; deg += 2) {
  glassPts.push([deg, schlick(Math.cos(deg * PI / 180), 1, 1.5)]);
  waterPts.push([deg, schlick(Math.cos(deg * PI / 180), 1, 1.333)]);
}
chart({ lines: [{ points: glassPts, label: 'glass' }, { points: waterPts, label: 'water' }], xlabel: 'angle from the normal (degrees)', ylabel: 'reflected fraction', ymin: 0, ymax: 1 });`,
      hints: [
        '<code>var r0 = (n1 - n2) / (n1 + n2); r0 = r0 * r0;</code>',
        '<code>return r0 + (1 - r0) * Math.pow(1 - cosTheta, 5);</code>',
      ],
      slots: [
        { find: `  // TODO: r0 = ((n1 - n2) / (n1 + n2))²; return r0 + (1 - r0)(1 - cosTheta)^5
  return 0;`, options: [
          'var r0 = Math.pow((n1 - n2) / (n1 + n2), 2);\nreturn r0 + (1 - r0) * Math.pow(1 - cosTheta, 5);',
          'var r0 = Math.abs((n1 - n2) / (n1 + n2));\nreturn r0 + (1 - r0) * Math.pow(1 - cosTheta, 5);',
          'var r0 = Math.pow((n1 - n2) / (n1 + n2), 2);\nreturn r0 + (1 - r0) * Math.pow(cosTheta, 5);',
          'var r0 = Math.pow((n1 - n2) / (n1 + n2), 2);\nreturn (1 - r0) + r0 * Math.pow(1 - cosTheta, 5);',
        ] },
      ],
      check: `expect(near(schlick(1, 1, 1.5), 0.04), 'Head-on, glass reflects F0 = ((1 − 1.5) / (1 + 1.5))² = 4%');
expect(near(schlick(1, 1, 1.333), 0.0204, 1e-3), 'Head-on, water reflects about 2%');
expect(near(schlick(0, 1, 1.5), 1), 'At a perfectly grazing angle everything is reflected');
expect(near(schlick(0.5, 1, 1.5), 0.04 + 0.96 / 32), 'At 60° (cos = 0.5): 0.04 + 0.96 × 0.5⁵ = 0.07');
expect(near(schlick(1, 1.5, 1), 0.04), 'F0 is the same in both directions: glass to air head-on is also 4%');`,
    },
    { type: 'text', html: `<figure class="tfig" data-fig="lake-angles"><svg viewBox="0 10 224 130" role="img" aria-label="Someone on the shore looks at the water twice: steeply down near their feet, where the sight line goes on through the water to a stone, and far out at 85° from the normal, where it bounces up to a mountain.">
<path d="M10 68H22L23 130H10Z" fill="var(--ink)" fill-opacity=".06"/>
<path d="M10 68H22L23 130" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M22.2 80H170V130H23Z" fill="var(--nrm)" fill-opacity=".08"/>
<line x1="22.2" y1="80" x2="170" y2="80" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M170 80L192 20L214 80" fill="var(--ink)" fill-opacity=".06" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/>
<ellipse cx="37" cy="123" rx="6" ry="3.5" fill="var(--mute)"/>
<line x1="25.4" y1="62" x2="25.4" y2="80" stroke="var(--nrm)" stroke-width="1.25" stroke-dasharray="3 3"/>
<line x1="158.2" y1="52" x2="158.2" y2="80" stroke="var(--nrm)" stroke-width="1.25" stroke-dasharray="4 3"/>
<path d="M21 68L25.4 80L36 120" fill="none" stroke="var(--ray)" stroke-width="1.75" stroke-linejoin="round"/>
<path d="M21 68L158.2 80L170.4 78.9" fill="none" stroke="var(--ray)" stroke-width="1.75" stroke-linejoin="round"/>
<path d="M158.2 58A22 22 0 0 0 136.3 78.1" fill="none" stroke="var(--vio)" stroke-width="1.25"/>
<circle cx="21" cy="68" r="3.5" fill="var(--ink)"/>
<text x="21" y="58" text-anchor="middle">eye</text>
<text class="halo" x="34" y="93">2%</text>
<text class="halo strong" x="135.2" y="54.9" text-anchor="middle" dominant-baseline="central">85°</text>
<text class="halo" x="158.2" y="94" text-anchor="middle">58%</text>
</svg><figcaption>The same eye on the shore, two sight lines. Near the feet it looks almost along the normal (dashed): only 2% is reflected, so the line goes on into the water to a stone. Far out it meets the water 85° from the normal: 58% is reflected, so it bounces up to the mountain on the far shore.</figcaption></figure>
<p><b>This is why a lake is a mirror.</b> Standing on the shore, you look at the water near your feet almost straight down: about 2% reflection, so you see through to the stones on the bottom. The far side of the lake you see at a grazing angle, say 85° from the normal: about 58% of the light is reflected, more than the light coming up from the dark water, so you see the mountains upside down <span class="nw">(see <button type="button" class="figref" data-fig="lake-angles">the figure</button>).</span> Same water, different angle. Every shiny thing does this; artists call it the Fresnel effect.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Brewster’s angle and polarized sunglasses', html: `<p>Tick “show the two polarizations” in the widget above. At tan θ = n₂ / n₁ (56.3° for glass, 53.1° for water) the p-polarized reflection is exactly zero: everything reflected is s-polarized, i.e. oscillating horizontally for a horizontal water surface. Polarized sunglasses contain a filter that blocks horizontal oscillations, so they remove most of the glare from water and roads while dimming everything else only by half. Photographers use the same trick with a polarizing filter to see into water.</p>` },
    { type: 'quiz', q: 'You look at a still lake. Why do you see the bottom near your feet but a reflection of the mountains far away?', options: [
      { text: 'The water is shallower near the shore', why: 'Depth affects how much light comes up from the bottom, but the effect happens on deep lakes too.' },
      'Reflectance rises steeply at grazing angles (Fresnel): about 2% looking down, over 50% near the horizon',
      { text: 'Total internal reflection at the far side', why: 'Total internal reflection needs light inside the water trying to get out. Your eye is in the air.' },
      { text: 'The far water is calmer', why: 'Calm helps the reflection be sharp, but it does not explain why it is stronger.' },
    ], answer: 1, explain: 'Fresnel reflectance of water: 2% at 0°, 35% at 80°, 58% at 85°. The far side of the lake is seen at a grazing angle.' },

    { type: 'h', text: 'A glass ball: the Whitted ray tracer' },
    { type: 'text', html: `<p>Now combine everything. When a ray hits glass, it splits: a fraction F is reflected and 1 − F is refracted. Each of the two new rays may hit the glass again and split again. Follow one ray through a glass ball, slice by slice:</p>` },
    { type: 'widget', title: 'Ray tree in a glass ball', caption: 'A slice through a glass ball. Drag the orange knob up and down to move the incoming ray. Every hit splits the ray into a reflected part (weight F) and a refracted part (weight 1 − F); thicker means more light. The numbered hits are listed below: entering or leaving, which index is on which side, and F. Raise the depth to follow more generations.', setup(el, api) {
      const st = { y0: 0.55, depth: 3, n: 1.5 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'depth (generations of splits)', min: 1, max: 5, step: 1, value: st.depth, format: v => String(Math.round(v)), onInput: v => { st.depth = Math.round(v); f.redraw(); } });
      ctl.select({ label: 'material', options: [['1.333', 'water (1.333)'], ['1.5', 'glass (1.50)'], ['2.42', 'diamond (2.42)']], value: '1.5', onChange: v => { st.n = +v; f.redraw(); } });
      const ro = api.readout(el);
      const sch = (c, n1, n2) => { const r0 = ((n1 - n2) / (n1 + n2)) ** 2; return r0 + (1 - r0) * Math.pow(1 - c, 5); };
      const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
      const build = () => {
        const segs = [], hits = [];
        const go = (o, d, w, depth) => {
          if (w < 0.003) return;
          const b = dot2(o, d), c = dot2(o, o) - 1, q = b * b - c;
          let t = Infinity;
          if (q >= 0) { const s = Math.sqrt(q); if (-b - s > 1e-6) t = -b - s; else if (-b + s > 1e-6) t = -b + s; }
          if (t === Infinity) { segs.push([o, [o[0] + d[0] * 4, o[1] + d[1] * 4], w]); return; }
          const p = [o[0] + d[0] * t, o[1] + d[1] * t];
          segs.push([o, p, w]);
          if (depth >= st.depth) return;
          const front = dot2(p, d) < 0, n = front ? p : [-p[0], -p[1]];
          const n1 = front ? 1 : st.n, n2 = front ? st.n : 1, eta = n1 / n2, cosI = -dot2(d, n);
          const k = 1 - eta * eta * (1 - cosI * cosI);
          let tr = null, F = 1;
          if (k >= 0) {
            tr = [eta * d[0] + (eta * cosI - Math.sqrt(k)) * n[0], eta * d[1] + (eta * cosI - Math.sqrt(k)) * n[1]];
            F = sch(front ? cosI : -dot2(tr, n), n1, n2);
          }
          hits.push({ p, front, n1, n2, F, w, tir: !tr });
          const r = [d[0] - 2 * dot2(d, n) * n[0], d[1] - 2 * dot2(d, n) * n[1]];
          go([p[0] + n[0] * 1e-6, p[1] + n[1] * 1e-6], r, w * F, depth + 1);
          if (tr) go([p[0] - n[0] * 1e-6, p[1] - n[1] * 1e-6], tr, w * (1 - F), depth + 1);
        };
        go([-2.6, st.y0], [1, 0], 1, 0);
        return { segs, hits };
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const s = Math.min(W / 6.2, H / 2.8), C = [W * 0.56, H / 2];
        fig.m = { s, C };
        const S = p => [C[0] + p[0] * s, C[1] - p[1] * s];
        g.fillStyle = k.nrm; g.globalAlpha = 0.12; g.beginPath(); g.arc(C[0], C[1], s, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        api.circle(g, C, s, k.nrm, null, 1.5);
        const tree = build();
        tree.segs.forEach(([a, b, w]) => { g.globalAlpha = 0.3 + 0.7 * w; api.line(g, S(a), S(b), k.ray, 0.8 + 5 * w); });
        g.globalAlpha = 1;
        tree.hits.slice(0, 8).forEach((h, i) => { const q = S(h.p); api.circle(g, q, 3.5, null, h.front ? k.ok : k.vio); api.text(g, String(i + 1), q[0] + (h.p[0] >= 0 ? 10 : -10), q[1] - 10, h.front ? k.ok : k.vio, 'center', 12, 700); });
        api.knob(g, S([-2.6, st.y0]), k.ray);
        const fmt = v => v < 0.01 ? v.toFixed(3) : v.toFixed(2);
        ro.innerHTML = tree.hits.length ? tree.hits.slice(0, 8).map((h, i) => `${i + 1}. ${h.front ? 'entering' : 'leaving'}: n₁ = ${h.n1}, n₂ = ${h.n2} · arriving light <b>${fmt(h.w)}</b> · ` + (h.tir ? `<b>total internal reflection</b>, F = 1: all ${fmt(h.w)} reflected` : `F = <b>${f3(h.F)}</b>: reflected ${fmt(h.w)} × ${f3(h.F)} = <b>${fmt(h.w * h.F)}</b>, refracted ${fmt(h.w)} × ${f3(1 - h.F)} = <b>${fmt(h.w * (1 - h.F))}</b>`)).join('<br>') : 'The ray misses the ball.';
      }, { height: 300 });
      api.drag(f, () => { const m = f.m; if (!m) return []; return [{ x: m.C[0] - 2.6 * m.s, y: m.C[1] - st.y0 * m.s, set: (x, y) => { st.y0 = Math.max(-1.3, Math.min(1.3, (m.C[1] - y) / m.s)); } }]; });
    } },
    { type: 'text', html: `<p>Our renderer follows <b>both</b> rays at every split, recursively, and adds their colours with these weights. The two weights add up to 1: the light is shared out between the two rays, none is created and none is lost. Glass itself has no "local" colour: everything you see in it comes from elsewhere.</p>` },
    { type: 'math', formula: `colour = <span class="hl">F</span> · trace(reflected ray) + <span class="hb">(1 − F)</span> · trace(refracted ray)`, legend: [
      ['F', 'Fresnel reflectance (Schlick), from the angle and the two indices; 1 on total internal reflection'],
      ['trace(...)', 'the colour that arrives along that ray, computed by the same function, with depth + 1'],
    ], caption: 'One glass hit becomes two rays, each of which may hit glass again. With MAX_DEPTH = 5 that is up to 1 + 2 + 4 + 8 + 16 + 32 = 63 rays for one pixel; the depth limit keeps it finite.' },
    { type: 'steps', title: 'The glass branch of trace()', items: [
      { title: 'Entering or leaving?', html: `<p><code>hit.front</code> (from <code>intersect</code>, lesson 6) is true when the ray hits the outside of the sphere (entering). Entering: <code>n₁ = 1, n₂ = 1.5</code>. Leaving: <code>n₁ = 1.5, n₂ = 1</code>. <code>hit.n</code> already faces the side the ray came from in both cases.</p>` },
      { title: 'Refract', html: `<p><code>t = refract(d, hit.n, n₁ / n₂)</code>. If it is <code>null</code>, F = 1 (total internal reflection).</p>` },
      { title: 'Fresnel', html: `<p>Otherwise <code>F = schlick(cos, n₁, n₂)</code>. Schlick wants the cosine on the air side. Entering, the air side is where d comes from: <code>cos = −d · n</code>. Leaving, the air side is where t goes: <code>cos = −t · n</code>.</p>` },
      { title: 'Two recursive calls', html: `<p>Reflected: <code>trace(scene, p + n·EPS, reflect(d, n), depth + 1)</code>. Refracted: <code>trace(scene, p − n·EPS, t, depth + 1)</code>. Return <code>F · reflected + (1 − F) · refracted</code>.</p>` },
    ] },
    { type: 'code', id: 'glass-trace', title: 'Glass with Fresnel', canvas: [320, 180],
      task: `<p>Add the glass branch to <code>trace</code>, following the steps above; glass materials have <code>glass: 1.5</code> (the index). Your <code>schlick</code> from the previous exercise is in the read-only code, and the mirror and matte parts are already there.</p>
<p>The result is a homage to Whitted's 1980 image: a mirror ball, a glass ball, a checkerboard, a sun and shadows. Look for the upside-down world inside the glass ball and the bright rim near its edge where Fresnel reflection takes over.</p>`,
      prelude: P8_GEOM + P8_SHADE + P8_GLASS + P8_SCHLICK,
      starter: `function trace(scene, o, d, depth) {
  if (depth > MAX_DEPTH) return [0, 0, 0];
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;

  if (m.glass) {
    var n1 = hit.front ? 1 : m.glass;
    var n2 = hit.front ? m.glass : 1;
    // TODO 1: t = refract(d, hit.n, n1 / n2)
    // TODO 2: F = 1 if t is null, else schlick(cos, n1, n2)
    //         (cos = -d·n when entering, -t·n when leaving)
    // TODO 3: F × trace(reflected) + (1 - F) × trace(refracted)
    //         reflected starts at p + n·EPS, refracted at p - n·EPS
    return [0, 0, 0];
  }

  var local = directLight(scene, hit);
  if (!m.mirror) return local;
  var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1);
  return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      solution: `function trace(scene, o, d, depth) {
  if (depth > MAX_DEPTH) return [0, 0, 0];
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;

  if (m.glass) {
    var n1 = hit.front ? 1 : m.glass;
    var n2 = hit.front ? m.glass : 1;
    var t = refract(d, hit.n, n1 / n2);
    var F = 1;                                  // total internal reflection
    if (t) F = schlick(hit.front ? -dot(d, hit.n) : -dot(t, hit.n), n1, n2);
    var col = mul(trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1), F);
    if (t) col = add(col, mul(trace(scene, sub(hit.p, mul(hit.n, EPS)), t, depth + 1), 1 - F));
    return col;
  }

  var local = directLight(scene, hit);
  if (!m.mirror) return local;
  var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1);
  return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      hints: [
        'Entering or leaving is already decided by <code>n1</code> and <code>n2</code>. Start with <code>var t = refract(d, hit.n, n1 / n2); var F = 1;</code>',
        '<code>if (t) F = schlick(hit.front ? -dot(d, hit.n) : -dot(t, hit.n), n1, n2);</code>',
        '<code>var col = mul(trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1), F); if (t) col = add(col, mul(trace(scene, sub(hit.p, mul(hit.n, EPS)), t, depth + 1), 1 - F)); return col;</code>',
      ],
      slots: [
        { find: `    // TODO 1: t = refract(d, hit.n, n1 / n2)`, options: ['var t = refract(d, hit.n, n1 / n2);', 'var t = refract(d, hit.n, n2 / n1);', 'var t = refract(d, mul(hit.n, -1), n1 / n2);', 'var t = refract(hit.n, d, n1 / n2);'] },
        { find: `    // TODO 2: F = 1 if t is null, else schlick(cos, n1, n2)
    //         (cos = -d·n when entering, -t·n when leaving)`, options: [
          'var F = 1;\nif (t) {\n  var cos = hit.front ? -dot(d, hit.n) : -dot(t, hit.n);\n  F = schlick(cos, n1, n2);\n}',
          'var F = 1;\nif (t) {\n  var cos = hit.front ? -dot(d, hit.n) : -dot(t, hit.n);\n  F = 1 - schlick(cos, n1, n2);\n}',
          'var F = 1;\nif (t) {\n  var cos = hit.front ? dot(d, hit.n) : dot(t, hit.n);\n  F = schlick(cos, n1, n2);\n}',
          'var F = 1;\nif (t) {\n  var cos = -dot(d, hit.n);\n  F = schlick(cos, n1, n2);\n}',
        ] },
        { find: `    // TODO 3: F × trace(reflected) + (1 - F) × trace(refracted)
    //         reflected starts at p + n·EPS, refracted at p - n·EPS
    return [0, 0, 0];`, options: [
          'var rOrig = add(hit.p, mul(hit.n, EPS));\nvar col = mul(trace(scene, rOrig, reflect(d, hit.n), depth + 1), F);\nif (t) {\n  var tOrig = sub(hit.p, mul(hit.n, EPS));\n  col = add(col, mul(trace(scene, tOrig, t, depth + 1), 1 - F));\n}\nreturn col;',
          'var rOrig = add(hit.p, mul(hit.n, EPS));\nvar col = mul(trace(scene, rOrig, reflect(d, hit.n), depth + 1), F);\nif (t) {\n  var tOrig = add(hit.p, mul(hit.n, EPS));\n  col = add(col, mul(trace(scene, tOrig, t, depth + 1), 1 - F));\n}\nreturn col;',
          'var rOrig = add(hit.p, mul(hit.n, EPS));\nvar col = mul(trace(scene, rOrig, reflect(d, hit.n), depth + 1), 1 - F);\nif (t) {\n  var tOrig = sub(hit.p, mul(hit.n, EPS));\n  col = add(col, mul(trace(scene, tOrig, t, depth + 1), F));\n}\nreturn col;',
          'var rOrig = add(hit.p, mul(hit.n, EPS));\nvar col = mul(trace(scene, rOrig, reflect(d, hit.n), depth + 1), F);\nif (t) {\n  var tOrig = sub(hit.p, mul(hit.n, EPS));\n  col = add(col, mul(trace(scene, tOrig, t, depth + 1), F));\n}\nreturn col;',
        ] },
      ],
      check: `const __sc = { ambient: [0, 0, 0], lights: [], objects: [
  { type: 'sphere', center: [0, 0, -4], radius: 1, material: { color: [1, 1, 1], glass: 1.5 } },
  { type: 'plane', point: [0, 0, 1], normal: [0, 0, -1], material: { color: [0, 0, 0] } } ] };
const __c = trace(__sc, [0, 0, 0], [0, 0, -1], 0);
expect(near(__c, mul(sky([0, 0, -1]), 0.96 * 0.96), 2e-3), 'Through the centre of a glass ball, in front of a black wall: 96% gets in, 96% of that gets out, so you see 92.16% of the sky behind it');
const __in = trace(__sc, [0, 0.8, -4], [0, 0, -1], 1);
expect(Array.isArray(__in) && __in.every(isFinite), 'A ray inside the ball hitting the surface at 53° (beyond the critical angle) is handled without crashing (refract returned null, F = 1)');
expect(near(__in, trace(__sc, add([0, 0.8, -4.6], mul([0, -0.8, 0.6], EPS)), reflect([0, 0, -1], [0, -0.8, 0.6]), 2), 1e-4), 'Beyond the critical angle nothing gets out: the ray inside sees only its own reflection (F = 1)');
const __y40 = Math.sin(40 * PI / 180), __z40 = Math.cos(40 * PI / 180);
const __n40 = [0, -__y40, __z40], __p40 = [0, __y40, -4 - __z40];
const __t40 = refract([0, 0, -1], __n40, 1.5);
const __F40 = schlick(-dot(__t40, __n40), 1.5, 1);
const __want = add(mul(trace(__sc, add(__p40, mul(__n40, EPS)), reflect([0, 0, -1], __n40), MAX_DEPTH), __F40), mul(sky(__t40), 1 - __F40));
expect(near(trace(__sc, [0, __y40, -4], [0, 0, -1], MAX_DEPTH - 1), __want, 2e-3), 'A ray inside the ball reaching the surface at 40° leaves at 74.6°. Schlick needs that outside angle (−t · n): 25% is reflected back in. With the inside angle (−d · n) you would get 4%');`,
    },
    { type: 'callout', kind: 'history', title: 'Turner Whitted, 1980', html: `<p>In "An Improved Illumination Model for Shaded Display" (Communications of the ACM, 1980), Turner Whitted at Bell Labs proposed exactly what you just wrote: at every hit, shade with the lights and shadow rays, then recursively spawn a reflection ray and a refraction ray. His images of glass and mirror balls over a checkerboard took on the order of an hour each on a VAX-11/780 minicomputer. Your browser rendered a similar one in a second or two. (Whitted used constant reflection and transmission weights per material; adding Fresnel, as you did, came a little later.)</p>` },
    { type: 'callout', kind: 'warn', title: 'What Whitted cannot do', html: `<p>Look at the shadow under the glass ball: it is as black as the mirror ball's shadow. Real glass balls cast a light shadow with a bright focused spot in the middle, a [[caustic]]. Our shadow rays treat glass as an opaque wall, because finding the paths from the sun <i>through</i> the glass to the floor is a needle-in-a-haystack search that this kind of tracer cannot do. The same goes for blurry reflections, soft shadows and light bouncing off the floor onto the balls. All of these appear naturally with path tracing. Also note the jagged edges and the shimmering checkerboard near the horizon: one ray per pixel is not enough to average a pixel's area; more samples per pixel will fix that too.</p>` },

    { type: 'h', text: 'Coloured glass: Beer–Lambert' },
    { type: 'text', html: `<p>Clear glass barely absorbs light. A green bottle, a glass of red wine or deep sea water do: the longer the light travels inside, the more is absorbed, and some colours more than others. Think of the glass as a stack of thin slabs, each letting through the same share of what reaches it. Add slabs below:</p>` },
    { type: 'widget', title: 'Stack glass slabs', caption: 'A beam of light passes through identical slabs. Each slab lets through the same share of whatever reaches it. Add slabs and change the share: the beam does not lose the same amount each time, it loses the same fraction.', setup(el, api) {
      const st = { n: 3, p: 0.5 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'number of slabs', min: 0, max: 8, step: 1, value: st.n, format: v => String(Math.round(v)), onInput: v => { st.n = Math.round(v); f.redraw(); upd(); } });
      ctl.slider({ label: 'each slab lets through', min: 0.1, max: 0.95, step: 0.05, value: st.p, format: v => Math.round(v * 100) + '%', onInput: v => { st.p = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const upd = () => {
        const parts = Array.from({ length: st.n }, () => f2(st.p));
        ro.innerHTML = st.n === 0 ? 'No slabs: all the light gets through, 1.000.' : `after ${st.n} slab${st.n > 1 ? 's' : ''}: ${parts.join(' × ')} = ${f2(st.p)}<sup>${st.n}</sup> = <b>${f3(Math.pow(st.p, st.n))}</b> of the light is left`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const L = 16, R = W - 16, cy = H * 0.55, bh = H * 0.5, cols = st.n + 1, seg = (R - L) / (cols + st.n * 0.35), sw = seg * 0.35;
        let x = L;
        for (let i = 0; i <= st.n; i++) {
          const fr = Math.pow(st.p, i), h = bh * fr;
          g.fillStyle = k.ray; g.globalAlpha = 0.25 + 0.75 * fr; g.fillRect(x, cy - h / 2, seg, h); g.globalAlpha = 1;
          api.text(g, Math.round(fr * 1000) / 10 + '%', x + seg / 2, cy - bh / 2 - 14, k.ink, 'center', 12, 700);
          x += seg;
          if (i < st.n) {
            g.fillStyle = k.nrm; g.globalAlpha = 0.3; g.fillRect(x, cy - bh / 2 - 4, sw, bh + 8); g.globalAlpha = 1;
            g.strokeStyle = k.nrm; g.lineWidth = 1; g.strokeRect(x, cy - bh / 2 - 4, sw, bh + 8);
            x += sw;
          }
        }
      }, { height: 200 });
      upd();
    } },
    { type: 'text', html: `<p>Each slab multiplies by the same share, so after x slabs what is left is share<sup>x</sup>: three 50% slabs leave 0.5³ = 0.125. This is <b>exponential decay</b>, the curve you met as haze in <a href="?lesson=sphere">lesson 5</a>. Real glass is not made of slabs, and x can be any thickness. A power handles that too: <code>Math.pow(0.5, 2.5)</code> = 0.177, between two slabs (0.25) and three (0.125).</p>
<p>The usual way to write it always raises the same number to a power: <b>e</b> = 2.718… (Euler's number, a constant like π). The material goes into the power: share = e<sup>−σ</sup>, so after a thickness x what is left is e<sup>−σx</sup>. The minus sign means "one divided by": e<sup>−σx</sup> = 1 / e<sup>σx</sup>. The Greek letter σ ("sigma") is the absorption strength per unit of length. σ = 0 absorbs nothing (e⁰ = 1), a bigger σ absorbs more, and σ = 0.69 is the 50% slab, because e<sup>0.69</sup> ≈ 2. For a small σ you can read it directly: σ = 0.01 removes almost exactly 1% per unit. In code e<sup>v</sup> is <code>Math.exp(v)</code>.</p>
<p>Red, green and blue each get their own σ, which is where the colour comes from:</p>` },
    { type: 'widget', title: 'Why deep water is blue', caption: 'White light enters the material on the left. The bar shows its colour after travelling each distance; the curves show what fraction of each channel survives. Pure water absorbs red about 37 times more strongly than blue.', setup(el, api) {
      const pres = {
        water: { name: 'pure water (per metre)', s: [0.34, 0.057, 0.0092], max: 40, unit: 'm' },
        green: { name: 'green bottle glass (per cm, illustrative)', s: [1.1, 0.12, 0.8], max: 5, unit: 'cm' },
        amber: { name: 'amber glass (per cm, illustrative)', s: [0.05, 0.7, 2.2], max: 5, unit: 'cm' },
      };
      const st = { p: 'water', x: 10 };
      const ctl = api.controls(el);
      let sx;
      ctl.select({ label: 'material', options: Object.keys(pres).map(k => [k, pres[k].name]), value: 'water', onChange: v => { st.p = v; st.x = pres[v].max / 4; sx.input.max = pres[v].max; sx.input.step = pres[v].max / 200; sx.set(st.x); f.redraw(); upd(); } });
      sx = ctl.slider({ label: 'distance x', min: 0, max: 40, step: 0.2, value: st.x, onInput: v => { st.x = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const T = x => pres[st.p].s.map(s => Math.exp(-s * x));
      const upd = () => {
        const P = pres[st.p], t = T(st.x);
        ro.innerHTML = `x = <b>${st.x.toFixed(1)} ${P.unit}</b> · T = [<b>${t.map(f3).join(', ')}</b>] · half of each channel is gone after ln 2 / σ = [${P.s.map(s => (Math.LN2 / s).toFixed(1)).join(', ')}] ${P.unit}`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api), P = pres[st.p];
        g.clearRect(0, 0, W, H);
        const pl = 40, pr = 14, bar = H * 0.2, top = 10;
        const X = x => pl + x / P.max * (W - pl - pr);
        for (let i = 0; i < 200; i++) {
          const x0 = P.max * i / 200, t = T(x0), s = api.v.toSRGB(t);
          g.fillStyle = `rgb(${s[0] * 255},${s[1] * 255},${s[2] * 255})`;
          g.fillRect(X(x0), top, (W - pl - pr) / 200 + 1, bar);
        }
        const gy0 = top + bar + 18, gy1 = H - 26;
        const Y = v => gy1 - v * (gy1 - gy0);
        g.strokeStyle = k.line; g.lineWidth = 1;
        for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(pl, Y(i / 2)); g.lineTo(W - pr, Y(i / 2)); g.stroke(); api.text(g, (i * 50) + '%', pl - 4, Y(i / 2), k.mute, 'right', 11); }
        ['#e5484d', '#30a46c', '#3e63dd'].forEach((col, c) => {
          g.beginPath();
          for (let i = 0; i <= 200; i++) { const x0 = P.max * i / 200, y = Y(Math.exp(-P.s[c] * x0)); i ? g.lineTo(X(x0), y) : g.moveTo(X(x0), y); }
          g.strokeStyle = col; g.lineWidth = 2; g.stroke();
          api.circle(g, [X(st.x), Y(Math.exp(-P.s[c] * st.x))], 4, null, col);
        });
        api.line(g, [X(st.x), top], [X(st.x), gy1], k.ink, 1.5, [4, 3]);
        for (let i = 0; i <= 4; i++) api.text(g, (P.max * i / 4) + ' ' + P.unit, X(P.max * i / 4), H - 12, k.mute, 'center', 11);
      }, { height: 280 });
      upd();
    } },
    { type: 'math', formula: `T(x) = e<sup>−σ x</sup>        (separately for r, g, b)`, legend: [
      ['T', 'the fraction of light that survives (transmittance)'],
      ['σ', 'the absorption strength per unit length, per channel, e.g. [1.1, 0.12, 0.8] for green glass. The share left after one unit is e<sup>−σ</sup>: σ = 0.69 gives 50%, like the slabs above'],
      ['x', 'the distance travelled inside the material'],
      ['e', 'Euler’s number, 2.718…; <code>Math.exp(-sigma * x)</code>'],
    ], caption: 'The [[beer-lambert law]] (Bouguer 1729, Lambert 1760, Beer 1852). Double the thickness, square the transmittance: 50% becomes 25%.' },
    { type: 'text', html: `<p>In the ray tracer this is a single multiplication. When a ray hits glass from the <b>inside</b> (<code>hit.front === false</code>), it has just travelled <code>hit.t</code> units through the glass, so whatever colour this hit returns must be multiplied by <code>e<sup>−σ · hit.t</sup></code>. Thick parts of the ball (the middle) get dark and saturated; thin parts (the rim) stay pale. That is exactly how real coloured glass looks.</p>` },
    { type: 'code', id: 'absorb', optional: true, title: 'Bonus: coloured glass', canvas: [320, 180],
      task: `<p>Write <code>transmittance(sigma, dist)</code> that returns <code>[e<sup>−σr·dist</sup>, e<sup>−σg·dist</sup>, e<sup>−σb·dist</sup>]</code>. Then, in the glass branch of <code>trace</code>, when the ray is leaving the glass (<code>!hit.front</code>) and the material has <code>absorb</code>, multiply the returned colour by <code>transmittance(m.absorb, hit.t)</code>. The big ball is now green glass, and a small amber glass ball has joined the scene.</p>`,
      prelude: P8_GEOM + P8_SHADE + P8_GLASS + P8_COLORED + P8_SCHLICK,
      starter: `function transmittance(sigma, dist) {
  // TODO 1: e^(-sigma * dist) for each of the three channels
  return [1, 1, 1];
}

function trace(scene, o, d, depth) {
  if (depth > MAX_DEPTH) return [0, 0, 0];
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;

  if (m.glass) {
    var n1 = hit.front ? 1 : m.glass;
    var n2 = hit.front ? m.glass : 1;
    var t = refract(d, hit.n, n1 / n2);
    var F = 1;
    if (t) F = schlick(hit.front ? -dot(d, hit.n) : -dot(t, hit.n), n1, n2);
    var col = mul(trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1), F);
    if (t) col = add(col, mul(trace(scene, sub(hit.p, mul(hit.n, EPS)), t, depth + 1), 1 - F));
    // TODO 2: if we were inside the glass (!hit.front) and m.absorb exists,
    //         multiply col by transmittance(m.absorb, hit.t)
    return col;
  }

  var local = directLight(scene, hit);
  if (!m.mirror) return local;
  var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1);
  return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      solution: `function transmittance(sigma, dist) {
  return [Math.exp(-sigma[0] * dist), Math.exp(-sigma[1] * dist), Math.exp(-sigma[2] * dist)];
}

function trace(scene, o, d, depth) {
  if (depth > MAX_DEPTH) return [0, 0, 0];
  var hit = intersect(scene, o, d);
  if (!hit) return sky(d);
  var m = hit.obj.material;

  if (m.glass) {
    var n1 = hit.front ? 1 : m.glass;
    var n2 = hit.front ? m.glass : 1;
    var t = refract(d, hit.n, n1 / n2);
    var F = 1;
    if (t) F = schlick(hit.front ? -dot(d, hit.n) : -dot(t, hit.n), n1, n2);
    var col = mul(trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1), F);
    if (t) col = add(col, mul(trace(scene, sub(hit.p, mul(hit.n, EPS)), t, depth + 1), 1 - F));
    // the ray travelled hit.t units inside the glass to get here
    if (!hit.front && m.absorb) col = mul(col, transmittance(m.absorb, hit.t));
    return col;
  }

  var local = directLight(scene, hit);
  if (!m.mirror) return local;
  var seen = trace(scene, add(hit.p, mul(hit.n, EPS)), reflect(d, hit.n), depth + 1);
  return add(mul(local, 1 - m.mirror), mul(mul(m.color, seen), m.mirror));
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  return trace(scene, ray.o, ray.d, 0);
}, { gamma: true });`,
      hints: [
        '<code>return sigma.map(function (s) { return Math.exp(-s * dist); });</code> works too.',
        'Just before <code>return col;</code> in the glass branch: <code>if (!hit.front &amp;&amp; m.absorb) col = mul(col, transmittance(m.absorb, hit.t));</code>',
      ],
      check: `expect(near(transmittance([0, 1, 2], 1), [1, Math.exp(-1), Math.exp(-2)]), 'σ = [0, 1, 2] over 1 unit: [1, 0.368, 0.135]');
expect(near(transmittance([0.5, 0.5, 0.5], 0), [1, 1, 1]), 'Zero distance: nothing absorbed');
const __sc = { ambient: [0, 0, 0], lights: [], objects: [
  { type: 'sphere', center: [0, 0, -4], radius: 1, material: { color: [1, 1, 1], glass: 1.5, absorb: [0, 1, 1] } },
  { type: 'plane', point: [0, 0, 1], normal: [0, 0, -1], material: { color: [0, 0, 0] } } ] };
const __c = trace(__sc, [0, 0, 0], [0, 0, -1], 0);
expect(near(__c, mul(mul(sky([0, 0, -1]), 0.9216), [1, Math.exp(-2), Math.exp(-2)]), 2e-3), 'Straight through the middle of a ball of radius 1: 2 units inside, so green and blue are multiplied by e^−2 = 0.135, red untouched');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Rainbows are missing too', html: `<p>We used one index of refraction for all three colours. In reality n depends on the wavelength: crown glass has about 1.53 for violet and 1.51 for red. That small difference, called [[dispersion]], fans white light out into a rainbow in a prism, a raindrop or a diamond ("fire"). Capturing it needs a renderer that tracks wavelengths instead of RGB, which you will build in the GPU part of the course.</p>` },

    { type: 'recap', items: [
      '[[snell\'s law]] n₁ sin θ₁ = n₂ sin θ₂ bends rays; going from the higher index to the lower (glass or water into air) beyond the [[critical angle]] there is [[total internal reflection]].',
      'The [[fresnel equations]] give the reflected fraction; [[schlick\'s approximation]] F0 + (1 − F0)(1 − cos θ)⁵ is close and cheap. Glass reflects 4% head-on and almost 100% at grazing angles.',
      'Glass = F · reflected + (1 − F) · refracted, both traced recursively: the [[whitted ray tracer]] of 1980.',
      'Coloured glass absorbs along the path: multiply by e^(−σ·distance) ([[beer-lambert law]]).',
    ] },
    { type: 'text', html: `<p><b>Next: the physics of light.</b> Your renderer is now a classic ray tracer. It is completely deterministic: no randomness anywhere, so the same scene always gives exactly the same image. And everything in it is ideal: perfect mirrors, perfect glass, point-sized lights, an ambient fake. Real light is messier and more beautiful: soft shadows, blurry reflections, colour bleeding from a red wall onto a white floor, caustics under the glass ball. To get them we need two new ideas: how light is actually measured, and how to add up infinitely many light paths using randomness. That is the next part of the course, and it turns this ray tracer into a path tracer.</p>` },
  ],
});
}
