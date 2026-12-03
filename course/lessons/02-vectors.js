{
Course.glossary({
  'vector': 'A list of numbers, here three: [x, y, z]. It can mean a position (a point) or a displacement (an arrow with a length and a direction).',
  'point': 'A position in space, written as the vector from the origin to it.',
  'origin': 'The point (0, 0, 0), where all three coordinate axes meet.',
  'component': 'One of the numbers inside a vector: its x, y or z part.',
  'scalar': 'A plain single number, as opposed to a vector. "Scaling" a vector means multiplying it by a scalar.',
  'magnitude': 'The length of a vector, written |v|. Computed with Pythagoras: √(x² + y² + z²).',
  'unit vector': 'A vector of length exactly 1. It describes a pure direction. Written with a hat: v̂.',
  'normalize': 'Divide a vector by its own length, which gives the unit vector pointing the same way.',
  'right-handed': 'A choice of axis directions: with x to the right and y up, z points towards you (out of the screen). Your right hand\'s thumb, index and middle finger show x, y, z.',
  'signed distance': 'The distance from a point to the surface of a shape, negative when the point is inside the shape, positive outside, zero exactly on the surface.',
});

const P2 = (V, p) => {
  const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), cp = Math.cos(V.pitch), sp = Math.sin(V.pitch);
  const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
  const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
  return [V.cx + x1 * V.s, V.cy - y2 * V.s, z2];
};
const orbit2 = (f, V, handles) => {
  let mode = null, last = null, act = null;
  f.canvas.style.touchAction = 'none';
  const pos = e => { const r = f.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  f.canvas.addEventListener('pointerdown', e => {
    const [x, y] = pos(e);
    act = null;
    let best = 24;
    for (const h of (handles ? handles() : [])) { const d = Math.hypot(h.x - x, h.y - y); if (d < best) { best = d; act = h; } }
    mode = act ? 'handle' : 'orbit'; last = [x, y];
    f.canvas.setPointerCapture(e.pointerId); e.preventDefault();
    if (act) { act.set(x, y); f.redraw(); }
  });
  f.canvas.addEventListener('pointermove', e => {
    const [x, y] = pos(e);
    if (!mode) { f.canvas.style.cursor = 'grab'; return; }
    if (mode === 'handle') act.set(x, y);
    else { V.yaw += (x - last[0]) * 0.01; V.pitch = Math.max(-1.45, Math.min(1.45, V.pitch + (y - last[1]) * 0.01)); }
    last = [x, y]; f.redraw();
  });
  const end = () => { mode = null; act = null; };
  f.canvas.addEventListener('pointerup', end);
  f.canvas.addEventListener('pointercancel', end);
};
const axes2 = (api, g, V, ext) => {
  const line = api.css('--line');
  for (let i = -ext; i <= ext; i++) {
    api.line(g, P2(V, [i, 0, -ext]), P2(V, [i, 0, ext]), line, 1);
    api.line(g, P2(V, [-ext, 0, i]), P2(V, [ext, 0, i]), line, 1);
  }
  const ax = [[[1, 0, 0], '--bad', 'x'], [[0, 1, 0], '--ok', 'y'], [[0, 0, 1], '--nrm', 'z']];
  for (const [d, c, n] of ax) {
    const col = api.css(c), e = ext + 0.4;
    api.line(g, P2(V, [-d[0] * e, -d[1] * e, -d[2] * e]), P2(V, [0, 0, 0]), col, 1.5, [4, 4]);
    const tip = P2(V, [d[0] * e, d[1] * e, d[2] * e]);
    api.arrow(g, P2(V, [0, 0, 0]), tip, col, 2.2);
    api.text(g, '+' + n, tip[0] + 10, tip[1] - 8, col, 'left', 13, 700);
    const neg = P2(V, [-d[0] * e, -d[1] * e, -d[2] * e]);
    api.text(g, '−' + n, neg[0] - 6, neg[1] + 10, col, 'right', 11, 600);
  }
};
const fmt2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const vs2 = a => '(' + a.map(fmt2).join(', ') + ')';
const VECLIB2 = `// your vector functions from the exercise above
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function length(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
function normalize(a) { const l = length(a); return [a[0] / l, a[1] / l, a[2] / l]; }`;

Course.lesson({
  id: 'vectors',
  num: 2,
  part: 'Foundations',
  title: 'Vectors: arrows that do math',
  minutes: 60,
  summary: 'Points, directions and the handful of operations a ray tracer is made of: add, subtract, scale, length and normalize, in 2D and 3D.',
  goals: [
    'tell a [[point]] from a direction, and know which operations make sense for each',
    'state the course\'s 3D convention: [[right-handed]], y up, the camera looks down −z',
    'add, subtract and scale [[vector|vectors]] on paper and in code',
    'compute a length with Pythagoras in 2D and 3D, and [[normalize]] a vector',
    'move a point along a direction with p = o + t·d, and find where it reaches a floor',
  ],
  blocks: [
    { type: 'h', text: 'Points and arrows' },
    { type: 'text', html: `<p>A ray tracer constantly asks geometric questions: where is the camera, which way does this ray go, where does it hit the sphere, which way does the surface face? All of them are answered with one tool: the [[vector]].</p>
<figure class="tfig" data-fig="point-or-arrow"><svg viewBox="8 14 232 140" role="img" aria-label="A grid with the origin O, a dot at (3, 1) reached by a dashed path 3 right and 1 up, and two identical blue arrows labelled (3, 1) that start at different places.">
<path class="grid" d="M20 26V130M46 26V130M72 26V130M98 26V130M124 26V130M150 26V130M176 26V130M202 26V130M228 26V130M20 26H228M20 52H228M20 78H228M20 104H228M20 130H228"/>
<path d="M20 130H98V104" fill="none" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3"/>
<line x1="46" y1="65" x2="118.3" y2="40.9" stroke="var(--nrm)" stroke-width="2"/>
<path d="M124 39L116.6 45.2L114.4 38.5Z" fill="var(--nrm)"/>
<line x1="137" y1="117" x2="209.3" y2="92.9" stroke="var(--nrm)" stroke-width="2"/>
<path d="M215 91L207.6 97.2L205.4 90.5Z" fill="var(--nrm)"/>
<text class="halo" x="81" y="42" text-anchor="middle">(3, 1)</text>
<text class="halo" x="172" y="93" text-anchor="middle">(3, 1)</text>
<circle cx="20" cy="130" r="3" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.25"/>
<text x="20" y="144" text-anchor="middle">O</text>
<circle cx="98" cy="104" r="3.5" fill="var(--ink)"/>
<text class="halo strong" x="104" y="99">(3, 1)</text>
</svg><figcaption>The same numbers (3, 1) used two ways. As a point (dot): the place 3 right and 1 up from the origin O. As a direction (blue arrows): the move 3 right and 1 up; both arrows are the same vector, just drawn from different starts.</figcaption></figure>
<p>In code a vector is boringly simple: an array of three numbers, <code>[x, y, z]</code>, its [[component|components]]. The interesting part is that the same three numbers can mean two different things <span class="nw">(see <button type="button" class="figref" data-fig="point-or-arrow">the figure</button>):</span></p>
<ul><li>a <b>[[point]]</b>: a place, "3 metres right, 1 up, 5 forward from the [[origin]]";</li>
<li>a <b>direction</b> (or displacement): a move, "go 3 right and 1 up", wherever you start. Drawn as an arrow; only its length and direction matter, not where you draw it.</li></ul>
<p>A [[ray]] uses both: a starting point and a direction.</p>` },

    { type: 'h', text: 'Where is everything? Our 3D coordinates' },
    { type: 'text', html: `<p>To write positions as numbers we must agree on three axes. This course uses the convention of OpenGL and most ray tracing texts:</p>
<ul><li><b>x points right</b>,</li><li><b>y points up</b>,</li><li><b>z points towards you</b>, out of the screen.</li></ul>
<p>So <b>the camera looks down the −z axis</b>: an object 5 units straight in front of a camera at the origin is at <code>(0, 0, −5)</code>. Remember this one; it is the most common surprise. This arrangement is called [[right-handed]]: hold out your right hand, thumb to the right (x), index finger up (y), and your middle finger points at you (z).</p>
<p>Note the change from the last lesson: on the screen, pixel <code>y</code> grows <i>downwards</i>. In the 3D world, y grows <i>upwards</i>. In lesson 4, the camera code will flip it once and you will never think about it again.</p>` },
    { type: 'widget', title: 'Turn the world around', caption: 'Drag on the picture to orbit. Move the orange point with the sliders and watch its dashed shadow on the floor (the plane y = 0). The violet pyramid is a camera at the origin: it looks down −z.', setup(el, api) {
      const V = { yaw: -0.6, pitch: 0.42, cx: 0, cy: 0, s: 1 };
      const st = { p: [1, 1.5, -2] };
      let ro;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        V.cx = W / 2; V.cy = H * 0.56; V.s = Math.min(W, H) / 7.2;
        axes2(api, g, V, 2);
        const vio = api.css('--vio'), ray = api.css('--ray'), mute = api.css('--mute'), ok = api.css('--ok');
        const apex = P2(V, [0, 0, 0]);
        const base = [[-0.3, -0.2, -0.7], [0.3, -0.2, -0.7], [0.3, 0.2, -0.7], [-0.3, 0.2, -0.7]].map(q => P2(V, q));
        base.forEach((b, i) => { api.line(g, apex, b, vio, 1.8); api.line(g, b, base[(i + 1) % 4], vio, 1.8); });
        api.text(g, 'camera', apex[0] - 10, apex[1] + 16, vio, 'right', 12, 600);
        const [x, y, z] = st.p;
        const P = P2(V, st.p), F = P2(V, [x, 0, z]);
        api.line(g, P, F, ok, 1.5, [4, 4]);
        api.line(g, F, P2(V, [x, 0, 0]), mute, 1.2, [3, 4]);
        api.line(g, F, P2(V, [0, 0, z]), mute, 1.2, [3, 4]);
        api.circle(g, F, 3, null, mute);
        api.line(g, apex, P, ray, 1.2, [2, 4]);
        api.circle(g, P, 7, null, ray);
        api.text(g, `P ${vs2(st.p).replace(/\.00/g, '.0')}`, P[0] + 12, P[1] - 12, ray, 'left', 13, 700);
        const where = [];
        where.push(z < 0 ? `<b>in front of</b> the camera (z &lt; 0)` : z > 0 ? `<b>behind</b> the camera (z &gt; 0)` : 'level with the camera');
        where.push(y > 0 ? 'above the floor' : y < 0 ? 'below the floor' : 'on the floor');
        where.push(x > 0 ? 'to the right' : x < 0 ? 'to the left' : 'centred left–right');
        if (ro) ro.innerHTML = `P = (x, y, z) = <b>${vs2(st.p)}</b>: ${where.join(', ')}.<br><span style="color:var(--mute)">walk ${fmt2(x)} along x, ${fmt2(y)} along y, ${fmt2(z)} along z from the origin.</span>`;
      }, { height: 360 });
      orbit2(f, V);
      const c = api.controls(el);
      ['x', 'y', 'z'].forEach((n, i) => c.slider({ label: n, min: -2, max: 2, step: 0.1, value: st.p[i], format: v => v.toFixed(1), onInput: v => { st.p[i] = v; f.redraw(); } }));
      c.button({ label: 'reset view', onClick: () => { V.yaw = -0.6; V.pitch = 0.42; f.redraw(); } });
      c.button({ label: 'view from the camera', onClick: () => { V.yaw = 0; V.pitch = 0.0001; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'callout', kind: 'warn', title: 'Every tool picks its own axes', html: `<p>Blender is right-handed with <b>z up</b>. Unity is <b>left-handed</b> with y up (z points into the screen). Unreal is left-handed with z up. When you import a model and it lies on its back or appears mirrored, this is why. Inside this course we stick to one convention: right-handed, y up, camera looking down −z.</p>` },
    { type: 'callout', kind: 'history', title: 'A fly on the ceiling', html: `<p>The idea of naming a position with numbers is usually credited to René Descartes (<i>La Géométrie</i>, 1637); the story that he got it from watching a fly crawl on his ceiling is probably a legend. The arrow-like vectors and their algebra came much later, in the 1880s, when Josiah Willard Gibbs and Oliver Heaviside distilled them from William Rowan Hamilton's quaternions to write physics (electromagnetism) more simply.</p>` },
    { type: 'quiz', q: 'With this course\'s convention, a camera sits at the origin and looks straight ahead. A ball floats 4 units in front of it and 1 unit above eye level. Where is the ball?', options: [
      { text: '(0, 1, 4)', why: 'Positive z points towards you, behind the camera. In front means negative z.' },
      '(0, 1, −4)',
      { text: '(0, −4, 1)', why: 'That mixes up y and z: y is up, z is depth.' },
      { text: '(4, 1, 0)', why: 'x is left–right. Forward is −z.' },
    ], answer: 1, explain: 'Up is +y, so y = 1. Forward is −z, so z = −4. Many bugs where "nothing renders" are objects placed at +z, behind the camera.' },

    { type: 'h', text: 'Adding, subtracting, stretching' },
    { type: 'text', html: `<p>All basic vector operations work <b>component by component</b>: do the same thing to x, to y and to z separately. That is all there is to the algebra. The geometry is the fun part, so play first.</p>` },
    { type: 'widget', title: 'Arrow arithmetic', caption: 'Drag the tips of a (blue) and b (violet). Switch the operation. Coordinates snap to 0.1; the grid has one line per unit.', setup(el, api) {
      const st = { a: [2, 1], b: [0.5, 2], mode: 'add', k: 1.5 };
      let ro, geo = null;
      const snap = v => Math.round(v * 10) / 10;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const u = Math.min(W / 10, H / 7), O = [W / 2, H / 2];
        geo = { u, O };
        const S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const line = api.css('--line'), mute = api.css('--mute'), nrm = api.css('--nrm'), vio = api.css('--vio'), ray = api.css('--ray');
        for (let i = -12; i <= 12; i++) { api.line(g, S([i, -8]), S([i, 8]), line, 1); api.line(g, S([-12, i]), S([12, i]), line, 1); }
        api.line(g, S([-12, 0]), S([12, 0]), mute, 1.2); api.line(g, S([0, -8]), S([0, 8]), mute, 1.2);
        const { a, b, k } = st;
        let res, txt;
        if (st.mode === 'add') {
          res = [a[0] + b[0], a[1] + b[1]];
          api.line(g, S(a), S(res), line, 1);
          api.arrow(g, S([0, 0]), S(b), vio, 1.2);
          api.line(g, S(b), S(res), nrm, 1.2, [4, 4]);
          api.arrow(g, S([0, 0]), S(res), ray, 3.2);
          api.arrow(g, S([0, 0]), S(a), nrm, 2.5);
          api.arrow(g, S(a), S(res), vio, 2.5);
          api.text(g, 'a + b', S(res)[0] + 10, S(res)[1] - 10, ray, 'left', 14, 700);
          txt = `a + b = ${vs2(a)} + ${vs2(b)} = (${fmt2(a[0])} + ${fmt2(b[0])}, ${fmt2(a[1])} + ${fmt2(b[1])}) = <b>${vs2(res)}</b><br><span style="color:var(--mute)">walk along a, then along b (tip to tail). The dashed path, b then a, lands on the same spot: a + b = b + a.</span>`;
        } else if (st.mode === 'sub') {
          res = [a[0] - b[0], a[1] - b[1]];
          api.arrow(g, S([0, 0]), S(res), ray, 1.4);
          api.line(g, S(res), S(a), line, 1, [3, 3]);
          api.arrow(g, S([0, 0]), S(a), nrm, 2.5);
          api.arrow(g, S([0, 0]), S(b), vio, 2.5);
          api.arrow(g, S(b), S(a), ray, 3.2);
          const m = S([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          api.text(g, 'a − b', m[0] + 10, m[1] - 10, ray, 'left', 14, 700);
          txt = `a − b = ${vs2(a)} − ${vs2(b)} = <b>${vs2(res)}</b><br><span style="color:var(--mute)">the arrow from the tip of b to the tip of a. Read it as "how to get from b to a". The thin copy at the origin is the same vector.</span>`;
        } else {
          res = [a[0] * k, a[1] * k];
          api.arrow(g, S([0, 0]), S(res), ray, 5);
          api.arrow(g, S([0, 0]), S(a), nrm, 2.5);
          api.text(g, k.toFixed(1) + ' · a', S(res)[0] + 10, S(res)[1] + 14, ray, 'left', 14, 700);
          txt = `${k.toFixed(1)} · a = (${k.toFixed(1)} · ${fmt2(a[0])}, ${k.toFixed(1)} · ${fmt2(a[1])}) = <b>${vs2(res)}</b><br><span style="color:var(--mute)">${k < 0 ? 'a negative number flips the arrow around' : Math.abs(k) < 1 ? 'a number between 0 and 1 shrinks the arrow' : 'a number above 1 stretches the arrow'}; the direction line stays the same.</span>`;
        }
        api.knob(g, S(a), nrm);
        api.text(g, 'a', S(a)[0] + 12, S(a)[1] + 14, nrm, 'left', 14, 700);
        if (st.mode !== 'scale') { api.knob(g, S(b), vio); api.text(g, 'b', S(b)[0] + 12, S(b)[1] + 14, vio, 'left', 14, 700); }
        if (ro) ro.innerHTML = txt;
      }, { height: 340 });
      api.drag(f, () => {
        if (!geo) return [];
        const { u, O } = geo, S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const hs = [{ x: S(st.a)[0], y: S(st.a)[1], set(x, y) { st.a = [snap((x - O[0]) / u), snap((O[1] - y) / u)]; } }];
        if (st.mode !== 'scale') hs.push({ x: S(st.b)[0], y: S(st.b)[1], set(x, y) { st.b = [snap((x - O[0]) / u), snap((O[1] - y) / u)]; } });
        return hs;
      });
      const c = api.controls(el);
      c.select({ label: 'operation', value: 'add', options: [['add', 'a + b'], ['sub', 'a − b'], ['scale', 'k · a']], onChange: v => { st.mode = v; f.redraw(); } });
      c.slider({ label: 'k (for k · a)', min: -2, max: 3, step: 0.1, value: st.k, format: v => v.toFixed(1), onInput: v => { st.k = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'math', formula: `a + b = ( a<sub>x</sub> + b<sub>x</sub>,  a<sub>y</sub> + b<sub>y</sub>,  a<sub>z</sub> + b<sub>z</sub> )
a − b = ( a<sub>x</sub> − b<sub>x</sub>,  a<sub>y</sub> − b<sub>y</sub>,  a<sub>z</sub> − b<sub>z</sub> )
<span class="hl">s</span> · a  = ( <span class="hl">s</span>·a<sub>x</sub>,  <span class="hl">s</span>·a<sub>y</sub>,  <span class="hl">s</span>·a<sub>z</sub> )`, legend: [
      ['a, b', 'two vectors; a<sub>x</sub> is the x component of a, and so on'],
      ['s', 'a [[scalar]]: a single number. Above 1 it stretches the arrow, between 0 and 1 it shrinks it, and a negative s also flips it around'],
    ], caption: 'Example: (1, 2, 3) + (4, 5, 6) = (5, 7, 9). And 2 · (1, −2, 3) = (2, −4, 6).' },
    { type: 'callout', kind: 'intuition', title: 'Subtraction is "from here to there"', html: `<p>The single most useful vector habit in rendering: <b>to get the arrow from point A to point B, compute B − A</b> ("target minus start"). From a surface point to the lamp: <code>sub(lamp, p)</code>. From the eye to a pixel on the screen: <code>sub(pixel, eye)</code>. Swap the order and the arrow points backwards; that bug makes surfaces lit from the wrong side.</p>` },
    { type: 'text', html: `<p>Now that you have added, subtracted and stretched arrows, here is which combinations make sense for points and for directions:</p>` },
    { type: 'table', head: ['Operation', 'Result', 'Makes sense?'], rows: [
      ['point − point', 'direction (the arrow from the second to the first)', 'Yes: "how do I get from the eye to the lamp?"'],
      ['point + direction', 'point (where you land)', 'Yes: "start at the eye and walk along the ray"'],
      ['direction + direction', 'direction', 'Yes: two moves in a row'],
      ['number · direction', 'direction (longer, shorter or reversed)', 'Yes'],
      ['point + point', 'nothing meaningful', 'No (except inside an average: (p + q) / 2 is the midpoint)'],
    ], caption: 'The computer cannot tell points from directions; they are all arrays. Keeping track of which is which is your job, and most geometry bugs are a mix-up here.' },
    { type: 'callout', kind: 'nerd', title: 'How graphics hardware tells them apart', html: `<p>GPUs often use 4 numbers: <code>[x, y, z, w]</code> with <code>w = 1</code> for points and <code>w = 0</code> for directions. Then point − point automatically gives w = 0 (a direction), point + direction gives w = 1 (a point), and point + point gives w = 2, an obvious "this is wrong". These are called homogeneous coordinates; they also make moving objects around (translation) work for points but not for directions, which is exactly right.</p>` },

    { type: 'h', text: 'How long is an arrow? Pythagoras' },
    { type: 'text', html: `<p>The length (or [[magnitude]]) of a vector is written <code>|v|</code>. You already measured one: in lesson 1's "How far is this pixel?" you took the across step dx and the down step dy and got the distance as <code>√(dx² + dy²)</code>. A vector (x, y) is exactly such a pair of steps. Its arrow is the long side (the <i>hypotenuse</i>) of a right triangle, a triangle with one square corner, whose short sides are x and y.</p>
<p>The rule carries the name of Pythagoras, although Babylonian scribes used it a thousand years before him. As a picture it says: build a square on each side of a right triangle, and the two small squares together have exactly the area of the big one. Drag the tip of v below and watch the numbers inside the coloured squares.</p>` },
    { type: 'widget', title: 'The triangle hiding in every arrow', caption: 'Drag the tip of v. The dashed legs are its x and y components; the squares show x² + y² = |v|². The orange arrow is v shrunk to length 1 (the next section names it v̂): it always ends on the dashed circle of radius 1.', setup(el, api) {
      const st = { v: [3, 2], sq: true };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const u = Math.min(W / 13, H / 9), O = [W / 2, H / 2];
        geo = { u, O };
        const S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const line = api.css('--line'), mute = api.css('--mute'), nrm = api.css('--nrm'), ray = api.css('--ray'), bad = api.css('--bad'), ok = api.css('--ok');
        for (let i = -12; i <= 12; i++) { api.line(g, S([i, -8]), S([i, 8]), line, 1); api.line(g, S([-12, i]), S([12, i]), line, 1); }
        const [x, y] = st.v, L = Math.hypot(x, y);
        const A = [0, 0], B = [x, 0], C = [x, y];
        const sq = (p, q, r, col) => {
          const d = [q[0] - p[0], q[1] - p[1]];
          let n = [-d[1], d[0]];
          if (n[0] * (r[0] - p[0]) + n[1] * (r[1] - p[1]) > 0) n = [-n[0], -n[1]];
          const pts = [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]].map(S);
          g.fillStyle = col; g.globalAlpha = 0.14; g.beginPath(); pts.forEach((t, i) => i ? g.lineTo(t[0], t[1]) : g.moveTo(t[0], t[1])); g.closePath(); g.fill();
          g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1; g.stroke();
          const m = pts.reduce((s, t) => [s[0] + t[0] / 4, s[1] + t[1] / 4], [0, 0]);
          return m;
        };
        if (st.sq) {
          const m1 = sq(A, B, C, bad), m2 = sq(B, C, A, ok), m3 = sq(A, C, B, nrm);
          if (Math.abs(x) > 0.6) api.text(g, (x * x).toFixed(2), m1[0], m1[1], bad, 'center', 12, 700);
          if (Math.abs(y) > 0.6) api.text(g, (y * y).toFixed(2), m2[0], m2[1], ok, 'center', 12, 700);
          if (L > 0.8) api.text(g, (L * L).toFixed(2), m3[0], m3[1], nrm, 'center', 12, 700);
        }
        api.circle(g, O, u, mute, null, 1.2);
        g.setLineDash([]);
        api.line(g, S(A), S(B), bad, 2.5, [6, 4]);
        api.line(g, S(B), S(C), ok, 2.5, [6, 4]);
        api.text(g, 'x = ' + fmt2(x), S([x / 2, 0])[0], S([x / 2, 0])[1] + (y >= 0 ? 14 : -14), bad, 'center', 12, 700);
        api.text(g, 'y = ' + fmt2(y), S(B)[0] + (x >= 0 ? 10 : -10), S([x, y / 2])[1], ok, x >= 0 ? 'left' : 'right', 12, 700);
        api.arrow(g, S(A), S(C), nrm, 3);
        if (L > 1e-6) api.arrow(g, S(A), S([x / L, y / L]), ray, 3.5);
        api.knob(g, S(C), nrm);
        api.text(g, '|v| = ' + L.toFixed(3), S(C)[0] + 12, S(C)[1] - 14, nrm, 'left', 13, 700);
        if (ro) ro.innerHTML = L < 1e-6 ? 'v = (0, 0) has length 0 and <b>no direction</b>: normalizing it would divide by zero.' : `|v| = √(x² + y²) = √(${fmt2(x)}² + ${fmt2(y)}²) = √${(L * L).toFixed(2)} = <b>${L.toFixed(3)}</b><br>v̂ = v / |v| = (${fmt2(x)} / ${L.toFixed(3)}, ${fmt2(y)} / ${L.toFixed(3)}) = <b>(${(x / L).toFixed(3)}, ${(y / L).toFixed(3)})</b>, length ${Math.hypot(x / L, y / L).toFixed(3)}`;
      }, { height: 360 });
      api.drag(f, () => geo ? [{ x: geo.O[0] + st.v[0] * geo.u, y: geo.O[1] - st.v[1] * geo.u, set(x, y) { st.v = [Math.round((x - geo.O[0]) / geo.u * 10) / 10, Math.round((geo.O[1] - y) / geo.u * 10) / 10]; } }] : []);
      const c = api.controls(el);
      c.check({ label: 'show the squares', value: true, onChange: v => { st.sq = v; f.redraw(); } });
      c.button({ label: 'v = (3, 4)', onClick: () => { st.v = [3, 4]; f.redraw(); } });
      c.button({ label: 'v = (0, 0)', onClick: () => { st.v = [0, 0]; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'math', formula: `|v| = √( <span class="hl">x</span>² + <span class="hb">y</span>² )`, legend: [
      ['|v|', 'the length of v'],
      ['x, y', 'its two components, the short sides of the right triangle'],
      ['√', 'square root (<code>Math.sqrt</code>)'],
    ], caption: 'The classic: (3, 4) has length √(9 + 16) = √25 = 5.' },
    { type: 'text', html: `<p>In 3D there is one more component. The trick is to use Pythagoras twice: first across the floor, then up. Move the sliders and compare the three lines of the readout.</p>` },
    { type: 'widget', title: 'The diagonal of a box', caption: 'The vector v = (x, y, z) is the diagonal of a box. Blue: the floor diagonal (first triangle). Green: the height. Orange: v itself (second triangle). Drag to orbit.', setup(el, api) {
      const V = { yaw: -0.65, pitch: 0.38, cx: 0, cy: 0, s: 1 };
      const st = { v: [2, 1.5, -1.5] };
      let ro;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        V.cx = W / 2; V.cy = H * 0.58; V.s = Math.min(W, H) / 7.5;
        axes2(api, g, V, 2);
        const [x, y, z] = st.v, mute = api.css('--mute'), nrm = api.css('--nrm'), ok = api.css('--ok'), ray = api.css('--ray');
        const corners = [];
        for (const a of [0, x]) for (const b of [0, y]) for (const c of [0, z]) corners.push([a, b, c]);
        for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
          const d = corners[i].reduce((s, v, k) => s + (v !== corners[j][k] ? 1 : 0), 0);
          if (d === 1) api.line(g, P2(V, corners[i]), P2(V, corners[j]), mute, 1, [2, 3]);
        }
        const O = P2(V, [0, 0, 0]), F = P2(V, [x, 0, z]), T = P2(V, st.v);
        api.line(g, O, F, nrm, 3);
        api.line(g, F, T, ok, 3);
        api.arrow(g, O, T, ray, 3.5);
        const fl = Math.hypot(x, z), L = Math.hypot(x, y, z);
        const mF = P2(V, [x / 2, 0, z / 2]);
        api.text(g, 'f = ' + fl.toFixed(2), mF[0], mF[1] + 16, nrm, 'center', 12, 700);
        api.text(g, 'y = ' + fmt2(y), F[0] + 10, (F[1] + T[1]) / 2, ok, 'left', 12, 700);
        api.text(g, '|v| = ' + L.toFixed(2), T[0] + 10, T[1] - 14, ray, 'left', 13, 700);
        if (ro) ro.innerHTML = `floor: f = √(x² + z²) = √(${fmt2(x * x)} + ${fmt2(z * z)}) = <b>${fl.toFixed(3)}</b><br>up: |v| = √(f² + y²) = √(${fmt2(fl * fl)} + ${fmt2(y * y)}) = <b>${L.toFixed(3)}</b><br>directly: √(x² + y² + z²) = √(${fmt2(x * x)} + ${fmt2(y * y)} + ${fmt2(z * z)}) = <b>${L.toFixed(3)}</b>`;
      }, { height: 360 });
      orbit2(f, V);
      const c = api.controls(el);
      ['x', 'y', 'z'].forEach((n, i) => c.slider({ label: n, min: -2.5, max: 2.5, step: 0.1, value: st.v[i], format: v => v.toFixed(1), onInput: v => { st.v[i] = v; f.redraw(); } }));
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'steps', title: 'Length in 3D, in two triangles', items: [
      { title: 'Across the floor', html: '<p>Ignore height for a moment. The shadow of v on the floor goes x along one axis and z along the other. That is a 2D right triangle (blue in the widget), so the floor diagonal has length <code>f = √(x² + z²)</code>.</p>' },
      { title: 'Straight up', html: '<p>Now stand at the end of the floor diagonal and go up by y (green). The floor is horizontal and "up" is vertical, so they meet at a right angle: another right triangle, with short sides f and y.</p>' },
      { title: 'Combine', html: '<p>The full length is <code>√(f² + y²)</code>. But <code>f² = x² + z²</code>, so the square root inside disappears: <code>|v| = √(x² + y² + z²)</code>. Just add the third square. That is why the last two lines of the readout always agree.</p>' },
      { title: 'Check with numbers', html: '<p>v = (2, 3, 6): f = √(4 + 36) = √40 ≈ 6.325, then √(40 + 9) = √49 = <b>7</b>. Directly: √(4 + 9 + 36) = √49 = 7. Same answer, no detour needed.</p>' },
    ] },
    { type: 'math', formula: `|v| = √( <span class="hl">x</span>² + <span class="hb">y</span>² + <span class="hv">z</span>² )`, legend: [
      ['x, y, z', 'the three components of v'],
      ['|v|', 'its length; also the distance between two points A and B is |B − A|'],
    ], caption: 'Distance between points is the length of their difference: from (1, 1, 1) to (2, 3, 3) is |(1, 2, 2)| = √(1 + 4 + 4) = 3.' },

    { type: 'h', text: 'Unit vectors: pure direction' },
    { type: 'text', html: `<p>Very often we care only about <i>which way</i>, not how far: the direction a ray travels, the direction a surface faces, the direction to the sun. For those we use [[unit vector|unit vectors]], vectors of length exactly 1, written with a hat: v̂.</p>
<p>Any non-zero vector can be turned into one: divide it by its own length. This is called <b>normalizing</b>. In the triangle widget above, the orange arrow was v̂: always pointing along v, always ending on the circle of radius 1 (the <i>unit circle</i>).</p>` },
    { type: 'math', formula: `v̂ = <span class="hl">v</span> / |<span class="hl">v</span>| = ( x / |v|,  y / |v|,  z / |v| )`, legend: [
      ['v', 'any vector with non-zero length'],
      ['|v|', 'its length'],
      ['v̂', '"v hat": same direction as v, length 1'],
    ], caption: 'Example: v = (0, 3, 4) has length 5, so v̂ = (0, 0.6, 0.8). Check: 0.36 + 0.64 = 1.' },
    { type: 'callout', kind: 'intuition', title: 'Why unit length is so convenient', html: `<p>If d is a unit vector, then <code>t · d</code> has length exactly t. So when a ray with a unit direction travels t, it has gone t units of distance. "The hit is at t = 4" then literally means "4 units away". Every ray direction in this course is normalized for that reason.</p>` },
    { type: 'callout', kind: 'warn', title: 'NaN: the zero vector has no direction', html: `<p>Normalizing (0, 0, 0) divides 0 by 0, which in JavaScript (and on the GPU) gives <code>NaN</code>, "not a number". NaN spreads: every calculation that touches it becomes NaN too, and the pixel turns black or magenta. If a direction could be zero, check its length first. (The built-in <code>normalize</code> returns the vector unchanged when its length is 0.)</p>` },
    { type: 'code', id: 'my-vectors', title: 'Your own vector library', canvas: [320, 180],
      task: `<p>Write five functions for 3D vectors (arrays of three numbers). Return <b>new</b> arrays; do not change the inputs.</p>
<ul><li><code>add(a, b)</code> and <code>sub(a, b)</code>, component by component;</li>
<li><code>scale(a, s)</code>: multiply each component by the number <code>s</code>;</li>
<li><code>length(a)</code>: √(x² + y² + z²);</li>
<li><code>normalize(a)</code>: <code>a</code> divided by its length.</li></ul>
<p>Your functions replace the built-in ones of the same name. When they work, the drawing shows a starburst of 36 rays, all exactly the same length, built from arrows of three different lengths.</p>`,
      starter: `function add(a, b) {
  return [0, 0, 0];   // TODO
}

function sub(a, b) {
  return [0, 0, 0];   // TODO
}

function scale(a, s) {
  return [0, 0, 0];   // TODO: multiply each component by s
}

function length(a) {
  return 0;           // TODO: Pythagoras in 3D
}

function normalize(a) {
  return a;           // TODO: divide by length(a)
}

log('add      ', add([1, 2, 3], [4, 5, 6]));
log('length   ', length([2, 3, 6]));
log('normalize', normalize([0, 3, 4]));

draw((ctx, w, h) => {
  ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
  const c = [w / 2, h / 2, 0];
  for (let i = 0; i < 36; i++) {
    const ang = i / 36 * 2 * Math.PI;                                   // 36 directions round a circle
    const raw = scale([Math.cos(ang), Math.sin(ang), 0], 1 + i % 3);   // three different lengths (cos, sin: lesson 3)
    const tip = add(c, scale(normalize(raw), 70));                      // ...all made 70 long
    ctx.strokeStyle = 'hsl(' + i * 10 + ', 90%, 60%)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
  }
});`,
      solution: `function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function length(a) {
  return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
}

function normalize(a) {
  const l = length(a);
  return [a[0] / l, a[1] / l, a[2] / l];
}

log('add      ', add([1, 2, 3], [4, 5, 6]));
log('length   ', length([2, 3, 6]));
log('normalize', normalize([0, 3, 4]));

draw((ctx, w, h) => {
  ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
  const c = [w / 2, h / 2, 0];
  for (let i = 0; i < 36; i++) {
    const ang = i / 36 * 2 * Math.PI;
    const raw = scale([Math.cos(ang), Math.sin(ang), 0], 1 + i % 3);
    const tip = add(c, scale(normalize(raw), 70));
    ctx.strokeStyle = 'hsl(' + i * 10 + ', 90%, 60%)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
  }
});`,
      hints: ['Component by component: <code>return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];</code> and the same shape for <code>sub</code> and <code>scale</code>.', '<code>Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])</code>', 'In <code>normalize</code>, compute <code>const l = length(a);</code> once, then divide each component by <code>l</code>.'],
      slots: [
        { find: `function add(a, b) {
  return [0, 0, 0];   // TODO`, options: ['function add(a, b) {\n  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];', 'function add(a, b) {\n  return [a[0] * b[0], a[1] * b[1], a[2] * b[2]];', 'function add(a, b) {\n  return [a[0] + b[2], a[1] + b[1], a[2] + b[0]];', 'function add(a, b) {\n  return [a[0] + b[0], a[1] + b[1]];'] },
        { find: `function sub(a, b) {
  return [0, 0, 0];   // TODO`, options: ['function sub(a, b) {\n  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];', 'function sub(a, b) {\n  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];', 'function sub(a, b) {\n  return [a[0] / b[0], a[1] / b[1], a[2] / b[2]];', 'function sub(a, b) {\n  return [a[0] - b[0], a[1] - b[1]];'] },
        { find: `  return [0, 0, 0];   // TODO: multiply each component by s`, options: ['return [a[0] * s, a[1] * s, a[2] * s];', 'return [a[0] + s, a[1] + s, a[2] + s];', 'return [a[0] / s, a[1] / s, a[2] / s];', 'return [a[0] * s, a[1], a[2]];'] },
        { find: `  return 0;           // TODO: Pythagoras in 3D`, options: ['return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);', 'return a[0] * a[0] + a[1] * a[1] + a[2] * a[2];', 'return Math.sqrt(a[0] * a[0] + a[1] * a[1]);', 'return Math.sqrt(a[0] + a[1] + a[2]);'] },
        { find: `  return a;           // TODO: divide by length(a)`, options: ['const l = length(a);\nreturn [a[0] / l, a[1] / l, a[2] / l];', 'const l = length(a);\nreturn [a[0] * l, a[1] * l, a[2] * l];', 'const l = a[0] + a[1] + a[2];\nreturn [a[0] / l, a[1] / l, a[2] / l];', 'const l = Math.max(a[0], a[1], a[2]);\nreturn [a[0] / l, a[1] / l, a[2] / l];'] },
      ],
      check: `expect(near(add([1, 2, 3], [4, 5, 6]), [5, 7, 9]), 'add([1,2,3], [4,5,6]) = [5, 7, 9]');
expect(near(sub([5, 7, 9], [4, 5, 6]), [1, 2, 3]), 'sub([5,7,9], [4,5,6]) = [1, 2, 3]');
expect(near(scale([1, -2, 3], 2), [2, -4, 6]) && near(scale([1, -2, 3], -1), [-1, 2, -3]), 'scale([1,-2,3], 2) = [2, -4, 6], and scaling by -1 flips the arrow');
expect(near(length([2, 3, 6]), 7) && near(length([3, 4, 0]), 5), 'length([2,3,6]) = 7 and length([3,4,0]) = 5');
expect(near(normalize([0, 0, -5]), [0, 0, -1]) && near(normalize([0, 3, 4]), [0, 0.6, 0.8]), 'normalize([0,0,-5]) = [0, 0, -1] and normalize([0,3,4]) = [0, 0.6, 0.8]');
expect(near(length(normalize([1, 2, 3])), 1), 'a normalized vector has length 1');
const keep = [1, 2, 3]; add(keep, [1, 1, 1]); scale(keep, 5); normalize(keep);
expect(near(keep, [1, 2, 3]), 'the input arrays are not modified');`,
    },
    { type: 'quiz', q: 'What is normalize((0, 3, 4))?', options: [
      { text: '(0, 1, 1)', why: 'Its length is √2, not 1. Normalizing divides every component by the same number (the length), so the proportions stay 3 : 4.' },
      { text: '(0, 3/7, 4/7)', why: 'That divides by 3 + 4 = 7. Length is √(3² + 4²) = 5, not the sum.' },
      '(0, 0.6, 0.8)',
      { text: '(0, 0.75, 1)', why: 'That divides by the largest component. Its length is 1.25.' },
    ], answer: 2, explain: 'The length is √(0 + 9 + 16) = 5, so the unit vector is (0, 3/5, 4/5) = (0, 0.6, 0.8). Check: 0.36 + 0.64 = 1.' },

    { type: 'h', text: 'Distances make pictures' },
    { type: 'text', html: `<p>With <code>length</code> and <code>sub</code> you can measure the distance from any pixel to any point: <code>length(sub(p, c))</code>. Distance alone is enough to paint surprisingly beautiful things. Treat each pixel centre as a 3D point <code>[x + 0.5, y + 0.5, 0]</code>: the picture lies flat at z = 0.</p>
<p>A soft glow is bright at its centre and fades with distance. How fast should it fade? Drag the marker away from the centre and change the glow's radius r.</p>` },
    { type: 'widget', title: 'How a glow fades', caption: 'Top: a slice through the glow, from its centre (left) outwards. Bottom: the same brightness as a curve. Drag the marker to change the distance d; the dashed green line marks d = r.', setup(el, api) {
      const DMAX = 120, COL = [1, 0.55, 0.2];
      const st = { r: 20, d: 30 };
      let ro, geo = null;
      const bright = d => 1 / (1 + (d / st.r) * (d / st.r));
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), nrm = api.css('--nrm'), ray = api.css('--ray'), ok = api.css('--ok'), line = api.css('--line');
        const x0 = 40, x1 = W - 16, sh = 44, sy = 22, yc0 = sy + sh + 30, yc1 = H - 28;
        const X = d => x0 + d / DMAX * (x1 - x0), Y = b => yc1 - b * (yc1 - yc0);
        geo = { x0, x1, X, Y };
        for (let i = 0; i <= x1 - x0; i++) {
          const b = bright(i / (x1 - x0) * DMAX), s = COL.map(c => Math.round(255 * api.v.toSRGB(c * b)));
          g.fillStyle = `rgb(${s[0]},${s[1]},${s[2]})`; g.fillRect(x0 + i, sy, 1.5, sh);
        }
        g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(x0, sy, x1 - x0, sh);
        api.text(g, 'centre', x0, sy - 10, mute, 'left', 11);
        api.line(g, [x0, yc1], [x1, yc1], mute, 1); api.line(g, [x0, yc1], [x0, yc0], mute, 1);
        [0, 0.5, 1].forEach(b => { api.line(g, [x0 - 4, Y(b)], [x0, Y(b)], mute, 1); api.text(g, String(b), x0 - 7, Y(b), mute, 'right', 11); });
        api.line(g, [x0, Y(0.5)], [x1, Y(0.5)], line, 1, [3, 4]);
        [0, 30, 60, 90, 120].forEach(d => api.text(g, String(d), X(d), yc1 + 13, mute, 'center', 11));
        api.text(g, 'd (pixels) →', x1, yc1 - 10, mute, 'right', 11);
        if (st.r <= DMAX) { api.line(g, [X(st.r), sy], [X(st.r), yc1], ok, 1.5, [5, 4]); api.text(g, 'd = r', X(st.r) + 5, yc0 + 4, ok, 'left', 11, 700); }
        g.strokeStyle = nrm; g.lineWidth = 2.5; g.beginPath();
        for (let i = 0; i <= 240; i++) { const d = i / 240 * DMAX; i ? g.lineTo(X(d), Y(bright(d))) : g.moveTo(X(d), Y(bright(d))); }
        g.stroke();
        const b = bright(st.d);
        api.line(g, [X(st.d), sy - 4], [X(st.d), sy + sh + 4], ink, 2);
        api.line(g, [X(st.d), Y(b)], [X(st.d), yc1], ray, 1.5, [3, 3]);
        api.knob(g, [X(st.d), Y(b)], ray);
        const q = st.d / st.r, sw = COL.map(c => Math.round(255 * api.v.toSRGB(c * b)));
        if (ro) ro.innerHTML = `d = <b>${st.d.toFixed(1)}</b> px, r = <b>${st.r}</b> → d / r = ${q.toFixed(2)} → (d / r)² = ${(q * q).toFixed(2)} → brightness = 1 / (1 + ${(q * q).toFixed(2)}) = <b>${b.toFixed(3)}</b> <span style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;border:1px solid var(--line);background:rgb(${sw.join(',')})"></span><br><span style="color:var(--mute)">at d = 0 it is 1; at d = r it is exactly 1 / (1 + 1) = 0.5; at d = 2r it is 1 / (1 + 4) = 0.2</span>`;
      }, { height: 300 });
      const set = x => { if (!geo) return; st.d = Math.max(0, Math.min(DMAX, (x - geo.x0) / (geo.x1 - geo.x0) * DMAX)); };
      api.drag(f, () => geo ? [{ x: geo.X(st.d), y: geo.Y(bright(st.d)), set: x => set(x) }] : [], { onEmpty: x => { set(x); f.redraw(); } });
      const c = api.controls(el);
      c.slider({ label: 'glow radius r', min: 5, max: 60, step: 1, value: st.r, format: v => v + ' px', onInput: v => { st.r = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>The rule you just played with, written as a formula:</p>` },
    { type: 'math', formula: `brightness = 1 / ( 1 + (<span class="hl">d</span> / r)² )`, legend: [
      ['d', 'distance from the pixel centre to the glow\'s centre, in pixels'],
      ['r', 'the glow radius: at d = r the brightness has dropped to exactly 1/2'],
    ], caption: 'At d = 0 this is 1. Far away it falls off like 1/d², the same way light from a small lamp fades with distance (a story for lesson 7).' },
    { type: 'code', id: 'glow', title: 'A soft glow', canvas: [320, 180],
      prelude: VECLIB2,
      task: `<p>Complete <code>glow(x, y)</code>: compute the distance <code>d</code> from the pixel centre <code>[x + 0.5, y + 0.5, 0]</code> to <code>C</code>, the brightness with <code>r = 20</code> using the formula above, and return the colour <code>[1, 0.55, 0.2]</code> scaled by that brightness. The image is shown with <code>gamma: true</code>, so you compute in linear light, as you learnt in lesson 1.</p>`,
      starter: `const C = [width / 2, height / 2, 0];   // centre of the glow

function glow(x, y) {
  const p = [x + 0.5, y + 0.5, 0];
  // TODO: distance from p to C  (use sub and length)
  const d = 0;
  // TODO: brightness = 1 / (1 + (d / 20) squared)
  const b = 1;
  return scale([1, 0.55, 0.2], b);
}

render(glow, { gamma: true });`,
      solution: `const C = [width / 2, height / 2, 0];

function glow(x, y) {
  const p = [x + 0.5, y + 0.5, 0];
  const d = length(sub(p, C));               // distance to the centre
  const b = 1 / (1 + (d / 20) * (d / 20));    // 1 at the centre, 1/2 at d = 20
  return scale([1, 0.55, 0.2], b);
}

render(glow, { gamma: true });`,
      hints: ['<code>const d = length(sub(p, C));</code>', '<code>const b = 1 / (1 + (d / 20) * (d / 20));</code>'],
      slots: [
        { find: `  // TODO: distance from p to C  (use sub and length)
  const d = 0;`, options: ['const d = length(sub(p, C));', 'const d = sub(p, C);', 'const d = length(p) - length(C);', 'const d = length(sub(p, C)) / width;'] },
        { find: `  // TODO: brightness = 1 / (1 + (d / 20) squared)
  const b = 1;`, options: ['const b = 1 / (1 + (d / 20) * (d / 20));', 'const b = 1 / (1 + d / 20);', 'const b = 1 - (d / 20) * (d / 20);', 'const b = (d / 20) * (d / 20);'] },
      ],
      check: `expect(typeof glow === 'function', 'glow(x, y) is defined');
const X = Math.floor(width / 2), Y = Math.floor(height / 2);
expect(near(glow(X, Y), [1, 0.55, 0.2], 0.01), 'at the centre the glow is the full colour [1, 0.55, 0.2]');
const g20 = glow(X + 20, Y);
expect(near(g20[0], 0.49, 0.03), 'about 20 pixels to the right the brightness is about 1/2');
expect(near(glow(X, Y + 20)[0], g20[0], 0.03), 'the glow is round: 20 px down is as bright as 20 px right');
expect(glow(X + 150, Y)[0] < 0.02, '150 pixels away it is almost dark');`,
    },
    { type: 'callout', kind: 'try', title: 'Three lamps again', html: `<p>Remember the additive lamps from lesson 1? Add three glows: <code>return add(add(scale([1, 0, 0], b1), scale([0, 1, 0], b2)), scale([0, 0, 1], b3));</code> with three different centres. Where they overlap you get yellow, cyan, magenta and white, and since you are working in linear light with <code>gamma: true</code>, the mixing is physically right.</p>` },
    { type: 'text', html: `<p>One more twist on distance. Instead of "how far from the centre", ask "how far from the <i>edge</i> of a circle, and am I inside or outside?" Drag the point p in and out of the circle and watch the last number of the readout.</p>` },
    { type: 'widget', title: 'Inside or outside?', caption: 'Drag p (orange) and the centre c (blue); change the radius. The orange part of the line is the distance from the edge to p.', setup(el, api) {
      const st = { c: [-0.5, 0], p: [2.5, 1], r: 2 };
      let ro, geo = null;
      const snap = v => Math.round(v * 10) / 10;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const u = Math.min(W / 11, H / 7.5), O = [W / 2, H / 2];
        geo = { u, O };
        const S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const line = api.css('--line'), mute = api.css('--mute'), nrm = api.css('--nrm'), ray = api.css('--ray'), ok = api.css('--ok'), ink = api.css('--ink');
        for (let i = -12; i <= 12; i++) { api.line(g, S([i, -8]), S([i, 8]), line, 1); api.line(g, S([-12, i]), S([12, i]), line, 1); }
        const { c, p, r } = st;
        api.circle(g, S(c), r * u, nrm, null, 2);
        g.fillStyle = nrm; g.globalAlpha = 0.12; g.beginPath(); g.arc(S(c)[0], S(c)[1], r * u, 0, 2 * Math.PI); g.fill(); g.globalAlpha = 1;
        const dx = p[0] - c[0], dy = p[1] - c[1], L = Math.hypot(dx, dy), sd = L - r;
        const e = L > 1e-9 ? [c[0] + dx / L * r, c[1] + dy / L * r] : [c[0] + r, c[1]];
        api.line(g, S(c), S(p), mute, 1.5, [4, 4]);
        api.line(g, S(e), S(p), sd < 0 ? nrm : ray, 4);
        api.circle(g, S(e), 4, null, ok);
        api.knob(g, S(c), nrm); api.knob(g, S(p), ray);
        api.text(g, 'c', S(c)[0] - 12, S(c)[1] + 14, nrm, 'right', 14, 700);
        api.text(g, 'p', S(p)[0] + 12, S(p)[1] - 12, ray, 'left', 14, 700);
        api.text(g, 'sd = ' + (sd >= 0 ? '+' : '') + sd.toFixed(2), S(p)[0] + 12, S(p)[1] + 14, ink, 'left', 13, 700);
        const verdict = Math.abs(sd) < 0.05 ? '<b>on the edge</b>' : sd < 0 ? `negative: <b>inside</b>, ${(-sd).toFixed(2)} from the edge` : `positive: <b>outside</b>, ${sd.toFixed(2)} from the edge`;
        if (ro) ro.innerHTML = `p − c = (${fmt2(p[0])} − ${fmt2(c[0])}, ${fmt2(p[1])} − ${fmt2(c[1])}) = ${vs2([dx, dy])}<br>|p − c| = √(${fmt2(dx)}² + ${fmt2(dy)}²) = <b>${L.toFixed(2)}</b> (distance to the centre)<br>|p − c| − r = ${L.toFixed(2)} − ${fmt2(r)} = <b>${(sd >= 0 ? '+' : '') + sd.toFixed(2)}</b> → ${verdict}`;
      }, { height: 320 });
      api.drag(f, () => {
        if (!geo) return [];
        const { u, O } = geo, S = p => [O[0] + p[0] * u, O[1] - p[1] * u], Wd = (x, y) => [snap((x - O[0]) / u), snap((O[1] - y) / u)];
        return [
          { x: S(st.p)[0], y: S(st.p)[1], set(x, y) { st.p = Wd(x, y); } },
          { x: S(st.c)[0], y: S(st.c)[1], set(x, y) { st.c = Wd(x, y); } },
        ];
      });
      const c = api.controls(el);
      c.slider({ label: 'radius r', min: 0.5, max: 3.5, step: 0.1, value: st.r, format: v => v.toFixed(1), onInput: v => { st.r = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>That number is a [[signed distance]]: the distance to the <i>edge</i> of a circle, negative inside. For a circle with centre c and radius r it is simply <code>|p − c| − r</code>. This tiny function describes the whole shape: its sign says inside or outside, its size says how far from the edge. The same formula with 3D points describes a sphere. Whole scenes can be modelled from such functions; this course takes another road (it solves for the exact point where a ray hits a shape), but you will draw shapes from distances again on the GPU in lesson 17.</p>` },
    { type: 'math', formula: `sd(p) = |<span class="hl">p</span> − c| − r`, legend: [
      ['p', 'the point being tested (a pixel centre, or any 3D point)'],
      ['c, r', 'centre and radius of the circle (or sphere)'],
      ['sd(p)', 'negative inside, 0 on the edge, positive outside; its size is the distance to the edge'],
    ], caption: 'Example: c = (0, 0, 0), r = 5. p = (8, 0, 0) gives 3 (outside); p = (0, 0, 0) gives −5 (deepest inside); p = (3, 4, 0) gives 0 (on the edge).' },
    { type: 'code', id: 'rings', title: 'Signed distance rings', canvas: [320, 180],
      prelude: VECLIB2,
      task: `<p>Write <code>sdCircle(p, c, r)</code> returning the signed distance from point <code>p</code> to a circle with centre <code>c</code> and radius <code>r</code>. The starter paints it the classic way: blue inside, orange outside, dark near the edge, rings every few pixels that follow the shape, and a white line exactly on the edge. Then play: move <code>C</code>, change <code>R</code>.</p>`,
      starter: `const C = [width / 2, height / 2, 0], R = 0.3 * height;

function sdCircle(p, c, r) {
  // TODO: distance from p to c, minus the radius
  return 0;
}

render((x, y) => {
  const d = sdCircle([x + 0.5, y + 0.5, 0], C, R);
  let col = d < 0 ? [0.35, 0.6, 1.0] : [1.0, 0.55, 0.2];    // inside blue, outside orange
  col = scale(col, 1 - Math.exp(-0.04 * Math.abs(d)));      // darker near the edge
  col = scale(col, 0.75 + 0.25 * Math.cos(0.6 * d));         // rings that follow the shape
  if (Math.abs(d) < 1) col = [1, 1, 1];                       // the edge itself
  return col;
});`,
      solution: `const C = [width / 2, height / 2, 0], R = 0.3 * height;

function sdCircle(p, c, r) {
  return length(sub(p, c)) - r;   // negative inside, positive outside
}

render((x, y) => {
  const d = sdCircle([x + 0.5, y + 0.5, 0], C, R);
  let col = d < 0 ? [0.35, 0.6, 1.0] : [1.0, 0.55, 0.2];
  col = scale(col, 1 - Math.exp(-0.04 * Math.abs(d)));
  col = scale(col, 0.75 + 0.25 * Math.cos(0.6 * d));
  if (Math.abs(d) < 1) col = [1, 1, 1];
  return col;
});`,
      hints: ['The distance from p to c is <code>length(sub(p, c))</code>.', '<code>return length(sub(p, c)) - r;</code>'],
      slots: [
        { find: `  // TODO: distance from p to c, minus the radius
  return 0;`, options: ['return length(sub(p, c)) - r;', 'return r - length(sub(p, c));', 'return length(sub(p, c));', 'return length(p) - length(c) - r;'] },
      ],
      check: `expect(typeof sdCircle === 'function', 'sdCircle(p, c, r) is defined');
expect(near(sdCircle([8, 0, 0], [0, 0, 0], 5), 3), 'a point 8 from the centre of a radius-5 circle is 3 outside');
expect(near(sdCircle([0, 0, 0], [0, 0, 0], 5), -5), 'the centre is 5 inside: -5');
expect(near(sdCircle([3, 4, 0], [0, 0, 0], 5), 0), '(3, 4) is exactly on the edge of a radius-5 circle: 0');
expect(near(sdCircle([11, 12, 10], [10, 10, 8], 1), 2), 'works in 3D and with any centre: |(1, 2, 2)| - 1 = 2');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Combining shapes is one line', html: `<p>Signed distances compose beautifully. The union of two circles is <code>Math.min(d1, d2)</code>; their intersection is <code>Math.max(d1, d2)</code>; cutting one out of the other is <code>Math.max(d1, -d2)</code>. Try it in the exercise. Inigo Quilez, a co-creator of Shadertoy, has built entire animated landscapes and characters from formulas like these.</p>` },

    { type: 'h', text: 'Walking along a ray' },
    { type: 'text', html: `<p>Now the idea the whole course stands on. A [[ray]] starts at a point <b>o</b> (the ray's own origin, which can be anywhere, not only at the world's (0, 0, 0)) and travels in a unit direction <b>d</b>. Where is it after travelling a distance <b>t</b>? Ride it: slide t and watch the point move one unit per step of t.</p>` },
    { type: 'widget', title: 'Ride the ray', caption: 'Drag the start point o, and drag the small handle to aim d (it is always normalized). Slide t or press play. The dots mark t = 1, 2, 3…, one unit apart. The ray reports where it crosses the wall x = 3.', setup(el, api) {
      const st = { o: [-4, -1.5], d: api.v.normalize([1, 0.45, 0]).slice(0, 2), t: 3, playing: false };
      let ro, geo = null, tsl;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const u = Math.min(W / 14, H / 8), O = [W / 2, H / 2];
        geo = { u, O };
        const S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const line = api.css('--line'), mute = api.css('--mute'), nrm = api.css('--nrm'), ray = api.css('--ray'), ok = api.css('--ok'), vio = api.css('--vio');
        for (let i = -12; i <= 12; i++) { api.line(g, S([i, -8]), S([i, 8]), line, 1); api.line(g, S([-12, i]), S([12, i]), line, 1); }
        api.line(g, S([3, -8]), S([3, 8]), nrm, 4);
        api.text(g, 'wall x = 3', S([3, 3.3])[0] + 8, S([3, 3.3])[1], nrm, 'left', 12, 700);
        const { o, d, t } = st;
        api.line(g, S(o), S([o[0] + d[0] * 30, o[1] + d[1] * 30]), mute, 1.2, [5, 5]);
        for (let k = 1; k <= 14; k++) { const q = S([o[0] + d[0] * k, o[1] + d[1] * k]); api.circle(g, q, 2.5, null, mute); if (k <= 6) api.text(g, String(k), q[0], q[1] + 12, mute, 'center', 10); }
        const p = [o[0] + d[0] * t, o[1] + d[1] * t];
        api.line(g, S(o), S(p), ray, 3);
        let th = Infinity;
        if (Math.abs(d[0]) > 1e-9) { const tt = (3 - o[0]) / d[0]; if (tt > 0) th = tt; }
        if (th < Infinity) { const hp = S([o[0] + d[0] * th, o[1] + d[1] * th]); api.circle(g, hp, 7, ok, null, 2.5); }
        api.arrow(g, S(o), S([o[0] + d[0] * 1.5, o[1] + d[1] * 1.5]), vio, 2.5);
        api.knob(g, S([o[0] + d[0] * 1.5, o[1] + d[1] * 1.5]), vio);
        api.knob(g, S(o), nrm);
        api.text(g, 'o', S(o)[0] - 12, S(o)[1] + 12, nrm, 'right', 14, 700);
        api.text(g, 'd', S([o[0] + d[0] * 1.5, o[1] + d[1] * 1.5])[0], S([o[0] + d[0] * 1.5, o[1] + d[1] * 1.5])[1] - 16, vio, 'center', 14, 700);
        api.circle(g, S(p), 7, null, ray);
        api.text(g, 'p(t)', S(p)[0] + 10, S(p)[1] - 14, ray, 'left', 13, 700);
        if (ro) ro.innerHTML = `p(${t.toFixed(2)}) = o + t·d = (${fmt2(o[0])}, ${fmt2(o[1])}) + ${t.toFixed(2)}·(${d[0].toFixed(3)}, ${d[1].toFixed(3)}) = <b>(${fmt2(p[0])}, ${fmt2(p[1])})</b><br>` +
          (th < Infinity ? `hits the wall when o<sub>x</sub> + t·d<sub>x</sub> = 3 → t = (3 − ${fmt2(o[0])}) / ${d[0].toFixed(3)} = <b>${th.toFixed(3)}</b>` + (t >= th ? ' <span style="color:var(--ok)">(already past it)</span>' : '') : `<span style="color:var(--mute)">never reaches the wall: it is moving away from it (or parallel)</span>`);
      }, { height: 340 });
      api.drag(f, () => {
        if (!geo) return [];
        const { u, O } = geo, S = p => [O[0] + p[0] * u, O[1] - p[1] * u], W2 = p => [(p[0] - O[0]) / u, (O[1] - p[1]) / u];
        const hd = S([st.o[0] + st.d[0] * 1.5, st.o[1] + st.d[1] * 1.5]);
        return [
          { x: hd[0], y: hd[1], set(x, y) { const w = W2([x, y]), v = [w[0] - st.o[0], w[1] - st.o[1]], l = Math.hypot(v[0], v[1]); if (l > 1e-3) st.d = [v[0] / l, v[1] / l]; } },
          { x: S(st.o)[0], y: S(st.o)[1], set(x, y) { const w = W2([x, y]); st.o = [Math.round(w[0] * 10) / 10, Math.round(w[1] * 10) / 10]; } },
        ];
      });
      const c = api.controls(el);
      tsl = c.slider({ label: 't', min: 0, max: 12, step: 0.01, value: st.t, onInput: v => { st.t = v; st.playing = false; f.redraw(); } });
      c.button({ label: 'play', primary: true, onClick: () => { st.t = 0; st.playing = true; } });
      api.loop(dt => { if (!st.playing) return; st.t = Math.min(12, st.t + dt * 2.5); if (st.t >= 12) st.playing = false; tsl.set(st.t); f.redraw(); });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>Each unit of t moves you by one copy of d, so after t units you have moved by t · d. Start at o, add that move: the first line of the readout. As a formula:</p>` },
    { type: 'math', formula: `p(<span class="hl">t</span>) = <span class="hb">o</span> + <span class="hl">t</span> · <span class="hv">d</span>`, legend: [
      ['o', 'the ray\'s starting point (for camera rays: the eye)'],
      ['d', 'the ray\'s direction, a unit vector'],
      ['t', 'how far along the ray, a number ≥ 0; with unit d it is the distance travelled'],
      ['p(t)', 'the point reached'],
    ], caption: 'point + number · direction = point. Every ray–object test in this course answers one question: for which t does p(t) land on the object?' },
    { type: 'text', html: `<p>Look at how the widget found the wall: it wrote the ray's x component, <code>o<sub>x</sub> + t·d<sub>x</sub></code>, set it equal to 3, and solved for t. That is the entire recipe for ray tracing a flat surface. Let us do it for a floor, the horizontal plane <code>y = −1</code>, one unit below the eye.</p>
<p>Picture an imaginary screen hanging 1 unit in front of the eye. Each pixel sends a ray from the eye through its own spot on that screen. Below is the view from the side: the slider moves the spot up and down the screen, and the readout solves for the floor with live numbers.</p>` },
    { type: 'widget', title: 'Aim a ray at the floor', caption: 'Side view: the eye on the left looks to the right (down −z). The violet bar is the imaginary screen, the orange ray passes through the pixel spot on it. Faint rays show evenly spaced pixel rows: watch where they land.', setup(el, api) {
      const ZV = 12, YTOP = 2.5, YBOT = -1.5;
      const st = { v: -0.25, eye: 0, fan: true };
      let ro;
      const dirOf = v => { const l = Math.hypot(v, 1); return [v / l, -1 / l]; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), ok = api.css('--ok'), vio = api.css('--vio'), nrm = api.css('--nrm'), line = api.css('--line');
        const L = 30, k = Math.min((W - L - 16) / ZV, (H - 40) / (YTOP - YBOT)), oy = (H - (YTOP - YBOT) * k) / 2;
        const S = (fwd, y) => [L + fwd * k, oy + (YTOP - y) * k];
        for (let i = 0; i < ZV; i++) { g.fillStyle = i % 2 ? line : mute; g.globalAlpha = 0.35; const a = S(i, -1), b = S(i + 1, YBOT); g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); g.globalAlpha = 1; }
        api.line(g, S(0, -1), S(ZV, -1), nrm, 2.5);
        for (let i = 2; i <= ZV; i += 2) api.text(g, 'z = −' + i, S(i, -1)[0], S(i, -1)[1] + 14, mute, 'center', 10);
        api.text(g, 'floor y = −1', S(ZV, -1)[0], S(ZV, -1)[1] - 10, nrm, 'right', 11, 700);
        const E = S(0, st.eye);
        api.line(g, S(1, st.eye - 0.5), S(1, st.eye + 0.5), vio, 4);
        api.text(g, 'screen', S(1, st.eye + 0.5)[0], S(1, st.eye + 0.5)[1] - 10, vio, 'center', 11, 600);
        const hitT = v => { const d = dirOf(v); return d[0] < 0 ? (-1 - st.eye) / d[0] : Infinity; };
        if (st.fan) for (let i = 1; i <= 10; i++) {
          const v = -i * 0.05, d = dirOf(v), t = hitT(v), tt = Math.min(t, 60);
          api.line(g, E, S(-d[1] * tt, st.eye + d[0] * tt), line, 1);
          if (t < Infinity && -d[1] * t <= ZV) api.circle(g, S(-d[1] * t, -1), 3, null, mute);
        }
        const d = dirOf(st.v), t = hitT(st.v), tt = Math.min(t, 60);
        api.line(g, E, S(-d[1] * tt, st.eye + d[0] * tt), ray, 2.5);
        api.circle(g, S(1, st.eye + st.v), 5, null, ray);
        api.circle(g, E, 6, null, ink);
        api.text(g, 'eye', E[0] - 2, E[1] - 12, ink, 'center', 11, 700);
        const n3 = x => (Math.abs(x) < 0.0005 ? 0 : x).toFixed(3);
        let txt = `pixel spot v = <b>${st.v.toFixed(2)}</b> → d = normalize(0, ${st.v.toFixed(2)}, −1) = (0, ${n3(d[0])}, ${n3(d[1])})<br>`;
        if (t < Infinity) {
          const fwd = -d[1] * t;
          api.circle(g, S(Math.min(fwd, ZV), -1), 7, ok, null, 2.5);
          if (fwd > ZV) api.text(g, '→ lands at z = −' + fwd.toFixed(1), S(ZV, -1)[0], S(ZV, -1)[1] - 26, ok, 'right', 12, 700);
          txt += `solve o.y + t · d.y = −1 → t = (−1 − ${st.eye.toFixed(1)}) / ${n3(d[0])} = <b>${t.toFixed(2)}</b><br>p = o + t · d = (0, −1, ${n3(d[1] * t)}): the ray lands <b>${fwd.toFixed(2)}</b> units in front`;
        } else txt += `<span style="color:var(--bad)">d.y = ${n3(d[0])} is not negative: the ray goes level or up and never reaches the floor → sky (t = Infinity)</span>`;
        if (ro) ro.innerHTML = txt;
      }, { height: 300 });
      const c = api.controls(el);
      c.slider({ label: 'pixel spot on the screen v', min: -0.5, max: 0.5, step: 0.01, value: st.v, format: v => v.toFixed(2), onInput: v => { st.v = v; f.redraw(); } });
      c.slider({ label: 'eye height o.y', min: 0, max: 2, step: 0.1, value: st.eye, format: v => v.toFixed(1), onInput: v => { st.eye = v; f.redraw(); } });
      c.check({ label: 'show evenly spaced pixel rows', value: true, onChange: v => { st.fan = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>Move v from −0.5 towards 0. The landing spot runs away faster and faster: the faint rays are evenly spaced on the screen, but their landing dots spread out more and more. Now the same steps in words.</p>` },
    { type: 'steps', title: 'Where does a ray reach the floor y = −1?', items: [
      { title: 'Only the height matters', html: '<p>The floor is the set of all points with y = −1, whatever their x and z. So we only need the y component of the ray: <code>p(t).y = o.y + t · d.y</code>.</p>' },
      { title: 'Set it equal', html: '<p><code>o.y + t · d.y = −1</code>.</p>' },
      { title: 'Solve for t', html: '<p><code>t = (−1 − o.y) / d.y</code>. Example: eye at the origin looking 45° down, d = (0, −0.707, −0.707): t = (−1 − 0) / −0.707 = 1.414. The ray travels √2 units before touching the floor.</p>' },
      { title: 'Reject the impossible', html: '<p>If <code>d.y</code> is 0 the ray is parallel to the floor and never touches it (dividing would give Infinity or NaN). If t comes out negative, the floor is <i>behind</i> the ray: looking up from above the floor gives a negative t. In both cases: no hit, return <code>Infinity</code>.</p>' },
      { title: 'Find the point', html: '<p>Plug t back in: <code>p = o + t · d</code>. Its y is −1 (check it!), and its x and z tell you <i>where</i> on the floor you are, for example which checkerboard square.</p>' },
    ] },
    { type: 'code', id: 'floor', title: 'An endless checkered floor', canvas: [320, 180],
      prelude: VECLIB2,
      task: `<p>Write two functions:</p>
<ul><li><code>pointAt(o, d, t)</code>: the point <code>o + t · d</code>;</li>
<li><code>hitFloor(o, d)</code>: the distance <code>t</code> at which the ray reaches the floor <code>y = −1</code>, or <code>Infinity</code> if it never does (d.y is 0, or t would not be positive).</li></ul>
<p>The starter shoots one ray per pixel from the origin through the imaginary screen of the widget above: direction <code>[u, v, −1]</code> (the camera looks down −z; lesson 4 builds a proper camera). Careful: these <code>u</code> and <code>v</code> are not the 0…1 shares of lesson 0. They are the pixel's spot on that screen: 0 in the middle, negative to the left and down, both divided by <code>height</code> so the squares stay square. When your functions work you will see your checkerboard from lesson 1 lying on the ground, stretching to the horizon.</p>`,
      starter: `function pointAt(o, d, t) {
  return o;            // TODO: o + t * d   (use add and scale)
}

function hitFloor(o, d) {
  // TODO: if d[1] is 0 -> Infinity
  //       t = (-1 - o[1]) / d[1]
  //       positive t -> t, otherwise Infinity
  return Infinity;
}

const SKY_TOP = [0.25, 0.45, 0.9], SKY_LOW = [0.85, 0.9, 1.0];
render((x, y) => {
  const u = (x + 0.5 - width / 2) / height;       // left/right
  const v = (height / 2 - (y + 0.5)) / height;    // up/down (3D y points up!)
  const d = normalize([u, v, -1]);                 // camera looks down -z
  const sky = mix(SKY_LOW, SKY_TOP, Math.max(0, v) * 2);
  const t = hitFloor([0, 0, 0], d);
  if (t === Infinity) return sky;
  const p = pointAt([0, 0, 0], d, t);
  const square = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? 0.8 : 0.08;
  const fog = Math.exp(-0.03 * t);                 // far away fades into the sky
  return mix(sky, [square, square, square], fog);
}, { gamma: true });`,
      solution: `function pointAt(o, d, t) {
  return add(o, scale(d, t));
}

function hitFloor(o, d) {
  if (d[1] === 0) return Infinity;       // parallel: never reaches the floor
  const t = (-1 - o[1]) / d[1];          // solve o.y + t * d.y = -1
  return t > 0 ? t : Infinity;           // behind the ray does not count
}

const SKY_TOP = [0.25, 0.45, 0.9], SKY_LOW = [0.85, 0.9, 1.0];
render((x, y) => {
  const u = (x + 0.5 - width / 2) / height;
  const v = (height / 2 - (y + 0.5)) / height;
  const d = normalize([u, v, -1]);
  const sky = mix(SKY_LOW, SKY_TOP, Math.max(0, v) * 2);
  const t = hitFloor([0, 0, 0], d);
  if (t === Infinity) return sky;
  const p = pointAt([0, 0, 0], d, t);
  const square = (Math.floor(p[0]) + Math.floor(p[2])) % 2 === 0 ? 0.8 : 0.08;
  const fog = Math.exp(-0.03 * t);
  return mix(sky, [square, square, square], fog);
}, { gamma: true });`,
      hints: ['<code>pointAt</code> is one line: <code>return add(o, scale(d, t));</code>', 'In <code>hitFloor</code>: <code>const t = (-1 - o[1]) / d[1];</code>', 'Guard both ends: <code>if (d[1] === 0) return Infinity;</code> first, and finish with <code>return t &gt; 0 ? t : Infinity;</code>'],
      slots: [
        { find: `  return o;            // TODO: o + t * d   (use add and scale)`, options: ['return add(o, scale(d, t));', 'return scale(add(o, d), t);', 'return add(d, scale(o, t));', 'return sub(o, scale(d, t));'] },
        { find: `  // TODO: if d[1] is 0 -> Infinity
  //       t = (-1 - o[1]) / d[1]
  //       positive t -> t, otherwise Infinity
  return Infinity;`, options: ['if (d[1] === 0) return Infinity;\nconst t = (-1 - o[1]) / d[1];\nreturn t > 0 ? t : Infinity;', 'if (d[1] === 0) return Infinity;\nconst t = (1 + o[1]) / d[1];\nreturn t > 0 ? t : Infinity;', 'if (d[1] === 0) return Infinity;\nconst t = (-1 - o[1]) * d[1];\nreturn t > 0 ? t : Infinity;', 'if (d[1] === 0) return Infinity;\nconst t = (-1 - o[1]) / d[1];\nreturn t;'] },
      ],
      check: `expect(near(pointAt([1, 2, 3], [0, 0, -1], 4), [1, 2, -1]), 'from (1,2,3) going down -z for 4 units lands at (1, 2, -1)');
expect(near(pointAt([0, 0, 0], [0.6, 0.8, 0], 5), [3, 4, 0]), 'pointAt([0,0,0], [0.6,0.8,0], 5) = [3, 4, 0]');
expect(near(hitFloor([0, 0, 0], [0, -1, 0]), 1), 'looking straight down from the origin, the floor y = -1 is 1 away');
expect(near(hitFloor([0, 0, 0], [0, -Math.SQRT1_2, -Math.SQRT1_2]), Math.SQRT2), 'looking 45 degrees down, the floor is sqrt(2) = 1.414 away');
expect(near(hitFloor([0, 3, 0], [0, -1, 0]), 4), 'from height 3 looking down, the floor is 4 away');
expect(hitFloor([0, 0, 0], [0, 0.6, -0.8]) === Infinity, 'looking up, the ray never reaches the floor: Infinity');
expect(hitFloor([0, 0, 0], [0, 0, -1]) === Infinity, 'a ray parallel to the floor never reaches it: Infinity');
const d = [0.3, -0.4, -Math.sqrt(0.75)];
expect(near(pointAt([0, 0, 0], d, hitFloor([0, 0, 0], d))[1], -1), 'the point at the hit distance really is on the floor (y = -1)');`,
    },
    { type: 'callout', kind: 'intuition', title: 'Why the squares shrink towards the horizon', html: `<p>Nobody told the program about perspective. The rays fan out from one eye point, so rays aimed close to the horizon hit the floor very far away (t grows towards infinity as <code>d.y</code> approaches 0), and many floor squares crowd into a few pixels. Perspective is simply what straight rays from a single point produce. Notice also the jagged, flickering mess near the horizon: one ray per pixel cannot capture many squares per pixel. That is <b>aliasing</b>, and averaging many rays per pixel, the heart of path tracing, will cure it.</p>` },
    { type: 'quiz', q: 'A ray starts at o = (0, 2, 0) with direction d = (0, −0.6, −0.8). At which t does it reach the floor y = −1?', options: [
      { text: 't = 3', why: 'That is the height difference (2 − (−1) = 3), but the ray goes down only 0.6 per unit travelled, so it needs longer.' },
      't = 5',
      { text: 't = 1.8', why: 'That multiplies 3 by 0.6 instead of dividing.' },
      { text: 'It never reaches it', why: 'd.y is negative, so the ray goes down and must cross y = −1.' },
    ], answer: 1, explain: 't = (−1 − o.y) / d.y = (−1 − 2) / (−0.6) = 5. Check: p(5) = (0, 2 − 3, −4) = (0, −1, −4). It lands 4 units in front of the camera.' },

    { type: 'recap', items: [
      'A [[vector]] is [x, y, z]. It can be a [[point]] (a place) or a direction (a move); point − point = direction, point + direction = point.',
      'Our world is [[right-handed]]: x right, y up, z towards you. The camera looks down −z; "in front" means negative z.',
      'Add, subtract and scale work component by component. B − A is the arrow from A to B.',
      'Length is Pythagoras: |v| = √(x² + y² + z²). The distance between points is |B − A|.',
      'A [[unit vector]] has length 1 and is a pure direction. [[normalize|Normalize]] by dividing by the length; never normalize the zero vector.',
      'A ray is p(t) = o + t·d. Hitting a surface means solving for t, like t = (−1 − o.y) / d.y for the floor.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> two new ways to multiply vectors. The <b>dot product</b> measures how much two directions agree, which is exactly how much light a surface catches. The <b>cross product</b> builds a direction at a right angle to two others. With them you will shade your first sphere that looks truly round.</p>` },
  ],
});
}
