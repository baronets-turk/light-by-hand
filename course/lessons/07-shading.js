{
Course.glossary({
  'albedo': 'The fraction of light a surface reflects, per colour channel. 0 = black, 1 = white. Fresh snow is about 0.85, asphalt about 0.07.',
  'surface normal': 'A unit vector sticking straight out of a surface at a point, perpendicular to it. It tells the renderer which way the surface faces.',
  "lambert's cosine law": 'Light arriving at angle θ from the surface normal is spread over a patch 1 / cos θ times bigger, so each bit of surface gets cos θ times the light it would get head-on.',
  'irradiance': 'How much light power lands on each square metre of a surface (W/m²). Symbol E. The quantity the cosine law and the inverse-square law talk about.',
  'directional light': 'A light so far away that all its rays are parallel and equally strong everywhere, like the sun. Described only by a direction.',
  'point light': 'An ideal light bulb: all light leaves from one point in every direction. Its light gets weaker with the square of the distance.',
  'inverse-square law': 'Light from a point spreads over a sphere whose area grows with the square of the radius, so at twice the distance each square metre gets a quarter of the light.',
  'shadow ray': 'A ray sent from a surface point towards a light. If it hits something before reaching the light, the point is in shadow.',
  'shadow acne': 'A speckled or striped pattern of false shadows caused by a shadow ray hitting the very surface it starts on, because of rounding errors.',
  'epsilon': 'A tiny tolerance used because computer arithmetic is slightly inexact. In this course a ray hit must have t > 1e-4 (lesson 5), and a shadow ray starts 0.001 off the surface along the normal (lesson 7), so rounding errors cannot make a ray hit the surface it starts on.',
  'ambient light': 'A constant amount of light added everywhere to stand in for light that bounced off other surfaces. A fake that path tracing replaces with the real thing.',
  'diffuse': 'Reflection that scatters light equally in all directions, so the surface looks the same from every viewpoint: matte paint, paper, chalk.',
  'specular': 'Reflection concentrated around the mirror direction: the shiny highlight on plastic, metal or wet things. Moves when you move your head.',
  'blinn-phong': 'A classic, non-physical formula for shiny highlights from the 1970s: brightness = (n · h)^shininess, with h halfway between the light and eye directions.',
  'float32': 'A 32-bit floating-point number, the default on GPUs. It keeps about 7 significant decimal digits, so 400 and 400.00001 are stored as the same number.',
});

const P7_BASE = `// ---------- camera (lesson 4) ----------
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
// a compact slab test: dividing by d[i] = 0 gives ±Infinity or NaN, and the
// comparisons below are false for NaN, so the parallel case needs no branch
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
// front = true when the ray hit the outside of the object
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

// ---------- the scene ----------
function sky(d) {
  return mix([0.85, 0.88, 0.95], [0.32, 0.52, 0.9], clamp(d[1] * 1.6 + 0.1));
}
var scene = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [0.7, 0.7, 0.7] } },
  { type: 'sphere', center: [-1.35, 0.5, 0.15], radius: 0.5, material: { color: [0.8, 0.12, 0.08] } },
  { type: 'sphere', center: [0, 0.75, -0.55], radius: 0.75, material: { color: [0.8, 0.8, 0.8] } },
  { type: 'sphere', center: [1.35, 0.45, 0.25], radius: 0.45, material: { color: [0.12, 0.3, 0.8] } },
  { type: 'box', min: [-0.45, 0, 0.75], max: [0.2, 0.32, 1.35], material: { color: [0.85, 0.6, 0.12] } },
] };
var cam = makeCamera([0, 1.45, 4.3], [0, 0.45, 0], 42);
var sun = { dir: normalize([-0.65, 0.6, 0.3]), color: [1.0, 0.95, 0.85] };
`;

const P7_LAMBERT = `
// ---------- your Lambert from the first exercise ----------
function lambert(hit, light) {
  var cosine = Math.max(0, dot(hit.n, light.dir));
  return mul(mul(hit.obj.material.color, light.color), cosine);
}
`;

const P7_SHADOW = `
// ---------- your shadow test from the second exercise ----------
var EPS = 1e-3;
function inShadow(scene, p, n, toLight, maxDist) {
  var hit = intersect(scene, add(p, mul(n, EPS)), toLight);
  return hit !== null && hit.t < maxDist;
}
`;

const P7_LIGHTS = `
// ---------- your lights from the third exercise ----------
function lightAt(light, p) {
  if (light.dir) return { toL: light.dir, dist: Infinity, E: light.color };
  var v = sub(light.pos, p), dist = length(v);
  return { toL: div(v, dist), dist: dist, E: div(light.power, dist * dist) };
}
function illuminate(scene, hit, lights) {
  var total = scene.ambient.slice();
  for (var i = 0; i < lights.length; i++) {
    var L = lightAt(lights[i], hit.p);
    var cosine = Math.max(0, dot(hit.n, L.toL));
    if (cosine > 0 && !inShadow(scene, hit.p, hit.n, L.toL, L.dist)) total = add(total, mul(L.E, cosine));
  }
  return mul(hit.obj.material.color, total);
}
`;

const P7_PARTY = `
// ---------- the light setup ----------
scene.ambient = [0.1, 0.12, 0.17];
var lights = [
  { dir: normalize([-0.6, 0.6, -0.25]), color: [0.4, 0.38, 0.36] },  // a dim sun
  { pos: [-2.4, 2.4, 1.3], power: [8, 3.6, 1.4] },                   // warm bulb, left front
  { pos: [2.3, 1.5, 0.9], power: [1.2, 2.3, 7] },                    // blue bulb, right
];
`;

const sh = api => ({ ink: api.css('--ink'), mute: api.css('--mute'), line: api.css('--line'), ray: api.css('--ray'), nrm: api.css('--nrm'), ok: api.css('--ok'), bad: api.css('--bad'), vio: api.css('--vio'), panel: api.css('--panel') });
const cssLin = (api, c) => { const s = api.v.toSRGB(c); return `rgb(${Math.round(s[0] * 255)},${Math.round(s[1] * 255)},${Math.round(s[2] * 255)})`; };
const f2 = v => (+v).toFixed(2);
const f3 = v => (+v).toFixed(3);

Course.lesson({
  id: 'shading',
  num: 7,
  part: 'Ray tracing',
  title: 'Light and shadow',
  minutes: 60,
  summary: 'Why tilted surfaces are darker, why colours multiply, suns versus bulbs, shadow rays and their bugs, and the first images that look lit.',
  goals: [
    'explain [[lambert\'s cosine law]] with a beam of light and compute it as max(0, n · l)',
    'multiply light colour by [[albedo]] to get the colour you see',
    'tell a [[directional light]] from a [[point light]] and apply the [[inverse-square law]]',
    'cast [[shadow ray|shadow rays]] and avoid [[shadow acne]] with an [[epsilon]]',
    'know which parts of the image are physics and which are fakes ([[ambient light]], [[blinn-phong]])',
  ],
  blocks: [
    { type: 'text', html: `<p>So far your renderer can answer <i>what does this pixel's ray hit?</i> Every hit comes back with a point <code>p</code>, a [[surface normal]] <code>n</code> and the object. Colouring each hit with its flat object colour gives cut-out silhouettes: no roundness, no depth, no time of day.</p>
<p>This lesson answers the next question: <b>how much light reaches that point, and how much of it bounces towards the eye?</b> Four small ideas do almost all the work: a cosine, a multiplication, a division by distance squared, and one extra ray.</p>` },

    { type: 'h', text: 'Why tilted surfaces are darker' },
    { type: 'text', html: `<p>You met this effect in <a href="?lesson=dot-cross">lesson 3</a>, as the first job of the dot product: a beam on a tilted plank, and brightness = max(0, n · l). Every formula in this lesson is built on it, so here it is once more, slowly, and this time the thing it changes gets a name.</p>
<p>Hold a torch straight above a table: you get a small, bright circle. Tilt the torch: the circle stretches into a long, dimmer oval. The torch did not get weaker. The <b>same light is spread over a bigger area</b>, so each bit of table gets less.</p>
<p>The sun does the same thing to the ground. It is a large part of why winter is cold: in winter the sun stands low, its beam hits the ground at a slant, and each square metre gets a smaller share (shorter days do the rest).</p>` },
    { type: 'widget', title: 'A beam of sunlight on a tilting board', caption: 'Nine parallel rays carry the same amount of light. Drag either end of the board (or use the slider) to tilt it. The orange segment is where the beam lands: its length grows as 1 / cos θ, so the light per unit of board shrinks as cos θ.', setup(el, api) {
      const st = { deg: 35 };
      const ctl = api.controls(el);
      const sl = ctl.slider({ label: 'tilt θ (degrees)', min: -70, max: 70, step: 1, value: st.deg, format: v => Math.round(v) + '°', onInput: v => { st.deg = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const upd = () => {
        const c = Math.cos(st.deg * Math.PI / 180);
        ro.innerHTML = `θ = <b>${Math.round(st.deg)}°</b> · cos θ = <b>${f3(c)}</b> · footprint = <b>${f2(1 / c)}</b> × beam width · light per unit of board = <b>${f3(c)}</b> of the head-on value`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const th = st.deg * Math.PI / 180;
        const C = [W * 0.4, H * 0.62];
        const bw = Math.min(W, H) * 0.24;
        const u = [Math.cos(th), Math.sin(th)];
        const R = Math.min(W * 0.34, 250);
        f.C = C; f.R = R; f.u = u;
        const a = [C[0] - u[0] * R, C[1] - u[1] * R], b = [C[0] + u[0] * R, C[1] + u[1] * R];
        api.line(g, a, b, k.mute, 7);
        const N = 9, top = 16;
        for (let i = 0; i < N; i++) {
          const x = C[0] - bw / 2 + bw * i / (N - 1);
          const y = C[1] + (x - C[0]) * Math.tan(th);
          api.arrow(g, [x, top], [x, y - 4], k.ray, 1.6);
        }
        const half = bw / 2 / Math.cos(th);
        api.line(g, [C[0] - u[0] * half, C[1] - u[1] * half], [C[0] + u[0] * half, C[1] + u[1] * half], k.ray, 5);
        const nn = [Math.sin(th), -Math.cos(th)];
        api.arrow(g, C, [C[0] + nn[0] * 78, C[1] + nn[1] * 78], k.nrm, 2.5);
        api.text(g, 'n', C[0] + nn[0] * 92, C[1] + nn[1] * 92, k.nrm, 'center', 15, 700);
        api.line(g, C, [C[0], C[1] - 78], k.mute, 1.5, [4, 4]);
        const a0 = -Math.PI / 2, a1 = Math.atan2(nn[1], nn[0]);
        if (Math.abs(st.deg) > 2) {
          g.strokeStyle = k.vio; g.lineWidth = 2; g.beginPath(); g.arc(C[0], C[1], 46, Math.min(a0, a1), Math.max(a0, a1)); g.stroke();
          const am = (a0 + a1) / 2;
          api.text(g, 'θ', C[0] + Math.cos(am) * 60, C[1] + Math.sin(am) * 60, k.vio, 'center', 15, 700);
        }
        api.line(g, [C[0] - bw / 2, top + 4], [C[0] + bw / 2, top + 4], k.ink, 1);
        api.text(g, 'beam width w', C[0] + bw / 2 + 8, top + 4, k.ink, 'left', 12);
        api.knob(g, b, k.nrm); api.knob(g, a, k.nrm);
        const c = Math.cos(th);
        const sw = Math.min(W * 0.14, 84), sx = W - sw - 18, sy = H * 0.3;
        g.fillStyle = cssLin(api, [c * 0.85, c * 0.85, c * 0.85]);
        g.fillRect(sx, sy, sw, sw);
        g.strokeStyle = k.line; g.lineWidth = 1; g.strokeRect(sx, sy, sw, sw);
        api.text(g, 'how bright', sx + sw / 2, sy - 22, k.ink, 'center', 12);
        api.text(g, 'the board looks', sx + sw / 2, sy - 8, k.ink, 'center', 12);
        api.text(g, (c * 100).toFixed(0) + '%', sx + sw / 2, sy + sw + 14, k.ink, 'center', 13, 700);
      }, { height: 330 });
      const setFrom = (x, y, flip) => {
        let d = Math.atan2(y - f.C[1], x - f.C[0]) * 180 / Math.PI + (flip ? 180 : 0);
        while (d > 90) d -= 180;
        while (d < -90) d += 180;
        st.deg = Math.max(-70, Math.min(70, Math.round(d)));
        sl.set(st.deg); upd();
      };
      api.drag(f, () => f.C ? [
        { x: f.C[0] + f.u[0] * f.R, y: f.C[1] + f.u[1] * f.R, set: (x, y) => setFrom(x, y, false) },
        { x: f.C[0] - f.u[0] * f.R, y: f.C[1] - f.u[1] * f.R, set: (x, y) => setFrom(x, y, true) },
      ] : []);
      upd();
    } },
    { type: 'steps', title: 'From a beam to a cosine', items: [
      { title: 'Same light, bigger patch', html: `<p>A beam of width <i>w</i> carries a fixed amount of light power <i>P</i>. Head-on, it covers a strip of length <i>w</i>, so each unit of length gets <i>P / w</i>.</p>` },
      { title: 'Tilt the surface by θ', html: `<p>Measure θ between the light direction and the [[surface normal]]. The beam now lands on a longer strip. Seen from the light, that strip still looks <i>w</i> wide: <i>w</i> is the strip’s shadow across the beam, <i>w = strip · cos θ</i> (lesson 3: a cosine turns a slanted length into its shadow). So <i>strip = w / cos θ</i>. In the widget at θ = 60° the orange strip is exactly twice as long as the beam is wide.</p>` },
      { title: 'Divide', html: `<p>Light per unit length = <i>P / (w / cos θ) = (P / w) · cos θ</i>. In 3D the patch stretches in one direction only, so the same factor appears for area. That is [[lambert's cosine law]].</p>` },
      { title: 'Write cos θ with vectors', html: `<p>As in lesson 3: if <b>n</b> (the normal) and <b>l</b> (the direction from the point towards the light) are unit vectors, <code>cos θ = dot(n, l)</code>. No trigonometry functions needed. If the light is behind the surface the dot product is negative; a surface cannot receive negative light, so we use <code>max(0, dot(n, l))</code>.</p>` },
    ] },
    { type: 'math', formula: `E = E<sub>⊥</sub> · <span class="hl">max(0, n · l)</span>`, legend: [
      ['E', 'the [[irradiance]] at the point: how much light lands on each bit of surface. Lesson 10 measures it properly, in watts per square metre'],
      ['E<sub>⊥</sub>', 'the irradiance the same light would give a surface facing it head-on (⊥ is the sign for “at a right angle”)'],
      ['n', 'the unit [[surface normal]] at the point'],
      ['l', 'the unit direction from the point towards the light (a lower-case L, as in lesson 3)'],
      ['n · l', 'their dot product = cos θ, where θ is the angle between them'],
    ], caption: 'Lambert’s cosine law, from his <i>Photometria</i> of 1760 (lesson 3). It is the only geometry in the lighting of a matte surface, which is why matte surfaces are called <i>Lambertian</i> and the shading you are about to write is called Lambert shading.' },
    { type: 'callout', kind: 'intuition', title: 'Why a matte ball looks round', html: `<p>On a sphere, the normal turns smoothly from facing the light to facing away. So cos θ slides smoothly from 1 to 0 across the ball. Your brain reads that smooth gradient as "round". The line where it reaches 0 is called the <i>terminator</i> (the same word astronomers use for the day–night line on the Moon).</p>` },
    { type: 'quiz', q: 'A floor faces straight up. The sun stands 30° above the horizon. Compared with the sun straight overhead, how much light lands on each square metre?', options: [
      { text: 'About 87% (cos 30°)', why: 'θ is measured from the <b>normal</b>, which points straight up. A sun 30° above the horizon is 60° away from the normal.' },
      'Half (cos 60° = 0.5)',
      { text: 'The same: sunlight is sunlight', why: 'The sunlight is just as strong, but it is spread over twice the area, like the tilted board.' },
      { text: 'A quarter', why: 'A quarter is what you get by doubling the distance to a lamp (next section). The sun is no farther away when it stands low; only the angle changes.' },
    ], answer: 1, explain: 'The angle from the vertical normal is 90° − 30° = 60°, and cos 60° = 0.5. Low winter sun: half the heating per square metre.' },

    { type: 'h', text: 'Albedo: what the surface keeps' },
    { type: 'text', html: `<p>Not all light that lands is reflected. Coal swallows almost all of it; snow sends almost all of it back. The fraction that comes back is the [[albedo]]. And it is different per colour: a red apple returns most of the red light and swallows most of the green and blue. That is all "being red" means.</p>
<p>So what colour do you see when coloured light lands on a coloured surface? Pick a light and a surface below, then nudge the three albedo sliders and watch the result swatch and the numbers under it.</p>` },
    { type: 'widget', title: 'Light colour × albedo', caption: 'Pick a light and a surface, or set the albedo by hand. The result swatch is the light times the albedo, one channel at a time; the ball is lit by that light. Try red paint under the sodium street lamp, or snow under cyan light.', setup(el, api) {
      const lightsP = { sun: ['white sun', [1, 1, 1]], candle: ['candle', [1, 0.5, 0.16]], sodium: ['sodium street lamp', [1, 0.6, 0.04]], sky: ['blue sky light', [0.5, 0.68, 1]], cyan: ['cyan (no red)', [0, 1, 1]] };
      const surfP = { red: ['red paint', [0.8, 0.08, 0.06]], leaf: ['leaf', [0.12, 0.4, 0.06]], snow: ['fresh snow', [0.86, 0.88, 0.9]], jeans: ['blue jeans', [0.07, 0.12, 0.35]], asphalt: ['asphalt', [0.07, 0.07, 0.07]] };
      const st = { L: 'sun', S: 'red', al: [0.8, 0.08, 0.06] };
      const RS = 120;
      const off = document.createElement('canvas'); off.width = RS; off.height = RS;
      const octx = off.getContext('2d');
      const Ld = api.v.normalize([-0.55, 0.6, 0.6]);
      const paint = () => {
        const img = octx.createImageData(RS, RS);
        const lc = lightsP[st.L][1], al = st.al;
        for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
          const u = (x + 0.5) / RS * 2 - 1, v = 1 - (y + 0.5) / RS * 2, r2 = u * u + v * v;
          const i = (y * RS + x) * 4;
          if (r2 > 1) { img.data[i + 3] = 0; continue; }
          const n = [u, v, Math.sqrt(1 - r2)];
          const c = Math.max(0, api.v.dot(n, Ld));
          const s = api.v.toSRGB([al[0] * lc[0] * c, al[1] * lc[1] * c, al[2] * lc[2] * c]);
          img.data[i] = s[0] * 255; img.data[i + 1] = s[1] * 255; img.data[i + 2] = s[2] * 255; img.data[i + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      };
      const ctl = api.controls(el);
      ctl.select({ label: 'light', options: Object.keys(lightsP).map(k => [k, lightsP[k][0]]), value: st.L, onChange: v => { st.L = v; paint(); f.redraw(); upd(); } });
      const sliders = [];
      ctl.select({ label: 'surface', options: Object.keys(surfP).map(k => [k, surfP[k][0]]), value: st.S, onChange: v => { st.S = v; st.al = surfP[v][1].slice(); sliders.forEach((s, i) => s.set(st.al[i])); paint(); f.redraw(); upd(); } });
      ['albedo red', 'albedo green', 'albedo blue'].forEach((lab, i) => sliders.push(ctl.slider({ label: lab, min: 0, max: 1, step: 0.01, value: st.al[i], format: v => (+v).toFixed(2), onInput: v => { st.al[i] = v; paint(); f.redraw(); upd(); } })));
      const ro = api.readout(el);
      const upd = () => {
        const lc = lightsP[st.L][1], al = st.al;
        const names = ['red', 'green', 'blue'];
        ro.innerHTML = names.map((nm, i) => `${nm}: light <b>${f2(lc[i])}</b> × albedo <b>${f2(al[i])}</b> = <b>${f2(lc[i] * al[i])}</b>`).join('<br>') + `<br>That is the side facing the light. Away from it the ball darkens by cos θ, as before.`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const lc = lightsP[st.L][1], al = st.al, pr = lc.map((v, i) => v * al[i]);
        const s = Math.min(H * 0.42, W * 0.13), y0 = H * 0.5 - s / 2;
        const xs = [W * 0.04, W * 0.04 + s * 1.5, W * 0.04 + s * 3];
        [[lc, 'light'], [al, 'albedo'], [pr, 'result']].forEach(([c, lab], i) => {
          g.fillStyle = cssLin(api, c); g.fillRect(xs[i], y0, s, s);
          g.strokeStyle = k.line; g.lineWidth = 1; g.strokeRect(xs[i], y0, s, s);
          api.text(g, lab, xs[i] + s / 2, y0 + s + 16, k.ink, 'center', 12);
        });
        api.text(g, '⊙', xs[0] + s * 1.25, H * 0.5, k.ink, 'center', 18, 700);
        api.text(g, '=', xs[1] + s * 1.25, H * 0.5, k.ink, 'center', 18, 700);
        const bs = Math.min(H * 0.86, W - (xs[2] + s * 1.3) - 10);
        if (bs > 40) {
          g.imageSmoothingEnabled = true;
          g.drawImage(off, W - bs - 10, (H - bs) / 2, bs, bs);
        }
      }, { height: 220 });
      paint(); upd();
    } },
    { type: 'text', html: `<p>Each channel is multiplied on its own: the light's red times the surface's red, green times green, blue times blue. White light times red albedo is red. Light with no red in it (the cyan preset) times red albedo is almost black. And blue jeans turn dark and muddy under orange street lamps, whose light has almost no blue. This channel-by-channel product gets its own symbol, ⊙ (the sign drawn between the swatches above), and it joins the cosine from before:</p>` },
    { type: 'math', formula: `colour = <span class="hb">albedo</span> ⊙ <span class="hl">E<sub>light</sub></span> · max(0, n · l)`, legend: [
      ['albedo', 'the surface colour, three numbers from 0 to 1, e.g. [0.8, 0.12, 0.08] for red paint'],
      ['⊙', 'multiply channel by channel: [a, b, c] ⊙ [x, y, z] = [ax, by, cz]. Not the dot product: the result is still three numbers. In the runtime that is <code>mul(a, b)</code>'],
      ['E<sub>light</sub>', 'the E<sub>⊥</sub> of the formula above, now one number per channel: the light’s colour and strength as [r, g, b]; a white sun is [1, 1, 1]'],
      ['max(0, n · l)', 'the cosine factor from Lambert'],
    ], caption: 'Lambert shading: the colour a matte surface sends towards the eye. Values are in [[linear rgb]]; convert to the screen with gamma at the very end.' },
    { type: 'table', head: ['Surface', 'Albedo (roughly)'], rows: [
      ['Fresh snow', '0.8 – 0.9'],
      ['White paper', '0.7 – 0.8'],
      ['Desert sand', '0.4'],
      ['Green grass', '0.2 – 0.25'],
      ['The Moon', '0.12'],
      ['Asphalt', '0.05 – 0.1'],
      ['Charcoal', '0.04'],
    ], caption: 'Averages over visible light. The Moon looks white in the night sky but is as dark as worn asphalt; it only looks bright against black space. Real albedos above 0.9 are rare, so keep your material colours below that.' },
    { type: 'callout', kind: 'nerd', title: 'Where did the 1/π go?', html: `<p>A physicist would write the light a matte surface sends towards the eye as <code>albedo / π · E</code>. The reflected light is shared out over the whole half-sphere of directions above the surface, and that sharing costs a factor π. In this lesson we fold the π into the light's strength: a "white" sun of <code>[1, 1, 1]</code> really stands for an irradiance of π. It only rescales every number by the same constant. <a href="?lesson=radiometry">Lesson 10</a> derives the π and puts it back in its proper place.</p>` },
    { type: 'code', id: 'lambert', title: 'Lambert shading under a sun', canvas: [320, 180],
      task: `<p>The scene (four objects on a floor), the camera, <code>intersect</code> and a sun are in the read-only code above. The sun is a [[directional light]]: <code>sun = { dir, color }</code>, where <code>dir</code> is the unit direction <i>towards</i> the sun.</p>
<p>Write <code>lambert(hit, light)</code> that returns <code>albedo ⊙ light.color · max(0, n · l)</code>, where the albedo is <code>hit.obj.material.color</code>, <code>n</code> is <code>hit.n</code> and <code>l</code> is <code>light.dir</code>. Run it: the flat cut-outs turn into lit, round objects.</p>`,
      prelude: P7_BASE,
      starter: `// hit   = { t, p, n, obj }   (n is a unit vector, obj.material.color is the albedo)
// light = { dir, color }     (dir points from the surface TOWARDS the sun)
function lambert(hit, light) {
  var albedo = hit.obj.material.color;
  // TODO 1: cosine = n · l, but never below 0
  // TODO 2: return albedo ⊙ light.color · cosine   (mul works on arrays and numbers)
  return albedo;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  return lambert(hit, sun);
}, { gamma: true });`,
      solution: `function lambert(hit, light) {
  var albedo = hit.obj.material.color;
  // Lambert: the light per unit area falls off as the cosine of the angle
  var cosine = Math.max(0, dot(hit.n, light.dir));
  // colours multiply channel by channel
  return mul(mul(albedo, light.color), cosine);
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  return lambert(hit, sun);
}, { gamma: true });`,
      hints: [
        'The cosine is <code>dot(hit.n, light.dir)</code>. Wrap it in <code>Math.max(0, ...)</code>.',
        '<code>mul(albedo, light.color)</code> multiplies two colours channel by channel; <code>mul(colour, number)</code> scales a colour.',
        '<code>return mul(mul(albedo, light.color), Math.max(0, dot(hit.n, light.dir)));</code>',
      ],
      slots: [
        { find: `  // TODO 1: cosine = n · l, but never below 0`, options: ['var cosine = Math.max(0, dot(hit.n, light.dir));', 'var cosine = dot(hit.n, light.dir);', 'var cosine = Math.abs(dot(hit.n, light.dir));', 'var cosine = Math.max(0, -dot(hit.n, light.dir));'] },
        { find: `  // TODO 2: return albedo ⊙ light.color · cosine   (mul works on arrays and numbers)
  return albedo;`, options: ['return mul(mul(albedo, light.color), cosine);', 'return mul(add(albedo, light.color), cosine);', 'return div(mul(albedo, light.color), cosine);', 'return mul(albedo, cosine);'] },
      ],
      check: `const __h = (n, c) => ({ t: 1, p: [0, 0, 0], n: n, obj: { material: { color: c } } });
expect(near(lambert(__h([0, 1, 0], [0.5, 0.5, 0.5]), { dir: [0, 1, 0], color: [1, 1, 1] }), [0.5, 0.5, 0.5]), 'Sun straight overhead, grey floor (albedo 0.5), white light: 0.5');
expect(near(lambert(__h([0, 1, 0], [1, 1, 1]), { dir: [Math.sin(PI / 3), Math.cos(PI / 3), 0], color: [1, 1, 1] }), [0.5, 0.5, 0.5]), 'Light 60° away from the normal: cos 60° = 0.5, so a white surface gives 0.5');
expect(near(lambert(__h([0, 1, 0], [1, 1, 1]), { dir: [0, -1, 0], color: [1, 1, 1] }), [0, 0, 0]), 'Light from behind the surface gives 0, never a negative colour');
expect(near(lambert(__h([0, 0, 1], [1, 0, 0]), { dir: [0, 0, 1], color: [0, 1, 1] }), [0, 0, 0]), 'A pure red surface under cyan light (no red in it) is black: colours multiply channel by channel');
expect(near(lambert(__h([0, 0, 1], [0.8, 0.6, 0.2]), { dir: [0, 0, 1], color: [2, 1, 0.5] }), [1.6, 0.6, 0.1]), 'Albedo [0.8, 0.6, 0.2] ⊙ light [2, 1, 0.5] facing the light = [1.6, 0.6, 0.1]');`,
    },
    { type: 'callout', kind: 'try', title: 'Play with the sun', html: `<p>Below your function, add <code>sun.dir = normalize([0.2, 0.15, 1]);</code> (a low sun behind the camera) or <code>sun.color = [1, 0.45, 0.15];</code> (sunset) and run again. Notice anything missing? The objects are lit, but <b>nothing casts a shadow</b>. We will fix that soon.</p>` },

    { type: 'h', text: 'Suns and bulbs: the inverse-square law' },
    { type: 'text', html: `<p>The sun is 150 million km away. Across your whole scene its rays are parallel and equally strong, so it is described by a direction alone: a [[directional light]].</p>
<p>A bulb in a room is different. Its light leaves one point and spreads out in all directions, like a growing soap bubble. At distance <i>d</i> the same light is spread over a bigger and bigger sphere. Drag the bulb below and watch the light on the floor: move it twice as high and see what happens to the number right under it.</p>` },
    { type: 'widget', title: 'Drag the bulb', caption: 'The orange fan shows rays leaving the bulb at equal angles: far from the bulb, they land farther apart. The filled curve is the light per unit of floor. Drag the bulb up and down; drag the green probe along the floor. Tick “sun” to compare with parallel light.', setup(el, api) {
      const st = { b: null, px: null, sun: false };
      const ctl = api.controls(el);
      ctl.check({ label: 'sun instead of a bulb', value: false, onChange: v => { st.sun = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const geo = () => ({ unit: f.H * 0.2, floorY: f.H * 0.88 });
      const E = (X) => {
        const { unit, floorY } = geo();
        if (st.sun) return { E: Math.cos(Math.PI / 6), d: Infinity, c: Math.cos(Math.PI / 6) };
        const dx = (X - st.b[0]) / unit, h = (floorY - st.b[1]) / unit, d = Math.hypot(dx, h);
        return { E: h / (d * d * d), d, c: h / d };
      };
      const upd = () => {
        if (!st.b) return;
        const { unit, floorY } = geo();
        const pr = E(st.px);
        if (st.sun) { ro.innerHTML = `sun 60° above the floor: every point gets cos 30° = <b>0.866</b>. No distance in the formula, so the curve is flat.`; return; }
        const h = (floorY - st.b[1]) / unit;
        ro.innerHTML = `bulb height h = <b>${f2(h)}</b> · right below it E = 1 / h² = 1 / ${f2(h * h)} = <b>${f3(1 / (h * h))}</b><br>` +
          `if the bulb were twice as high (h = ${f2(2 * h)}): 1 / ${f2(4 * h * h)} = <b>${f3(1 / (4 * h * h))}</b>, which is ${f3(1 / (4 * h * h))} / ${f3(1 / (h * h))} = <b>${f2((1 / (4 * h * h)) / (1 / (h * h)))}</b> of now<br>` +
          `at the probe: distance d = <b>${f2(pr.d)}</b>, cos θ = <b>${f3(pr.c)}</b>, E = cos θ / d² = <b>${f3(pr.E)}</b> (bulb strength I = 1)`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const { unit, floorY } = geo();
        if (!st.b) { st.b = [W * 0.36, floorY - unit * 1.5]; st.px = W * 0.66; upd(); }
        st.b[0] = Math.min(W - 20, Math.max(20, st.b[0]));
        st.px = Math.min(W - 10, Math.max(10, st.px));
        const scale = H * 0.2, cap = floorY - 14;
        g.beginPath(); g.moveTo(0, floorY);
        for (let X = 0; X <= W; X += 3) g.lineTo(X, floorY - Math.min(cap, E(X).E * scale));
        g.lineTo(W, floorY); g.closePath();
        g.fillStyle = k.ray; g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1;
        g.beginPath();
        for (let X = 0; X <= W; X += 3) { const y = floorY - Math.min(cap, E(X).E * scale); X ? g.lineTo(X, y) : g.moveTo(X, y); }
        g.strokeStyle = k.ray; g.lineWidth = 2; g.stroke();
        if (st.sun) {
          const s = Math.tan(Math.PI / 6);
          for (let i = -2; i < 14; i++) { const X = i * W / 10; api.arrow(g, [X - s * floorY * 0.8, floorY * 0.2], [X, floorY - 3], k.ray, 1.2); }
        } else {
          const b = st.b;
          for (let i = -6; i <= 6; i++) {
            const a = i * 12.5 * Math.PI / 180, dx = Math.sin(a), dy = Math.cos(a);
            const t = (floorY - b[1]) / dy;
            api.line(g, b, [b[0] + dx * t, floorY], k.ray, 1.2);
            api.circle(g, [b[0] + dx * t, floorY], 2.5, null, k.ray);
          }
          api.circle(g, b, 11, null, '#f5b301');
          api.text(g, 'bulb', b[0] + 16, b[1] - 12, k.ink, 'left', 12);
          api.line(g, [b[0], b[1]], [b[0], floorY], k.mute, 1, [3, 4]);
          api.line(g, b, [st.px, floorY], k.ok, 1.5, [6, 4]);
        }
        api.line(g, [0, floorY], [W, floorY], k.ink, 2);
        api.knob(g, [st.px, floorY], k.ok);
        api.text(g, 'probe', st.px, floorY + 14, k.ok, 'center', 11);
        api.text(g, 'light per unit of floor', 8, 14, k.ray, 'left', 12);
      }, { height: 320 });
      api.drag(f, () => {
        if (!st.b) return [];
        const hs = [{ x: st.px, y: geo().floorY, set: (x) => { st.px = x; upd(); } }];
        if (!st.sun) hs.push({ x: st.b[0], y: st.b[1], set: (x, y) => { const { unit, floorY } = geo(); st.b = [x, Math.max(f.H * 0.06, Math.min(floorY - unit * 0.35, y))]; upd(); } });
        return hs;
      });
    } },
    { type: 'text', html: `<p>Twice as high, a quarter of the light. The reason is the soap bubble: at distance <i>d</i> the bulb's light covers a sphere of area <i>4πd²</i>, and twice the radius means four times the area. That is the [[inverse-square law]]. Together with the cosine law it describes a [[point light]] completely. The only new thing compared with a sun: the direction <b>l</b> to the bulb is different for every point, so we compute it per point from the bulb position.</p>` },
    { type: 'math', formula: `E = <span class="hl">I</span> · max(0, n · l) / <span class="hb">d²</span>        l = (pos − p) / d,   d = |pos − p|`, legend: [
      ['E', 'light landing per unit area at the point p ([[irradiance]])'],
      ['I', 'the bulb\'s strength: the E it gives a surface facing it from 1 unit away. In our code it is <code>light.power</code>, an [r, g, b] colour'],
      ['pos', 'the bulb position'],
      ['d', 'distance from the point to the bulb: a plain number in this lesson, not the ray direction that other lessons call d'],
      ['|pos − p|', 'the length of the arrow from p to the bulb (lesson 2)'],
      ['l', 'unit direction from the point towards the bulb; it changes from point to point, unlike a sun'],
    ], caption: 'A point light. Physicists call I the radiant intensity. A bulb that sends a total power Φ (the Greek letter phi) equally in all directions spreads it over the sphere of area 4πd², so I = Φ / 4π. Our field is named <code>power</code> for short, but the number in it is I.' },
    { type: 'callout', kind: 'intuition', title: 'Why photos of a room lit by one lamp look harsh', html: `<p>Halve the distance to a lamp and the light quadruples. A face 1 m from a lamp gets 4× the light of a wall 1 m behind it (2 m from the lamp), so one is blown out while the other is murky. Photographers move lights far away, or bounce them off big white cards, precisely to beat the inverse-square law. And it is why the sun lights a whole landscape evenly: moving 100 m closer to something 150,000,000 km away changes nothing.</p>` },
    { type: 'quiz', q: 'A reading lamp is moved from 1 m above a book to 3 m above it. How much light does the page get now?', options: [
      { text: '1/3', why: 'That would be a 1/d law. The light spreads over an area, and area grows as d².' },
      '1/9',
      { text: '1/6', why: 'There is no factor of 2 here: (1/3)² = 1/9.' },
      { text: 'The same, the lamp has the same power', why: 'The power is the same, but it is spread over 9 times the area.' },
    ], answer: 1, explain: 'Inverse square: (1 m / 3 m)² = 1/9. Straight below the lamp cos θ = 1, so nothing else changes.' },

    { type: 'h', text: 'Shadows: ask the light' },
    { type: 'text', html: `<p>Your first image has no shadows because nobody asked whether the light actually <i>reaches</i> the point. Ray tracing makes this question easy, and you already own the tool: <b>send another ray</b>. From the hit point, shoot a [[shadow ray]] towards the light. If it hits anything closer than the light, the point is in shadow and gets nothing from that light.</p>` },
    { type: 'steps', title: 'One pixel, with shadows', items: [
      { title: '1. Camera ray', html: `<p>Shoot a ray through the pixel. It hits the floor at <code>p</code> with normal <code>n</code>.</p>` },
      { title: '2. Shadow ray', html: `<p>Start a new ray at <code>p</code> going towards the light: direction <code>l</code>. For a sun, the light is infinitely far; for a bulb it is <code>d = |pos − p|</code> away.</p>` },
      { title: '3. Anything in between?', html: `<p>Call <code>intersect(scene, p, l)</code>. If it returns a hit with <code>t &lt; d</code>, something blocks the light. A hit <i>beyond</i> the bulb does not count: an object behind the lamp does not shade you.</p>` },
      { title: '4. Shade', html: `<p>Blocked: this light adds nothing. Visible: add the Lambert term. With several lights, do this once per light; each light casts its own shadow.</p>` },
    ] },
    { type: 'widget', title: 'Does the blocker count?', caption: 'A floor point p (green), a ball and a bulb. The shadow ray leaves p towards the bulb. Drag the bulb, the ball and p. Put the bulb below the ball: the ray still hits the ball, but only after it has passed the bulb, so p stays lit.', setup(el, api) {
      const st = { p: 1.3, bulb: [-0.4, 2.7], ball: [0.4, 1.5], r: 0.5 };
      const ro = api.readout(el);
      const geo = (W, H) => { const s = Math.min(W / 7.2, (H - 30) / 3.6); return { s, ox: W / 2, oy: H - 26 }; };
      const toS = (m, p) => [m.ox + p[0] * m.s, m.oy - p[1] * m.s];
      const toW = (m, x, y) => [(x - m.ox) / m.s, (m.oy - y) / m.s];
      const calc = () => {
        const P = [st.p, 0], v = [st.bulb[0] - P[0], st.bulb[1] - P[1]], d = Math.hypot(v[0], v[1]), u = [v[0] / d, v[1] / d];
        const oc = [P[0] - st.ball[0], P[1] - st.ball[1]], b = oc[0] * u[0] + oc[1] * u[1], c = oc[0] * oc[0] + oc[1] * oc[1] - st.r * st.r, q = b * b - c;
        let t = Infinity;
        if (q >= 0) { const s = Math.sqrt(q); if (-b - s > 1e-6) t = -b - s; else if (-b + s > 1e-6) t = -b + s; }
        return { P, u, d, t, blocked: t < d };
      };
      const upd = () => {
        const c = calc();
        const hit = c.t === Infinity ? 'the ray misses the ball' : `the ray hits the ball at t = <b>${f2(c.t)}</b>`;
        const verdict = c.t === Infinity ? 'nothing in the way: <b>lit</b>' : c.blocked ? `${f2(c.t)} &lt; ${f2(c.d)}: the ball is between p and the bulb, <b>in shadow</b>` : `${f2(c.t)} &gt; ${f2(c.d)}: the ball is beyond the bulb, it does not count, <b>lit</b>`;
        ro.innerHTML = `distance from p to the bulb d = <b>${f2(c.d)}</b> · ${hit}<br>${verdict}`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const m = geo(W, H); fig.m = m;
        st.p = Math.max(-3.4, Math.min(3.4, st.p));
        const c = calc();
        api.line(g, [0, m.oy], [W, m.oy], k.ink, 2);
        api.circle(g, toS(m, st.ball), st.r * m.s, k.nrm, null, 2);
        const B = toS(m, st.bulb), P = toS(m, c.P);
        if (c.blocked) {
          const hp = [c.P[0] + c.u[0] * c.t, c.P[1] + c.u[1] * c.t];
          api.line(g, P, toS(m, hp), k.bad, 2.5);
          api.line(g, toS(m, hp), B, k.mute, 1.2, [4, 4]);
          api.circle(g, toS(m, hp), 5, null, k.bad);
        } else {
          api.line(g, P, B, k.ok, 2.5);
          if (c.t !== Infinity) {
            const far = Math.min(c.t + 0.6, 12);
            api.line(g, B, toS(m, [c.P[0] + c.u[0] * far, c.P[1] + c.u[1] * far]), k.mute, 1.2, [4, 4]);
            api.circle(g, toS(m, [c.P[0] + c.u[0] * c.t, c.P[1] + c.u[1] * c.t]), 5, k.mute, null, 1.5);
          }
        }
        api.circle(g, B, 11, null, '#f5b301');
        api.knob(g, B, '#f5b301');
        api.text(g, 'bulb', B[0] + 16, B[1] - 12, k.ink, 'left', 12);
        api.knob(g, toS(m, st.ball), k.nrm);
        api.knob(g, P, k.ok);
        api.text(g, 'p', P[0], P[1] + 14, k.ok, 'center', 12, 700);
      }, { height: 300 });
      api.drag(f, () => {
        const m = f.m; if (!m) return [];
        return [
          { x: toS(m, [st.p, 0])[0], y: m.oy, set: (x) => { st.p = toW(m, x, 0)[0]; upd(); } },
          { x: toS(m, st.bulb)[0], y: toS(m, st.bulb)[1], set: (x, y) => { const w = toW(m, x, y); st.bulb = [Math.max(-3.4, Math.min(3.4, w[0])), Math.max(0.2, Math.min(3.4, w[1]))]; upd(); } },
          { x: toS(m, st.ball)[0], y: toS(m, st.ball)[1], set: (x, y) => { const w = toW(m, x, y); st.ball = [Math.max(-3, Math.min(3, w[0])), Math.max(st.r + 0.05, Math.min(3, w[1]))]; upd(); } },
        ];
      });
      upd();
    } },
    { type: 'text', html: `<figure class="tfig" data-fig="acne-start"><svg viewBox="0 33 214 112" role="img" aria-label="A floor seen edge-on: the stored hit point sits just below the floor line, and its shadow ray towards the sun crosses the floor at once and is blocked.">
<rect x="10" y="95" width="194" height="40" fill="var(--ink)" fill-opacity=".06"/>
<line x1="10" y1="95" x2="204" y2="95" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="97.1" y1="95" x2="150.1" y2="57.9" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 4"/>
<line x1="60" y1="121" x2="97.1" y2="95" stroke="var(--bad)" stroke-width="2"/>
<path d="M91.1 89L103.1 101M91.1 101L103.1 89" stroke="var(--bad)" stroke-width="2"/>
<circle cx="158.3" cy="52.2" r="9" fill="var(--ray)" fill-opacity=".25" stroke="var(--ray)" stroke-width="1.5"/>
<circle cx="60" cy="95" r="4.5" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.5"/>
<circle cx="60" cy="121" r="4.5" fill="var(--ink)"/>
<text class="halo" x="51" y="88" text-anchor="end">p</text>
<text class="halo strong" x="51" y="125" text-anchor="end">p′</text>
</svg><figcaption>The floor seen edge-on. p is the exact hit; p′ is the point the computer stores, a hair below the floor (the gap is hugely exaggerated). The shadow ray from p′ towards the sun hits the floor at once (red cross), so the point counts as shadowed.</figcaption></figure>
<p>One detail is still missing: where exactly the shadow ray starts. At <code>p</code>, you would think. But you met this trap in <a href="?lesson=sphere">lesson 5</a> (“Why 1e-4 and not 0”): computers store numbers with limited precision. On a GPU a position is usually a [[float32]], which keeps about 7 significant digits: near 400 the closest representable numbers are 0.00003 apart. So the computed hit point is almost never exactly <i>on</i> the surface: half the time it lands a hair <i>under</i> it. The shadow ray then starts inside the surface, immediately hits it, and the point declares itself in <span class="nw">shadow (see <button type="button" class="figref" data-fig="acne-start">the figure</button>).</span> The result is the speckled mess that lesson 5 called [[shadow acne]].</p>
<p>Lesson 5’s cure was an [[epsilon]]: ignore hits closer than <code>t = 1e-4</code>. Our hit functions still do that. Shadow rays get a second cure on top, because the first one leaks when a ray leaves at a shallow angle: start the ray a small step ε <i>off</i> the surface, along the normal. Try both below.</p>` },
    { type: 'widget', title: 'Shadow acne, live', caption: 'A sphere on a floor in a big world (coordinates in the hundreds, like a game level). The widget imitates 32-bit rounding by nudging every hit point by a tiny pseudo-random amount, up to half the float spacing (±0.000015). Slide ε from 0 upwards. Too small: acne. Too large: the shadow detaches near the contact point. Then set ε back to 0 and tick the box (lesson 5’s cure): the floor comes out clean, and the readout still counts about 0.1% wrong points, on the ball where the light only grazes it.', setup(el, api) {
      const V = api.v;
      const RW = 192, RH = 108, ULP = 3.05e-5;
      const epsList = [0, 1e-6, 1e-5, 2e-5, 1e-4, 1e-3, 0.01, 0.05, 0.12, 0.25];
      const st = { k: 0, tmin: false };
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const octx = off.getContext('2d');
      const camPos = [0, 1.25, 3.1], look = [0.15, 0.35, 0];
      const fw = V.normalize(V.sub(look, camPos)), rt = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(rt, fw), th = Math.tan(24 * Math.PI / 180);
      const S = { c: [0, 0.5, 0], r: 0.5 };
      const Ld = V.normalize([-0.85, 0.55, 0.25]);
      const hash = i => { const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s) - 0.5; };
      const hitS = (o, d, tmin) => {
        const oc = V.sub(o, S.c), b = V.dot(oc, d), c = V.dot(oc, oc) - S.r * S.r, q = b * b - c;
        if (q < 0) return Infinity;
        const s = Math.sqrt(q);
        if (-b - s > tmin) return -b - s;
        if (-b + s > tmin) return -b + s;
        return Infinity;
      };
      const hitF = (o, d, tmin) => { if (Math.abs(d[1]) < 1e-12) return Infinity; const t = -o[1] / d[1]; return t > tmin ? t : Infinity; };
      const prims = [];
      for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
        const u = (2 * (x + 0.5) / RW - 1) * th * RW / RH, v = (1 - 2 * (y + 0.5) / RH) * th;
        const d = V.normalize(V.add(fw, V.add(V.mul(rt, u), V.mul(up, v))));
        const ts = hitS(camPos, d, 1e-9), tf = hitF(camPos, d, 1e-9);
        if (ts === Infinity && tf === Infinity) { prims.push(null); continue; }
        const onS = ts < tf, t = Math.min(ts, tf), p = V.add(camPos, V.mul(d, t));
        const n = onS ? V.normalize(V.sub(p, S.c)) : [0, 1, 0];
        const ref = V.add(p, V.mul(n, 1e-7));
        const cos = Math.max(0, V.dot(n, Ld));
        const lit = cos > 0 && Math.min(hitS(ref, Ld, 0), hitF(ref, Ld, 0)) === Infinity;
        prims.push({ p, n, onS, cos, lit, i: (y * RW + x) * 3 });
      }
      let stats = { bad: 0, leak: 0, n: 0 };
      const paint = () => {
        const eps = epsList[st.k], tmin = st.tmin ? 1e-4 : 0;
        const img = octx.createImageData(RW, RH);
        stats = { bad: 0, leak: 0, n: 0 };
        prims.forEach((q, j) => {
          let col;
          if (!q) col = [0.45, 0.6, 0.9];
          else {
            const pn = [q.p[0] + ULP * hash(q.i), q.p[1] + ULP * hash(q.i + 1), q.p[2] + ULP * hash(q.i + 2)];
            const o = V.add(pn, V.mul(q.n, eps));
            const lit = q.cos > 0 && Math.min(hitS(o, Ld, tmin), hitF(o, Ld, tmin)) === Infinity;
            stats.n++;
            if (q.lit && !lit) stats.bad++;
            if (!q.lit && lit) stats.leak++;
            const alb = q.onS ? [0.85, 0.45, 0.15] : [0.62, 0.62, 0.62];
            const e = (lit ? q.cos : 0) * 1.1 + 0.07;
            col = alb.map(a => a * e);
          }
          const s = V.toSRGB(col), i = j * 4;
          img.data[i] = s[0] * 255; img.data[i + 1] = s[1] * 255; img.data[i + 2] = s[2] * 255; img.data[i + 3] = 255;
        });
        octx.putImageData(img, 0, 0);
      };
      const ctl = api.controls(el);
      ctl.slider({ label: 'offset ε along the normal', min: 0, max: epsList.length - 1, step: 1, value: 0, format: v => { const e = epsList[Math.round(v)]; return e === 0 ? '0' : e < 1e-3 ? e.toExponential(0) : String(e); }, onInput: v => { st.k = Math.round(v); paint(); f.redraw(); upd(); } });
      ctl.check({ label: 'also ignore hits closer than t = 0.0001', value: false, onChange: v => { st.tmin = v; paint(); f.redraw(); upd(); } });
      const ro = api.readout(el);
      const upd = () => {
        const e = epsList[st.k];
        const pct = x => (100 * x / Math.max(1, stats.n)).toFixed(1) + '%';
        const wrong = stats.bad + stats.leak > stats.n * 0.002;
        const verdict = !wrong ? 'clean' : e < 1e-3 ? 'acne: shadow rays hit their own surface' : 'ε too big: rays start past nearby blockers, the shadow shifts away from the contact';
        ro.innerHTML = `ε = <b>${e}</b> · float spacing near 400 ≈ 0.00003 · wrongly shadowed: <b>${pct(stats.bad)}</b> · wrongly lit: <b>${pct(stats.leak)}</b> · <b>${verdict}</b>`;
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const s = Math.min(W / RW, H / RH), w = RW * s, h = RH * s;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, (W - w) / 2, (H - h) / 2, w, h);
      }, { height: 300 });
      paint(); upd();
    } },
    { type: 'text', html: `<p>So the shadow ray does not start at <code>p</code> itself but at <code>p</code> nudged a tiny distance ε along the normal. Put together with the "closer than the light" rule from the previous widget, the whole shadow test is one line:</p>` },
    { type: 'math', formula: `visible = no hit on the ray  <span class="hb">p + ε·n</span> + t·l   with  0 &lt; t &lt; d`, legend: [
      ['p', 'the surface point we are shading'],
      ['n', 'its [[surface normal]] (pointing to the side the ray came from)'],
      ['ε', 'the Greek letter epsilon: a tiny [[epsilon]], here the length of the step off the surface, e.g. 0.001 for a scene measured in metres'],
      ['l', 'unit direction towards the light'],
      ['t', 'distance along the shadow ray, as for every ray'],
      ['d', 'distance to the light (∞, infinity, for a sun)'],
    ], caption: 'The shadow test. Note the start point: not p itself, but p nudged off the surface.' },
    { type: 'callout', kind: 'warn', title: 'Shadow acne: the most famous bug in rendering', html: `<p>If your floor looks like it has measles, or has moiré stripes, your shadow rays are hitting their own surface. Fixes, usually combined:</p>
<ul><li><b>Offset the origin</b> along the normal: <code>add(p, mul(n, EPS))</code>.</li>
<li><b>Ignore very close hits</b>: our <code>hitSphere</code> already returns only <code>t &gt; 1e-4</code>, which is one reason lesson 5 chose that number. Watch out at grazing angles: a ray leaving almost parallel to the surface can travel a long way before it "exits" the rounding error.</li></ul>
<p>Pick ε relative to the size of your scene: 0.001 for a room measured in metres. Too big, and contact shadows detach (the slang is "Peter-Panning", after the boy who lost his shadow).</p>` },
    { type: 'code', id: 'shadows', title: 'Cast shadows', canvas: [320, 180],
      task: `<p>Write <code>inShadow(scene, p, n, toLight, maxDist)</code>. It returns <code>true</code> if something blocks the way from <code>p</code> towards the light, and <code>false</code> otherwise.</p>
<ul><li>Start the shadow ray at <code>p + n · EPS</code> with <code>EPS = 0.001</code>, direction <code>toLight</code>.</li>
<li>Use <code>intersect(scene, origin, toLight)</code>. It returns <code>null</code> on a miss, or a hit with a distance <code>t</code>.</li>
<li>Only hits with <code>t &lt; maxDist</code> count (for the sun <code>maxDist</code> is <code>Infinity</code>).</li></ul>
<p>The render code already uses it: shadowed points get black. Run and watch the shadows appear.</p>`,
      prelude: P7_BASE + P7_LAMBERT,
      starter: `var EPS = 1e-3;

// true if something blocks the light, seen from point p (normal n)
function inShadow(scene, p, n, toLight, maxDist) {
  // TODO 1: origin = p moved a tiny bit along n
  // TODO 2: hit = intersect(scene, origin, toLight)
  // TODO 3: blocked if there is a hit and hit.t < maxDist
  return false;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (inShadow(scene, hit.p, hit.n, sun.dir, Infinity)) return [0, 0, 0];
  return lambert(hit, sun);
}, { gamma: true });`,
      solution: `var EPS = 1e-3;

function inShadow(scene, p, n, toLight, maxDist) {
  // step off the surface so rounding errors cannot make us hit it
  var origin = add(p, mul(n, EPS));
  var hit = intersect(scene, origin, toLight);
  // something in between, and closer than the light itself
  return hit !== null && hit.t < maxDist;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  if (inShadow(scene, hit.p, hit.n, sun.dir, Infinity)) return [0, 0, 0];
  return lambert(hit, sun);
}, { gamma: true });`,
      hints: [
        'The origin is <code>add(p, mul(n, EPS))</code>.',
        '<code>var hit = intersect(scene, origin, toLight);</code> then think: what if <code>hit</code> is <code>null</code>?',
        '<code>return hit !== null &amp;&amp; hit.t &lt; maxDist;</code>',
      ],
      slots: [
        { find: `  // TODO 1: origin = p moved a tiny bit along n`, options: ['var origin = add(p, mul(n, EPS));', 'var origin = sub(p, mul(n, EPS));', 'var origin = add(n, mul(p, EPS));', 'var origin = add(p, mul(n, EPS * EPS));'] },
        { find: `  // TODO 2: hit = intersect(scene, origin, toLight)`, options: ['var hit = intersect(scene, origin, toLight);', 'var hit = intersect(scene, p, toLight);', 'var hit = intersect(scene, toLight, origin);', 'var hit = intersect(scene, origin, mul(toLight, -1));'] },
        { find: `  // TODO 3: blocked if there is a hit and hit.t < maxDist
  return false;`, options: ['return hit !== null && hit.t < maxDist;', 'return hit !== null;', 'return hit !== null && hit.t > maxDist;', 'return hit === null || hit.t < maxDist;'] },
      ],
      check: `const __sc = { objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [1, 1, 1] } },
  { type: 'sphere', center: [0, 2, 0], radius: 1, material: { color: [1, 1, 1] } } ] };
expect(inShadow(__sc, [0, 0, 0], [0, 1, 0], [0, 1, 0], Infinity) === true, 'A floor point right under a sphere, with the sun overhead, is in shadow');
expect(inShadow(__sc, [3, 0, 0], [0, 1, 0], [0, 1, 0], Infinity) === false, 'A floor point 3 units to the side sees the sun: not in shadow');
expect(inShadow(__sc, [0, 3, 0], [0, 1, 0], [0, 1, 0], Infinity) === false, 'The top of the sphere sees the sun overhead: not in shadow');
expect(inShadow(__sc, [0, 0, 0], [0, 1, 0], [0, 1, 0], 0.5) === false, 'A bulb only 0.5 above the floor is below the sphere: the sphere (1 unit up) is beyond the light, so it must not count');
expect(inShadow(__sc, [3, -0.0005, 0], [0, 1, 0], [0, 1, 0], Infinity) === false, 'A point that rounding left 0.0005 under the floor must still be lit: start the shadow ray at p + n · EPS');`,
    },
    { type: 'quiz', q: 'Your floor is covered with random dark speckles, but only where it should be lit. What is the most likely cause?', options: [
      { text: 'The light is too weak', why: 'A weak light makes everything uniformly darker, not speckled.' },
      'Shadow rays start slightly inside the floor and hit the floor itself',
      { text: 'The normals are not normalized', why: 'That changes brightness smoothly (cos θ is scaled), it does not create random dots.' },
      { text: 'Too many objects in the scene', why: 'More objects make rendering slower, not speckled.' },
    ], answer: 1, explain: 'That is shadow acne. Rounding puts about half the hit points a hair under the surface; their shadow rays hit the surface they started on. Offset the origin by ε along the normal.' },

    { type: 'h', text: 'Black shadows and the sky fake' },
    { type: 'text', html: `<p>Your shadows are pitch black. Real shadows almost never are: look at the shadow of a tree on a sunny day, and you can still see grass in it. Where does that light come from? Not from the sun directly; the sun is blocked. It comes from <b>the blue sky</b> (a giant dim light covering half of all directions) and from light that <b>bounced off other things</b>: the ground, walls, the tree itself.</p>
<p>Computing that properly means following light through many bounces. That is exactly what [[path tracing]] does, and it is where this course is heading. For now we use a classic shortcut: add a constant [[ambient light]] everywhere, a dim bluish glow that ignores geometry completely.</p>
<p>With several lights and the ambient glow, how do they combine? Try it: switch lights on and off, change the ambient, and drag the probe over the ball.</p>` },
    { type: 'widget', title: 'Lights add up', caption: 'A grey ball (albedo 0.8) under three lights and an ambient glow. Untick a light to block it, as a shadow would. Drag the green probe: the readout lists what each light gives at that point, and the sum.', setup(el, api) {
      const V = api.v;
      const L = [
        { name: 'warm light, left', d: V.normalize([-0.8, 0.45, 0.45]), E: [1, 0.55, 0.25] },
        { name: 'blue light, right', d: V.normalize([0.85, 0.15, 0.45]), E: [0.2, 0.4, 1] },
        { name: 'dim white light, above', d: V.normalize([0, 1, 0.35]), E: [0.4, 0.4, 0.4] },
      ];
      const alb = [0.8, 0.8, 0.8];
      const st = { on: [true, true, true], a: 0.1, q: [0.2, 0.25] };
      const amb = () => [st.a, st.a * 1.2, st.a * 1.7];
      const RS = 120;
      const off = document.createElement('canvas'); off.width = RS; off.height = RS;
      const octx = off.getContext('2d');
      const shade = n => {
        let tot = amb();
        L.forEach((l, i) => { if (st.on[i]) tot = V.add(tot, V.mul(l.E, Math.max(0, V.dot(n, l.d)))); });
        return tot;
      };
      const paint = () => {
        const img = octx.createImageData(RS, RS);
        for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
          const u = (x + 0.5) / RS * 2 - 1, v = 1 - (y + 0.5) / RS * 2, r2 = u * u + v * v, i = (y * RS + x) * 4;
          if (r2 > 1) { img.data[i + 3] = 0; continue; }
          const s = V.toSRGB(V.mul(alb, shade([u, v, Math.sqrt(1 - r2)])));
          img.data[i] = s[0] * 255; img.data[i + 1] = s[1] * 255; img.data[i + 2] = s[2] * 255; img.data[i + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      };
      const ctl = api.controls(el);
      L.forEach((l, i) => ctl.check({ label: l.name, value: true, onChange: v => { st.on[i] = v; paint(); f.redraw(); upd(); } }));
      ctl.slider({ label: 'ambient', min: 0, max: 0.3, step: 0.01, value: st.a, format: v => (+v).toFixed(2), onInput: v => { st.a = v; paint(); f.redraw(); upd(); } });
      const ro = api.readout(el);
      const fc = c => '[' + c.map(f2).join(', ') + ']';
      const upd = () => {
        const u = st.q[0], v = st.q[1], n = [u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))];
        const rows = L.map((l, i) => {
          const c = Math.max(0, V.dot(n, l.d)), vis = st.on[i] ? 1 : 0;
          return `${l.name}: visible ${vis} · E ${fc(l.E)} · cos ${f2(c)} = <b>${fc(V.mul(l.E, vis * c))}</b>`;
        });
        rows.push(`ambient: <b>${fc(amb())}</b>`);
        const tot = shade(n);
        rows.push(`sum = <b>${fc(tot)}</b> · times albedo ${fc(alb)} = colour <b>${fc(V.mul(alb, tot))}</b>`);
        ro.innerHTML = rows.join('<br>');
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const bs = Math.min(H - 16, W - 16), bx = (W - bs) / 2, by = (H - bs) / 2;
        fig.b = { bx, by, bs };
        g.imageSmoothingEnabled = true;
        g.drawImage(off, bx, by, bs, bs);
        api.knob(g, [bx + (st.q[0] + 1) / 2 * bs, by + (1 - st.q[1]) / 2 * bs], k.ok);
      }, { height: 260 });
      api.drag(f, () => {
        const b = f.b; if (!b) return [];
        return [{ x: b.bx + (st.q[0] + 1) / 2 * b.bs, y: b.by + (1 - st.q[1]) / 2 * b.bs, set: (x, y) => {
          let u = (x - b.bx) / b.bs * 2 - 1, v = 1 - (y - b.by) / b.bs * 2;
          const r = Math.hypot(u, v);
          if (r > 0.97) { u *= 0.97 / r; v *= 0.97 / r; }
          st.q = [u, v]; upd();
        } }];
      });
      paint(); upd();
    } },
    { type: 'text', html: `<p>Each light's contribution is computed on its own, and then they are simply added. A blocked light adds nothing. The ambient term is added everywhere, whatever the normal. In a formula, "add up over all lights" is written with Σ (the Greek capital sigma, "sum"):</p>` },
    { type: 'math', formula: `colour = albedo ⊙ ( <span class="hv">A</span> + Σ<sub>lights</sub> visible<sub>i</sub> · E<sub>i</sub> · max(0, n · l<sub>i</sub>) )`, legend: [
      ['A', 'the ambient term: a constant colour, e.g. [0.1, 0.12, 0.17] (dim, slightly blue like sky light)'],
      ['Σ<sub>lights</sub>', 'add up what follows, once for every light. In code it is the <code>for</code> loop over <code>lights</code>'],
      ['i', 'the small i numbers the lights: light 1, light 2, …'],
      ['visible<sub>i</sub>', '1 if the [[shadow ray]] to light i is free, 0 if blocked'],
      ['E<sub>i</sub>', 'light i at this point: <code>color</code> for a sun, <code>power / d²</code> for a bulb'],
      ['l<sub>i</sub>', 'unit direction to light i'],
    ], caption: 'Light adds up: two lights shining on a point give the sum of what each gives alone. That is why we can treat them one at a time.' },
    { type: 'callout', kind: 'warn', title: 'Ambient is a lie (a useful one)', html: `<p>Ambient light has no direction, so it cannot shade: a sphere lit only by ambient looks like a flat disc. It ignores occlusion: the inside of a cupboard gets as much as an open field. It ignores colour bleeding: a white wall next to a red carpet does not turn pinkish. Games spent decades patching this (ambient occlusion, light maps, light probes). When your renderer becomes a path tracer, you will delete this line and let the light bounce for real, and all three effects will appear on their own.</p>` },
    { type: 'code', id: 'lights', title: 'Several coloured lights', canvas: [320, 180],
      task: `<p>Now the scene has a list <code>lights</code> with a dim sun <code>{ dir, color }</code> and two coloured bulbs <code>{ pos, power }</code>, and <code>scene.ambient</code>. Your <code>inShadow</code> from before is in the read-only code.</p>
<p>Finish <code>illuminate(scene, hit, lights)</code>. The sun branch is done. For a bulb compute: the vector to the bulb <code>v = pos − p</code>, the distance <code>dist = length(v)</code>, the unit direction <code>toL = v / dist</code> and the light <code>E = power / dist²</code>. Then add <code>scene.ambient</code> to the total before multiplying by the albedo. You should see warm and cold coloured shadows, each light casting its own.</p>`,
      prelude: P7_BASE + P7_LAMBERT + P7_SHADOW + P7_PARTY,
      starter: `function illuminate(scene, hit, lights) {
  var albedo = hit.obj.material.color;
  var total = [0, 0, 0];
  for (var i = 0; i < lights.length; i++) {
    var light = lights[i];
    var toL, dist, E;
    if (light.dir) {
      // a sun: same direction everywhere, nothing lies beyond it
      toL = light.dir; dist = Infinity; E = light.color;
    } else {
      // TODO 1: a bulb at light.pos with strength light.power
      //         toL = unit vector towards the bulb, dist = distance, E = power / dist²
      continue;
    }
    var cosine = Math.max(0, dot(hit.n, toL));
    if (cosine > 0 && !inShadow(scene, hit.p, hit.n, toL, dist)) total = add(total, mul(E, cosine));
  }
  // TODO 2: add the ambient light scene.ambient to total
  return mul(albedo, total);
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  return illuminate(scene, hit, lights);
}, { gamma: true });`,
      solution: `function illuminate(scene, hit, lights) {
  var albedo = hit.obj.material.color;
  var total = [0, 0, 0];
  for (var i = 0; i < lights.length; i++) {
    var light = lights[i];
    var toL, dist, E;
    if (light.dir) {
      toL = light.dir; dist = Infinity; E = light.color;
    } else {
      var v = sub(light.pos, hit.p);
      dist = length(v);
      toL = div(v, dist);
      E = div(light.power, dist * dist);   // inverse-square law
    }
    var cosine = Math.max(0, dot(hit.n, toL));
    if (cosine > 0 && !inShadow(scene, hit.p, hit.n, toL, dist)) total = add(total, mul(E, cosine));
  }
  total = add(total, scene.ambient);       // the sky / bounce-light fake
  return mul(albedo, total);
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  return illuminate(scene, hit, lights);
}, { gamma: true });`,
      hints: [
        '<code>var v = sub(light.pos, hit.p); dist = length(v); toL = div(v, dist);</code> and remove the <code>continue</code>.',
        '<code>E = div(light.power, dist * dist);</code> divides each channel of the power by d².',
        'Before the <code>return</code>: <code>total = add(total, scene.ambient);</code>',
      ],
      slots: [
        { find: `      // TODO 1: a bulb at light.pos with strength light.power
      //         toL = unit vector towards the bulb, dist = distance, E = power / dist²
      continue;`, options: [
          'var v = sub(light.pos, hit.p);\ndist = length(v);\ntoL = div(v, dist);\nE = div(light.power, dist * dist);',
          'var v = sub(hit.p, light.pos);\ndist = length(v);\ntoL = div(v, dist);\nE = div(light.power, dist * dist);',
          'var v = sub(light.pos, hit.p);\ndist = length(v);\ntoL = div(v, dist);\nE = div(light.power, dist);',
          'var v = sub(light.pos, hit.p);\ndist = length(v);\ntoL = v;\nE = div(light.power, dist * dist);',
        ] },
        { find: `  // TODO 2: add the ambient light scene.ambient to total`, options: ['total = add(total, scene.ambient);', 'total = mul(total, scene.ambient);', 'total = add(total, mul(scene.ambient, albedo));', 'total = add(total, mul(scene.ambient, cosine));'] },
      ],
      check: `const __sc = { ambient: [0, 0, 0], objects: [
  { type: 'plane', point: [0, 0, 0], normal: [0, 1, 0], material: { color: [1, 1, 1] } },
  { type: 'sphere', center: [5, 1, 0], radius: 1, material: { color: [1, 1, 1] } } ] };
const __hit = { t: 1, p: [0, 0, 0], n: [0, 1, 0], obj: { material: { color: [1, 1, 1] } } };
expect(near(illuminate(__sc, __hit, [{ pos: [0, 2, 0], power: [4, 4, 4] }]), [1, 1, 1]), 'A bulb of power 4 at height 2 right above: 4 / 2² = 1');
expect(near(illuminate(__sc, __hit, [{ pos: [0, 4, 0], power: [4, 4, 4] }]), [0.25, 0.25, 0.25]), 'Twice as high: a quarter of the light (inverse-square law)');
expect(near(illuminate(__sc, __hit, [{ pos: [2, 2, 0], power: [4, 4, 4] }]), [0.35355, 0.35355, 0.35355]), 'Bulb at (2, 2, 0): d² = 8 and cos θ = 2/√8, so E = 4 / 8 · 0.707 = 0.354');
expect(near(illuminate(__sc, __hit, [{ pos: [0, 2, 0], power: [4, 0, 0] }, { pos: [0, 2, 0], power: [0, 0, 4] }]), [1, 0, 1]), 'A red bulb plus a blue bulb add up to magenta');
expect(near(illuminate(__sc, __hit, [{ pos: [10, 1, 0], power: [100, 100, 100] }]), [0, 0, 0]), 'A bulb behind the sphere at (5, 1, 0) is blocked: shadow');
expect(near(illuminate({ ambient: [0.1, 0.2, 0.3], objects: __sc.objects }, { t: 1, p: [0, 0, 0], n: [0, 1, 0], obj: { material: { color: [0.5, 0.5, 0.5] } } }, []), [0.05, 0.1, 0.15]), 'With no lights, an albedo-0.5 surface shows half the ambient light');`,
    },
    { type: 'callout', kind: 'try', title: 'Experiments', html: `<p>Set <code>scene.ambient = [0, 0, 0];</code> at the end of your code: harsh, theatrical. Move the warm bulb close to the red sphere, e.g. <code>lights[1].pos = [-1.6, 0.6, 1.2];</code>, and watch the inverse-square hot spot. Add a fourth light: <code>lights.push({ pos: [0, 3, -2], power: [3, 3, 3] });</code>.</p>` },

    { type: 'h', text: 'Highlights: Blinn–Phong' },
    { type: 'text', html: `<p>Everything so far is [[diffuse]]: matte, the same from every viewpoint. Shiny things (plastic, varnish, a wet apple) also show a bright [[specular]] highlight: a blurry reflection of the light source itself. It sits near the <i>mirror direction</i> and slides around when you move your head.</p>
<p>When does a point of the surface flash with a highlight? When it is turned exactly like a mirror that bounces the light into your eye. A mirror bounces light into the eye when its normal points exactly halfway between the direction to the light and the direction to the eye. Drag the light and the eye below and watch that halfway arrow.</p>` },
    { type: 'widget', title: 'Halfway between light and eye', caption: 'Drag the yellow light and the blue eye around the surface point. The violet arrow h points halfway between them. When h lines up with the normal n, the surface sits like a mirror between light and eye: full highlight. The graph on the right shows how fast the highlight fades as h tilts away from n, for the shininess you pick.', setup(el, api) {
      const st = { aL: -45, aV: 30, s: 20 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'shininess s', min: 0, max: 3, step: 0.01, value: Math.log10(st.s), format: v => String(Math.round(Math.pow(10, v))), onInput: v => { st.s = Math.pow(10, v); f.redraw(); upd(); } });
      const ro = api.readout(el);
      const dir = a => [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)];
      const calc = () => {
        const L = dir(st.aL), V = dir(st.aV), sum = [L[0] + V[0], L[1] + V[1]], len = Math.hypot(sum[0], sum[1]) || 1;
        const h = [sum[0] / len, sum[1] / len], nh = Math.max(0, h[1]);
        return { L, V, sum, len, h, nh, ang: Math.acos(Math.min(1, nh)) * 180 / Math.PI, sp: Math.pow(nh, st.s) };
      };
      const v2 = v => `(${f2(v[0])}, ${f2(v[1])})`;
      const upd = () => {
        const c = calc();
        ro.innerHTML = `to the light l = ${v2(c.L)} · to the eye v = ${v2(c.V)} · l + v = ${v2(c.sum)}, length ${f3(c.len)} · h = (l + v) / ${f3(c.len)} = <b>${v2(c.h)}</b><br>` +
          `n = (0, 1), so n · h = <b>${f3(c.nh)}</b>: h is <b>${c.ang.toFixed(1)}°</b> away from n · highlight (n · h)<sup>s</sup> = ${f3(c.nh)}<sup>${Math.round(st.s)}</sup> = <b>${f3(c.sp)}</b>`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const lw = W * 0.6, C = [lw * 0.5, H * 0.85], R = Math.min(lw * 0.44, H * 0.72);
        fig.C = C; fig.R = R;
        const c = calc();
        const P = (v, s) => [C[0] + v[0] * R * s, C[1] - v[1] * R * s];
        api.line(g, [C[0] - R * 1.05, C[1]], [C[0] + R * 1.05, C[1]], k.mute, 3);
        api.arrow(g, C, P([0, 1], 0.55), k.nrm, 2.5);
        api.text(g, 'n', ...P([0.08, 0.6], 1), k.nrm, 'center', 13, 700);
        api.arrow(g, C, P(c.L, 0.95), '#f5b301', 2);
        api.arrow(g, C, P(c.V, 0.95), k.nrm, 2);
        api.arrow(g, C, P(c.h, 0.8), k.vio, 3);
        api.text(g, 'h', ...P(c.h, 0.9), k.vio, 'center', 14, 700);
        api.knob(g, P(c.L, 1), '#f5b301');
        api.text(g, 'light', P(c.L, 1)[0], P(c.L, 1)[1] - 16, k.ink, 'center', 12);
        api.knob(g, P(c.V, 1), k.nrm);
        api.text(g, 'eye', P(c.V, 1)[0], P(c.V, 1)[1] - 16, k.ink, 'center', 12);
        const gx0 = lw + 24, gx1 = W - 12, gy0 = 26, gy1 = H - 30;
        if (gx1 - gx0 > 60) {
          api.line(g, [gx0, gy1], [gx1, gy1], k.line, 1); api.line(g, [gx0, gy0], [gx0, gy1], k.line, 1);
          g.strokeStyle = k.ray; g.lineWidth = 2; g.beginPath();
          for (let i = 0; i <= 90; i++) { const x = gx0 + i / 90 * (gx1 - gx0), y = gy1 - Math.pow(Math.cos(i * Math.PI / 180), st.s) * (gy1 - gy0); i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke();
          api.circle(g, [gx0 + Math.min(90, c.ang) / 90 * (gx1 - gx0), gy1 - c.sp * (gy1 - gy0)], 5, null, k.vio);
          api.text(g, 'highlight', gx0 + 4, gy0 - 12, k.mute, 'left', 11);
          api.text(g, '0°', gx0, gy1 + 14, k.mute, 'center', 11);
          api.text(g, '90°', gx1, gy1 + 14, k.mute, 'center', 11);
          api.text(g, 'angle n to h', (gx0 + gx1) / 2, gy1 + 14, k.mute, 'center', 11);
        }
      }, { height: 280 });
      const setA = (key) => (x, y) => { const a = Math.atan2(x - f.C[0], f.C[1] - y) * 180 / Math.PI; st[key] = Math.max(-85, Math.min(85, a)); upd(); };
      api.drag(f, () => f.C ? [
        { x: f.C[0] + Math.sin(st.aL * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.aL * Math.PI / 180) * f.R, set: setA('aL') },
        { x: f.C[0] + Math.sin(st.aV * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.aV * Math.PI / 180) * f.R, set: setA('aV') },
      ] : []);
      upd();
    } },
    { type: 'text', html: `<p>That halfway arrow is called the <b>half vector</b> h. Call the unit direction to the light l and the unit direction to the eye v. Adding the two gives an arrow that points between them (they are equally long, so exactly halfway); dividing by its length makes it a unit vector again. The highlight is (n · h) raised to a power s called the <i>shininess</i>: a big s makes the highlight fade fast as h tilts away from n, so the highlight is small and sharp.</p>
<p>This recipe was invented in the 1970s, long before renderers simulated physics, by Bui Tuong Phong and then Jim Blinn. It is cheap and looks right:</p>` },
    { type: 'math', formula: `h = normalize(l + v)
specular = k<sub>s</sub> · E · <span class="hl">max(0, n · h)<sup>s</sup></span>`, legend: [
      ['l', 'unit direction to the light'],
      ['v', 'unit direction to the eye: the camera ray’s direction, flipped (<code>mul(ray.d, -1)</code>)'],
      ['h', 'the half vector, halfway between l and v'],
      ['s', 'shininess: about 5 for rubber, 50 for plastic, 500+ for polished, nearly mirror-like surfaces'],
      ['k<sub>s</sub>', 'specular strength, 0 to 1'],
      ['E', 'the light reaching the point (as in the diffuse term)'],
    ], caption: 'The Blinn–Phong highlight, added on top of the Lambert term. Raising a cosine to a power s makes it narrow: cos¹⁰⁰ is tiny unless the angle is tiny.' },
    { type: 'widget', title: 'Shininess', caption: 'Left: how strong the highlight is when you look from each direction (the lobe), with the light fixed; drag the knob to move the light. The dashed half-circle is the diffuse part: the same from every direction. Right: a ball with diffuse plus Blinn–Phong.', setup(el, api) {
      const V = api.v;
      const st = { s: 40, ks: 0.5, aL: -40 };
      const RS = 120;
      const off = document.createElement('canvas'); off.width = RS; off.height = RS;
      const octx = off.getContext('2d');
      const L3 = V.normalize([-0.5, 0.55, 0.67]);
      const paint = () => {
        const img = octx.createImageData(RS, RS);
        const hv = V.normalize(V.add(L3, [0, 0, 1]));
        for (let y = 0; y < RS; y++) for (let x = 0; x < RS; x++) {
          const u = (x + 0.5) / RS * 2 - 1, v = 1 - (y + 0.5) / RS * 2, r2 = u * u + v * v, i = (y * RS + x) * 4;
          if (r2 > 1) { img.data[i + 3] = 0; continue; }
          const n = [u, v, Math.sqrt(1 - r2)];
          const c = Math.max(0, V.dot(n, L3));
          const sp = c > 0 ? st.ks * Math.pow(Math.max(0, V.dot(n, hv)), st.s) : 0;
          const s = V.toSRGB([0.75 * c * 0.8 + sp + 0.03, 0.12 * c * 0.8 + sp + 0.01, 0.1 * c * 0.8 + sp + 0.01]);
          img.data[i] = s[0] * 255; img.data[i + 1] = s[1] * 255; img.data[i + 2] = s[2] * 255; img.data[i + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      };
      const ctl = api.controls(el);
      ctl.slider({ label: 'shininess s', min: 0, max: 3, step: 0.01, value: Math.log10(st.s), format: v => Math.round(Math.pow(10, v)), onInput: v => { st.s = Math.pow(10, v); paint(); f.redraw(); upd(); } });
      ctl.slider({ label: 'strength k<sub>s</sub>', min: 0, max: 1, step: 0.01, value: st.ks, onInput: v => { st.ks = v; paint(); f.redraw(); upd(); } });
      const ro = api.readout(el);
      const upd = () => {
        const a = Math.acos(Math.pow(0.5, 1 / st.s)) * 180 / Math.PI;
        ro.innerHTML = `s = <b>${Math.round(st.s)}</b> · n·h must be above <b>${f3(Math.pow(0.5, 1 / st.s))}</b> for half brightness, i.e. h within <b>${a.toFixed(1)}°</b> of n · the highlight seen from the eye spans about <b>±${(2 * a).toFixed(1)}°</b> of viewing angle`;
      };
      const f = api.fig(el, (g, W, H) => {
        const k = sh(api);
        g.clearRect(0, 0, W, H);
        const lw = W * 0.6, C = [lw * 0.5, H * 0.86], R = Math.min(lw * 0.42, H * 0.72);
        f.C = C; f.R = R;
        api.line(g, [C[0] - R * 1.1, C[1]], [C[0] + R * 1.1, C[1]], k.mute, 3);
        api.arrow(g, C, [C[0], C[1] - R * 0.35], k.nrm, 2);
        api.text(g, 'n', C[0] + 10, C[1] - R * 0.35, k.nrm, 'left', 13, 700);
        const aL = st.aL * Math.PI / 180, Lv = [Math.sin(aL), Math.cos(aL)];
        g.beginPath(); g.arc(C[0], C[1], R * 0.5, Math.PI, 2 * Math.PI); g.setLineDash([5, 5]); g.strokeStyle = k.mute; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]);
        g.beginPath();
        for (let i = 0; i <= 180; i++) {
          const ph = (i - 90) * Math.PI / 180, Vv = [Math.sin(ph), Math.cos(ph)];
          const hx = Lv[0] + Vv[0], hy = Lv[1] + Vv[1], hl = Math.hypot(hx, hy) || 1;
          const sp = st.ks * Math.pow(Math.max(0, hy / hl), st.s);
          const px = C[0] + Vv[0] * R * sp, py = C[1] - Vv[1] * R * sp;
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.fillStyle = k.ray; g.globalAlpha = 0.25; g.fill(); g.globalAlpha = 1; g.strokeStyle = k.ray; g.lineWidth = 2; g.stroke();
        const Lp = [C[0] + Lv[0] * R, C[1] - Lv[1] * R];
        api.arrow(g, Lp, [C[0] + Lv[0] * 14, C[1] - Lv[1] * 14], '#f5b301', 2);
        api.line(g, C, [C[0] - Lv[0] * R, C[1] - Lv[1] * R], k.vio, 1.5, [3, 4]);
        api.text(g, 'mirror direction', C[0] - Lv[0] * R, C[1] - Lv[1] * R - 12, k.vio, 'center', 11);
        api.knob(g, Lp, '#f5b301');
        api.text(g, 'light', Lp[0], Lp[1] - 16, k.ink, 'center', 12);
        const bs = Math.min(H * 0.9, W - lw - 10);
        if (bs > 30) { g.imageSmoothingEnabled = true; g.drawImage(off, lw + (W - lw - bs) / 2, (H - bs) / 2, bs, bs); }
      }, { height: 300 });
      api.drag(f, () => f.C ? [{ x: f.C[0] + Math.sin(st.aL * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.aL * Math.PI / 180) * f.R, set: (x, y) => { const a = Math.atan2(x - f.C[0], f.C[1] - y) * 180 / Math.PI; st.aL = Math.max(-85, Math.min(85, a)); } }] : []);
      paint(); upd();
    } },
    { type: 'callout', kind: 'history', title: 'Phong 1975, Blinn 1977', html: `<p>Bui Tuong Phong, a Vietnamese-born PhD student at the University of Utah, published his highlight model in 1975 (he died of leukaemia the same year, aged 32). His version used the angle between the eye and the mirror direction of the light. Jim Blinn, in 1977, switched to the half vector: cheaper, and it behaves better at grazing angles. Blinn–Phong was the fixed-function lighting of OpenGL and Direct3D for two decades; if you played a 3D game before about 2010, you have seen millions of these highlights.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Why it is not physics', html: `<p>Blinn–Phong is a shape that looks right, not a law of nature. It does not conserve energy: turning up the shininess makes the highlight narrower without making it brighter, so a shiny ball reflects less total light than a dull one, which is backwards. (A common patch multiplies by <code>(s + 8) / (8π)</code>.) It has no Fresnel effect, so shiny surfaces do not get more reflective at grazing angles as they really do (lesson 9). Modern renderers use <i>microfacet</i> models built from the physics of tiny mirror-like facets; you will write one (GGX) later in the course.</p>` },
    { type: 'code', id: 'blinn', optional: true, title: 'Bonus: shiny highlights', canvas: [320, 180],
      task: `<p>Write <code>blinnPhong(n, toL, toEye, s)</code> that returns <code>max(0, n · h)<sup>s</sup></code> with <code>h = normalize(toL + toEye)</code>, and <code>0</code> if the light is behind the surface (<code>n · toL ≤ 0</code>). The render code adds the highlight for every visible light on objects whose material has a <code>spec</code> strength; the spheres now have <code>spec</code> and <code>shininess</code>.</p>`,
      prelude: P7_BASE + P7_LAMBERT + P7_SHADOW + P7_PARTY + P7_LIGHTS + `
scene.objects[1].material.spec = 0.6; scene.objects[1].material.shininess = 80;
scene.objects[2].material.spec = 0.3; scene.objects[2].material.shininess = 20;
scene.objects[3].material.spec = 0.8; scene.objects[3].material.shininess = 300;
`,
      starter: `function blinnPhong(n, toL, toEye, s) {
  // TODO 1: if the light is behind the surface (n · toL <= 0), return 0
  // TODO 2: h = normalize(toL + toEye)
  // TODO 3: return max(0, n · h) to the power s
  return 0;
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  var c = illuminate(scene, hit, lights);
  var m = hit.obj.material;
  if (m.spec) {
    var toEye = mul(ray.d, -1);
    for (var i = 0; i < lights.length; i++) {
      var L = lightAt(lights[i], hit.p);
      if (inShadow(scene, hit.p, hit.n, L.toL, L.dist)) continue;
      c = add(c, mul(L.E, m.spec * blinnPhong(hit.n, L.toL, toEye, m.shininess)));
    }
  }
  return c;
}, { gamma: true });`,
      solution: `function blinnPhong(n, toL, toEye, s) {
  if (dot(n, toL) <= 0) return 0;          // light behind the surface: no highlight
  var h = normalize(add(toL, toEye));     // halfway between light and eye
  return Math.pow(Math.max(0, dot(n, h)), s);
}

render(function (x, y) {
  var ray = cameraRay(cam, x, y);
  var hit = intersect(scene, ray.o, ray.d);
  if (!hit) return sky(ray.d);
  var c = illuminate(scene, hit, lights);
  var m = hit.obj.material;
  if (m.spec) {
    var toEye = mul(ray.d, -1);
    for (var i = 0; i < lights.length; i++) {
      var L = lightAt(lights[i], hit.p);
      if (inShadow(scene, hit.p, hit.n, L.toL, L.dist)) continue;
      c = add(c, mul(L.E, m.spec * blinnPhong(hit.n, L.toL, toEye, m.shininess)));
    }
  }
  return c;
}, { gamma: true });`,
      hints: [
        '<code>var h = normalize(add(toL, toEye));</code>',
        '<code>Math.pow(Math.max(0, dot(n, h)), s)</code>',
      ],
      check: `expect(near(blinnPhong([0, 1, 0], [0, 1, 0], [0, 1, 0], 50), 1), 'Light and eye both straight above: h = n, full highlight 1');
expect(near(blinnPhong([0, 1, 0], [Math.sin(PI / 3), 0.5, 0], [-Math.sin(PI / 3), 0.5, 0], 50), 1), 'Eye exactly in the mirror direction of the light: h = n, highlight 1');
expect(near(blinnPhong([0, 1, 0], [0, 1, 0], [Math.sin(PI / 3), 0.5, 0], 10), Math.pow(Math.cos(PI / 6), 10)), 'Light overhead, eye 60° off: h is 30° from n, so the result is cos(30°)^10 ≈ 0.237');
expect(near(blinnPhong([0, 1, 0], [0, -1, 0], [0, 1, 0], 10), 0), 'Light behind the surface: no highlight');`,
    },

    { type: 'h', text: 'What you built' },
    { type: 'text', html: `<p>Step back and look at your last image. Each pixel ran one camera ray and one [[shadow ray]] per light, and combined five ingredients. Only some of them are physics:</p>` },
    { type: 'table', head: ['Ingredient', 'Physics or fake?', 'Replaced by'], rows: [
      ['Cosine law max(0, n · l)', 'Physics (geometry of light landing on a surface)', 'stays forever'],
      ['Albedo ⊙ light colour', 'Physics (per-wavelength absorption, approximated with 3 channels)', 'spectral rendering, in the GPU part'],
      ['Inverse-square bulbs, shadow rays', 'Physics, for ideal point-sized lights', 'lights with a size, giving soft shadows'],
      ['Ambient term', 'Fake', 'real bounced light: path tracing'],
      ['Blinn–Phong highlight', 'Fake (a pretty curve)', 'microfacet models (GGX)'],
    ], caption: 'Your renderer after lesson 7. The right column is how the rest of the course replaces each fake with physics.' },
    { type: 'recap', items: [
      'Light hitting a surface at angle θ from its normal is spread over 1 / cos θ more area: brightness × max(0, n · l). That is [[lambert\'s cosine law]].',
      'Colours multiply channel by channel: what you see = light colour ⊙ [[albedo]].',
      'A sun is a direction with constant strength; a bulb weakens as 1 / d² (the [[inverse-square law]]).',
      'A [[shadow ray]] from the hit point to the light decides visibility; offset it by an [[epsilon]] along the normal or you get [[shadow acne]].',
      'Lights simply add up. [[ambient light]] fakes the missing sky and bounce light; [[blinn-phong]] fakes shiny highlights.',
    ] },
    { type: 'text', html: `<p><b>Next: mirrors and glass.</b> So far rays end at the first surface they hit. In the next lesson a ray that hits a mirror bounces and keeps going, and in lesson 9 a ray that hits glass bends and splits in two. Add one recursive function call and you get the most famous image in computer graphics history: shiny and glass spheres over a checkerboard, as Turner Whitted rendered it in 1980.</p>` },
  ],
});
}
