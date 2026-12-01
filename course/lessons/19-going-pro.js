{
Course.glossary({
  'triangle mesh': 'A surface built from many small triangles that share their corners. Almost every 3D model in films and games is stored this way.',
  'vertex': 'A corner point of a mesh. Besides its position it can carry extra data: a normal, a colour, texture coordinates. Plural: vertices.',
  'barycentric coordinates': 'Three weights (w, u, v) that add up to 1 and describe a point of a triangle as a blend of its corners: P = w·A + u·B + v·C. The point is inside exactly when all three are between 0 and 1.',
  'moller-trumbore': 'The standard ray–triangle intersection algorithm (Tomas Möller and Ben Trumbore, 1997). It solves for the distance t and the barycentric u, v at once with two cross products, four dot products and one division.',
  'smooth shading': 'Blending the normals stored at the vertices across each triangle, so a faceted mesh looks curved. Also called Phong interpolation, after Bui Tuong Phong (1975).',
  'acceleration structure': 'A data structure that lets a ray skip most of the scene instead of testing every object. The common one is the BVH.',
  'bvh': 'Bounding Volume Hierarchy: a tree of boxes. Each node’s box encloses everything below it, so a ray that misses a box can skip the whole subtree. Turns a cost proportional to N into one proportional to log N.',
  'aabb': 'Axis-Aligned Bounding Box: a box whose edges are parallel to the x, y and z axes, stored as two corners min and max. The cheapest shape to test a ray against.',
  'sah': 'Surface Area Heuristic: a smarter way to choose where to split a BVH node. It estimates the cost of a split from the surface area of the child boxes, since a random ray hits a box with probability proportional to its surface area.',
  'uv mapping': 'Assigning each surface point two numbers (u, v) between 0 and 1 that say where to read a flat 2D image (a texture) for that point.',
  'texture': 'An image or a procedural function that gives a material property (colour, roughness, normal…) that varies across a surface.',
  'normal map': 'A texture that stores a tilted normal for each point of a surface. Shading uses the tilted normal, so a flat surface looks bumpy without any extra geometry.',
  'denoiser': 'A filter that removes Monte Carlo noise from a rendered image, ideally without blurring real detail. Modern ones are neural networks (OIDN, OptiX) or edge-aware filters (SVGF).',
  'bilateral filter': 'A blur that averages only neighbours that look similar to the centre pixel, so edges survive. A cross (or joint) bilateral filter judges similarity from separate, noise-free guide images such as normals and depth.',
  'auxiliary buffers': 'Extra images a renderer writes next to the noisy colour: albedo, normal, depth. They are nearly noise-free, so a denoiser can use them to find edges and texture.',
  'restir': 'Reservoir-based SpatioTemporal Importance Resampling (Bitterli et al. 2020). Each pixel keeps one good light sample and shares it with its neighbours and with the next frame, so a few rays per pixel behave like hundreds.',
  'rt cores': 'Dedicated hardware in modern GPUs (NVIDIA since 2018, AMD and Intel since 2020–2022, Apple since 2023) that walks a BVH and tests ray–triangle hits much faster than shader code.',
  'webgpu': 'The modern graphics and compute API of the web, the successor of WebGL. It has compute shaders, so a browser can run a full path tracer with its own BVH.',
  'gltf': 'GL Transmission Format (Khronos, 2017): the standard file format for 3D models on the web. It stores meshes, PBR materials, textures and scenes, often called the JPEG of 3D.',
});

Course.lesson({
  id: 'going-pro',
  num: 19,
  part: 'Going pro',
  title: 'Going pro: triangles, BVHs, textures and denoising',
  minutes: 65,
  summary: 'The tools that turn your path tracer into a real one: triangle meshes, an acceleration structure that makes a million triangles cheap, textures, denoising, and where research and industry are today.',
  goals: [
    'describe any point of a triangle with [[barycentric coordinates]] and intersect a ray with a triangle ([[moller-trumbore|Möller–Trumbore]])',
    'explain why a [[bvh]] makes rendering cost grow like log N, and build one',
    'map an image onto a sphere with [[uv mapping|UV mapping]] and know what a [[normal map]] fakes',
    'know what a [[denoiser]] does, what [[restir|ReSTIR]] and [[rt cores|RT cores]] are, and how production renderers differ from yours',
    'pick your next project and the right book or website for it',
  ],
  blocks: [
    { type: 'h', text: 'Triangles: the shape of everything' },
    { type: 'text', html: `<p>Your renderer knows spheres, planes and boxes. Real models (a car, a face, a teapot) are not built from those. They are a [[triangle mesh]]: tens of thousands to billions of small flat triangles glued along their edges. Triangles win because any surface can be approximated by them, they are always flat (three points define exactly one plane), and the GPU hardware is built around them.</p>
<p>To hit a triangle with a [[ray]], we first need a way to name every point inside it. Take the corners A, B, C. Any point of the triangle's plane is a weighted blend of the three corners, with weights that add up to 1. Those weights are the [[barycentric coordinates]]. Drag the point P around and watch its three weights before reading any formula.</p>` },
    { type: 'widget', title: 'Barycentric coordinates by hand', caption: 'Drag the point P and the three corners. The three tinted pieces are the sub-triangles; each weight is the area of the piece opposite its corner. Drag P outside the triangle and watch one weight go negative.', setup(el, api) {
      const st = { A: [0.16, 0.86], B: [0.84, 0.8], C: [0.46, 0.1], P: [0.47, 0.58], pieces: true };
      const COL = { A: [229, 72, 77], B: [48, 164, 108], C: [62, 99, 221] };
      const ctl = api.controls(el);
      ctl.check({ label: 'Show the three sub-triangles', value: true, onChange: v => { st.pieces = v; f.redraw(); } });
      let ro = null;
      const off = document.createElement('canvas');
      const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const X = p => [p[0] * W, p[1] * H];
        const A = X(st.A), B = X(st.B), C = X(st.C), P = X(st.P);
        const tot = cr(A, B, C);
        const S = 4;
        off.width = Math.ceil(W / S); off.height = Math.ceil(H / S);
        const oc = off.getContext('2d'), img = oc.createImageData(off.width, off.height);
        if (Math.abs(tot) > 1) {
          for (let j = 0; j < off.height; j++) for (let i = 0; i < off.width; i++) {
            const q = [(i + 0.5) * S, (j + 0.5) * S];
            const u = cr(A, q, C) / tot, v = cr(A, B, q) / tot, w = 1 - u - v;
            if (u < 0 || v < 0 || w < 0) continue;
            const k = (j * off.width + i) * 4;
            for (let ch = 0; ch < 3; ch++) img.data[k + ch] = Math.round(255 * Math.pow((w * COL.A[ch] + u * COL.B[ch] + v * COL.C[ch]) / 255, 0.8));
            img.data[k + 3] = 120;
          }
        }
        oc.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, off.width * S, off.height * S);
        const tri = (a, b, c, fill) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath(); g.fillStyle = fill; g.fill(); };
        const u = Math.abs(tot) > 1 ? cr(A, P, C) / tot : 0, v = Math.abs(tot) > 1 ? cr(A, B, P) / tot : 0, w = 1 - u - v;
        if (st.pieces) {
          tri(P, B, C, rgba(COL.A, 0.22)); tri(P, C, A, rgba(COL.B, 0.22)); tri(P, A, B, rgba(COL.C, 0.22));
          [A, B, C].forEach(q => api.line(g, P, q, api.css('--mute'), 1.2, [4, 4]));
        }
        const ink = api.css('--ink');
        g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.closePath(); g.stroke();
        api.knob(g, A, rgba(COL.A, 1)); api.knob(g, B, rgba(COL.B, 1)); api.knob(g, C, rgba(COL.C, 1));
        api.text(g, 'A  (w)', A[0] - 8, A[1] + 20, ink, 'center', 13, 600);
        api.text(g, 'B  (u)', B[0] + 8, B[1] + 20, ink, 'center', 13, 600);
        api.text(g, 'C  (v)', C[0], C[1] - 20, ink, 'center', 13, 600);
        const inside = u >= 0 && v >= 0 && w >= 0;
        api.circle(g, P, 7, ink, inside ? `rgb(${Math.round(w * COL.A[0] + u * COL.B[0] + v * COL.C[0])},${Math.round(w * COL.A[1] + u * COL.B[1] + v * COL.C[1])},${Math.round(w * COL.A[2] + u * COL.B[2] + v * COL.C[2])})` : api.css('--panel'), 2.5);
        api.text(g, 'P', P[0] + 14, P[1] - 12, ink, 'left', 14, 700);
        const neg = [['w', w], ['u', u], ['v', v]].filter(x => x[1] < 0).map(x => x[0]);
        const ar = (a, b, c) => Math.abs(cr(a, b, c)) / 2, sgn = x => (x < 0 ? '−' : '');
        ro.innerHTML = `area(A, B, C) = ${ar(A, B, C).toFixed(0)} px² · piece opposite A: area(P, B, C) = ${sgn(w)}${ar(P, B, C).toFixed(0)} · opposite B: area(P, C, A) = ${sgn(u)}${ar(P, C, A).toFixed(0)} · opposite C: area(P, A, B) = ${sgn(v)}${ar(P, A, B).toFixed(0)}<br>` +
          `w = <b style="color:${rgba(COL.A, 1)}">${w.toFixed(3)}</b> &nbsp; u = <b style="color:${rgba(COL.B, 1)}">${u.toFixed(3)}</b> &nbsp; v = <b style="color:${rgba(COL.C, 1)}">${v.toFixed(3)}</b> &nbsp; w + u + v = ${(w + u + v).toFixed(3)}<br>` +
          (inside ? `P is <b>inside</b>. Its colour is the blend w·red + u·green + v·blue, exactly how a GPU blends vertex data.` : `P is <b>outside</b>: ${neg.join(' and ')} ${neg.length > 1 ? 'are' : 'is'} negative. A ray through this point misses the triangle.`);
      }, { height: 360 });
      ro = api.readout(el);
      const cl = x => Math.min(0.98, Math.max(0.02, x));
      api.drag(f, () => ['P', 'A', 'B', 'C'].map(k => ({ x: st[k][0] * f.W, y: st[k][1] * f.H, set: (x, y) => { st[k] = [cl(x / f.W), cl(y / f.H)]; } })), { radius: 22 });
    } },
    { type: 'text', html: `<p>What you saw, as formulas. Each weight is the area of the piece opposite its corner, divided by the whole area:</p>` },
    { type: 'math', formula: `P = <span class="hl">w</span>·A + <span class="hb">u</span>·B + <span class="hv">v</span>·C        with  <span class="hl">w</span> = 1 − <span class="hb">u</span> − <span class="hv">v</span>

inside the triangle  ⇔  u ≥ 0,  v ≥ 0,  u + v ≤ 1

u = area(P, C, A) / area(A, B, C)     v = area(P, A, B) / area(A, B, C)`,
      legend: [
        ['A, B, C', 'the three corners ([[vertex|vertices]]) of the triangle'],
        ['P', 'a point in the plane of the triangle'],
        ['w, u, v', 'how much of corner A, B and C is in P. At corner B: u = 1, v = 0, w = 0'],
        ['area(…)', 'the area of a small triangle. Each weight is the area of the piece opposite its corner, divided by the whole area'],
      ],
      caption: 'Barycentric coordinates are the reason every mesh attribute (colour, normal, texture position) can be blended smoothly across a triangle.' },
    { type: 'text', html: `<p>Now intersect a ray with a triangle. A point on the ray is <code>O + t·D</code>: start at O, walk t steps along D. A point on the triangle is <code>A + u·E₁ + v·E₂</code>, where <code>E₁ = B − A</code> and <code>E₂ = C − A</code> are the two edges leaving corner A. (That is the same as <code>w·A + u·B + v·C</code>, just regrouped.) A hit is one set of three numbers t, u, v for which both descriptions give the same point. Look for it by hand.</p>` },
    { type: 'widget', title: 'Two descriptions of one point', caption: 'The orange dot walks along the ray (t). The blue dot moves across the triangle’s plane (u along E₁, v along E₂). Move the three sliders until the dots meet. Then switch to the other ray: they still meet, but outside the triangle.', setup(el, api) {
      const V = api.v;
      const A = [-1.2, -0.8, 0], B = [1.4, -0.5, 0], C = [0.1, 1.2, 0], O = [-0.6, 0.4, 3.2];
      const E1 = V.sub(B, A), E2 = V.sub(C, A);
      const aimAt = (u, v) => V.add(A, V.add(V.mul(E1, u), V.mul(E2, v)));
      const rays = { hit: V.normalize(V.sub(aimAt(0.3, 0.35), O)), miss: V.normalize(V.sub(aimAt(0.7, 0.55), O)) };
      const solve = D => { const pv = V.cross(D, E2), det = V.dot(E1, pv), T = V.sub(O, A), qv = V.cross(T, E1); return { u: V.dot(T, pv) / det, v: V.dot(D, qv) / det, t: V.dot(E2, qv) / det }; };
      const st = { ray: 'hit', t: 1.5, u: 0.1, v: 0.6 };
      let sl = {};
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio');
        const s = Math.min(W / 4.4, H / 3.0), cx = W * 0.56, cy = H * 0.48;
        const P = p => [cx + s * (p[0] - 0.45 * p[2]), cy - s * (p[1] - 0.25 * p[2])];
        g.fillStyle = nrm; g.globalAlpha = 0.12; g.beginPath(); [A, B, C].forEach((p, i) => { const q = P(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
        api.arrow(g, P(A), P(B), vio, 2); api.arrow(g, P(A), P(C), vio, 2);
        api.text(g, 'E₁', P(aimAt(0.5, -0.08))[0], P(aimAt(0.5, -0.08))[1] + 6, vio, 'center', 12, 700);
        api.text(g, 'E₂', P(aimAt(-0.1, 0.5))[0] - 8, P(aimAt(-0.1, 0.5))[1], vio, 'right', 12, 700);
        [['A', A], ['B', B], ['C', C]].forEach(([nm, p]) => api.text(g, nm, P(p)[0], P(p)[1] + (nm === 'C' ? -14 : 14), ink, 'center', 12, 700));
        const D = rays[st.ray];
        api.line(g, P(O), P(V.add(O, V.mul(D, 6))), ray, 1.5, [5, 4]);
        api.circle(g, P(O), 5, null, ink); api.text(g, 'O', P(O)[0] - 10, P(O)[1], ink, 'right', 12, 700);
        const R = V.add(O, V.mul(D, st.t)), Q = aimAt(st.u, st.v);
        api.line(g, P(A), P(V.add(A, V.mul(E1, st.u))), nrm, 3); api.line(g, P(V.add(A, V.mul(E1, st.u))), P(Q), nrm, 3);
        api.line(g, P(R), P(Q), mute, 1.2, [3, 3]);
        api.circle(g, P(Q), 6, null, nrm); api.circle(g, P(R), 6, null, ray);
        const gap = V.length(V.sub(R, Q)), w = 1 - st.u - st.v, f3 = p => '(' + p.map(x => x.toFixed(2)).join(', ') + ')';
        ro.innerHTML = `ray point O + t·D = ${f3(O)} + ${st.t.toFixed(2)}·${f3(D)} = <b style="color:${ray}">${f3(R)}</b><br>` +
          `triangle point A + u·E₁ + v·E₂ = <b style="color:${nrm}">${f3(Q)}</b><br>gap between them: <b>${gap.toFixed(3)}</b>` +
          (gap < 0.04 ? ` · <b>they meet</b>: t = ${st.t.toFixed(2)}, u = ${st.u.toFixed(2)}, v = ${st.v.toFixed(2)}, so w = 1 − u − v = ${w.toFixed(2)} → ${st.u >= -0.01 && st.v >= -0.01 && w >= -0.01 ? 'all weights ≥ 0: <b>inside, a hit</b>' : 'a weight is negative: the ray crosses the plane <b>outside</b> the triangle, a miss'}` : '');
      }, { height: 320 });
      const ro = api.readout(el);
      const c = api.controls(el);
      c.select({ label: 'Ray', options: [['hit', 'ray 1'], ['miss', 'ray 2']], value: st.ray, onChange: v => { st.ray = v; f.redraw(); } });
      sl.t = c.slider({ label: 't (along the ray)', min: 0, max: 6, step: 0.01, value: st.t, onInput: v => { st.t = v; f.redraw(); } });
      sl.u = c.slider({ label: 'u (along E₁)', min: -0.5, max: 1.5, step: 0.01, value: st.u, onInput: v => { st.u = v; f.redraw(); } });
      sl.v = c.slider({ label: 'v (along E₂)', min: -0.5, max: 1.5, step: 0.01, value: st.v, onInput: v => { st.v = v; f.redraw(); } });
      c.button({ label: 'Show the solution', onClick: () => { const r = solve(rays[st.ray]); ['t', 'u', 'v'].forEach(k => { st[k] = +r[k].toFixed(2); sl[k].set(st[k]); }); f.redraw(); } });
    } },
    { type: 'text', html: `<p>By hand that is a search in three numbers at once. Each axis (x, y, z) gives one equation, so there are three equations and three unknowns. Tomas Möller and Ben Trumbore found, in 1997, a short recipe that solves them with only cross and dot products. It is still the default in most renderers. You do not need to derive it to use it; the derivation is in the box after the next widget.</p>` },
    { type: 'math', formula: `E₁ = B − A     E₂ = C − A     T = O − A
pv = D × E₂     qv = T × E₁     det = E₁ · pv

u = (T · pv) / det      v = (D · qv) / det      t = (E₂ · qv) / det

hit  ⇔  |det| > ε,  u ≥ 0,  v ≥ 0,  u + v ≤ 1,  t > ε`,
      legend: [
        ['O, D', 'ray origin and direction'],
        ['A, B, C', 'triangle corners'],
        ['E₁, E₂', 'the two triangle edges that start at A'],
        ['T', 'the arrow from corner A to the ray origin'],
        ['pv, qv', 'helper vectors (two cross products), reused for several results'],
        ['det', 'the determinant. Its sign says which side the ray comes from; near 0 means the ray is parallel to the triangle'],
        ['ε', 'a tiny number such as 1e-9 (for det) or 1e-4 (for t, against self-hits)'],
      ] },
    { type: 'widget', title: 'Möller–Trumbore, step by step', caption: 'Drag the aim point (orange) over the triangle’s plane, and change how steeply the ray falls towards it. The readout runs the recipe with the real numbers, in order, and stops at the first test that fails, just like your code will. Lines after the stop are never computed.', setup(el, api) {
      const V = api.v;
      const A = [-1.2, -0.8, 0], B = [1.4, -0.5, 0], C = [0.1, 1.2, 0], O = [-0.6, 0.4, 3.2];
      const st = { aim: [0.15, 0.05], k: 3.2 };
      let geo = null;
      const run = () => {
        const D = V.normalize([st.aim[0] - O[0], st.aim[1] - O[1], -st.k]);
        const E1 = V.sub(B, A), E2 = V.sub(C, A), T = V.sub(O, A);
        const r = { D, E1, E2, T, stop: null };
        r.pv = V.cross(D, E2); r.det = V.dot(E1, r.pv);
        if (Math.abs(r.det) < 1e-9) { r.stop = 'det'; return r; }
        r.u = V.dot(T, r.pv) / r.det;
        if (r.u < 0 || r.u > 1) { r.stop = 'u'; return r; }
        r.qv = V.cross(T, E1); r.v = V.dot(D, r.qv) / r.det;
        if (r.v < 0 || r.u + r.v > 1) { r.stop = 'v'; return r; }
        r.t = V.dot(E2, r.qv) / r.det;
        if (r.t <= 1e-4) { r.stop = 't'; return r; }
        return r;
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), bad = api.css('--bad');
        const s = Math.min(W / 4.4, H / 3.0), cx = W * 0.56, cy = H * 0.48;
        const P = p => [cx + s * (p[0] - 0.45 * p[2]), cy - s * (p[1] - 0.25 * p[2])];
        geo = { cx, cy, s };
        const r = run();
        g.fillStyle = r.stop ? nrm : ok; g.globalAlpha = 0.15; g.beginPath(); [A, B, C].forEach((p, i) => { const q = P(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
        [['A', A], ['B', B], ['C', C]].forEach(([nm, p]) => api.text(g, nm, P(p)[0], P(p)[1] + (nm === 'C' ? -14 : 14), ink, 'center', 12, 700));
        api.line(g, P(O), P(V.add(O, V.mul(r.D, 7))), r.stop ? bad : ray, 1.8, r.stop ? [5, 4] : null);
        api.circle(g, P(O), 5, null, ink); api.text(g, 'O', P(O)[0] - 10, P(O)[1], ink, 'right', 12, 700);
        if (!r.stop) api.circle(g, P(V.add(O, V.mul(r.D, r.t))), 6, null, ok);
        api.knob(g, P([st.aim[0], st.aim[1], 0]), ray);
        const f3 = p => '(' + p.map(x => x.toFixed(2)).join(', ') + ')', n3 = x => x.toFixed(3);
        const L = [`D = ${f3(r.D)} · E₁ = ${f3(r.E1)} · E₂ = ${f3(r.E2)} · T = O − A = ${f3(r.T)}`,
          `pv = D × E₂ = ${f3(r.pv)} · det = E₁ · pv = <b>${n3(r.det)}</b>` + (r.stop === 'det' ? ` → <b style="color:${bad}">|det| ≈ 0: the ray is parallel to the triangle. Stop.</b>` : '')];
        if (r.u !== undefined) L.push(`u = (T · pv) / det = ${n3(V.dot(r.T, r.pv))} / ${n3(r.det)} = <b>${n3(r.u)}</b>` + (r.stop === 'u' ? ` → <b style="color:${bad}">outside [0, 1]. Stop.</b>` : ' ✓'));
        if (r.v !== undefined) L.push(`qv = T × E₁ = ${f3(r.qv)} · v = (D · qv) / det = <b>${n3(r.v)}</b>, u + v = ${n3(r.u + r.v)}` + (r.stop === 'v' ? ` → <b style="color:${bad}">${r.v < 0 ? 'v < 0' : 'u + v > 1'}. Stop.</b>` : ' ✓'));
        if (r.t !== undefined) L.push(`t = (E₂ · qv) / det = <b>${n3(r.t)}</b>` + (r.stop === 't' ? ` → <b style="color:${bad}">behind the origin. Stop.</b>` : ` → <b style="color:${ok}">hit</b> at O + t·D = ${f3(V.add(O, V.mul(r.D, r.t)))}, w = ${n3(1 - r.u - r.v)}`));
        ro.innerHTML = L.join('<br>');
      }, { height: 320 });
      const ro = api.readout(el);
      api.drag(f, () => geo ? [{ x: geo.cx + geo.s * st.aim[0], y: geo.cy - geo.s * st.aim[1], set: (x, y) => { st.aim = [Math.max(-3, Math.min(3, (x - geo.cx) / geo.s)), Math.max(-2, Math.min(2, (geo.cy - y) / geo.s))]; } }] : [], { radius: 24 });
      api.controls(el).slider({ label: 'how steeply the ray falls towards the plane', min: -1, max: 3.2, step: 0.01, value: st.k, onInput: v => { st.k = v; f.redraw(); } });
    } },
    { type: 'callout', kind: 'try', html: '<p>Drag the aim point off the left edge: the recipe stops at u. Off the top-right edge: it stops at v. Slide the steepness to 0: the ray runs parallel to the triangle and det becomes 0. Slide it below 0: the ray points away, and only the last test, t, catches that. Most rays miss most triangles, so in a real scene they usually leave after the first or second test.</p>' },
    { type: 'callout', kind: 'nerd', title: 'Where the recipe comes from', html: `<p>Set the two descriptions equal and move the known parts to the right: <code>−t·D + u·E₁ + v·E₂ = O − A = T</code>. Some amount of each of three arrows (−D, E₁, E₂) must add up to the arrow T: three linear equations in t, u, v.</p>
<p>School algebra solves such a system with <b>Cramer’s rule</b>: each unknown is det(the matrix with that column replaced by T) ÷ det(the matrix). The determinant of three column vectors is the <b>scalar triple product</b> <code>det[a b c] = a · (b × c)</code>, the signed volume of the box spanned by a, b and c. That is why det → 0 for a parallel ray: the three arrows lie flat and the box has no volume.</p>
<p>The triple product can be rotated (<code>a·(b×c) = b·(c×a)</code>) and a sign moved. Written that way, the four determinants share two cross products, <code>pv = D × E₂</code> and <code>qv = T × E₁</code>, which gives exactly the recipe above.</p>` },
    { type: 'callout', kind: 'history', title: 'Why it was a big deal', html: `<p>Older methods first intersected the triangle's plane, then tested whether the point was inside, and stored a precomputed plane equation per triangle. Möller–Trumbore needs nothing but the three corners (the paper is titled <i>Fast, Minimum Storage Ray/Triangle Intersection</i>), and it hands you u and v for free, which you will need for smooth normals and textures.</p>` },
    { type: 'code', id: 'hit-triangle', title: 'A ray meets a triangle', canvas: [320, 180],
      task: `<p>Write <code>hitTriangle(o, d, a, b, c)</code> using Möller–Trumbore. Return <code>{ t, u, v }</code> for a hit with <code>t &gt; 1e-4</code>, or <code>null</code> for a miss. Accept hits from both sides (do not reject a negative det, only a tiny one).</p>
<p>The render code is already there: it draws an octahedron (8 triangles) and colours each point by its barycentric weights, red for corner A, green for B, blue for C, with white edges where one weight is near 0.</p>`,
      prelude: `// From lesson 4: the camera.
function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  var aspect = width / height;
  var px = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  var py = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, px), mul(cam.up, py)))) };
}
// A "gem": an octahedron with 6 corners and 8 triangles, turned around the vertical axis.
function makeGem(center, size, turn) {
  var c = Math.cos(turn), s = Math.sin(turn);
  var P = [[1, 0, 0], [-1, 0, 0], [0, 1.4, 0], [0, -1.4, 0], [0, 0, 1], [0, 0, -1]].map(function (v) {
    return add(center, mul([v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c], size));
  });
  var F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
  return F.map(function (f) { return [P[f[0]], P[f[1]], P[f[2]]]; });
}`,
      starter: `function hitTriangle(o, d, a, b, c) {
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  // TODO 1: pv = d × e2, det = e1 · pv. If |det| < 1e-9, return null.
  // TODO 2: tv = o − a, u = (tv · pv) / det. If u is outside [0, 1], return null.
  // TODO 3: qv = tv × e1, v = (d · qv) / det. If v < 0 or u + v > 1, return null.
  // TODO 4: t = (e2 · qv) / det. If t <= 1e-4, return null.
  return null;
}

const cam = makeCamera([0, 0.8, 5], [0, 0, 0], 40);
const gem = makeGem([0, 0, 0], 1.15, 0.5);
const light = normalize([-0.4, 0.8, 0.6]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  let best = null, bestTri = null;
  for (const tri of gem) {
    const h = hitTriangle(o, d, tri[0], tri[1], tri[2]);
    if (h && (!best || h.t < best.t)) { best = h; bestTri = tri; }
  }
  if (!best) return mix([0.03, 0.035, 0.05], [0.16, 0.19, 0.26], y / height);
  const w = 1 - best.u - best.v;
  if (Math.min(w, best.u, best.v) < 0.02) return [1, 1, 1];
  const n = normalize(cross(sub(bestTri[1], bestTri[0]), sub(bestTri[2], bestTri[0])));
  const shade = 0.35 + 0.65 * Math.abs(dot(n, light));
  return mul([w, best.u, best.v], shade);
}, { gamma: true });`,
      solution: `function hitTriangle(o, d, a, b, c) {
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const pv = cross(d, e2);
  const det = dot(e1, pv);
  if (Math.abs(det) < 1e-9) return null;        // ray parallel to the triangle
  const inv = 1 / det;
  const tv = sub(o, a);
  const u = dot(tv, pv) * inv;
  if (u < 0 || u > 1) return null;
  const qv = cross(tv, e1);
  const v = dot(d, qv) * inv;
  if (v < 0 || u + v > 1) return null;
  const t = dot(e2, qv) * inv;
  if (t <= 1e-4) return null;                   // behind the origin (or a self-hit)
  return { t, u, v };
}

const cam = makeCamera([0, 0.8, 5], [0, 0, 0], 40);
const gem = makeGem([0, 0, 0], 1.15, 0.5);
const light = normalize([-0.4, 0.8, 0.6]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  let best = null, bestTri = null;
  for (const tri of gem) {
    const h = hitTriangle(o, d, tri[0], tri[1], tri[2]);
    if (h && (!best || h.t < best.t)) { best = h; bestTri = tri; }
  }
  if (!best) return mix([0.03, 0.035, 0.05], [0.16, 0.19, 0.26], y / height);
  const w = 1 - best.u - best.v;
  if (Math.min(w, best.u, best.v) < 0.02) return [1, 1, 1];
  const n = normalize(cross(sub(bestTri[1], bestTri[0]), sub(bestTri[2], bestTri[0])));
  const shade = 0.35 + 0.65 * Math.abs(dot(n, light));
  return mul([w, best.u, best.v], shade);
}, { gamma: true });`,
      hints: [
        'Follow the TODOs in order; each one is one or two lines with <code>cross</code>, <code>dot</code> and <code>sub</code>.',
        'Compute <code>const inv = 1 / det</code> once, then multiply: <code>u = dot(tv, pv) * inv</code>, <code>v = dot(d, qv) * inv</code>, <code>t = dot(e2, qv) * inv</code>.',
        'Order matters for early exits: <code>pv = cross(d, e2)</code>, <code>det = dot(e1, pv)</code>, <code>tv = sub(o, a)</code>, <code>u</code>, then <code>qv = cross(tv, e1)</code>, <code>v</code>, <code>t</code>. Return <code>{ t, u, v }</code>.',
      ],
      slots: [
        { find: `  // TODO 1: pv = d × e2, det = e1 · pv. If |det| < 1e-9, return null.`, options: [
          'const pv = cross(d, e2);\nconst det = dot(e1, pv);\nif (Math.abs(det) < 1e-9) return null;',
          'const pv = cross(d, e2);\nconst det = dot(e1, pv);\nif (det < 1e-9) return null;',
          'const pv = cross(e2, d);\nconst det = dot(e1, pv);\nif (Math.abs(det) < 1e-9) return null;',
          'const pv = cross(d, e2);\nconst det = dot(d, pv);\nif (Math.abs(det) < 1e-9) return null;',
        ] },
        { find: `  // TODO 2: tv = o − a, u = (tv · pv) / det. If u is outside [0, 1], return null.`, options: [
          'const tv = sub(o, a);\nconst u = dot(tv, pv) / det;\nif (u < 0 || u > 1) return null;',
          'const tv = sub(a, o);\nconst u = dot(tv, pv) / det;\nif (u < 0 || u > 1) return null;',
          'const tv = sub(o, a);\nconst u = dot(tv, pv);\nif (u < 0 || u > 1) return null;',
          'const tv = sub(o, b);\nconst u = dot(tv, pv) / det;\nif (u < 0 || u > 1) return null;',
        ] },
        { find: `  // TODO 3: qv = tv × e1, v = (d · qv) / det. If v < 0 or u + v > 1, return null.`, options: [
          'const qv = cross(tv, e1);\nconst v = dot(d, qv) / det;\nif (v < 0 || u + v > 1) return null;',
          'const qv = cross(tv, e1);\nconst v = dot(d, qv) / det;\nif (v < 0 || v > 1) return null;',
          'const qv = cross(e1, tv);\nconst v = dot(d, qv) / det;\nif (v < 0 || u + v > 1) return null;',
          'const qv = cross(tv, e2);\nconst v = dot(d, qv) / det;\nif (v < 0 || u + v > 1) return null;',
        ] },
        { find: `  // TODO 4: t = (e2 · qv) / det. If t <= 1e-4, return null.
  return null;`, options: [
          'const t = dot(e2, qv) / det;\nif (t <= 1e-4) return null;\nreturn { t, u, v };',
          'const t = dot(e1, qv) / det;\nif (t <= 1e-4) return null;\nreturn { t, u, v };',
          'const t = dot(e2, qv) / det;\nif (t > 1e-4) return null;\nreturn { t, u, v };',
          'const t = dot(e2, qv) / det;\nif (t <= 1e-4) return null;\nreturn { t, u: v, v: u };',
        ] },
      ],
      check: `const A = [-1, -1, -5], B = [1, -1, -5], C = [0, 1, -5];
const h1 = hitTriangle([0, 0, 0], [0, 0, -1], A, B, C);
expect(h1 && near(h1.t, 5), 'A ray straight down −z hits the triangle at z = −5, so t = 5');
expect(h1 && near(h1.u, 0.25) && near(h1.v, 0.5), 'The hit point (0, 0, −5) has u = 0.25, v = 0.5 (it equals 0.25·A + 0.25·B + 0.5·C)');
expect(hitTriangle([0, 0, 0], normalize([1, 0, -1]), A, B, C) === null, 'A ray that passes the triangle’s plane at x = 5 misses: null');
expect(hitTriangle([0, 0, 0], normalize([0.9, 0.9, -5]), A, B, C) === null, 'A ray just beyond edge BC (u + v > 1) misses: null');
expect(hitTriangle([0, 0, -10], [0, 0, -1], A, B, C) === null, 'A triangle behind the ray origin (t < 0) is not a hit');
expect(hitTriangle([0, 0, 0], [1, 0, 0], A, B, C) === null, 'A ray parallel to the triangle never hits it (det = 0)');
const h2 = hitTriangle([0, 0, 0], [0, 0, -1], A, C, B);
expect(h2 && near(h2.t, 5) && near(h2.u, 0.5) && near(h2.v, 0.25), 'With the corners in the other order (A, C, B) the ray still hits, now from the back: u and v swap roles');`,
    },
    { type: 'quiz', q: 'Möller–Trumbore computes u = 0.7 and v = 0.4 for some ray and triangle. What happened?', options: [
      { text: 'A hit, 70% of the way from A to B', why: 'The weight of corner A is w = 1 − u − v = −0.1, which is negative. A negative weight means outside.' },
      'A miss: u + v = 1.1 > 1, so the point lies beyond the edge BC, outside the triangle',
      { text: 'A hit, as long as t is positive', why: 't only tells whether the plane is in front of the ray. The point in the plane must also be inside the triangle.' },
      { text: 'The ray is parallel to the triangle', why: 'Parallel rays are caught earlier by det ≈ 0; here det was fine and u, v were computed.' },
    ], answer: 1, explain: 'Inside means all three weights are ≥ 0. With u + v = 1.1, w = −0.1: the point is on the far side of the edge between B and C.' },

    { type: 'h', text: 'Meshes and smooth normals' },
    { type: 'text', html: `<p>A mesh file stores two lists. A list of [[vertex|vertices]] (positions, plus optional normals and texture coordinates) and a list of triangles, each just three indices into the vertex list. Sharing vertices saves memory: a closed mesh has about twice as many triangles as vertices. Common formats are OBJ (1990s, plain text, easy to parse) and [[gltf|glTF]] (the modern standard, with PBR materials).</p>
<p>A sphere made of 200 triangles looks faceted if every triangle uses its own flat normal. The fix is to store a normal at each vertex (the average of the surrounding face normals, or the exact normal of the original surface) and blend them across the triangle with the barycentric weights you just computed. This is [[smooth shading]]. Here is the idea in 2D, where a “triangle” is a straight segment with two ends.</p>` },
    { type: 'widget', title: 'Flat versus smooth normals', caption: 'A circle approximated by straight segments (a 2D “mesh”). The thick outline is shaded by how much each point faces the light. Drag the light. With flat normals every segment has one brightness; with smooth normals the brightness flows continuously. The outline itself stays a polygon either way. The violet dot is a point on the first segment: its blended normal is in the readout.', setup(el, api) {
      const st = { n: 7, smooth: false, L: [0.82, 0.14], s: 0.3 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'Segments', min: 3, max: 40, step: 1, value: st.n, format: v => String(v), onInput: v => { st.n = v; f.redraw(); } });
      ctl.select({ label: 'Normals', options: [['flat', 'flat (one per segment)'], ['smooth', 'smooth (blended vertex normals)']], value: 'flat', onChange: v => { st.smooth = v === 'smooth'; f.redraw(); } });
      ctl.slider({ label: 'violet point along its segment', min: 0, max: 1, step: 0.01, value: st.s, onInput: v => { st.s = v; f.redraw(); } });
      const ro = api.readout(el);
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const cx = W * 0.5, cy = H * 0.54, R = Math.min(W, H) * 0.32;
        const Lp = [st.L[0] * W, st.L[1] * H];
        api.circle(g, [cx, cy], R, api.css('--line'), null, 1.5);
        const n = st.n, M = 24;
        const ang = k => -Math.PI / 2 + 2 * Math.PI * k / n;
        const nrm = api.css('--nrm');
        for (let k = 0; k < n; k++) {
          const a0 = ang(k), a1 = ang(k + 1);
          const V0 = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)], V1 = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
          const N0 = [Math.cos(a0), Math.sin(a0)], N1 = [Math.cos(a1), Math.sin(a1)];
          const am = (a0 + a1) / 2, NF = [Math.cos(am), Math.sin(am)];
          for (let j = 0; j < M; j++) {
            const s0 = j / M, s1 = (j + 1) / M, sm = (j + 0.5) / M;
            const p0 = [V0[0] + (V1[0] - V0[0]) * s0, V0[1] + (V1[1] - V0[1]) * s0];
            const p1 = [V0[0] + (V1[0] - V0[0]) * s1, V0[1] + (V1[1] - V0[1]) * s1];
            const pm = [V0[0] + (V1[0] - V0[0]) * sm, V0[1] + (V1[1] - V0[1]) * sm];
            let nn = NF;
            if (st.smooth) { const bx = N0[0] * (1 - sm) + N1[0] * sm, by = N0[1] * (1 - sm) + N1[1] * sm, l = Math.hypot(bx, by); nn = [bx / l, by / l]; }
            const lx = Lp[0] - pm[0], ly = Lp[1] - pm[1], ll = Math.hypot(lx, ly) || 1;
            const b = Math.max(0, (nn[0] * lx + nn[1] * ly) / ll);
            const v = Math.pow(0.04 + 0.96 * b, 1 / 2.2);
            g.strokeStyle = `rgb(${Math.round(255 * v)},${Math.round(225 * v)},${Math.round(170 * v)})`;
            g.lineWidth = 16; g.lineCap = 'butt';
            const ex = (V1[0] - V0[0]) / M * 0.15, ey = (V1[1] - V0[1]) / M * 0.15;
            g.beginPath(); g.moveTo(p0[0] - ex, p0[1] - ey); g.lineTo(p1[0] + ex, p1[1] + ey); g.stroke();
            if (j % 8 === 4 || (!st.smooth && j === M / 2)) {
              if (st.smooth || j === M / 2) api.arrow(g, pm, [pm[0] + nn[0] * 30, pm[1] + nn[1] * 30], nrm, 1.6);
            }
          }
          api.circle(g, V0, 3.5, null, api.css('--ink'));
        }
        const glow = g.createRadialGradient(Lp[0], Lp[1], 0, Lp[0], Lp[1], 34);
        glow.addColorStop(0, 'rgba(255,220,140,0.9)'); glow.addColorStop(1, 'rgba(255,220,140,0)');
        g.fillStyle = glow; g.beginPath(); g.arc(Lp[0], Lp[1], 34, 0, 7); g.fill();
        api.knob(g, Lp, '#f5b301');
        api.text(g, 'light', Lp[0], Lp[1] + 22, api.css('--ink'), 'center');
        api.text(g, st.smooth ? 'smooth: normals blend between vertices' : 'flat: one normal per segment', 12, H - 14, api.css('--mute'), 'left', 12);
        const b0 = ang(0), b1 = ang(1), N0 = [Math.cos(b0), Math.sin(b0)], N1 = [Math.cos(b1), Math.sin(b1)], NF = [Math.cos((b0 + b1) / 2), Math.sin((b0 + b1) / 2)];
        const Pm = [cx + R * (N0[0] * (1 - st.s) + N1[0] * st.s), cy + R * (N0[1] * (1 - st.s) + N1[1] * st.s)];
        const bl = [N0[0] * (1 - st.s) + N1[0] * st.s, N0[1] * (1 - st.s) + N1[1] * st.s], len = Math.hypot(bl[0], bl[1]), nn = [bl[0] / len, bl[1] / len];
        const vio = api.css('--vio');
        api.arrow(g, Pm, [Pm[0] + (st.smooth ? nn : NF)[0] * 44, Pm[1] + (st.smooth ? nn : NF)[1] * 44], vio, 2.2);
        api.circle(g, Pm, 5, api.css('--panel'), vio, 2);
        const f2 = p => `(${p[0].toFixed(3)}, ${-p[1] === 0 ? '0.000' : (-p[1]).toFixed(3)})`;
        ro.innerHTML = `violet point: weights ${(1 - st.s).toFixed(2)} for the left vertex, ${st.s.toFixed(2)} for the right one<br>` +
          `blend = ${(1 - st.s).toFixed(2)}·${f2(N0)} + ${st.s.toFixed(2)}·${f2(N1)} = ${f2(bl)}, length <b>${len.toFixed(3)}</b> (shorter than 1) → normalize → <b>${f2(nn)}</b><br>` +
          `flat normal of the whole segment: ${f2(NF)} ${st.smooth ? '(not used now)' : '(used now)'}`;
      }, { height: 340 });
      api.drag(f, () => [{ x: st.L[0] * f.W, y: st.L[1] * f.H, set: (x, y) => { st.L = [Math.min(0.98, Math.max(0.02, x / f.W)), Math.min(0.98, Math.max(0.02, y / f.H))]; } }]);
    } },
    { type: 'text', html: `<p>On a triangle there are three vertex normals and three weights instead of two, but the rule is the same: blend, then normalize.</p>` },
    { type: 'math', formula: `n(P) = normalize( <span class="hl">w</span>·n_A + <span class="hb">u</span>·n_B + <span class="hv">v</span>·n_C )`,
      legend: [
        ['n_A, n_B, n_C', 'the normals stored at the three vertices'],
        ['w, u, v', 'the barycentric weights of the hit point, straight from Möller–Trumbore'],
        ['normalize', 'a blend of unit vectors is shorter than 1 (you saw it in the readout), so it must be made unit length again'],
      ],
      caption: 'The same formula blends any per-vertex data: colours, texture coordinates, tangents.' },
    { type: 'callout', kind: 'warn', title: 'Two normals, two jobs', html: `<p>Keep both normals. Use the <b>smooth (shading) normal</b> for the BRDF and the cosine. Use the <b>geometric normal</b> (from <code>cross(e1, e2)</code>) to offset the next ray origin and to decide which side of the surface you are on. If you offset along the shading normal, rays near the silhouette can start below the real triangle and produce black spots or light leaks. Production renderers spend real effort on this “shading normal problem”.</p>` },
    { type: 'callout', kind: 'history', title: 'Gouraud and Phong', html: `<p>Henri Gouraud (1971) computed lighting at the vertices and blended the resulting <i>colours</i>, which smears highlights. Bui Tuong Phong (1975) blended the <i>normals</i> instead and lit every pixel, which keeps highlights round. Phong also gave his name to a reflection model; both ideas come from the same University of Utah lab that produced texture mapping, the Utah teapot and the founders of Pixar and Adobe.</p>` },

    { type: 'h', text: 'Acceleration structures: the BVH' },
    { type: 'text', html: `<p>Your <code>intersect</code> tests every object for every ray. That is fine for 7 spheres. A film asset has millions of triangles, and a 1920×1080 image at 256 samples with 5 bounces needs about 2.6 billion rays. Testing every triangle for every ray would take months.</p>
<p>The fix is an [[acceleration structure]]. The winner today is the [[bvh]]: wrap the whole scene in a box, split the objects into two groups, wrap each group in its own box, and repeat until each box holds one or two objects. To trace a ray, test the top box; if the ray misses a box, it cannot hit anything inside, so the whole branch is skipped. Each level halves the candidates, so the work grows with the <b>depth</b> of the tree, which is log₂ N.</p>` },
    { type: 'math', formula: `brute force:   cost ≈ N tests per ray
BVH:           cost ≈ c · log₂ N tests per ray

N = 1 000          log₂ N ≈ 10
N = 1 000 000      log₂ N ≈ 20
N = 1 000 000 000  log₂ N ≈ 30`,
      legend: [
        ['N', 'number of objects (triangles) in the scene'],
        ['log₂ N', 'how many times you can halve N before reaching 1: the depth of a balanced tree'],
        ['c', 'a small constant: a ray usually visits a few branches, not exactly one path'],
      ],
      caption: 'A thousand times more triangles costs only about ten more box tests. This is why a path tracer can render a billion-triangle scene at all.' },
    { type: 'widget', title: 'Build a BVH and count the tests', caption: 'Each circle is an object. The tree splits the objects in half along the longer side of each box, until a box holds at most two. Drag the orange origin and the blue aim point. Orange boxes were entered by the ray, dashed red boxes were tested and missed (everything inside them was skipped). Outlined circles are the only objects actually tested.', setup(el, api) {
      const st = { lg: 6, seed: 3, O: [0.04, 0.9], T: [0.96, 0.25], show: 'tested', level: 2 };
      const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      let norm = [];
      const gen = () => { const r = rng(st.seed * 7919 + st.lg * 31); norm = []; const n = 1 << st.lg; for (let i = 0; i < n; i++) norm.push([0.03 + 0.94 * r(), 0.05 + 0.9 * r(), 0.35 + 0.65 * r()]); };
      gen();
      const ctl = api.controls(el);
      ctl.slider({ label: 'Objects', min: 3, max: 11, step: 1, value: st.lg, format: v => String(1 << v), onInput: v => { st.lg = v; gen(); f.redraw(); } });
      const sel = ctl.select({ label: 'Boxes', options: [['tested', 'tested by this ray'], ['level', 'one tree level'], ['all', 'the whole tree'], ['none', 'hide']], value: st.show, onChange: v => { st.show = v; f.redraw(); } });
      ctl.slider({ label: 'Tree level', min: 0, max: 10, step: 1, value: st.level, format: v => String(v), onInput: v => { st.level = v; st.show = 'level'; sel.input.value = 'level'; f.redraw(); } });
      ctl.button({ label: 'New random scene', onClick: () => { st.seed++; gen(); f.redraw(); } });
      let ro = null;
      const hitC = (o, d, p) => { const ox = o[0] - p.c[0], oy = o[1] - p.c[1], b = ox * d[0] + oy * d[1], q = b * b - (ox * ox + oy * oy - p.r * p.r); if (q < 0) return Infinity; const s = Math.sqrt(q); let t = -b - s; if (t > 1e-6) return t; t = -b + s; return t > 1e-6 ? t : Infinity; };
      const slab = (o, d, nd) => { let t0 = 0, t1 = Infinity; for (let i = 0; i < 2; i++) { const inv = 1 / d[i]; let a = (nd.min[i] - o[i]) * inv, b = (nd.max[i] - o[i]) * inv; if (a > b) { const tmp = a; a = b; b = tmp; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); } return t0 <= t1 ? t0 : Infinity; };
      function build(items, depth, all) {
        const nd = { min: [Infinity, Infinity], max: [-Infinity, -Infinity], depth };
        for (const p of items) for (let i = 0; i < 2; i++) { nd.min[i] = Math.min(nd.min[i], p.c[i] - p.r); nd.max[i] = Math.max(nd.max[i], p.c[i] + p.r); }
        all.push(nd);
        if (items.length <= 2) { nd.prims = items; return nd; }
        const ax = (nd.max[0] - nd.min[0]) >= (nd.max[1] - nd.min[1]) ? 0 : 1;
        items.sort((a, b) => a.c[ax] - b.c[ax]);
        const mid = items.length >> 1;
        nd.left = build(items.slice(0, mid), depth + 1, all);
        nd.right = build(items.slice(mid), depth + 1, all);
        return nd;
      }
      function trace(root, o, d, record) {
        const r = { best: Infinity, hit: null, box: 1, prim: 0, visited: [], missed: [], tested: [] };
        const t0 = slab(o, d, root);
        if (t0 === Infinity) { if (record) r.missed.push(root); return r; }
        const stack = [[root, t0]];
        while (stack.length) {
          const [nd, te] = stack.pop();
          if (te >= r.best) continue;
          if (record) r.visited.push(nd);
          if (nd.prims) {
            for (const p of nd.prims) { r.prim++; if (record) r.tested.push(p); const t = hitC(o, d, p); if (t < r.best) { r.best = t; r.hit = p; } }
            continue;
          }
          const tl = slab(o, d, nd.left), tr = slab(o, d, nd.right);
          r.box += 2;
          if (record) { if (tl === Infinity) r.missed.push(nd.left); if (tr === Infinity) r.missed.push(nd.right); }
          const kids = [[nd.left, tl], [nd.right, tr]].filter(k => k[1] < Infinity).sort((a, b) => b[1] - a[1]);
          for (const k of kids) stack.push(k);
        }
        return r;
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const n = norm.length, R0 = Math.sqrt(0.12 * W * H / (Math.PI * n));
        const prims = norm.map(q => ({ c: [q[0] * W, q[1] * H], r: Math.max(1.5, R0 * q[2]) }));
        const all = [];
        const root = build(prims.slice(), 0, all);
        const maxDepth = all.reduce((m, nd) => Math.max(m, nd.depth), 0);
        const O = [st.O[0] * W, st.O[1] * H], T = [st.T[0] * W, st.T[1] * H];
        const dl = Math.hypot(T[0] - O[0], T[1] - O[1]) || 1, d = [(T[0] - O[0]) / dl, (T[1] - O[1]) / dl];
        const res = trace(root, O, d, true);
        let bt = Infinity; for (const p of prims) bt = Math.min(bt, hitC(O, d, p));
        const vio = api.css('--vio'), ray = api.css('--ray'), mute = api.css('--mute'), ok = api.css('--ok'), bad = api.css('--bad'), ink = api.css('--ink');
        const rect = (nd, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.strokeRect(nd.min[0], nd.min[1], nd.max[0] - nd.min[0], nd.max[1] - nd.min[1]); g.setLineDash([]); };
        if (st.show === 'all') { g.globalAlpha = 0.75; all.forEach(nd => rect(nd, vio, Math.max(0.6, 2.4 - nd.depth * 0.3))); g.globalAlpha = 1; }
        if (st.show === 'level') all.filter(nd => nd.depth === st.level || (nd.prims && nd.depth < st.level)).forEach(nd => rect(nd, vio, 1.8));
        const tested = new Set(res.tested);
        g.globalAlpha = 0.55; prims.forEach(p => { if (!tested.has(p)) api.circle(g, p.c, p.r, null, mute); }); g.globalAlpha = 1;
        prims.forEach(p => { if (tested.has(p)) api.circle(g, p.c, p.r, ink, null, 1.6); });
        if (st.show === 'tested') { res.missed.forEach(nd => rect(nd, bad, 1, [4, 4])); res.visited.forEach(nd => rect(nd, ray, 1.5)); }
        const far = W + H;
        const end = res.best < Infinity ? [O[0] + d[0] * res.best, O[1] + d[1] * res.best] : [O[0] + d[0] * far, O[1] + d[1] * far];
        api.line(g, O, end, ray, 2.5);
        if (res.hit) { api.circle(g, res.hit.c, res.hit.r, ok, ok, 2); api.circle(g, end, 4, null, ink); }
        api.knob(g, O, ray); api.knob(g, T, api.css('--nrm'));
        api.text(g, 'origin', O[0] + 12, O[1] - 14, ink, 'left', 12);
        api.text(g, 'aim', T[0] + 12, T[1] - 14, ink, 'left', 12);
        const K = 300, rr = rng(12345);
        let avg = 0;
        for (let k = 0; k < K; k++) { const o = [rr() * W, rr() * H], a = rr() * Math.PI * 2, r = trace(root, o, [Math.cos(a), Math.sin(a)], false); avg += r.box + r.prim; }
        avg /= K;
        const tot = res.box + res.prim, same = (bt === Infinity && res.best === Infinity) || Math.abs(bt - res.best) < 1e-6;
        ro.innerHTML = `<b>This ray.</b> Without a BVH: ${n} circle tests. With the BVH: ${res.box} box tests + ${res.prim} circle tests = <b>${tot}</b>${tot < n ? ` (${(n / tot).toFixed(1)}× less work)` : ''}. ${same ? 'Same nearest hit as brute force.' : 'Different hit from brute force (should not happen).'}<br>` +
          `<b>Average over ${K} random rays:</b> ${avg.toFixed(1)} tests instead of ${n}. Tree depth ${maxDepth}, log₂ ${n} = ${Math.log2(n)}. Double the objects and the depth grows by one.`;
      }, { height: 380 });
      ro = api.readout(el);
      const cl = x => Math.min(0.99, Math.max(0.01, x));
      api.drag(f, () => [{ x: st.O[0] * f.W, y: st.O[1] * f.H, set: (x, y) => { st.O = [cl(x / f.W), cl(y / f.H)]; } }, { x: st.T[0] * f.W, y: st.T[1] * f.H, set: (x, y) => { st.T = [cl(x / f.W), cl(y / f.H)]; } }], { radius: 24 });
    } },
    { type: 'text', html: `<p>Every node of a BVH is an [[aabb]]: a box with edges along the axes, stored as two corners <code>min</code> and <code>max</code>. Testing a ray against it is the <b>slab test</b> from lesson 6’s <code>hitBox</code>: a box is the overlap of three “slabs” (the region between two parallel planes), and the ray is inside the box exactly while it is inside all three slabs at once. Here is a quick 2D refresher with two slabs; in 3D there is one more.</p>` },
    { type: 'widget', title: 'Slabs, one axis at a time', caption: 'The blue band is the x-slab, the violet band the y-slab; the box is where they overlap. Drag the ray’s origin and aim point. The marks on the ray show where it enters and leaves each slab; the green piece is where it is inside both.', setup(el, api) {
      const MN = [-1, -0.6], MX = [1.2, 0.8];
      const st = { O: [-2.4, -1.3], T: [0.4, 0.3] };
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), ray = api.css('--ray');
        const s = Math.min(W / 6.4, H / 3.8), cx = W / 2, cy = H / 2;
        const P = p => [cx + s * p[0], cy - s * p[1]];
        geo = { s, cx, cy };
        g.fillStyle = nrm; g.globalAlpha = 0.12; g.fillRect(P(MN)[0], 0, s * (MX[0] - MN[0]), H); g.globalAlpha = 1;
        g.fillStyle = vio; g.globalAlpha = 0.12; g.fillRect(0, P(MX)[1], W, s * (MX[1] - MN[1])); g.globalAlpha = 1;
        g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(P(MN)[0], P(MX)[1], s * (MX[0] - MN[0]), s * (MX[1] - MN[1]));
        api.text(g, 'x-slab', P(MN)[0] + 6, 12, nrm, 'left', 11, 600);
        api.text(g, 'y-slab', 8, P(MX)[1] - 9, vio, 'left', 11, 600);
        const dl = Math.hypot(st.T[0] - st.O[0], st.T[1] - st.O[1]) || 1, D = [(st.T[0] - st.O[0]) / dl, (st.T[1] - st.O[1]) / dl];
        const ts = [0, 1].map(i => { const inv = 1 / D[i]; let a = (MN[i] - st.O[i]) * inv, b = (MX[i] - st.O[i]) * inv; if (a > b) [a, b] = [b, a]; return [a, b]; });
        const tE = Math.max(ts[0][0], ts[1][0]), tX = Math.min(ts[0][1], ts[1][1]), hit = tE <= tX && tX >= 0;
        const at = t => P([st.O[0] + D[0] * t, st.O[1] + D[1] * t]);
        api.line(g, P(st.O), at(12), ray, 1.5);
        if (hit) api.line(g, at(Math.max(tE, 0)), at(tX), ok, 5);
        [[ts[0], nrm], [ts[1], vio]].forEach(([[a, b], col]) => [a, b].forEach(t => { if (isFinite(t) && t > -20 && t < 20) api.circle(g, at(t), 5, api.css('--panel'), col, 2); }));
        api.knob(g, P(st.O), ink); api.knob(g, P(st.T), ray);
        api.text(g, 'O', P(st.O)[0] - 12, P(st.O)[1], ink, 'right', 12, 700);
        const n2 = x => isFinite(x) ? x.toFixed(2) : (x > 0 ? '+∞' : '−∞');
        ro.innerHTML = `x-slab: the ray is inside for t from <b style="color:${nrm}">${n2(ts[0][0])}</b> to <b style="color:${nrm}">${n2(ts[0][1])}</b> · y-slab: from <b style="color:${vio}">${n2(ts[1][0])}</b> to <b style="color:${vio}">${n2(ts[1][1])}</b><br>` +
          `t_enter = the later entry = max(${n2(ts[0][0])}, ${n2(ts[1][0])}) = <b>${n2(tE)}</b> · t_exit = the earlier exit = min(${n2(ts[0][1])}, ${n2(ts[1][1])}) = <b>${n2(tX)}</b><br>` +
          (hit ? `t_enter ≤ t_exit and t_exit ≥ 0: <b style="color:${ok}">hit</b>, entering at t = ${n2(Math.max(tE, 0))}${tE < 0 ? ' (the origin is already inside)' : ''}` : tE > tX ? `t_enter > t_exit: the ray leaves one slab before it enters the other. <b>Miss.</b>` : `t_exit < 0: the box is behind the origin. <b>Miss.</b>`);
      }, { height: 300 });
      const ro = api.readout(el);
      const inv = (x, y) => [(x - geo.cx) / geo.s, (geo.cy - y) / geo.s];
      api.drag(f, () => geo ? [{ x: geo.cx + geo.s * st.O[0], y: geo.cy - geo.s * st.O[1], set: (x, y) => { st.O = inv(x, y); } }, { x: geo.cx + geo.s * st.T[0], y: geo.cy - geo.s * st.T[1], set: (x, y) => { const q = inv(x, y); if (Math.hypot(q[0] - st.O[0], q[1] - st.O[1]) > 0.05) st.T = q; } }] : [], { radius: 24 });
    } },
    { type: 'callout', kind: 'try', html: '<p>Aim the ray so it passes just above the box: it enters the x-slab but leaves the y-slab first, so t_enter &gt; t_exit. Drag the origin inside the box: t_enter becomes negative and the hit is at 0. Make the ray almost horizontal, inside the y-slab: its y interval stretches towards −∞ … +∞ (inside almost forever), and the x-slab alone decides.</p>' },
    { type: 'math', formula: `for each axis i ∈ {x, y, z}:
    t₁ = (min_i − O_i) / D_i       t₂ = (max_i − O_i) / D_i

t_enter = max over the axes of  min(t₁, t₂)
t_exit  = min over the axes of  max(t₁, t₂)

hit  ⇔  t_enter ≤ t_exit  and  t_exit ≥ 0`,
      legend: [
        ['min, max', 'the two opposite corners of the box'],
        ['O, D', 'ray origin and direction'],
        ['t₁, t₂', 'where the ray crosses the two planes of one slab'],
        ['t_enter', 'the ray is inside every slab only after the last entry'],
        ['t_exit', '…and only until the first exit'],
      ],
      caption: 'When D_i = 0, 1 / D_i is ±Infinity in JavaScript and GLSL, and the formulas still give the right answer (the ray is either always or never inside that slab). That is why renderers precompute 1 / D once per ray.' },
    { type: 'code', id: 'hit-aabb', title: 'The slab test', canvas: [320, 180],
      task: `<p>Write <code>hitAABB(o, d, box)</code> for <code>box = { min, max }</code>. Return the distance where the ray <b>enters</b> the box, <code>0</code> if the origin is already inside, or <code>Infinity</code> if the ray misses (or the box is entirely behind the origin).</p>
<p>The render code draws a small city of 37 boxes using only your function: the nearest box per pixel, and a shadow ray toward the sun.</p>`,
      prelude: `function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  var aspect = width / height;
  var px = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  var py = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, px), mul(cam.up, py)))) };
}
// A 6×6 block of towers on a ground slab. Deterministic "random" heights.
function makeCity() {
  var boxes = [{ min: [-9, -0.3, -9], max: [9, 0, 9], color: [0.55, 0.52, 0.48] }];
  var palette = [[0.85, 0.82, 0.76], [0.75, 0.45, 0.3], [0.45, 0.55, 0.7], [0.9, 0.75, 0.45]];
  for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) {
    var h = 0.4 + 2.6 * Math.pow(Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, 2);
    var x = -3.3 + i * 1.3, z = -3.3 + j * 1.3;
    boxes.push({ min: [x - 0.45, 0, z - 0.45], max: [x + 0.45, h, z + 0.45], color: palette[(i * 7 + j * 3) % 4] });
  }
  return boxes;
}
// Which face of the box is the point p on?
function boxNormal(box, p) {
  for (var i = 0; i < 3; i++) {
    var n = [0, 0, 0];
    if (Math.abs(p[i] - box.min[i]) < 1e-3) { n[i] = -1; return n; }
    if (Math.abs(p[i] - box.max[i]) < 1e-3) { n[i] = 1; return n; }
  }
  return [0, 1, 0];
}`,
      starter: `function hitAABB(o, d, box) {
  let tEnter = -Infinity, tExit = Infinity;
  for (let i = 0; i < 3; i++) {
    // TODO: t1 and t2 for the two planes of slab i.
    // TODO: tEnter = the largest entry so far, tExit = the smallest exit so far.
  }
  // TODO: miss if tExit < tEnter or tExit < 0. Otherwise return max(tEnter, 0).
  return Infinity;
}

const cam = makeCamera([7.5, 6, 9], [0, 0.6, 0], 38);
const city = makeCity();
const sun = normalize([-0.5, 0.9, 0.35]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  let best = Infinity, box = null;
  for (const b of city) { const t = hitAABB(o, d, b); if (t < best) { best = t; box = b; } }
  if (!box) return mix([0.95, 0.78, 0.6], [0.35, 0.52, 0.85], Math.min(1, Math.max(0, d[1] * 2.5 + 0.4)));
  const p = add(o, mul(d, best));
  const n = boxNormal(box, p);
  let lit = Math.max(0, dot(n, sun));
  if (lit > 0) for (const b of city) if (hitAABB(add(p, mul(n, 1e-3)), sun, b) < Infinity) { lit = 0; break; }
  return mul(box.color, 0.18 + 0.82 * lit);
}, { gamma: true });`,
      solution: `function hitAABB(o, d, box) {
  let tEnter = -Infinity, tExit = Infinity;
  for (let i = 0; i < 3; i++) {
    const inv = 1 / d[i];                       // ±Infinity when d[i] = 0, which still works
    let t1 = (box.min[i] - o[i]) * inv;
    let t2 = (box.max[i] - o[i]) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tEnter = Math.max(tEnter, t1);
    tExit = Math.min(tExit, t2);
  }
  if (tExit < tEnter || tExit < 0) return Infinity;
  return Math.max(tEnter, 0);
}

const cam = makeCamera([7.5, 6, 9], [0, 0.6, 0], 38);
const city = makeCity();
const sun = normalize([-0.5, 0.9, 0.35]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  let best = Infinity, box = null;
  for (const b of city) { const t = hitAABB(o, d, b); if (t < best) { best = t; box = b; } }
  if (!box) return mix([0.95, 0.78, 0.6], [0.35, 0.52, 0.85], Math.min(1, Math.max(0, d[1] * 2.5 + 0.4)));
  const p = add(o, mul(d, best));
  const n = boxNormal(box, p);
  let lit = Math.max(0, dot(n, sun));
  if (lit > 0) for (const b of city) if (hitAABB(add(p, mul(n, 1e-3)), sun, b) < Infinity) { lit = 0; break; }
  return mul(box.color, 0.18 + 0.82 * lit);
}, { gamma: true });`,
      hints: [
        'For one axis: <code>t1 = (box.min[i] - o[i]) / d[i]</code> and <code>t2 = (box.max[i] - o[i]) / d[i]</code>. If the ray goes in the negative direction, t1 &gt; t2: swap them.',
        'Then <code>tEnter = Math.max(tEnter, t1)</code> and <code>tExit = Math.min(tExit, t2)</code>.',
        'After the loop: <code>if (tExit &lt; tEnter || tExit &lt; 0) return Infinity; return Math.max(tEnter, 0);</code>',
      ],
      slots: [
        { find: `    // TODO: t1 and t2 for the two planes of slab i.`, options: [
          'let t1 = (box.min[i] - o[i]) / d[i];\nlet t2 = (box.max[i] - o[i]) / d[i];\nif (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }',
          'let t1 = (box.min[i] - o[i]) / d[i];\nlet t2 = (box.max[i] - o[i]) / d[i];\nif (t1 < t2) { const tmp = t1; t1 = t2; t2 = tmp; }',
          'let t1 = (box.min[i] - o[i]) * d[i];\nlet t2 = (box.max[i] - o[i]) * d[i];\nif (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }',
          'let t1 = (o[i] - box.min[i]) / d[i];\nlet t2 = (o[i] - box.max[i]) / d[i];\nif (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }',
        ] },
        { find: `    // TODO: tEnter = the largest entry so far, tExit = the smallest exit so far.`, options: [
          'tEnter = Math.max(tEnter, t1);\ntExit = Math.min(tExit, t2);',
          'tEnter = Math.min(tEnter, t1);\ntExit = Math.max(tExit, t2);',
          'tEnter = Math.max(tEnter, t2);\ntExit = Math.min(tExit, t1);',
          'tEnter = Math.max(tEnter, t1);\ntExit = Math.max(tExit, t2);',
        ] },
        { find: `  // TODO: miss if tExit < tEnter or tExit < 0. Otherwise return max(tEnter, 0).
  return Infinity;`, options: [
          'if (tExit < tEnter || tExit < 0) return Infinity;\nreturn Math.max(tEnter, 0);',
          'if (tExit < tEnter || tEnter < 0) return Infinity;\nreturn Math.max(tEnter, 0);',
          'if (tExit < tEnter) return Infinity;\nreturn Math.max(tEnter, 0);',
          'if (tExit < tEnter || tExit < 0) return Infinity;\nreturn Math.min(tEnter, 0);',
        ] },
      ],
      check: `const box = { min: [-1, -1, -6], max: [1, 1, -4] };
expect(near(hitAABB([0, 0, 0], [0, 0, -1], box), 4), 'A ray straight at the box enters its front face z = −4 at t = 4');
expect(near(hitAABB([0, 0, 0], normalize([0.1, 0, -1]), box), 4 * Math.sqrt(1.01)), 'A slightly tilted ray enters the front face at t = 4·√1.01 ≈ 4.02');
expect(near(hitAABB([5, 0, -5], [-1, 0, 0], box), 4), 'A ray coming from the +x side (negative direction) enters at x = 1, t = 4');
expect(hitAABB([0, 3, 0], [0, 0, -1], box) === Infinity, 'A ray passing above the box (y = 3) misses: Infinity');
expect(hitAABB([0, 0, -10], [0, 0, -1], box) === Infinity, 'A box behind the ray is a miss: Infinity');
expect(near(hitAABB([0, 0, -5], [0, 0, -1], box), 0), 'A ray starting inside the box returns 0');`,
    },
    { type: 'text', html: `<p>Now build the tree. The simplest good recipe is the <b>median split</b>: compute the box of all objects, pick its longest axis, sort the objects by their centre along that axis, and put the first half in the left child and the second half in the right child. Stop when a node holds two objects or fewer. Since every split halves the count, the tree is balanced and its depth is about log₂ N.</p>` },
    { type: 'code', id: 'build-bvh', title: 'Build a BVH for 400 spheres', canvas: [320, 180],
      task: `<p>Write <code>buildBVH(prims)</code>. Each primitive is a sphere item <code>{ center, radius, min, max, color }</code> (min and max are its bounding box). Return a tree of nodes:</p>
<ul><li>a <b>leaf</b> <code>{ min, max, prims }</code> when there are 2 or fewer primitives;</li>
<li>otherwise an <b>inner node</b> <code>{ min, max, left, right }</code>: split along the longest axis of the box at the median of the centres.</li></ul>
<p><code>boundsOf(prims)</code> (the box around a list) and the traversal <code>traceBVH(node, o, d)</code> are already written. The render below draws 400 spheres with sun shadows and logs how many tests each ray needed. Run the starter first: it puts all 400 in one leaf, which is brute force. Notice the time, then make it fast.</p>`,
      prelude: `function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  var aspect = width / height;
  var px = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  var py = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, px), mul(cam.up, py)))) };
}
function hitSphere(o, d, s) {
  var oc = sub(o, s.center), b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius, h = b * b - c;
  if (h < 0) return Infinity;
  h = Math.sqrt(h);
  var t = -b - h; if (t > 1e-4) return t;
  t = -b + h; return t > 1e-4 ? t : Infinity;
}
function hitAABB(o, d, box) {
  var tEnter = -Infinity, tExit = Infinity;
  for (var i = 0; i < 3; i++) {
    var inv = 1 / d[i], t1 = (box.min[i] - o[i]) * inv, t2 = (box.max[i] - o[i]) * inv;
    if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
    tEnter = Math.max(tEnter, t1); tExit = Math.min(tExit, t2);
  }
  return (tExit < tEnter || tExit < 0) ? Infinity : Math.max(tEnter, 0);
}
function sphereItem(center, radius, color) {
  return { center: center, radius: radius, color: color, min: sub(center, radius), max: add(center, radius) };
}
// The box around a list of items (or nodes): component-wise min of mins, max of maxes.
function boundsOf(items) {
  var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (var k = 0; k < items.length; k++) for (var i = 0; i < 3; i++) {
    mn[i] = Math.min(mn[i], items[k].min[i]); mx[i] = Math.max(mx[i], items[k].max[i]);
  }
  return { min: mn, max: mx };
}
// n spheres resting on the floor y = 0, with a seeded random generator (same scene every run).
function makeSpheres(n, seed) {
  var s = seed >>> 0;
  function rnd() { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  var pal = [[0.9, 0.3, 0.2], [0.95, 0.7, 0.2], [0.2, 0.55, 0.9], [0.3, 0.75, 0.45], [0.85, 0.85, 0.82], [0.6, 0.35, 0.8]];
  var out = [];
  for (var i = 0; i < n; i++) {
    var r = 0.08 + 0.22 * rnd() * rnd();
    out.push(sphereItem([-6 + 12 * rnd(), r, -7 + 9.5 * rnd()], r, pal[Math.floor(rnd() * pal.length)]));
  }
  return out;
}
// Walks the tree: skip any box the ray misses or that starts beyond the nearest hit so far.
function traceBVH(node, o, d) {
  var best = Infinity, prim = null, tests = 0, stack = [node];
  while (stack.length) {
    var nd = stack.pop();
    tests++;
    if (hitAABB(o, d, nd) >= best) continue;
    if (nd.prims) {
      for (var k = 0; k < nd.prims.length; k++) {
        tests++;
        var t = hitSphere(o, d, nd.prims[k]);
        if (t < best) { best = t; prim = nd.prims[k]; }
      }
    } else { stack.push(nd.right, nd.left); }
  }
  return { t: best, prim: prim, tests: tests };
}`,
      starter: `function buildBVH(prims) {
  const box = boundsOf(prims);
  // TODO 1: if prims.length <= 2, return a leaf { min: box.min, max: box.max, prims }.
  // TODO 2: find the longest axis of the box (0 = x, 1 = y, 2 = z).
  // TODO 3: sort prims by center[axis], split at mid = Math.floor(prims.length / 2).
  // TODO 4: return { min: box.min, max: box.max, left: buildBVH(first half), right: buildBVH(second half) }.
  return { min: box.min, max: box.max, prims: prims };
}

const scene = makeSpheres(400, 7);
const t0 = Date.now();
const root = buildBVH(scene.slice());
log('BVH built in ' + (Date.now() - t0) + ' ms');

const cam = makeCamera([0, 3.4, 8], [0, 0.2, -1.5], 40);
const sun = normalize([-0.5, 0.75, 0.45]);
let tests = 0, rays = 0;
await render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const h = traceBVH(root, o, d);
  tests += h.tests; rays++;
  const tf = d[1] < 0 ? -o[1] / d[1] : Infinity;
  if (h.t === Infinity && tf === Infinity) return mix([0.8, 0.85, 0.95], [0.3, 0.45, 0.8], d[1]);
  let p, n, col;
  if (h.t < tf) { p = add(o, mul(d, h.t)); n = normalize(sub(p, h.prim.center)); col = h.prim.color; }
  else { p = add(o, mul(d, tf)); n = [0, 1, 0]; col = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? [0.55, 0.55, 0.55] : [0.4, 0.4, 0.42]; }
  const s = traceBVH(root, add(p, mul(n, 1e-3)), sun);
  tests += s.tests; rays++;
  const lit = s.t === Infinity ? Math.max(0, dot(n, sun)) : 0;
  return mul(col, 0.2 + 0.8 * lit);
}, { gamma: true });
log('Average tests per ray: ' + (tests / rays).toFixed(1) + ' (brute force would be 400)');`,
      solution: `function buildBVH(prims) {
  const box = boundsOf(prims);
  if (prims.length <= 2) return { min: box.min, max: box.max, prims };
  const ext = sub(box.max, box.min);
  const axis = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : (ext[1] >= ext[2] ? 1 : 2);
  prims.sort((a, b) => a.center[axis] - b.center[axis]);
  const mid = Math.floor(prims.length / 2);
  return {
    min: box.min, max: box.max,
    left: buildBVH(prims.slice(0, mid)),
    right: buildBVH(prims.slice(mid)),
  };
}

const scene = makeSpheres(400, 7);
const t0 = Date.now();
const root = buildBVH(scene.slice());
log('BVH built in ' + (Date.now() - t0) + ' ms');

const cam = makeCamera([0, 3.4, 8], [0, 0.2, -1.5], 40);
const sun = normalize([-0.5, 0.75, 0.45]);
let tests = 0, rays = 0;
await render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const h = traceBVH(root, o, d);
  tests += h.tests; rays++;
  const tf = d[1] < 0 ? -o[1] / d[1] : Infinity;
  if (h.t === Infinity && tf === Infinity) return mix([0.8, 0.85, 0.95], [0.3, 0.45, 0.8], d[1]);
  let p, n, col;
  if (h.t < tf) { p = add(o, mul(d, h.t)); n = normalize(sub(p, h.prim.center)); col = h.prim.color; }
  else { p = add(o, mul(d, tf)); n = [0, 1, 0]; col = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? [0.55, 0.55, 0.55] : [0.4, 0.4, 0.42]; }
  const s = traceBVH(root, add(p, mul(n, 1e-3)), sun);
  tests += s.tests; rays++;
  const lit = s.t === Infinity ? Math.max(0, dot(n, sun)) : 0;
  return mul(col, 0.2 + 0.8 * lit);
}, { gamma: true });
log('Average tests per ray: ' + (tests / rays).toFixed(1) + ' (brute force would be 400)');`,
      hints: [
        'The extent of the box is <code>sub(box.max, box.min)</code>. The longest axis is the index of its largest component.',
        'Sort in place with <code>prims.sort((a, b) =&gt; a.center[axis] - b.center[axis])</code>, then <code>prims.slice(0, mid)</code> and <code>prims.slice(mid)</code>.',
        'Recursion does the rest: <code>left: buildBVH(prims.slice(0, mid)), right: buildBVH(prims.slice(mid))</code>. The leaf case must come first, or the recursion never ends.',
      ],
      slots: [
        { find: `  // TODO 1: if prims.length <= 2, return a leaf { min: box.min, max: box.max, prims }.`, options: [
          'if (prims.length <= 2) return { min: box.min, max: box.max, prims };',
          'if (prims.length > 2) return { min: box.min, max: box.max, prims };',
          'if (prims.length <= 8) return { min: box.min, max: box.max, prims };',
        ] },
        { find: `  // TODO 2: find the longest axis of the box (0 = x, 1 = y, 2 = z).`, options: [
          'const ext = sub(box.max, box.min);\nconst axis = ext[0] >= ext[1] && ext[0] >= ext[2]\n  ? 0\n  : (ext[1] >= ext[2] ? 1 : 2);',
          'const ext = sub(box.max, box.min);\nconst axis = ext[0] <= ext[1] && ext[0] <= ext[2]\n  ? 0\n  : (ext[1] <= ext[2] ? 1 : 2);',
          'const ext = sub(box.max, box.min);\nconst axis = Math.max(ext[0], ext[1], ext[2]);',
        ] },
        { find: `  // TODO 3: sort prims by center[axis], split at mid = Math.floor(prims.length / 2).`, options: [
          'prims.sort((a, b) => a.center[axis] - b.center[axis]);\nconst mid = Math.floor(prims.length / 2);',
          'prims.sort((a, b) => a.center[axis] - b.center[axis]);\nconst mid = Math.floor(prims.length / 4);',
          'prims.slice().sort((a, b) => a.center[axis] - b.center[axis]);\nconst mid = Math.floor(prims.length / 2);',
          'prims.sort((a, b) => a.center - b.center);\nconst mid = Math.floor(prims.length / 2);',
        ] },
        { find: `  // TODO 4: return { min: box.min, max: box.max, left: buildBVH(first half), right: buildBVH(second half) }.
  return { min: box.min, max: box.max, prims: prims };`, options: [
          'return {\n  min: box.min, max: box.max,\n  left: buildBVH(prims.slice(0, mid)),\n  right: buildBVH(prims.slice(mid)),\n};',
          'return {\n  min: box.min, max: box.max,\n  left: buildBVH(prims.slice(0, mid)),\n  right: buildBVH(prims.slice(mid + 1)),\n};',
          'return {\n  min: box.min, max: box.max,\n  left: buildBVH(prims.slice(0, mid + 1)),\n  right: buildBVH(prims.slice(mid)),\n};',
          'return {\n  min: prims[0].min, max: prims[0].max,\n  left: buildBVH(prims.slice(0, mid)),\n  right: buildBVH(prims.slice(mid)),\n};',
        ] },
      ],
      check: `const leavesOf = (n, out) => { if (n.prims) out.push(n); else { leavesOf(n.left, out); leavesOf(n.right, out); } return out; };
const depthOf = n => n.prims ? 0 : 1 + Math.max(depthOf(n.left), depthOf(n.right));
const P = makeSpheres(64, 1);
const r = buildBVH(P.slice());
const all = boundsOf(P);
expect(r && near(r.min, all.min) && near(r.max, all.max), 'The root box encloses all 64 spheres exactly');
const L = leavesOf(r, []);
expect(L.every(l => l.prims.length >= 1 && l.prims.length <= 2), 'Every leaf holds 1 or 2 spheres');
const seen = new Set(); L.forEach(l => l.prims.forEach(p => seen.add(p)));
expect(seen.size === 64 && L.reduce((s, l) => s + l.prims.length, 0) === 64, 'Each of the 64 spheres sits in exactly one leaf');
expect(depthOf(r) <= 6, 'The median split keeps the tree balanced: depth ' + depthOf(r) + ' for 64 spheres (log₂ 64 = 6)');
const line = [0, 1, 2, 3, 4, 5, 6, 7].map(i => sphereItem([i * 2, 0, 0], 0.5, [1, 1, 1]));
const r2 = buildBVH(line.slice().reverse());
const xs = n => leavesOf(n, []).flatMap(l => l.prims.map(p => p.center[0]));
const a = xs(r2.left), b = xs(r2.right);
expect(a.length === 4 && b.length === 4 && (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)), 'Eight spheres on the x axis are split 4 | 4 by position along x (the longest axis)');
const r3 = buildBVH([5, 1, 6, 2, 7, 0, 4, 3].map(i => line[i]));
const a3 = xs(r3.left), b3 = xs(r3.right);
expect(a3.length === 4 && b3.length === 4 && (Math.max(...a3) < Math.min(...b3) || Math.max(...b3) < Math.min(...a3)), 'The same eight spheres in shuffled order are still split 4 | 4 by position along x (the prims really get sorted)');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Better trees: SAH, near-first traversal, flattening', html: `<p>The median split is balanced but not optimal: it may cut right through a cluster and create big overlapping boxes. Production builders use the [[sah|Surface Area Heuristic]] (Goldsmith and Salmon 1987, MacDonald and Booth 1990): try many split positions and pick the one with the lowest expected cost <code>C = C_box + (A_left/A)·N_left·C_prim + (A_right/A)·N_right·C_prim</code>, where A is surface area, because a random ray hits a box with probability proportional to its surface area. Traversal visits the nearer child first, so the far child can often be skipped. And the tree is “flattened” into one array with child indices, which is how you get a BVH onto the GPU. Jacco Bikker's <i>How to build a BVH</i> series walks through all of it.</p>` },
    { type: 'quiz', q: 'Your scene grows from 1,000 to 1,000,000 triangles (1000× more). With a good BVH, roughly how does the cost of tracing one ray change?', options: [
      { text: 'It becomes 1000× slower', why: 'That is brute force, where every ray tests every triangle.' },
      { text: 'It does not change at all', why: 'The tree gets deeper, so there are more levels to walk through.' },
      'It grows by a small amount: the tree gets about 10 levels deeper (log₂ 1000 ≈ 10), so maybe 2× more tests',
      { text: 'It becomes √1000 ≈ 32× slower', why: 'Square roots show up in Monte Carlo noise, not in tree depth.' },
    ], answer: 2, explain: 'A balanced BVH has depth ≈ log₂ N: about 10 for a thousand triangles and 20 for a million. In practice memory (cache misses) becomes the real cost before the number of tests does.' },

    { type: 'h', text: 'Textures, UVs and normal maps' },
    { type: 'text', html: `<p>Real materials vary across the surface: wood grain, printed labels, rust in the corners. A [[texture]] supplies a material value per surface point. There are two kinds. <b>Image textures</b> are photos or paintings, looked up with [[uv mapping|UV coordinates]]: every surface point gets a pair (u, v) between 0 and 1, which says where to read the image. <b>Procedural textures</b> compute the value from a formula, like the checker floor you have been rendering.</p>
<p>A mesh stores UVs per vertex and blends them with barycentric weights. For a sphere we can compute them directly from the normal, the same way latitude and longitude work on a globe: u goes around (longitude), v goes from pole to pole (latitude). Hover the ball below.</p>` },
    { type: 'widget', title: 'Wrap a texture around a sphere', caption: 'Left: the sphere, lit from the upper left. Right: the flat texture in (u, v) space. Hover the sphere to see which texel each point reads. Turn on the seam to see where u wraps from 1 to 0, and look at the poles. The last mode uses no UVs at all: a 3D noise function evaluated at the surface point, so there is no seam and no pole.', setup(el, api) {
      const st = { mode: 'checker', k: 8, spin: 25, tilt: 20, seam: false, hover: null };
      const N = 150, TW = 160, TH = 80;
      const off = document.createElement('canvas'); off.width = N; off.height = N;
      const tex = document.createElement('canvas'); tex.width = TW; tex.height = TH;
      let dirty = true;
      const ctl = api.controls(el);
      ctl.select({ label: 'Texture', options: [['checker', 'checker'], ['uv', 'UV as colour (u = red, v = green)'], ['bands', 'latitude bands'], ['solid', '3D noise (no UVs)']], value: st.mode, onChange: v => { st.mode = v; dirty = true; f.redraw(); } });
      ctl.slider({ label: 'Squares', min: 2, max: 24, step: 1, value: st.k, format: v => String(v), onInput: v => { st.k = v; dirty = true; f.redraw(); } });
      ctl.slider({ label: 'Spin', min: 0, max: 360, step: 1, value: st.spin, format: v => v + '°', onInput: v => { st.spin = v; dirty = true; f.redraw(); } });
      ctl.slider({ label: 'Tilt', min: -85, max: 85, step: 1, value: st.tilt, format: v => v + '°', onInput: v => { st.tilt = v; dirty = true; f.redraw(); } });
      ctl.check({ label: 'Show the seam', value: false, onChange: v => { st.seam = v; dirty = true; f.redraw(); } });
      let ro = null;
      const Ld = api.v.normalize([-0.55, 0.6, 0.6]);
      const fr = x => x - Math.floor(x);
      const hs = (i, j, k) => fr(Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453);
      const sm = t => t * t * (3 - 2 * t);
      const noise = (x, y, z) => {
        const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = sm(x - i), b = sm(y - j), c = sm(z - k);
        const l = (p, q, t) => p + (q - p) * t;
        return l(l(l(hs(i, j, k), hs(i + 1, j, k), a), l(hs(i, j + 1, k), hs(i + 1, j + 1, k), a), b), l(l(hs(i, j, k + 1), hs(i + 1, j, k + 1), a), l(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), a), b), c);
      };
      const fbm = (x, y, z) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * noise(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; } return s; };
      const uvOf = n => [0.5 + Math.atan2(n[2], n[0]) / (2 * Math.PI), 0.5 + Math.asin(Math.max(-1, Math.min(1, n[1]))) / Math.PI];
      const CREAM = [0.92, 0.86, 0.74], RUST = [0.72, 0.16, 0.08];
      function texel(u, v, n) {
        if (st.mode === 'checker') return (Math.floor(u * 2 * st.k) + Math.floor(v * st.k)) % 2 === 0 ? CREAM : RUST;
        if (st.mode === 'uv') return [u, v, 0.12];
        if (st.mode === 'bands') return Math.floor(v * st.k) % 2 === 0 ? [0.95, 0.8, 0.35] : [0.2, 0.3, 0.55];
        if (!n) return [0.5, 0.5, 0.5];
        if (Math.abs(n[1]) > 0.86) return [0.92, 0.94, 0.97];
        const h = fbm(n[0] * 2.2 + 5, n[1] * 2.2, n[2] * 2.2);
        return h > 0.52 ? (h > 0.62 ? [0.45, 0.38, 0.25] : [0.22, 0.45, 0.18]) : [0.05, 0.2, 0.5];
      }
      const toObj = (nv) => {
        const tl = st.tilt * Math.PI / 180, sp = st.spin * Math.PI / 180;
        const c1 = Math.cos(-tl), s1 = Math.sin(-tl);
        const a = [nv[0], nv[1] * c1 - nv[2] * s1, nv[1] * s1 + nv[2] * c1];
        const c2 = Math.cos(-sp), s2 = Math.sin(-sp);
        return [a[0] * c2 + a[2] * s2, a[1], -a[0] * s2 + a[2] * c2];
      };
      const enc = x => Math.round(255 * Math.pow(Math.max(0, Math.min(1, x)), 1 / 2.2));
      function paint() {
        const oc = off.getContext('2d'), img = oc.createImageData(N, N);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const x = (i + 0.5) / N * 2 - 1, y = 1 - (j + 0.5) / N * 2, r2 = x * x + y * y;
          if (r2 >= 1) continue;
          const nv = [x, y, Math.sqrt(1 - r2)], no = toObj(nv), [u, v] = uvOf(no);
          let c = texel(u, v, no);
          if (st.seam && st.mode !== 'solid' && (u < 0.012 || u > 0.988)) c = [1, 0.1, 0.6];
          const sh = 0.1 + 0.9 * Math.max(0, api.v.dot(nv, Ld));
          const k = (j * N + i) * 4;
          img.data[k] = enc(c[0] * sh); img.data[k + 1] = enc(c[1] * sh); img.data[k + 2] = enc(c[2] * sh); img.data[k + 3] = 255;
        }
        oc.putImageData(img, 0, 0);
        const tc = tex.getContext('2d'), ti = tc.createImageData(TW, TH);
        for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
          const u = (i + 0.5) / TW, v = 1 - (j + 0.5) / TH;
          let c = texel(u, v, null);
          if (st.seam && (u < 0.012 || u > 0.988)) c = [1, 0.1, 0.6];
          const k = (j * TW + i) * 4;
          ti.data[k] = enc(c[0]); ti.data[k + 1] = enc(c[1]); ti.data[k + 2] = enc(c[2]); ti.data[k + 3] = 255;
        }
        tc.putImageData(ti, 0, 0);
        dirty = false;
      }
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        if (dirty) paint();
        g.clearRect(0, 0, W, H);
        const wide = W > 520;
        const S = Math.min(H * 0.88, wide ? W * 0.46 : W * 0.9), cx = wide ? W * 0.3 : W * 0.5, cy = H / 2;
        g.imageSmoothingEnabled = true;
        g.drawImage(off, cx - S / 2, cy - S / 2, S, S);
        geo = { cx, cy, S };
        const ink = api.css('--ink'), mute = api.css('--mute');
        if (wide) {
          const tw = Math.min(W * 0.36, H * 1.4), th = tw / 2, tx = W * 0.6, ty = cy - th / 2;
          if (st.mode === 'solid') {
            api.text(g, '3D noise needs no UVs:', tx + tw / 2, cy - 10, mute, 'center');
            api.text(g, 'colour = noise(x, y, z)', tx + tw / 2, cy + 12, mute, 'center');
          } else {
            g.imageSmoothingEnabled = false;
            g.drawImage(tex, tx, ty, tw, th);
            g.strokeStyle = mute; g.lineWidth = 1; g.strokeRect(tx, ty, tw, th);
            api.text(g, 'u = 0', tx, ty + th + 14, mute, 'center', 11); api.text(g, 'u = 1', tx + tw, ty + th + 14, mute, 'center', 11);
            api.text(g, 'v = 1 (north pole)', tx + tw / 2, ty - 12, mute, 'center', 11); api.text(g, 'v = 0 (south pole)', tx + tw / 2, ty + th + 14, mute, 'center', 11);
            if (st.hover) { const hx = tx + st.hover.u * tw, hy = ty + (1 - st.hover.v) * th; api.circle(g, [hx, hy], 6, ink, null, 2); api.circle(g, [hx, hy], 2, null, ink); }
          }
        }
        if (st.hover) { api.circle(g, [cx + st.hover.x * S / 2, cy - st.hover.y * S / 2], 6, ink, null, 2); }
      }, { height: 320 });
      ro = api.readout(el);
      f.canvas.addEventListener('pointermove', e => {
        if (!geo) return;
        const r = f.canvas.getBoundingClientRect();
        const x = (e.clientX - r.left - geo.cx) / (geo.S / 2), y = -(e.clientY - r.top - geo.cy) / (geo.S / 2);
        if (x * x + y * y >= 1) { if (st.hover) { st.hover = null; f.redraw(); } return; }
        const nv = [x, y, Math.sqrt(1 - x * x - y * y)], no = toObj(nv), [u, v] = uvOf(no);
        st.hover = { x, y, u, v };
        ro.innerHTML = `normal (object space) n = (${no.map(c => c.toFixed(2)).join(', ')})<br>` +
          `longitude: atan2(n_z, n_x) = atan2(${no[2].toFixed(2)}, ${no[0].toFixed(2)}) = ${Math.atan2(no[2], no[0]).toFixed(3)} rad → u = 0.5 + ${Math.atan2(no[2], no[0]).toFixed(3)} / (2π) = <b>${u.toFixed(3)}</b><br>` +
          `latitude: asin(n_y) = asin(${no[1].toFixed(2)}) = ${Math.asin(Math.max(-1, Math.min(1, no[1]))).toFixed(3)} rad → v = 0.5 + ${Math.asin(Math.max(-1, Math.min(1, no[1]))).toFixed(3)} / π = <b>${v.toFixed(3)}</b>`;
        f.redraw();
      });
      f.canvas.addEventListener('pointerleave', () => { st.hover = null; f.redraw(); });
      ro.innerHTML = 'Hover the sphere to read its (u, v).';
    } },
    { type: 'text', html: `<p>The two lines the readout evaluated, written once:</p>` },
    { type: 'math', formula: `n = (p − center) / radius

u = 0.5 + atan2(n_z, n_x) / (2π)        longitude, 0 … 1 around
v = 0.5 + asin(n_y) / π                  latitude, 0 at the bottom, 1 at the top`,
      legend: [
        ['p', 'the hit point on the sphere'],
        ['n', 'the unit normal; for a sphere it is also the direction from the centre'],
        ['atan2(y, x)', 'the angle of the point (x, y), between −π and π; it knows the quadrant, unlike atan(y / x)'],
        ['asin(n_y)', 'the angle above the equator, between −π/2 and π/2'],
        ['u, v', 'texture coordinates: column and row of the image to read'],
      ],
      caption: 'This is the equirectangular mapping, also used for panoramic HDR sky images. Its weak spots: a seam where u jumps from 1 back to 0, and the poles where a whole row of the image shrinks to one point.' },
    { type: 'code', id: 'sphere-texture', title: 'A checkered ball', canvas: [320, 180],
      task: `<p>Write two functions:</p>
<ul><li><code>sphereUV(n)</code>: given the unit normal of a sphere point, return <code>[u, v]</code> with the formula above.</li>
<li><code>checker(u, v)</code>: return <code>CREAM</code> or <code>RUST</code> in a checker pattern with 16 squares around (along u) and 8 from pole to pole (along v): if <code>floor(u·16) + floor(v·8)</code> is even, CREAM, otherwise RUST.</li></ul>
<p>The scene code uses them for the ball. Look at the top of the ball: that is the pole pinch.</p>`,
      prelude: `function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  var aspect = width / height;
  var px = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  var py = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, px), mul(cam.up, py)))) };
}
function hitSphere(o, d, s) {
  var oc = sub(o, s.center), b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius, h = b * b - c;
  if (h < 0) return Infinity;
  h = Math.sqrt(h);
  var t = -b - h; if (t > 1e-4) return t;
  t = -b + h; return t > 1e-4 ? t : Infinity;
}`,
      starter: `const CREAM = [0.92, 0.86, 0.74];
const RUST = [0.72, 0.16, 0.08];

function sphereUV(n) {
  // TODO: u = 0.5 + atan2(n_z, n_x) / (2π),  v = 0.5 + asin(n_y) / π
  return [0, 0];
}

function checker(u, v) {
  // TODO: 16 squares around, 8 from pole to pole
  return CREAM;
}

const cam = makeCamera([0, 1.5, 4.2], [0, 0.85, 0], 40);
const ball = { center: [0, 1, 0], radius: 1 };
const sun = normalize([-0.6, 0.85, 0.5]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const ts = hitSphere(o, d, ball);
  const tf = d[1] < 0 ? -o[1] / d[1] : Infinity;
  if (ts === Infinity && tf === Infinity) return mix([0.85, 0.88, 0.95], [0.35, 0.5, 0.85], d[1]);
  if (ts < tf) {
    const p = add(o, mul(d, ts));
    const n = normalize(sub(p, ball.center));
    const [u, v] = sphereUV(n);
    return mul(checker(u, v), 0.15 + 0.85 * Math.max(0, dot(n, sun)));
  }
  const p = add(o, mul(d, tf));
  const tile = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? [0.5, 0.5, 0.5] : [0.32, 0.32, 0.34];
  const shadow = hitSphere(p, sun, ball) < Infinity ? 0 : 1;
  return mul(tile, 0.15 + 0.85 * shadow * sun[1]);
}, { gamma: true });`,
      solution: `const CREAM = [0.92, 0.86, 0.74];
const RUST = [0.72, 0.16, 0.08];

function sphereUV(n) {
  const u = 0.5 + Math.atan2(n[2], n[0]) / (2 * PI);
  const v = 0.5 + Math.asin(clamp(n[1], -1, 1)) / PI;   // clamp guards against 1.0000001
  return [u, v];
}

function checker(u, v) {
  const s = Math.floor(u * 16) + Math.floor(v * 8);
  return s % 2 === 0 ? CREAM : RUST;
}

const cam = makeCamera([0, 1.5, 4.2], [0, 0.85, 0], 40);
const ball = { center: [0, 1, 0], radius: 1 };
const sun = normalize([-0.6, 0.85, 0.5]);

render((x, y) => {
  const { o, d } = cameraRay(cam, x, y);
  const ts = hitSphere(o, d, ball);
  const tf = d[1] < 0 ? -o[1] / d[1] : Infinity;
  if (ts === Infinity && tf === Infinity) return mix([0.85, 0.88, 0.95], [0.35, 0.5, 0.85], d[1]);
  if (ts < tf) {
    const p = add(o, mul(d, ts));
    const n = normalize(sub(p, ball.center));
    const [u, v] = sphereUV(n);
    return mul(checker(u, v), 0.15 + 0.85 * Math.max(0, dot(n, sun)));
  }
  const p = add(o, mul(d, tf));
  const tile = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? [0.5, 0.5, 0.5] : [0.32, 0.32, 0.34];
  const shadow = hitSphere(p, sun, ball) < Infinity ? 0 : 1;
  return mul(tile, 0.15 + 0.85 * shadow * sun[1]);
}, { gamma: true });`,
      hints: [
        'In JavaScript: <code>Math.atan2(n[2], n[0])</code> and <code>Math.asin(n[1])</code>. Divide by <code>2 * PI</code> and <code>PI</code>.',
        'For the checker: <code>const s = Math.floor(u * 16) + Math.floor(v * 8);</code> and test <code>s % 2 === 0</code>.',
        'Floating-point can make <code>n[1]</code> a hair above 1, and <code>Math.asin(1.0000001)</code> is NaN. Use <code>clamp(n[1], -1, 1)</code>.',
      ],
      slots: [
        { find: `  // TODO: u = 0.5 + atan2(n_z, n_x) / (2π),  v = 0.5 + asin(n_y) / π
  return [0, 0];`, options: [
          'const u = 0.5 + Math.atan2(n[2], n[0]) / (2 * PI);\nconst v = 0.5 + Math.asin(clamp(n[1], -1, 1)) / PI;\nreturn [u, v];',
          'const u = 0.5 + Math.atan2(n[2], n[0]) / PI;\nconst v = 0.5 + Math.asin(clamp(n[1], -1, 1)) / (2 * PI);\nreturn [u, v];',
          'const u = 0.5 + Math.atan2(n[0], n[2]) / (2 * PI);\nconst v = 0.5 + Math.asin(clamp(n[1], -1, 1)) / PI;\nreturn [u, v];',
          'const u = 0.5 + Math.atan2(n[2], n[0]) / (2 * PI);\nconst v = 0.5 + Math.acos(clamp(n[1], -1, 1)) / PI;\nreturn [u, v];',
        ] },
        { find: `  // TODO: 16 squares around, 8 from pole to pole
  return CREAM;`, options: [
          'const s = Math.floor(u * 16) + Math.floor(v * 8);\nreturn s % 2 === 0 ? CREAM : RUST;',
          'const s = Math.floor(u * 8) + Math.floor(v * 16);\nreturn s % 2 === 0 ? CREAM : RUST;',
          'const s = Math.floor(u * 16) * Math.floor(v * 8);\nreturn s % 2 === 0 ? CREAM : RUST;',
          'const s = Math.floor(u * 16) + Math.floor(v * 8);\nreturn s % 2 === 1 ? CREAM : RUST;',
        ] },
      ],
      check: `expect(near(sphereUV([1, 0, 0]), [0.5, 0.5]), 'The point facing +x on the equator has u = 0.5, v = 0.5');
expect(near(sphereUV([0, 0, 1]), [0.75, 0.5]), 'A quarter turn further (+z) has u = 0.75');
expect(near(sphereUV([0, 0, -1]), [0.25, 0.5]), 'The −z side has u = 0.25');
expect(near(sphereUV([0, 1, 0])[1], 1) && near(sphereUV([0, -1, 0])[1], 0), 'The north pole has v = 1 and the south pole v = 0');
expect(near(checker(0.01, 0.01), CREAM) && near(checker(0.5, 0.5), CREAM), 'Square (0, 0) and square (8, 4) are CREAM (even sums)');
expect(near(checker(0.07, 0.01), RUST), 'One square along u (u·16 = 1.12) flips to RUST');
expect(near(checker(0.07, 0.13), CREAM), 'One square along u and one along v (sum 2) is CREAM again');`,
    },
    { type: 'text', html: `<p>Textures can drive anything, not only colour: roughness (fingerprints on glass), metalness, and the normal itself. A [[normal map]] is an image whose RGB values store a tilted normal for each point (in the tangent frame of the surface: red and green tilt it sideways, blue is “straight out”, which is why normal maps look mostly lilac). The shading uses the tilted normal, so a flat wall looks like brick.</p>` },
    { type: 'widget', title: 'What a normal map fakes', caption: 'Side view of a perfectly flat surface. The strip below the line is what a camera looking down at it would see. With the normal map on, the normals (blue) tilt as if there were bumps (dashed curve), and the shading shows bumps that are not there. Drag the light low to make them pop. The outline stays flat: that is how you spot a normal map in a game.', setup(el, api) {
      const st = { on: true, amp: 0.8, freq: 3, L: [0.25, 0.18] };
      const ctl = api.controls(el);
      ctl.check({ label: 'Use the normal map', value: true, onChange: v => { st.on = v; f.redraw(); } });
      ctl.slider({ label: 'Bump strength', min: 0, max: 1.6, step: 0.05, value: st.amp, onInput: v => { st.amp = v; f.redraw(); } });
      ctl.slider({ label: 'Bump frequency', min: 1, max: 8, step: 1, value: st.freq, format: v => String(v), onInput: v => { st.freq = v; f.redraw(); } });
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const x0 = W * 0.05, x1 = W * 0.95, y0 = H * 0.6, span = x1 - x0, A = H * 0.11;
        const hgt = s => 0.6 * Math.sin(s * st.freq * 2 * Math.PI) + 0.4 * Math.sin(s * st.freq * 2 * Math.PI * 2.3 + 1);
        const dh = s => 0.6 * st.freq * 2 * Math.PI * Math.cos(s * st.freq * 2 * Math.PI) + 0.4 * st.freq * 2 * Math.PI * 2.3 * Math.cos(s * st.freq * 2 * Math.PI * 2.3 + 1);
        const Lp = [st.L[0] * W, st.L[1] * H];
        const M = 260, stripH = Math.min(34, H * 0.12);
        for (let i = 0; i < M; i++) {
          const s = (i + 0.5) / M, x = x0 + s * span;
          let n = [0, -1];
          if (st.on) { const slope = st.amp * A * dh(s) / span, l = Math.hypot(slope, 1); n = [slope / l, -1 / l]; }
          const lx = Lp[0] - x, ly = Lp[1] - y0, ll = Math.hypot(lx, ly) || 1;
          const b = Math.max(0, (n[0] * lx + n[1] * ly) / ll);
          const v = Math.pow(0.03 + 0.97 * b, 1 / 2.2);
          g.fillStyle = `rgb(${Math.round(240 * v)},${Math.round(200 * v)},${Math.round(150 * v)})`;
          g.fillRect(x0 + i / M * span, y0 + 6, span / M + 1, stripH);
          if (i % 13 === 6) api.arrow(g, [x, y0], [x + n[0] * 30, y0 + n[1] * 30], api.css('--nrm'), 1.5);
        }
        api.line(g, [x0, y0], [x1, y0], api.css('--ink'), 2.5);
        if (st.on && st.amp > 0) {
          g.strokeStyle = api.css('--vio'); g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath();
          for (let i = 0; i <= 200; i++) { const s = i / 200, x = x0 + s * span, y = y0 - st.amp * A * hgt(s); i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke(); g.setLineDash([]);
        }
        const glow = g.createRadialGradient(Lp[0], Lp[1], 0, Lp[0], Lp[1], 30);
        glow.addColorStop(0, 'rgba(255,220,140,0.9)'); glow.addColorStop(1, 'rgba(255,220,140,0)');
        g.fillStyle = glow; g.beginPath(); g.arc(Lp[0], Lp[1], 30, 0, 7); g.fill();
        api.knob(g, Lp, '#f5b301');
        api.text(g, 'what the camera sees from above', x0, y0 + stripH + 22, api.css('--mute'), 'left', 12);
        api.text(g, 'geometry: a flat line', x1, y0 - A * 1.9, api.css('--mute'), 'right', 12);
      }, { height: 300 });
      api.drag(f, () => [{ x: st.L[0] * f.W, y: st.L[1] * f.H, set: (x, y) => { st.L = [Math.min(0.98, Math.max(0.02, x / f.W)), Math.min(0.5, Math.max(0.03, y / f.H))]; } }]);
    } },
    { type: 'callout', kind: 'history', title: 'From Catmull to Blinn', html: `<p>Ed Catmull invented texture mapping in his 1974 PhD thesis at Utah (he later co-founded Pixar). Jim Blinn added bump mapping in 1978 (<i>Simulation of Wrinkled Surfaces</i>): perturb the normal from a height texture. Storing the perturbed normals directly (normal mapping) became standard in games in the early 2000s. Ken Perlin's noise (1985, a technical Oscar in 1997) made procedural textures like the 3D noise above practical.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Filtering and mipmaps', html: `<p>When a textured floor recedes into the distance, one pixel covers many texels. Point sampling picks one at random and the checker turns into shimmering moiré. Rasterizers fix this with <b>mipmaps</b> (Lance Williams, 1983): the texture prefiltered at 1/2, 1/4, 1/8… size, and a lookup at the level matching the pixel footprint. A path tracer can simply rely on many jittered samples per pixel (that is anti-aliasing by Monte Carlo), but production renderers still use ray differentials to pick a mip level, mainly to save memory bandwidth.</p>` },

    { type: 'h', text: 'Denoising: cheating, honestly' },
    { type: 'text', html: `<p>Monte Carlo noise falls as 1/√N: to halve the noise you need 4× the samples. Films render hundreds or thousands of samples per pixel; games get one or two. The gap is closed by a [[denoiser]]: a filter that averages neighbouring pixels to remove noise, while keeping edges and texture sharp.</p>
<p>The trick is that a renderer knows more than the noisy colour. It can write [[auxiliary buffers]]: the albedo (surface colour), the normal, and the depth of the first hit. These are nearly noise-free, because they do not depend on random light paths. A pixel's neighbours that have a similar normal and depth are probably the same surface, so averaging them is safe. Neighbours across an edge are not, so they get no weight. That is a cross [[bilateral filter]]. Compare it with simpler filters, then hover a pixel to see which neighbours it trusts.</p>` },
    { type: 'widget', title: 'A tiny denoiser', caption: 'A scene with a soft area-light shadow and sky light, rendered with real Monte Carlo noise at a few samples per pixel. Compare filters. A plain box blur kills noise and detail alike. A bilateral filter on colour alone cannot tell noise from edges. The guided filter uses normals, depth and albedo, like real denoisers. The number under each image is the error against the 256-sample reference. Hover any image: the grid underneath shows how much each neighbour counts for that pixel (bright = trusted).', setup(el, api) {
      const RW = 160, RH = 90;
      const st = { spp: 4, filt: 'guided', rad: 3, third: 'ref', seed: 0, k: 32, sz: 0.03, hov: null };
      const ctl = api.controls(el);
      ctl.select({ label: 'Samples per pixel', options: [['1', '1'], ['4', '4'], ['16', '16'], ['64', '64']], value: '4', onChange: v => { st.spp = +v; noisy = null; f.redraw(); } });
      ctl.select({ label: 'Filter', options: [['none', 'none'], ['box', 'box blur'], ['bilateral', 'bilateral (colour only)'], ['guided', 'guided (normal + depth + albedo)']], value: st.filt, onChange: v => { st.filt = v; filtered = null; f.redraw(); } });
      ctl.slider({ label: 'Radius', min: 1, max: 7, step: 1, value: st.rad, format: v => v + ' px', onInput: v => { st.rad = v; filtered = null; f.redraw(); } });
      ctl.slider({ label: 'normal strictness k', min: 0, max: 128, step: 1, value: st.k, format: v => String(v), onInput: v => { st.k = v; filtered = null; f.redraw(); } });
      ctl.slider({ label: 'depth tolerance σ_z', min: 0.005, max: 0.3, step: 0.005, value: st.sz, format: v => v.toFixed(3), onInput: v => { st.sz = v; filtered = null; f.redraw(); } });
      ctl.select({ label: 'Right panel', options: [['ref', 'reference (256 spp)'], ['alb', 'albedo buffer'], ['nrm', 'normal buffer'], ['dep', 'depth buffer']], value: 'ref', onChange: v => { st.third = v; f.redraw(); } });
      ctl.button({ label: 'New noise', onClick: () => { noisy = null; f.redraw(); } });
      let ro = null, geo = null;
      const V = api.v;
      const pos = [0.2, 1.3, 4.4], look = [0.25, 0.45, 0];
      const fw = V.normalize(V.sub(look, pos)), rt = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), th = Math.tan(20 * Math.PI / 180);
      const SPH = [{ c: [-0.3, 0.6, 0], r: 0.6, alb: [0.85, 0.35, 0.12] }, { c: [1.05, 0.35, 0.6], r: 0.35, alb: [0.15, 0.35, 0.8] }];
      const LC = [-1.1, 2.6, 1.0], LS = 0.9, LE = [7.5, 7.0, 6.2], SKY = [0.22, 0.28, 0.4];
      const sph = (o, d, s) => { const ox = o[0] - s.c[0], oy = o[1] - s.c[1], oz = o[2] - s.c[2], b = ox * d[0] + oy * d[1] + oz * d[2], q = b * b - (ox * ox + oy * oy + oz * oz - s.r * s.r); if (q < 0) return Infinity; const sq = Math.sqrt(q); let t = -b - sq; if (t > 1e-4) return t; t = -b + sq; return t > 1e-4 ? t : Infinity; };
      const occluded = (p, d, maxT) => { for (const s of SPH) if (sph(p, d, s) < maxT) return true; return d[1] < 0 && -p[1] / d[1] < maxT; };
      const hits = [];
      for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
        const px = (2 * (x + 0.5) / RW - 1) * (RW / RH) * th, py = (1 - 2 * (y + 0.5) / RH) * th;
        const d = V.normalize([fw[0] + rt[0] * px + up[0] * py, fw[1] + rt[1] * px + up[1] * py, fw[2] + rt[2] * px + up[2] * py]);
        let t = Infinity, s = null;
        for (const S of SPH) { const tt = sph(pos, d, S); if (tt < t) { t = tt; s = S; } }
        const tf = d[1] < 0 ? -pos[1] / d[1] : Infinity;
        if (tf < t && tf < 40) {
          const p = [pos[0] + d[0] * tf, 0, pos[2] + d[2] * tf], k = ((Math.floor(p[0] * 2) + Math.floor(p[2] * 2)) % 2 + 2) % 2;
          hits.push({ t: tf, p, n: [0, 1, 0], alb: k ? [0.75, 0.74, 0.7] : [0.22, 0.22, 0.24] });
        } else if (s) {
          const p = [pos[0] + d[0] * t, pos[1] + d[1] * t, pos[2] + d[2] * t];
          hits.push({ t, p, n: [(p[0] - s.c[0]) / s.r, (p[1] - s.c[1]) / s.r, (p[2] - s.c[2]) / s.r], alb: s.alb });
        } else hits.push(null);
      }
      const BG = [0.3, 0.38, 0.55];
      function shade(h) {
        const p = [h.p[0] + h.n[0] * 1e-3, h.p[1] + h.n[1] * 1e-3, h.p[2] + h.n[2] * 1e-3], n = h.n;
        const q = [LC[0] + (Math.random() * 2 - 1) * LS, LC[1], LC[2] + (Math.random() * 2 - 1) * LS];
        let wx = q[0] - p[0], wy = q[1] - p[1], wz = q[2] - p[2];
        const d2 = wx * wx + wy * wy + wz * wz, dl = Math.sqrt(d2); wx /= dl; wy /= dl; wz /= dl;
        const cs = n[0] * wx + n[1] * wy + n[2] * wz, cl = wy;
        let E = 0;
        if (cs > 0 && cl > 0 && !occluded(p, [wx, wy, wz], dl)) E = cs * cl / d2 * (4 * LS * LS) / Math.PI;
        const r1 = Math.random(), r2 = Math.random(), rr = Math.sqrt(r1), ph = 2 * Math.PI * r2;
        const a = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const t1 = V.normalize(V.cross(a, n)), b1 = V.cross(n, t1), lz = Math.sqrt(1 - r1);
        const dir = [t1[0] * rr * Math.cos(ph) + b1[0] * rr * Math.sin(ph) + n[0] * lz, t1[1] * rr * Math.cos(ph) + b1[1] * rr * Math.sin(ph) + n[1] * lz, t1[2] * rr * Math.cos(ph) + b1[2] * rr * Math.sin(ph) + n[2] * lz];
        const sky = occluded(p, dir, Infinity) ? 0 : 1;
        return [h.alb[0] * (LE[0] * E + SKY[0] * sky), h.alb[1] * (LE[1] * E + SKY[1] * sky), h.alb[2] * (LE[2] * E + SKY[2] * sky)];
      }
      function renderBuf(spp) {
        const out = new Float32Array(RW * RH * 3);
        for (let i = 0; i < RW * RH; i++) {
          const h = hits[i];
          if (!h) { out[i * 3] = BG[0]; out[i * 3 + 1] = BG[1]; out[i * 3 + 2] = BG[2]; continue; }
          let r = 0, g = 0, b = 0;
          for (let s = 0; s < spp; s++) { const c = shade(h); r += c[0]; g += c[1]; b += c[2]; }
          out[i * 3] = r / spp; out[i * 3 + 1] = g / spp; out[i * 3 + 2] = b / spp;
        }
        return out;
      }
      function weight(src, mode, i, j, dx, dy, R) {
        const ss = R / 2 + 0.5, sp = Math.exp(-(dx * dx + dy * dy) / (2 * ss * ss));
        if (mode === 'box') return { w: 1 };
        if (mode === 'bilateral') {
          const er = src[j * 3] - src[i * 3], eg = src[j * 3 + 1] - src[i * 3 + 1], eb = src[j * 3 + 2] - src[i * 3 + 2];
          const cf = Math.exp(-(er * er + eg * eg + eb * eb) / (2 * 0.03));
          return { w: sp * cf, sp, cf };
        }
        const hi = hits[i], hj = hits[j];
        if (!hi || !hj) return { w: 0 };
        const nd = Math.max(0, hi.n[0] * hj.n[0] + hi.n[1] * hj.n[1] + hi.n[2] * hj.n[2]);
        const nf = Math.pow(nd, st.k), df = Math.exp(-Math.abs(hi.t - hj.t) / (st.sz * hi.t));
        return { w: sp * nf * df, sp, nf, df };
      }
      function filter(src, mode, R) {
        if (mode === 'none') return src;
        const out = new Float32Array(src.length);
        for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
          const i = y * RW + x, hi = hits[i];
          if (!hi && mode !== 'box') { out[i * 3] = src[i * 3]; out[i * 3 + 1] = src[i * 3 + 1]; out[i * 3 + 2] = src[i * 3 + 2]; continue; }
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= RW || yy >= RH) continue;
            const j = yy * RW + xx, hj = hits[j];
            let cr = src[j * 3], cg = src[j * 3 + 1], cb = src[j * 3 + 2];
            const w = weight(src, mode, i, j, dx, dy, R).w;
            if (mode === 'guided') {
              if (!hj) continue;
              cr /= hj.alb[0]; cg /= hj.alb[1]; cb /= hj.alb[2];
            }
            sr += w * cr; sg += w * cg; sb += w * cb; sw += w;
          }
          if (sw <= 0) { out[i * 3] = src[i * 3]; out[i * 3 + 1] = src[i * 3 + 1]; out[i * 3 + 2] = src[i * 3 + 2]; continue; }
          const m = mode === 'guided' ? hi.alb : [1, 1, 1];
          out[i * 3] = sr / sw * m[0]; out[i * 3 + 1] = sg / sw * m[1]; out[i * 3 + 2] = sb / sw * m[2];
        }
        return out;
      }
      const disp = v => { const x = v / (1 + v); return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
      function toImage(buf) {
        const img = new ImageData(RW, RH);
        for (let i = 0; i < RW * RH; i++) for (let c = 0; c < 3; c++) img.data[i * 4 + c] = Math.round(255 * Math.min(1, Math.max(0, disp(buf[i * 3 + c]))));
        for (let i = 0; i < RW * RH; i++) img.data[i * 4 + 3] = 255;
        return img;
      }
      function auxImage(kind) {
        const img = new ImageData(RW, RH);
        for (let i = 0; i < RW * RH; i++) {
          const h = hits[i];
          let c = [0.1, 0.1, 0.12];
          if (h) c = kind === 'alb' ? h.alb.map(v => Math.pow(v, 1 / 2.2)) : kind === 'nrm' ? h.n.map(v => 0.5 + 0.5 * v) : [1 - Math.min(1, h.t / 9), 1 - Math.min(1, h.t / 9), 1 - Math.min(1, h.t / 9)];
          for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.round(255 * c[k]);
          img.data[i * 4 + 3] = 255;
        }
        return img;
      }
      const rmse = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const e = disp(a[i]) - disp(b[i]); s += e * e; } return Math.sqrt(s / a.length); };
      let ref = null, noisy = null, filtered = null, imgs = {};
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const oc = off.getContext('2d');
      const f = api.fig(el, (g, W, H) => {
        if (!ref) ref = renderBuf(256);
        if (!noisy) { noisy = renderBuf(st.spp); filtered = null; imgs.noisy = toImage(noisy); }
        if (!filtered) { filtered = filter(noisy, st.filt, st.rad); imgs.filt = toImage(filtered); }
        if (!imgs.ref) imgs.ref = toImage(ref);
        g.clearRect(0, 0, W, H);
        const gap = 8, pw = Math.min((W - 2 * gap) / 3, 210 * RW / RH), ph = pw * RH / RW;
        const x0 = (W - 3 * pw - 2 * gap) / 2, y0 = 22;
        geo = { x0, y0, pw, ph, gap };
        const third = st.third === 'ref' ? imgs.ref : auxImage(st.third);
        const panels = [[imgs.noisy, `noisy · ${st.spp} spp`], [imgs.filt, st.filt === 'none' ? 'no filter' : st.filt + ' filter'], [third, { ref: 'reference · 256 spp', alb: 'albedo (no noise)', nrm: 'normals (no noise)', dep: 'depth (no noise)' }[st.third]]];
        g.imageSmoothingEnabled = false;
        panels.forEach(([im, label], k) => {
          oc.putImageData(im, 0, 0);
          const x = x0 + k * (pw + gap);
          g.drawImage(off, x, y0, pw, ph);
          api.text(g, label, x + pw / 2, 10, api.css('--ink'), 'center', 12, 600);
        });
        const e0 = rmse(noisy, ref), e1 = rmse(filtered, ref);
        api.text(g, `error ${(100 * e0).toFixed(1)}%`, x0 + pw / 2, y0 + ph + 12, api.css('--mute'), 'center', 12);
        api.text(g, `error ${(100 * e1).toFixed(1)}%`, x0 + pw * 1.5 + gap, y0 + ph + 12, e1 < e0 ? api.css('--ok') : api.css('--bad'), 'center', 12);
        let hv = 'Hover a pixel in any image to see its neighbour weights.';
        if (st.hov && st.filt !== 'none') {
          const [hx, hy] = st.hov, i = hy * RW + hx, R = st.rad, N = 2 * R + 1;
          panels.forEach((_, k) => { g.strokeStyle = api.css('--ray'); g.lineWidth = 2; g.strokeRect(x0 + k * (pw + gap) + hx * pw / RW - 3, y0 + hy * ph / RH - 3, 6, 6); });
          const ws = []; let mx = 0;
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const xx = hx + dx, yy = hy + dy;
            const w = xx < 0 || yy < 0 || xx >= RW || yy >= RH || (!hits[i] && st.filt !== 'box') ? 0 : weight(noisy, st.filt, i, yy * RW + xx, dx, dy, R).w;
            ws.push(w); mx = Math.max(mx, w);
          }
          const top = y0 + ph + 26, cs = Math.max(3, Math.min(9, (H - top - 6) / N)), kx = W / 2 - cs * N / 2;
          ws.forEach((w, q) => { const v = Math.round(255 * (mx > 0 ? w / mx : 0)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(kx + (q % N) * cs, top + Math.floor(q / N) * cs, cs - 0.5, cs - 0.5); });
          g.strokeStyle = api.css('--ray'); g.lineWidth = 1.5; g.strokeRect(kx + R * cs, top + R * cs, cs, cs);
          api.text(g, 'weights of the neighbours', kx - 8, top + cs * N / 2, api.css('--mute'), 'right', 11);
          const nb = R, j = Math.min(RW - 1, hx + nb) + hy * RW, d = weight(noisy, st.filt, i, j, Math.min(RW - 1, hx + nb) - hx, 0, R);
          hv = `pixel (${hx}, ${hy}), neighbour ${Math.min(RW - 1, hx + nb) - hx} px to the right: ` + (st.filt === 'box' ? 'box blur: every weight is 1.' : st.filt === 'bilateral' ? `distance ${d.sp.toFixed(3)} × colour similarity ${d.cf.toFixed(3)} = <b>${d.w.toFixed(3)}</b>` : d.sp === undefined ? 'one of the two pixels is sky (no surface): weight 0.' : `distance ${d.sp.toFixed(3)} × normal (n_i·n_j)^${st.k} = ${d.nf.toFixed(3)} × depth ${d.df.toFixed(3)} = <b>${d.w.toFixed(3)}</b>`);
        }
        ro.innerHTML = `Noisy error ${(100 * e0).toFixed(1)}% → filtered ${(100 * e1).toFixed(1)}%. ` + (st.filt === 'box' ? 'The box blur also smears the checker floor and the sphere edges: the error stays high where there is real detail.' : st.filt === 'bilateral' ? 'At low sample counts the noise itself looks like edges, so the colour-only filter keeps much of it.' : st.filt === 'guided' ? 'Edges come from the clean normal and depth buffers and the floor texture from the albedo buffer, so only the lighting is blurred.' : 'Pick a filter.') + '<br>' + hv;
      }, { height: 340 });
      ro = api.readout(el);
      f.canvas.addEventListener('pointermove', e => {
        if (!geo) return;
        const r = f.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        let nh = null;
        for (let k = 0; k < 3; k++) {
          const px = x - (geo.x0 + k * (geo.pw + geo.gap)), py = y - geo.y0;
          if (px >= 0 && py >= 0 && px < geo.pw && py < geo.ph) nh = [Math.floor(px / geo.pw * RW), Math.floor(py / geo.ph * RH)];
        }
        if (String(nh) !== String(st.hov) && nh) { st.hov = nh; f.redraw(); }
      });
    } },
    { type: 'callout', kind: 'try', html: '<p>Pick the guided filter at 4 spp and hover the edge of the orange ball: the bright cells stop exactly at the silhouette. Set the normal strictness k to 0 and the depth tolerance to its maximum: the weights spill across the edge and the error rises. Hover the same spot with the colour-only bilateral filter: the pattern is speckled, because it judges by noisy colours.</p>' },
    { type: 'text', html: `<p>What the guided filter computes, written down. Each neighbour’s weight is a product of three factors, the ones in the readout:</p>` },
    { type: 'math', formula: `out_i = Σ_j  w_ij · c_j  /  Σ_j  w_ij

w_ij = exp(−|x_i − x_j|² / 2σ_s²) · <span class="hb">max(0, n_i · n_j)^k</span> · <span class="hv">exp(−|z_i − z_j| / σ_z)</span>

c_j = colour_j / albedo_j        (filter the lighting, not the texture)`,
      legend: [
        ['i, j', 'the pixel being filtered and one of its neighbours'],
        ['c_j', 'the noisy value of the neighbour; here the colour divided by the albedo ("demodulated")'],
        ['x', 'pixel position; the first factor is an ordinary Gaussian blur'],
        ['n, z', 'normal and depth from the auxiliary buffers: different normal or depth means a different surface, weight near 0'],
        ['σ_s, σ_z, k', 'how wide the blur is and how strict the edge tests are (in the widget, σ_z is relative to the depth)'],
      ],
      caption: 'Dividing by albedo first means texture detail (a checker floor, printed text) is never blurred: it is multiplied back in after filtering.' },
    { type: 'text', html: `<p>Real denoisers go further in two directions:</p>
<ul><li><b>Neural denoisers.</b> Intel's <b>Open Image Denoise</b> (OIDN, 2019, open source) and NVIDIA's <b>OptiX denoiser</b> (2017) are convolutional neural networks (U-Net shaped) trained on thousands of pairs of noisy and converged renders. They take the same inputs as our guided filter (colour, albedo, normal) and learn what is noise and what is detail. Blender, Arnold, RenderMan and most other renderers ship one of them.</li>
<li><b>Spatiotemporal filters.</b> <b>SVGF</b> (Schied et al., 2017) is built for games with 1 sample per pixel. It reprojects the previous frames onto the current one (so effectively it accumulates samples over time), estimates the noise level (variance) per pixel, and runs a few passes of an edge-aware à-trous wavelet filter whose strength follows that variance. NVIDIA's DLSS Ray Reconstruction (2023) replaces such hand-tuned filters with a network that also upscales.</li></ul>` },
    { type: 'callout', kind: 'warn', title: 'A denoiser is not free', html: `<p>Denoisers guess. At very low sample counts they invent smooth, plausible lighting that may be wrong: blotchy shadows, missing caustics, details that “boil” over time in animation. Use them for previews and final frames with a reasonable sample count, but judge your physics on the raw converged image.</p>` },
    { type: 'quiz', q: 'Why do denoisers such as OIDN take albedo and normal images in addition to the noisy colour?', options: [
      { text: 'To make the final image more colourful', why: 'They are inputs that guide the filter; the output colour still comes from the noisy render.' },
      'They are almost noise-free and show where real edges and texture are, so the filter can blur the noise without blurring the detail',
      { text: 'Because neural networks need at least three input images', why: 'The network would work with one input; it just works much better with clean guides.' },
      { text: 'To compute the lighting again from scratch', why: 'A denoiser never traces rays; it only filters what the renderer produced.' },
    ], answer: 1, explain: 'Albedo, normal and depth depend only on the first hit, not on random light paths. They tell the filter which neighbours belong to the same surface and which detail is texture rather than noise.' },

    { type: 'h', text: 'Real-time path tracing today' },
    { type: 'text', html: `<p>Until 2018, ray tracing in games was a demo. Then NVIDIA's Turing GPUs added [[rt cores|RT cores]]: hardware that walks a BVH and tests ray–triangle hits (exactly your <code>hitAABB</code> and <code>hitTriangle</code>, in silicon). DirectX Raytracing (2018) and Vulkan Ray Tracing (2020) exposed them, AMD (2020), Intel (2022) and Apple (2023) followed. You hand the driver triangles; it builds the BVH and gives you <code>traceRay()</code>.</p>
<p>Hardware alone gives a few rays per pixel per frame at 60 fps. Full path tracing in games (Quake II RTX in 2019, Portal with RTX in 2022, Cyberpunk 2077's “Overdrive” mode in 2023) became possible because of three software ideas stacked together: smart sampling (ReSTIR), denoising (SVGF-style or neural), and upscaling (render at lower resolution, reconstruct the rest).</p>` },
    { type: 'text', html: `<p>The core trick of the first of those ideas fits in a toy. A pixel sees 16 lights; some matter a lot (bright and near), most hardly at all. Tracing a shadow ray is expensive, so the pixel may trace only one. Which light should it pick? Look at a few random candidates cheaply, then keep one of them, favouring the promising ones.</p>` },
    { type: 'widget', title: 'Pick one light out of many', caption: 'Grey outlines: how much each light would really contribute (the ideal share of picks). Orange bars: how often each light was actually picked. Each pick draws M random candidates and keeps one with probability proportional to its estimated contribution, using a running “reservoir”. Increase M and watch the bars fit the outlines.', setup(el, api) {
      const P = [0.02, 0.4, 0.05, 0.01, 0.9, 0.03, 0.02, 0.15, 0.01, 0.6, 0.02, 0.04, 0.01, 0.25, 0.02, 0.05];
      const N = P.length, tot = P.reduce((a, b) => a + b, 0), target = P.map(p => p / tot);
      const st = { M: 1, cnt: new Array(N).fill(0), n: 0, last: null };
      const pick = () => {
        let wsum = 0, y = -1;
        const cands = [];
        for (let m = 0; m < st.M; m++) {
          const k = Math.floor(Math.random() * N), w = P[k] / (1 / N);
          wsum += w;
          const keep = Math.random() < w / wsum;
          if (keep) y = k;
          cands.push([k, w]);
        }
        return { y, wsum, cands };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), ray = api.css('--ray'), ink = api.css('--ink');
        const pl = 12, pr = W - 12, pb = H - 26, pt = 16, bw = (pr - pl) / N, mxv = Math.max(...target) * 1.15;
        const Y = v => pb - v / mxv * (pb - pt);
        for (let k = 0; k < N; k++) {
          const x = pl + k * bw, h = st.n ? st.cnt[k] / st.n : 0;
          g.fillStyle = ray; g.fillRect(x + 2, Y(Math.min(h, mxv)), bw - 4, pb - Y(Math.min(h, mxv)));
          g.strokeStyle = mute; g.lineWidth = 1.5; g.strokeRect(x + 2, Y(target[k]), bw - 4, pb - Y(target[k]));
          if (st.last && st.last.y === k) api.circle(g, [x + bw / 2, pb + 12], 4, null, ink);
          if (bw > 18) api.text(g, String(k + 1), x + bw / 2, pb + 12, mute, 'center', 10);
        }
      }, { height: 220 });
      const ro = api.readout(el);
      const upd = () => {
        f.redraw();
        const tv = st.n ? 0.5 * target.reduce((s, t, k) => s + Math.abs(st.cnt[k] / st.n - t), 0) : 0;
        const L = st.last;
        ro.innerHTML = `M = ${st.M} candidates per pick · ${st.n.toLocaleString()} picks · mismatch between bars and outlines: <b>${(100 * tv).toFixed(1)}%</b>` +
          (L ? `<br>last pick: candidates ${L.cands.slice(0, 8).map(([k, w]) => `light ${k + 1} (weight ${w.toFixed(2)})`).join(', ')}${L.cands.length > 8 ? ', …' : ''} → kept <b>light ${L.y + 1}</b>, weight sum ${L.wsum.toFixed(2)}` : '');
      };
      const run = k => { for (let i = 0; i < k; i++) { const r = pick(); st.cnt[r.y]++; st.n++; st.last = r; } upd(); };
      const c = api.controls(el);
      c.slider({ label: 'candidates per pick M', min: 1, max: 64, step: 1, value: st.M, format: v => String(v), onInput: v => { st.M = v; st.cnt.fill(0); st.n = 0; st.last = null; run(2000); } });
      c.button({ label: 'One pick', onClick: () => run(1) });
      c.button({ label: '+2000 picks', primary: true, onClick: () => run(2000) });
      run(2000);
    } },
    { type: 'callout', kind: 'try', html: '<p>With M = 1 every light is picked equally often, so most shadow rays go to useless lights. At M = 8 the bars already lean towards the bright lights; at M = 64 they almost match the outlines. ReSTIR’s second trick is to get a large M cheaply, by borrowing candidates from neighbouring pixels and from the previous frame.</p>' },
    { type: 'steps', title: 'ReSTIR in five steps', items: [
      { title: 'The problem', html: `<p>A night city has 10,000 lights. Next event estimation picks one light per pixel, usually a useless one (far away or hidden). The image is mostly noise.</p>` },
      { title: 'Resampled importance sampling', html: `<p>Draw M cheap candidate lights (say 32) from an easy distribution p. Give each a weight: how much it <i>would</i> contribute ignoring shadows (cheap to compute: no ray) divided by p. Keep one candidate, picked with probability proportional to its weight. Only that one gets a shadow ray. This is RIS (Talbot, Cline and Egbert, 2005): the chosen sample is distributed almost as if you could sample by actual contribution.</p>` },
      { title: 'A reservoir holds the choice', html: `<p>Weighted <b>reservoir sampling</b> picks one item from a stream with probability proportional to its weight, keeping only the current pick and the running sum of weights. So each pixel stores a tiny “reservoir”: one light sample, a weight sum and a count. Two reservoirs can be merged in constant time, as if all their candidates had been seen together.</p>` },
      { title: 'Reuse in space and time', html: `<p>The key insight of [[restir|ReSTIR]] (Bitterli, Wyman, Pharr, Shirley, Lefohn and Jarosz, 2020): neighbouring pixels and the previous frame have already found good lights. Merge your reservoir with the reprojected one from the last frame and with a few random neighbours. After a few frames, each pixel effectively chose from thousands of candidates, for the price of a handful of rays.</p>` },
      { title: 'Beyond direct light', html: `<p>ReSTIR GI (Ouyang et al., 2021) reuses whole indirect bounces the same way, and ReSTIR PT (Lin et al., 2022) generalises it to full paths. The care is in the details: reused samples come from other pixels with other surfaces, so their weights must be corrected (with a form of MIS) or the image becomes biased.</p>` },
    ] },
    { type: 'math', formula: `candidates  x₁ … x_M  drawn from a cheap pdf p
weights     w_i = p̂(x_i) / p(x_i)
choose y = x_i with probability  w_i / Σ w

estimate    ⟨L⟩ = f(y) / p̂(y) · (1/M) · Σ_i w_i`,
      legend: [
        ['p', 'an easy distribution to draw from, for example “every light equally likely”'],
        ['p̂', 'the target: roughly the contribution of a sample without the shadow ray (light power × BRDF × cosine / distance²)'],
        ['f(y)', 'the full contribution of the chosen sample, including visibility (the one shadow ray)'],
        ['M', 'number of candidates; with spatial and temporal reuse it effectively becomes thousands'],
      ],
      caption: 'Read it as importance sampling where the “pdf” is p̂ itself, corrected by the average weight. It is unbiased as long as p̂ > 0 wherever f > 0.' },
    { type: 'text', html: `<p>On the web, [[webgpu|WebGPU]] (in Chrome since 2023 and in the other major browsers since) has compute shaders, storage buffers and float textures, which is everything a path tracer needs. The core API exposes no hardware ray tracing, so WebGPU path tracers build their own BVH on the CPU, flatten it into a buffer and traverse it in a shader: exactly the structure of your <code>buildBVH</code> and <code>traceBVH</code>.</p>` },
    { type: 'quiz', q: 'What is the central idea that makes ReSTIR work with only a few rays per pixel?', options: [
      { text: 'It traces rays at lower resolution and upscales', why: 'That is upscaling, a separate technique often used alongside it.' },
      { text: 'It skips shadow rays entirely', why: 'Each pixel still traces a shadow ray for its chosen sample; visibility is what makes the result correct.' },
      'Each pixel keeps a small reservoir with one good light sample and merges it with the reservoirs of neighbouring pixels and of the previous frame',
      { text: 'It replaces Monte Carlo integration with a neural network', why: 'ReSTIR is pure Monte Carlo resampling; neural networks appear in denoisers, not here.' },
    ], answer: 2, explain: 'Reservoirs make reuse cheap: one sample, a weight sum and a count per pixel. Merging with neighbours and the last frame turns a few candidates into effectively thousands.' },

    { type: 'h', text: 'How production renderers differ from yours' },
    { type: 'text', html: `<p>The core of every renderer below is the loop you wrote: trace, hit, sample the BSDF, next event estimation with MIS, Russian roulette, accumulate. The differences are in scale and engineering.</p>` },
    { type: 'table', head: ['Renderer', 'Who and where', 'What is special'], rows: [
      ['Cycles', 'Blender (open source, since 2011)', 'Unidirectional path tracer on CPU and every GPU vendor (CUDA/OptiX, HIP, Metal, oneAPI). OIDN and OptiX denoising, light trees for many lights, Principled BSDF. The best one to read source code of.'],
      ['Arnold', 'Solid Angle, now Autodesk', 'Marcos Fajardo’s brute-force Monte Carlo path tracer, built to scale to huge film scenes with little tuning. Used on <i>Gravity</i> and countless VFX shots.'],
      ['RenderMan', 'Pixar', 'Ran on the REYES micropolygon rasterizer for decades (Cook, Carpenter, Catmull, 1987). Switched to path tracing (RIS) in 2014; <i>Finding Dory</i> (2016) was Pixar’s first fully path-traced feature. XPU renders on CPU and GPU together.'],
      ['Hyperion, Manuka', 'Disney, Weta FX', 'In-house film renderers. Hyperion sorts huge batches of rays for coherent memory access (since <i>Big Hero 6</i>, 2014). Manuka is a spectral path tracer, like your lesson 18.'],
      ['PBRT-v4, Mitsuba 3', 'Research', 'PBRT is the textbook renderer (4th edition, 2023, GPU path via OptiX). Mitsuba 3 is differentiable: it computes how the image changes when you change the scene, used for inverse rendering.'],
      ['Game engines', 'Unreal (Lumen), Cyberpunk RT Overdrive…', 'Mostly hybrid: rasterize the first hit, trace rays for shadows, reflections and global illumination at 1–2 samples per pixel, then ReSTIR + denoising + upscaling.'],
    ], caption: 'Your renderer has the same physics. What it lacks is the list below.' },
    { type: 'table', head: ['Production feature', 'Why it matters'], rows: [
      ['Meshes, instancing, subdivision surfaces', 'Billions of triangles; a forest is one tree copied 10,000 times with a transform each.'],
      ['Two-level BVH, SAH builds, compressed nodes', 'Fast builds for animation and BVHs that fit in memory.'],
      ['Layered materials (OpenPBR, Autodesk Standard Surface)', 'Coat over metal over base, sheen for fabric, thin film, subsurface scattering for skin.'],
      ['Many-light sampling (light trees, ReSTIR)', 'Thousands of lamps without noise.'],
      ['Volumes', 'Fog, smoke, clouds, fire: light scattering inside a medium.'],
      ['Motion blur and depth of field', 'Rays get a random time and lens position (you did the lens part).'],
      ['Colour management (OpenColorIO, ACES)', 'Consistent colour from camera plates to cinema projector.'],
      ['Adaptive sampling and denoising', 'Stop sampling pixels that are already converged; denoise the rest.'],
    ] },
    { type: 'callout', kind: 'intuition', title: 'Rasterization did not lose', html: `<p>Games still rasterize most pixels, because for the first hit from the camera, rasterization is simply faster. Ray tracing takes over for everything rasterization fakes: shadows, reflections, indirect light. And film renderers that “switched to path tracing” did it once computers got fast enough that artist time cost more than render time: physically based light needs far fewer manual cheats.</p>` },

    { type: 'h', text: 'Where to go next' },
    { type: 'table', head: ['Resource', 'Where', 'Good for'], rows: [
      ['<i>Ray Tracing in One Weekend</i> series (Shirley, Black, Hollasch)', '<a href="https://raytracing.github.io" target="_blank" rel="noopener">raytracing.github.io</a>', 'Three short free books. A second, gentle pass over everything here, plus BVHs, textures, motion blur, and a rigorous Monte Carlo book. Great to port to your own language.'],
      ['<i>Physically Based Rendering</i>, 4th ed. (Pharr, Jakob, Humphreys)', '<a href="https://pbr-book.org" target="_blank" rel="noopener">pbr-book.org</a>', 'The bible, free online. Every algorithm with complete code and derivations: BVH/SAH, sampling, microfacets, volumes, spectral rendering, GPU. Read the chapter for whatever you are building.'],
      ['Scratchapixel', '<a href="https://www.scratchapixel.com" target="_blank" rel="noopener">scratchapixel.com</a>', 'Beginner-friendly long articles on the maths: matrices, ray–triangle, rasterization, Monte Carlo. Good when a formula feels like magic.'],
      ['3Blue1Brown, <i>Essence of Linear Algebra</i>', '<a href="https://www.3blue1brown.com/topics/linear-algebra" target="_blank" rel="noopener">3blue1brown.com</a>', 'Short animated videos that make vectors, matrices, determinants and cross products visual. Watch before diving into transforms.'],
      ['LearnOpenGL, PBR theory', '<a href="https://learnopengl.com/PBR/Theory" target="_blank" rel="noopener">learnopengl.com/PBR/Theory</a>', 'The microfacet BRDF (D, G, F) explained for real-time rendering, and how games approximate image-based lighting.'],
      ['Inigo Quilez’s articles', '<a href="https://iquilezles.org/articles" target="_blank" rel="noopener">iquilezles.org/articles</a>', 'Ray–shape intersectors for every shape, signed distance functions, noise, fog, colour palettes. The master of Shadertoy.'],
      ['<i>The Book of Shaders</i> (Gonzalez Vivo, Lowe)', '<a href="https://thebookofshaders.com" target="_blank" rel="noopener">thebookofshaders.com</a>', 'Fragment shaders from zero: shaping functions, patterns, noise. Ideal for procedural textures.'],
      ['WebGL2 Fundamentals', '<a href="https://webgl2fundamentals.org" target="_blank" rel="noopener">webgl2fundamentals.org</a>', 'How the GPU plumbing this course hides from you works: buffers, textures, framebuffers, ping-pong accumulation.'],
      ['WebGPU Fundamentals', '<a href="https://webgpufundamentals.org" target="_blank" rel="noopener">webgpufundamentals.org</a>', 'The same author for WebGPU: compute shaders and storage buffers, the route to a fast browser path tracer with a BVH.'],
      ['Eric Veach’s PhD thesis (1997)', '<a href="https://graphics.stanford.edu/papers/veach_thesis/" target="_blank" rel="noopener">graphics.stanford.edu/papers/veach_thesis</a>', 'The source of multiple importance sampling, bidirectional path tracing and Metropolis light transport. Dense but beautiful; chapters 9 and 10 are the classics.'],
      ['Jacco Bikker, <i>How to build a BVH</i>', '<a href="https://jacco.ompf2.com" target="_blank" rel="noopener">jacco.ompf2.com</a>', 'A hands-on blog series from naive BVH to SAH, binning, refitting, instancing and GPU traversal. Pairs with his tinybvh library.'],
    ] },
    { type: 'steps', title: 'A project ladder', items: [
      { title: '1. The Cornell box', html: `<p>Red wall, green wall, white box, a square light in the ceiling: the test scene from Cornell University (Goral et al., 1984), with published measured data. Add quads to your path tracer, sample the area light with NEE, and compare against a reference render. If yours matches, your physics is right. Colour bleeding from the walls is the reward.</p>` },
      { title: '2. Real models: glTF + BVH + HDRI', html: `<p>Load a [[gltf|glTF]] model (the Khronos sample models are free), put the triangles in your SAH BVH, read base colour and normal textures, and light it with an HDR environment map (Poly Haven has free ones) using the equirectangular mapping from this lesson. Importance-sample the environment by brightness. This is the step where it starts to look like a product shot.</p>` },
      { title: '3. A glass of water', html: `<p>Nested dielectrics: glass (n = 1.5) holding water (n = 1.33), with correct interfaces between them. Then the caustic on the table. Caustics from small lights are the nightmare of unidirectional path tracing; this is where you learn bidirectional path tracing, photon mapping or path guiding, and why they exist.</p>` },
      { title: '4. Real-time in WebGPU', html: `<p>Port your GLSL path tracer to WGSL compute shaders, with a flattened BVH in a storage buffer. Add temporal accumulation with reprojection when the camera moves, an à-trous edge-aware denoiser, and maybe ReSTIR for many lights. Aim for an interactive scene with a few hundred thousand triangles.</p>` },
      { title: '5. Volumetrics', html: `<p>Fog, smoke and clouds: light scattering inside a medium. Learn Beer–Lambert transmittance (you met it in coloured glass), phase functions (Henyey–Greenstein), and free-flight sampling with delta tracking for clouds stored in a 3D grid (OpenVDB). Light shafts through a window are the classic result.</p>` },
    ] },
    { type: 'callout', kind: 'try', title: 'Keep a gallery', html: `<p>Save a PNG every time something new works, wrong ones included. A folder of “first Cornell box”, “BVH bug that made everything inside out”, “first caustic” is the best motivation there is, and the bugs are often the most beautiful images.</p>` },
    { type: 'recap', items: [
      'Any point of a triangle is P = w·A + u·B + v·C with w + u + v = 1; it is inside when all three weights are ≥ 0. These weights blend every per-vertex attribute.',
      'Möller–Trumbore solves the ray–triangle system with two cross products and one division, returning t, u and v.',
      'Smooth shading blends vertex normals; keep the geometric normal for ray offsets.',
      'A [[bvh]] of [[aabb|AABBs]] lets rays skip whole branches: cost ≈ log₂ N instead of N. Median split builds a balanced tree; SAH builds a faster one.',
      'Spherical UVs come from atan2 and asin of the normal; textures can drive colour, roughness and normals ([[normal map|normal maps]] fake bumps through shading only).',
      'Denoisers filter Monte Carlo noise using clean [[auxiliary buffers]]; OIDN and OptiX are neural, SVGF is a spatiotemporal edge-aware filter.',
      'Real-time path tracing = [[rt cores|RT cores]] + [[restir|ReSTIR]] resampling + denoising + upscaling. Production renderers run your same loop at a much larger scale.',
    ] },
    { type: 'text', html: `<p>Next: the playground. A complete CPU path tracer and a complete GPU path tracer with glass, gold and a sun, ready for you to break, extend and make your own.</p>` },
  ],
});
}
