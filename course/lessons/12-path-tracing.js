{
Course.glossary({
  'rendering equation': 'The equation (Kajiya, 1986) that says how much light leaves a point in a direction: the light it emits plus all light arriving from every direction, weighted by the BRDF and the cosine factor. Path tracing is a Monte Carlo solver for it.',
  'throughput': 'The running product of all bounce weights (BRDF · cos / pdf) along a path. It says what fraction of the light found at the end of the path makes it back to the camera.',
  'bounce': 'One scattering event: a light path hits a surface and leaves it in a new direction.',
  'indirect light': 'Light that reaches a point after bouncing off at least one other surface, as opposed to light that comes straight from a light source or the sky.',
  'colour bleeding': 'Coloured light carried from one surface to another by diffuse bounces: a white floor next to a red wall turns pink.',
  'firefly': 'A single very bright pixel in a Monte Carlo render, caused by a rare path that found a small, very bright light by chance.',
  'estimator': 'A formula that turns random samples into a guess of an unknown number. It is unbiased when its average equals the true value.',
});

const PT_PRELUDE = `// ---- camera (lesson 4): vertical field of view, y = 0 is the top row ----
function makeCamera(pos, lookAt, fovDeg) {
  var forward = normalize(sub(lookAt, pos));
  var right = normalize(cross(forward, [0, 1, 0]));
  var up = cross(right, forward);
  return { pos: pos, forward: forward, right: right, up: up, tanHalf: Math.tan(fovDeg * PI / 360) };
}
// (x, y) may be fractional: x + random() - 0.5 jitters the ray inside the pixel.
// w, h are optional (default: the canvas size), handy for split-screen images.
function cameraRay(cam, x, y, w, h) {
  w = w || width; h = h || height;
  var u = (2 * (x + 0.5) / w - 1) * cam.tanHalf * (w / h);
  var v = (1 - 2 * (y + 0.5) / h) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, u), mul(cam.up, v)))) };
}

// ---- shapes (lessons 5 and 6): nearest t > 1e-4, or Infinity ----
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
// nearest hit: { t, p, n, obj } with n facing against d, or null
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

// ---- random directions (lesson 11) ----
// uniform on the hemisphere around n: pdf = 1 / (2π) per steradian.
// A uniform point on the whole sphere (height z uniform in [-1, 1]),
// mirrored to the side of n when it lands below the surface.
function sampleHemisphere(n) {
  var z = 1 - 2 * random(), r = Math.sqrt(Math.max(0, 1 - z * z)), phi = 2 * PI * random();
  var w = [r * Math.cos(phi), r * Math.sin(phi), z];
  return dot(w, n) < 0 ? mul(w, -1) : w;
}

// ---- the world ----
function skyBlue(d) {
  if (d[1] < 0) return [0.35, 0.32, 0.3];
  var t = Math.sqrt(d[1]);
  return mix([1.1, 1.0, 0.88], [0.25, 0.45, 1.0], t);
}
var SUN_DIR = normalize([-0.55, 0.62, 0.55]);
var SUN_COS = Math.cos(5 * PI / 180);
function sunnySky(d) {
  if (dot(d, SUN_DIR) > SUN_COS) return [420, 385, 330];
  return mul(skyBlue(d), 0.5);
}
function background(scene, d) {
  return scene.sky ? scene.sky(d) : [0, 0, 0];
}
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
var cam = makeCamera([0.6, 1.25, 2.2], [-0.35, 0.65, -2.6], 42);`;

const PT_RECURSIVE = `// one-sample estimator of the rendering equation, uniform hemisphere sampling
function radiance(scene, o, d, depth) {
  var hit = intersect(scene, o, d);
  if (!hit) return background(scene, d);
  if (depth >= scene.maxDepth) return [0, 0, 0];
  var wi = sampleHemisphere(hit.n);
  var cos = dot(wi, hit.n);
  var Li = radiance(scene, add(hit.p, mul(hit.n, 1e-4)), wi, depth + 1);
  // (albedo / π) · Li · cos / (1 / 2π)  =  2 · albedo · cos · Li
  return mul(hit.obj.material.color, mul(Li, 2 * cos));
}`;

const PT_LOOP = `// the same estimator, unrolled into a loop with a throughput
function radiance(scene, o, d) {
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

const PT_CHECK_BASE = `const floorOf = a => ({ type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: a } });
const avg = (sc, o, d, N) => { let s = [0, 0, 0]; for (let i = 0; i < N; i++) s = add(s, radiance(sc, o, d, 0)); return div(s, N); };
expect(typeof radiance === 'function', 'radiance(scene, o, d, depth) is defined');
const empty = { objects: [], sky: d => [0.2, 0.4, 0.6], maxDepth: 4 };
expect(near(radiance(empty, [0, 0, 0], [0, 1, 0], 0), [0.2, 0.4, 0.6]), 'A ray that hits nothing returns the sky: background(scene, d)');
const grey = { objects: [floorOf([0.5, 0.5, 0.5])], sky: d => [1, 1, 1], maxDepth: 4 };
const g = avg(grey, [0, 1, 0], [0, -1, 0], 20000);
expect(near(g[0], 0.5, 0.025), 'A floor with albedo 0.5 under a uniform sky of radiance 1 must average 0.5 (you got ' + g[0].toFixed(3) + '). Too dark by 2×? You forgot the 2 = 1/(π·pdf). Too bright? Check the cosine.');
const col = avg({ objects: [floorOf([1, 0.5, 0.25])], sky: d => [1, 1, 1], maxDepth: 4 }, [0, 1, 0], [0, -1, 0], 20000);
expect(near(col, [1, 0.5, 0.25], 0.04), 'Each colour channel is multiplied by its own albedo: a [1, 0.5, 0.25] floor averages [1, 0.5, 0.25]');
const zen = avg({ objects: [floorOf([1, 1, 1])], sky: d => [d[1], d[1], d[1]], maxDepth: 4 }, [0, 1, 0], [0, -1, 0], 20000);
expect(near(zen[0], 2 / 3, 0.03), 'Under a sky that is bright overhead and dark at the horizon (radiance = d.y), a white floor must average 2/3 (you got ' + zen[0].toFixed(3) + '). 0.5 means the weight 2 · cos is missing: every direction counts with its own cosine.');
const capped = avg({ objects: [floorOf([0.5, 0.5, 0.5]), { type: 'plane', point: [0, 3, 0], normal: [0, -1, 0], material: { color: [1, 1, 1] } }], sky: d => [1, 1, 1], maxDepth: 3 }, [0, 1, 0], [0, -1, 0], 200);
expect(near(capped, [0, 0, 0]), 'Between a floor and a ceiling the sky is never reached, so every path ends at the bounce limit and returns black. (Did you stop at scene.maxDepth?)');`;

Course.lesson({
  id: 'path-tracing',
  num: 12,
  part: 'The physics of light',
  title: 'Path tracing: the rendering equation, solved by dice',
  minutes: 65,
  summary: 'Write down the equation that describes all light in a scene, then solve it with random light paths. Your renderer becomes a path tracer: soft sky light, colour bleeding, and honest noise.',
  goals: [
    'read every symbol of the [[rendering equation]] and say what it means physically',
    'turn the equation into a one-sample Monte Carlo [[estimator]] per [[bounce]]',
    'explain [[throughput]] and why a path tracer follows one path instead of a tree of rays',
    'write a diffuse path tracer lit by the sky, then by a sun found by chance',
    'see [[indirect light]] and [[colour bleeding]] appear as you allow more bounces',
  ],
  blocks: [
    { type: 'h', text: 'What the ray tracer of lessons 8 and 9 cannot see' },
    { type: 'text', html: `<p>The ray tracer you built in lessons 8 and 9 is deterministic: from a hit point it asks the lights "can you see me?", and it follows exactly one reflected ray for a mirror and one refracted ray for glass. That is Turner Whitted's 1980 recipe, and it makes crisp, beautiful, <i>wrong</i> images.</p>
<p>Look at any real room. The ceiling is not black, even though no lamp shines on it directly: it is lit by light that bounced off the floor and the walls first. That is <b>[[indirect light]]</b>. A white wall next to a red sofa turns slightly pink: <b>[[colour bleeding]]</b>. Under an overcast sky, objects have soft contact shadows where little sky is visible. None of this happens in a Whitted tracer, because a matte surface scatters light into <i>every</i> direction and the tracer only follows a few chosen ones.</p>
<p>Today you fix that for good. In lesson 10 you learned how light is measured ([[radiance]] and the [[brdf|BRDF]]) and in lesson 11 how to compute an integral with random numbers. Put them together and you get [[path tracing]].</p>` },
    { type: 'callout', kind: 'intuition', title: 'The whole lesson in three sentences', html: `<p>The light leaving a point is the sum of the light arriving from all directions, each reshaped by the surface. That sum is an integral, so we estimate it by picking <b>one</b> random direction and asking what light comes from there. Asking that question is itself the same problem one bounce further, so the code is a recursion, and averaging many such random paths per pixel converges to the true image.</p>` },

    { type: 'h', text: 'The rendering equation, term by term' },
    { type: 'text', html: `<p>Before any symbols, add up the light at one point by hand. The widget is a cross-section through a point on a matte floor (a flat 2D world, so directions are just angles in a half-circle). Sky light arrives from most directions; a red wall on the left blocks some of them. Drag the arrow to pick one incoming direction and read what it brings.</p>
<p>One number differs from 3D. In this flat world a matte floor passes on the share <code>albedo / 2</code> per unit of angle, where lesson 10 found <code>albedo / π</code> per steradian: the cosine adds up to 2 over a half-circle and to π over a hemisphere.</p>` },
    { type: 'widget', title: 'Light arriving at one point', caption: 'Drag the arrow: one incoming direction. The readout says what light arrives along it and how much of it the floor sends to the camera. Then cut the half-circle into patches and add them up: the same sum over directions you built in lesson 10.',
      setup(el, api) {
        const Lsky = 1.0;
        const st = { th: 0.5, wallDeg: 40, alb: 0.8, wallAlb: 0.85, K: 8 };
        let ro = null;
        const Lwall = () => (st.wallAlb / 2) * Lsky;
        const onWall = th => th < -(90 - st.wallDeg) * Math.PI / 180;
        const Li = th => (onWall(th) ? Lwall() : Lsky);
        const contrib = th => (st.alb / 2) * Li(th) * Math.cos(th);
        const sumK = K => { let s = 0; const d = Math.PI / K; for (let i = 0; i < K; i++) s += contrib(-Math.PI / 2 + (i + 0.5) * d) * d; return s; };
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), bad = api.css('--bad'), ok = api.css('--ok');
          const cx = W * 0.56, cy = H - 30, R = Math.min(W * 0.4, H * 0.72);
          fig.map = { cx, cy, R };
          api.line(g, [8, cy], [W - 8, cy], mute, 2);
          const d = Math.PI / st.K, cmax = (st.alb / 2) * Lsky;
          for (let i = 0; i < st.K; i++) {
            const a0 = -Math.PI / 2 + i * d, a1 = a0 + d, mid = (a0 + a1) / 2;
            g.save(); g.globalAlpha = 0.08 + 0.5 * contrib(mid) / cmax; g.fillStyle = onWall(mid) ? bad : nrm;
            g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI / 2 + a0, -Math.PI / 2 + a1); g.closePath(); g.fill(); g.restore();
            api.line(g, [cx, cy], [cx + Math.sin(a0) * R, cy - Math.cos(a0) * R], mute, 0.6);
          }
          const D = R * 0.75, elev = st.wallDeg * Math.PI / 180;
          const wallTop = Math.max(8, cy - D * Math.tan(Math.min(elev, 1.45)));
          api.line(g, [cx - D, cy], [cx - D, wallTop], bad, 6);
          api.text(g, 'red wall', cx - D - 8, (cy + wallTop) / 2, bad, 'right', 12, 600);
          api.text(g, 'sky', cx + R * 0.55, cy - R * 1.02, nrm, 'center', 12, 600);
          api.arrow(g, [cx, cy], [cx, cy - R * 0.3], ink, 1.5);
          api.text(g, 'n', cx + 8, cy - R * 0.3, ink, 'left', 12, 700);
          const tip = [cx + Math.sin(st.th) * R, cy - Math.cos(st.th) * R];
          if (onWall(st.th)) {
            const e = Math.PI / 2 + st.th, hit = [cx - D, cy - D * Math.tan(e)];
            api.line(g, [cx, cy], hit, ray, 1, [4, 3]);
            api.arrow(g, hit, [cx + (hit[0] - cx) * 0.12, cy + (hit[1] - cy) * 0.12], ray, 3);
            api.circle(g, hit, 5, null, bad);
            api.text(g, 'x′', hit[0] + 10, hit[1] - 10, ink, 'left', 13, 700);
          } else {
            api.arrow(g, tip, [cx + Math.sin(st.th) * R * 0.08, cy - Math.cos(st.th) * R * 0.08], ray, 3);
          }
          api.knob(g, tip, ray);
          api.circle(g, [cx, cy], 5, null, ink);
          api.text(g, 'x', cx + 8, cy + 14, ink, 'left', 13, 700);
          if (ro) {
            const th = st.th, c = Math.cos(th), L = Li(th), fr = st.alb / 2;
            const fine = sumK(4000);
            const src = onWall(th)
              ? `this direction hits the <b>red wall</b> at x′. The light arriving at x from it is the light <i>leaving</i> x′ toward x, and the wall is itself lit by the sky: Li = Lo(x′) = (wall albedo / 2) · L_sky = (${st.wallAlb} / 2) · ${Lsky.toFixed(2)} = <b>${L.toFixed(3)}</b>`
              : `this direction sees the <b>sky</b>: Li = L_sky = <b>${L.toFixed(3)}</b>`;
            ro.innerHTML = `angle from the normal θ = <b>${(th * 180 / Math.PI).toFixed(0)}°</b>, cos θ = ${c.toFixed(3)} · ${src}<br>` +
              `the floor sends a share f = albedo / 2 = ${fr.toFixed(2)} of it toward the camera: f · Li · cos θ = ${fr.toFixed(2)} · ${L.toFixed(3)} · ${c.toFixed(3)} = <b>${(fr * L * c).toFixed(3)}</b> per unit of angle<br>` +
              `${st.K} patches of width π / ${st.K} = ${(Math.PI / st.K).toFixed(3)}: Σ f · Li · cos θ · Δθ = <b>${sumK(st.K).toFixed(4)}</b> · with very many patches: <b>${fine.toFixed(4)}</b>`;
          }
        }, { height: 300 });
        ro = api.readout(el);
        const setAng = (x, y) => { const m = f.map; if (!m) return; const a = Math.atan2(x - m.cx, m.cy - y); st.th = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, a)); };
        api.drag(f, () => { const m = f.map; return m ? [{ x: m.cx + Math.sin(st.th) * m.R, y: m.cy - Math.cos(st.th) * m.R, set: setAng }] : []; }, { onEmpty: setAng });
        const c = api.controls(el);
        c.slider({ label: 'Patches', min: 1, max: 64, step: 1, value: st.K, format: v => String(v), onInput: v => { st.K = v; f.redraw(); } });
        c.slider({ label: 'Wall height (blocks this many degrees)', min: 0, max: 85, step: 1, value: st.wallDeg, format: v => v + '°', onInput: v => { st.wallDeg = v; f.redraw(); } });
        c.slider({ label: 'Floor albedo', min: 0, max: 1, step: 0.05, value: st.alb, format: v => v.toFixed(2), onInput: v => { st.alb = v; f.redraw(); } });
      } },
    { type: 'callout', kind: 'try', html: '<p>Drag the arrow from straight up toward the horizon: the contribution shrinks with cos θ even though the sky stays the same. Drag it onto the wall: the light comes from x′, and its value depends on how the wall itself is lit. Then set Patches to 1, 4, 16, 64 and watch the sum settle.</p>' },
    { type: 'text', html: `<figure class="tfig" data-fig="re-geometry"><svg viewBox="8 30 216 148" role="img" aria-label="A cross-section: point x on the floor with normal n; direction ωo goes up-right toward the camera, direction ωi goes up-left at angle θi from n and reaches the wall at x′; light leaves x′ along −ωi back toward x.">
<path d="M18 150H214M40 150V40.4" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M85.4 115.2L40 74.4M170.4 118.7L192.8 103.6" class="grid" stroke-dasharray="3 3"/>
<path d="M124 150L124 90" stroke="var(--nrm)" stroke-width="2"/>
<path d="M124 84L127.2 91L120.8 91Z" fill="var(--nrm)"/>
<path d="M124 150L89.8 119.2M124 150L165.5 122" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M85.4 115.2L92.7 117.5L88.4 122.3ZM170.4 118.7L166.4 125.3L162.8 119.9Z" fill="var(--ink)"/>
<path d="M40 74.4L68.2 99.8" stroke="var(--ray)" stroke-width="2"/>
<path d="M72.7 103.8L65.4 101.5L69.6 96.7Z" fill="var(--ray)"/>
<path d="M124 126A24 24 0 0 0 106.2 133.9" fill="none" stroke="var(--ink)" stroke-width="1"/>
<rect x="193.8" y="94.1" width="13" height="9" rx="1.5" fill="none" stroke="var(--ink)" stroke-width="1.25" transform="rotate(-34 200.3 98.6)"/>
<circle cx="124" cy="150" r="2.5" fill="var(--ink)"/>
<circle cx="40" cy="74.4" r="2.5" fill="var(--ink)"/>
<text class="strong" x="124" y="165" text-anchor="middle">x</text>
<text class="strong" x="34" y="74.4" text-anchor="end" dominant-baseline="central">x′</text>
<text x="131" y="90">n</text>
<text class="halo" x="109.8" y="118" text-anchor="middle" dominant-baseline="central">θi</text>
<text class="halo" x="89.4" y="129.2" text-anchor="middle">ωi</text>
<text class="halo" x="172.4" y="134.7" text-anchor="middle">ωo</text>
<text class="halo" x="60.7" y="117.8" text-anchor="middle">−ωi</text>
</svg><figcaption>The symbols at one point x on the floor: ωo points to the camera (small box), ωi points to where light comes from, at angle θi from the normal n. Following ωi reaches x′ on the wall; the light leaves x′ in the opposite direction, −ωi (orange).</figcaption></figure>
<p>You just did everything the rendering equation says. Now name the pieces, one at a time; every symbol sits in one picture <span class="nw">(see <button type="button" class="figref" data-fig="re-geometry">the figure</button>).</span></p>` },
    { type: 'steps', title: 'Building the equation', items: [
      { title: 'The question', html: `<p>A pixel wants to know the [[radiance]] arriving at the camera. Radiance is constant along a ray in empty space (lesson 10), so that is the same as the radiance <b>leaving</b> the first surface point <code>x</code> the camera ray hits, in the direction <code>ωo</code> pointing back at the camera. Call it <code>Lo(x, ωo)</code>. That is the unknown.</p>` },
      { title: 'Light the surface makes itself', html: `<p>Some surfaces glow: a lamp, a TV, lava. Add the radiance the point <b>emits</b> on its own: <code>Le(x, ωo)</code>. For everything in today's scenes it is 0, and only the sky emits.</p><pre>Lo(x, ωo) = Le(x, ωo) + …</pre>` },
      { title: 'Light arriving from one direction', html: `<p>Pick one incoming direction <code>ωi</code> from the [[hemisphere]] above the surface. Some radiance <code>Li(x, ωi)</code> arrives along it. A thin bundle of directions <code>dωi</code> around it delivers [[irradiance]] <code>dE = Li · cos θi · dωi</code>: the cosine is the "tilted surface catches less light" factor from lesson 10.</p>` },
      { title: 'The surface redirects it', html: `<p>The [[brdf|BRDF]] <code>f(x, ωi, ωo)</code> says what fraction of that irradiance leaves toward <code>ωo</code>, per steradian. So this bundle contributes <code>f · Li · cos θi · dωi</code> to the outgoing radiance. For a matte (Lambertian) surface, <code>f = albedo / π</code>, the same in every direction.</p>` },
      { title: 'Add up all directions', html: `<p>Light arrives from the whole hemisphere at once, and the contributions simply add (light is linear). Adding infinitely many tiny bundles is an integral over the hemisphere <code>Ω</code>:</p><pre>Lo(x, ωo) = Le(x, ωo) + ∫Ω f(x, ωi, ωo) · Li(x, ωi) · cos θi dωi</pre>` },
      { title: 'The twist: it is recursive', html: `<p>Where does <code>Li</code> come from? You saw it when you dragged the arrow onto the wall: follow the direction <code>ωi</code> from <code>x</code> until it hits the next surface point <code>x′</code>. The light arriving at <code>x</code> is exactly the light <b>leaving</b> <code>x′</code> toward <code>x</code>:</p><pre>Li(x, ωi) = Lo(x′, −ωi)</pre><p>So the unknown <code>Lo</code> appears on both sides. The equation describes an equilibrium: all light in the scene, bouncing forever. If the ray escapes to the sky, <code>Li</code> is just the sky's radiance.</p>` },
    ] },
    { type: 'math', formula: `<span class="hl">Lo(x, ωo)</span> = Le(x, ωo) + ∫Ω <span class="hv">f(x, ωi, ωo)</span> · <span class="hb">Li(x, ωi)</span> · cos θi  dωi

with  <span class="hb">Li(x, ωi)</span> = <span class="hl">Lo</span>(x′, −ωi),   x′ = first surface hit from x along ωi`,
      legend: [
        ['Lo(x, ωo)', 'outgoing [[radiance]]: the light leaving point x in direction ωo (toward the camera, or toward the previous point of a path). The unknown.'],
        ['Le(x, ωo)', 'emitted radiance: light the surface produces itself (lamps). Zero for ordinary objects.'],
        ['∫Ω … dωi', 'sum over every incoming direction ωi of the [[hemisphere]] above the surface, each weighted by its tiny [[solid angle]] dωi. The Ω under the ∫ names what we sum over: here the whole hemisphere. (In lesson 10, Ω was the size of one cone of directions.)'],
        ['f(x, ωi, ωo)', 'the [[brdf|BRDF]]: how much of the light arriving from ωi the surface sends toward ωo, per steradian (unit 1/sr). Lambert: albedo / π.'],
        ['Li(x, ωi)', 'incoming radiance: light arriving at x from direction ωi'],
        ['cos θi', 'cosine of the angle between ωi and the surface normal n, which is dot(ωi, n): light arriving at a grazing angle spreads over more area'],
        ['x′', 'the point you reach by shooting a ray from x along ωi. Its outgoing light is x\'s incoming light.'],
      ],
      caption: 'The rendering equation. Every effect in this course (soft shadows, colour bleeding, caustics, glossy reflections) is a consequence of this one line.' },
    { type: 'callout', kind: 'history', title: 'Kajiya, 1986', html: `<p>James Kajiya published "The Rendering Equation" at SIGGRAPH 1986. In the same paper he proposed solving it by following random paths, and coined the name <b>path tracing</b>. His test images (a few glass spheres and a box) took hours on an IBM mainframe. At the same conference, David Immel, Michael Cohen and Donald Greenberg reached the same equation from another side: they extended the radiosity method (1984, matte surfaces only) to shiny surfaces.</p>
<p>The idea took more than 20 years to win in production because of the noise you will see today. Pixar's RenderMan switched to path tracing around 2013–2016 (<i>Finding Dory</i> was the first feature rendered with the new RIS path tracer); Disney built Hyperion for <i>Big Hero 6</i> (2014). Today Blender Cycles, Arnold, V-Ray and Unreal's path tracer all solve Kajiya's equation the way you are about to.</p>` },
    { type: 'quiz', q: 'A white matte ceiling has no lamp shining on it. Which term of the rendering equation makes it not black?', options: [
      { text: 'Le, the emitted radiance', why: 'The ceiling does not glow by itself; Le is 0 for it.' },
      'The integral: light arrives at the ceiling from other surfaces, Li = Lo of the floor and walls',
      { text: 'cos θi, because the ceiling faces down', why: 'The cosine only weighs light that already arrives. With nothing arriving it multiplies zero.' },
      { text: 'Nothing: a ceiling without a direct light really is black', why: 'Look up in any room: ceilings are clearly lit by light bounced off the floor.' },
    ], answer: 1, explain: 'Li(x, ωi) = Lo(x′, −ωi): the light arriving at the ceiling is the light leaving the floor and walls. That recursion is what produces indirect light.' },

    { type: 'h', text: 'One random direction is enough' },
    { type: 'text', html: `<p>Adding up patches works in a 2D toy, but in a real scene the integral is over a whole hemisphere, and every direction that hits a surface needs <i>another</i> such sum at x′, and so on. Lesson 11 has the way out: Monte Carlo. Its [[estimator]] averages <code>integrand / pdf</code> over N random samples, and it is right on average for any N, even N = 1 (that is what [[unbiased]] meant).</p>
<p>So pick <b>one</b> direction at random, measure the integrand <code>f · Li · cos θ</code> there, and divide by the density <code>p</code> of your choice. In this flat world a uniform direction on the half-circle (π radians wide) has <code>p = 1/π</code>, so one guess is <code>f · Li · cos θ / p</code>. Dividing by 1/π is multiplying by the width π: lesson 11's "width × average height", with a single height.</p>
<p>One guess is very noisy. That is fine: every pixel will average many of them. Try it.</p>` },
    { type: 'widget', title: 'One point, many random guesses', caption: 'The same point, floor and wall. Each sample picks one random direction and makes one guess f · Li · cos θ / p (drawn as a ray whose length is the guess). The running average (orange line) wanders and then settles on the sum you computed with many patches (dashed). In this flat world the matte BRDF is albedo / 2 and the uniform pdf is 1/π; in 3D they become albedo / π and 1/(2π). Switch the pdf for a teaser of lesson 13.',
      setup(el, api) {
        const st = { samples: [], pdf: 'uniform', wallDeg: 40, alb: 0.8 };
        const Lsky = 1.0, wallAlb = 0.85, Lwall = (wallAlb / 2) * Lsky;
        const Lof = th => (th < -(90 - st.wallDeg) * Math.PI / 180) ? Lwall : Lsky;
        const truth = () => {
          let s = 0; const n = 4000;
          for (let i = 0; i < n; i++) { const th = -Math.PI / 2 + (i + 0.5) / n * Math.PI; s += (st.alb / 2) * Lof(th) * Math.cos(th) * (Math.PI / n); }
          return s;
        };
        const draw1 = () => {
          let th, p;
          if (st.pdf === 'uniform') { th = (Math.random() - 0.5) * Math.PI; p = 1 / Math.PI; }
          else { th = Math.asin(2 * Math.random() - 1); p = Math.cos(th) / 2; }
          const est = (st.alb / 2) * Lof(th) * Math.cos(th) / p;
          st.samples.push({ th, est });
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), bad = api.css('--bad'), line = api.css('--line');
          const lw = Math.min(W * 0.5, 460);
          const cx = lw * 0.5, cy = H * 0.82, R = Math.min(lw * 0.36, H * 0.55);
          api.line(g, [10, cy], [lw - 10, cy], mute, 2);
          g.save(); g.globalAlpha = 0.18; g.fillStyle = nrm;
          g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI, 0); g.closePath(); g.fill(); g.restore();
          const wallA = (90 - st.wallDeg) * Math.PI / 180;
          g.save(); g.globalAlpha = 0.35; g.fillStyle = bad;
          g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI, -Math.PI + (Math.PI / 2 - wallA)); g.closePath(); g.fill(); g.restore();
          api.text(g, 'red wall (L = ' + Lwall.toFixed(3) + ')',cx - R * 0.95, cy - R * 1.05, bad, 'left', 12);
          api.text(g, 'sky (L = ' + Lsky + ')', cx + R * 0.5, cy - R * 1.05, nrm, 'center', 12);
          api.arrow(g, [cx, cy], [cx, cy - R * 0.35], ink, 2);
          api.text(g, 'n', cx + 10, cy - R * 0.35, ink, 'left', 12);
          const last = st.samples.slice(-60);
          last.forEach((s, i) => {
            const len = Math.min(R * 1.3, R * 0.5 * s.est / Math.max(0.05, truth()));
            const a = s.th;
            const end = [cx + Math.sin(a) * len, cy - Math.cos(a) * len];
            g.save(); g.globalAlpha = i === last.length - 1 ? 1 : 0.25;
            api.line(g, [cx, cy], end, ray, i === last.length - 1 ? 3 : 1.5);
            g.restore();
          });
          api.circle(g, [cx, cy], 5, null, ink);
          const gx0 = lw + 30, gx1 = W - 14, gy0 = 18, gy1 = H - 30;
          if (gx1 - gx0 > 80) {
            const tv = truth(), ymax = tv * 2.2;
            api.line(g, [gx0, gy1], [gx1, gy1], line, 1);
            api.line(g, [gx0, gy0], [gx0, gy1], line, 1);
            const Y = v => gy1 - Math.min(1, v / ymax) * (gy1 - gy0);
            api.line(g, [gx0, Y(tv)], [gx1, Y(tv)], ink, 1.5, [5, 4]);
            api.text(g, 'true ' + tv.toFixed(3), gx1, Y(tv) - 10, ink, 'right', 12);
            const n = st.samples.length;
            if (n) {
              g.strokeStyle = ray; g.lineWidth = 2; g.beginPath();
              let s = 0;
              const Nx = Math.max(n, 20);
              st.samples.forEach((q, i) => { s += q.est; const x = gx0 + (i + 1) / Nx * (gx1 - gx0), y = Y(s / (i + 1)); i ? g.lineTo(x, y) : g.moveTo(x, y); });
              g.stroke();
            }
            api.text(g, 'running average vs number of samples', gx0 + 4, gy1 + 16, mute, 'left', 11);
          }
        }, { height: 300 });
        const c = api.controls(el);
        c.button({ label: '+1 sample', primary: true, onClick: () => { draw1(); upd(); } });
        c.button({ label: '+10', onClick: () => { for (let i = 0; i < 10; i++) draw1(); upd(); } });
        c.button({ label: '+200', onClick: () => { for (let i = 0; i < 200; i++) draw1(); upd(); } });
        c.button({ label: 'Reset', onClick: () => { st.samples = []; upd(); } });
        const c2 = api.controls(el);
        c2.slider({ label: 'Wall height (blocks this many degrees)', min: 0, max: 90, step: 1, value: st.wallDeg, format: v => v + '°', onInput: v => { st.wallDeg = v; st.samples = []; upd(); } });
        c2.select({ label: 'pdf', options: [['uniform', 'uniform (this lesson)'], ['cosine', 'cosine-weighted (lesson 13)']], value: 'uniform', onChange: v => { st.pdf = v; st.samples = []; upd(); } });
        const ro = api.readout(el);
        function upd() {
          const n = st.samples.length, tv = truth();
          let m = 0, m2 = 0; st.samples.forEach(s => { m += s.est; m2 += s.est * s.est; });
          m = n ? m / n : 0; const sd = n > 1 ? Math.sqrt(Math.max(0, m2 / n - m * m)) : 0;
          const lastS = st.samples[n - 1];
          const pOf = th => st.pdf === 'uniform' ? 1 / Math.PI : Math.cos(th) / 2;
          ro.innerHTML = (lastS ? `last sample: angle <b>${(lastS.th * 180 / Math.PI).toFixed(1)}°</b> · guess = f · Li · cos θ / p = ${(st.alb / 2).toFixed(2)} · ${Lof(lastS.th).toFixed(3)} · ${Math.cos(lastS.th).toFixed(3)} / ${pOf(lastS.th).toFixed(3)} = <b>${lastS.est.toFixed(3)}</b>${st.pdf === 'uniform' ? ' (p = 1/π)' : ' (p = cos θ / 2)'}<br>` : 'Press +1 sample.<br>') +
            `samples: <b>${n}</b> · average: <b>${m.toFixed(4)}</b> · true value: <b>${tv.toFixed(4)}</b> · spread of single guesses (σ): ${sd.toFixed(3)} · expected error of the average ≈ σ/√N = ${n > 1 ? (sd / Math.sqrt(n)).toFixed(4) : '–'}`;
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<p>In 3D the recipe is the same, with two constants swapped. The hemisphere of directions is 2π steradians, so a uniform direction has density <code>p = 1/(2π)</code>; the matte BRDF is <code>albedo / π</code> (lesson 10). Plug them in and the π's cancel.</p>` },
    { type: 'math', formula: `Lo(x, ωo) ≈ Le + <span class="hv">f(x, ωi, ωo)</span> · <span class="hb">Li(x, ωi)</span> · cos θi / <span class="hl">p(ωi)</span>

uniform hemisphere:  <span class="hl">p</span> = 1 / (2π)       Lambert:  <span class="hv">f</span> = albedo / π

⇒  with Le = 0 (the surface does not glow):

    Lo ≈ (albedo / π) · Li · cos θi · 2π  =  <b>2 · albedo · cos θi · Li</b>`,
      legend: [
        ['ωi', 'one random direction, drawn uniformly over the hemisphere around the normal'],
        ['p(ωi)', 'the [[pdf]] of that choice, per steradian. Uniform over a hemisphere of 2π sr means p = 1/(2π) everywhere.'],
        ['f · Li · cos / p', 'the one-sample [[monte carlo]] estimate: the integrand divided by the probability density of the sample (lesson 11). In the widget, the length of one ray.'],
        ['2 · albedo · cos θi', 'what is left after the π and 2π cancel. Directions near the normal (cos ≈ 1) count double; grazing ones (cos ≈ 0) count almost nothing.'],
      ],
      caption: 'The whole physics of a matte bounce, in one multiplication. On average (over random ωi) it gives exactly the integral.' },
    { type: 'text', html: `<p>Check the average once by hand. Under a sky of constant radiance <code>L</code>, every direction brings <code>Li = L</code>. For uniformly random directions on a hemisphere, <code>cos θ</code> is uniformly distributed between 0 and 1 (lesson 11: the height z of a uniform direction is uniform), so its average is 1/2. The estimator averages to <code>2 · albedo · (1/2) · L = albedo · L</code>. A white floor (albedo 1) under a uniform sky looks exactly as bright as the sky. Energy is conserved, on average, even though each single estimate is anywhere from 0 to 2·L.</p>` },

    { type: 'h', text: 'Recursion = bounces, and why we follow a path, not a tree' },
    { type: 'text', html: `<p>To evaluate <code>Li</code> for our random direction we shoot a ray, find the next point <code>x′</code>, and estimate <code>Lo(x′)</code>, which picks another random direction, and so on. Each level of the recursion is one [[bounce]]. It stops when a ray escapes to the sky (whose radiance we know) or when we hit a bounce limit.</p>
<figure class="tfig wide" data-fig="tree-path"><svg viewBox="8 6 494 182" role="img" aria-label="Left: a tree of rays where every hit point sends 3 new rays, giving 3 and then 9 rays. Right: a path where every hit point sends just 1 ray, until the last one escapes.">
<path d="M18 92H37M268 92H287" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="3 3"/>
<path d="M40 92L120 42M40 92L120 92M40 92L120 142M120 42L205 25M120 42L205 42M120 42L205 59M120 92L205 75M120 92L205 92M120 92L205 109M120 142L205 125M120 142L205 142M120 142L205 159" fill="none" stroke="var(--ray)" stroke-width="1.5"/>
<path d="M290 92L355 50L415 128L470 70L488.5 44.8" fill="none" stroke="var(--ray)" stroke-width="1.5"/>
<path d="M492 40L490.4 47.5L485.3 43.8Z" fill="var(--ray)"/>
<path d="M37.5 92a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M117.5 42a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M117.5 92a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M117.5 142a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 25a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 42a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 59a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 75a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 92a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 109a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 125a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 142a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M202.5 159a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0" fill="var(--ink)"/>
<path d="M287.5 92a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M352.5 50a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M412.5 128a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M467.5 70a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0" fill="var(--ink)"/>
<text class="strong" x="40" y="18" text-anchor="middle">tree</text>
<text class="strong" x="290" y="18" text-anchor="middle">path</text>
<text x="120" y="182" text-anchor="middle">3</text>
<text x="205" y="182" text-anchor="middle">9</text>
<text x="355" y="182" text-anchor="middle">1</text>
<text x="415" y="182" text-anchor="middle">1</text>
<text x="470" y="182" text-anchor="middle">1</text>
</svg><figcaption>Both start at the first hit point (left dot) of one camera ray (dashed). The tree sends several rays from every hit, drawn here with 3 instead of 16: 3, then 9, then 27. The path sends one ray per hit, so every bounce costs just 1 ray, until one escapes to the sky (arrow). Numbers under the dots count the rays at that bounce.</figcaption></figure>
<p>Why only <b>one</b> direction per bounce? You could shoot 16 directions at each hit to get a better local estimate. But then the second bounce needs 16 × 16 = 256 rays, the fifth bounce a million. Kajiya's insight: the first bounce matters most, and averaging many <i>pixel samples</i> already averages the deeper bounces too. So each sample traces a single chain of rays: a <b>path</b>. Many cheap noisy paths beat one expensive exact tree <span class="nw">(see <button type="button" class="figref" data-fig="tree-path">the figure</button>).</span></p>` },
    { type: 'steps', title: 'Unrolling the recursion into a throughput', items: [
      { title: 'One bounce', html: `<p>With emission 0, a one-bounce estimate is <code>L ≈ w₁ · Li</code> where <code>w₁ = f · cos θ / p</code> is the <b>bounce weight</b> (for our matte surfaces: <code>2 · albedo · cos θ</code>).</p>` },
      { title: 'Two bounces', html: `<p><code>Li</code> itself is estimated at the next point: <code>Li ≈ w₂ · Li′</code>. So <code>L ≈ w₁ · w₂ · Li′</code>.</p>` },
      { title: 'k bounces', html: `<p>Continue until the path escapes to the sky with radiance <code>L_sky</code>:</p><pre>L ≈ w₁ · w₂ · … · w_k · L_sky</pre><p>The product of the weights so far is called the <b>[[throughput]]</b> <code>T</code>. It starts at <code>[1, 1, 1]</code> and gets multiplied, per colour channel, at every bounce.</p>` },
      { title: 'The loop', html: `<pre>T = [1, 1, 1]
repeat:
  hit = intersect(ray)
  if no hit: return T · sky(ray.d)
  if the bounce limit is reached: return black
  pick random direction wi
  T = T · f · cos / p
  ray = (hit.p, wi)</pre><p>No recursion, no stack, and you can stop early when <code>T</code> becomes tiny (that is Russian roulette, lesson 13). GPU path tracers are always written this way.</p>` },
      { title: 'What T means', html: `<p><code>T</code> answers: "if light of radiance 1 arrived at the current end of the path, how much of it would reach the camera?"</p>
<p>With numbers. The camera ray hits the grey floor (albedo 0.72) and the random direction has cos θ = 0.8: <code>w₁ = 2 · 0.72 · 0.8 = 1.15</code>, so <code>T = [1.15, 1.15, 1.15]</code>. That direction hits the red wall (albedo 0.85, 0.1, 0.07) and the next one has cos θ = 0.5: <code>w₂ = 2 · albedo · 0.5 = [0.85, 0.1, 0.07]</code>, so <code>T = [0.98, 0.12, 0.08]</code>. Then the path escapes to a sky of radiance [1, 1, 1] and the pixel gets <code>T · L_sky = [0.98, 0.12, 0.08]</code>: red light on a grey floor. That is colour bleeding, in arithmetic.</p>
<p>A single weight can exceed 1, like w₁. Averaged over all directions it equals the albedo.</p>` },
    ] },
    { type: 'widget', title: 'Step through light paths in a 2D room', caption: 'The camera (left) shoots a ray through one pixel. Press Step: at every hit a random direction is picked and the bounce weight w = f · cos / p multiplies the throughput T. Paths that escape through the window bring sky light; paths that hit the bounce limit bring nothing. Press "1000 paths" to average many: that average is this pixel\'s colour.',
      setup(el, api) {
        const SKY = [2.2, 2.5, 3.2];
        const segs = [];
        const S = (a, b, name, alb) => segs.push({ a, b, name, alb });
        S([0, 0], [10, 0], 'white floor', [0.75, 0.75, 0.75]);
        S([0, 0], [0, 6], 'red wall', [0.85, 0.12, 0.08]);
        S([10, 0], [10, 6], 'green wall', [0.15, 0.6, 0.25]);
        S([0, 6], [3.6, 6], 'white ceiling', [0.75, 0.75, 0.75]);
        S([6.4, 6], [10, 6], 'white ceiling', [0.75, 0.75, 0.75]);
        S([5.6, 2], [8, 2], 'white block', [0.75, 0.75, 0.75]);
        S([5.6, 0], [5.6, 2], 'white block', [0.75, 0.75, 0.75]);
        S([8, 0], [8, 2], 'white block', [0.75, 0.75, 0.75]);
        const CAM = [0.7, 3.6];
        const st = { aim: -25, maxB: 4, path: null, ghosts: [], stats: { n: 0, sum: [0, 0, 0], esc: 0 } };
        const V = api.v;
        function trace(o, d) {
          let best = Infinity, hs = null;
          for (const s of segs) {
            const e = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
            const den = d[0] * (-e[1]) - d[1] * (-e[0]);
            if (Math.abs(den) < 1e-12) continue;
            const r = [s.a[0] - o[0], s.a[1] - o[1]];
            const t = (r[0] * (-e[1]) - r[1] * (-e[0])) / den;
            const u = (d[0] * r[1] - d[1] * r[0]) / den;
            if (t > 1e-6 && u >= 0 && u <= 1 && t < best) { best = t; hs = s; }
          }
          if (!hs) return null;
          const e = [hs.b[0] - hs.a[0], hs.b[1] - hs.a[1]], L = Math.hypot(e[0], e[1]);
          let n = [-e[1] / L, e[0] / L];
          if (n[0] * d[0] + n[1] * d[1] > 0) n = [-n[0], -n[1]];
          return { p: [o[0] + d[0] * best, o[1] + d[1] * best], n, seg: hs };
        }
        function newPath() {
          const a = st.aim * Math.PI / 180;
          return { pts: [CAM.slice()], d: [Math.cos(a), Math.sin(a)], T: [1, 1, 1], rows: [], done: false, L: [0, 0, 0], escaped: false };
        }
        function step(P) {
          if (P.done) return;
          const o = P.pts[P.pts.length - 1];
          const h = trace(o, P.d);
          const k = P.rows.length + 1;
          if (!h) {
            P.pts.push([o[0] + P.d[0] * 4, o[1] + P.d[1] * 4]);
            P.L = V.mul(P.T, SKY); P.done = true; P.escaped = true;
            P.rows.push({ k, txt: `escaped through the window: sky L = [${SKY.join(', ')}] → pixel gets T · L = [${P.L.map(v => v.toFixed(3)).join(', ')}]` });
            return;
          }
          P.pts.push(h.p);
          if (P.rows.length >= st.maxB) {
            P.done = true;
            P.rows.push({ k, txt: `hit the ${h.seg.name}, but the bounce limit (${st.maxB}) is reached → contributes 0` });
            return;
          }
          const th = (Math.random() - 0.5) * Math.PI;
          const c = Math.cos(th), s = Math.sin(th);
          const nd = [h.n[0] * c - h.n[1] * s, h.n[0] * s + h.n[1] * c];
          const pdf = 1 / Math.PI;
          const w = h.seg.alb.map(a => (a / 2) * c / pdf);
          P.T = V.mul(P.T, w);
          P.d = nd;
          P.rows.push({ k, txt: `hit the ${h.seg.name} (albedo ${h.seg.alb[0]}, ${h.seg.alb[1]}, ${h.seg.alb[2]}) · angle ${(th * 180 / Math.PI).toFixed(0)}° from the normal, cos = ${c.toFixed(2)} · p = 1/π · w = (albedo/2)·cos/p = [${w.map(v => v.toFixed(2)).join(', ')}] · T = [${P.T.map(v => v.toFixed(3)).join(', ')}]` });
        }
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const sc = Math.min((W - 24) / 10, (H - 40) / 7.2), ox = (W - 10 * sc) / 2, oy = H - 14;
          const X = p => [ox + p[0] * sc, oy - p[1] * sc];
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray');
          g.save(); g.fillStyle = 'rgba(120,170,255,0.16)'; const w0 = X([3.6, 7.2]), w1 = X([6.4, 6]); g.fillRect(w0[0], w0[1], w1[0] - w0[0], w1[1] - w0[1]); g.restore();
          api.text(g, 'sky', (w0[0] + w1[0]) / 2, w0[1] + 10, api.css('--nrm'), 'center', 12);
          for (const s of segs) {
            const col = `rgb(${s.alb.map(v => Math.round(Math.pow(v, 1 / 2.2) * 255)).join(',')})`;
            api.line(g, X(s.a), X(s.b), col, 5);
          }
          st.ghosts.forEach(P => { g.save(); g.globalAlpha = 0.12; for (let i = 1; i < P.pts.length; i++) api.line(g, X(P.pts[i - 1]), X(P.pts[i]), P.escaped ? ray : mute, 1); g.restore(); });
          const P = st.path;
          if (P) {
            for (let i = 1; i < P.pts.length; i++) {
              const T = i === 1 ? [1, 1, 1] : null;
              api.arrow(g, X(P.pts[i - 1]), X(P.pts[i]), ray, 2.5);
              api.circle(g, X(P.pts[i]), 4, null, ink);
              if (i < P.pts.length - 1 || !P.escaped) api.text(g, String(i), X(P.pts[i])[0] + 8, X(P.pts[i])[1] - 10, ink, 'left', 12, 700);
            }
          }
          api.circle(g, X(CAM), 7, null, ink);
          api.text(g, 'camera', X(CAM)[0] + 4, X(CAM)[1] - 16, ink, 'left', 12);
        }, { height: 320 });
        const c = api.controls(el);
        c.button({ label: 'Step', primary: true, onClick: () => { if (!st.path || st.path.done) st.path = newPath(); step(st.path); upd(); } });
        c.button({ label: 'Whole path', onClick: () => { st.path = newPath(); while (!st.path.done) step(st.path); addStat(st.path); upd(); } });
        c.button({ label: '1000 paths', onClick: () => { for (let i = 0; i < 1000; i++) { const P = newPath(); while (!P.done) step(P); addStat(P); st.ghosts.push(P); } st.ghosts = st.ghosts.slice(-80); upd(); } });
        c.button({ label: 'Reset', onClick: () => { st.path = null; st.ghosts = []; st.stats = { n: 0, sum: [0, 0, 0], esc: 0 }; upd(); } });
        const c2 = api.controls(el);
        c2.slider({ label: 'Pixel direction', min: -70, max: 40, step: 1, value: st.aim, format: v => v + '°', onInput: v => { st.aim = v; st.path = null; st.ghosts = []; st.stats = { n: 0, sum: [0, 0, 0], esc: 0 }; upd(); } });
        c2.slider({ label: 'Max bounces', min: 1, max: 10, step: 1, value: st.maxB, format: v => String(v), onInput: v => { st.maxB = v; st.stats = { n: 0, sum: [0, 0, 0], esc: 0 }; st.ghosts = []; upd(); } });
        const ro = api.readout(el);
        function addStat(P) { st.stats.n++; st.stats.sum = V.add(st.stats.sum, P.L); if (P.escaped) st.stats.esc++; }
        function upd() {
          const P = st.path;
          let h = P ? P.rows.map(r => `<div><b>${r.k}.</b> ${r.txt}</div>`).join('') : '<div>Press Step to send a path from the camera.</div>';
          const s = st.stats;
          if (s.n) { const m = s.sum.map(v => v / s.n); h += `<div style="margin-top:6px">Average of <b>${s.n}</b> paths (this pixel's colour): <b>[${m.map(v => v.toFixed(3)).join(', ')}]</b> · ${(100 * s.esc / s.n).toFixed(1)}% of paths reached the sky</div>`; }
          ro.innerHTML = h;
          f.redraw();
        }
        upd();
      } },
    { type: 'callout', kind: 'try', title: 'Things to notice', html: `<ul><li>Leave the pixel aimed at the side of the white block (−25°), which faces the red wall, and press "1000 paths" a few times: the average has more red than green or blue, although the block is white and the sky is bluish. That red tint is colour bleeding.</li><li>Set max bounces to 1: most paths die, the average drops and the red tint is gone. Every extra bounce adds a smaller and smaller amount of light.</li><li>Aim at the ceiling (+20° or more). With max bounces 1 every path brings 0: the ceiling faces away from the sky. With 4 bounces it is lit by light that came off the floor and the walls: indirect light. Most single paths still bring 0 and a few bring a lot. That is what noise is made of.</li></ul>` },

    { type: 'h', text: 'Your first path tracer' },
    { type: 'text', html: `<p>Time to write it in 3D. The prelude gives you everything from earlier lessons: a camera, <code>intersect(scene, o, d)</code>, a scene with a floor, a red wall and three spheres, <code>sampleHemisphere(n)</code> (a uniform random direction on the hemisphere around <code>n</code>, pdf <code>1/(2π)</code>), and <code>background(scene, d)</code> which returns the sky's radiance. Every material is matte, with <code>material.color</code> as its [[albedo]].</p>
<p>The only light in the scene is the sky. There is no sun and no lamp, so there is nothing to "shade" with a dot product: all light arrives by Monte Carlo paths.</p>` },
    { type: 'code', id: 'pt-sky', title: 'A path tracer lit by the sky', canvas: [240, 135],
      task: `<p>Write <code>radiance(scene, o, d, depth)</code>, the recursive one-sample estimator:</p>
<ol><li>Find the nearest hit with <code>intersect(scene, o, d)</code>. On a miss, return <code>background(scene, d)</code>.</li>
<li>If <code>depth &gt;= scene.maxDepth</code>, return black <code>[0, 0, 0]</code> (bounce limit).</li>
<li>Pick <code>wi = sampleHemisphere(hit.n)</code>, compute <code>cos = dot(wi, hit.n)</code>.</li>
<li>Recursively get <code>Li = radiance(scene, p, wi, depth + 1)</code>, starting a tiny bit above the surface: <code>p = hit.p + 1e-4 · hit.n</code>.</li>
<li>Return <code>albedo · Li · 2 · cos</code> (per channel; the albedo is <code>hit.obj.material.color</code>).</li></ol>
<p>The render call at the bottom jitters each sample inside its pixel and accumulates 40 frames (about 10–20 seconds). Watch the noise melt away.</p>`,
      prelude: PT_PRELUDE,
      starter: `function radiance(scene, o, d, depth) {
  const hit = intersect(scene, o, d);
  if (!hit) return background(scene, d);
  // TODO: bounce limit
  // TODO: pick a random direction wi on the hemisphere around hit.n
  // TODO: Li = radiance from that direction (start slightly above the surface)
  // TODO: return albedo * Li * 2 * cos
  return [0, 0, 0];
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d, 0);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      solution: PT_RECURSIVE + `

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d, 0);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      hints: [
        'Bounce limit: <code>if (depth &gt;= scene.maxDepth) return [0, 0, 0];</code> right after the miss test.',
        'Next ray: <code>const wi = sampleHemisphere(hit.n); const cos = dot(wi, hit.n); const Li = radiance(scene, add(hit.p, mul(hit.n, 1e-4)), wi, depth + 1);</code>',
        'Return <code>mul(hit.obj.material.color, mul(Li, 2 * cos))</code>. The 2 is (1/π) / (1/2π): the Lambert BRDF divided by the uniform pdf.',
      ],
      slots: [
        { find: `  // TODO: bounce limit`, options: ['if (depth >= scene.maxDepth) return [0, 0, 0];', 'if (depth >= scene.maxDepth) return background(scene, d);', 'if (depth <= scene.maxDepth) return [0, 0, 0];', 'if (depth >= scene.maxDepth) return hit.obj.material.color;'] },
        { find: `  // TODO: pick a random direction wi on the hemisphere around hit.n`, options: ['const wi = sampleHemisphere(hit.n);', 'const wi = sampleHemisphere(d);', 'const wi = sampleHemisphere(mul(hit.n, -1));', 'const wi = hit.n;'] },
        { find: `  // TODO: Li = radiance from that direction (start slightly above the surface)`, options: ['const Li = radiance(scene, add(hit.p, mul(hit.n, 1e-4)), wi, depth + 1);', 'const Li = radiance(scene, add(hit.p, mul(hit.n, 1e-4)), d, depth + 1);', 'const Li = radiance(scene, add(hit.p, mul(hit.n, 1e-4)), wi, depth);', 'const Li = background(scene, wi);'] },
        { find: `  // TODO: return albedo * Li * 2 * cos
  return [0, 0, 0];`, options: ['return mul(hit.obj.material.color, mul(Li, 2 * dot(wi, hit.n)));', 'return mul(hit.obj.material.color, mul(Li, dot(wi, hit.n)));', 'return mul(hit.obj.material.color, mul(Li, 2));', 'return add(hit.obj.material.color, mul(Li, 2 * dot(wi, hit.n)));'] },
      ],
      check: PT_CHECK_BASE,
    },
    { type: 'callout', kind: 'warn', title: 'Bugs everybody writes once', html: `<ul><li><b>Image twice too dark:</b> forgot the factor 2 (you divided by π but not by the pdf). A white floor under a white sky must look exactly as bright as the sky.</li><li><b>Speckled black dots ("acne"):</b> the bounce ray starts exactly on the surface and hits it again at t ≈ 0. Offset the origin along the normal, or require t &gt; 1e-4 (the prelude does both).</li><li><b>Light leaking through the floor:</b> the random direction must be on the same side as <code>hit.n</code>, and <code>hit.n</code> must face the incoming ray. Both are handled in the prelude, but check this first in your own code later.</li><li><b>Magenta pixels:</b> a NaN somewhere, usually normalizing a zero vector.</li></ul>` },
    { type: 'callout', kind: 'intuition', title: 'Why it looks like "ambient occlusion"', html: `<p>Under a sky only, a point is bright when it sees a lot of sky and dark when nearby geometry blocks it. The contact shadows under the spheres are not shadows of any light: they are regions where most random directions hit the sphere instead of the sky. Game engines fake this with a trick called ambient occlusion; you got the real thing, including the light that bounces off the sphere into the shadow.</p>` },

    { type: 'h', text: 'Why the image starts noisy' },
    { type: 'text', html: `<p>Each frame adds one random path per pixel; the displayed image is the running average. One path is a wild guess: maybe it escaped straight to the bright sky, maybe it got stuck under a sphere. Lesson 11's rule says the error of an average of N samples shrinks like <code>σ / √N</code>: four times the samples for half the noise. That is why the first frames clean up quickly and later frames seem to change almost nothing.</p>` },
    { type: 'math', formula: `pixel(N) = (1/N) · Σ  L̂k        error ≈ σ / √N`, legend: [
      ['L̂k', 'the k-th random path estimate for this pixel (one call of radiance)'],
      ['N', 'samples (frames) per pixel so far'],
      ['σ', 'standard deviation of a single path estimate: large in dark corners and near small bright lights'],
      ['σ / √N', 'typical error of the average: halve it by taking 4× the samples'],
    ], caption: 'Progressive rendering is the law of large numbers, displayed live.' },
    { type: 'widget', title: 'A live path tracer', caption: 'The same scene, path traced in your browser at 96 × 54, one sample per pixel per frame. The noise readout compares the average of even frames with the average of odd frames: it halves each time the sample count quadruples. Try the sun and watch it fail.',
      setup(el, api) {
        const names = Object.keys(api.v);
        const lib = new Function(...names, PT_PRELUDE + '\n' + PT_LOOP + '\nreturn { radiance: radiance, scene: scene, cam: cam, cameraRay: cameraRay, sunnySky: sunnySky, skyBlue: skyBlue };')(...names.map(k => api.v[k]));
        const w = 96, h = 54;
        const off = document.createElement('canvas'); off.width = w; off.height = h;
        const octx = off.getContext('2d'); const img = octx.createImageData(w, h);
        let A = new Float32Array(w * h * 3), B = new Float32Array(w * h * 3), n = 0, t0 = performance.now();
        const sc = Object.assign({}, lib.scene, { maxDepth: 4 });
        const MAXN = 1024;
        const reset = () => { A = new Float32Array(w * h * 3); B = new Float32Array(w * h * 3); n = 0; t0 = performance.now(); loop.start(); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const s = Math.min(W / w, H / h), dw = w * s, dh = h * s;
          g.imageSmoothingEnabled = false;
          g.drawImage(off, (W - dw) / 2, (H - dh) / 2, dw, dh);
        }, { height: 300 });
        const c = api.controls(el);
        c.select({ label: 'Max bounces', options: [['1', '1'], ['2', '2'], ['4', '4'], ['8', '8']], value: '4', onChange: v => { sc.maxDepth = +v; reset(); } });
        c.select({ label: 'Light', options: [['sky', 'sky only'], ['sun', 'sky + sun (found by chance)']], value: 'sky', onChange: v => { sc.sky = v === 'sun' ? lib.sunnySky : lib.skyBlue; reset(); } });
        c.button({ label: 'Restart', onClick: reset });
        const ro = api.readout(el);
        const loop = api.loop(() => {
          if (n >= MAXN) return false;
          const acc = n % 2 ? B : A;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const r = lib.cameraRay(lib.cam, x + Math.random() - 0.5, y + Math.random() - 0.5, w, h);
            const L = lib.radiance(sc, r.o, r.d);
            const i = (y * w + x) * 3;
            if (isFinite(L[0] + L[1] + L[2])) { acc[i] += L[0]; acc[i + 1] += L[1]; acc[i + 2] += L[2]; }
          }
          n++;
          const na = Math.ceil(n / 2), nb = Math.floor(n / 2);
          let err = 0;
          for (let i = 0; i < w * h; i++) {
            const k = i * 3;
            const c3 = [(A[k] + B[k]) / n, (A[k + 1] + B[k + 1]) / n, (A[k + 2] + B[k + 2]) / n];
            if (nb) { const d = (A[k] / na + A[k + 1] / na + A[k + 2] / na - B[k] / nb - B[k + 1] / nb - B[k + 2] / nb) / 3; err += d * d; }
            const o = api.v.toSRGB(api.v.aces(c3));
            img.data[i * 4] = o[0] * 255; img.data[i * 4 + 1] = o[1] * 255; img.data[i * 4 + 2] = o[2] * 255; img.data[i * 4 + 3] = 255;
          }
          octx.putImageData(img, 0, 0);
          const noise = nb ? Math.sqrt(err / (w * h)) / 2 : NaN;
          ro.innerHTML = `samples per pixel: <b>${n}</b> · paths traced: ${(n * w * h).toLocaleString()} · noise ≈ <b>${isNaN(noise) ? '–' : noise.toFixed(4)}</b> · ${((performance.now() - t0) / 1000).toFixed(1)} s` + (n >= MAXN ? ' · done' : '');
          f.redraw();
        });
      } },
    { type: 'quiz', q: 'After 16 samples per pixel the noise readout says 0.08. Roughly what will it say at 256 samples?', options: [
      { text: '0.005 (16× fewer)', why: 'That would need the error to fall like 1/N. Monte Carlo error falls like 1/√N.' },
      '0.02 (4× fewer)',
      { text: '0.04 (2× fewer)', why: 'Halving the noise needs 4× the samples; here we have 16× the samples.' },
      { text: '0: the image has converged', why: 'Monte Carlo never reaches exactly zero error with a finite number of samples.' },
    ], answer: 1, explain: '16× the samples, √16 = 4× less noise. This 1/√N law is the central economic fact of path tracing: every halving of the noise costs four times the time.' },

    { type: 'h', text: 'The same tracer as a loop' },
    { type: 'text', html: `<p>Your recursive <code>radiance</code> works. Before adding anything new, rewrite it in the form every production path tracer uses: a loop that carries the [[throughput]] T, as in the steps "Unrolling the recursion" above. The image must come out the same.</p>` },
    { type: 'code', id: 'pt-sun', title: 'Rewrite it as a throughput loop', canvas: [240, 135],
      task: `<p>Rewrite <code>radiance(scene, o, d)</code> as a <b>loop</b> with a throughput:</p>
<ol><li><code>T = [1, 1, 1]</code>. In a loop over <code>depth = 0, 1, 2, …</code>:</li>
<li>On a miss, return <code>T · background(scene, d)</code> (per channel: <code>mul(T, …)</code>).</li>
<li>If <code>depth &gt;= scene.maxDepth</code>, return black.</li>
<li>Pick <code>wi</code> uniformly, multiply <code>T</code> by <code>albedo · 2 · cos</code>, move <code>o</code> to the hit point (slightly above), set <code>d = wi</code>.</li></ol>
<p>The render is the same sky-lit scene as before. It should look exactly like your recursive version.</p>`,
      prelude: PT_PRELUDE,
      starter: `function radiance(scene, o, d) {
  let T = [1, 1, 1];
  for (let depth = 0; ; depth++) {
    const hit = intersect(scene, o, d);
    // TODO: miss -> return T * background
    // TODO: bounce limit
    // TODO: random direction, update T, o and d
    return [0, 0, 0];
  }
}

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      solution: PT_LOOP + `

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      hints: [
        'Miss: <code>if (!hit) return mul(T, background(scene, d));</code> Limit: <code>if (depth &gt;= scene.maxDepth) return [0, 0, 0];</code>',
        'Bounce: <code>const wi = sampleHemisphere(hit.n); T = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));</code>',
        'Then <code>o = add(hit.p, mul(hit.n, 1e-4)); d = wi;</code> and let the loop continue (no return at the end of the loop body).',
      ],
      slots: [
        { find: `    // TODO: miss -> return T * background`, options: ['if (!hit) return mul(T, background(scene, d));', 'if (!hit) return background(scene, d);', 'if (!hit) return add(T, background(scene, d));', 'if (!hit) return T;'] },
        { find: `    // TODO: bounce limit`, options: ['if (depth >= scene.maxDepth) return [0, 0, 0];', 'if (depth >= scene.maxDepth) return T;', 'if (depth <= scene.maxDepth) return [0, 0, 0];', 'if (depth >= scene.maxDepth) return mul(T, background(scene, d));'] },
        { find: `    // TODO: random direction, update T, o and d
    return [0, 0, 0];`, options: [
          'const wi = sampleHemisphere(hit.n);\nT = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));\no = add(hit.p, mul(hit.n, 1e-4));\nd = wi;',
          'const wi = sampleHemisphere(hit.n);\nT = mul(T, mul(hit.obj.material.color, dot(wi, hit.n)));\no = add(hit.p, mul(hit.n, 1e-4));\nd = wi;',
          'const wi = sampleHemisphere(hit.n);\nT = mul(T, mul(hit.obj.material.color, 2 * dot(wi, d)));\no = add(hit.p, mul(hit.n, 1e-4));\nd = wi;',
          'const wi = sampleHemisphere(d);\nT = mul(T, mul(hit.obj.material.color, 2 * dot(wi, hit.n)));\no = add(hit.p, mul(hit.n, 1e-4));\nd = wi;',
        ] },
      ],
      check: PT_CHECK_BASE,
    },

    { type: 'h', text: 'A sun, found by chance' },
    { type: 'text', html: `<p>Now give the scene a sun. In lesson 7 you lit things with a sun by asking it directly ("is the sun visible from here?"). A pure path tracer has no such question: the sun is just a small, very bright patch of sky, and a path only gets its light if a random bounce direction happens to point into it.</p>
<p>Make the sun smaller but brighter, so that the floor under it gets the same total light, and see what that does to single samples.</p>` },
    { type: 'widget', title: 'A smaller sun, the same light, more noise', caption: 'A white floor under a black sky with one sun straight overhead. The sun\'s brightness is set so the floor\'s true brightness stays 1 whatever its size. Each cell is one uniform bounce direction: dark when it misses the sun, lit when it hits. Shrink the sun and watch hits get rarer and larger.',
      setup(el, api) {
        const M = 1000;
        const st = { deg: 5, vals: [] };
        let ro = null;
        const model = () => {
          const r = st.deg * Math.PI / 180, cr = Math.cos(r);
          const Lsun = 1 / (Math.sin(r) ** 2);
          const pHit = 1 - cr;
          const m2 = 4 * Lsun * Lsun * (1 - cr ** 3) / 3;
          return { r, cr, Lsun, pHit, omega: 2 * Math.PI * pHit, sd: Math.sqrt(Math.max(0, m2 - 1)) };
        };
        const draw1000 = () => { const m = model(); st.vals = []; for (let i = 0; i < M; i++) { const z = Math.random(); st.vals.push(z > m.cr ? 2 * z * m.Lsun : 0); } f.redraw(); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ray = api.css('--ray'), line = api.css('--line'), mute = api.css('--mute');
          const cols = W < 500 ? 25 : 50, rows = Math.ceil(M / cols);
          const cs = Math.min((W - 16) / cols, (H - 24) / rows), ox = (W - cs * cols) / 2, oy = 18;
          const vmax = Math.max(1e-9, ...st.vals);
          st.vals.forEach((v, i) => {
            const x = ox + (i % cols) * cs, y = oy + Math.floor(i / cols) * cs;
            g.fillStyle = v > 0 ? ray : line; g.globalAlpha = v > 0 ? 0.35 + 0.65 * v / vmax : 0.5;
            g.fillRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
          });
          g.globalAlpha = 1;
          api.text(g, `${M} bounce directions`, ox, 8, mute, 'left', 11);
          if (ro) {
            const m = model(), hits = st.vals.filter(v => v > 0).length, avg = st.vals.reduce((a, b) => a + b, 0) / M;
            ro.innerHTML = `sun radius <b>${st.deg}°</b> → its solid angle (lesson 10) is Ω_sun = 2π(1 − cos r) = <b>${m.omega.toExponential(2)}</b> sr of the hemisphere's 2π sr, so a uniform bounce finds it with chance Ω_sun / 2π = <b>${m.pHit.toExponential(2)}</b> (about 1 in ${Math.round(1 / m.pHit).toLocaleString()})<br>` +
              `sun radiance L_sun = <b>${m.Lsun.toFixed(1)}</b>, chosen so the floor's true brightness is 1 · a hit is worth 2 · cos θ · L_sun ≈ <b>${(2 * m.Lsun).toFixed(0)}</b><br>` +
              `this batch: ${hits} hits, average <b>${avg.toFixed(3)}</b> (true 1.000) · σ of one sample = <b>${m.sd.toFixed(1)}</b> → for 3% noise you need about (σ / 0.03)² = <b>${Math.round((m.sd / 0.03) ** 2).toLocaleString()}</b> samples per pixel`;
          }
        }, { height: 260 });
        ro = api.readout(el);
        const c = api.controls(el);
        c.slider({ label: 'Sun radius', min: 0.25, max: 20, step: 0.25, value: st.deg, format: v => v + '°', onInput: v => { st.deg = v; draw1000(); } });
        c.button({ label: 'Draw 1000 again', primary: true, onClick: draw1000 });
        draw1000();
      } },
    { type: 'callout', kind: 'try', html: '<p>At 20° about 60 cells light up and the batch average is close to 1. At 5° (the sun in the next exercise) you see a handful of very bright cells. At 0.25° (the real sun has a radius of 0.265°) a batch of 1000 almost never has a hit, so its average is 0. About one batch in a hundred has one hit, worth about 100,000: a [[firefly]].</p>' },
    { type: 'text', html: `<p>That is the whole problem. The average is always right, but it is made of rare, huge samples. After 40 samples most pixels have not found the sun yet, and a few have found it once: bright [[firefly|fireflies]] on a dark background.</p>` },
    { type: 'code', id: 'pt-sun-chance', title: 'Count how often a bounce finds the sun', canvas: [240, 135],
      task: `<p>The prelude now contains your loop <code>radiance</code>, a sun direction <code>SUN_DIR</code> and <code>SUN_COS</code>, the cosine of the sun's angular radius (5°). A direction <code>d</code> points into the sun when <code>dot(d, SUN_DIR) &gt; SUN_COS</code>.</p>
<p>Write <code>sunHitShare(N)</code>: draw N directions with <code>sampleHemisphere([0, 1, 0])</code> (a floor facing up) and return the share of them that point into the sun. The program compares it with the prediction Ω_sun / 2π = 1 − SUN_COS (the sun's solid angle as a share of the hemisphere), then renders the scene with <code>sunnySky</code>: a dimmer sky plus a sun of radiance ~400.</p>`,
      prelude: PT_PRELUDE + '\n\n' + PT_LOOP,
      starter: `function sunHitShare(N) {
  let hits = 0;
  // TODO: N uniform directions around [0, 1, 0]; count those with dot(d, SUN_DIR) > SUN_COS
  return 0;
}

const share = sunHitShare(200000);
log('share of bounces that find the sun: ' + share.toFixed(5) + '   predicted 1 − SUN_COS = ' + (1 - SUN_COS).toFixed(5));
log('that is about 1 in ' + Math.round(1 / Math.max(share, 1e-9)));

const sunny = Object.assign({}, scene, { sky: sunnySky });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(sunny, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      solution: `function sunHitShare(N) {
  let hits = 0;
  for (let i = 0; i < N; i++) {
    const d = sampleHemisphere([0, 1, 0]);
    if (dot(d, SUN_DIR) > SUN_COS) hits++;
  }
  return hits / N;
}

const share = sunHitShare(200000);
log('share of bounces that find the sun: ' + share.toFixed(5) + '   predicted 1 − SUN_COS = ' + (1 - SUN_COS).toFixed(5));
log('that is about 1 in ' + Math.round(1 / Math.max(share, 1e-9)));

const sunny = Object.assign({}, scene, { sky: sunnySky });
progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(sunny, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });`,
      hints: [
        'Loop N times: <code>const d = sampleHemisphere([0, 1, 0]);</code> and <code>if (dot(d, SUN_DIR) &gt; SUN_COS) hits++;</code>',
        'Return the share, not the count: <code>return hits / N;</code>',
      ],
      slots: [
        { find: `  // TODO: N uniform directions around [0, 1, 0]; count those with dot(d, SUN_DIR) > SUN_COS
  return 0;`, options: [
          'for (let i = 0; i < N; i++) {\n  const d = sampleHemisphere([0, 1, 0]);\n  if (dot(d, SUN_DIR) > SUN_COS) hits++;\n}\nreturn hits / N;',
          'for (let i = 0; i < N; i++) {\n  const d = sampleHemisphere([0, 1, 0]);\n  if (dot(d, SUN_DIR) < SUN_COS) hits++;\n}\nreturn hits / N;',
          'for (let i = 0; i < N; i++) {\n  const d = sampleHemisphere([0, 1, 0]);\n  if (dot(d, SUN_DIR) > SUN_COS) hits++;\n}\nreturn hits / (2 * PI * N);',
          'for (let i = 0; i < N; i++) {\n  const d = sampleHemisphere([0, 1, 0]);\n  if (dot(d, SUN_DIR) > SUN_COS) hits++;\n}\nreturn hits;',
        ] },
      ],
      check: `const pred = 1 - SUN_COS;
const sh = sunHitShare(400000);
expect(Math.abs(sh - pred) < 0.0005, 'About ' + (100 * pred).toFixed(2) + '% of uniform bounces find the sun (Ω_sun / 2π = 1 − cos 5°): you got ' + (100 * sh).toFixed(3) + '%');
const sunOnly = { objects: [{ type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [1, 1, 1] } }], maxDepth: 2, sky: d => dot(d, SUN_DIR) > SUN_COS ? [400, 400, 400] : [0, 0, 0] };
const exact = (1 / PI) * 400 * 2 * PI * pred * SUN_DIR[1];
let s = 0, zeros = 0; const N = 200000;
for (let i = 0; i < N; i++) { const v = radiance(sunOnly, [0, 1, 0], [0, -1, 0])[0]; s += v; if (v === 0) zeros++; }
expect(Math.abs(s / N - exact) < 0.15 * exact, 'Lit only by the sun, a white floor averages (1/π) · L_sun · Ω_sun · cos θ_sun = ' + exact.toFixed(3) + ' (measured ' + (s / N).toFixed(3) + '): the path tracer is right on average');
expect(zeros / N > 0.99, 'Yet ' + (100 * zeros / N).toFixed(2) + '% of the single samples are exactly 0: the right average is made of rare huge samples. That is the noise.');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Same average, terrible variance', html: `<p>The check computes the exact answer for a white floor lit only by the sun: <code>L = (1/π) · E</code> with irradiance <code>E = L_sun · Ω_sun · cos θ_sun</code>, the formulas of lesson 10. The Monte Carlo average matches it: the estimator is <b>unbiased</b>. But a sample is either 0 (99.6% of the time) or about 2 · 400 · cos ≈ 500. When a sample is "hit with chance p, else 0", its standard deviation is √((1 − p)/p) times its mean: about 16 here, which is why 3% noise needs hundreds of thousands of samples per pixel, as the widget showed.</p><p>The cure, in lesson 16, is <b>next event estimation</b>: at every bounce, also aim one ray straight at the sun (as in lesson 7) and add its contribution with the right pdf. Same physics, a thousand times less noise.</p>` },

    { type: 'h', text: 'How many bounces?' },
    { type: 'text', html: `<p>Each bounce multiplies the throughput by about the albedo (on average). With albedo 0.7, the second bounce carries 70% of the first, the third 49%, the fifth 24%. The light keeps arriving, smaller each time, like an echo. In a white room (albedo 0.9) half the light reaching your eye has bounced more than six times.</p>` },
    { type: 'table', head: ['Bounces allowed', 'What you get', 'Missing'], rows: [
      ['1', 'Sky light on every surface that sees the sky, black where paths hit another object first', 'All [[indirect light]]: contact shadows are too dark, no colour bleeding'],
      ['2', 'Light bounced once off other objects: the floor next to the red wall turns pink', 'Light that needs two or more bounces to reach the camera'],
      ['8', 'Almost converged for these albedos', '0.7⁸ ≈ 6% per path at most, usually far less'],
      ['∞ (Russian roulette)', 'The exact solution of the rendering equation, without bias', 'Nothing; lesson 13 shows how to stop paths randomly without losing energy'],
    ] },
    { type: 'code', id: 'pt-bounces', title: 'One, two, eight bounces, side by side', canvas: [360, 120],
      task: `<p>The prelude now contains the loop version of <code>radiance</code>. Make a split-screen image: the left third with at most 1 bounce, the middle with 2, the right with 8.</p>
<ol><li>Write <code>bouncesFor(x)</code> that returns 1 for <code>x &lt; width/3</code>, 2 for the middle third and 8 for the right third.</li>
<li>Write <code>averageRadiance(sc, o, d, N)</code>: call <code>radiance(sc, o, d)</code> N times and return the average colour. You will use it to measure colour bleeding as numbers, not only by eye.</li></ol>
<p>The render code is already written: each panel is a 120 × 120 square image with its own <code>maxDepth</code>. It also logs the colour of a floor point next to the red wall for every bounce count.</p>`,
      prelude: PT_PRELUDE + '\n\n' + PT_LOOP,
      starter: `function bouncesFor(x) {
  // TODO: 1, 2 or 8 depending on which third of the canvas x is in
  return 1;
}

function averageRadiance(sc, o, d, N) {
  // TODO: average N calls of radiance(sc, o, d)
  return [0, 0, 0];
}

const panel = width / 3;
const scenes = { 1: Object.assign({}, scene, { maxDepth: 1 }), 2: Object.assign({}, scene, { maxDepth: 2 }), 8: Object.assign({}, scene, { maxDepth: 8 }) };
const near_cam = makeCamera([0.2, 1.1, 1.6], [-0.9, 0.5, -2.4], 50);
progressive((x, y) => {
  const k = bouncesFor(x);
  const px = x % panel;
  const r = cameraRay(near_cam, px + random() - 0.5, y + random() - 0.5, panel, height);
  return radiance(scenes[k] || scene, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });

// a point on the floor 0.3 units from the red wall, looking straight down at it
const P = [-1.8, 1, -3.5];
for (const k of [0, 1, 2, 3, 4, 8]) {
  const c = averageRadiance(Object.assign({}, scene, { maxDepth: k }), P, [0, -1, 0], 4000);
  log(k + ' bounces: [' + c.map(v => v.toFixed(3)).join(', ') + ']  red/green = ' + (c[0] / Math.max(1e-6, c[1])).toFixed(2));
}`,
      solution: `function bouncesFor(x) {
  if (x < width / 3) return 1;
  if (x < 2 * width / 3) return 2;
  return 8;
}

function averageRadiance(sc, o, d, N) {
  let sum = [0, 0, 0];
  for (let i = 0; i < N; i++) sum = add(sum, radiance(sc, o, d));
  return div(sum, N);
}

const panel = width / 3;
const scenes = { 1: Object.assign({}, scene, { maxDepth: 1 }), 2: Object.assign({}, scene, { maxDepth: 2 }), 8: Object.assign({}, scene, { maxDepth: 8 }) };
const near_cam = makeCamera([0.2, 1.1, 1.6], [-0.9, 0.5, -2.4], 50);
progressive((x, y) => {
  const k = bouncesFor(x);
  const px = x % panel;
  const r = cameraRay(near_cam, px + random() - 0.5, y + random() - 0.5, panel, height);
  return radiance(scenes[k] || scene, r.o, r.d);
}, { frames: 40, tonemap: 'aces', gamma: true, exposure: 0.4 });

// a point on the floor 0.3 units from the red wall, looking straight down at it
const P = [-1.8, 1, -3.5];
for (const k of [0, 1, 2, 3, 4, 8]) {
  const c = averageRadiance(Object.assign({}, scene, { maxDepth: k }), P, [0, -1, 0], 4000);
  log(k + ' bounces: [' + c.map(v => v.toFixed(3)).join(', ') + ']  red/green = ' + (c[0] / Math.max(1e-6, c[1])).toFixed(2));
}`,
      hints: [
        '<code>bouncesFor</code>: two <code>if</code>s comparing <code>x</code> with <code>width / 3</code> and <code>2 * width / 3</code>.',
        '<code>averageRadiance</code>: start with <code>let sum = [0, 0, 0]</code>, add <code>radiance(sc, o, d)</code> N times with <code>add</code>, return <code>div(sum, N)</code>.',
      ],
      slots: [
        { find: `  // TODO: 1, 2 or 8 depending on which third of the canvas x is in
  return 1;`, options: [
          'if (x < width / 3) return 1;\nif (x < 2 * width / 3) return 2;\nreturn 8;',
          'if (x < 2 * width / 3) return 2;\nif (x < width / 3) return 1;\nreturn 8;',
          'if (x < width / 3) return 1;\nif (x < width / 2) return 2;\nreturn 8;',
          'if (x > width / 3) return 1;\nif (x > 2 * width / 3) return 2;\nreturn 8;',
        ] },
        { find: `  // TODO: average N calls of radiance(sc, o, d)
  return [0, 0, 0];`, options: [
          'let sum = [0, 0, 0];\nfor (let i = 0; i < N; i++) {\n  sum = add(sum, radiance(sc, o, d));\n}\nreturn div(sum, N);',
          'let sum = [0, 0, 0];\nfor (let i = 0; i < N; i++) {\n  sum = add(sum, radiance(sc, o, d));\n}\nreturn sum;',
          'let sum = [0, 0, 0];\nfor (let i = 0; i < N; i++) {\n  sum = radiance(sc, o, d);\n}\nreturn div(sum, N);',
          'let sum = [0, 0, 0];\nfor (let i = 0; i < N; i++) {\n  sum = add(sum, radiance(scene, o, d));\n}\nreturn div(sum, N);',
        ] },
      ],
      check: `expect(bouncesFor(0) === 1 && bouncesFor(width / 3 - 1) === 1, 'Left third: 1 bounce');
expect(bouncesFor(width / 2) === 2, 'Middle third: 2 bounces');
expect(bouncesFor(width - 1) === 8, 'Right third: 8 bounces');
const fl = { objects: [{ type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.5, 0.5, 0.5] } }], sky: d => [1, 1, 1], maxDepth: 3 };
const a = averageRadiance(fl, [0, 1, 0], [0, -1, 0], 20000);
expect(Array.isArray(a) && a.length === 3 && near(a[0], 0.5, 0.025), 'averageRadiance returns an [r, g, b] average: a 0.5 floor under sky 1 gives about 0.5 (got ' + (a && a[0] !== undefined ? a[0].toFixed(3) : a) + ')');
const P = [-1.8, 1, -3.5];
const c1 = averageRadiance(Object.assign({}, scene, { maxDepth: 1 }), P, [0, -1, 0], 6000);
const c8 = averageRadiance(Object.assign({}, scene, { maxDepth: 8 }), P, [0, -1, 0], 6000);
expect(c8[0] / c8[1] > c1[0] / c1[1] + 0.1, 'With 8 bounces the floor next to the red wall is redder than with 1 bounce (red/green ' + (c1[0] / c1[1]).toFixed(2) + ' → ' + (c8[0] / c8[1]).toFixed(2) + '): colour bleeding needs a second bounce');
expect(luminance(c8) > luminance(c1), 'More bounces = more light: the extra bounces only add energy');`,
    },
    { type: 'quiz', q: 'With at most 1 bounce, why is the floor right next to the red wall not pink at all?', options: [
      { text: 'Because the red wall absorbs the sky light', why: 'It absorbs some of it, but that is not why the floor stays neutral.' },
      'Because a path that hits the red wall on its first bounce has no bounce left to reach the sky, so it brings 0, not red light',
      { text: 'Because uniform sampling never picks directions toward the wall', why: 'Uniform sampling picks every direction of the hemisphere, the wall included.' },
      { text: 'Because 40 frames are not enough', why: 'Even with infinitely many samples, a 1-bounce limit gives no red: the effect is missing, not noisy.' },
    ], answer: 1, explain: 'The red light on the floor is sky light that bounced off the wall and then off the floor: two bounces. A bounce limit is a bias, not noise: it removes whole kinds of light paths, no matter how many samples you take.' },

    { type: 'recap', items: [
      'The [[rendering equation]]: Lo = Le + ∫ f · Li · cos θ dω, with Li at x equal to Lo at the next surface. It is recursive because light bounces.',
      'One random direction per bounce gives an unbiased one-sample [[estimator]]: f · Li · cos / p. For Lambert + uniform sampling, that is 2 · albedo · cos · Li.',
      'Following one chain of rays per sample (a path) instead of a tree keeps the cost linear in the number of bounces.',
      'The [[throughput]] T is the product of the bounce weights; a loop that multiplies T is the standard form of a path tracer.',
      'Averaging N paths per pixel reduces the noise like 1/√N; small bright lights found by chance make [[firefly|fireflies]].',
      'A bounce limit removes [[indirect light]] and [[colour bleeding]]: that is bias, not noise.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> uniform sampling wastes half its samples on grazing directions that the cosine almost zeroes out. In lesson 13 you will sample directions in proportion to the cosine, watch the 2 · cos weight collapse into just the albedo, stop paths with Russian roulette without adding bias, and spread samples evenly over the pixel. Same image, a fraction of the noise.</p>` },
  ],
});
}
