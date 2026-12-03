{
Course.glossary({
  'quadratic equation': 'An equation in which the unknown appears squared, such as t² + 2b·t + c = 0. Its graph is a U-shaped curve that can cross zero twice, touch it once or stay above it, so there are two, one or no solutions. For a ray and a sphere they are t = −b − √(b² − c) and t = −b + √(b² − c).',
  'discriminant': 'The number under the square root in the solution of a quadratic equation; for a ray and a sphere, h = b² − c. Negative: no solutions (the ray misses). Zero: one (it grazes). Positive: two (it enters and leaves).',
  'normal': 'A unit vector perpendicular to a surface at a point, pointing out of the surface. It tells which way the surface faces, and lighting depends on the angle between the light and the normal. For a sphere: (p − centre) / radius.',
  'epsilon': 'A tiny tolerance used instead of an exact comparison with zero, because computer arithmetic is slightly inexact. In this course a ray hit must have t > 1e-4.',
  'shadow acne': 'Speckles of false shadow on a surface, caused by a ray that starts on the surface and, due to rounding, hits that same surface again at t ≈ 0.000001.',
  'floating-point number': 'How computers store real numbers: about 7 significant digits in 32-bit floats (GPUs), about 16 in 64-bit doubles (JavaScript numbers). Everything in between gets rounded.',
  'depth map': 'An image where each pixel shows the distance to the first thing its ray hits, instead of a colour. Near = bright, far = dark (or the other way round).',
});

const CAMERA_SRC = `function makeCamera(pos, lookAt, fovDeg) {
  const forward = normalize(sub(lookAt, pos));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const tanHalf = Math.tan(fovDeg * PI / 360);
  return { pos, forward, right, up, tanHalf };
}

function cameraRay(cam, x, y) {
  const aspect = width / height;
  const u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  const v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  const d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)));
  return { o: cam.pos, d };
}

function sky(d) {
  const t = Math.max(0, d[1]);
  return mix([0.85, 0.9, 1.0], [0.2, 0.4, 0.8], t);
}`;

const SPHERE_SRC = `function hitSphere(o, d, sphere) {
  const oc = sub(o, sphere.center);
  const b = dot(oc, d);                 // d must be unit length
  const c = dot(oc, oc) - sphere.radius * sphere.radius;
  const h = b * b - c;                  // the discriminant
  if (h < 0) return Infinity;           // the line misses the sphere
  const s = Math.sqrt(h);
  let t = -b - s;                       // nearer root first
  if (t > 1e-4) return t;
  t = -b + s;                           // origin inside the sphere: use the far root
  if (t > 1e-4) return t;
  return Infinity;                      // both roots behind the origin
}`;

const NEAREST_SRC = `function nearestSphere(spheres, o, d) {
  let best = null;
  for (const s of spheres) {
    const t = hitSphere(o, d, s);
    if (t < Infinity && (best === null || t < best.t)) best = { t, sphere: s };
  }
  return best;
}`;

const n2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const vs = a => '(' + a.map(n2).join(', ') + ')';

Course.lesson({
  id: 'sphere',
  num: 5,
  part: 'Ray tracing',
  title: 'Hitting a sphere',
  minutes: 60,
  summary: 'Where does a ray hit a ball? School algebra gives a quadratic equation, and its two roots tell you everything: miss, graze, enter, start inside, or look away.',
  goals: [
    'derive the ray–sphere intersection from |p − C|² = r²',
    'read the [[discriminant]]: miss, graze, two hits, and know which root to use',
    'handle a ray starting inside a sphere and rays pointing away from it',
    'explain why we use t > [[epsilon]] and what [[shadow acne]] is',
    'compute the surface [[normal]] and render normals, many spheres and a [[depth map]]',
  ],
  blocks: [
    { type: 'h', text: 'A sphere is an equation' },
    { type: 'text', html: `<p>Last lesson we gave every pixel a ray. Now the ray needs something to hit. The simplest solid shape is a sphere, and it is simple for a good reason: it is <b>all points at distance r from a centre C</b>. One sentence.</p>
<p>So to ask “is this point on the ball?”, measure its distance to the centre and compare with r. Try it on a 2D slice: drag the point, the centre and the radius.</p>` },
    { type: 'widget', title: 'On, inside or outside?', caption: 'Drag the orange point p, the blue centre C and the violet radius handle. The readout measures the squared distance from C to p and compares it with r².', setup(el, api) {
      const st = { p: [1.3, 0.9], c: [-0.3, -0.2], r: 1.6 };
      let U = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const state = () => {
        const dx = st.p[0] - st.c[0], dy = st.p[1] - st.c[1], q = dx * dx + dy * dy, r2 = st.r * st.r;
        const kind = Math.abs(q - r2) < 0.04 * r2 ? 'on' : (q < r2 ? 'inside' : 'outside');
        return { dx, dy, q, r2, kind };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W / 10, H / 6.2); X0 = W / 2; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok');
        for (let k = -6; k <= 6; k++) { api.line(g, toS([k, -4]), toS([k, 4]), line, 1); api.line(g, toS([-6, k]), toS([6, k]), line, 1); }
        const s = state();
        g.globalAlpha = 0.12; api.circle(g, toS(st.c), st.r * U, null, nrm); g.globalAlpha = 1;
        api.circle(g, toS(st.c), st.r * U, nrm, null, 2.5);
        api.line(g, toS(st.c), toS([st.p[0], st.c[1]]), mute, 1.2, [4, 4]);
        api.line(g, toS([st.p[0], st.c[1]]), toS(st.p), mute, 1.2, [4, 4]);
        api.line(g, toS(st.c), toS(st.p), s.kind === 'on' ? ok : ray, 2);
        api.line(g, toS(st.c), toS([st.c[0] + st.r, st.c[1]]), vio, 1.5);
        api.knob(g, toS(st.c), nrm);
        api.text(g, 'C', toS(st.c)[0] - 14, toS(st.c)[1] - 12, nrm, 'center', 13, 700);
        api.knob(g, toS([st.c[0] + st.r, st.c[1]]), vio);
        api.knob(g, toS(st.p), s.kind === 'on' ? ok : ray);
        api.text(g, `p: ${s.kind}`, toS(st.p)[0], toS(st.p)[1] - 18, s.kind === 'on' ? ok : ink, 'center', 13, 700);
      }, { height: 280 });
      api.drag(f, () => [
        { x: toS(st.p)[0], y: toS(st.p)[1], set(x, y) { st.p = toW(x, y); upd(); } },
        { x: toS(st.c)[0], y: toS(st.c)[1], set(x, y) { st.c = toW(x, y); upd(); } },
        { x: toS([st.c[0] + st.r, st.c[1]])[0], y: toS(st.c)[1], set(x, y) { const w = toW(x, y); st.r = Math.max(0.3, Math.min(3, Math.hypot(w[0] - st.c[0], w[1] - st.c[1]))); upd(); } },
      ], { radius: 22 });
      const r = api.readout(el);
      function upd() {
        const s = state();
        r.innerHTML = `p − C = (${n2(s.dx)}, ${n2(s.dy)}) &nbsp; (p − C)·(p − C) = ${n2(s.dx)}² + ${n2(s.dy)}² = <b>${n2(s.q)}</b><br>`
          + `r² = ${n2(st.r)}² = <b>${n2(s.r2)}</b> → ${s.kind === 'on' ? '<b>equal: on the surface</b>' : s.kind === 'inside' ? '<b>smaller: inside the ball</b>' : '<b>bigger: outside the ball</b>'} &nbsp; (distance √${n2(s.q)} = ${Math.sqrt(s.q).toFixed(2)})`;
      }
      upd();
    } },
    { type: 'text', html: `<p>The readout never needed the square root. Comparing squared distance with r² gives the same answer and skips the slowest step. A vector dotted with itself is its length squared (lesson 3), so the test for “p is exactly on the sphere” is:</p>` },
    { type: 'math', formula: `(p − <span class="hb">C</span>) · (p − <span class="hb">C</span>) = <span class="hl">r</span>²`, legend: [
      ['p', 'any 3D point we are testing'],
      ['C', 'the centre of the sphere'],
      ['r', 'its radius'],
      ['·', 'the dot product; a vector dotted with itself is its length squared'],
    ], caption: 'Points with a smaller left side are inside the ball, bigger are outside, equal are on its surface.' },
    { type: 'h', text: 'A ray against the ball' },
    { type: 'text', html: `<p>The ray gives us points p(t) = o + t·d. The question “where does the ray hit the sphere?” becomes: <b>for which t is p(t) on the sphere?</b> In other words, for which t does the test above come out as exactly 0 = (p(t) − C)·(p(t) − C) − r²?</p>
<p>Slide t and watch that number. The plot under the picture records it for every t you visit.</p>` },
    { type: 'widget', title: 'Slide along the ray', caption: 'Slide t to move the violet point p(t) along the ray. Bottom: the squared distance minus r² for every t: positive outside the ball, negative inside, zero exactly on the surface. Drag the start of the ray, the direction (blue handle on the ray) and the centre C (blue) to change the setup. Find the two t where the curve crosses zero.', setup(el, api) {
      const st = { o: [-2.2, -0.55], ang: 0.16, c: [1.0, 0.1], r: 1.8, t: 1.5 };
      const TMIN = -0.5, TMAX = 6.5;
      let U = 30, X0 = 0, Y0 = 0, TH = 200;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const dir = () => [Math.cos(st.ang), Math.sin(st.ang)];
      const P = t => { const d = dir(); return [st.o[0] + d[0] * t, st.o[1] + d[1] * t]; };
      const F = t => { const p = P(t), dx = p[0] - st.c[0], dy = p[1] - st.c[1]; return dx * dx + dy * dy - st.r * st.r; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        TH = H * 0.55; U = Math.min(W / 9, TH / 4.6); X0 = W / 2 - 0.6 * U; Y0 = TH / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok');
        const v = F(st.t), col = Math.abs(v) < 0.08 ? ok : (v < 0 ? nrm : ray);
        g.save(); g.beginPath(); g.rect(0, 0, W, TH); g.clip();
        g.globalAlpha = 0.1; api.circle(g, toS(st.c), st.r * U, null, nrm); g.globalAlpha = 1;
        api.circle(g, toS(st.c), st.r * U, nrm, null, 2.5);
        api.line(g, toS(st.o), toS(P(-40)), mute, 1.2, [5, 5]);
        api.line(g, toS(st.o), toS(P(40)), ray, 2);
        api.line(g, toS(st.c), toS(P(st.t)), col, 1.5, [4, 4]);
        api.knob(g, toS(st.o), ink);
        api.knob(g, toS(P(1.2)), nrm);
        api.knob(g, toS(st.c), nrm);
        api.circle(g, toS(P(st.t)), 7, null, vio);
        api.text(g, `p(${st.t.toFixed(2)})`, toS(P(st.t))[0], toS(P(st.t))[1] - 16, vio, 'center', 12, 700);
        g.restore();
        const py0 = TH + 10, ph = H - py0 - 8;
        let fmin = 0, fmax = 0;
        for (let k = 0; k <= 160; k++) { const v = F(TMIN + (TMAX - TMIN) * k / 160); fmin = Math.min(fmin, v); fmax = Math.max(fmax, v); }
        const pad = 0.08 * (fmax - fmin || 1), ymin = fmin - pad, ymax = fmax + pad;
        const PX = t => 30 + (t - TMIN) / (TMAX - TMIN) * (W - 50), PY = y => py0 + (ymax - y) / (ymax - ymin) * ph;
        api.line(g, [8, py0 - 4], [W - 8, py0 - 4], line, 1);
        api.line(g, [PX(TMIN), PY(0)], [PX(TMAX), PY(0)], mute, 1);
        api.text(g, '0', 22, PY(0), mute, 'right', 10);
        for (let k = 0; k <= TMAX; k += 2) api.text(g, `t=${k}`, PX(k), py0 + ph - 2, mute, 'center', 10);
        g.save(); g.beginPath(); g.rect(0, py0, W, ph); g.clip();
        g.strokeStyle = line; g.lineWidth = 1.5; g.beginPath();
        for (let k = 0; k <= 160; k++) { const t = TMIN + (TMAX - TMIN) * k / 160; k ? g.lineTo(PX(t), PY(F(t))) : g.moveTo(PX(t), PY(F(t))); }
        g.stroke();
        g.strokeStyle = vio; g.lineWidth = 2.5; g.beginPath();
        const n = Math.max(1, Math.round(160 * (st.t - TMIN) / (TMAX - TMIN)));
        for (let k = 0; k <= n; k++) { const t = TMIN + (st.t - TMIN) * k / n; k ? g.lineTo(PX(t), PY(F(t))) : g.moveTo(PX(t), PY(F(t))); }
        g.stroke();
        g.restore();
        api.circle(g, [PX(st.t), PY(v)], 6, null, col);
      }, { height: 440 });
      api.drag(f, () => [
        { x: toS(st.o)[0], y: toS(st.o)[1], set(x, y) { st.o = toW(x, Math.min(y, TH - 4)); upd(); } },
        { x: toS(P(1.2))[0], y: toS(P(1.2))[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.1) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
        { x: toS(st.c)[0], y: toS(st.c)[1], set(x, y) { st.c = toW(x, Math.min(y, TH - 4)); upd(); } },
      ], { radius: 22 });
      const c = api.controls(el);
      c.slider({ label: 't', min: TMIN, max: TMAX, step: 0.02, value: st.t, onInput: v => { st.t = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const p = P(st.t), dx = p[0] - st.c[0], dy = p[1] - st.c[1], q = dx * dx + dy * dy, v = q - st.r * st.r;
        r.innerHTML = `p(t) = o + ${st.t.toFixed(2)}·d = (${n2(p[0])}, ${n2(p[1])}) &nbsp; (p − C)·(p − C) = <b>${n2(q)}</b> &nbsp; r² = ${n2(st.r * st.r)}<br>`
          + `(p − C)·(p − C) − r² = <b>${n2(v)}</b> → ${Math.abs(v) < 0.08 ? '<b>≈ 0: on the surface, a hit!</b>' : v < 0 ? 'negative: inside the ball' : 'positive: outside the ball'}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Whatever you drag, the curve has the same U shape: high far away, lowest somewhere in the middle, and if the ray passes through the ball it dips below zero and crosses zero exactly twice, once going in, once coming out.</p>
<p>That U shape appears whenever the unknown is squared, and here t gets squared. An equation with a squared unknown is called a [[quadratic equation]]. You may half remember them from school; you do not need to, because the steps below rebuild everything from the ball and the ray. The good news: we do not have to slide t to find the zero crossings, a formula gives them directly.</p>` },
    { type: 'steps', title: 'From a ball and a ray to a quadratic equation', items: [
      { title: 'Substitute the ray', html: '<p>Replace p with the ray point: <code>(o + t·d − C) · (o + t·d − C) = r²</code>. The only unknown is the number t.</p>' },
      { title: 'Name the offset', html: '<p>Let <code>oc = o − C</code>, the arrow from the centre to the ray origin. Then <code>(oc + t·d) · (oc + t·d) = r²</code>.</p>' },
      { title: 'Expand', html: '<p>Multiply the brackets out. The dot product multiplies out like ordinary numbers do (lesson 3), so this is the pattern (x + y)² = x² + 2xy + y² with x = oc and y = t·d:</p><p><code>oc·oc + 2·t·(oc·d) + t²·(d·d) = r²</code>.</p><p>The number t can be pulled out of a dot product: oc·(t·d) = t·(oc·d), and (t·d)·(t·d) = t²·(d·d).</p>' },
      { title: 'Use the unit direction', html: '<p>Our ray directions always have length 1, and a vector dotted with itself is its length squared, so <code>d·d = 1</code>. Move r² to the left and put the t² term first:</p><p><code>t² + 2·(oc·d)·t + (oc·oc − r²) = 0</code>.</p><p>Give the two numbers we can compute short names, <code>b = oc·d</code> and <code>c = oc·oc − r²</code>:</p><p><code>t² + 2b·t + c = 0</code>.</p><p>This is our [[quadratic equation]]. b and c are plain numbers; t is the only unknown.</p>' },
      { title: 'Make t appear only once', html: '<p>The trouble is that t appears twice, as t² and as t. One trick fixes that. Look at <code>(t + b)² = t² + 2b·t + b²</code>: it starts exactly like our equation. So move c to the right, <code>t² + 2b·t = −c</code>, and add b² to both sides:</p><p><code>t² + 2b·t + b² = b² − c</code>, &nbsp; which is &nbsp; <code>(t + b)² = b² − c</code>.</p><p>Now t appears once. Call the right side <code>h = b² − c</code>.</p>' },
      { title: 'Take the square root', html: '<p><code>(t + b)² = h</code> asks: which number, squared, gives h? If h is positive there are two: √h and −√h (both 3² and (−3)² are 9). So t + b = −√h or t + b = √h. Subtract b:</p><p><code>t = −b − √h</code> &nbsp; or &nbsp; <code>t = −b + √h</code>.</p><p>People write both at once as <code>t = −b ± √h</code>; ± is read “plus or minus”. These are the two places where the ray’s line crosses the sphere: −b − √h is the nearer one (going in), −b + √h the farther one (coming out). If h is negative, no number squared gives it, so there is no crossing at all.</p>' },
      { title: 'Check with numbers', html: '<p>A ray from o = (0, 0, 0) straight ahead, d = (0, 0, −1), and a ball of radius 1 centred 5 units ahead, C = (0, 0, −5). We expect to hit its near side at 5 − 1 = 4 and to leave at 5 + 1 = 6.</p><p>oc = o − C = (0, 0, 5). &nbsp; b = oc·d = 5·(−1) = −5. &nbsp; c = oc·oc − r² = 25 − 1 = 24. &nbsp; h = b² − c = 25 − 24 = 1.</p><p>t = −b ± √h = 5 ± 1: <b>4 and 6</b>.</p>' },
    ] },
    { type: 'math', formula: `oc = o − <span class="hb">C</span>      b = oc · d      c = oc · oc − r²

h = b² − c                       <span class="hv">(the discriminant)</span>
t₁ = −b − √h     t₂ = −b + √h    (t₁ ≤ t₂)`, legend: [
      ['oc', 'arrow from the sphere’s centre to the ray’s origin'],
      ['b', 'how much oc points along the ray. −b is the t where the ray passes closest to the centre'],
      ['c', 'squared distance from origin to centre, minus r². Negative means the origin is inside the sphere'],
      ['h', 'the [[discriminant]]; its sign decides whether there are 0, 1 or 2 hits'],
      ['t₁, t₂', 'distances along the ray to the entry and exit points'],
    ], caption: 'Only valid for a unit-length d: the derivation used d·d = 1. <code>cameraRay</code> normalizes its direction, and every ray you build later must do the same.' },
    { type: 'callout', kind: 'nerd', title: 'The school formula and the “half-b” trick', html: `<p>School writes a quadratic as a·t² + B·t + c = 0 and gives the solution t = (−B ± √(B² − 4ac)) / 2a. It comes from the same trick, done once for any a, B and c. Ours has a = d·d = 1 and B = 2b. Put them in: t = (−2b ± √(4b² − 4c)) / 2 = −b ± √(b² − c). The same answer.</p>
<p>Naming b as <i>half</i> of B is what made the 2s and 4s vanish before any code runs; ray tracers, with millions of rays per second, like that. If d is not unit length, a = d·d stays in: t = (−b ± √(b² − a·c)) / a.</p>` },

    { type: 'h', text: 'The discriminant: miss, graze or pass through' },
    { type: 'text', html: `<p>Before any formula: whether a ray hits a ball depends on one distance. Every line has a point where it comes closest to the centre. If that closest point is nearer than r, the line goes through the ball; if it is farther, it misses. Drag the ray and the circle and compare the violet distance with r.</p>` },
    { type: 'widget', title: 'Ray against circle, live', caption: 'A 2D slice through the sphere. Drag the origin o, the blue direction handle, the circle’s centre and the violet radius handle. The violet dashed line is the closest approach. Bottom: the same curve as before, f(t) = t² + 2bt + c; its zero crossings are the hit distances. Use “show” to add the numbers one step at a time.', setup(el, api) {
      const st = { o: [-4.2, -0.7], ang: 0.12, c: [1.4, 0.2], r: 1.6, show: 'dist' };
      const EPS = 1e-4;
      let U = 30, X0 = 0, Y0 = 0, TH = 200;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const solve = () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], oc = [st.o[0] - st.c[0], st.o[1] - st.c[1]];
        const b = oc[0] * d[0] + oc[1] * d[1], c = oc[0] * oc[0] + oc[1] * oc[1] - st.r * st.r, h = b * b - c;
        let t1 = NaN, t2 = NaN, hit = Infinity, kind;
        if (h < 0) kind = 'miss';
        else {
          t1 = -b - Math.sqrt(h); t2 = -b + Math.sqrt(h);
          if (t1 > EPS) { hit = t1; kind = h < 0.02 ? 'tangent' : 'two'; }
          else if (t2 > EPS) { hit = t2; kind = 'inside'; }
          else kind = 'behind';
        }
        return { d, b, c, h, t1, t2, hit, kind };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        TH = H * 0.64;
        U = Math.min(W / 12.5, TH / 6.4); X0 = W / 2; Y0 = TH / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), vio = api.css('--vio'), bad = api.css('--bad');
        const s = solve(), d = s.d, o = st.o;
        const P = t => [o[0] + d[0] * t, o[1] + d[1] * t];
        api.circle(g, toS(st.c), st.r * U, nrm, null, 2.5);
        api.circle(g, toS(st.c), 3, null, nrm);
        api.line(g, toS(o), toS(P(-40)), mute, 1.5, [5, 5]);
        api.line(g, toS(o), toS(P(40)), ray, 2);
        const q = P(-s.b), dist = Math.hypot(q[0] - st.c[0], q[1] - st.c[1]);
        api.line(g, toS(st.c), toS(q), vio, 1.5, [4, 4]);
        api.circle(g, toS(q), 4, null, vio);
        api.text(g, `dist ${dist.toFixed(2)}`, (toS(st.c)[0] + toS(q)[0]) / 2 + 8, (toS(st.c)[1] + toS(q)[1]) / 2, vio, 'left', 11, 700);
        api.line(g, toS(st.c), toS([st.c[0] + st.r, st.c[1]]), vio, 1, [2, 3]);
        if (s.h >= 0 && st.show === 'roots') {
          for (const [t, nm] of [[s.t1, 't₁'], [s.t2, 't₂']]) {
            const valid = t > EPS, pp = toS(P(t));
            api.circle(g, pp, 6, null, valid ? ok : mute);
            api.text(g, `${nm} = ${t.toFixed(2)}`, pp[0], pp[1] - 16, valid ? ink : mute, 'center', 12, 600);
          }
          if (s.hit < Infinity) api.circle(g, toS(P(s.hit)), 11, ok, null, 2.5);
        }
        api.knob(g, toS(o), ink);
        api.text(g, 'o', toS(o)[0] - 14, toS(o)[1] + 12, ink, 'center', 13, 700);
        api.knob(g, toS(P(1.5)), nrm);
        api.knob(g, toS(st.c), nrm);
        api.knob(g, toS([st.c[0] + st.r, st.c[1]]), vio);
        const py0 = TH + 8, ph = H - py0 - 6, tR = 9;
        api.line(g, [8, py0 - 2], [W - 8, py0 - 2], line, 1);
        const ymax = Math.max(2, st.r * st.r * 1.3), ymin = -Math.max(1, st.r * st.r * 1.15);
        const PX = t => W / 2 + t / tR * (W / 2 - 16), PY = v => py0 + (ymax - v) / (ymax - ymin) * ph;
        g.save(); g.beginPath(); g.rect(0, py0, W, ph); g.clip();
        api.line(g, [PX(-tR), PY(0)], [PX(tR), PY(0)], mute, 1);
        api.line(g, [PX(0), py0], [PX(0), py0 + ph], line, 1);
        g.fillStyle = mute; g.globalAlpha = 0.08; g.fillRect(PX(-tR), py0, PX(EPS) - PX(-tR), ph); g.globalAlpha = 1;
        g.strokeStyle = vio; g.lineWidth = 2; g.beginPath();
        for (let k = 0; k <= 200; k++) { const t = -tR + 2 * tR * k / 200, v = t * t + 2 * s.b * t + s.c; k ? g.lineTo(PX(t), PY(v)) : g.moveTo(PX(t), PY(v)); }
        g.stroke();
        api.circle(g, [PX(-s.b), PY(-s.h)], 4, null, vio);
        if (st.show !== 'dist') api.text(g, '−h', PX(-s.b) + 16, PY(-s.h), vio, 'left', 11);
        if (s.h >= 0 && st.show === 'roots') for (const t of [s.t1, s.t2]) api.circle(g, [PX(t), PY(0)], 5, null, t > EPS ? ok : mute);
        g.restore();
        api.text(g, 't = 0', PX(0), py0 + 8, mute, 'center', 10);
        api.text(g, 'behind the origin', PX(-tR) + 4, py0 + 8, mute, 'left', 10);
        api.text(g, 'f(t) = t² + 2bt + c', W - 10, py0 + 8, vio, 'right', 11);
        if (s.kind === 'miss') api.text(g, st.show === 'dist' ? 'miss' : 'h < 0: miss', W / 2, 14, bad, 'center', 13, 700);
      }, { height: 420 });
      api.drag(f, () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], o = toS(st.o), tip = toS([st.o[0] + d[0] * 1.5, st.o[1] + d[1] * 1.5]), c = toS(st.c), rh = toS([st.c[0] + st.r, st.c[1]]);
        return [
          { x: o[0], y: o[1], set(x, y) { st.o = toW(x, Math.min(y, TH - 4)); upd(); } },
          { x: tip[0], y: tip[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.1) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
          { x: c[0], y: c[1], set(x, y) { st.c = toW(x, Math.min(y, TH - 4)); upd(); } },
          { x: rh[0], y: rh[1], set(x, y) { const w = toW(x, y); st.r = Math.max(0.3, Math.min(3, Math.hypot(w[0] - st.c[0], w[1] - st.c[1]))); upd(); } },
        ];
      }, { radius: 22 });
      const cc = api.controls(el);
      cc.select({ label: 'show', options: [['dist', '1. closest distance vs r'], ['h', '2. + the number h'], ['roots', '3. + the two hits t₁, t₂']], value: st.show, onChange: v => { st.show = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const s = solve();
        const q = [st.o[0] - s.d[0] * s.b, st.o[1] - s.d[1] * s.b], dist = Math.hypot(q[0] - st.c[0], q[1] - st.c[1]);
        const l1 = `closest approach at t = −b = ${n2(-s.b)}, distance from C = <b>${dist.toFixed(2)}</b> ${dist < st.r ? '&lt;' : '&gt;'} r = ${st.r.toFixed(2)} → ${dist < st.r ? '<b>the line passes through the ball</b>' : '<b>the line misses the ball</b>'}`;
        if (st.show === 'dist') { r.innerHTML = l1; return; }
        const l2 = `h = r² − dist² = ${n2(st.r * st.r)} − ${n2(dist * dist)} = <b>${n2(s.h)}</b> ${s.h >= 0 ? '≥ 0' : '&lt; 0'} &nbsp; (the same number as b² − c = ${n2(s.b * s.b)} − ${n2(s.c)})`;
        if (st.show === 'h') { r.innerHTML = l1 + '<br>' + l2; return; }
        const verdict = {
          miss: '<b>miss</b>: h &lt; 0, the line passes farther than r from the centre',
          tangent: '<b>graze</b>: h ≈ 0, the ray just touches the sphere',
          two: `<b>hit at t₁ = ${s.t1.toFixed(2)}</b>: the ray enters at t₁ and leaves at t₂`,
          inside: `<b>origin inside</b>: t₁ &lt; 0 is behind us, so the hit is t₂ = ${s.t2.toFixed(2)}`,
          behind: '<b>sphere behind</b>: both roots are negative, nothing in front of the ray',
        }[s.kind];
        r.innerHTML = `b = oc·d = ${n2(s.b)} &nbsp; c = |oc|² − r² = ${n2(s.c)} ${s.c < 0 ? '(negative: origin is inside)' : ''}<br>`
          + `h = b² − c = <b>${n2(s.h)}</b> ${s.h >= 0 ? `&nbsp; √h = ${Math.sqrt(s.h).toFixed(2)} &nbsp; t₁ = −b − √h = ${s.t1.toFixed(2)} &nbsp; t₂ = −b + √h = ${s.t2.toFixed(2)}` : ''}<br>${verdict}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Switch “show” to step 2. The number h under the square root in our formula, h = b² − c, turns out to be exactly r² minus the squared closest distance. So its sign answers the question the picture answered: does the line come closer than r? That is why h has a name, the [[discriminant]]: it discriminates, tells apart, a hit from a miss. On the curve below, −h is the depth of the lowest point: the curve dips below zero exactly when h is positive.</p>` },
    { type: 'math', formula: `h = <span class="hl">r²</span> − <span class="hb">(closest distance from C to the line)²</span>`, legend: [
      ['h &gt; 0', 'the line passes closer to the centre than r: it pierces the sphere at two points'],
      ['h = 0', 'the line just touches the sphere at one point: a graze. (Geometry calls such a line a tangent; here the word only means “touching”, not the tan of lesson 4)'],
      ['h &lt; 0', 'the line passes farther than r: no number squared gives a negative h, so there is no √h and no hit'],
      ['√h', 'half the length of the chord the line cuts through the ball. t₁ and t₂ sit √h before and after the closest point (step 3 in the widget)'],
    ] },
    { type: 'callout', kind: 'nerd', title: 'Why h = r² − dist²', html: `<p>The ray comes closest to the centre at t = −b (b = oc·d is how far the origin sits along the ray’s direction from the centre). The centre, the origin and that closest point form a right triangle with hypotenuse |oc| and one leg |b|, so by Pythagoras the other leg, the closest distance, satisfies dist² = |oc|² − b². Substitute c = |oc|² − r²: h = b² − c = b² − |oc|² + r² = r² − dist².</p>` },
    { type: 'quiz', q: 'For some ray and sphere, h = b² − c comes out as −0.3. What does that mean?', options: [
      'The ray’s line passes outside the sphere: no hit at all',
      { text: 'The sphere is behind the ray', why: 'Being behind is about the sign of t, not of h. A sphere directly behind you still has h &gt; 0: the line pierces it, just at negative t.' },
      { text: 'The ray starts inside the sphere', why: 'Starting inside makes c negative, which makes h = b² − c positive. An inside ray always has a hit.' },
      { text: 'The ray hits at t = −0.3', why: 'h is not a distance. A negative h has no real square root, so there is no t at all.' },
    ], answer: 0, explain: 'h = r² − (closest distance)². Negative h means the closest the line ever gets to the centre is more than r. You can reject the ray right there, before computing any square root: most rays in a scene miss most objects, so this early exit is the common case.' },

    { type: 'h', text: 'Which root? Inside and behind' },
    { type: 'text', html: `<figure class="tfig wide" data-fig="root-cases"><svg viewBox="2 14 506 116" role="img" aria-label="Three rays and balls: the ball in front with both hits ahead, the ray starting inside the ball with one hit behind and one ahead, and the ball behind the ray with both hits behind.">
<circle cx="100" cy="60" r="30" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<circle cx="255" cy="60" r="35" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<circle cx="385" cy="60" r="30" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="185" y1="60" x2="245" y2="60" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<line x1="345" y1="60" x2="440" y2="60" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<path d="M15 60H147M245 60H322M440 60H487" stroke="var(--ray)" stroke-width="2"/>
<path d="M155 60l-8 -4v8zM330 60l-8 -4v8zM495 60l-8 -4v8z" fill="var(--ray)"/>
<circle cx="70" cy="60" r="3.5" fill="var(--ink)"/>
<circle cx="130" cy="60" r="3" fill="var(--bg)" stroke="var(--mute)" stroke-width="1.25"/>
<circle cx="220" cy="60" r="3" fill="var(--bg)" stroke="var(--mute)" stroke-width="1.25"/>
<circle cx="290" cy="60" r="3.5" fill="var(--ink)"/>
<circle cx="355" cy="60" r="3" fill="var(--bg)" stroke="var(--mute)" stroke-width="1.25"/>
<circle cx="415" cy="60" r="3" fill="var(--bg)" stroke="var(--mute)" stroke-width="1.25"/>
<circle cx="15" cy="60" r="4.5" fill="#fff" stroke="var(--ink)" stroke-width="1.25"/>
<circle cx="245" cy="60" r="4.5" fill="#fff" stroke="var(--ink)" stroke-width="1.25"/>
<circle cx="440" cy="60" r="4.5" fill="#fff" stroke="var(--ink)" stroke-width="1.25"/>
<text x="66" y="77" text-anchor="end">t₁</text><text x="134" y="77">t₂</text>
<text x="216" y="77" text-anchor="end">t₁</text><text x="294" y="77">t₂</text>
<text x="351" y="77" text-anchor="end">t₁</text><text x="419" y="77">t₂</text>
<text class="strong" x="85" y="118" text-anchor="middle">0 &lt; t₁ ≤ t₂</text>
<text class="strong" x="255" y="118" text-anchor="middle">t₁ &lt; 0 &lt; t₂</text>
<text class="strong" x="420" y="118" text-anchor="middle">t₁ ≤ t₂ &lt; 0</text>
</svg><figcaption>The ray starts at the white dot and goes right; dashed is the line behind its start (negative t). Left: the ball is ahead, the answer is t₁. Middle: the start is inside the ball, t₁ is behind, the answer is t₂. Right: the ball is behind, both roots are negative, a miss. Filled dots are the answers.</figcaption></figure>
<p>Two roots, t₁ ≤ t₂. Only positive t is in front of the ray. That leaves three cases <span class="nw">(see <button type="button" class="figref" data-fig="root-cases">the figure</button>),</span> and every one of them happens in a real renderer:</p>` },
    { type: 'table', head: ['roots', 'situation', 'answer'], rows: [
      ['0 &lt; t₁ ≤ t₂', 'the sphere is in front: the ray enters at t₁, exits at t₂', 't₁'],
      ['t₁ &lt; 0 &lt; t₂', 'the origin is <b>inside</b> the sphere (a ray travelling through glass, lesson 9)', 't₂'],
      ['t₁ ≤ t₂ &lt; 0', 'the whole sphere is <b>behind</b> the origin', 'miss (Infinity)'],
    ], caption: 'Check t₁ first, because it is nearer. Only if t₁ is not in front, try t₂.' },
    { type: 'text', html: `<p>One more rule, explained right after the exercise: “in front” means <b>t &gt; 1e-4</b> (0.0001), not t &gt; 0.</p>` },

    { type: 'h', text: 'Code it: your first object' },
    { type: 'text', html: `<p>Write <code>hitSphere(o, d, sphere)</code> with <code>sphere = { center, radius }</code>. It returns the nearest t &gt; 1e-4, or <code>Infinity</code> on a miss. Why Infinity instead of <code>null</code> or <code>-1</code>? Because “the nearest hit” then becomes a plain comparison: any real hit is smaller than Infinity, so <code>if (t &lt; best)</code> just works, with no special case. This exact signature is used in every later lesson.</p>` },
    { type: 'code', id: 'hit-sphere', title: 'hitSphere and a silhouette', canvas: [320, 180], prelude: CAMERA_SRC,
      task: `<p>Implement <code>hitSphere(o, d, sphere)</code> following the steps above: compute oc, b, c and h; return Infinity if h &lt; 0; otherwise try the nearer root, then the farther one, each only if it is greater than 1e-4.</p>
<p>The render already uses it: orange where the ray hits the sphere, sky elsewhere. Your camera from lesson 4 is in the prelude.</p>`,
      starter: `function hitSphere(o, d, sphere) {
  const oc = sub(o, sphere.center);
  // TODO: b, c and the discriminant h  (d is unit length)
  // TODO: h < 0  ->  Infinity
  // TODO: try t = -b - sqrt(h), then t = -b + sqrt(h); accept only t > 1e-4
  return Infinity;
}

const cam = makeCamera([0, 0, 3], [0, 0, 0], 50);
const SPHERE = { center: [0, 0, 0], radius: 1 };
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitSphere(o, d, SPHERE);
  if (t < Infinity) return [1, 0.5, 0.15];
  return sky(d);
}, { gamma: true });`,
      solution: SPHERE_SRC + `

const cam = makeCamera([0, 0, 3], [0, 0, 0], 50);
const SPHERE = { center: [0, 0, 0], radius: 1 };
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitSphere(o, d, SPHERE);
  if (t < Infinity) return [1, 0.5, 0.15];
  return sky(d);
}, { gamma: true });`,
      hints: [
        '<code>const b = dot(oc, d); const c = dot(oc, oc) - sphere.radius * sphere.radius; const h = b * b - c;</code>',
        'After <code>if (h &lt; 0) return Infinity;</code> compute <code>const s = Math.sqrt(h);</code>, then <code>let t = -b - s; if (t &gt; 1e-4) return t;</code>',
        'Then the same with <code>t = -b + s</code>, and finally <code>return Infinity</code>.',
      ],
      slots: [
        { find: `  // TODO: b, c and the discriminant h  (d is unit length)`, options: [
          'const b = dot(oc, d);\nconst c = dot(oc, oc) - sphere.radius * sphere.radius;\nconst h = b * b - c;',
          'const b = dot(oc, d);\nconst c = dot(oc, oc) - sphere.radius * sphere.radius;\nconst h = b * b - 4 * c;',
          'const b = dot(sub(sphere.center, o), d);\nconst c = dot(oc, oc) - sphere.radius * sphere.radius;\nconst h = b * b - c;',
          'const b = dot(oc, d);\nconst c = dot(oc, oc) - sphere.radius * sphere.radius;\nconst h = b * b + c;',
        ] },
        { find: `  // TODO: h < 0  ->  Infinity`, options: ['if (h < 0) return Infinity;', 'if (h > 0) return Infinity;', 'if (h <= 0) return Infinity;', 'if (h < 0) return -1;'] },
        { find: `  // TODO: try t = -b - sqrt(h), then t = -b + sqrt(h); accept only t > 1e-4
  return Infinity;`, options: [
          'const s = Math.sqrt(h);\nif (-b - s > 1e-4) return -b - s;\nreturn -b + s > 1e-4 ? -b + s : Infinity;',
          'const s = Math.sqrt(h);\nif (-b + s > 1e-4) return -b + s;\nreturn -b - s > 1e-4 ? -b - s : Infinity;',
          'const s = h;\nif (-b - s > 1e-4) return -b - s;\nreturn -b + s > 1e-4 ? -b + s : Infinity;',
          'const s = Math.sqrt(h);\nif (-b - s > 1e-4) return -b - s;\nreturn Infinity;',
        ] },
      ],
      check: `const S = { center: [0, 0, -5], radius: 1 };
expect(near(hitSphere([0, 0, 0], [0, 0, -1], S), 4), 'a ray straight at a sphere 5 units away with radius 1 hits at t = 4');
expect(near(hitSphere([0.6, 0, 0], [0, 0, -1], S), 4.2), 'a ray offset by 0.6 hits further back, at t = 4.2 (5 − √(1 − 0.36))');
expect(near(hitSphere([1, 0, 0], [0, 0, -1], S), 5), 'a ray exactly grazing the edge (h = 0) touches at t = 5');
expect(hitSphere([0, 0, 0], [0, 1, 0], S) === Infinity, 'a ray pointing up, away from the sphere, misses: Infinity');
expect(hitSphere([0, 0, 0], [0, 0, 1], S) === Infinity, 'a sphere behind the ray (both roots negative) is a miss');
expect(near(hitSphere([0, 0, -4.5], [0, 0, -1], S), 1.5), 'a ray starting inside the sphere returns the far root t₂ = 1.5, not the negative t₁');
expect(hitSphere([0, 0, -4], [0, 0, 1], S) === Infinity, 'a ray starting exactly on the surface and leaving does not hit itself (epsilon)');
const f = lastRender();
expect(near(f(Math.floor(width / 2), Math.floor(height / 2)), [1, 0.5, 0.15]), 'the centre pixel shows the sphere');`,
    },
    { type: 'callout', kind: 'history', title: 'The first ray-traced spheres', html: `<p><b>Arthur Appel</b> at IBM cast rays from the eye to decide visibility and shadows in 1968. In 1980 <b>Turner Whitted</b> at Bell Labs published “An Improved Illumination Model for Shaded Display” with an image of reflective and glass spheres over a checkerboard. The 640 × 480 image took 74 minutes on a VAX-11/780. Your browser just did a 320 × 180 silhouette in a few milliseconds.</p>` },

    { type: 'h', text: 'Why 1e-4 and not 0' },
    { type: 'text', html: `<figure class="tfig" data-fig="self-hit"><svg viewBox="2 7 216 121" role="img" aria-label="A close-up of the ball's surface: the stored hit point lies a hair inside, so the bounce ray from it crosses the same surface again right away.">
<rect x="12" y="80" width="196" height="38" fill="var(--ink)" fill-opacity=".06"/>
<line x1="12" y1="80" x2="208" y2="80" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="30" y1="20" x2="90.13" y2="71.54" stroke="var(--ray)" stroke-width="2"/>
<path d="M96.2 76.75L87.53 74.58L92.73 68.5Z" fill="var(--ray)"/>
<line x1="106" y1="90" x2="183.93" y2="23.21" stroke="var(--ray)" stroke-width="2"/>
<path d="M190 18L186.53 26.24L181.32 20.17Z" fill="var(--ray)"/>
<circle cx="100" cy="80" r="3" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.25"/>
<circle cx="106" cy="90" r="3.5" fill="var(--ink)"/>
<circle cx="117.67" cy="80" r="3.5" fill="var(--bad)"/>
<text x="16" y="70">outside</text>
<text x="16" y="102">inside</text>
<text class="strong" x="126" y="102">t = 0.0000002</text>
</svg><figcaption>A close-up of the ball’s surface, with the rounding error hugely exaggerated. The exact hit (hollow dot) is stored a hair inside (filled dot). The bounce ray from there meets the same surface again at once (red): a hit at a tiny t.</figcaption></figure>
<p>Later, rays will start <i>on</i> surfaces: a ray bouncing off the ball starts exactly at the hit point. In exact maths, that ray hits the ball again at t = 0, and we would reject it with <code>t &gt; 0</code>. But computers do not do exact maths. A [[floating-point number]] keeps only so many digits, so the stored hit point is slightly off: sometimes a hair outside the surface, sometimes a hair inside. From a hair inside, the new ray “hits” the same surface at t = 0.0000002 and believes something is in its way <span class="nw">(see <button type="button" class="figref" data-fig="self-hit">the figure</button>).</span></p>
<p>The fix is to ignore hits closer than a small [[epsilon]]: <b>t &gt; 1e-4</b> instead of t &gt; 0. 1e-4 is a tenth of a millimetre if our units are metres: invisible, but far larger than rounding errors.</p>` },
    { type: 'widget', title: 'Shadow acne', caption: 'A preview of lesson 7: a pixel is lit if a ray from its surface point toward the sun escapes. The point is stored in 32-bit floats, as on a GPU. With epsilon = 0, about half the points hit their own surface: speckled [[shadow acne]]. Raise epsilon and it disappears. Raise it too far and real shadows start to disappear too: look where the ball touches the floor.', setup(el, api) {
      const V = api.v, fr = Math.fround;
      const EPSS = [0, 1e-7, 1e-6, 1e-5, 1e-4, 1e-2, 0.3, 1, 2];
      const st = { k: 0 };
      const RW = 192, RH = 112, asp = RW / RH;
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const og = off.getContext('2d'), im = og.createImageData(RW, RH);
      const C = [0, 1, 0], R = 1, L = V.normalize([-0.55, 1, 0.45]);
      const pos = [0.4, 1.5, 4.4], fw = V.normalize(V.sub([0, 0.6, 0], pos)), rt = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), th = Math.tan(20 * Math.PI / 180);
      const sph = (o, d, eps) => {
        const oc = V.sub(o, C), b = V.dot(oc, d), c = V.dot(oc, oc) - R * R, h = b * b - c;
        if (h < 0) return Infinity;
        const s = Math.sqrt(h);
        if (-b - s > eps) return -b - s;
        if (-b + s > eps) return -b + s;
        return Infinity;
      };
      const pln = (o, d, eps) => { if (Math.abs(d[1]) < 1e-12) return Infinity; const t = -o[1] / d[1]; return t > eps ? t : Infinity; };
      const prim = [];
      for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
        const u = (2 * (i + 0.5) / RW - 1) * asp * th, v = (1 - 2 * (j + 0.5) / RH) * th;
        const d = V.normalize(V.add(V.add(fw, V.mul(rt, u)), V.mul(up, v)));
        const ts = sph(pos, d, 1e-4), tp = pln(pos, d, 1e-4);
        if (ts === Infinity && tp === Infinity) { prim.push(null); continue; }
        const onS = ts < tp, t = fr(Math.min(ts, tp));
        const p = [fr(pos[0] + t * d[0]), fr(pos[1] + t * d[1]), fr(pos[2] + t * d[2])];
        const n = onS ? V.div(V.sub(p, C), R) : [0, 1, 0];
        const ndl = V.dot(n, L);
        const alb = onS ? [0.9, 0.45, 0.2] : (((Math.floor(p[0] * 1.5) + Math.floor(p[2] * 1.5)) & 1) ? [0.75, 0.75, 0.72] : [0.45, 0.45, 0.43]);
        const po = V.add(p, V.mul(n, 1e-3));
        const truth = ndl > 0 && sph(po, L, 1e-6) === Infinity && pln(po, L, 1e-6) === Infinity;
        const own = ndl > 0 ? (onS ? sph(p, L, 0) : pln(p, L, 0)) : Infinity;
        prim.push({ p, ndl, alb, truth, d, self: own < 1e-3 ? own : 0 });
      }
      const selfHits = prim.filter(P => P && P.self > 0).map(P => P.self);
      const maxSelf = selfHits.reduce((a, b) => Math.max(a, b), 0);
      let stats = { acne: 0, lost: 0, lit: 0 };
      function paint() {
        const eps = EPSS[st.k];
        stats = { acne: 0, lost: 0, lit: 0 };
        for (let q = 0; q < prim.length; q++) {
          const P = prim[q];
          let col;
          if (!P) { col = [0.75, 0.84, 0.96]; }
          else {
            let lit = false;
            if (P.ndl > 0) lit = sph(P.p, L, eps) === Infinity && pln(P.p, L, eps) === Infinity;
            if (P.truth) stats.lit++;
            if (P.truth && !lit) stats.acne++;
            if (!P.truth && lit) stats.lost++;
            const k = 0.12 + (lit ? 0.88 * P.ndl : 0);
            col = P.alb.map(x => x * k);
          }
          im.data[q * 4] = 255 * Math.sqrt(col[0]); im.data[q * 4 + 1] = 255 * Math.sqrt(col[1]); im.data[q * 4 + 2] = 255 * Math.sqrt(col[2]); im.data[q * 4 + 3] = 255;
        }
        og.putImageData(im, 0, 0);
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const w = Math.min(W - 8, (H - 8) * asp), h = w / asp;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, (W - w) / 2, (H - h) / 2, w, h);
      }, { height: 330 });
      const c = api.controls(el);
      c.slider({ label: 'epsilon', min: 0, max: EPSS.length - 1, step: 1, value: st.k, format: v => { const e = EPSS[v]; return e === 0 ? '0' : (e < 0.01 ? e.toExponential(0) : String(e)); }, onInput: v => { st.k = v; paint(); f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const e = EPSS[st.k];
        r.innerHTML = `rays accept hits with t &gt; ${e === 0 ? '0' : e}<br>`
          + `${selfHits.length} shadow rays “hit” their own surface; the farthest such false hit is at t = <b>${maxSelf.toExponential(1)}</b> → ${e > maxSelf ? 'epsilon is bigger: all rejected' : 'epsilon is smaller: some still count as blockers'}<br>`
          + `lit points wrongly in shadow (acne): <b>${stats.acne}</b> of ${stats.lit} (${(100 * stats.acne / Math.max(1, stats.lit)).toFixed(1)}%)<br>`
          + `shadowed points wrongly lit (shadow eaten by a huge epsilon): <b>${stats.lost}</b>`;
      }
      paint(); upd();
    } },
    { type: 'callout', kind: 'nerd', title: 'How many digits do we really have?', html: `<p>A 32-bit float has a 24-bit mantissa: about 7 significant decimal digits. Near 1.0, neighbouring floats are 1.2·10⁻⁷ apart; near 100 they are 7.6·10⁻⁶ apart. So a hit point 100 units from the origin can be off by several millionths, and the epsilon must be bigger than that. JavaScript numbers are 64-bit (about 16 digits), so our CPU tracer suffers less, but the GPU version (lesson 17) uses 32-bit floats. That is why the widget rounds to 32 bits with <code>Math.fround</code>.</p>
<p>Production renderers avoid a fixed epsilon: they push the new ray’s origin slightly off the surface along the normal, by an amount scaled to the size of the coordinates. We will use the simple t &gt; 1e-4 throughout.</p>` },
    { type: 'callout', kind: 'warn', title: 'Two more numerical traps', html: `<p><b>Huge spheres.</b> A classic trick makes a ground from a sphere of radius 1000. Then c = |oc|² − r² subtracts two numbers near a million, and a 32-bit float can hold such numbers only in steps of about 0.06. The hit distance on that ground comes out tens of times less precise than on a small ball, sometimes wrong by more than our epsilon, and the speckles are back. Fine in JavaScript, bad on the GPU; lesson 6 gives us a real plane.</p>
<p><b>Cancellation.</b> When h is almost b², one of the two roots −b ± √h subtracts two nearly equal numbers and loses most of its digits. The robust version computes q = −b − sign(b)·√h (sign(b) is +1 or −1), which never subtracts, and takes the two roots as q and c / q. We do not need it at our scales, but now you know why some code looks stranger than our formula.</p>` },


    { type: 'h', text: 'Normals: which way the surface faces' },
    { type: 'text', html: `<p>A flat orange disc is a silhouette, not a ball. To shade it, the renderer needs to know which way the surface faces at the hit point: the surface [[normal]], a unit vector sticking straight out.</p>
<p>For a sphere it could not be easier. The arrow from the centre to the surface point points straight out, and its length is exactly r. So:</p>` },
    { type: 'math', formula: `p = o + t·d            <span class="hb">n</span> = (p − C) / <span class="hl">r</span>`, legend: [
      ['p', 'the hit point, from the t that hitSphere returned'],
      ['C, r', 'the sphere’s centre and radius'],
      ['n', 'the outward unit normal. Dividing by r is a free normalize, since |p − C| = r'],
    ], caption: 'To see a normal, show it as a colour: each component from −1…+1 mapped to 0…1 with n·0.5 + 0.5. Right-facing is reddish, up-facing greenish, toward the camera bluish.' },
    { type: 'widget', title: 'Read the normals', caption: 'A sphere of radius 1 seen from the front, coloured by its normals. Move the pointer over it to read the normal and the colour it maps to. Switch to “raw n” to see why we remap: negative components (left, down) would clip to black.', setup(el, api) {
      const st = { q: [0.45, 0.35], raw: false };
      const N = 128, off = document.createElement('canvas'); off.width = N; off.height = N;
      const og = off.getContext('2d'), im = og.createImageData(N, N), E = 1.25;
      function paint() {
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = (2 * (i + 0.5) / N - 1) * E, y = (1 - 2 * (j + 0.5) / N) * E, r2 = x * x + y * y, k = (j * N + i) * 4;
          let c = [0.16, 0.17, 0.2];
          if (r2 < 1) { const n = [x, y, Math.sqrt(1 - r2)]; c = st.raw ? n.map(v => Math.max(0, v)) : n.map(v => v * 0.5 + 0.5); }
          im.data[k] = 255 * c[0]; im.data[k + 1] = 255 * c[1]; im.data[k + 2] = 255 * c[2]; im.data[k + 3] = 255;
        }
        og.putImageData(im, 0, 0);
      }
      let box = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const S = Math.min(H - 16, W * 0.62), x0 = (W - S) / 2, y0 = (H - S) / 2;
        box = { x0, y0, S };
        g.imageSmoothingEnabled = true;
        g.drawImage(off, x0, y0, S, S);
        const ink = api.css('--ink'), ray = api.css('--ray');
        const [x, y] = st.q, r2 = x * x + y * y;
        const sp = [x0 + (x / E + 1) / 2 * S, y0 + (1 - y / E) / 2 * S];
        if (r2 < 1) {
          const n = [x, y, Math.sqrt(1 - r2)], L = S * 0.28;
          api.arrow(g, sp, [sp[0] + n[0] * L, sp[1] - n[1] * L], ink, 3);
          api.circle(g, sp, 5, null, ray);
          const col = `rgb(${n.map(v => Math.round(255 * (st.raw ? Math.max(0, v) : v * 0.5 + 0.5))).join(',')})`;
          g.fillStyle = col; g.strokeStyle = ink; g.lineWidth = 1.5;
          g.fillRect(W - 62, 12, 48, 48); g.strokeRect(W - 62, 12, 48, 48);
          api.text(g, 'colour', W - 38, 70, ink, 'center', 11);
        } else api.circle(g, sp, 5, ink, null, 1.5);
      }, { height: 300 });
      const move = e => {
        if (!box) return;
        const rc = f.canvas.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top;
        st.q = [((px - box.x0) / box.S * 2 - 1) * E, (1 - (py - box.y0) / box.S * 2) * E];
        f.redraw(); upd();
      };
      f.canvas.addEventListener('pointermove', move);
      f.canvas.addEventListener('pointerdown', move);
      const c = api.controls(el);
      c.check({ label: 'raw n (no remapping)', value: false, onChange: v => { st.raw = v; paint(); f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const [x, y] = st.q, r2 = x * x + y * y;
        if (r2 >= 1) { r.innerHTML = 'pointer is off the sphere: the ray misses (h &lt; 0), no normal'; return; }
        const n = [x, y, Math.sqrt(1 - r2)], col = st.raw ? n.map(v => Math.max(0, v)) : n.map(v => v * 0.5 + 0.5);
        r.innerHTML = `p − C = ${vs(n)} &nbsp; |p − C| = 1.00 = r → n = ${vs(n)}<br>`
          + `colour = ${st.raw ? 'max(0, n)' : 'n·0.5 + 0.5'} = <b>${vs(col)}</b>`;
      }
      paint(); upd();
    } },
    { type: 'code', id: 'normals', title: 'A ball coloured by its normals', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + SPHERE_SRC,
      task: `<p>Write <code>sphereNormal(p, sphere)</code> returning the outward unit normal at a point p on the sphere. Then finish the render: compute the hit point <code>p = o + t·d</code>, its normal, and return <code>n · 0.5 + 0.5</code>.</p>
<p>The camera is now a little above the sphere, so you see its top too. Suddenly it is round.</p>`,
      starter: `function sphereNormal(p, sphere) {
  // TODO: (p - center) / radius
  return [0, 0, 1];
}

const cam = makeCamera([0, 0.8, 3], [0, 0, 0], 45);
const SPHERE = { center: [0, 0, 0], radius: 1 };
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitSphere(o, d, SPHERE);
  if (t === Infinity) return sky(d);
  // TODO: hit point p, normal n, and the colour n * 0.5 + 0.5
  return [1, 0.5, 0.15];
});`,
      solution: `function sphereNormal(p, sphere) {
  return div(sub(p, sphere.center), sphere.radius);   // |p - center| = radius, so this is unit length
}

const cam = makeCamera([0, 0.8, 3], [0, 0, 0], 45);
const SPHERE = { center: [0, 0, 0], radius: 1 };
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitSphere(o, d, SPHERE);
  if (t === Infinity) return sky(d);
  const p = add(o, mul(d, t));
  const n = sphereNormal(p, SPHERE);
  return add(mul(n, 0.5), 0.5);
});`,
      hints: [
        '<code>div(sub(p, sphere.center), sphere.radius)</code>.',
        'In the render: <code>const p = add(o, mul(d, t)); const n = sphereNormal(p, SPHERE); return add(mul(n, 0.5), 0.5);</code>',
      ],
      slots: [
        { find: `  // TODO: (p - center) / radius
  return [0, 0, 1];`, options: ['return div(sub(p, sphere.center), sphere.radius);', 'return div(sub(sphere.center, p), sphere.radius);', 'return sub(p, sphere.center);', 'return div(p, sphere.radius);'] },
        { find: `  // TODO: hit point p, normal n, and the colour n * 0.5 + 0.5
  return [1, 0.5, 0.15];`, options: [
          'const p = add(o, mul(d, t));\nconst n = sphereNormal(p, SPHERE);\nreturn add(mul(n, 0.5), 0.5);',
          'const p = mul(d, t);\nconst n = sphereNormal(p, SPHERE);\nreturn add(mul(n, 0.5), 0.5);',
          'const p = add(o, mul(d, t));\nconst n = sphereNormal(p, SPHERE);\nreturn mul(add(n, 0.5), 0.5);',
          'const p = add(o, mul(d, t));\nconst n = sphereNormal(p, SPHERE);\nreturn add(n, 0.5);',
        ] },
      ],
      check: `expect(near(sphereNormal([0, 0, 1], { center: [0, 0, 0], radius: 1 }), [0, 0, 1]), 'the front point of a unit sphere has normal (0, 0, 1)');
expect(near(sphereNormal([1, 3, 1], { center: [1, 1, 1], radius: 2 }), [0, 1, 0]), 'the top of a radius-2 sphere at (1,1,1) has normal (0, 1, 0): you divided by the radius, not by 1');
const q = normalize([1, -2, 2]);
expect(near(length(sphereNormal(add([3, 0, -2], mul(q, 0.5)), { center: [3, 0, -2], radius: 0.5 })), 1), 'normals are unit length for any point on any sphere');
const f = lastRender(), cx = Math.floor(width / 2), cy = Math.floor(height / 2);
const ray = cameraRay(cam, cx, cy), t = hitSphere(ray.o, ray.d, SPHERE), p = add(ray.o, mul(ray.d, t));
expect(near(f(cx, cy), add(mul(p, 0.5), 0.5), 0.01), 'the centre pixel shows its normal as a colour, n·0.5 + 0.5');`,
    },

    { type: 'h', text: 'Many spheres: the nearest one wins' },
    { type: 'text', html: `<p>One ball is a demo; a scene has many. A ray may pierce several of them. Which one does the pixel show? The one the light reached the eye from: the <b>first</b> one along the ray, the smallest t.</p>
<p>The algorithm is a loop over all spheres that keeps the best t so far. Thanks to Infinity meaning “miss”, there is no special case: any hit is smaller than Infinity.</p>` },
    { type: 'widget', title: 'Who is in front?', caption: 'Drag the blue handle to aim the ray. Every circle it pierces is marked with its t. The list order is A, B, C, D, which has nothing to do with distance. Switch the rule to see why “first in the list” or “last in the list” draws far objects over near ones.', setup(el, api) {
      const st = { ang: 0.05, rule: 'nearest' };
      const objs = [
        { name: 'A', c: [7.2, 0.4], r: 1.3 }, { name: 'B', c: [4.3, -0.5], r: 0.9 },
        { name: 'C', c: [5.6, 1.7], r: 0.8 }, { name: 'D', c: [2.6, 0.8], r: 0.5 },
      ];
      let U = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const hit = (d, o) => {
        const oc = [-o.c[0], -o.c[1]], b = oc[0] * d[0] + oc[1] * d[1], c = oc[0] * oc[0] + oc[1] * oc[1] - o.r * o.r, h = b * b - c;
        if (h < 0) return Infinity;
        const t = -b - Math.sqrt(h);
        return t > 1e-4 ? t : Infinity;
      };
      const solve = () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)];
        const ts = objs.map(o => hit(d, o));
        let near = -1; ts.forEach((t, i) => { if (t < Infinity && (near < 0 || t < ts[near])) near = i; });
        let pick = near;
        if (st.rule === 'first') pick = ts.findIndex(t => t < Infinity);
        if (st.rule === 'last') { pick = -1; ts.forEach((t, i) => { if (t < Infinity) pick = i; }); }
        return { d, ts, near, pick };
      };
      const cols = ['--ray', '--nrm', '--vio', '--ok'];
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W / 10, H / 5.2); X0 = W / 2 - 4.6 * U; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), bad = api.css('--bad'), ok = api.css('--ok');
        const s = solve();
        objs.forEach((o, i) => {
          const col = api.css(cols[i]);
          g.globalAlpha = i === s.pick ? 0.35 : 0.12; api.circle(g, toS(o.c), o.r * U, null, col); g.globalAlpha = 1;
          api.circle(g, toS(o.c), o.r * U, col, null, i === s.pick ? 3 : 1.5);
          api.text(g, o.name, toS(o.c)[0], toS(o.c)[1], col, 'center', 15, 800);
        });
        const tEnd = s.pick >= 0 ? s.ts[s.pick] : 40;
        api.line(g, toS([0, 0]), toS([s.d[0] * 40, s.d[1] * 40]), mute, 1, [4, 5]);
        api.line(g, toS([0, 0]), toS([s.d[0] * tEnd, s.d[1] * tEnd]), ray, 2.5);
        s.ts.forEach((t, i) => {
          if (t === Infinity) return;
          const p = toS([s.d[0] * t, s.d[1] * t]);
          api.circle(g, p, i === s.pick ? 7 : 4, null, i === s.pick ? (s.pick === s.near ? ok : bad) : mute);
          api.text(g, `${objs[i].name}: t=${t.toFixed(2)}`, p[0], p[1] + (i % 2 ? 18 : -18), i === s.pick ? ink : mute, 'center', 11, 600);
        });
        api.circle(g, toS([0, 0]), 7, null, ink);
        api.text(g, 'eye', toS([0, 0])[0], toS([0, 0])[1] + 18, ink, 'center', 12);
        const tip = toS([s.d[0] * 1.4, s.d[1] * 1.4]);
        api.knob(g, tip, api.css('--nrm'));
        if (s.pick >= 0 && s.pick !== s.near) api.text(g, `wrong: ${objs[s.pick].name} is drawn, but ${objs[s.near].name} is in front of it`, W / 2, 16, bad, 'center', 13, 700);
      }, { height: 300 });
      api.drag(f, () => { const p = toS([Math.cos(st.ang) * 1.4, Math.sin(st.ang) * 1.4]); return [{ x: p[0], y: p[1], set(x, y) { const w = [(x - X0) / U, (Y0 - y) / U]; if (w[0] > 0.05) st.ang = Math.max(-1.2, Math.min(1.2, Math.atan2(w[1], w[0]))); upd(); } }]; });
      const c = api.controls(el);
      c.select({ label: 'rule', options: [['nearest', 'smallest t (correct)'], ['first', 'first hit in the list'], ['last', 'last hit in the list']], value: st.rule, onChange: v => { st.rule = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const s = solve();
        r.innerHTML = objs.map((o, i) => `${o.name}: ${s.ts[i] === Infinity ? 'miss (Infinity)' : 't = ' + s.ts[i].toFixed(2)}`).join(' &nbsp; ')
          + `<br>shown: <b>${s.pick >= 0 ? objs[s.pick].name : 'sky'}</b> &nbsp; correct: <b>${s.near >= 0 ? objs[s.near].name : 'sky'}</b>`;
      }
      upd();
    } },
    { type: 'code', id: 'many-spheres', title: 'A row of balls on a giant ball', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + SPHERE_SRC,
      task: `<p>Write <code>nearestSphere(spheres, o, d)</code>: loop over the array, call <code>hitSphere</code> on each, and return <code>{ t, sphere }</code> for the smallest t, or <code>null</code> if every sphere is missed.</p>
<p>The render shows normals. The “ground” is the classic trick: a sphere of radius 1000 whose top is at y = 0. Its normals all point almost straight up, n ≈ (0, 1, 0), so it comes out a flat light green, (0.5, 1, 0.5).</p>`,
      starter: `function nearestSphere(spheres, o, d) {
  let best = null;
  for (const s of spheres) {
    const t = hitSphere(o, d, s);
    // TODO: keep this hit if it is a hit at all, and nearer than best
  }
  return best;
}

const SPHERES = [
  { center: [0, -1000, 0], radius: 1000 },     // the ground
  { center: [0, 0.8, 0], radius: 0.8 },
  { center: [-1.7, 0.5, 0.4], radius: 0.5 },
  { center: [1.5, 0.4, 0.9], radius: 0.4 },
  { center: [1.2, 1.1, -2.6], radius: 1.1 },
];
const cam = makeCamera([0, 1.2, 4.5], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = nearestSphere(SPHERES, o, d);
  if (!hit) return sky(d);
  const p = add(o, mul(d, hit.t));
  const n = div(sub(p, hit.sphere.center), hit.sphere.radius);
  return add(mul(n, 0.5), 0.5);
});`,
      solution: NEAREST_SRC + `

const SPHERES = [
  { center: [0, -1000, 0], radius: 1000 },     // the ground
  { center: [0, 0.8, 0], radius: 0.8 },
  { center: [-1.7, 0.5, 0.4], radius: 0.5 },
  { center: [1.5, 0.4, 0.9], radius: 0.4 },
  { center: [1.2, 1.1, -2.6], radius: 1.1 },
];
const cam = makeCamera([0, 1.2, 4.5], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = nearestSphere(SPHERES, o, d);
  if (!hit) return sky(d);
  const p = add(o, mul(d, hit.t));
  const n = div(sub(p, hit.sphere.center), hit.sphere.radius);
  return add(mul(n, 0.5), 0.5);
});`,
      hints: [
        'A miss is <code>Infinity</code>, so a hit is <code>t &lt; Infinity</code>.',
        '<code>if (t &lt; Infinity &amp;&amp; (best === null || t &lt; best.t)) best = { t, sphere: s };</code>',
      ],
      slots: [
        { find: `    // TODO: keep this hit if it is a hit at all, and nearer than best`, options: [
          'if (t < Infinity && (best === null || t < best.t)) best = { t, sphere: s };',
          'if (best === null || t < best.t) best = { t, sphere: s };',
          'if (t < Infinity && (best === null || t > best.t)) best = { t, sphere: s };',
          'if (t < Infinity) best = { t, sphere: s };',
        ] },
      ],
      check: `const A = { center: [0, 0, -5], radius: 1 }, B = { center: [0, 0, -10], radius: 1 }, Cb = { center: [0, 0, 5], radius: 1 };
const h1 = nearestSphere([B, A], [0, 0, 0], [0, 0, -1]);
expect(h1 && h1.sphere === A && near(h1.t, 4), 'with the far sphere listed first, the near one still wins (t = 4)');
const h2 = nearestSphere([A, B], [0, 0, 0], [0, 0, -1]);
expect(h2 && h2.sphere === A, 'the order of the list does not matter');
expect(nearestSphere([A, B], [0, 0, 0], [0, 1, 0]) === null, 'a ray that misses everything returns null');
const h3 = nearestSphere([Cb, B], [0, 0, 0], [0, 0, -1]);
expect(h3 && h3.sphere === B && near(h3.t, 9), 'a sphere behind the camera is ignored; the one in front (t = 9) is returned');
expect(nearestSphere([], [0, 0, 0], [0, 0, -1]) === null, 'an empty scene returns null');`,
    },
    { type: 'quiz', q: 'Two spheres overlap: A’s surface is at t = 6 along a ray, B (a bigger sphere around A) at t = 5. The ray starts outside both. What does the pixel show?', options: [
      { text: 'A, because it is smaller and therefore drawn on top', why: 'Size does not decide visibility. Only distance along the ray does.' },
      'B, because its hit is nearer along the ray',
      { text: 'Whichever comes first in the scene list', why: 'That is the bug from the widget. List order is arbitrary.' },
    ], answer: 1, explain: 'The smallest positive t wins, always. That is how a ray tracer gets correct visibility for free, with no sorting of objects: each pixel compares a handful of numbers.' },

    { type: 'h', text: 'Seeing distance: a depth map' },
    { type: 'text', html: `<p>One more debug picture that every renderer developer uses: show the distance itself. A [[depth map]] maps the hit t to a grey level: near is white, far is black. It shows at a glance whether the geometry is where you think it is. Games store exactly this per pixel (a depth buffer) to decide what is in front.</p>
<p>We need a rule that turns a distance t into a grey level: pick a <i>near</i> distance that should be white and a <i>far</i> distance that should be black, and slide linearly in between. The same distance can also fake haze: the farther the light travels through air, the more of it is replaced by the sky’s colour. Slide t and both rules below.</p>` },
    { type: 'widget', title: 'Distance to grey, distance to haze', caption: 'Top bar: the grey each distance t gets in the depth map. Middle bar: an orange surface seen through haze at each distance. Bottom: both curves against t. Slide t (the vertical marker), move near and far, change the haze density.', setup(el, api) {
      const V = api.v, TMAX = 20, SURF = [0.95, 0.45, 0.15], SKYC = [0.75, 0.84, 0.96];
      const st = { t: 6, near: 2, far: 14, dens: 0.06 };
      const grey = t => Math.max(0, Math.min(1, (st.far - t) / (st.far - st.near)));
      const keep = t => Math.exp(-st.dens * t);
      const rgb = c => `rgb(${c.map(x => Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, x))))).join(',')})`;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), vio = api.css('--vio');
        const L = 44, R = W - 16, X = t => L + (R - L) * t / TMAX, N = 120;
        const b1 = 10, b2 = 48, bh = 28;
        for (let k = 0; k < N; k++) {
          const t = TMAX * (k + 0.5) / N, x0 = L + (R - L) * k / N, w = (R - L) / N + 1;
          const gv = grey(t); g.fillStyle = rgb([gv, gv, gv]); g.fillRect(x0, b1, w, bh);
          g.fillStyle = rgb(V.mix(SURF, SKYC, 1 - keep(t))); g.fillRect(x0, b2, w, bh);
        }
        g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(L, b1, R - L, bh); g.strokeRect(L, b2, R - L, bh);
        api.text(g, 'depth', L - 6, b1 + bh / 2, mute, 'right', 11);
        api.text(g, 'haze', L - 6, b2 + bh / 2, mute, 'right', 11);
        const py = b2 + bh + 16, ph = H - py - 24, Y = v => py + (1 - v) * ph;
        api.line(g, [L, Y(0)], [R, Y(0)], mute, 1);
        api.line(g, [L, Y(1)], [R, Y(1)], line, 1, [3, 4]);
        api.text(g, '1', L - 6, Y(1), mute, 'right', 10);
        api.text(g, '0', L - 6, Y(0), mute, 'right', 10);
        for (let k = 0; k <= TMAX; k += 4) api.text(g, `t=${k}`, X(k), Y(0) + 12, mute, 'center', 10);
        for (const [fn, col] of [[grey, ink], [t => 1 - keep(t), ray]]) {
          g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
          for (let k = 0; k <= N; k++) { const t = TMAX * k / N; k ? g.lineTo(X(t), Y(fn(t))) : g.moveTo(X(t), Y(fn(t))); }
          g.stroke();
        }
        api.line(g, [X(st.near), b1], [X(st.near), Y(0)], vio, 1, [2, 3]);
        api.line(g, [X(st.far), b1], [X(st.far), Y(0)], vio, 1, [2, 3]);
        api.text(g, 'near', X(st.near), Y(1) - 8, vio, 'center', 10, 700);
        api.text(g, 'far', X(st.far), Y(1) - 8, vio, 'center', 10, 700);
        api.line(g, [X(st.t), b1 - 4], [X(st.t), Y(0)], ink, 2);
        api.circle(g, [X(st.t), Y(grey(st.t))], 5, null, ink);
        api.circle(g, [X(st.t), Y(1 - keep(st.t))], 5, null, ray);
        api.text(g, 'grey', R, Y(grey(TMAX * 0.02)) + 12, ink, 'right', 11, 700);
        api.text(g, 'sky share 1 − e^(−density·t)', R, Y(1 - keep(TMAX)) - 10, ray, 'right', 11, 700);
      }, { height: 320 });
      const c = api.controls(el);
      c.slider({ label: 't (distance)', min: 0, max: TMAX, step: 0.1, value: st.t, onInput: v => { st.t = v; f.redraw(); upd(); } });
      c.slider({ label: 'near', min: 0, max: 10, step: 0.5, value: st.near, onInput: v => { st.near = Math.min(v, st.far - 0.5); f.redraw(); upd(); } });
      c.slider({ label: 'far', min: 4, max: TMAX, step: 0.5, value: st.far, onInput: v => { st.far = Math.max(v, st.near + 0.5); f.redraw(); upd(); } });
      c.slider({ label: 'haze density', min: 0, max: 0.4, step: 0.01, value: st.dens, onInput: v => { st.dens = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const raw = (st.far - st.t) / (st.far - st.near), gv = grey(st.t), k = keep(st.t);
        r.innerHTML = `grey = (far − t) / (far − near) = (${st.far} − ${st.t.toFixed(1)}) / (${st.far} − ${st.near}) = ${raw.toFixed(3)} → clamped to 0…1 = <b>${gv.toFixed(3)}</b><br>`
          + `light that survives the haze: e^(−${st.dens.toFixed(2)} · ${st.t.toFixed(1)}) = <b>${k.toFixed(3)}</b> → colour = mix(surface, sky, 1 − ${k.toFixed(3)} = ${(1 - k).toFixed(3)})`;
      }
      upd();
    } },
    { type: 'text', html: `<p>The haze curve is an exponential: every extra unit of distance lets through the same <i>fraction</i> of what was left (with density 0.06, about 94%), so the surface fades fast at first and then ever more slowly. The formula writes that with e, a fixed number of about 2.718 (as fixed as π): e^(−density · t) is e to the power −density · t, in code <code>Math.exp(-density * t)</code>. It is 1 at t = 0 and falls towards 0 as t grows. Lesson 9 comes back to this law for coloured glass.</p>` },
    { type: 'math', formula: `grey = clamp( (<span class="hl">far</span> − t) / (<span class="hl">far</span> − <span class="hb">near</span>), 0, 1 )

fog:  colour = mix( surface, sky, 1 − e^(−density · t) )`, legend: [
      ['t', 'distance to the hit (Infinity for the sky, which gives 0: black)'],
      ['near, far', 'the distances that map to white (1) and black (0)'],
      ['clamp', 'cut values below 0 to 0 and above 1 to 1'],
      ['e^(−density·t)', 'the share of the surface’s light that survives travelling t through haze: 1 at t = 0, falling towards 0. e ≈ 2.718; in code <code>Math.exp(-density * t)</code>. The same law (Beer–Lambert) describes light in smoke, water and tinted glass'],
      ['mix(a, b, s)', 'a·(1 − s) + b·s, as in lesson 4: s = 0 gives the surface colour, s = 1 gives pure sky'],
    ] },
    { type: 'code', id: 'depth', title: 'Depth map and fog', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + SPHERE_SRC + '\n\n' + NEAREST_SRC,
      task: `<p>Write <code>depthGray(t, near, far)</code>: 1 at <code>near</code>, 0 at <code>far</code>, linear in between, clamped to 0…1 outside. A miss (<code>Infinity</code>) must give 0.</p>
<p>Run it with <code>VIEW = 'depth'</code>. Then switch to <code>VIEW = 'fog'</code>: the same distance, used to fade the normal colours into the sky. Distance alone just made your picture look deep.</p>`,
      starter: `function depthGray(t, near, far) {
  // TODO: 1 at near, 0 at far, linear between, clamped to 0..1
  return 0;
}

const VIEW = 'depth';   // 'depth' or 'fog'
const SPHERES = [
  { center: [0, -1000, 0], radius: 1000 },
  { center: [0, 0.8, 0], radius: 0.8 },
  { center: [-1.7, 0.5, 0.4], radius: 0.5 },
  { center: [1.5, 0.4, 0.9], radius: 0.4 },
  { center: [1.2, 1.1, -2.6], radius: 1.1 },
  { center: [-2.5, 1.5, -7], radius: 1.5 },
];
const cam = makeCamera([0, 1.2, 4.5], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = nearestSphere(SPHERES, o, d);
  const t = hit ? hit.t : Infinity;
  if (VIEW === 'depth') return depthGray(t, 2, 14);
  if (!hit) return sky(d);
  const n = div(sub(add(o, mul(d, t)), hit.sphere.center), hit.sphere.radius);
  const surface = add(mul(n, 0.5), 0.5);
  return mix(surface, sky(d), 1 - Math.exp(-0.06 * t));
});`,
      solution: `function depthGray(t, near, far) {
  return clamp((far - t) / (far - near), 0, 1);   // Infinity -> -Infinity -> clamped to 0
}

const VIEW = 'depth';   // 'depth' or 'fog'
const SPHERES = [
  { center: [0, -1000, 0], radius: 1000 },
  { center: [0, 0.8, 0], radius: 0.8 },
  { center: [-1.7, 0.5, 0.4], radius: 0.5 },
  { center: [1.5, 0.4, 0.9], radius: 0.4 },
  { center: [1.2, 1.1, -2.6], radius: 1.1 },
  { center: [-2.5, 1.5, -7], radius: 1.5 },
];
const cam = makeCamera([0, 1.2, 4.5], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = nearestSphere(SPHERES, o, d);
  const t = hit ? hit.t : Infinity;
  if (VIEW === 'depth') return depthGray(t, 2, 14);
  if (!hit) return sky(d);
  const n = div(sub(add(o, mul(d, t)), hit.sphere.center), hit.sphere.radius);
  const surface = add(mul(n, 0.5), 0.5);
  return mix(surface, sky(d), 1 - Math.exp(-0.06 * t));
});`,
      hints: [
        'At t = near, (far − t) / (far − near) = 1; at t = far it is 0.',
        '<code>return clamp((far - t) / (far - near), 0, 1);</code> (the runtime’s <code>clamp</code>). Infinity works out by itself: (far − Infinity) is −Infinity, clamped to 0.',
      ],
      slots: [
        { find: `  // TODO: 1 at near, 0 at far, linear between, clamped to 0..1
  return 0;`, options: ['return clamp((far - t) / (far - near), 0, 1);', 'return clamp((t - near) / (far - near), 0, 1);', 'return (far - t) / (far - near);', 'return clamp((far - t) / far, 0, 1);'] },
      ],
      check: `expect(near(depthGray(2, 2, 10), 1), 'at t = near the grey is 1 (white)');
expect(near(depthGray(10, 2, 10), 0), 'at t = far the grey is 0 (black)');
expect(near(depthGray(6, 2, 10), 0.5), 'halfway between near and far is 0.5');
expect(near(depthGray(1, 2, 10), 1) && near(depthGray(30, 2, 10), 0), 'values outside near…far are clamped to 0…1');
expect(depthGray(Infinity, 2, 10) === 0, 'a miss (t = Infinity) is black, not NaN');`,
    },
    { type: 'callout', kind: 'try', title: 'Make it yours', html: `<p>Add your own spheres to the list. Move the camera with <code>makeCamera</code>. Try fog density 0.2 for a foggy morning, or change the fog colour to orange for a dusty sunset. Try <code>near = 4, far = 6</code> in the depth view: everything outside that slab saturates, which is how you debug one particular object.</p>` },

    { type: 'recap', items: [
      'A sphere is |p − C|² = r². Plugging in the ray gives the [[quadratic equation]] t² + 2bt + c = 0 with b = oc·d, c = oc·oc − r².',
      'The [[discriminant]] h = b² − c = r² − (closest distance)². h &lt; 0 miss, h = 0 graze, h &gt; 0 two hits at t = −b − √h and t = −b + √h. All of it assumes |d| = 1.',
      'Use t₁ if it is in front, else t₂ (origin inside), else miss. Return Infinity for a miss so “nearest” is a plain comparison.',
      'Compare with t &gt; 1e-4, not t &gt; 0: rounding would otherwise make rays hit their own surface ([[shadow acne]]).',
      'The sphere [[normal]] is (p − C) / r. Displaying n·0.5 + 0.5 is the universal debug view.',
      'Many objects: the smallest t wins. List order is irrelevant. A [[depth map]] shows t directly.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> the giant-sphere floor is a hack. Lesson 6 adds real infinite planes (with a checkerboard, of course), boxes via the elegant slab method, and one function, <code>intersect(scene, o, d)</code>, that finds the nearest hit among any mix of shapes.</p>` },
  ],
});
}
