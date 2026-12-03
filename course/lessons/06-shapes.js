{
Course.glossary({
  'plane': 'A flat surface that goes on forever in every direction. Described by one point on it and its normal: all points p with (p − point)·normal = 0.',
  'axis-aligned box': 'A box whose edges are parallel to the x, y and z axes, described by two corners: min (smallest x, y, z) and max (largest). Also called an AABB (axis-aligned bounding box).',
  'slab method': 'Ray–box intersection: treat the box as the overlap of three slabs (the space between two parallel planes per axis), find the t-interval the ray spends in each slab, and intersect the intervals.',
  'front face': 'The side of a surface its normal points out of. A ray hits a front face when it travels against the normal (d·n < 0), and a back face when it travels with it (from inside a sphere, or under a floor).',
  'debug view': 'An image that shows an internal quantity (normals, distance, object index) as colour instead of the final lighting. The fastest way to find geometry bugs.',
  'bvh': 'Bounding Volume Hierarchy: a tree of boxes around groups of objects. A ray that misses a box skips everything inside it, so a ray tests about log₂(N) boxes instead of all N objects.',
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

const PLANE_SRC = `function hitPlane(o, d, plane) {
  const denom = dot(d, plane.normal);              // how fast the ray approaches the plane
  if (Math.abs(denom) < 1e-9) return Infinity;     // parallel: never gets closer
  const t = dot(sub(plane.point, o), plane.normal) / denom;
  return t > 1e-4 ? t : Infinity;                  // behind the origin counts as a miss
}

function checker(p) {
  return (Math.floor(p[0]) + Math.floor(p[2])) & 1;   // 0 or 1, also for negative coordinates
}`;

const HITBOX_SRC = `function hitBox(o, d, box) {
  let tNear = -Infinity, tFar = Infinity;
  for (let i = 0; i < 3; i++) {
    if (d[i] === 0) {                               // parallel to this slab: inside it forever, or never
      if (o[i] < box.min[i] || o[i] > box.max[i]) return Infinity;
      continue;
    }
    let t0 = (box.min[i] - o[i]) / d[i];
    let t1 = (box.max[i] - o[i]) / d[i];
    if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
    tNear = Math.max(tNear, t0);                    // the ray is inside the box only when inside all slabs
    tFar = Math.min(tFar, t1);
  }
  if (tNear > tFar) return Infinity;                // the intervals do not overlap
  if (tNear > 1e-4) return tNear;
  if (tFar > 1e-4) return tFar;                     // origin inside the box
  return Infinity;
}`;

const BOXNORMAL_SRC = `function boxNormal(box, p) {
  // the face whose plane p is closest to; its normal points out of the box
  let best = Infinity, n = [0, 1, 0];
  for (let i = 0; i < 3; i++) {
    const lo = Math.abs(p[i] - box.min[i]), hi = Math.abs(p[i] - box.max[i]);
    if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = -1; }
    if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = 1; }
  }
  return n;
}`;

const BOX_SRC = HITBOX_SRC + '\n\n' + BOXNORMAL_SRC;

const INTERSECT_SRC = `function intersect(scene, o, d) {
  let bestT = Infinity, obj = null;
  for (const ob of scene.objects) {
    let t = Infinity;
    if (ob.type === 'sphere') t = hitSphere(o, d, ob);
    else if (ob.type === 'plane') t = hitPlane(o, d, ob);
    else if (ob.type === 'box') t = hitBox(o, d, ob);
    if (t < bestT) { bestT = t; obj = ob; }
  }
  if (!obj) return null;
  const p = add(o, mul(d, bestT));
  let n;
  if (obj.type === 'sphere') n = div(sub(p, obj.center), obj.radius);
  else if (obj.type === 'plane') n = normalize(obj.normal);
  else n = boxNormal(obj, p);
  const front = dot(n, d) < 0;                      // did we hit the outside?
  if (!front) n = mul(n, -1);                       // make n face the ray
  return { t: bestT, p, n, obj, front };
}`;

const SCENE_SRC = `const SCENE = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.85, 0.85, 0.82], color2: [0.25, 0.3, 0.4] } },
  { type: 'sphere', center: [0, 0.9, 0], radius: 0.9, material: { color: [0.9, 0.35, 0.2] } },
  { type: 'sphere', center: [-1.9, 0.55, 0.6], radius: 0.55, material: { color: [0.25, 0.55, 0.9] } },
  { type: 'box', min: [1.0, 0, -0.9], max: [2.2, 1.2, 0.3], material: { color: [0.95, 0.75, 0.25] } },
  { type: 'sphere', center: [1.6, 1.55, -0.3], radius: 0.35, material: { color: [0.35, 0.8, 0.4] } },
] };
const cam = makeCamera([0.3, 1.8, 5.2], [0, 0.7, 0], 45);`;

const n2 = v => !isFinite(v) ? (v > 0 ? '+∞' : '−∞') : (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const vs = a => '(' + a.map(n2).join(', ') + ')';

const W6 = {
  objs: [
    { type: 'plane', y: 0, alb: [0.85, 0.85, 0.82], alb2: [0.25, 0.3, 0.4] },
    { type: 'sphere', c: [0, 0.9, 0], r: 0.9, alb: [0.9, 0.35, 0.2] },
    { type: 'sphere', c: [-1.9, 0.55, 0.6], r: 0.55, alb: [0.25, 0.55, 0.9] },
    { type: 'box', min: [1.0, 0, -0.9], max: [2.2, 1.2, 0.3], alb: [0.95, 0.75, 0.25] },
    { type: 'sphere', c: [1.6, 1.55, -0.3], r: 0.35, alb: [0.35, 0.8, 0.4] },
  ],
  ids: [[0.55, 0.55, 0.6], [0.95, 0.3, 0.45], [0.3, 0.75, 0.95], [0.95, 0.8, 0.2], [0.45, 0.9, 0.4]],
  hit(ob, o, d) {
    if (ob.type === 'plane') { if (Math.abs(d[1]) < 1e-12) return Infinity; const t = (ob.y - o[1]) / d[1]; return t > 1e-4 ? t : Infinity; }
    if (ob.type === 'sphere') {
      const oc = [o[0] - ob.c[0], o[1] - ob.c[1], o[2] - ob.c[2]], b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2], c = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - ob.r * ob.r, h = b * b - c;
      if (h < 0) return Infinity; const s = Math.sqrt(h);
      return -b - s > 1e-4 ? -b - s : (-b + s > 1e-4 ? -b + s : Infinity);
    }
    let tn = -Infinity, tf = Infinity;
    for (let i = 0; i < 3; i++) {
      if (d[i] === 0) { if (o[i] < ob.min[i] || o[i] > ob.max[i]) return Infinity; continue; }
      let a = (ob.min[i] - o[i]) / d[i], b = (ob.max[i] - o[i]) / d[i];
      if (a > b) { const s = a; a = b; b = s; }
      if (a > tn) tn = a; if (b < tf) tf = b;
    }
    if (tn > tf) return Infinity;
    return tn > 1e-4 ? tn : (tf > 1e-4 ? tf : Infinity);
  },
  normal(ob, p) {
    if (ob.type === 'plane') return [0, 1, 0];
    if (ob.type === 'sphere') return [(p[0] - ob.c[0]) / ob.r, (p[1] - ob.c[1]) / ob.r, (p[2] - ob.c[2]) / ob.r];
    let best = Infinity, n = [0, 1, 0];
    for (let i = 0; i < 3; i++) {
      const lo = Math.abs(p[i] - ob.min[i]), hi = Math.abs(p[i] - ob.max[i]);
      if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = -1; }
      if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = 1; }
    }
    return n;
  },
};

Course.lesson({
  id: 'shapes',
  num: 6,
  part: 'Ray tracing',
  title: 'Planes, boxes and a whole scene',
  minutes: 65,
  summary: 'Infinite floors, boxes by the slab method, a checkerboard from one line of code, and intersect(scene, o, d): the function at the heart of every ray tracer.',
  goals: [
    'derive the ray–[[plane]] intersection with one dot product, and handle the parallel case',
    'intersect an [[axis-aligned box]] with the [[slab method]]',
    'paint a checkerboard from a hit position, correctly for negative coordinates',
    'write <code>intersect(scene, o, d)</code> returning the nearest hit with a normal that faces the ray',
    'use [[debug view|debug views]] (normals, depth, object id, albedo) to check geometry',
  ],
  blocks: [
    { type: 'h', text: 'Planes: a floor that never ends' },
    { type: 'text', html: `<p>In lesson 5 the ground was a sphere of radius 1000, a hack. Today it becomes a real [[plane]]: perfectly flat and infinite. You already hit one in lesson 2: the floor y = −1, with <code>t = (−1 − o.y) / d.y</code>. Read that as <b>gap / speed</b>: the vertical gap between the ray’s start and the floor, divided by how much height the ray changes per step.</p>
<p>Play with a side view below. With the box ticked the plane is a flat floor and the readout is exactly the lesson 2 formula. Then untick it and tilt the plane with its violet arrow: the same “gap / speed” still works, it just measures along the tilted direction.</p>` },
    { type: 'widget', title: 'Ray meets plane', caption: 'A side view: the plane is the long line. Drag the ray origin (white), its direction (blue), the plane’s point (violet) and, once the box is unticked, its normal (violet arrow tip). The dashed line is the gap measured along n. Make the ray parallel to the plane, or point it away, and watch t.', setup(el, api) {
      const st = { o: [-3.5, 2], ang: -0.45, q: [1, -1], phi: Math.PI / 2, lock: true };
      let U = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const solve = () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], n = [Math.cos(st.phi), Math.sin(st.phi)];
        const gap = (st.q[0] - st.o[0]) * n[0] + (st.q[1] - st.o[1]) * n[1], denom = d[0] * n[0] + d[1] * n[1];
        const par = Math.abs(denom) < 0.02, t = par ? Infinity : gap / denom;
        return { d, n, gap, denom, par, t, hit: !par && t > 1e-4 };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W / 12, H / 7); X0 = W / 2; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), bad = api.css('--bad');
        const s = solve(), along = [-s.n[1], s.n[0]];
        api.line(g, toS([st.q[0] - along[0] * 30, st.q[1] - along[1] * 30]), toS([st.q[0] + along[0] * 30, st.q[1] + along[1] * 30]), ink, 3);
        api.arrow(g, toS(st.q), toS([st.q[0] + s.n[0] * 1.3, st.q[1] + s.n[1] * 1.3]), vio, 3);
        api.text(g, 'n', toS([st.q[0] + s.n[0] * 1.6, st.q[1] + s.n[1] * 1.6])[0], toS([st.q[0] + s.n[0] * 1.6, st.q[1] + s.n[1] * 1.6])[1], vio, 'center', 14, 700);
        const foot = [st.o[0] + s.n[0] * s.gap, st.o[1] + s.n[1] * s.gap];
        api.line(g, toS(st.o), toS(foot), vio, 1.5, [4, 4]);
        api.text(g, `gap ${s.gap.toFixed(2)}`, (toS(st.o)[0] + toS(foot)[0]) / 2 + 8, (toS(st.o)[1] + toS(foot)[1]) / 2, vio, 'left', 11);
        const P = t => [st.o[0] + s.d[0] * t, st.o[1] + s.d[1] * t];
        api.line(g, toS(st.o), toS(P(-40)), mute, 1.2, [5, 5]);
        if (s.hit) {
          api.line(g, toS(st.o), toS(P(s.t)), ray, 2.5);
          api.line(g, toS(P(s.t)), toS(P(40)), mute, 1, [2, 4]);
          api.circle(g, toS(P(s.t)), 7, null, ok);
          api.text(g, `t = ${s.t.toFixed(2)}`, toS(P(s.t))[0], toS(P(s.t))[1] - 18, ink, 'center', 13, 700);
        } else {
          api.line(g, toS(st.o), toS(P(40)), ray, 2.5);
          if (!s.par && isFinite(s.t)) { api.circle(g, toS(P(s.t)), 5, null, mute); api.text(g, `t = ${s.t.toFixed(2)} (behind)`, toS(P(s.t))[0], toS(P(s.t))[1] - 16, mute, 'center', 12); }
          api.text(g, s.par ? 'parallel: d·n ≈ 0, never arrives' : 'plane is behind the ray', W / 2, 16, bad, 'center', 13, 700);
        }
        api.knob(g, toS(st.o), ink);
        api.knob(g, toS(P(1.3)), nrm);
        api.knob(g, toS(st.q), vio);
        api.knob(g, toS([st.q[0] + s.n[0] * 1.3, st.q[1] + s.n[1] * 1.3]), vio);
      }, { height: 300 });
      api.drag(f, () => {
        const s = solve(), a = toS(st.o), b = toS([st.o[0] + s.d[0] * 1.3, st.o[1] + s.d[1] * 1.3]), q = toS(st.q), nt = toS([st.q[0] + s.n[0] * 1.3, st.q[1] + s.n[1] * 1.3]);
        return [
          { x: a[0], y: a[1], set(x, y) { st.o = toW(x, y); upd(); } },
          { x: b[0], y: b[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.1) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
          { x: q[0], y: q[1], set(x, y) { st.q = toW(x, y); upd(); } },
          { x: nt[0], y: nt[1], set(x, y) { if (st.lock) return; const w = toW(x, y); if (Math.hypot(w[0] - st.q[0], w[1] - st.q[1]) > 0.1) st.phi = Math.atan2(w[1] - st.q[1], w[0] - st.q[0]); upd(); } },
        ];
      }, { radius: 22 });
      const c = api.controls(el);
      c.check({ label: 'flat floor: n = (0, 1)', value: true, onChange: v => { st.lock = v; if (v) st.phi = Math.PI / 2; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const s = solve();
        if (st.lock) {
          r.innerHTML = `gap = q.y − o.y = ${n2(st.q[1])} − ${n2(st.o[1])} = <b>${s.gap.toFixed(2)}</b> &nbsp; speed = d.y = <b>${s.denom.toFixed(3)}</b><br>`
            + (s.par ? 't = gap / speed = division by ≈ 0: <b>parallel, return Infinity</b>'
              : `t = gap / speed = ${s.gap.toFixed(2)} / ${s.denom.toFixed(3)} = <b>${s.t.toFixed(2)}</b> ${s.t > 1e-4 ? '→ hit' : '→ negative: behind the origin, return Infinity'}`)
            + '<br>the lesson 2 floor formula, with the floor at height q.y';
          return;
        }
        r.innerHTML = `n = (${n2(s.n[0])}, ${n2(s.n[1])}) &nbsp; gap (q − o)·n = (${n2(st.q[0] - st.o[0])})·${n2(s.n[0])} + (${n2(st.q[1] - st.o[1])})·${n2(s.n[1])} = <b>${s.gap.toFixed(2)}</b><br>`
          + `closing speed d·n = ${n2(s.d[0])}·${n2(s.n[0])} + ${n2(s.d[1])}·${n2(s.n[1])} = <b>${s.denom.toFixed(3)}</b><br>`
          + (s.par ? 't = gap / speed = division by ≈ 0: <b>parallel, return Infinity</b>'
            : `t = ${s.gap.toFixed(2)} / ${s.denom.toFixed(3)} = <b>${s.t.toFixed(2)}</b> ${s.t > 1e-4 ? '→ hit' : '→ negative: behind the origin, return Infinity'}`)
          + `<br>${s.denom < 0 ? 'd·n &lt; 0: the ray hits the side n points out of (front face)' : 'd·n &gt; 0: the ray comes from behind the plane (back face)'}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>With the box unticked, the readout replaced “q.y − o.y” by a dot product with n and “d.y” by d·n. That is all the general formula does: the dot product with a unit vector measures how far something reaches <i>along</i> that vector (lesson 3). For the flat floor n = (0, 1, 0), and the dot product just picks out y.</p>
<figure class="tfig" data-fig="plane-perp"><svg viewBox="6 20 210 120" role="img" aria-label="A tilted plane seen edge-on with point q and normal n: the arrow from q to a point p on the plane is perpendicular to n; the arrow to a point p-prime off the plane reaches along n.">
<line x1="16.87" y1="124.24" x2="205.23" y2="73.77" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M77.73 107.93L75.66 100.2L67.93 102.27" fill="none" stroke="var(--ink)" stroke-width="1"/>
<line x1="145.29" y1="43.24" x2="156.93" y2="86.71" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<line x1="70" y1="110" x2="56.54" y2="59.77" stroke="var(--nrm)" stroke-width="2"/>
<path d="M54.47 52.04L60.41 58.74L52.68 60.81Z" fill="var(--nrm)"/>
<line x1="70" y1="110" x2="168.52" y2="83.6" stroke="var(--ok)" stroke-width="2"/>
<path d="M176.25 81.53L169.56 87.46L167.49 79.74Z" fill="var(--ok)"/>
<line x1="70" y1="110" x2="139.3" y2="48.55" stroke="var(--bad)" stroke-width="2"/>
<path d="M145.29 43.24L141.95 51.54L136.65 45.55Z" fill="var(--bad)"/>
<circle cx="70" cy="110" r="3.5" fill="var(--ink)"/>
<text class="strong" x="70" y="128" text-anchor="middle">q</text>
<text x="46" y="52" text-anchor="end">n</text>
<text x="182" y="99">p</text>
<text x="151" y="38">p′</text>
</svg><figcaption>The plane seen edge-on. The green arrow from q to p lies in the plane, at a right angle to the normal n: (p − q) · n = 0. The red arrow to p′, off the plane, also reaches along n (dashed), so its dot product with n is not 0.</figcaption></figure>
<p>Now the formula. Describe the plane by any point q on it and its normal n. A point p lies on the plane when the arrow from q to p runs <i>along</i> the plane, which means it is perpendicular to n <span class="nw">(see <button type="button" class="figref" data-fig="plane-perp">the figure</button>):</span></p>` },
    { type: 'math', formula: `(p − <span class="hb">q</span>) · <span class="hv">n</span> = 0`, legend: [
      ['q', 'any one point on the plane (for a floor: (0, 0, 0))'],
      ['n', 'the plane’s normal (for a floor: (0, 1, 0), straight up)'],
      ['· = 0', 'dot product zero means perpendicular: p − q has no component along n'],
    ], caption: 'For the floor this reduces to p.y = 0, as it should.' },
    { type: 'steps', title: 'Solving for t', items: [
      { title: 'Substitute the ray', html: '<p><code>(o + t·d − q) · n = 0</code>. One unknown, t.</p>' },
      { title: 'Split the dot product', html: '<p>The dot product distributes over addition: <code>(o − q)·n + t·(d·n) = 0</code>.</p>' },
      { title: 'Solve', html: '<p><code>t = (q − o)·n / (d·n)</code>. Linear, not quadratic: a plane is hit at most once.</p>' },
      { title: 'Read it as gap / speed', html: '<p>(q − o)·n is how far the origin is from the plane, measured along the normal (signed). d·n is how much of each unit step along the ray goes toward the plane. Gap divided by closing speed = time to arrive. That is t, exactly what the widget computed. (For a ray coming from the side n points to, both numbers are negative, as in the widget, and the two minus signs cancel.)</p>' },
      { title: 'The two failure cases', html: '<p><b>d·n = 0</b>: the ray runs parallel to the plane and never gets closer. Return Infinity (dividing would give ±Infinity or NaN). <b>t ≤ 1e-4</b> (the [[epsilon]] of lesson 5): the plane is behind the ray, or the ray starts on it. Also Infinity.</p>' },
    ] },
    { type: 'math', formula: `t = <span class="hl">(q − o) · n</span>  /  <span class="hb">(d · n)</span>`, legend: [
      ['(q − o)·n', 'the signed gap between origin and plane, measured along n'],
      ['d·n', 'the closing speed: how much the ray moves along n per unit of t. Zero = parallel'],
      ['t', 'distance along the ray to the hit (keep only t &gt; 1e-4)'],
    ] },
    { type: 'callout', kind: 'intuition', title: 'Planes are two-sided', html: `<p>Notice that the formula does not care which way n points. Flip n and both gap and speed flip sign: same t. A ray from under the floor hits it just as well. Which side was hit matters for shading (and for glass), so <code>intersect</code> will tell us; <code>hitPlane</code> only answers “where”.</p>` },

    { type: 'h', text: 'A checkerboard in one line' },
    { type: 'text', html: `<p>A flat grey floor gives no sense of depth. A checkerboard does: the shrinking squares show perspective at a glance, which is why every ray-tracing demo since 1980 has one. You built one in lesson 2: <code>Math.floor</code> turns a coordinate into the index of the unit tile it is in, you add the indices for x and z, and even/odd picks the colour.</p>
<p>This time we want a function <code>checker(p)</code> that <i>returns</i> 0 or 1, so it can be used as <code>checker(p) ? a : b</code>. Drag the probe below, especially into the negative quarter (left and up), and compare the two ways of getting “even or odd”. The readout writes <code>Math.floor(x)</code> the way maths does, as ⌊x⌋.</p>` },
    { type: 'widget', title: 'The floor from above', caption: 'Drag the probe over the floor (viewed from above, x to the right, z down). The readout shows the computation. Tick “use % 2” to see the classic bug: in JavaScript, C and Java, −1 % 2 is −1, not 1, so every tile with a negative odd sum gets a third, wrong value (red).', setup(el, api) {
      const st = { p: [-0.6, 1.3], s: 1, mod: false };
      let U = 30, X0 = 0, Y0 = 0;
      const tileOf = (x, z) => { const k = Math.floor(x / st.s) + Math.floor(z / st.s); return st.mod ? k % 2 : k & 1; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W, H) / 8.4; X0 = W / 2; Y0 = H / 2;
        const ink = api.css('--ink'), ray = api.css('--ray'), bad = api.css('--bad'), panel = api.css('--panel'), mute = api.css('--mute');
        const ext = Math.ceil(W / 2 / U) + 1, step = U * st.s / 4 > 2 ? 1 : 2;
        for (let i = -ext * 4; i < ext * 4; i += step) for (let j = -18; j < 18; j += step) {
          const x = i * 0.25, z = j * 0.25, k = tileOf(x + 0.01, z + 0.01);
          g.fillStyle = k === 1 ? ink : (k === 0 ? panel : bad);
          g.globalAlpha = k === 1 ? 0.22 : (k === 0 ? 1 : 0.55);
          g.fillRect(X0 + x * U, Y0 + z * U, U * 0.25 * step + 0.5, U * 0.25 * step + 0.5);
          g.globalAlpha = 1;
        }
        api.line(g, [0, Y0], [W, Y0], mute, 1.5);
        api.line(g, [X0, 0], [X0, H], mute, 1.5);
        api.text(g, 'x = 0', X0 + 4, 12, mute, 'left', 11);
        api.text(g, 'z = 0', 6, Y0 - 10, mute, 'left', 11);
        for (let k = -4; k <= 4; k++) if (k) { api.text(g, String(k), X0 + k * U, Y0 + 10, mute, 'center', 10); }
        const P = [X0 + st.p[0] * U, Y0 + st.p[1] * U];
        api.circle(g, P, 9, ink, ray, 2.5);
      }, { height: 300 });
      api.drag(f, () => [{ x: X0 + st.p[0] * U, y: Y0 + st.p[1] * U, set(x, y) { st.p = [(x - X0) / U, (y - Y0) / U]; upd(); } }], { onEmpty: (x, y) => { st.p = [(x - X0) / U, (y - Y0) / U]; upd(); } });
      const c = api.controls(el);
      c.slider({ label: 'tile size', min: 0.5, max: 2, step: 0.25, value: st.s, onInput: v => { st.s = v; f.redraw(); upd(); } });
      c.check({ label: 'use % 2 instead of &amp; 1', value: false, onChange: v => { st.mod = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const x = st.p[0] / st.s, z = st.p[1] / st.s, fx = Math.floor(x), fz = Math.floor(z), k = fx + fz, a = k & 1, m = k % 2;
        r.innerHTML = `p.x = ${st.p[0].toFixed(2)}, p.z = ${st.p[1].toFixed(2)} &nbsp; ⌊p.x / ${st.s}⌋ = ${fx}, ⌊p.z / ${st.s}⌋ = ${fz} &nbsp; sum = ${k}<br>`
          + `sum &amp; 1 = <b>${a}</b> &nbsp; sum % 2 = <b>${m}</b>${m < 0 ? ' &nbsp;← negative: neither colour!' : ''}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Two details make the pattern survive negative coordinates.</p>
<p><b>Round down, not toward zero.</b> <code>Math.floor</code> gives the nearest whole number <i>below</i> x: ⌊0.6⌋ = 0, but ⌊−0.6⌋ = −1. Cutting off the decimals instead (<code>Math.trunc</code>) turns both into 0: the tiles on the two sides of an axis would get the same index and merge into one double-width stripe.</p>
<p><b>Even or odd, as 0 or 1.</b> In lesson 2 the test was <code>sum % 2 === 0</code>, which is correct: −1 is not 0, so it counts as odd. The trouble starts when you return <code>sum % 2</code> itself: in JavaScript the remainder keeps the sign of the sum, so for negative odd sums it is −1, a third value, and a test like <code>checker(p) === 1</code> fails on those tiles. The operator <code>&amp;</code> (bitwise AND) compares two whole numbers one binary digit at a time and keeps a 1 only where both have a 1. An odd number ends in the binary digit 1 and an even one in 0 (5 is 101, 4 is 100), for negative numbers too, so <code>sum &amp; 1</code> keeps just that last digit: always 0 or 1.</p>` },
    { type: 'math', formula: `tile = ( ⌊p.x⌋ + ⌊p.z⌋ ) <span class="hl">&amp; 1</span>          → 0 or 1`, legend: [
      ['⌊x⌋', 'floor, in code <code>Math.floor(x)</code>: the largest whole number ≤ x. ⌊2.7⌋ = 2, ⌊−0.3⌋ = −1 (not 0!)'],
      ['p.x, p.z', 'the hit point’s horizontal coordinates; p.y is 0 on the floor'],
      ['&amp; 1', 'bitwise AND with 1: keeps the last binary digit, which is 1 for odd numbers and 0 for even ones. 4 &amp; 1 = 0, 5 &amp; 1 = 1, and also −1 &amp; 1 = 1'],
    ], caption: 'For bigger or smaller tiles, divide p.x and p.z by the tile size first.' },
    { type: 'code', id: 'floor', title: 'An infinite checkerboard', canvas: [320, 180], prelude: CAMERA_SRC,
      task: `<p>Write <code>hitPlane(o, d, plane)</code> with <code>plane = { point, normal }</code>: the t from the formula above, or <code>Infinity</code> when the ray is parallel (|d·n| &lt; 1e-9) or the hit is not in front (t ≤ 1e-4).</p>
<p>Then write <code>checker(p)</code> returning 0 or 1 for unit tiles, correct for negative coordinates. The render fades the floor into the sky with distance, like haze.</p>`,
      starter: `function hitPlane(o, d, plane) {
  // TODO: denom = d . n; parallel -> Infinity
  // TODO: t = (point - o) . n / denom; only t > 1e-4 counts
  return Infinity;
}

function checker(p) {
  // TODO: (floor(x) + floor(z)) & 1
  return 0;
}

const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([0, 1.5, 4], [0, 0.5, 0], 50);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitPlane(o, d, FLOOR);
  if (t === Infinity) return sky(d);
  const p = add(o, mul(d, t));
  const tile = checker(p) ? [0.9, 0.88, 0.82] : [0.18, 0.22, 0.32];
  return mix(tile, sky(d), 1 - Math.exp(-0.04 * t));
}, { gamma: true });`,
      solution: PLANE_SRC + `

const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([0, 1.5, 4], [0, 0.5, 0], 50);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const t = hitPlane(o, d, FLOOR);
  if (t === Infinity) return sky(d);
  const p = add(o, mul(d, t));
  const tile = checker(p) ? [0.9, 0.88, 0.82] : [0.18, 0.22, 0.32];
  return mix(tile, sky(d), 1 - Math.exp(-0.04 * t));
}, { gamma: true });`,
      hints: [
        '<code>const denom = dot(d, plane.normal); if (Math.abs(denom) &lt; 1e-9) return Infinity;</code>',
        '<code>const t = dot(sub(plane.point, o), plane.normal) / denom; return t &gt; 1e-4 ? t : Infinity;</code>',
        'For the checker: <code>return (Math.floor(p[0]) + Math.floor(p[2])) &amp; 1;</code> Using <code>% 2</code> gives −1 for negative odd sums.',
      ],
      slots: [
        { find: `  // TODO: denom = d . n; parallel -> Infinity`, options: [
          'const denom = dot(d, plane.normal);\nif (Math.abs(denom) < 1e-9) return Infinity;',
          'const denom = dot(d, plane.normal);\nif (denom < 1e-9) return Infinity;',
          'const denom = dot(d, plane.normal);\nif (Math.abs(denom) > 1e-9) return Infinity;',
          'const denom = dot(sub(plane.point, o), plane.normal);\nif (Math.abs(denom) < 1e-9) return Infinity;',
        ] },
        { find: `  // TODO: t = (point - o) . n / denom; only t > 1e-4 counts
  return Infinity;`, options: [
          'const t = dot(sub(plane.point, o), plane.normal) / denom;\nreturn t > 1e-4 ? t : Infinity;',
          'const t = dot(sub(o, plane.point), plane.normal) / denom;\nreturn t > 1e-4 ? t : Infinity;',
          'const t = Math.abs(dot(sub(plane.point, o), plane.normal) / denom);\nreturn t > 1e-4 ? t : Infinity;',
          'const t = dot(sub(plane.point, o), d) / denom;\nreturn t > 1e-4 ? t : Infinity;',
        ] },
        { find: `  // TODO: (floor(x) + floor(z)) & 1
  return 0;`, options: ['return (Math.floor(p[0]) + Math.floor(p[2])) & 1;', 'return (Math.floor(p[0]) + Math.floor(p[2])) % 2;', 'return (Math.floor(p[0]) + Math.floor(p[1])) & 1;', 'return Math.floor(p[0] + p[2]) & 1;'] },
      ],
      check: `const F = { point: [0, 0, 0], normal: [0, 1, 0] };
expect(near(hitPlane([0, 1, 0], [0, -1, 0], F), 1), 'a ray 1 unit above the floor pointing straight down hits at t = 1');
expect(near(hitPlane([0, 1, 0], normalize([1, -1, 0]), F), Math.SQRT2), 'the same ray at 45° hits at t = √2 ≈ 1.414');
expect(hitPlane([0, 1, 0], [1, 0, 0], F) === Infinity, 'a ray parallel to the floor never hits it: Infinity (not NaN, not a huge number)');
expect(hitPlane([0, 1, 0], [0, 1, 0], F) === Infinity, 'a ray pointing away from the floor misses it');
expect(near(hitPlane([0, -2, 0], [0, 1, 0], F), 2), 'planes are two-sided: a ray from below hits at t = 2');
expect(near(hitPlane([0, 0, 0], [0, 0, -1], { point: [0, 0, -3], normal: [0, 0, 1] }), 3), 'a wall at z = −3 is hit at t = 3');
expect(checker([0.5, 0, 0.5]) === 0 && checker([1.5, 0, 0.5]) === 1, 'neighbouring tiles alternate 0, 1');
expect(checker([-0.5, 0, 0.5]) === 1 && checker([-0.5, 0, -0.5]) === 0, 'negative coordinates work: x = −0.5, z = 0.5 gives 1 and x = −0.5, z = −0.5 gives 0 (use the bitwise AND with 1, not % 2)');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Why the horizon shimmers', html: `<p>Far away, one pixel covers many tiles, but we sample it with a single ray through its centre, so we pick a tile colour almost at random: the horizon turns into a noisy moiré pattern. This is <i>aliasing</i>, the same thing that makes wheels spin backwards in films. The cure is to average several rays per pixel at random positions inside it, which the path tracer does anyway. The haze in this exercise just hides the problem.</p>` },
    { type: 'callout', kind: 'history', title: 'Whitted’s checkerboard', html: `<p>Turner Whitted’s 1980 paper that launched recursive ray tracing shows a glass sphere and a mirror sphere floating over a red and yellow checkerboard. The checkerboard was not decoration: reflections and refractions of a regular pattern make the bending and mirroring of light visible at a glance. You will rebuild that image in lesson 9.</p>` },

    { type: 'h', text: 'Boxes: the slab method' },
    { type: 'text', html: `<p>An [[axis-aligned box]] is described by two corners, <code>min</code> and <code>max</code>. It could be built from six rectangles, but there is a far more elegant way to think about it, due to Kay and Kajiya (1986). It rests on one small question, so let us start there, on a number line.</p>
<p>Two time windows: “the shop is open from 2 to 5” and “I am free from 6 to 9”. When can I go shopping? Only when both are true at once. Drag the ends of the two windows below.</p>` },
    { type: 'widget', title: 'Two windows on a line', caption: 'Drag the four ends. The green bar is the time when both windows are open at once. It starts at the later of the two starts and ends at the earlier of the two ends; if that start comes after that end, there is no overlap.', setup(el, api) {
      const st = { A: [2, 5], B: [6, 9] };
      const LO = -2, HI = 12;
      let M = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), bad = api.css('--bad');
        const L = 56, R = W - 20, X = v => L + (v - LO) / (HI - LO) * (R - L);
        const ya = H * 0.22, yb = H * 0.45, yc = H * 0.68, ax = H * 0.86;
        M = { X, ya, yb, L, R };
        for (let k = LO; k <= HI; k++) { api.line(g, [X(k), ya - 14], [X(k), ax], line, 1); if (k % 2 === 0) api.text(g, String(k), X(k), ax + 10, mute, 'center', 10); }
        api.line(g, [L, ax], [R, ax], mute, 1);
        const s = Math.max(st.A[0], st.B[0]), e = Math.min(st.A[1], st.B[1]);
        api.line(g, [X(s), ya - 18], [X(s), yc + 12], ink, 1, [3, 3]);
        api.line(g, [X(e), ya - 18], [X(e), yc + 12], ink, 1, [3, 3]);
        api.text(g, 'A', 14, ya, ray, 'left', 13, 800);
        api.text(g, 'B', 14, yb, nrm, 'left', 13, 800);
        api.text(g, 'both', 14, yc, ok, 'left', 12, 800);
        api.line(g, [X(st.A[0]), ya], [X(st.A[1]), ya], ray, 8);
        api.line(g, [X(st.B[0]), yb], [X(st.B[1]), yb], nrm, 8);
        if (s <= e) api.line(g, [X(s), yc], [X(e), yc], ok, 8);
        else api.text(g, 'no overlap', (X(s) + X(e)) / 2, yc, bad, 'center', 13, 700);
        for (const v of st.A) api.knob(g, [X(v), ya], ray);
        for (const v of st.B) api.knob(g, [X(v), yb], nrm);
      }, { height: 220 });
      const setEnd = (iv, k, x) => { const v = Math.round((LO + (x - M.L) / (M.R - M.L) * (HI - LO)) * 2) / 2; iv[k] = Math.max(LO, Math.min(HI, v)); if (iv[0] > iv[1]) { const t = iv[0]; iv[0] = iv[1]; iv[1] = t; } upd(); };
      api.drag(f, () => M ? [
        ...[0, 1].map(k => ({ x: M.X(st.A[k]), y: M.ya, set(x) { setEnd(st.A, k, x); } })),
        ...[0, 1].map(k => ({ x: M.X(st.B[k]), y: M.yb, set(x) { setEnd(st.B, k, x); } })),
      ] : [], { radius: 18 });
      const r = api.readout(el);
      function upd() {
        const s = Math.max(st.A[0], st.B[0]), e = Math.min(st.A[1], st.B[1]);
        r.innerHTML = `A = [${st.A[0]}, ${st.A[1]}] &nbsp; B = [${st.B[0]}, ${st.B[1]}]<br>`
          + `start = max(${st.A[0]}, ${st.B[0]}) = <b>${s}</b> &nbsp; end = min(${st.A[1]}, ${st.B[1]}) = <b>${e}</b> → ${s <= e ? `<b>overlap [${s}, ${e}]</b>` : `start &gt; end: <b>no overlap</b>`}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Hold on to that: <b>later start, earlier end</b>. Now the box. Look at one axis only. The points with min.x ≤ x ≤ max.x form a <b>slab</b>: the infinite band between two parallel planes. The box is exactly the region that lies inside the x-slab <i>and</i> the y-slab <i>and</i> the z-slab.</p>
<p>A ray travels through each slab during a window of t: it enters at one face plane and leaves at the other. The ray is inside the box only while it is inside all slabs at once: the overlap of the windows, exactly the warm-up above. Build it up in 2D below, one slab at a time.</p>` },
    { type: 'widget', title: 'Slabs in 2D', caption: 'Drag the box corners (violet), the ray origin (white) and direction (blue). Orange band: the x-slab and the part of the ray inside it. Blue band: the y-slab. The ray is in the box only where both overlap (green). Bottom: the same windows on the t axis. Use “show” to add them one at a time.', setup(el, api) {
      const st = { a: [0.5, -1.2], b: [3.2, 1.0], o: [-3.6, -2.2], ang: 0.42, show: 'x' };
      let U = 30, X0 = 0, Y0 = 0, TH = 200;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const solve = () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], mn = [Math.min(st.a[0], st.b[0]), Math.min(st.a[1], st.b[1])], mx = [Math.max(st.a[0], st.b[0]), Math.max(st.a[1], st.b[1])];
        const iv = [0, 1].map(i => {
          if (Math.abs(d[i]) < 1e-9) return (st.o[i] < mn[i] || st.o[i] > mx[i]) ? [Infinity, -Infinity] : [-Infinity, Infinity];
          let t0 = (mn[i] - st.o[i]) / d[i], t1 = (mx[i] - st.o[i]) / d[i];
          if (t0 > t1) { const s = t0; t0 = t1; t1 = s; }
          return [t0, t1];
        });
        const tNear = Math.max(iv[0][0], iv[1][0]), tFar = Math.min(iv[0][1], iv[1][1]);
        let kind, t = Infinity;
        if (tNear > tFar) kind = 'miss'; else if (tNear > 1e-4) { kind = 'hit'; t = tNear; } else if (tFar > 1e-4) { kind = 'inside'; t = tFar; } else kind = 'behind';
        return { d, mn, mx, iv, tNear, tFar, kind, t };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        TH = H * 0.7; U = Math.min(W / 12, TH / 6.6); X0 = W / 2; Y0 = TH / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), line = api.css('--line');
        const s = solve();
        g.save(); g.beginPath(); g.rect(0, 0, W, TH); g.clip();
        const A = toS(s.mn), B = toS(s.mx);
        const showY = st.show !== 'x', showBoth = st.show === 'all';
        g.globalAlpha = 0.1; g.fillStyle = ray; g.fillRect(A[0], 0, B[0] - A[0], TH); if (showY) { g.fillStyle = nrm; g.fillRect(0, B[1], W, A[1] - B[1]); } g.globalAlpha = 1;
        api.line(g, [A[0], 0], [A[0], TH], ray, 1, [4, 4]); api.line(g, [B[0], 0], [B[0], TH], ray, 1, [4, 4]);
        if (showY) { api.line(g, [0, A[1]], [W, A[1]], nrm, 1, [4, 4]); api.line(g, [0, B[1]], [W, B[1]], nrm, 1, [4, 4]); }
        g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(A[0], B[1], B[0] - A[0], A[1] - B[1]);
        const P = t => [st.o[0] + s.d[0] * Math.max(-40, Math.min(40, t)), st.o[1] + s.d[1] * Math.max(-40, Math.min(40, t))];
        const nrmv = [s.d[1] * 5, -s.d[0] * 5];
        api.line(g, toS(st.o), toS(P(-40)), mute, 1, [5, 5]);
        api.line(g, toS(st.o), toS(P(40)), mute, 1.5);
        const seg = (iv, col, off) => { if (iv[0] > iv[1]) return; const a = toS(P(iv[0])), b = toS(P(iv[1])); api.line(g, [a[0] + nrmv[0] * off, a[1] - nrmv[1] * off], [b[0] + nrmv[0] * off, b[1] - nrmv[1] * off], col, 3); };
        seg(s.iv[0], ray, 1); if (showY) seg(s.iv[1], nrm, -1);
        if (showBoth && s.tNear <= s.tFar) seg([s.tNear, s.tFar], ok, 0);
        if (showBoth && s.t < Infinity) api.circle(g, toS(P(s.t)), 7, null, ok);
        g.restore();
        api.knob(g, toS(st.o), ink); api.knob(g, toS(P(1.2)), nrm); api.knob(g, toS(st.a), vio); api.knob(g, toS(st.b), vio);
        const by = TH + 10, bh = H - by - 8, tMin = -3, tMax = 12;
        const TX = t => 40 + (Math.max(tMin, Math.min(tMax, t)) - tMin) / (tMax - tMin) * (W - 60);
        api.line(g, [TX(tMin), by + bh - 4], [TX(tMax), by + bh - 4], mute, 1);
        for (let k = tMin; k <= tMax; k += 3) api.text(g, String(k), TX(k), by + bh - 12, mute, 'center', 10);
        api.line(g, [TX(0), by], [TX(0), by + bh - 4], line, 1);
        const row = (iv, col, y, lab) => { api.text(g, lab, 6, y, col, 'left', 11, 700); if (iv[0] <= iv[1]) api.line(g, [TX(iv[0]), y], [TX(iv[1]), y], col, 6); };
        row(s.iv[0], ray, by + 6, 'x'); if (showY) row(s.iv[1], nrm, by + 20, 'y'); if (showBoth) row([s.tNear, s.tFar], ok, by + 34, 'both');
      }, { height: 380 });
      api.drag(f, () => {
        const s = solve(), o = toS(st.o), tip = toS([st.o[0] + s.d[0] * 1.2, st.o[1] + s.d[1] * 1.2]), a = toS(st.a), b = toS(st.b);
        const clampY = (x, y) => toW(x, Math.min(y, TH - 4));
        return [
          { x: o[0], y: o[1], set(x, y) { st.o = clampY(x, y); upd(); } },
          { x: tip[0], y: tip[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.1) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
          { x: a[0], y: a[1], set(x, y) { st.a = clampY(x, y); upd(); } },
          { x: b[0], y: b[1], set(x, y) { st.b = clampY(x, y); upd(); } },
        ];
      }, { radius: 22 });
      const cc = api.controls(el);
      cc.select({ label: 'show', options: [['x', '1. the x-slab'], ['y', '2. + the y-slab'], ['all', '3. + the overlap']], value: st.show, onChange: v => { st.show = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const s = solve();
        const slab = (i, nm) => {
          if (Math.abs(s.d[i]) < 1e-9) return `${nm}-slab: the ray runs parallel to it → ${s.iv[i][0] < s.iv[i][1] ? 'inside forever' : 'never inside'}`;
          const a = (s.mn[i] - st.o[i]) / s.d[i], b = (s.mx[i] - st.o[i]) / s.d[i];
          return `${nm}-slab: (min.${nm} − o.${nm}) / d.${nm} = (${n2(s.mn[i])} − ${n2(st.o[i])}) / ${n2(s.d[i])} = ${n2(a)}, (max.${nm} − o.${nm}) / d.${nm} = ${n2(b)}${a > b ? ' → swap' : ''} → t ∈ <b>[${n2(s.iv[i][0])}, ${n2(s.iv[i][1])}]</b>`;
        };
        let html = slab(0, 'x');
        if (st.show !== 'x') html += '<br>' + slab(1, 'y');
        if (st.show === 'all') {
          const verdict = { miss: 'tNear &gt; tFar: the windows do not overlap → <b>miss</b>', hit: `<b>hit at tNear = ${n2(s.tNear)}</b>`, inside: `tNear &lt; 0 &lt; tFar: origin inside → <b>hit at tFar = ${n2(s.tFar)}</b>`, behind: 'tFar &lt; 0: the box is behind → <b>miss</b>' }[s.kind];
          html += `<br>tNear = max(${n2(s.iv[0][0])}, ${n2(s.iv[1][0])}) = <b>${n2(s.tNear)}</b> &nbsp; tFar = min(${n2(s.iv[0][1])}, ${n2(s.iv[1][1])}) = <b>${n2(s.tFar)}</b><br>${verdict}`;
        }
        r.innerHTML = html;
      }
      upd();
    } },
    { type: 'text', html: `<p>Each window came from two divisions: when does o.x + t·d.x reach min.x, and when does it reach max.x. That is the plane formula from the start of this lesson, made trivial because the planes are axis-aligned. Step by step, in 3D:</p>` },
    { type: 'steps', title: 'The slab method, step by step', items: [
      { title: 'One axis', html: '<p>For axis x, the ray’s x coordinate is o.x + t·d.x. It equals min.x at <code>t₀ = (min.x − o.x) / d.x</code> and max.x at <code>t₁ = (max.x − o.x) / d.x</code>.</p>' },
      { title: 'Order them', html: '<p>If d.x is negative the ray meets max.x first, so t₀ &gt; t₁. Swap them: now the ray is inside the x-slab exactly for t in [t₀, t₁].</p>' },
      { title: 'All three axes', html: '<p>Do the same for y and z. You get three windows.</p>' },
      { title: 'Overlap the windows', html: '<p>The ray is in the box when it is in all slabs: from the <b>latest entry</b> to the <b>earliest exit</b>. <code>tNear = max(t₀ₓ, t₀ᵧ, t₀𝓏)</code>, <code>tFar = min(t₁ₓ, t₁ᵧ, t₁𝓏)</code>.</p>' },
      { title: 'Decide', html: '<p>tNear &gt; tFar: the windows do not overlap, a miss. Otherwise the ray enters at tNear and leaves at tFar, and we pick exactly like the sphere: tNear if it is in front, else tFar (origin inside), else miss (box behind).</p>' },
      { title: 'Parallel rays', html: '<p>If d.x = 0 the ray never crosses the x planes: it is inside the slab forever (if min.x ≤ o.x ≤ max.x) or never (otherwise). Handle it explicitly; dividing by zero can produce NaN when o.x is exactly on a face.</p>' },
    ] },
    { type: 'math', formula: `t₀ᵢ, t₁ᵢ = sort( (min[i] − o[i]) / d[i],  (max[i] − o[i]) / d[i] )     for i = x, y, z

<span class="hl">tNear</span> = max(t₀ₓ, t₀ᵧ, t₀𝓏)        <span class="hb">tFar</span> = min(t₁ₓ, t₁ᵧ, t₁𝓏)

hit  if  tNear ≤ tFar  and  tFar &gt; ε`, legend: [
      ['min, max', 'the box’s two opposite corners'],
      ['t₀ᵢ, t₁ᵢ', 'when the ray enters and leaves the slab of axis i: the two divisions, smaller one first (that is the “sort”)'],
      ['tNear', 'the last slab entry: only then is the ray inside all three'],
      ['tFar', 'the first slab exit: from then on the ray is outside at least one'],
      ['ε', 'the [[epsilon]] of lesson 5, 1e-4: the box must not lie entirely behind the ray’s start'],
    ] },
    { type: 'quiz', q: 'A 2D ray is inside the x-slab for t ∈ [2, 5] and inside the y-slab for t ∈ [6, 9]. What happens?', options: [
      { text: 'It hits the box at t = 2', why: 'At t = 2 the ray is inside the x-slab but not yet inside the y-slab: it is beside the box, not in it.' },
      { text: 'It hits at t = 6', why: 'By t = 6 the ray has already left the x-slab (at t = 5).' },
      'It misses: tNear = 6 &gt; tFar = 5',
      { text: 'It starts inside the box', why: 'Starting inside would mean t = 0 is in both intervals.' },
    ], answer: 2, explain: 'The ray leaves the x-slab before it enters the y-slab, so it is never inside both at once. tNear = max(2, 6) = 6, tFar = min(5, 9) = 5, and tNear &gt; tFar is the miss condition. It is the shop-and-free-time warm-up with the same numbers. In the widget, this is the ray passing by a corner.' },
    { type: 'text', html: `<p>The signature used from now on:</p>
<ul><li><code>hitBox(o, d, box)</code> with <code>box = { min, max }</code> → nearest t &gt; 1e-4, or Infinity.</li></ul>` },
    { type: 'code', id: 'box', title: 'hitBox', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + PLANE_SRC,
      task: `<p>Implement <code>hitBox(o, d, box)</code> with the slab method. The starter begins with <code>tNear = -Infinity</code> and <code>tFar = Infinity</code>: a window that is open forever, which each slab then narrows. Treat <code>d[i] === 0</code> explicitly: return Infinity if <code>o[i]</code> is outside [min[i], max[i]], else skip that axis.</p>
<p>The render shows the box as a flat orange silhouette on the checker floor. It gets its faces in the next exercise.</p>`,
      starter: `function hitBox(o, d, box) {
  let tNear = -Infinity, tFar = Infinity;
  for (let i = 0; i < 3; i++) {
    // TODO: parallel case (d[i] === 0)
    // TODO: t0, t1 for this slab; swap if t0 > t1; tighten tNear and tFar
  }
  // TODO: miss if tNear > tFar; then tNear if > 1e-4, else tFar if > 1e-4, else Infinity
  return Infinity;
}

const BOX = { min: [-0.8, 0, -0.8], max: [0.8, 1.2, 0.8] };
const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([2.6, 2.4, 3.6], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const tb = hitBox(o, d, BOX), tf = hitPlane(o, d, FLOOR);
  if (tb < tf) return [0.95, 0.6, 0.2];
  if (tf < Infinity) return mix(checker(add(o, mul(d, tf))) ? [0.7, 0.7, 0.7] : [0.35, 0.35, 0.38], sky(d), 1 - Math.exp(-0.06 * tf));
  return sky(d);
});`,
      solution: HITBOX_SRC + `

const BOX = { min: [-0.8, 0, -0.8], max: [0.8, 1.2, 0.8] };
const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([2.6, 2.4, 3.6], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const tb = hitBox(o, d, BOX), tf = hitPlane(o, d, FLOOR);
  if (tb < tf) return [0.95, 0.6, 0.2];
  if (tf < Infinity) return mix(checker(add(o, mul(d, tf))) ? [0.7, 0.7, 0.7] : [0.35, 0.35, 0.38], sky(d), 1 - Math.exp(-0.06 * tf));
  return sky(d);
});`,
      hints: [
        'Parallel case first: <code>if (d[i] === 0) { if (o[i] &lt; box.min[i] || o[i] &gt; box.max[i]) return Infinity; continue; }</code>',
        'Then: <code>let t0 = (box.min[i] - o[i]) / d[i], t1 = (box.max[i] - o[i]) / d[i];</code> swap if <code>t0 &gt; t1</code>, then <code>tNear = Math.max(tNear, t0); tFar = Math.min(tFar, t1);</code>',
        'After the loop: <code>if (tNear &gt; tFar) return Infinity; if (tNear &gt; 1e-4) return tNear; if (tFar &gt; 1e-4) return tFar; return Infinity;</code>',
      ],
      slots: [
        { find: `    // TODO: parallel case (d[i] === 0)`, options: [
          'if (d[i] === 0) {\n  if (o[i] < box.min[i] || o[i] > box.max[i]) return Infinity;\n  continue;\n}',
          'if (d[i] === 0) {\n  if (o[i] < box.min[i] && o[i] > box.max[i]) return Infinity;\n  continue;\n}',
          'if (d[i] === 0) {\n  if (o[i] > box.min[i] && o[i] < box.max[i]) return Infinity;\n  continue;\n}',
          'if (d[i] === 0) {\n  if (o[i] < box.min[i] || o[i] > box.max[i]) return Infinity;\n  break;\n}',
        ] },
        { find: `    // TODO: t0, t1 for this slab; swap if t0 > t1; tighten tNear and tFar`, options: [
          'let t0 = (box.min[i] - o[i]) / d[i];\nlet t1 = (box.max[i] - o[i]) / d[i];\nif (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }\ntNear = Math.max(tNear, t0);\ntFar = Math.min(tFar, t1);',
          'let t0 = (box.min[i] - o[i]) / d[i];\nlet t1 = (box.max[i] - o[i]) / d[i];\nif (t0 < t1) { const tmp = t0; t0 = t1; t1 = tmp; }\ntNear = Math.max(tNear, t0);\ntFar = Math.min(tFar, t1);',
          'let t0 = (box.min[i] - o[i]) / d[i];\nlet t1 = (box.max[i] - o[i]) / d[i];\nif (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }\ntNear = Math.min(tNear, t0);\ntFar = Math.max(tFar, t1);',
          'let t0 = (o[i] - box.min[i]) / d[i];\nlet t1 = (o[i] - box.max[i]) / d[i];\nif (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }\ntNear = Math.max(tNear, t0);\ntFar = Math.min(tFar, t1);',
        ] },
        { find: `  // TODO: miss if tNear > tFar; then tNear if > 1e-4, else tFar if > 1e-4, else Infinity
  return Infinity;`, options: [
          'if (tNear > tFar) return Infinity;\nif (tNear > 1e-4) return tNear;\nreturn tFar > 1e-4 ? tFar : Infinity;',
          'if (tNear < tFar) return Infinity;\nif (tNear > 1e-4) return tNear;\nreturn tFar > 1e-4 ? tFar : Infinity;',
          'if (tNear > tFar) return Infinity;\nif (tFar > 1e-4) return tFar;\nreturn tNear > 1e-4 ? tNear : Infinity;',
          'if (tNear > tFar) return Infinity;\nif (tNear > 1e-4) return tNear;\nreturn Infinity;',
        ] },
      ],
      check: `const B = { min: [-1, -1, -6], max: [1, 1, -4] };
expect(near(hitBox([0, 0, 0], [0, 0, -1], B), 4), 'a ray straight at the front face 4 units away hits at t = 4');
expect(near(hitBox([0, 0, -5], [0, 0, -1], B), 1), 'a ray starting at the box centre exits at t = 1 (origin inside: use tFar)');
expect(hitBox([2, 0, 0], [0, 0, -1], B) === Infinity, 'a ray passing beside the box (parallel to x, outside the x-slab) misses');
expect(hitBox([0, 0, 0], [0, 0, 1], B) === Infinity, 'a box behind the ray is a miss');
expect(hitBox([0, 0, 0], [0, 1, 0], B) === Infinity, 'a ray going up never reaches the box');
expect(hitBox([3, -3, -4], [0, 1, 0], B) === Infinity, 'a ray going up beside the box (x = 3 is outside the x-slab) misses, even though it starts exactly on the plane z = −4: there the division is 0 / 0 = NaN, so handle d[i] === 0 before dividing');
expect(near(hitBox([0, 0, 0], normalize([1, 0, -1]), { min: [1, -1, -5], max: [3, 1, -2] }), 2 * Math.SQRT2), 'an oblique ray enters the box at t = 2√2 (latest slab entry), not at the x-slab entry √2');`,
    },
    { type: 'h', text: 'Which face did we hit?' },
    { type: 'text', html: `<p>The box also needs a normal, and hitBox only gave us a distance. But the hit point lies on one of the faces, so it sits (almost exactly, rounding aside) on one of the six face planes. Find the face plane it is closest to; that face’s outward axis is the normal. Try it in 2D, where a box has four faces.</p>` },
    { type: 'widget', title: 'Which face is this point on?', caption: 'Drag the orange point, ideally along the box’s outline. The dashed lines measure its distance to each of the four face lines; the smallest one (green) wins, and its outward direction is the normal (arrow). Near a corner two distances are almost equal, and the winner flips.', setup(el, api) {
      const MN = [-1.6, -1], MX = [1.6, 1];
      const FACES = [
        { nm: 'min.x', axis: 0, side: 0, n: [-1, 0] }, { nm: 'max.x', axis: 0, side: 1, n: [1, 0] },
        { nm: 'min.y', axis: 1, side: 0, n: [0, -1] }, { nm: 'max.y', axis: 1, side: 1, n: [0, 1] },
      ];
      const st = { p: [1.6, 0.45] };
      let U = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const dists = () => FACES.map(fc => Math.abs(st.p[fc.axis] - (fc.side ? MX : MN)[fc.axis]));
      const best = ds => ds.reduce((b, v, i) => v < ds[b] ? i : b, 0);
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W / 6.4, H / 4.4); X0 = W / 2; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), ok = api.css('--ok'), nrm = api.css('--nrm');
        const ds = dists(), k = best(ds);
        const A = toS(MN), B = toS(MX);
        g.fillStyle = nrm; g.globalAlpha = 0.1; g.fillRect(A[0], B[1], B[0] - A[0], A[1] - B[1]); g.globalAlpha = 1;
        g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(A[0], B[1], B[0] - A[0], A[1] - B[1]);
        FACES.forEach((fc, i) => {
          const foot = st.p.slice(); foot[fc.axis] = (fc.side ? MX : MN)[fc.axis];
          api.line(g, toS(st.p), toS(foot), i === k ? ok : mute, i === k ? 2 : 1, [4, 4]);
          const mid = toS([(st.p[0] + foot[0]) / 2, (st.p[1] + foot[1]) / 2]);
          api.text(g, ds[i].toFixed(2), mid[0] + (fc.axis ? 16 : 0), mid[1] + (fc.axis ? 0 : -10), i === k ? ok : mute, 'center', 11, 700);
        });
        const fk = FACES[k];
        api.arrow(g, toS(st.p), toS([st.p[0] + fk.n[0] * 0.8, st.p[1] + fk.n[1] * 0.8]), ok, 3);
        api.knob(g, toS(st.p), ray);
      }, { height: 280 });
      api.drag(f, () => [{ x: toS(st.p)[0], y: toS(st.p)[1], set(x, y) { const w = toW(x, y); st.p = [Math.max(-2.8, Math.min(2.8, w[0])), Math.max(-1.9, Math.min(1.9, w[1]))]; upd(); } }]);
      const r = api.readout(el);
      function upd() {
        const ds = dists(), k = best(ds);
        r.innerHTML = `p = (${n2(st.p[0])}, ${n2(st.p[1])})<br>`
          + FACES.map((fc, i) => `|p.${'xy'[fc.axis]} − ${fc.nm}| = |${n2(st.p[fc.axis])} − ${n2((fc.side ? MX : MN)[fc.axis])}| = ${i === k ? `<b>${ds[i].toFixed(2)}</b>` : ds[i].toFixed(2)}`).join(' &nbsp; ')
          + `<br>closest: the ${FACES[k].nm} face → normal <b>(${FACES[k].n.join(', ')})</b>`;
      }
      upd();
    } },
    { type: 'text', html: `<p>In 3D there are six candidates: for each axis i, the min face (normal −1 on axis i) and the max face (normal +1 on axis i).</p>
<ul><li><code>boxNormal(box, p)</code> → the outward unit normal of the face that p lies on.</li></ul>` },
    { type: 'code', id: 'box-normal', title: 'boxNormal', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + PLANE_SRC + '\n\n' + HITBOX_SRC,
      task: `<p>Your <code>hitBox</code> is in the prelude. Implement <code>boxNormal(box, p)</code>: loop over the three axes, measure the distance from p to the min and the max face plane, keep the closest, and return its outward axis.</p>
<p>The render now colours the box by its normals: three visible faces, three colours (top green, front blue, right red).</p>`,
      starter: `function boxNormal(box, p) {
  // TODO: find the face plane p is closest to (6 candidates); return its outward axis
  return [0, 1, 0];
}

const BOX = { min: [-0.8, 0, -0.8], max: [0.8, 1.2, 0.8] };
const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([2.6, 2.4, 3.6], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const tb = hitBox(o, d, BOX), tf = hitPlane(o, d, FLOOR);
  if (tb < tf) return add(mul(boxNormal(BOX, add(o, mul(d, tb))), 0.5), 0.5);
  if (tf < Infinity) return mix(checker(add(o, mul(d, tf))) ? [0.7, 0.7, 0.7] : [0.35, 0.35, 0.38], sky(d), 1 - Math.exp(-0.06 * tf));
  return sky(d);
});`,
      solution: BOXNORMAL_SRC + `

const BOX = { min: [-0.8, 0, -0.8], max: [0.8, 1.2, 0.8] };
const FLOOR = { point: [0, 0, 0], normal: [0, 1, 0] };
const cam = makeCamera([2.6, 2.4, 3.6], [0, 0.5, 0], 45);
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const tb = hitBox(o, d, BOX), tf = hitPlane(o, d, FLOOR);
  if (tb < tf) return add(mul(boxNormal(BOX, add(o, mul(d, tb))), 0.5), 0.5);
  if (tf < Infinity) return mix(checker(add(o, mul(d, tf))) ? [0.7, 0.7, 0.7] : [0.35, 0.35, 0.38], sky(d), 1 - Math.exp(-0.06 * tf));
  return sky(d);
});`,
      hints: [
        'Start with <code>let best = Infinity, n = [0, 1, 0];</code> and loop <code>for (let i = 0; i &lt; 3; i++)</code>.',
        'For each axis compare <code>Math.abs(p[i] - box.min[i])</code> (normal −1 on axis i) and <code>Math.abs(p[i] - box.max[i])</code> (normal +1).',
        'When a distance beats <code>best</code>: <code>best = lo; n = [0, 0, 0]; n[i] = -1;</code> (and <code>n[i] = 1</code> for the max face). Return <code>n</code>.',
      ],
      slots: [
        { find: `  // TODO: find the face plane p is closest to (6 candidates); return its outward axis
  return [0, 1, 0];`, options: [
          'let best = Infinity, n = [0, 1, 0];\nfor (let i = 0; i < 3; i++) {\n  const lo = Math.abs(p[i] - box.min[i]);\n  const hi = Math.abs(p[i] - box.max[i]);\n  if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = -1; }\n  if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = 1; }\n}\nreturn n;',
          'let best = Infinity, n = [0, 1, 0];\nfor (let i = 0; i < 3; i++) {\n  const lo = Math.abs(p[i] - box.min[i]);\n  const hi = Math.abs(p[i] - box.max[i]);\n  if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = 1; }\n  if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = -1; }\n}\nreturn n;',
          'let best = Infinity, n = [0, 1, 0];\nfor (let i = 0; i < 3; i++) {\n  const lo = p[i] - box.min[i];\n  const hi = p[i] - box.max[i];\n  if (lo < best) { best = lo; n = [0, 0, 0]; n[i] = -1; }\n  if (hi < best) { best = hi; n = [0, 0, 0]; n[i] = 1; }\n}\nreturn n;',
          'let best = Infinity, n = [0, 1, 0];\nfor (let i = 0; i < 3; i++) {\n  const lo = Math.abs(p[i] - box.min[i]);\n  const hi = Math.abs(p[i] - box.max[i]);\n  if (lo < best) { n = [0, 0, 0]; n[i] = -1; }\n  if (hi < best) { n = [0, 0, 0]; n[i] = 1; }\n}\nreturn n;',
        ] },
      ],
      check: `const B = { min: [-1, -1, -6], max: [1, 1, -4] };
expect(near(boxNormal(B, [0.3, 0.2, -4]), [0, 0, 1]), 'a point on the front face (z = max.z = −4) has normal (0, 0, 1)');
expect(near(boxNormal(B, [-1, 0.5, -5.5]), [-1, 0, 0]), 'a point on the min-x face (x = −1) has normal (−1, 0, 0)');
expect(near(boxNormal(B, [0.2, 1, -5]), [0, 1, 0]) && near(boxNormal(B, [0.2, -1, -5]), [0, -1, 0]), 'top face (0, 1, 0) and bottom face (0, −1, 0)');
expect(near(boxNormal(B, [1.00001, 0.3, -4.7]), [1, 0, 0]), 'a hit point a hair off the max-x face (rounding) still gets (1, 0, 0): closest face wins');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Boxes are everywhere', html: `<p>Hardly any real scene is made of boxes, yet the slab test is probably the most executed piece of code in production ray tracers. Every acceleration structure (see the end of this lesson) wraps groups of objects in boxes, and a ray tests dozens of them before it touches a single triangle. GPUs with “RT cores” have the slab test built into silicon. Production versions precompute 1/d once per ray and use only multiplications, and rely on IEEE rules (1/0 = ∞) so the parallel case needs no branch (Williams et al., 2005).</p>` },

    { type: 'h', text: 'A scene, and the one function that searches it' },
    { type: 'text', html: `<p>Now we have three shapes. A [[scene]] is simply a list of objects, each tagged with its type, its geometry, and a material (only a colour for now):</p>
<pre>scene = { objects: [
  { type: 'plane',  point: [0,0,0], normal: [0,1,0], material: { color: [...] } },
  { type: 'sphere', center: [0,0.9,0], radius: 0.9,  material: { color: [...] } },
  { type: 'box',    min: [...], max: [...],          material: { color: [...] } },
] }</pre>
<p>And one function answers “what does this ray see first?” for the whole scene. Every renderer has it; ours is <code>intersect(scene, o, d)</code>. It returns <code>null</code> on a miss, or a hit record with everything later lessons need:</p>` },
    { type: 'table', head: ['field', 'meaning', 'used for'], rows: [
      ['<code>t</code>', 'distance along the ray', 'depth, fog, picking the nearest'],
      ['<code>p</code>', 'the hit point o + t·d', 'starting shadow and bounce rays, textures (checker)'],
      ['<code>n</code>', 'unit normal, <b>flipped to face the ray</b> (n·d &lt; 0)', 'all lighting'],
      ['<code>obj</code>', 'the object that was hit', 'its material'],
      ['<code>front</code>', 'true if the ray hit the outside ([[front face]])', 'glass: entering or leaving (lesson 9)'],
    ] },
    { type: 'text', html: `<p>Why flip the normal? Lighting formulas (lesson 7) assume the normal points to the side the viewer is on. Without the flip, the inside of a sphere or the underside of a floor would get normals pointing away from the camera, and come out black. The geometric (outward) normal is not lost: <code>front</code> remembers whether we flipped it.</p>
<p>Try it: drag the ray’s start inside the ball, or under the floor, and watch the sign of n·d.</p>` },
    { type: 'widget', title: 'Which side did the ray come from?', caption: 'A side view with a ball and a floor. Drag the white origin and the blue direction handle. At the hit point: the grey dashed arrow is the outward normal, the violet arrow is the normal intersect returns. Move the origin inside the ball or below the floor and the two arrows split.', setup(el, api) {
      const C = [1.2, 0.5], RAD = 1.2, FY = -1;
      const st = { o: [-3, 1.6], ang: -0.25 };
      let U = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * U, Y0 - p[1] * U];
      const toW = (x, y) => [(x - X0) / U, (Y0 - y) / U];
      const solve = () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], o = st.o;
        let best = Infinity, what = null;
        const oc = [o[0] - C[0], o[1] - C[1]], b = oc[0] * d[0] + oc[1] * d[1], c = oc[0] * oc[0] + oc[1] * oc[1] - RAD * RAD, h = b * b - c;
        if (h >= 0) { const s = Math.sqrt(h); const t = -b - s > 1e-4 ? -b - s : (-b + s > 1e-4 ? -b + s : Infinity); if (t < best) { best = t; what = 'ball'; } }
        if (Math.abs(d[1]) > 1e-9) { const t = (FY - o[1]) / d[1]; if (t > 1e-4 && t < best) { best = t; what = 'floor'; } }
        if (!what) return { d, what };
        const p = [o[0] + d[0] * best, o[1] + d[1] * best];
        const nOut = what === 'ball' ? [(p[0] - C[0]) / RAD, (p[1] - C[1]) / RAD] : [0, 1];
        const nd = nOut[0] * d[0] + nOut[1] * d[1], front = nd < 0, n = front ? nOut : [-nOut[0], -nOut[1]];
        return { d, what, t: best, p, nOut, nd, front, n };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        U = Math.min(W / 10, H / 6); X0 = W / 2 - U; Y0 = H * 0.45;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), line = api.css('--line');
        g.fillStyle = line; g.globalAlpha = 0.5; g.fillRect(0, toS([0, FY])[1], W, H); g.globalAlpha = 1;
        api.line(g, [0, toS([0, FY])[1]], [W, toS([0, FY])[1]], ink, 2.5);
        g.globalAlpha = 0.12; api.circle(g, toS(C), RAD * U, null, nrm); g.globalAlpha = 1;
        api.circle(g, toS(C), RAD * U, nrm, null, 2.5);
        const s = solve();
        const end = s.what ? s.p : [st.o[0] + s.d[0] * 30, st.o[1] + s.d[1] * 30];
        api.line(g, toS(st.o), toS(end), ray, 2.5);
        if (s.what) {
          const L = 1.1;
          api.arrow(g, toS(s.p), toS([s.p[0] + s.nOut[0] * L, s.p[1] + s.nOut[1] * L]), mute, 2);
          api.arrow(g, toS(s.p), toS([s.p[0] + s.n[0] * L * 0.8, s.p[1] + s.n[1] * L * 0.8]), vio, 3.5);
          api.circle(g, toS(s.p), 5, null, ink);
        }
        api.knob(g, toS(st.o), ink);
        api.knob(g, toS([st.o[0] + s.d[0] * 1.2, st.o[1] + s.d[1] * 1.2]), nrm);
      }, { height: 300 });
      api.drag(f, () => {
        const d = [Math.cos(st.ang), Math.sin(st.ang)], a = toS(st.o), b = toS([st.o[0] + d[0] * 1.2, st.o[1] + d[1] * 1.2]);
        return [
          { x: a[0], y: a[1], set(x, y) { st.o = toW(x, y); upd(); } },
          { x: b[0], y: b[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.1) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
        ];
      }, { radius: 22 });
      const r = api.readout(el);
      function upd() {
        const s = solve();
        if (!s.what) { r.innerHTML = 'the ray hits nothing: intersect returns <b>null</b>'; return; }
        r.innerHTML = `hit the <b>${s.what}</b> at t = ${n2(s.t)} &nbsp; outward normal = (${n2(s.nOut[0])}, ${n2(s.nOut[1])}) &nbsp; d = (${n2(s.d[0])}, ${n2(s.d[1])})<br>`
          + `n · d = ${n2(s.nOut[0])}·${n2(s.d[0])} + ${n2(s.nOut[1])}·${n2(s.d[1])} = <b>${s.nd.toFixed(3)}</b> ${s.front ? '&lt; 0 → <b>front = true</b>: arrived from outside, keep n' : '≥ 0 → <b>front = false</b>: arrived from inside or below, flip n'}<br>`
          + `returned n = <b>(${n2(s.n[0])}, ${n2(s.n[1])})</b>: always points back toward the ray’s start`;
      }
      upd();
    } },
    { type: 'math', formula: `n = outward normal at p
<span class="hl">front</span> = (n · d &lt; 0)
if not front:  n = −n           so the returned n always has n · d ≤ 0`, legend: [
      ['n · d &lt; 0', 'the ray travels against the normal, so it arrived from the outside'],
      ['front', 'true for the outside of spheres and boxes and the top of a floor whose normal points up'],
      ['−n', 'the same surface direction, pointing back toward where the ray came from'],
    ] },
    { type: 'code', id: 'intersect', title: 'intersect(scene, o, d)', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + SPHERE_SRC + '\n\n' + PLANE_SRC + '\n\n' + BOX_SRC,
      task: `<p>Write <code>intersect(scene, o, d)</code>. Loop over <code>scene.objects</code>, call <code>hitSphere</code>, <code>hitPlane</code> or <code>hitBox</code> depending on <code>type</code>, keep the smallest t. On a miss return <code>null</code>. Otherwise return <code>{ t, p, n, obj, front }</code> with the normal flipped to face the ray as described above.</p>
<p>The render shows three [[debug view|debug views]]. Switch <code>VIEW</code> between <code>'normal'</code>, <code>'depth'</code> and <code>'id'</code> (each object gets its own flat colour).</p>`,
      starter: `function intersect(scene, o, d) {
  let bestT = Infinity, obj = null;
  for (const ob of scene.objects) {
    let t = Infinity;
    // TODO: t from hitSphere / hitPlane / hitBox, depending on ob.type
    // TODO: keep the nearest
  }
  if (!obj) return null;
  const p = add(o, mul(d, bestT));
  let n = [0, 1, 0];
  // TODO: outward normal for each type (sphere: (p - center) / radius, plane: normal, box: boxNormal)
  // TODO: front = n . d < 0; if not front, flip n
  const front = true;
  return { t: bestT, p, n, obj, front };
}

const VIEW = 'normal';   // 'normal', 'depth' or 'id'
${SCENE_SRC}
const IDS = [[0.55, 0.55, 0.6], [0.95, 0.3, 0.45], [0.3, 0.75, 0.95], [0.95, 0.8, 0.2], [0.45, 0.9, 0.4]];
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = intersect(SCENE, o, d);
  if (!hit) return VIEW === 'depth' ? 0 : [0.08, 0.08, 0.1];
  if (VIEW === 'depth') return clamp((14 - hit.t) / 11);
  if (VIEW === 'id') return IDS[SCENE.objects.indexOf(hit.obj)];
  return add(mul(hit.n, 0.5), 0.5);
});`,
      solution: INTERSECT_SRC + `

const VIEW = 'normal';   // 'normal', 'depth' or 'id'
${SCENE_SRC}
const IDS = [[0.55, 0.55, 0.6], [0.95, 0.3, 0.45], [0.3, 0.75, 0.95], [0.95, 0.8, 0.2], [0.45, 0.9, 0.4]];
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = intersect(SCENE, o, d);
  if (!hit) return VIEW === 'depth' ? 0 : [0.08, 0.08, 0.1];
  if (VIEW === 'depth') return clamp((14 - hit.t) / 11);
  if (VIEW === 'id') return IDS[SCENE.objects.indexOf(hit.obj)];
  return add(mul(hit.n, 0.5), 0.5);
});`,
      hints: [
        'In the loop: <code>if (ob.type === \'sphere\') t = hitSphere(o, d, ob); else if (ob.type === \'plane\') t = hitPlane(o, d, ob); else if (ob.type === \'box\') t = hitBox(o, d, ob); if (t &lt; bestT) { bestT = t; obj = ob; }</code>',
        'Normals: <code>div(sub(p, obj.center), obj.radius)</code>, <code>normalize(obj.normal)</code>, <code>boxNormal(obj, p)</code>.',
        '<code>const front = dot(n, d) &lt; 0; if (!front) n = mul(n, -1);</code> (declare <code>n</code> with <code>let</code>).',
      ],
      slots: [
        { find: `    // TODO: t from hitSphere / hitPlane / hitBox, depending on ob.type`, options: [
          "if (ob.type === 'sphere') t = hitSphere(o, d, ob);\nelse if (ob.type === 'plane') t = hitPlane(o, d, ob);\nelse if (ob.type === 'box') t = hitBox(o, d, ob);",
          "if (ob.type === 'sphere') t = hitSphere(d, o, ob);\nelse if (ob.type === 'plane') t = hitPlane(d, o, ob);\nelse if (ob.type === 'box') t = hitBox(d, o, ob);",
          "if (ob.type === 'sphere') t = hitSphere(o, d, ob);\nif (ob.type === 'plane') t = hitPlane(o, d, ob);\nelse t = hitBox(o, d, ob);",
          "if (ob.type === 'sphere') t = hitSphere(o, d, ob);\nelse if (ob.type === 'plane') t = hitPlane(o, d, ob);\nelse if (ob.type === 'box') t = hitPlane(o, d, ob);",
        ] },
        { find: `    // TODO: keep the nearest`, options: ['if (t < bestT) { bestT = t; obj = ob; }', 'if (t > bestT) { bestT = t; obj = ob; }', 'if (t < bestT) bestT = t; obj = ob;', 'if (t < bestT) { bestT = t; obj = ob; break; }'] },
        { find: `  // TODO: outward normal for each type (sphere: (p - center) / radius, plane: normal, box: boxNormal)`, options: [
          "if (obj.type === 'sphere') n = div(sub(p, obj.center), obj.radius);\nelse if (obj.type === 'plane') n = normalize(obj.normal);\nelse n = boxNormal(obj, p);",
          "if (obj.type === 'sphere') n = div(sub(obj.center, p), obj.radius);\nelse if (obj.type === 'plane') n = normalize(obj.normal);\nelse n = boxNormal(obj, p);",
          "if (obj.type === 'sphere') n = div(sub(p, obj.center), obj.radius);\nelse if (obj.type === 'plane') n = normalize(obj.point);\nelse n = boxNormal(obj, p);",
          "if (obj.type === 'sphere') n = div(sub(p, obj.center), obj.radius);\nelse if (obj.type === 'plane') n = normalize(obj.normal);\nelse n = boxNormal(obj, o);",
        ] },
        { find: `  // TODO: front = n . d < 0; if not front, flip n
  const front = true;`, options: [
          'const front = dot(n, d) < 0;\nif (!front) n = mul(n, -1);',
          'const front = dot(n, d) > 0;\nif (!front) n = mul(n, -1);',
          'const front = dot(n, d) < 0;\nif (front) n = mul(n, -1);',
          'const front = dot(n, p) < 0;\nif (!front) n = mul(n, -1);',
        ] },
      ],
      check: `const S = { type: 'sphere', center: [0, 0, -5], radius: 1, material: { color: [1, 0, 0] } };
const S2 = { type: 'sphere', center: [0, 0, -9], radius: 1, material: { color: [0, 1, 0] } };
const P = { type: 'plane', point: [0, -1, 0], normal: [0, 1, 0], material: { color: [1, 1, 1] } };
const Bx = { type: 'box', min: [2, -1, -6], max: [4, 1, -4], material: { color: [0, 0, 1] } };
const sc = { objects: [S2, P, Bx, S] };
const h1 = intersect(sc, [0, 0, 0], [0, 0, -1]);
expect(h1 && h1.obj === S && near(h1.t, 4) && near(h1.p, [0, 0, -4]) && near(h1.n, [0, 0, 1]) && h1.front === true, 'straight ahead: the near sphere at t = 4, p = (0,0,−4), n = (0,0,1), front = true (even though the far sphere is listed first)');
const h2 = intersect(sc, [0, 0, 0], [0, -1, 0]);
expect(h2 && h2.obj === P && near(h2.t, 1) && near(h2.n, [0, 1, 0]), 'straight down: the floor at t = 1 with normal (0,1,0)');
const h3 = intersect(sc, [3, 0, 0], [0, 0, -1]);
expect(h3 && h3.obj === Bx && near(h3.t, 4) && near(h3.n, [0, 0, 1]), 'toward the box: t = 4, normal (0,0,1) on its front face');
const h4 = intersect(sc, [0, 0, -5], [0, 0, -1]);
expect(h4 && h4.obj === S && near(h4.t, 1) && near(h4.n, [0, 0, 1]) && h4.front === false, 'from inside the sphere: exits at t = 1; the outward normal (0,0,−1) is flipped to (0,0,1) to face the ray, front = false');
const h5 = intersect(sc, [0, -3, 0], [0, 1, 0]);
expect(h5 && h5.obj === P && near(h5.n, [0, -1, 0]) && h5.front === false, 'from under the floor: normal flipped to (0,−1,0), front = false');
expect(intersect(sc, [0, 0, 0], [0, 1, 0]) === null, 'a ray into the empty sky returns null');
expect(intersect({ objects: [] }, [0, 0, 0], [0, 0, -1]) === null, 'an empty scene returns null');`,
    },
    { type: 'quiz', q: 'A ray starts inside a glass ball and hits its surface from the inside. What do <code>n</code> and <code>front</code> look like?', options: [
      { text: 'n points out of the ball, front = true', why: 'That is the geometric normal; intersect flips it because it points along the ray, not against it.' },
      'n points into the ball (back toward the ray origin), front = false',
      { text: 'n points into the ball, front = true', why: 'front reports whether the ray came from outside. It did not.' },
      { text: 'intersect returns null, because a ray inside an object cannot hit it', why: 'hitSphere returns the far root t₂ in exactly this case.' },
    ], answer: 1, explain: 'n · d &gt; 0 for the outward normal, so front = false and n is flipped to face the ray (inward). Lesson 9 uses front to know whether light is entering glass (bend one way) or leaving it (bend the other way).' },

    { type: 'h', text: 'Debug views and albedo' },
    { type: 'text', html: `<p>Before any lighting, renderer developers stare at [[debug view|debug views]]. Each answers one question: are the normals right (normal view)? is the geometry where I think (depth)? which object is that pixel (id)? are the base colours right (albedo, the surface colour before lighting)? Play with them below, including the one bug the normal flip prevents.</p>` },
    { type: 'widget', title: 'Five ways to look at one scene', caption: 'A live render (200 × 112 rays) of the lesson scene. Orbit the camera and change its height. Lower it below 0 to look at the floor from underneath: with “flip normals” on, the floor’s normal points down toward you (violet); off, it points away (green), which lighting would treat as the unlit back side.', setup(el, api) {
      const V = api.v, RW = 200, RH = 112, asp = RW / RH;
      const st = { view: 'normal', ang: 0.06, h: 1.8, flip: true };
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const og = off.getContext('2d'), im = og.createImageData(RW, RH);
      let ms = 0;
      function paint() {
        const t0 = performance.now();
        const pos = [5.2 * Math.sin(st.ang) + 0.3, st.h, 5.2 * Math.cos(st.ang)];
        const fw = V.normalize(V.sub([0, 0.7, 0], pos)), rt = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), th = Math.tan(22.5 * Math.PI / 180);
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const u = (2 * (i + 0.5) / RW - 1) * asp * th, v = (1 - 2 * (j + 0.5) / RH) * th;
          const d = V.normalize([fw[0] + rt[0] * u + up[0] * v, fw[1] + rt[1] * u + up[1] * v, fw[2] + rt[2] * u + up[2] * v]);
          let bt = Infinity, bi = -1;
          W6.objs.forEach((ob, k) => { const t = W6.hit(ob, pos, d); if (t < bt) { bt = t; bi = k; } });
          let c;
          if (bi < 0) c = st.view === 'depth' ? [0, 0, 0] : (st.view === 'albedo' || st.view === 'shade' ? V.mix([0.85, 0.9, 1], [0.25, 0.45, 0.85], Math.max(0, d[1])) : [0.08, 0.08, 0.1]);
          else {
            const ob = W6.objs[bi], p = [pos[0] + d[0] * bt, pos[1] + d[1] * bt, pos[2] + d[2] * bt];
            let n = W6.normal(ob, p);
            if (st.flip && V.dot(n, d) > 0) n = V.mul(n, -1);
            const alb = ob.type === 'plane' ? (((Math.floor(p[0]) + Math.floor(p[2])) & 1) ? ob.alb : ob.alb2) : ob.alb;
            if (st.view === 'normal') c = n.map(x => x * 0.5 + 0.5);
            else if (st.view === 'depth') { const g = Math.max(0, Math.min(1, (14 - bt) / 11)); c = [g, g, g]; }
            else if (st.view === 'id') c = W6.ids[bi];
            else if (st.view === 'albedo') c = alb;
            else c = V.mul(alb, 0.15 + 0.85 * Math.max(0, -V.dot(n, d)));
          }
          const q = (j * RW + i) * 4;
          im.data[q] = 255 * Math.sqrt(Math.min(1, c[0])); im.data[q + 1] = 255 * Math.sqrt(Math.min(1, c[1])); im.data[q + 2] = 255 * Math.sqrt(Math.min(1, c[2])); im.data[q + 3] = 255;
        }
        og.putImageData(im, 0, 0);
        ms = performance.now() - t0;
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const w = Math.min(W - 8, (H - 8) * asp), h = w / asp;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, (W - w) / 2, (H - h) / 2, w, h);
      }, { height: 320 });
      const c = api.controls(el);
      c.select({ label: 'view', options: [['normal', 'normals'], ['depth', 'depth'], ['id', 'object id'], ['albedo', 'albedo'], ['shade', 'albedo × facing ratio (preview)']], value: st.view, onChange: v => { st.view = v; paint(); f.redraw(); upd(); } });
      c.check({ label: 'flip normals toward the ray', value: true, onChange: v => { st.flip = v; paint(); f.redraw(); upd(); } });
      c.slider({ label: 'orbit', min: -1.4, max: 1.4, step: 0.02, value: st.ang, onInput: v => { st.ang = v; paint(); f.redraw(); upd(); } });
      c.slider({ label: 'camera height', min: -1, max: 5, step: 0.05, value: st.h, onInput: v => { st.h = v; paint(); f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const tests = RW * RH * W6.objs.length;
        r.innerHTML = `${RW} × ${RH} = ${(RW * RH).toLocaleString()} rays × ${W6.objs.length} objects = <b>${tests.toLocaleString()}</b> intersection tests in ${ms.toFixed(1)} ms`
          + (st.h < 0 ? `<br>camera is under the floor: every ray going up hits the floor’s back face ${st.flip ? '(n flipped to (0,−1,0))' : '(n left as (0,1,0), pointing away from us)'}` : '');
      }
      paint(); upd();
    } },
    { type: 'code', id: 'albedo', title: 'The albedo view', canvas: [320, 180], prelude: CAMERA_SRC + '\n\n' + SPHERE_SRC + '\n\n' + PLANE_SRC + '\n\n' + BOX_SRC + '\n\n' + INTERSECT_SRC,
      task: `<p>Your <code>intersect</code> is in the prelude now. Write <code>albedoAt(hit)</code>: the surface colour at a hit. Normally that is <code>hit.obj.material.color</code>. If the material also has a <code>color2</code>, it is a checkerboard: return <code>color</code> where <code>checker(hit.p)</code> is 1 and <code>color2</code> where it is 0.</p>
<p>The render shows the albedo with the sky behind. It looks flat, like a cartoon: there is no light yet. Then flip <code>SHADE</code> to <code>true</code> for a sneak peek: multiplying by −n·d (how directly the surface faces the camera) already makes it look 3D.</p>`,
      starter: `function albedoAt(hit) {
  const m = hit.obj.material;
  // TODO: if m.color2 exists, choose between m.color (checker 1) and m.color2 (checker 0)
  return [1, 0, 1];
}

const SHADE = false;
${SCENE_SRC}
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = intersect(SCENE, o, d);
  if (!hit) return sky(d);
  const a = albedoAt(hit);
  return SHADE ? mul(a, -dot(hit.n, d)) : a;
}, { gamma: true });`,
      solution: `function albedoAt(hit) {
  const m = hit.obj.material;
  if (!m.color2) return m.color;                  // plain material
  return checker(hit.p) ? m.color : m.color2;     // checkerboard material
}

const SHADE = false;
${SCENE_SRC}
render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const hit = intersect(SCENE, o, d);
  if (!hit) return sky(d);
  const a = albedoAt(hit);
  return SHADE ? mul(a, -dot(hit.n, d)) : a;
}, { gamma: true });`,
      hints: [
        '<code>if (!m.color2) return m.color;</code>',
        '<code>return checker(hit.p) ? m.color : m.color2;</code> (<code>checker</code> is in the prelude).',
      ],
      slots: [
        { find: `  // TODO: if m.color2 exists, choose between m.color (checker 1) and m.color2 (checker 0)
  return [1, 0, 1];`, options: [
          'if (!m.color2) return m.color;\nreturn checker(hit.p) ? m.color : m.color2;',
          'if (!m.color2) return m.color;\nreturn checker(hit.p) ? m.color2 : m.color;',
          'if (m.color2) return m.color;\nreturn checker(hit.p) ? m.color : m.color2;',
          'if (!m.color2) return m.color;\nreturn checker(hit.n) ? m.color : m.color2;',
        ] },
      ],
      check: `const red = { material: { color: [0.9, 0.1, 0.1] } };
expect(near(albedoAt({ p: [0, 0, 0], obj: red }), [0.9, 0.1, 0.1]), 'a plain material returns its color');
const ch = { material: { color: [1, 1, 1], color2: [0, 0, 0] } };
expect(near(albedoAt({ p: [1.5, 0, 0.5], obj: ch }), [1, 1, 1]) && near(albedoAt({ p: [0.5, 0, 0.5], obj: ch }), [0, 0, 0]), 'a checker material returns color on odd tiles and color2 on even tiles');
expect(near(albedoAt({ p: [-0.5, 0, 0.5], obj: ch }), [1, 1, 1]), 'the checker works at negative coordinates');
const hit = intersect(SCENE, [0, 3, 0], [0, -1, 0]);
expect(hit && near(albedoAt(hit), [0.9, 0.35, 0.2]), 'looking straight down at the big sphere gives its orange albedo');
const f = lastRender(), c = f(0, 0);
expect(Array.isArray(c) && c[2] > c[0], 'the top-left pixel is sky (blue dominates)');`,
    },
    { type: 'callout', kind: 'try', title: 'Build your own scene', html: `<p>Add a tall thin box as a pillar. (Boxes stay axis-aligned; a rotated box needs the ray transformed into the box’s own coordinates first, a nice weekend extension.) Add a second plane as a back wall: <code>{ type: 'plane', point: [0, 0, -4], normal: [0, 0, 1], material: {...} }</code>. Stack spheres. Everything just works, because <code>intersect</code> only compares numbers.</p>` },

    { type: 'h', text: 'The cost of looking at everything' },
    { type: 'text', html: `<p>Our <code>intersect</code> tests every object for every ray. Five objects: five tests per ray, no problem. A film frame has millions of triangles. How bad does that get? Measure it:</p>` },
    { type: 'widget', title: 'N objects, N tests per ray', caption: 'Renders N random spheres at 160 × 90 with our brute-force loop and measures the time on your machine. Then it extrapolates to a Full HD image, and to a path-traced one (lesson 12: say 256 rays per pixel, 4 bounces each).', setup(el, api) {
      const st = { k: 4 };
      const RW = 160, RH = 90, asp = RW / RH;
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const og = off.getContext('2d'), im = og.createImageData(RW, RH);
      let ms = 0, N = 0;
      const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
      const pool = [];
      for (let i = 0; i < 4096; i++) pool.push({ c: [(rng() - 0.5) * 12, rng() * 5 - 1.5, -3 - rng() * 14], r: 0.12 + rng() * 0.25, col: [0.3 + 0.7 * rng(), 0.3 + 0.7 * rng(), 0.3 + 0.7 * rng()] });
      function paint() {
        N = Math.round(Math.pow(2, st.k));
        const t0 = performance.now(), th = Math.tan(25 * Math.PI / 180);
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const u = (2 * (i + 0.5) / RW - 1) * asp * th, v = (1 - 2 * (j + 0.5) / RH) * th, L = Math.hypot(u, v, 1), d0 = u / L, d1 = v / L, d2 = -1 / L;
          let bt = Infinity, bs = null;
          for (let k = 0; k < N; k++) {
            const s = pool[k], ox = -s.c[0], oy = 1 - s.c[1], oz = 4 - s.c[2];
            const b = ox * d0 + oy * d1 + oz * d2, c = ox * ox + oy * oy + oz * oz - s.r * s.r, h = b * b - c;
            if (h < 0) continue;
            const t = -b - Math.sqrt(h);
            if (t > 1e-4 && t < bt) { bt = t; bs = s; }
          }
          const q = (j * RW + i) * 4;
          let c = [0.1, 0.11, 0.14];
          if (bs) { const ny = (1 + d1 * bt - bs.c[1]) / bs.r; c = bs.col.map(x => x * (0.35 + 0.65 * Math.max(0, ny))); }
          im.data[q] = 255 * c[0]; im.data[q + 1] = 255 * c[1]; im.data[q + 2] = 255 * c[2]; im.data[q + 3] = 255;
        }
        og.putImageData(im, 0, 0);
        ms = Math.max(0.01, performance.now() - t0);
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const w = Math.min(W - 8, (H - 8) * asp), h = w / asp;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, (W - w) / 2, (H - h) / 2, w, h);
      }, { height: 260 });
      const c = api.controls(el);
      c.slider({ label: 'objects N', min: 0, max: 12, step: 1, value: st.k, format: v => String(Math.round(Math.pow(2, v))), onInput: v => { st.k = v; paint(); f.redraw(); upd(); } });
      const r = api.readout(el);
      const dur = s => s < 1 ? (s * 1000).toFixed(0) + ' ms' : s < 120 ? s.toFixed(1) + ' s' : s < 7200 ? (s / 60).toFixed(0) + ' min' : s < 172800 ? (s / 3600).toFixed(1) + ' h' : (s / 86400).toFixed(0) + ' days';
      function upd() {
        const tests = RW * RH * N, ns = ms * 1e6 / tests, hd = 1920 * 1080 * N * ns * 1e-9, pt = hd * 256 * 4;
        r.innerHTML = `${(RW * RH).toLocaleString()} rays × ${N} objects = <b>${tests.toLocaleString()}</b> tests in ${ms.toFixed(1)} ms (≈ ${ns.toFixed(1)} ns per test)<br>`
          + `Full HD, 1 ray per pixel: <b>${dur(hd)}</b> &nbsp; path traced (256 samples × 4 bounces): <b>${dur(pt)}</b><br>`
          + `with a BVH: roughly 2·log₂(N) ≈ ${Math.max(1, Math.round(2 * Math.log2(Math.max(2, N))))} box tests per ray (two boxes at each of the log₂(N) levels) instead of ${N} sphere tests`;
      }
      paint(); upd();
    } },
    { type: 'text', html: `<figure class="tfig" data-fig="bvh-boxes"><svg viewBox="0 10 216 136" role="img" aria-label="Six balls in two groups, each group in its own box, both boxes inside one big box. The ray passes through the big box and the left box but misses the right box.">
<rect x="30" y="20" width="176" height="110" fill="none" stroke="var(--ink)" stroke-width="1.25"/>
<rect x="42" y="58" width="68" height="62" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<rect x="124" y="30" width="72" height="56" fill="none" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<g fill="var(--ink)" fill-opacity=".12" stroke="var(--ink)" stroke-width="1.25">
<circle cx="60" cy="78" r="9"/><circle cx="88" cy="104" r="10"/><circle cx="92" cy="74" r="7"/>
</g>
<g fill="none" stroke="var(--mute)" stroke-width="1.25">
<circle cx="146" cy="50" r="9"/><circle cx="174" cy="66" r="10"/><circle cx="180" cy="44" r="7"/>
</g>
<line x1="10" y1="50" x2="119.6" y2="132.2" stroke="var(--ray)" stroke-width="2"/>
<path d="M126 137L117.2 135.4L122 129Z" fill="var(--ray)"/>
<text class="strong" x="160" y="104" text-anchor="middle">skipped</text>
</svg><figcaption>Six objects, grouped into two boxes inside one big box. The ray passes through the big box and the left box, so only the three objects on the left are tested. It misses the right box: one slab test, and its three objects are skipped.</figcaption></figure>
<p>Cost grows linearly with the number of objects, and real scenes have millions. The fix is the same idea as a database index or a binary search tree: group nearby objects inside a box, group those boxes inside bigger boxes, and so on. A ray that misses a box (one slab test!) skips everything inside it <span class="nw">(see <button type="button" class="figref" data-fig="bvh-boxes">the figure</button>).</span> This is a [[bvh|bounding volume hierarchy]], and it turns N tests into roughly log₂(N): the number of times you can halve N before you are down to 1, the same count as the steps of a binary search. For a million triangles, that is about 20 levels instead of a million tests. Lesson 21 covers how production renderers build them.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Where the time really goes', html: `<p>Profiles of production renderers routinely show most of the time spent in ray traversal and intersection, not in the physics of light. That is why GPU vendors added dedicated hardware for exactly two operations: ray–box (the slab test you just wrote) and ray–triangle. Everything else in a path tracer is ordinary arithmetic.</p>` },
    { type: 'quiz', q: 'Why does <code>intersect</code> return the hit with the smallest t, rather than, say, the first object in the list that is hit?', options: [
      { text: 'Because it is faster', why: 'It is not faster: you must test every object either way to know which is nearest.' },
      'Because light reaching the eye along that ray came from the nearest surface; everything farther is hidden behind it',
      { text: 'Because the scene list is sorted by distance', why: 'It is not sorted, and could not be: the correct order depends on the ray.' },
    ], answer: 1, explain: 'Visibility in ray tracing is just “smallest positive t”. No sorting, no special cases for overlapping objects. That is one of the reasons ray tracing is so pleasant to write.' },

    { type: 'recap', items: [
      'Ray–[[plane]]: t = (q − o)·n / (d·n): gap divided by closing speed. d·n = 0 is parallel (miss); t ≤ 1e-4 is behind (miss). Planes are two-sided.',
      'Checkerboard: (⌊x⌋ + ⌊z⌋) &amp; 1. Round down with <code>Math.floor</code> (⌊−0.6⌋ = −1), and use &amp; 1, not % 2, because in JavaScript −1 % 2 = −1: a third value that is neither 0 nor 1.',
      'Ray–box with the [[slab method]]: per axis an interval, tNear = latest entry, tFar = earliest exit, hit if tNear ≤ tFar.',
      'A [[scene]] is <code>{ objects: [...] }</code>; <code>intersect(scene, o, d)</code> returns <code>{ t, p, n, obj, front }</code> for the smallest t, or null.',
      'The normal is flipped to face the ray; <code>front</code> remembers whether we hit the outside ([[front face]]).',
      '[[debug view|Debug views]] (normals, depth, id, albedo) find most geometry bugs before lighting exists.',
      'Brute force costs N tests per ray. A [[bvh]] makes it about log₂ N (lesson 21).',
    ] },
    { type: 'text', html: `<p><b>Next:</b> our scene has colours but no light. In lesson 7 a sun appears. You will learn why a surface tilted away from the light is darker (Lambert’s cosine law), cast your first shadow rays with <code>intersect</code>, and the flat cartoon you just rendered turns into a lit, solid, shadowed world.</p>` },
  ],
});
}
