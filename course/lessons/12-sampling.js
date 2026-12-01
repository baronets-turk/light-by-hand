{
Course.glossary({
  'cosine-weighted sampling': 'Choosing random directions on the hemisphere with density cos θ / π, so directions near the normal are picked more often. For a matte surface it cancels the BRDF and the cosine, leaving a bounce weight equal to the albedo.',
  'tangent frame': 'Three perpendicular unit vectors (t, b, n) attached to a surface point, with n the normal. Directions are generated around the z axis and then rotated into this frame. Also called an orthonormal basis (ONB).',
  'russian roulette': 'Ending a light path at random: continue with probability q and divide the throughput by q, otherwise stop. Paths become finite without changing the expected value.',
  'stratified sampling': 'Splitting the sampling domain (a pixel, the square of two random numbers) into equal cells and putting one random sample in each. Avoids clumps and gaps, so it lowers the variance.',
  'anti-aliasing': 'Removing jagged staircase edges by averaging several samples spread over each pixel\'s area instead of shooting one ray through its centre.',
  'variance reduction': 'Any trick that keeps an estimator\'s expected value but makes its samples scatter less: importance sampling, stratification, next event estimation.',
});

const SM_BASE = `// ---- camera, shapes and intersect (lessons 4–6, as in lesson 11) ----
function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y, w, h) {
  w = w || width; h = h || height;
  var u = (2 * (x + 0.5) / w - 1) * cam.tanHalf * (w / h);
  var v = (1 - 2 * (y + 0.5) / h) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, u), mul(cam.up, v)))) };
}
function hitSphere(o, d, s) {
  var oc = sub(o, s.center);
  var b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius;
  var disc = b * b - c;
  if (disc < 0) return Infinity;
  var q = Math.sqrt(disc);
  if (-b - q > 1e-4) return -b - q;
  if (-b + q > 1e-4) return -b + q;
  return Infinity;
}
function hitPlane(o, d, p) {
  var den = dot(d, p.normal);
  if (Math.abs(den) < 1e-9) return Infinity;
  var t = dot(sub(p.point, o), p.normal) / den;
  return t > 1e-4 ? t : Infinity;
}
function hitBox(o, d, b) {
  var t0 = -Infinity, t1 = Infinity;
  for (var i = 0; i < 3; i++) {
    var inv = 1 / d[i];
    var a = (b.min[i] - o[i]) * inv, c = (b.max[i] - o[i]) * inv;
    if (a > c) { var s = a; a = c; c = s; }
    if (a > t0) t0 = a;
    if (c < t1) t1 = c;
  }
  if (t0 > t1) return Infinity;
  if (t0 > 1e-4) return t0;
  if (t1 > 1e-4) return t1;
  return Infinity;
}
function normalAt(obj, p) {
  if (obj.type === 'sphere') return normalize(sub(p, obj.center));
  if (obj.type === 'plane') return obj.normal;
  var best = Infinity, n = [0, 1, 0];
  for (var i = 0; i < 3; i++) {
    var dl = Math.abs(p[i] - obj.min[i]), dh = Math.abs(p[i] - obj.max[i]);
    if (dl < best) { best = dl; n = [0, 0, 0]; n[i] = -1; }
    if (dh < best) { best = dh; n = [0, 0, 0]; n[i] = 1; }
  }
  return n;
}
function intersect(scene, o, d) {
  var best = Infinity, obj = null;
  for (var k = 0; k < scene.objects.length; k++) {
    var ob = scene.objects[k];
    var t = ob.type === 'sphere' ? hitSphere(o, d, ob) : ob.type === 'plane' ? hitPlane(o, d, ob) : hitBox(o, d, ob);
    if (t < best) { best = t; obj = ob; }
  }
  if (!obj) return null;
  var p = add(o, mul(d, best));
  var n = normalAt(obj, p);
  if (dot(n, d) > 0) n = mul(n, -1);
  return { t: best, p: p, n: n, obj: obj };
}

// ---- uniform hemisphere sampling (lesson 10): pdf 1 / (2π) ----
function sampleHemisphere(n) {
  var z = 1 - 2 * random(), r = Math.sqrt(Math.max(0, 1 - z * z)), phi = 2 * PI * random();
  var w = [r * Math.cos(phi), r * Math.sin(phi), z];
  return dot(w, n) < 0 ? mul(w, -1) : w;
}

// ---- the world (lesson 11) ----
function skyBlue(d) {
  if (d[1] < 0) return [0.35, 0.32, 0.3];
  var t = Math.sqrt(d[1]);
  return mix([1.1, 1.0, 0.88], [0.25, 0.45, 1.0], t);
}
function background(scene, d) { return scene.sky ? scene.sky(d) : [0, 0, 0]; }
function emitted(obj) { return obj.material.emit || [0, 0, 0]; }
var scene = {
  maxDepth: 6,
  sky: skyBlue,
  objects: [
    { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.72, 0.72, 0.72] } },
    { type: 'box', min: [-2.35, 0, -6.5], max: [-2.1, 2.4, 0.5], material: { color: [0.85, 0.1, 0.07] } },
    { type: 'sphere', center: [-0.15, 1, -3.4], radius: 1, material: { color: [0.8, 0.8, 0.8] } },
    { type: 'sphere', center: [-1.35, 0.5, -1.9], radius: 0.5, material: { color: [0.15, 0.35, 0.85] } },
    { type: 'sphere', center: [1.45, 0.6, -2.4], radius: 0.6, material: { color: [0.95, 0.65, 0.2] } },
  ],
};
var cam = makeCamera([0.6, 1.25, 2.2], [-0.35, 0.65, -2.6], 42);

// lesson 11's path tracer: uniform sampling, weight 2 · albedo · cos
function radianceUniform(scene, o, d) {
  var T = [1, 1, 1];
  for (var depth = 0; ; depth++) {
    var hit = intersect(scene, o, d);
    if (!hit) return mul(T, background(scene, d));
    if (depth >= scene.maxDepth) return [0, 0, 0];
    var wi = sampleHemisphere(hit.n);
    T = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));
    o = add(hit.p, mul(hit.n, 1e-4));
    d = wi;
  }
}`;

const SM_ONB = `// tangent frame around n: returns [t, b], with t, b, n perpendicular unit vectors
function onb(n) {
  var a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  var t = normalize(cross(a, n));
  var b = cross(n, t);
  return [t, b];
}
// cosine-weighted direction around n: pdf = cos θ / π
function sampleCosine(n) {
  var u1 = random(), u2 = random();
  var r = Math.sqrt(u1), phi = 2 * PI * u2;
  var x = r * Math.cos(phi), y = r * Math.sin(phi), z = Math.sqrt(Math.max(0, 1 - u1));
  var tb = onb(n);
  return add(add(mul(tb[0], x), mul(tb[1], y)), mul(n, z));
}`;

const SM_COS = `// path tracer with cosine-weighted sampling: the bounce weight is just the albedo
function radianceCos(scene, o, d) {
  var T = [1, 1, 1];
  for (var depth = 0; ; depth++) {
    var hit = intersect(scene, o, d);
    if (!hit) return mul(T, background(scene, d));
    if (depth >= scene.maxDepth) return [0, 0, 0];
    // f · cos / pdf = (albedo / π) · cos / (cos / π) = albedo
    T = mul(T, hit.obj.material.color);
    o = add(hit.p, mul(hit.n, 1e-4));
    d = sampleCosine(hit.n);
  }
}`;

Course.lesson({
  id: 'sampling',
  num: 12,
  part: 'The physics of light',
  title: 'Smarter samples: cosine weighting, Russian roulette, strata',
  minutes: 60,
  summary: 'Same images, much less noise. Sample directions in proportion to the cosine so the matte bounce weight becomes just the albedo, end paths with Russian roulette without bias, and spread samples evenly over the pixel.',
  goals: [
    'derive the pdf cos θ / π and explain why it cancels the Lambert BRDF and the cosine',
    'build a [[tangent frame]] with <code>onb(n)</code> and write <code>sampleCosine(n)</code>',
    'end paths with [[russian roulette]] and explain why the image stays [[unbiased]]',
    'use [[stratified sampling]] for [[anti-aliasing]] and know when it helps',
  ],
  blocks: [
    { type: 'h', text: 'Where the noise in lesson 11 comes from' },
    { type: 'text', html: `<p>Your lesson 11 path tracer picks directions uniformly over the hemisphere and multiplies the throughput by <code>2 · albedo · cos θ</code>. Look at that weight. A direction near the horizon gets a weight close to 0: we paid for a whole ray (intersecting every object) and then multiplied its answer by almost nothing. A direction near the normal gets weight close to 2 · albedo. Even under a perfectly uniform sky, where every direction brings the same light, the samples disagree: the weight alone scatters between 0 and 2 · albedo.</p>
<p>See it for yourself. The widget draws random bounce directions, and the readout measures the weight each one would get under a perfectly uniform sky.</p>` },
    { type: 'widget', title: 'Uniform versus cosine-weighted directions', caption: 'Each dot is a random direction, seen from the side (left) and from above (middle). The histogram (right) counts directions by cos θ, with the matching density drawn on top: flat for uniform, a ramp 2·cos θ for cosine-weighted. Tilt the normal to see the same pattern carried around to a new "up".',
      setup(el, api) {
        const st = { method: 'uniform', n: 800, tilt: 0, pts: [] };
        const V = api.v;
        const onbF = n => { const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]; const t = V.normalize(V.cross(a, n)); return [t, V.cross(n, t)]; };
        const gen = () => {
          const n = [Math.sin(st.tilt), Math.cos(st.tilt), 0];
          const [t, b] = onbF(n);
          st.pts = [];
          for (let i = 0; i < st.n; i++) {
            const u1 = Math.random(), u2 = Math.random();
            let x, y, z;
            if (st.method === 'cos') { const r = Math.sqrt(u1), ph = 2 * Math.PI * u2; x = r * Math.cos(ph); y = r * Math.sin(ph); z = Math.sqrt(1 - u1); }
            else { z = u1; const r = Math.sqrt(1 - z * z), ph = 2 * Math.PI * u2; x = r * Math.cos(ph); y = r * Math.sin(ph); }
            const w = V.add(V.add(V.mul(t, x), V.mul(b, y)), V.mul(n, z));
            st.pts.push({ w, z });
          }
          st.nrm = n; st.t = t; st.b = b;
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok'), ink = api.css('--ink');
          const narrow = W < 600;
          const pw = narrow ? W / 2 : W / 3;
          const R = Math.min(pw * 0.42, H * 0.4);
          const c1 = [pw * 0.5, H * 0.62], c2 = [pw * 1.5, H * 0.5];
          api.line(g, [c1[0] - R * 1.1, c1[1]], [c1[0] + R * 1.1, c1[1]], line, 1);
          g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.arc(c1[0], c1[1], R, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(c2[0], c2[1], R, 0, Math.PI * 2); g.stroke();
          g.fillStyle = st.method === 'cos' ? ok : ray;
          for (const p of st.pts) {
            g.globalAlpha = 0.55;
            g.fillRect(c1[0] + p.w[0] * R - 1, c1[1] - p.w[1] * R - 1, 2.2, 2.2);
            g.fillRect(c2[0] + p.w[0] * R - 1, c2[1] + p.w[2] * R - 1, 2.2, 2.2);
          }
          g.globalAlpha = 1;
          api.arrow(g, c1, [c1[0] + st.nrm[0] * R * 1.15, c1[1] - st.nrm[1] * R * 1.15], nrm, 2.5);
          api.text(g, 'n', c1[0] + st.nrm[0] * R * 1.25, c1[1] - st.nrm[1] * R * 1.25, nrm, 'center', 13, 700);
          api.text(g, 'side view', c1[0], 12, mute, 'center', 11);
          api.text(g, 'top view', c2[0], 12, mute, 'center', 11);
          if (!narrow) {
            const hx0 = 2 * pw + 20, hx1 = W - 12, hy0 = 24, hy1 = H - 26, B = 10;
            const counts = new Array(B).fill(0);
            st.pts.forEach(p => counts[Math.min(B - 1, Math.floor(p.z * B))]++);
            const bw = (hx1 - hx0) / B, sc = (hy1 - hy0) / 2.4;
            counts.forEach((cnt, k) => { const d = cnt / st.pts.length * B; g.fillStyle = st.method === 'cos' ? ok : ray; g.globalAlpha = 0.6; g.fillRect(hx0 + k * bw + 1, hy1 - d * sc, bw - 2, d * sc); g.globalAlpha = 1; });
            api.line(g, [hx0, hy1], [hx1, hy1], line, 1);
            if (st.method === 'cos') api.line(g, [hx0, hy1], [hx1, hy1 - 2 * sc], ink, 1.5, [5, 4]);
            else api.line(g, [hx0, hy1 - sc], [hx1, hy1 - sc], ink, 1.5, [5, 4]);
            api.text(g, 'cos θ: 0', hx0, hy1 + 12, mute, 'left', 11);
            api.text(g, '1', hx1, hy1 + 12, mute, 'right', 11);
            api.text(g, 'histogram of cos θ', (hx0 + hx1) / 2, 12, mute, 'center', 11);
          }
        }, { height: 280 });
        const c = api.controls(el);
        c.select({ label: 'Sampling', options: [['uniform', 'uniform (lesson 11), weight 2·albedo·cos θ'], ['cos', 'cosine-weighted, weight albedo']], value: st.method, onChange: v => { st.method = v; upd(); } });
        c.slider({ label: 'Samples', min: 100, max: 4000, step: 100, value: st.n, format: v => String(v), onInput: v => { st.n = v; upd(); } });
        c.slider({ label: 'Tilt the normal', min: -80, max: 80, step: 1, value: 0, format: v => v + '°', onInput: v => { st.tilt = v * Math.PI / 180; upd(); } });
        c.button({ label: 'Resample', onClick: () => upd() });
        const ro = api.readout(el);
        function upd() {
          gen();
          const mz = st.pts.reduce((a, p) => a + p.z, 0) / st.pts.length;
          const hi = st.pts.filter(p => p.z > 0.5).length / st.pts.length;
          const ws = st.pts.map(p => st.method === 'cos' ? 1 : 2 * p.z);
          const mw = ws.reduce((a, b) => a + b, 0) / ws.length, sw = Math.sqrt(ws.reduce((a, b) => a + (b - mw) ** 2, 0) / ws.length);
          const lo = Math.min(...ws), top = Math.max(...ws);
          ro.innerHTML = `mean cos θ = <b>${mz.toFixed(3)}</b> · within 60° of the normal: <b>${(100 * hi).toFixed(1)}%</b><br>weight ÷ albedo under a uniform sky: ranges from ${lo.toFixed(2)} to ${top.toFixed(2)} · mean <b>${mw.toFixed(3)}</b> · σ (spread) <b>${sw.toFixed(3)}</b>`;
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<p>With uniform directions the weight swings from 0 to 2 × albedo, with a spread σ of about 0.58 × albedo, under a sky that is the same everywhere. That noise is entirely self-inflicted: the scene had none. Switch to cosine-weighted: more dots near the normal, fewer near the horizon, and σ drops to exactly 0.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Where 0.58 comes from', html: `<p>With uniform directions, cos θ is uniform in [0, 1] (lesson 10). A number uniform in [0, 1] has variance 1/12, so the weight <code>2a · cos θ</code> has mean <code>a</code> and standard deviation <code>2a/√12 ≈ 0.577 · a</code>, the number in the readout.</p>` },
    { type: 'callout', kind: 'intuition', title: 'The fix in one sentence', html: `<p>If the cosine is going to scale samples down near the horizon anyway, take <b>fewer</b> samples near the horizon and more near the normal, and stop scaling. That is [[importance sampling]] (lesson 10) with the part of the integrand we know in advance: the cosine.</p>` },

    { type: 'h', text: 'Cosine-weighted directions' },
    { type: 'steps', title: 'Why the pdf cos θ / π makes the weight equal the albedo', items: [
      { title: 'Choose p ∝ cos θ', html: `<p>We want a density over directions proportional to the cosine: <code>p(ω) = c · cos θ</code> for some constant c.</p>` },
      { title: 'Normalize', html: `<p>A pdf must integrate to 1. From lesson 9, <code>∫ cos θ dω = π</code> over the hemisphere, so <code>c · π = 1</code>:</p><pre>p(ω) = cos θ / π</pre>` },
      { title: 'Plug into the estimator', html: `<p>The one-sample estimator of a matte bounce is <code>f · Li · cos θ / p</code> with <code>f = ρ / π</code>:</p><pre>(ρ/π) · Li · cos θ / (cos θ / π) = ρ · Li</pre><p>The π's cancel and the cosines cancel. The bounce weight is just the [[albedo]] ρ.</p>` },
      { title: 'What is left to be noisy', html: `<p>Under a uniform sky, every sample now returns exactly <code>ρ · L</code>: zero variance. In a real scene the only randomness left is <i>which</i> light <code>Li</code> the direction happens to find. We removed all the noise that came from the BRDF and the cosine.</p>` },
    ] },
    { type: 'text', html: `<p>How do you produce directions with density <code>cos θ / π</code>? There is a beautiful trick, due to Malley: throw points uniformly onto a flat disc, then lift each one straight up until it touches the dome. Watch what lifting does.</p>` },
    { type: 'widget', title: 'Drop on a disc, lift to the dome', caption: 'Left: random points spread evenly over a disc, seen from above. Right: the same points seen from the side, lifted straight up by the slider until they sit on the hemisphere. Lifting does not move a point sideways, so from above nothing changes; from the side, the points end up crowded near the top and sparse near the horizon.',
      setup(el, api) {
        const st = { n: 600, lift: 1, pts: [] };
        let ro = null;
        const gen = () => { st.pts = []; for (let i = 0; i < st.n; i++) { const u1 = Math.random(), u2 = Math.random(); st.pts.push({ u1, u2, r: Math.sqrt(u1), phi: 2 * Math.PI * u2 }); } f.redraw(); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ok = api.css('--ok'), line = api.css('--line'), ray = api.css('--ray'), ink = api.css('--ink');
          const pw = W / 2, R = Math.min(pw * 0.42, H * 0.4);
          const c1 = [pw * 0.5, H * 0.5], c2 = [pw * 1.5, H * 0.78];
          g.strokeStyle = line; g.lineWidth = 1;
          g.beginPath(); g.arc(c1[0], c1[1], R, 0, 2 * Math.PI); g.stroke();
          g.beginPath(); g.arc(c2[0], c2[1], R, Math.PI, 0); g.stroke();
          api.line(g, [c2[0] - R * 1.1, c2[1]], [c2[0] + R * 1.1, c2[1]], mute, 1.5);
          g.fillStyle = ok; g.globalAlpha = 0.6;
          st.pts.forEach(p => {
            const x = p.r * Math.cos(p.phi), y = p.r * Math.sin(p.phi), z = Math.sqrt(Math.max(0, 1 - p.u1));
            g.fillRect(c1[0] + x * R - 1, c1[1] + y * R - 1, 2.2, 2.2);
            g.fillRect(c2[0] + x * R - 1, c2[1] - st.lift * z * R - 1, 2.2, 2.2);
          });
          g.globalAlpha = 1;
          const p0 = st.pts[0];
          if (p0) {
            const x = p0.r * Math.cos(p0.phi), y = p0.r * Math.sin(p0.phi), z = Math.sqrt(Math.max(0, 1 - p0.u1));
            api.circle(g, [c1[0] + x * R, c1[1] + y * R], 5, ray, null, 2);
            api.line(g, [c2[0] + x * R, c2[1]], [c2[0] + x * R, c2[1] - st.lift * z * R], ray, 1.5, [3, 3]);
            api.circle(g, [c2[0] + x * R, c2[1] - st.lift * z * R], 5, ray, null, 2);
          }
          api.text(g, 'disc, from above', c1[0], 12, mute, 'center', 11);
          api.text(g, 'side view, lifted', c2[0], 12, mute, 'center', 11);
          if (ro && p0) {
            const z = Math.sqrt(Math.max(0, 1 - p0.u1)), zs = st.pts.map(p => Math.sqrt(Math.max(0, 1 - p.u1)));
            const mz = zs.reduce((a, b) => a + b, 0) / zs.length, hi = zs.filter(v => v > 0.5).length / zs.length;
            ro.innerHTML = `circled point: u₁ = ${p0.u1.toFixed(3)} → distance from the centre r = √u₁ = <b>${p0.r.toFixed(3)}</b> (the √ spreads points evenly over the disc's area) · lifted height z = √(1 − r²) = √(1 − ${p0.u1.toFixed(3)}) = <b>${z.toFixed(3)}</b> = cos θ<br>all ${st.n} points after lifting: mean cos θ = <b>${mz.toFixed(3)}</b> · within 60° of the normal: <b>${(100 * hi).toFixed(1)}%</b>`;
          }
        }, { height: 260 });
        ro = api.readout(el);
        const c = api.controls(el);
        c.slider({ label: 'Lift', min: 0, max: 1, step: 0.02, value: st.lift, format: v => (100 * v).toFixed(0) + '%', onInput: v => { st.lift = v; f.redraw(); } });
        c.slider({ label: 'Points', min: 100, max: 3000, step: 100, value: st.n, format: v => String(v), onInput: v => { st.n = v; gen(); } });
        c.button({ label: 'New points', primary: true, onClick: gen });
        gen();
      } },
    { type: 'callout', kind: 'try', html: '<p>Slide Lift from 0% to 100%. Points near the rim of the disc barely rise and end up near the horizon; points near the centre rise to the top. Compare the readout with the first widget of this lesson in cosine-weighted mode: the same mean cos θ and the same share within 60°.</p>' },
    { type: 'math', formula: `<span class="hl">p(ω) = cos θ / π</span>          weight = f · cos θ / p = (ρ/π) · cos θ · π / cos θ = <span class="hv">ρ</span>

sampling:  r = √u₁   φ = 2π u₂   ω_local = ( r cos φ,  r sin φ,  √(1 − u₁) )`, legend: [
      ['p(ω)', 'the [[pdf]] of [[cosine-weighted sampling]], per steradian. It is 1/π ≈ 0.32 at the normal and 0 at the horizon.'],
      ['ρ', 'the [[albedo]] (per colour channel): all that remains of the bounce weight'],
      ['u₁, u₂', 'two independent uniform random numbers from random()'],
      ['r, φ', 'a uniform point on the disc: distance √u₁ from the centre, angle 2πu₂ around it'],
      ['√(1 − u₁)', 'the lift: the height at which a point at distance r = √u₁ meets the dome, since r² + z² = 1'],
      ['ω_local', 'the direction in a frame where the normal is the z axis. It still has to be rotated around the real normal (next section).'],
    ], caption: 'Cosine-weighted hemisphere sampling (Malley\'s method): the standard way to bounce off a matte surface.' },
    { type: 'callout', kind: 'nerd', title: 'Why lifting gives exactly cos θ / π', html: `<p>Uniform area on the disc means the chance of landing under a patch of the dome is proportional to the patch's <i>shadow</i> on the disc. A patch of solid angle <code>dω</code> at angle θ casts a shadow of area <code>cos θ dω</code> (Nusselt's analog from lesson 9). The disc has area π, so the density is <code>cos θ / π</code>. Or via the CDF: <code>p(θ) = 2 cos θ sin θ</code>, its CDF is <code>sin² θ</code>, and setting it to u₁ gives <code>sin θ = √u₁</code>, which is the r above.</p>` },

    { type: 'h', text: 'A frame around the normal' },
    { type: 'text', html: `<p>Both samplers produce directions around the z axis. A real hit point has its own normal <code>n</code>, pointing anywhere. We need two more unit vectors <code>t</code> and <code>b</code>, perpendicular to <code>n</code> and to each other: a <b>[[tangent frame]]</b> (also called an orthonormal basis, ONB). Then a local direction <code>(x, y, z)</code> becomes <code>x·t + y·b + z·n</code> in the world: the same pattern, carried around to the new "up".</p>
<p>Building one is a cute puzzle. Take any helper vector <code>a</code> that is not parallel to <code>n</code>; <code>cross(a, n)</code> is then perpendicular to <code>n</code>; normalize it to get <code>t</code>; and <code>b = cross(n, t)</code> completes the set (already unit length, since n and t are perpendicular unit vectors). To avoid a nearly parallel helper, use <code>[1, 0, 0]</code> unless <code>n</code> points mostly along x, then use <code>[0, 1, 0]</code>. Swing the normal around and watch the three arrows follow.</p>` },
    { type: 'widget', title: 'Build a frame around any normal', caption: 'Blue: the normal n. Grey dashed: the helper axis a. Orange: cross(a, n) before normalizing. Green t and violet b: the finished frame. Point n along the x axis, then untick the safety switch to see why the helper must change.',
      setup(el, api) {
        const V = api.v;
        const st = { a: 60, b: 30, safe: true };
        let ro = null;
        const frame = () => {
          const A = st.a * Math.PI / 180, B = st.b * Math.PI / 180;
          const n = [Math.cos(A), Math.sin(A) * Math.cos(B), Math.sin(A) * Math.sin(B)];
          const helper = st.safe && Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
          const raw = V.cross(helper, n), len = V.length(raw);
          const t = len > 1e-9 ? V.div(raw, len) : [NaN, NaN, NaN];
          const b = V.cross(n, t);
          return { n, helper, raw, len, t, b };
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), vio = api.css('--vio'), line = api.css('--line'), ink = api.css('--ink');
          const R = Math.min(W * 0.3, H * 0.38), cx = W / 2, cy = H * 0.55;
          const P = v => [cx + (v[0] * 0.9 - v[2] * 0.45) * R, cy - (v[1] - v[2] * 0.3) * R];
          const O = P([0, 0, 0]);
          [[[1.25, 0, 0], 'x'], [[0, 1.25, 0], 'y'], [[0, 0, 1.25], 'z']].forEach(([v, s]) => { api.line(g, O, P(v), line, 1, [2, 3]); api.text(g, s, P(v)[0] + 8, P(v)[1], mute, 'left', 11); });
          const F = frame();
          api.line(g, O, P(F.helper), mute, 1.5, [5, 4]);
          api.text(g, 'a', P(F.helper)[0] + 8, P(F.helper)[1] - 8, mute, 'left', 12, 700);
          api.arrow(g, O, P(F.raw), ray, 2);
          api.arrow(g, O, P(F.n), nrm, 3);
          api.text(g, 'n', P(F.n)[0] + 8, P(F.n)[1] - 8, nrm, 'left', 13, 700);
          if (isFinite(F.t[0])) {
            api.arrow(g, O, P(F.t), ok, 3);
            api.text(g, 't', P(F.t)[0] + 8, P(F.t)[1] + 10, ok, 'left', 13, 700);
            api.arrow(g, O, P(F.b), vio, 3);
            api.text(g, 'b', P(F.b)[0] + 8, P(F.b)[1] + 10, vio, 'left', 13, 700);
          }
          if (ro) {
            const v3 = v => `(${v.map(c => (isFinite(c) ? c : NaN).toFixed(2)).join(', ')})`;
            const ok3 = isFinite(F.t[0]);
            ro.innerHTML = `n = ${v3(F.n)} · |n.x| = ${Math.abs(F.n[0]).toFixed(2)} → helper a = ${v3(F.helper)}<br>` +
              `cross(a, n) = ${v3(F.raw)}, length <b>${F.len.toFixed(3)}</b>` + (F.len < 0.2 ? ' <b style="color:var(--bad)">nearly zero: normalizing it amplifies rounding errors</b>' : '') + `<br>` +
              (ok3 ? `t = ${v3(F.t)} · b = cross(n, t) = ${v3(F.b)} · checks: t·n = ${V.dot(F.t, F.n).toFixed(3)}, b·n = ${V.dot(F.b, F.n).toFixed(3)}, t·b = ${V.dot(F.t, F.b).toFixed(3)}, |b| = ${V.length(F.b).toFixed(3)}` : '<b style="color:var(--bad)">cross(a, n) is zero: t = NaN, the frame is broken</b>');
          }
        }, { height: 280 });
        ro = api.readout(el);
        const c = api.controls(el);
        c.slider({ label: 'Normal: angle from the x axis', min: 0, max: 180, step: 1, value: st.a, format: v => v + '°', onInput: v => { st.a = v; f.redraw(); } });
        c.slider({ label: 'Normal: angle around the x axis', min: 0, max: 360, step: 1, value: st.b, format: v => v + '°', onInput: v => { st.b = v; f.redraw(); } });
        c.check({ label: 'Switch helper when |n.x| > 0.9', value: st.safe, onChange: v => { st.safe = v; f.redraw(); } });
      } },
    { type: 'callout', kind: 'try', html: '<p>Drag "angle from the x axis" down toward 0°: n swings onto the x axis, and at |n.x| > 0.9 the helper jumps from x to y, so cross(a, n) stays long. Untick the switch and do it again: the orange arrow shrinks to nothing, and at exactly 0° the frame breaks.</p>' },
    { type: 'math', formula: `a = |n.x| > 0.9 ? (0, 1, 0) : (1, 0, 0)
<span class="hb">t</span> = normalize(a × n)        <span class="hb">b</span> = n × t

world direction = x · <span class="hb">t</span> + y · <span class="hb">b</span> + z · n`, legend: [
      ['n', 'the surface normal (unit length)'],
      ['a', 'a helper axis that is far from parallel to n, so the cross product is not tiny'],
      ['×', 'cross product (lesson 3): perpendicular to both inputs'],
      ['t, b', 'tangent and bitangent: with n, three mutually perpendicular unit vectors'],
      ['x, y, z', 'the sampled direction in local coordinates, z along the normal'],
    ], caption: 'onb(n) → [t, b]. Any rotation of t and b around n works equally well for a sampler that is symmetric around the normal.' },
    { type: 'callout', kind: 'nerd', title: 'A branch-free version', html: `<p>GPU code prefers no branches. Frisvad (2012) and Duff et al. (Pixar, 2017, "Building an Orthonormal Basis, Revisited") give a formula with one sign and no normalization: <code>s = sign(n.z); a = −1/(s + n.z); b = n.x·n.y·a; t = (1 + s·n.x²·a, s·b, −s·n.x); b = (b, s + n.y²·a, −n.y)</code>. Many GPU path tracers use it. The simple version here is easier to trust.</p>` },
    { type: 'code', id: 'sample-cosine', title: 'onb(n) and sampleCosine(n)', canvas: [320, 180],
      task: `<p>Write the two functions every later lesson uses:</p>
<ol><li><code>onb(n)</code> → <code>[t, b]</code>: two unit vectors perpendicular to <code>n</code> and to each other (recipe above).</li>
<li><code>sampleCosine(n)</code>: a random unit direction with pdf <code>cos θ / π</code> around <code>n</code>: generate <code>(x, y, z)</code> with Malley's method, then return <code>x·t + y·b + z·n</code>.</li></ol>
<p>The picture shows 2000 of your directions around a tilted normal, coloured by cos θ.</p>`,
      starter: `function onb(n) {
  // TODO: pick a helper axis, t = normalize(cross(a, n)), b = cross(n, t)
  return [[1, 0, 0], [0, 1, 0]];
}

function sampleCosine(n) {
  const u1 = random(), u2 = random();
  // TODO: r = sqrt(u1), phi = 2π u2, local (x, y, z), then rotate into the frame of n
  return n;
}

const n = normalize([0.5, 1, 0.3]);
let mc = 0;
for (let i = 0; i < 20000; i++) mc += dot(sampleCosine(n), n) / 20000;
log('mean cos θ = ' + mc.toFixed(4) + '  (2/3 for cosine-weighted)');

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  const [t, b] = onb(n);
  const R = h * 0.42, cx = w / 2, cy = h * 0.55;
  for (let i = 0; i < 2000; i++) {
    const d = sampleCosine(n), c = dot(d, n);
    ctx.fillStyle = 'rgba(' + Math.round(255 * c) + ',' + Math.round(140 + 60 * c) + ',' + Math.round(255 * (1 - c)) + ',0.8)';
    ctx.fillRect(cx + (d[0] * 0.9 - d[2] * 0.4) * R, cy - (d[1] - d[2] * 0.25) * R, 2, 2);
  }
});`,
      solution: SM_ONB + `

const n = normalize([0.5, 1, 0.3]);
let mc = 0;
for (let i = 0; i < 20000; i++) mc += dot(sampleCosine(n), n) / 20000;
log('mean cos θ = ' + mc.toFixed(4) + '  (2/3 for cosine-weighted)');

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  const [t, b] = onb(n);
  const R = h * 0.42, cx = w / 2, cy = h * 0.55;
  for (let i = 0; i < 2000; i++) {
    const d = sampleCosine(n), c = dot(d, n);
    ctx.fillStyle = 'rgba(' + Math.round(255 * c) + ',' + Math.round(140 + 60 * c) + ',' + Math.round(255 * (1 - c)) + ',0.8)';
    ctx.fillRect(cx + (d[0] * 0.9 - d[2] * 0.4) * R, cy - (d[1] - d[2] * 0.25) * R, 2, 2);
  }
});`,
      hints: [
        '<code>onb</code>: <code>const a = Math.abs(n[0]) &gt; 0.9 ? [0, 1, 0] : [1, 0, 0]; const t = normalize(cross(a, n)); return [t, cross(n, t)];</code>',
        'Local direction: <code>const r = Math.sqrt(u1), phi = 2 * PI * u2; const x = r * Math.cos(phi), y = r * Math.sin(phi), z = Math.sqrt(1 - u1);</code>',
        'Rotate: <code>const [t, b] = onb(n); return add(add(mul(t, x), mul(b, y)), mul(n, z));</code>',
      ],
      slots: [
        { find: `  // TODO: pick a helper axis, t = normalize(cross(a, n)), b = cross(n, t)
  return [[1, 0, 0], [0, 1, 0]];`, options: [
          'const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = normalize(cross(a, n));\nreturn [t, cross(n, t)];',
          'const a = [1, 0, 0];\nconst t = normalize(cross(a, n));\nreturn [t, cross(n, t)];',
          'const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = cross(a, n);\nreturn [t, cross(n, t)];',
          'const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = normalize(cross(a, n));\nreturn [t, cross(a, t)];',
        ] },
        { find: `  // TODO: r = sqrt(u1), phi = 2π u2, local (x, y, z), then rotate into the frame of n
  return n;`, options: [
          'const r = Math.sqrt(u1), phi = 2 * PI * u2;\nconst x = r * Math.cos(phi), y = r * Math.sin(phi);\nconst z = Math.sqrt(1 - u1);\nconst [t, b] = onb(n);\nreturn add(add(mul(t, x), mul(b, y)), mul(n, z));',
          'const r = u1, phi = 2 * PI * u2;\nconst x = r * Math.cos(phi), y = r * Math.sin(phi);\nconst z = Math.sqrt(1 - u1 * u1);\nconst [t, b] = onb(n);\nreturn add(add(mul(t, x), mul(b, y)), mul(n, z));',
          'const r = Math.sqrt(u1), phi = PI * u2;\nconst x = r * Math.cos(phi), y = r * Math.sin(phi);\nconst z = Math.sqrt(1 - u1);\nconst [t, b] = onb(n);\nreturn add(add(mul(t, x), mul(b, y)), mul(n, z));',
          'const r = Math.sqrt(u1), phi = 2 * PI * u2;\nconst x = r * Math.cos(phi), y = r * Math.sin(phi);\nconst z = 1 - u1;\nconst [t, b] = onb(n);\nreturn add(add(mul(t, x), mul(b, y)), mul(n, z));',
        ] },
      ],
      check: `const ns = [[0, 1, 0], [0, 0, -1], [1, 0, 0], [-1, 0, 0], normalize([0.3, -0.8, 0.52]), normalize([0.95, 0.3, 0.1])];
let frameOK = true;
for (const n of ns) { const [t, b] = onb(n); if (!(near(length(t), 1, 1e-6) && near(length(b), 1, 1e-6) && Math.abs(dot(t, n)) < 1e-6 && Math.abs(dot(b, n)) < 1e-6 && Math.abs(dot(t, b)) < 1e-6)) frameOK = false; }
expect(frameOK, 'onb(n) gives unit t and b, perpendicular to n and to each other, for normals pointing any way (including straight along x)');
let unit = true, above = true;
for (const n of ns) for (let i = 0; i < 2000; i++) { const d = sampleCosine(n); if (Math.abs(length(d) - 1) > 1e-6) unit = false; if (dot(d, n) < -1e-9) above = false; }
expect(unit, 'sampleCosine returns unit vectors');
expect(above, 'Every direction is on the side of the normal (dot(d, n) ≥ 0)');
const n0 = normalize([0.3, -0.8, 0.52]); let mc = 0, hi = 0, mv = [0, 0, 0]; const N = 60000;
for (let i = 0; i < N; i++) { const d = sampleCosine(n0), c = dot(d, n0); mc += c; if (c > 0.5) hi++; mv = add(mv, d); }
expect(near(mc / N, 2 / 3, 0.01), 'Mean cos θ is 2/3 for cosine-weighted sampling (uniform would give 1/2): got ' + (mc / N).toFixed(3));
expect(near(hi / N, 0.75, 0.01), '75% of directions are within 60° of the normal (sin²60° = 0.75): got ' + (100 * hi / N).toFixed(1) + '%');
expect(near(div(mv, N), mul(n0, 2 / 3), 0.012), 'The directions are symmetric around n: their average is (2/3)·n');`,
    },

    { type: 'h', text: 'Plug it into the path tracer' },
    { type: 'text', html: `<p>The path tracer loop barely changes: pick the next direction with <code>sampleCosine</code>, and multiply the throughput by the albedo alone. Fewer multiplications, fewer samples wasted near the horizon, and a weight that never exceeds the albedo. Let's see how much it buys.</p>` },
    { type: 'code', id: 'pt-cosine', title: 'Same samples, less noise', canvas: [360, 135],
      task: `<p>Write <code>radianceCos(scene, o, d)</code>: the throughput loop from lesson 11 (the prelude has it as <code>radianceUniform</code>), but with <code>sampleCosine(hit.n)</code> for the next direction and <code>T = T · albedo</code> as the weight.</p>
<p>The render shows the left half with uniform sampling and the right half with yours, both at 12 samples per pixel. The log prints the measured noise of one pixel for each.</p>`,
      prelude: SM_BASE + '\n\n' + SM_ONB,
      starter: `function radianceCos(scene, o, d) {
  let T = [1, 1, 1];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) return mul(T, background(scene, d));
    if (depth >= scene.maxDepth) return [0, 0, 0];
    // TODO: cosine-weighted direction, weight = albedo
    const wi = sampleHemisphere(hit.n);
    T = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));
    o = add(hit.p, mul(hit.n, 1e-4));
    d = wi;
  }
}

const half = width / 2;
progressive((x, y) => {
  const left = x < half;
  const r = cameraRay(cam, (x % half) + random() - 0.5, y + random() - 0.5, half, height);
  return left ? radianceUniform(scene, r.o, r.d) : radianceCos(scene, r.o, r.d);
}, { frames: 12, tonemap: 'aces', gamma: true, exposure: 0.4 });

// noise of one pixel (a floor point in the soft shadow of the big sphere)
const P = [0.6, 1, -2.4];
for (const [name, fn] of [['uniform', radianceUniform], ['cosine ', radianceCos]]) {
  let s = 0, s2 = 0; const N = 4000;
  for (let i = 0; i < N; i++) { const v = luminance(fn(scene, P, [0, -1, 0])); s += v; s2 += v * v; }
  log(name + ': mean ' + (s / N).toFixed(4) + '   σ of one sample ' + Math.sqrt(s2 / N - (s / N) ** 2).toFixed(4));
}`,
      solution: SM_COS + `

const half = width / 2;
progressive((x, y) => {
  const left = x < half;
  const r = cameraRay(cam, (x % half) + random() - 0.5, y + random() - 0.5, half, height);
  return left ? radianceUniform(scene, r.o, r.d) : radianceCos(scene, r.o, r.d);
}, { frames: 12, tonemap: 'aces', gamma: true, exposure: 0.4 });

// noise of one pixel (a floor point in the soft shadow of the big sphere)
const P = [0.6, 1, -2.4];
for (const [name, fn] of [['uniform', radianceUniform], ['cosine ', radianceCos]]) {
  let s = 0, s2 = 0; const N = 4000;
  for (let i = 0; i < N; i++) { const v = luminance(fn(scene, P, [0, -1, 0])); s += v; s2 += v * v; }
  log(name + ': mean ' + (s / N).toFixed(4) + '   σ of one sample ' + Math.sqrt(s2 / N - (s / N) ** 2).toFixed(4));
}`,
      hints: [
        'Replace the two lines that pick <code>wi</code> and update <code>T</code>: <code>const wi = sampleCosine(hit.n); T = mul(T, hit.obj.material.color);</code>',
        'Keep the rest: move <code>o</code> slightly above the hit point and set <code>d = wi</code>.',
      ],
      slots: [
        { find: `    // TODO: cosine-weighted direction, weight = albedo
    const wi = sampleHemisphere(hit.n);
    T = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));`, options: [
          'const wi = sampleCosine(hit.n);\nT = mul(T, hit.obj.material.color);',
          'const wi = sampleCosine(hit.n);\nT = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));',
          'const wi = sampleCosine(hit.n);\nT = mul(T, mul(hit.obj.material.color, dot(wi, hit.n)));',
          'const wi = sampleCosine(hit.n);\nT = mul(T, mul(hit.obj.material.color, 1 / PI));',
        ] },
      ],
      check: `const floorOf = a => ({ type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: a } });
const grey = { objects: [floorOf([0.5, 0.5, 0.5])], sky: d => [1, 1, 1], maxDepth: 4 };
let s = 0, s2 = 0; const N = 5000;
for (let i = 0; i < N; i++) { const v = radianceCos(grey, [0, 1, 0], [0, -1, 0])[0]; s += v; s2 += v * v; }
const m = s / N, sd = Math.sqrt(Math.max(0, s2 / N - m * m));
expect(near(m, 0.5, 1e-6), 'Floor of albedo 0.5 under a uniform sky of 1: the average is 0.5 (got ' + m.toFixed(4) + ')');
expect(sd < 1e-6, 'And every single sample is exactly 0.5: zero noise, because the weight is just the albedo (σ = ' + sd.toExponential(2) + ')');
let sc = [0, 0, 0]; for (let i = 0; i < 2000; i++) sc = add(sc, radianceCos({ objects: [floorOf([1, 0.5, 0.25])], sky: d => [1, 1, 1], maxDepth: 4 }, [0, 1, 0], [0, -1, 0]));
expect(near(div(sc, 2000), [1, 0.5, 0.25], 1e-6), 'Each channel is weighted by its own albedo');
const P = [0.6, 1, -2.4]; let a = 0, b = 0, a2 = 0, b2 = 0; const M = 6000;
for (let i = 0; i < M; i++) { const u = luminance(radianceUniform(scene, P, [0, -1, 0])), c = luminance(radianceCos(scene, P, [0, -1, 0])); a += u; a2 += u * u; b += c; b2 += c * c; }
const su = Math.sqrt(a2 / M - (a / M) ** 2), sc2 = Math.sqrt(b2 / M - (b / M) ** 2);
expect(Math.abs(a / M - b / M) < 0.06 * (a / M), 'Both estimators agree on the average (' + (a / M).toFixed(3) + ' vs ' + (b / M).toFixed(3) + '): cosine sampling changes the noise, not the answer');
expect(sc2 < 0.9 * su, 'Cosine sampling has less noise in a real scene (σ ' + sc2.toFixed(3) + ' vs ' + su.toFixed(3) + ')');`,
    },
    { type: 'quiz', q: 'You switch to cosine-weighted directions but keep the old weight 2 · albedo · cos θ. What happens to the image?', options: [
      { text: 'Nothing: both are valid estimators', why: 'The weight must be f · cos / p for the pdf you actually used. The old weight belongs to the uniform pdf.' },
      'It becomes too bright: on average cos θ is now 2/3, so the weight averages 4/3 · albedo instead of albedo',
      { text: 'It becomes too dark, because cosine sampling avoids the horizon', why: 'Check the average: E[2 cos θ] under the cosine pdf is 2 · 2/3 = 4/3 > 1.' },
      { text: 'Only the noise changes', why: 'Using the wrong pdf in the weight is a bias: the average converges to the wrong value.' },
    ], answer: 1, explain: 'Every sampler comes with its own pdf, and the weight must divide by exactly that pdf. Mixing them up does not add noise, it adds bias: a white floor under a white sky would come out 33% brighter than the sky.' },

    { type: 'h', text: 'Surfaces that glow' },
    { type: 'text', html: `<p>Until now all light came from the sky. A lamp is just a surface that emits light on its own: give its material an <code>emit</code> colour (the prelude's <code>emitted(obj)</code> returns it, or black). That is the <code>Le</code> term of the rendering equation.</p>
<p>A path can now collect light at <i>every</i> hit, not only when it escapes. So the loop keeps a running sum <code>L</code> next to the throughput: at each hit, add <code>T · emitted</code>. A path that bounces three times inside a glowing room collects light three times, each time weighted by the T it has left.</p>` },
    { type: 'code', id: 'roulette', title: 'Collect emitted light, and measure what a bounce limit loses', canvas: [240, 135],
      task: `<p>Complete <code>radiance(scene, o, d)</code>: at every hit, before the bounce limit test, add the emitted light <code>L = L + T · emitted(hit.obj)</code>. On a miss it already returns <code>L + T · background</code>.</p>
<p>The check puts the camera inside a closed sphere that glows with radiance 1 and has albedo 0.5. The first hit adds 1, the second 0.5, the third 0.25, and so on: the exact answer is 1 + 0.5 + 0.25 + … = <b>2</b>. With <code>maxDepth = 3</code> your tracer can only add four terms, 1.875. The program logs what each limit gives.</p>
<p>The render adds a glowing sphere to the scene.</p>`,
      prelude: SM_BASE + '\n\n' + SM_ONB,
      starter: `function radiance(scene, o, d) {
  let T = [1, 1, 1], L = [0, 0, 0];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) return add(L, mul(T, background(scene, d)));
    // TODO: add emitted light, weighted by T
    if (depth >= scene.maxDepth) return L;
    T = mul(T, hit.obj.material.color);
    o = add(hit.p, mul(hit.n, 1e-4));
    d = sampleCosine(hit.n);
  }
}

const furnace = { objects: [{ type: 'sphere', center: [0, 0, 0], radius: 1, material: { color: [0.5, 0.5, 0.5], emit: [1, 1, 1] } }] };
for (const k of [0, 1, 2, 3, 5, 10, 20]) log('maxDepth ' + k + ':  ' + radiance(Object.assign({ maxDepth: k }, furnace), [0, 0, 0], [0, 1, 0])[0].toFixed(6) + '   (exact 2)');

const glow = Object.assign({}, scene, { maxDepth: 8, sky: d => mul(skyBlue(d), 0.35), objects: scene.objects.concat([
  { type: 'sphere', center: [0.7, 0.4, -1.4], radius: 0.4, material: { color: [0, 0, 0], emit: [6, 2.7, 0.8] } },
]) });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(glow, r.o, r.d);
}, { frames: 32, tonemap: 'aces', gamma: true, exposure: 0.6 });`,
      solution: `function radiance(scene, o, d) {
  let T = [1, 1, 1], L = [0, 0, 0];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) return add(L, mul(T, background(scene, d)));
    L = add(L, mul(T, emitted(hit.obj)));
    if (depth >= scene.maxDepth) return L;
    T = mul(T, hit.obj.material.color);
    o = add(hit.p, mul(hit.n, 1e-4));
    d = sampleCosine(hit.n);
  }
}

const furnace = { objects: [{ type: 'sphere', center: [0, 0, 0], radius: 1, material: { color: [0.5, 0.5, 0.5], emit: [1, 1, 1] } }] };
for (const k of [0, 1, 2, 3, 5, 10, 20]) log('maxDepth ' + k + ':  ' + radiance(Object.assign({ maxDepth: k }, furnace), [0, 0, 0], [0, 1, 0])[0].toFixed(6) + '   (exact 2)');

const glow = Object.assign({}, scene, { maxDepth: 8, sky: d => mul(skyBlue(d), 0.35), objects: scene.objects.concat([
  { type: 'sphere', center: [0.7, 0.4, -1.4], radius: 0.4, material: { color: [0, 0, 0], emit: [6, 2.7, 0.8] } },
]) });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(glow, r.o, r.d);
}, { frames: 32, tonemap: 'aces', gamma: true, exposure: 0.6 });`,
      hints: [
        'One line, right after the miss test: <code>L = add(L, mul(T, emitted(hit.obj)));</code>',
        'It must come before <code>if (depth &gt;= scene.maxDepth) return L;</code>, so that the last surface a path reaches still adds its glow.',
      ],
      slots: [
        { find: `    // TODO: add emitted light, weighted by T`, options: ['L = add(L, mul(T, emitted(hit.obj)));', 'L = add(L, emitted(hit.obj));', 'L = mul(T, emitted(hit.obj));', 'L = add(L, mul(T, hit.obj.material.color));'] },
      ],
      check: `expect(near(radiance({ objects: [], sky: d => [0.2, 0.4, 0.6], maxDepth: 5 }, [0, 0, 0], [0, 1, 0]), [0.2, 0.4, 0.6]), 'A miss returns the sky');
const fur = k => ({ maxDepth: k, objects: [{ type: 'sphere', center: [0, 0, 0], radius: 1, material: { color: [0.5, 0.5, 0.5], emit: [1, 1, 1] } }] });
expect(near(radiance(fur(0), [0, 0, 0], [0, 1, 0]), [1, 1, 1], 1e-9), 'With maxDepth 0 the path sees the glowing wall once: exactly 1');
expect(near(radiance(fur(3), [0, 0, 0], [0, 1, 0]), [1.875, 1.875, 1.875], 1e-9), 'With maxDepth 3: 1 + 0.5 + 0.25 + 0.125 = 1.875, not 2. The bounce limit cuts off the rest of the series');
expect(near(radiance(fur(10), [0, 0, 0], [0, 1, 0])[0], 2 - Math.pow(0.5, 10), 1e-9), 'With maxDepth 10: 2 − 0.5¹⁰ ≈ 1.999. Closer, never exact, and every extra bounce costs a ray');
const glowing = { maxDepth: 4, objects: [{ type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0, 0, 0], emit: [0.3, 0.6, 0.9] } }] };
expect(near(radiance(glowing, [0, 1, 0], [0, -1, 0]), [0.3, 0.6, 0.9], 1e-9), 'A black glowing floor returns exactly its emission colour');`,
    },
    { type: 'h', text: 'Russian roulette: ending paths without bias' },
    { type: 'text', html: `<p>So far paths end at <code>maxDepth</code>. That is a bias: light that needs more bounces is missing. You just measured it: 1.875 instead of 2 with three bounces. Raising the limit costs time on paths whose throughput is already tiny: after five bounces on a 0.3-albedo surface, T ≈ 0.002 and the path can barely change the pixel.</p>
<p>The fix is a game. At a bounce, flip a biased coin that comes up "survive" with probability <code>q</code>. If the path dies, it contributes 0 from here on. If it survives, it must make up for the ones that died, so it carries <code>1/q</code> times its light. Does the average stay right? Play it: the thing being estimated has true value 1.</p>` },
    { type: 'widget', title: 'Play the roulette', caption: 'Each trial estimates a quantity whose true value is 1 (the light the rest of a path would bring). With probability q the path survives and returns 1/q; otherwise it returns 0. The bars show how often each outcome happened; the running average converges to 1 for every q. The readout shows the price: more scatter, less work.',
      setup(el, api) {
        const st = { q: 0.4, n: 0, sum: 0, sum2: 0, path: [], zeros: 0 };
        const trial = () => { const v = Math.random() < st.q ? 1 / st.q : 0; st.n++; st.sum += v; st.sum2 += v * v; if (v === 0) st.zeros++; st.path.push(st.sum / st.n); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ink = api.css('--ink'), bad = api.css('--bad');
          const hw = Math.min(W * 0.35, 260), x0 = 20, y0 = 26, y1 = H - 30;
          const bw = hw / 2 - 10;
          const fr0 = st.n ? st.zeros / st.n : 1 - st.q, fr1 = 1 - fr0;
          g.fillStyle = bad; g.globalAlpha = 0.7; g.fillRect(x0, y1 - fr0 * (y1 - y0), bw, fr0 * (y1 - y0));
          g.fillStyle = nrm; g.fillRect(x0 + bw + 20, y1 - fr1 * (y1 - y0), bw, fr1 * (y1 - y0)); g.globalAlpha = 1;
          api.text(g, 'killed: 0', x0 + bw / 2, y1 + 14, mute, 'center', 12);
          api.text(g, 'survived: ' + (1 / st.q).toFixed(2), x0 + bw * 1.5 + 20, y1 + 14, mute, 'center', 12);
          api.text(g, 'outcome frequencies', x0, 12, mute, 'left', 11);
          const gx0 = x0 + hw + 40, gx1 = W - 14;
          if (gx1 - gx0 > 80) {
            const Y = v => y0 + (1 - v / 2) * (y1 - y0);
            api.line(g, [gx0, y1], [gx1, y1], line, 1); api.line(g, [gx0, y0], [gx0, y1], line, 1);
            api.line(g, [gx0, Y(1)], [gx1, Y(1)], ink, 1.5, [5, 4]);
            api.text(g, 'true value 1', gx1, Y(1) - 10, ink, 'right', 11);
            if (st.n) {
              const L = Math.log10(Math.max(10, st.n));
              g.strokeStyle = ray; g.lineWidth = 2; g.beginPath();
              const stp = Math.max(1, Math.floor(st.n / 600));
              for (let i = 0; i < st.n; i += stp) { const x = gx0 + Math.log10(i + 1) / L * (gx1 - gx0), y = Math.max(y0, Math.min(y1, Y(st.path[i]))); i ? g.lineTo(x, y) : g.moveTo(x, y); }
              g.stroke();
            }
            api.text(g, 'running average (log scale of trials)', gx0, 12, mute, 'left', 11);
          }
        }, { height: 240 });
        const c = api.controls(el);
        const reset = () => { st.n = 0; st.sum = 0; st.sum2 = 0; st.path = []; st.zeros = 0; };
        c.slider({ label: 'Survival probability q', min: 0.05, max: 1, step: 0.05, value: st.q, onInput: v => { st.q = v; reset(); upd(); } });
        c.button({ label: '+10 trials', onClick: () => { for (let i = 0; i < 10; i++) trial(); upd(); } });
        c.button({ label: '+1000 trials', primary: true, onClick: () => { for (let i = 0; i < 1000; i++) trial(); upd(); } });
        c.button({ label: 'Reset', onClick: () => { reset(); upd(); } });
        const ro = api.readout(el);
        function upd() {
          const m = st.n ? st.sum / st.n : 0, v = st.n ? st.sum2 / st.n - m * m : 0;
          ro.innerHTML = `expected result = q · (1/q) + (1 − q) · 0 = ${st.q.toFixed(2)} · ${(1 / st.q).toFixed(2)} + ${(1 - st.q).toFixed(2)} · 0 = <b>${(st.q * (1 / st.q)).toFixed(2)}</b><br>trials <b>${st.n}</b> · average <b>${st.n ? m.toFixed(4) : '–'}</b> (true 1) · variance measured ${st.n > 1 ? v.toFixed(3) : '–'}, theory 1/q − 1 = <b>${(1 / st.q - 1).toFixed(3)}</b> · work per trial: <b>${(100 * st.q).toFixed(0)}%</b> of always continuing`;
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<p>The average stays right for every q; only the scatter and the work change. So which q? A path whose throughput T has shrunk to 0.01 can barely change the pixel, so it may as well die often; a path with T ≈ 1 should almost always continue. The usual rule is <code>q = max(T.r, T.g, T.b)</code>: dim paths die young, and a survivor divided by q has its brightest channel back at 1. Follow one path and watch T.</p>` },
    { type: 'widget', title: 'Roulette along one path', caption: 'A path bounces inside a closed room whose walls glow with radiance 1 and reflect light with the chosen albedo. Each column is one bounce: the faint bars are T after multiplying by the albedo, the solid bars T after the roulette division. From bounce 3 on, q = max(T) decides whether the path goes on. "1000 paths" compares the average with the exact answer.',
      setup(el, api) {
        const mats = { red: [0.85, 0.1, 0.07], grey: [0.5, 0.5, 0.5], white: [0.9, 0.9, 0.9], dark: [0.2, 0.2, 0.2] };
        const START = 3, EMIT = 1, CAP = 1000;
        const st = { mat: 'red', path: null, stats: null };
        let ro = null;
        const newPath = () => ({ T: [1, 1, 1], L: [0, 0, 0], cols: [], rows: [], done: false });
        const step = P => {
          if (P.done) return;
          const k = P.cols.length, rho = mats[st.mat];
          P.L = P.L.map((v, i) => v + P.T[i] * EMIT);
          const Tm = P.T.map((v, i) => v * rho[i]);
          let txt = `bounce ${k + 1}: add the glow T · 1 → L = [${P.L.map(v => v.toFixed(3)).join(', ')}] · T × albedo = [${Tm.map(v => v.toFixed(3)).join(', ')}]`;
          let Ta = Tm, rr = null;
          if (k + 1 >= START) {
            const q = Math.min(1, Math.max(...Tm)), coin = Math.random();
            rr = { q, coin, alive: coin < q };
            if (!rr.alive || k + 1 >= CAP) { txt += ` · q = max(T) = ${q.toFixed(3)}, coin ${coin.toFixed(3)} ≥ q → <b>killed</b>`; P.done = true; }
            else { Ta = Tm.map(v => v / q); txt += ` · q = max(T) = ${q.toFixed(3)}, coin ${coin.toFixed(3)} &lt; q → <b>survives</b>, T ÷ q = [${Ta.map(v => v.toFixed(3)).join(', ')}]`; }
          }
          P.T = Ta;
          P.cols.push({ Tm, Ta: P.done ? null : Ta, rr });
          P.rows.push(txt);
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), line = api.css('--line'), ink = api.css('--ink'), bad = api.css('--bad');
          const rgb = ['#e5533d', '#3fb36b', '#4a7dff'];
          const L = 30, R = W - 10, T0 = 16, B = H - 24;
          const P = st.path, n = P ? P.cols.length : 0, slots = Math.max(8, n);
          const cw = (R - L) / slots, Y = v => B - Math.min(1.2, v) / 1.2 * (B - T0);
          api.line(g, [L, B], [R, B], line, 1);
          api.line(g, [L, Y(1)], [R, Y(1)], line, 1, [3, 3]);
          api.text(g, '1', L - 8, Y(1), mute, 'right', 11);
          api.text(g, '0', L - 8, B, mute, 'right', 11);
          if (P) P.cols.forEach((c, k) => {
            const x0 = L + k * cw, bw = Math.max(1, (cw - 6) / 3);
            for (let i = 0; i < 3; i++) {
              g.fillStyle = rgb[i]; g.globalAlpha = 0.25; g.fillRect(x0 + 3 + i * bw, Y(c.Tm[i]), bw - 1, B - Y(c.Tm[i]));
              if (c.Ta) { g.globalAlpha = 0.9; g.fillRect(x0 + 3 + i * bw + bw * 0.2, Y(c.Ta[i]), bw * 0.6, B - Y(c.Ta[i])); }
            }
            g.globalAlpha = 1;
            api.text(g, String(k + 1), x0 + cw / 2, B + 12, mute, 'center', 10);
            if (c.rr && !c.rr.alive) api.text(g, '✕', x0 + cw / 2, T0 + 6, bad, 'center', 14, 700);
            else if (c.rr) api.text(g, 'q ' + c.rr.q.toFixed(2), x0 + cw / 2, T0 + 6, ink, 'center', 10);
          });
          api.text(g, 'T per channel at each bounce', L + 4, T0 - 8 < 6 ? 6 : T0 - 8, mute, 'left', 11);
          if (ro) {
            const rho = mats[st.mat], exact = rho.map(r => EMIT / (1 - r));
            let h = P ? P.rows.map(r => `<div>${r}</div>`).join('') : '<div>Press Step.</div>';
            if (st.stats) { const s = st.stats; h += `<div style="margin-top:6px">${s.n} paths: average L = <b>[${s.sum.map(v => (v / s.n).toFixed(3)).join(', ')}]</b> · exact 1 / (1 − albedo) = <b>[${exact.map(v => v.toFixed(3)).join(', ')}]</b> · average bounces per path <b>${(s.bounces / s.n).toFixed(1)}</b></div>`; }
            ro.innerHTML = h;
          }
        }, { height: 220 });
        ro = api.readout(el);
        const c = api.controls(el);
        c.button({ label: 'Step', primary: true, onClick: () => { if (!st.path || st.path.done) st.path = newPath(); step(st.path); f.redraw(); } });
        c.button({ label: 'Whole path', onClick: () => { st.path = newPath(); while (!st.path.done) step(st.path); f.redraw(); } });
        c.button({ label: '1000 paths', onClick: () => {
          const s = st.stats || { n: 0, sum: [0, 0, 0], bounces: 0 };
          for (let i = 0; i < 1000; i++) { const P = newPath(); while (!P.done) step(P); s.n++; s.sum = s.sum.map((v, j) => v + P.L[j]); s.bounces += P.cols.length; }
          st.stats = s; f.redraw();
        } });
        c.select({ label: 'Wall albedo', options: [['red', 'red (0.85, 0.1, 0.07)'], ['grey', 'grey 0.5'], ['white', 'white 0.9'], ['dark', 'dark 0.2']], value: st.mat, onChange: v => { st.mat = v; st.path = null; st.stats = null; f.redraw(); } });
      } },
    { type: 'callout', kind: 'try', html: '<p>Red walls: after a few bounces green and blue are almost 0, red is still large, so q is high and the path usually survives; after the division red is back at 1 and green and blue stay tiny. Dark walls: q is small from bounce 3, and most paths die there. Press "1000 paths" a few times: the average approaches the exact answer, even though no path ran forever.</p>' },
    { type: 'text', html: `<p>This trick is <b>[[russian roulette|Russian roulette]]</b> (the name comes from James Arvo and David Kirk, 1990, borrowing an idea from 1940s neutron transport). No depth limit, no bias, and dim paths die young.</p>` },
    { type: 'math', formula: `continue with probability q:   T ← T / q          stop otherwise (contributes 0)

E[result] = <span class="hl">q · (X / q) + (1 − q) · 0 = X</span>          Var grows by about X² · (1/q − 1)

usual choice:   q = min(1, max(T.r, T.g, T.b))    after the first few bounces`, legend: [
      ['q', 'survival probability, between 0 and 1'],
      ['X', 'whatever the rest of the path would have contributed'],
      ['T / q', 'survivors carry the energy of the killed paths; on average nothing is lost'],
      ['1/q − 1', 'the price: extra variance (the readout of the first widget). Small q = cheaper but noisier.'],
      ['max(T)', 'kill paths in proportion to how little they can still contribute; after dividing, survivors have T ≈ 1 again'],
    ], caption: 'Russian roulette trades a little variance for a lot of speed, with zero bias.' },
    { type: 'callout', kind: 'warn', title: 'Two classic roulette bugs', html: `<ul><li><b>Forgetting to divide by q.</b> The image gets darker the more aggressive the roulette: you are throwing energy away. The check below catches it with a furnace test.</li><li><b>Using a q that can be 0.</b> A black surface (albedo 0) gives q = 0 and then T / q = NaN. Clamp q to something like ≥ 0.05, or stop the path directly when T is exactly 0.</li></ul>` },
    { type: 'code', id: 'roulette-rr', title: 'Russian roulette, checked in a glowing furnace', canvas: [240, 135],
      task: `<p>Your emission tracer from the previous exercise is in the editor. Add Russian roulette, exactly as in the widget:</p>
<ol><li>Keep the <code>scene.maxDepth</code> limit only as a safety net (the checks set it to 1000).</li>
<li>From <code>depth &gt;= 3</code> on, right after <code>T = T · albedo</code>: <code>q = min(1, max(T))</code>; if <code>random() &gt;= q</code> return <code>L</code>; otherwise <code>T = T / q</code>.</li></ol>
<p>The check uses the same furnace: a closed sphere with albedo 0.5 that glows with radiance 1. The exact answer is 1 + 0.5 + 0.25 + … = 1/(1 − 0.5) = <b>2</b>. With a bounce limit you got 2 − 0.5<sup>maxDepth</sup>; with roulette and no limit you must get 2 on average.</p>
<p>The render is the glowing sphere again (64 frames, about 20 seconds). The warm speckles on far-away surfaces are paths that found the glow by chance, the same problem as the sun in lesson 11; lesson 14 removes them.</p>`,
      prelude: SM_BASE + '\n\n' + SM_ONB,
      starter: `function radiance(scene, o, d) {
  let T = [1, 1, 1], L = [0, 0, 0];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) return add(L, mul(T, background(scene, d)));
    L = add(L, mul(T, emitted(hit.obj)));
    if (depth >= scene.maxDepth) return L;
    T = mul(T, hit.obj.material.color);
    // TODO: Russian roulette from depth 3 on
    o = add(hit.p, mul(hit.n, 1e-4));
    d = sampleCosine(hit.n);
  }
}

const glow = Object.assign({}, scene, { maxDepth: 64, sky: d => mul(skyBlue(d), 0.35), objects: scene.objects.concat([
  { type: 'sphere', center: [0.7, 0.4, -1.4], radius: 0.4, material: { color: [0, 0, 0], emit: [6, 2.7, 0.8] } },
]) });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(glow, r.o, r.d);
}, { frames: 64, tonemap: 'aces', gamma: true, exposure: 0.6 });`,
      solution: `function radiance(scene, o, d) {
  let T = [1, 1, 1], L = [0, 0, 0];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) return add(L, mul(T, background(scene, d)));
    L = add(L, mul(T, emitted(hit.obj)));
    if (depth >= scene.maxDepth) return L;
    T = mul(T, hit.obj.material.color);
    if (depth >= 3) {
      const q = Math.min(1, Math.max(T[0], T[1], T[2]));
      if (random() >= q) return L;   // killed: nothing more from this path
      T = div(T, q);                 // survived: carry the energy of the killed ones
    }
    o = add(hit.p, mul(hit.n, 1e-4));
    d = sampleCosine(hit.n);
  }
}

const glow = Object.assign({}, scene, { maxDepth: 64, sky: d => mul(skyBlue(d), 0.35), objects: scene.objects.concat([
  { type: 'sphere', center: [0.7, 0.4, -1.4], radius: 0.4, material: { color: [0, 0, 0], emit: [6, 2.7, 0.8] } },
]) });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(glow, r.o, r.d);
}, { frames: 64, tonemap: 'aces', gamma: true, exposure: 0.6 });`,
      hints: [
        'The roulette goes right after <code>T = mul(T, hit.obj.material.color);</code> and before the new ray is set up.',
        'Roulette after the albedo multiplication: <code>if (depth &gt;= 3) { const q = Math.min(1, Math.max(T[0], T[1], T[2])); if (random() &gt;= q) return L; T = div(T, q); }</code>',
        'A black material (albedo 0) gives q = 0: then <code>random() &gt;= 0</code> is always true and the path ends before dividing by zero. Good.',
      ],
      slots: [
        { find: `    // TODO: Russian roulette from depth 3 on`, options: [
          'if (depth >= 3) {\n  const q = Math.min(1, Math.max(T[0], T[1], T[2]));\n  if (random() >= q) return L;\n  T = div(T, q);\n}',
          'if (depth >= 3) {\n  const q = Math.min(1, Math.max(T[0], T[1], T[2]));\n  if (random() >= q) return L;\n  T = mul(T, q);\n}',
          'if (depth >= 3) {\n  const q = Math.min(1, Math.max(T[0], T[1], T[2]));\n  if (random() < q) return L;\n  T = div(T, q);\n}',
          'if (depth >= 3) {\n  const q = Math.min(1, Math.max(T[0], T[1], T[2]));\n  if (random() >= q) return L;\n  L = div(L, q);\n}',
        ] },
      ],
      check: `expect(near(radiance({ objects: [], sky: d => [0.2, 0.4, 0.6], maxDepth: 1000 }, [0, 0, 0], [0, 1, 0]), [0.2, 0.4, 0.6]), 'A miss returns the sky');
const furnace = { maxDepth: 1000, objects: [{ type: 'sphere', center: [0, 0, 0], radius: 1, material: { color: [0.5, 0.5, 0.5], emit: [1, 1, 1] } }] };
let calls = 0; const realIntersect = intersect;
intersect = function (sc, o, d) { calls++; return realIntersect(sc, o, d); };
let s = 0; const N = 20000;
for (let i = 0; i < N; i++) s += radiance(furnace, [0, 0, 0], normalize([random() - 0.5, random() - 0.5, random() - 0.5]))[0];
intersect = realIntersect;
expect(near(s / N, 2, 0.06), 'Inside a glowing sphere (emission 1, albedo 0.5) the radiance is 1 + 0.5 + 0.25 + ... = 2 (got ' + (s / N).toFixed(3) + '). Too low? Did you divide T by q? Is emission added at every hit?');
expect(calls / N < 12, 'Paths end on their own: about ' + (calls / N).toFixed(1) + ' bounces on average although maxDepth is 1000. Without roulette each path would bounce 1000 times.');
const black = { maxDepth: 1000, objects: [{ type: 'sphere', center: [0, 0, 0], radius: 1, material: { color: [0, 0, 0], emit: [1, 1, 1] } }] };
const vb = radiance(black, [0, 0, 0], [0, 1, 0]);
expect(vb.every(v => isFinite(v)) && near(vb, [1, 1, 1], 1e-9), 'A black glowing surface returns exactly its emission and no NaN (q = 0 must not divide by zero)');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Is the furnace check fair?', html: `<p>The camera is inside a sphere whose inner surface glows with radiance 1 and reflects half of what it receives. Every point sees only the sphere, so the radiance L everywhere satisfies L = 1 + 0.5 · L (the rendering equation with uniform L), giving L = 2. Your path tracer adds 1 (emission) at the first hit, 0.5 at the second, and so on; roulette randomly cuts the series but reweights the survivors so the expected sum is still 2. A depth limit of 3 gives 1.875, wrong by 6% however many samples you take, as the previous exercise showed.</p>` },

    { type: 'h', text: 'Stratified sampling and anti-aliasing' },
    { type: 'text', html: `<p>Random samples clump. Throw 16 random points into a square and some cells get three, others none. <b>[[stratified sampling|Stratified]]</b> (or jittered) sampling splits the square into a 4 × 4 grid and puts one random point in each cell: still random, never clumped. The estimate is still unbiased, and its variance is never worse than pure random sampling and often much better.</p>
<p>The classic place to use it is <b>[[anti-aliasing]]</b>. A pixel covers a small square of the image; its true colour is the average over that square. A single ray through the centre gives jagged staircase edges; many rays per pixel average them out. Compare random and jittered samples on one pixel cut by an edge.</p>` },
    { type: 'widget', title: 'Random versus jittered samples on a pixel with an edge', caption: 'The square is one pixel, half-covered by a dark shape whose edge you can rotate. Each sample asks "am I inside the shape?"; the fraction estimates the coverage (the true value is computed exactly). Left: random samples. Right: one jittered sample per cell. The chart compares the RMS error of both over 400 trials as N grows (log-log).',
      setup(el, api) {
        const st = { ang: 25, k: 4, rnd: [], jit: [] };
        const inside = (x, y) => { const a = st.ang * Math.PI / 180; return (x - 0.5) * Math.cos(a) + (y - 0.5) * Math.sin(a) + 0.12 > 0; };
        let truth = 0;
        const computeTruth = () => { let s = 0; const M = 400; for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) if (inside((i + 0.5) / M, (j + 0.5) / M)) s++; truth = s / (M * M); };
        const sampleSets = () => { const N = st.k * st.k; st.rnd = []; st.jit = []; for (let i = 0; i < N; i++) st.rnd.push([Math.random(), Math.random()]); for (let i = 0; i < st.k; i++) for (let j = 0; j < st.k; j++) st.jit.push([(i + Math.random()) / st.k, (j + Math.random()) / st.k]); };
        let curve = null;
        const computeCurve = () => {
          const ks = [1, 2, 3, 4, 6, 8, 12, 16], T = 400;
          curve = ks.map(k => { let er = 0, ej = 0; const N = k * k; for (let t = 0; t < T; t++) { let a = 0, b = 0; for (let i = 0; i < N; i++) if (inside(Math.random(), Math.random())) a++; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (inside((i + Math.random()) / k, (j + Math.random()) / k)) b++; er += (a / N - truth) ** 2; ej += (b / N - truth) ** 2; } return [N, Math.sqrt(er / T), Math.sqrt(ej / T)]; });
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ink = api.css('--ink'), ok = api.css('--ok');
          const narrow = W < 620;
          const S = Math.min(narrow ? W / 2 - 30 : W * 0.25, H - 50);
          const drawPix = (ox, pts, label, col, grid) => {
            const oy = 26;
            for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { if (inside((i + 0.5) / 60, (j + 0.5) / 60)) { g.fillStyle = 'rgba(120,120,140,0.35)'; g.fillRect(ox + i / 60 * S, oy + j / 60 * S, S / 60 + 0.5, S / 60 + 0.5); } }
            g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(ox, oy, S, S);
            if (grid) for (let i = 1; i < st.k; i++) { api.line(g, [ox + i / st.k * S, oy], [ox + i / st.k * S, oy + S], line, 1, [2, 3]); api.line(g, [ox, oy + i / st.k * S], [ox + S, oy + i / st.k * S], line, 1, [2, 3]); }
            let c = 0; pts.forEach(([x, y]) => { const ins = inside(x, y); if (ins) c++; api.circle(g, [ox + x * S, oy + y * S], 3, null, ins ? ray : col); });
            api.text(g, label + ': ' + (c / pts.length).toFixed(3), ox + S / 2, 12, ink, 'center', 12, 600);
          };
          drawPix(14, st.rnd, 'random', nrm, false);
          drawPix(14 + S + 24, st.jit, 'jittered', ok, true);
          if (!narrow && curve) {
            const x0 = 2 * S + 90, x1 = W - 14, y0 = 26, y1 = H - 30;
            const lx = n => x0 + Math.log10(n) / Math.log10(256) * (x1 - x0);
            const all = curve.flatMap(c => [c[1], c[2]]).filter(v => v > 0);
            const lo = Math.log10(Math.min(...all)), hi = Math.log10(Math.max(...all));
            const ly = v => y1 - (Math.log10(Math.max(v, 1e-9)) - lo) / Math.max(1e-6, hi - lo) * (y1 - y0);
            api.line(g, [x0, y1], [x1, y1], line, 1); api.line(g, [x0, y0], [x0, y1], line, 1);
            [[1, nrm], [2, ok]].forEach(([k, col]) => { g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); curve.forEach((c, i) => { const X = lx(c[0]), Y = ly(c[k]); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); });
            [1, 16, 256].forEach(n => api.text(g, String(n), lx(n), y1 + 12, mute, 'center', 11));
            api.text(g, 'RMS error vs N', x0, 12, mute, 'left', 11);
            api.text(g, 'random', x1, ly(curve[curve.length - 1][1]) - 10, nrm, 'right', 11);
            api.text(g, 'jittered', x1, ly(curve[curve.length - 1][2]) + 12, ok, 'right', 11);
          }
        }, { height: 270 });
        const c = api.controls(el);
        c.slider({ label: 'Samples per side (N = side²)', min: 1, max: 16, step: 1, value: st.k, format: v => v + ' → N = ' + v * v, onInput: v => { st.k = v; sampleSets(); upd(); } });
        c.slider({ label: 'Edge angle', min: 0, max: 180, step: 1, value: st.ang, format: v => v + '°', onInput: v => { st.ang = v; computeTruth(); computeCurve(); sampleSets(); upd(); } });
        c.button({ label: 'New samples', primary: true, onClick: () => { sampleSets(); upd(); } });
        const ro = api.readout(el);
        function upd() {
          const N = st.k * st.k, cr = st.rnd.filter(p => inside(p[0], p[1])).length / N, cj = st.jit.filter(p => inside(p[0], p[1])).length / N;
          const row = curve.find(r => r[0] === N);
          const slope = k => { const pts = curve.filter(r => r[k] > 0).map(r => [Math.log(r[0]), Math.log(r[k])]); const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n; return pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0); };
          ro.innerHTML = `true coverage <b>${truth.toFixed(4)}</b> · random estimate ${cr.toFixed(3)} (error ${Math.abs(cr - truth).toFixed(3)}) · jittered ${cj.toFixed(3)} (error ${Math.abs(cj - truth).toFixed(3)})` + (row ? ` · typical error at N = ${N}: random <b>${row[1].toFixed(4)}</b>, jittered <b>${row[2].toFixed(4)}</b>` : '') +
            `<br>slope of the error lines on the log-log chart (error ∝ N^slope): random <b>${slope(1).toFixed(2)}</b>, jittered <b>${slope(2).toFixed(2)}</b>`;
          f.redraw();
        }
        computeTruth(); computeCurve(); sampleSets(); upd();
      } },
    { type: 'text', html: `<p>Read the slopes in the readout. Random samples sit near −0.5: the familiar 1/√N. Jittered samples fall faster, near −0.75. The reason: with one sample per cell, every cell that the edge does not cross is either fully inside or fully outside, so its sample is exactly right. Only the cells along the edge are uncertain, and there are about √N of them out of N.</p>
<p>In a progressive renderer, you can stratify across frames: if you know you will take 16 frames, frame <code>f</code> uses the sub-pixel cell <code>(f mod 4, ⌊f / 4⌋)</code> plus a random jitter inside it. The same trick works for the two random numbers of every bounce direction (stratify <code>u₁, u₂</code>), although it helps less and less deeper in the path, because the dimensions multiply. Production renderers go further with low-discrepancy sequences (Halton, Sobol) that are well spread in many dimensions at once.</p>` },
    { type: 'widget', title: 'Noise comparison for one pixel', caption: 'One floor point next to a short wall, lit by a sky that is brighter at the zenith. Three estimators of its radiance: uniform directions (lesson 11), cosine-weighted, and cosine-weighted with stratified (u₁, u₂). Each curve is the RMS error over 300 independent runs at N samples, on log-log axes. Parallel lines mean the same 1/√N rate; a lower line means fewer samples for the same quality.',
      setup(el, api) {
        const st = { wallH: 1, wallX: 0.5, curve: null };
        const Lin = (x, y, z) => { if (x < 0) { const t = st.wallX / -x; if (t * z < st.wallH) return 0.15; } return 1 + 0.8 * z; };
        const est = (method, N) => {
          let s = 0; const k = Math.round(Math.sqrt(N));
          for (let i = 0; i < N; i++) {
            let u1 = Math.random(), u2 = Math.random();
            if (method === 2) { const a = i % k, b = Math.floor(i / k); u1 = (a + u1) / k; u2 = (b + u2) / k; }
            if (method === 0) { const z = u1, r = Math.sqrt(1 - z * z), ph = 2 * Math.PI * u2; s += 2 * z * Lin(r * Math.cos(ph), r * Math.sin(ph), z); }
            else { const r = Math.sqrt(u1), ph = 2 * Math.PI * u2; s += Lin(r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u1)); }
          }
          return s / N;
        };
        let truth = 0;
        const compute = () => {
          let s = 0; const M = 400;
          for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const u1 = (i + 0.5) / M, u2 = (j + 0.5) / M, r = Math.sqrt(u1), ph = 2 * Math.PI * u2; s += Lin(r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u1)); }
          truth = s / (M * M);
          const Ns = [1, 4, 16, 64, 256, 1024], R = 300;
          st.curve = [0, 1, 2].map(m => Ns.map(N => { let e = 0; for (let r = 0; r < R; r++) e += (est(m, N) - truth) ** 2; return [N, Math.sqrt(e / R)]; }));
        };
        const names = ['uniform', 'cosine', 'cosine + stratified'];
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          if (!st.curve) return;
          const mute = api.css('--mute'), line = api.css('--line');
          const cols = [api.css('--ray'), api.css('--nrm'), api.css('--ok')];
          const x0 = 50, x1 = W - 14, y0 = 16, y1 = H - 30;
          const all = st.curve.flat().map(p => p[1]).filter(v => v > 0);
          const lo = Math.log10(Math.min(...all)), hi = Math.log10(Math.max(...all));
          const X = n => x0 + Math.log10(n) / Math.log10(1024) * (x1 - x0), Y = v => y1 - (Math.log10(Math.max(v, 1e-9)) - lo) / Math.max(1e-6, hi - lo) * (y1 - y0);
          api.line(g, [x0, y1], [x1, y1], line, 1); api.line(g, [x0, y0], [x0, y1], line, 1);
          [1, 4, 16, 64, 256, 1024].forEach(n => api.text(g, String(n), X(n), y1 + 12, mute, 'center', 11));
          for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) api.text(g, '1e' + k, x0 - 6, Y(Math.pow(10, k)), mute, 'right', 11);
          st.curve.forEach((cv, m) => { g.strokeStyle = cols[m]; g.lineWidth = 2.2; g.beginPath(); cv.forEach(([n, e], i) => { i ? g.lineTo(X(n), Y(e)) : g.moveTo(X(n), Y(e)); }); g.stroke(); cv.forEach(([n, e]) => api.circle(g, [X(n), Y(e)], 3, null, cols[m])); });
          names.forEach((nm, m) => api.text(g, nm, x1 - 4, y0 + 6 + m * 16, cols[m], 'right', 12, 600));
          api.text(g, 'samples N', x1, y1 + 24, mute, 'right', 11);
        }, { height: 260 });
        const c = api.controls(el);
        let timer = 0;
        const later = () => { clearTimeout(timer); timer = setTimeout(() => { compute(); upd(); }, 150); };
        c.slider({ label: 'Wall height', min: 0, max: 3, step: 0.1, value: st.wallH, onInput: v => { st.wallH = v; later(); } });
        c.slider({ label: 'Wall distance', min: 0.1, max: 2, step: 0.05, value: st.wallX, onInput: v => { st.wallX = v; later(); } });
        c.button({ label: 'Recompute', primary: true, onClick: () => { compute(); upd(); } });
        const ro = api.readout(el);
        function upd() {
          const at = i => st.curve.map(cv => cv[i][1]);
          const e64 = at(3);
          ro.innerHTML = `true radiance (albedo 1) <b>${truth.toFixed(4)}</b> · RMS error at N = 64: uniform <b>${e64[0].toFixed(4)}</b>, cosine <b>${e64[1].toFixed(4)}</b>, cosine + strata <b>${e64[2].toFixed(4)}</b> · uniform needs ~${((e64[0] / e64[2]) ** 2).toFixed(1)}× the samples of the best one for the same noise`;
          f.redraw();
        }
        compute(); upd();
      } },
    { type: 'quiz', q: 'Why does stratification help a lot for anti-aliasing a pixel, but much less for the 10th bounce of a path?', options: [
      { text: 'Because the 10th bounce has no randomness', why: 'Every bounce draws two random numbers; that is exactly the problem.' },
      'Because a path of 10 bounces is a 20-dimensional sample, and a grid with even 2 cells per dimension needs 2²⁰ samples to fill',
      { text: 'Because stratification is biased after many bounces', why: 'Stratified sampling stays unbiased at any depth.' },
      { text: 'Because deeper bounces are always darker', why: 'They are usually dimmer, but that is not why stratification loses its power.' },
    ], answer: 1, explain: 'Stratifying the pixel area is 2D: 16 samples make a 4×4 grid. A whole path lives in 2 dimensions per bounce. Grids die in high dimensions (lesson 9), which is why stratification is applied per dimension pair, or replaced by low-discrepancy sequences designed for many dimensions.' },

    { type: 'recap', items: [
      'Uniform sampling wastes samples near the horizon; the weight 2·albedo·cos θ itself is noisy.',
      '[[cosine-weighted sampling|Cosine-weighted sampling]]: p = cos θ / π, generated by r = √u₁, φ = 2πu₂, z = √(1 − u₁). With Lambert, the weight is exactly the albedo.',
      'A [[tangent frame]] <code>onb(n) → [t, b]</code> rotates local samples to any normal: x·t + y·b + z·n.',
      'The weight must divide by the pdf you actually sampled; a mismatch is bias, not noise.',
      '[[russian roulette|Russian roulette]] (continue with q, divide by q) makes paths finite with zero bias; q = max(T) kills dim paths first.',
      '[[stratified sampling|Stratified]] samples avoid clumps: great for [[anti-aliasing]] and low dimensions, weaker deep in a path.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> every surface so far has been chalk. Lesson 13 opens the box of real materials: microfacets, Fresnel reflection, rough metals and glossy plastics, each with its BRDF, its pdf and its sampling routine. The same rules you used today (weight = f · cos / p, keep energy below 1) carry over unchanged.</p>` },
  ],
});
}
