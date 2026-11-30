{
Course.glossary({
  'parameter t': 'The single number that picks a point on a ray: p(t) = o + t·d. t = 0 is the start, t = 2 is two units along (if d has length 1), negative t is behind the start.',
  'pinhole camera': 'A dark box with a tiny hole. Every point of the scene sends exactly one ray through the hole, so the back wall shows a sharp, upside-down image. Our virtual camera is an ideal pinhole.',
  'camera obscura': 'Latin for “dark room”: a room or box with a small hole that projects an inverted image of the outside world onto the opposite wall. The ancestor of every camera.',
  'image plane': 'The imaginary flat screen, one unit in front of the eye, that the pixels live on. A ray from the eye through a pixel on the image plane is that pixel’s ray.',
  'field of view': 'How wide an angle the camera sees, in degrees. In this course it is the vertical angle, from the bottom edge of the image to the top edge. Small = telephoto (zoomed in), large = wide angle.',
  'aspect ratio': 'Image width divided by height. 16:9 = 1.78. Needed so that a sphere comes out round and not stretched.',
  'normalized device coordinates': 'Pixel positions rescaled to run from −1 to +1 across the image, with (0, 0) in the centre. Independent of the resolution.',
  'camera frame': 'Three perpendicular unit arrows attached to the camera: forward (where it looks), right and up. Every pixel ray is built from them.',
  'orthonormal': 'A set of vectors that are all unit length and all perpendicular to each other, like the x, y, z axes. Dot products between them are 0, each with itself is 1.',
});

const CAMERA_SRC = `function makeCamera(pos, lookAt, fovDeg) {
  const forward = normalize(sub(lookAt, pos));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const tanHalf = Math.tan(fovDeg * PI / 360);   // tan(fov / 2), fov in radians = fovDeg * PI / 180
  return { pos, forward, right, up, tanHalf };
}

function cameraRay(cam, x, y) {
  const aspect = width / height;
  const u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  const v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  const d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)));
  return { o: cam.pos, d };
}`;

const n2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const n3 = v => (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3);
const vs = (a, f = n2) => '(' + a.map(f).join(', ') + ')';

Course.lesson({
  id: 'camera',
  num: 4,
  part: 'Ray tracing',
  title: 'Rays and a camera made of them',
  minutes: 60,
  summary: 'A ray is a start point plus a direction. A camera is a rule that gives every pixel its own ray. Build both, and paint your first sky.',
  goals: [
    'write a [[ray]] as p(t) = o + t·d and say what t means',
    'explain why a [[pinhole camera]] is the right model for a renderer',
    'turn a pixel (x, y) into a direction using [[normalized device coordinates]], [[aspect ratio]] and [[field of view]]',
    'build a [[camera frame]] from a position and a look-at point with cross products',
    'write <code>makeCamera</code> and <code>cameraRay</code>, which every later lesson uses',
  ],
  blocks: [
    { type: 'h', text: 'A ray: where it starts, where it goes' },
    { type: 'text', html: `<p>In lesson 0 we said a renderer follows light backwards: from the eye, through a pixel, into the [[scene]]. The thing we follow is a [[ray]]: a start point and a direction. That is all.</p>
<p>To talk about the points <i>on</i> the ray we need a way to name them. The trick is one number, <b>t</b>: start at the origin, walk <i>t</i> steps of the direction vector. t = 0 is the origin itself, t = 1 is one step, t = 3.5 is three and a half steps.</p>` },
    { type: 'math', formula: `p(<span class="hl">t</span>) = <span class="hb">o</span> + <span class="hl">t</span> · <span class="hv">d</span>`, legend: [
      ['p(t)', 'the point on the ray after walking t steps (a 3D position)'],
      ['o', 'the origin: where the ray starts (for camera rays, the eye)'],
      ['d', 'the direction: which way the ray goes. We always keep it at length 1 (a “unit vector”)'],
      ['t', 'the [[parameter t]]: how far along the ray. If |d| = 1, t is exactly the distance from o'],
    ], caption: 'In code: <code>add(o, mul(d, t))</code>. Three multiplications and three additions.' },
    { type: 'widget', title: 'Walk along a ray', caption: 'Drag the white dot (origin o) and the blue dot (direction d). Slide t. The ticks mark t = 1, 2, 3, … Negative t lies behind the origin (dashed): mathematically on the line, but not part of the ray. Tick the box to use a direction of length 2 and watch t stop meaning distance.', setup(el, api) {
      const st = { o: [-0.5, -0.9], ang: 0.28, t: 3.5, long: false };
      let S = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * S, Y0 - p[1] * S];
      const toW = (x, y) => [(x - X0) / S, (Y0 - y) / S];
      const dir = () => { const L = st.long ? 2 : 1; return [Math.cos(st.ang) * L, Math.sin(st.ang) * L]; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        S = Math.min(W / 13, H / 6.4); X0 = W / 2 - 5 * S; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio');
        for (let gx = -8; gx <= 16; gx++) api.line(g, toS([gx, -10]), toS([gx, 10]), line, 1);
        for (let gy = -6; gy <= 6; gy++) api.line(g, toS([-10, gy]), toS([20, gy]), line, 1);
        const o = st.o, d = dir();
        const P = t => [o[0] + d[0] * t, o[1] + d[1] * t];
        api.line(g, toS(o), toS(P(-40)), mute, 1.5, [5, 5]);
        api.line(g, toS(o), toS(P(40)), ray, 2.5);
        for (let k = -4; k <= 14; k++) {
          if (k === 0) continue;
          const q = toS(P(k));
          if (q[0] < -20 || q[0] > W + 20 || q[1] < -20 || q[1] > H + 20) continue;
          api.circle(g, q, 3, null, k < 0 ? mute : ray);
          api.text(g, String(k), q[0] + 2, q[1] + 13, k < 0 ? mute : ink, 'center', 11);
        }
        const p = P(st.t);
        api.arrow(g, toS(o), toS(P(1)), nrm, 3.5);
        api.circle(g, toS(p), 8, null, st.t < 0 ? mute : vio);
        api.text(g, `p(${st.t.toFixed(2)})`, toS(p)[0], toS(p)[1] - 18, st.t < 0 ? mute : vio, 'center', 13, 700);
        api.knob(g, toS(o), ink);
        api.text(g, 'o', toS(o)[0] - 14, toS(o)[1] - 12, ink, 'center', 14, 700);
        api.knob(g, toS(P(1)), nrm);
        api.text(g, 'd', toS(P(1))[0] + 2, toS(P(1))[1] - 16, nrm, 'center', 14, 700);
      }, { height: 300 });
      api.drag(f, () => {
        const a = toS(st.o), b = toS([st.o[0] + dir()[0], st.o[1] + dir()[1]]);
        return [
          { x: a[0], y: a[1], set(x, y) { st.o = toW(x, y); upd(); } },
          { x: b[0], y: b[1], set(x, y) { const w = toW(x, y); if (Math.hypot(w[0] - st.o[0], w[1] - st.o[1]) > 0.05) st.ang = Math.atan2(w[1] - st.o[1], w[0] - st.o[0]); upd(); } },
        ];
      });
      const c = api.controls(el);
      c.slider({ label: 't', min: -3, max: 10, step: 0.05, value: st.t, onInput: v => { st.t = v; f.redraw(); upd(); } });
      c.check({ label: 'direction of length 2 (not normalized)', value: false, onChange: v => { st.long = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const d = dir(), p = [st.o[0] + d[0] * st.t, st.o[1] + d[1] * st.t];
        const dist = Math.hypot(p[0] - st.o[0], p[1] - st.o[1]);
        r.innerHTML = `o = ${vs(st.o)} &nbsp; d = ${vs(d)} &nbsp; |d| = ${Math.hypot(d[0], d[1]).toFixed(2)}<br>`
          + `p(t) = o + t·d = (${n2(st.o[0])} + ${n2(st.t)}·${n2(d[0])}, ${n2(st.o[1])} + ${n2(st.t)}·${n2(d[1])}) = <b>${vs(p)}</b><br>`
          + `distance from o = ${dist.toFixed(2)} ${st.t < 0 ? '&nbsp;<b>t &lt; 0: behind the origin, not on the ray</b>' : (st.long ? '&nbsp;(= 2·t, because |d| = 2)' : '&nbsp;(= t, because |d| = 1)')}`;
      }
      upd();
    } },
    { type: 'callout', kind: 'intuition', title: 'A ray is a function of one number', html: `<p>Think of <code>p(t)</code> as a tiny program: you give it a distance, it gives you a position. Finding “where does this ray hit the ball” will become “for which t is p(t) on the ball”. Every intersection test in the next two lessons is a search for one number t.</p>` },
    { type: 'quiz', q: 'A ray starts at o = (1, 2, 0) with direction d = (0, 0, −1). Where is p(3)?', options: [
      { text: '(1, 2, 3)', why: 'That walks along +z. The direction is −z, so z decreases.' },
      '(1, 2, −3)',
      { text: '(3, 6, 0)', why: 'That multiplies the origin by 3. We add t·d to the origin instead.' },
      { text: '(0, 0, −3)', why: 'That is only t·d. The ray starts at o, so add o.' },
    ], answer: 1, explain: 'p(3) = (1, 2, 0) + 3·(0, 0, −1) = (1, 2, −3). Three units straight ahead, if “ahead” is −z, which is exactly how our camera will look by default.' },

    { type: 'h', text: 'The pinhole camera' },
    { type: 'text', html: `<p>Which rays should we follow? Look at the oldest camera there is: a dark box with a tiny hole in one wall, a [[camera obscura]]. Light from every point of the outside world travels in straight lines. Only one of those lines from each point fits through the hole, so each point lands on exactly one spot of the back wall. The back wall shows a picture of the world, upside down.</p>
<p>That is the whole model of a [[pinhole camera]], and it is exactly what our renderer will be: the eye is the hole, the pixels are spots on a screen, and each pixel collects light along exactly one line through the hole.</p>` },
    { type: 'widget', title: 'A camera obscura', caption: 'Light from the top of the arrow (orange) and the bottom (blue) passes through the hole and lands on the back wall upside down. A bigger hole lets more rays through: brighter, but each point becomes a blurry spot. Tick the box to see the trick renderers use: an imaginary screen in front of the hole that shows the same picture, the right way up.', setup(el, api) {
      const st = { D: 5, f: 2, a: 0.25, virt: false };
      const TOP = 1.6, BOT = -1.2, XH = 8.6;
      let S = 30, X0 = 0, Y0 = 0;
      const toS = p => [X0 + p[0] * S, Y0 - p[1] * S];
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        S = Math.min(W / 14.5, H / 6.8); X0 = W / 2 - 6.8 * S; Y0 = H / 2;
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok');
        const xo = XH - st.D, xb = XH + st.f, half = st.a / 2;
        g.fillStyle = line; const p0 = toS([XH, 2.6]), p1 = toS([xb, -2.6]); g.globalAlpha = 0.5; g.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]); g.globalAlpha = 1;
        api.line(g, toS([XH, 2.6]), toS([XH, half]), ink, 4);
        api.line(g, toS([XH, -half]), toS([XH, -2.6]), ink, 4);
        api.line(g, toS([xb, 2.6]), toS([xb, -2.6]), ink, 4);
        api.line(g, toS([XH, 2.6]), toS([xb, 2.6]), ink, 2);
        api.line(g, toS([XH, -2.6]), toS([xb, -2.6]), ink, 2);
        const pts = [[TOP, ray], [(TOP + BOT) / 2, ok], [BOT, nrm]];
        g.globalAlpha = 0.55;
        for (const [y0, col] of pts) for (let k = 0; k <= 4; k++) {
          const yk = -half + st.a * k / 4;
          const yb = y0 + (yk - y0) * (st.D + st.f) / st.D;
          api.line(g, toS([xo, y0]), toS([xb, yb]), col, 1.2);
        }
        g.globalAlpha = 1;
        for (const [y0, col] of pts) {
          const ya = y0 + (-half - y0) * (st.D + st.f) / st.D, yb = y0 + (half - y0) * (st.D + st.f) / st.D;
          const a = toS([xb - 0.05, ya]), b = toS([xb - 0.05, yb]);
          api.line(g, [a[0] - 3, a[1] + (a[1] < b[1] ? -1 : 1)], [b[0] - 3, b[1] + (a[1] < b[1] ? 1 : -1)], col, 6);
        }
        api.arrow(g, toS([xo, BOT]), toS([xo, TOP]), ink, 3);
        api.circle(g, toS([xo, TOP]), 5, null, ray);
        api.circle(g, toS([xo, BOT]), 5, null, nrm);
        api.text(g, 'object', toS([xo, BOT])[0], toS([xo, BOT])[1] + 16, mute, 'center', 12);
        api.text(g, 'hole', toS([XH, 2.6])[0], toS([XH, 2.6])[1] - 12, mute, 'center', 12);
        api.text(g, 'back wall (film)', toS([xb, -2.6])[0], toS([xb, -2.6])[1] + 14, mute, 'center', 12);
        if (st.virt) {
          const xv = XH - st.f;
          api.line(g, toS([xv, 2.4]), toS([xv, -2.4]), nrm, 2, [6, 4]);
          api.line(g, toS([xo, TOP]), toS([XH, 0]), ray, 1.2, [3, 3]);
          api.line(g, toS([xo, BOT]), toS([XH, 0]), nrm, 1.2, [3, 3]);
          const yt = TOP * st.f / st.D, yb = BOT * st.f / st.D;
          api.arrow(g, toS([xv, yb]), toS([xv, yt]), ink, 2.5);
          api.text(g, 'virtual screen', toS([xv, 2.4])[0], toS([xv, 2.4])[1] - 12, nrm, 'center', 12);
        }
      }, { height: 300 });
      const c = api.controls(el);
      c.slider({ label: 'object distance D', min: 2, max: 8, step: 0.1, value: st.D, onInput: v => { st.D = v; f.redraw(); upd(); } });
      c.slider({ label: 'box depth f', min: 0.5, max: 4, step: 0.1, value: st.f, onInput: v => { st.f = v; f.redraw(); upd(); } });
      c.slider({ label: 'hole size', min: 0.02, max: 1.2, step: 0.01, value: st.a, onInput: v => { st.a = v; f.redraw(); upd(); } });
      c.check({ label: 'show the virtual screen in front', value: false, onChange: v => { st.virt = v; f.redraw(); } });
      const r = api.readout(el);
      function upd() {
        const h = (TOP - BOT) * st.f / st.D, blur = st.a * (st.D + st.f) / st.D;
        r.innerHTML = `image height = object height · f / D = ${(TOP - BOT).toFixed(1)} · ${st.f.toFixed(1)} / ${st.D.toFixed(1)} = <b>${h.toFixed(2)}</b> (upside down)<br>`
          + `blur spot per point = hole · (D + f) / D = <b>${blur.toFixed(2)}</b> &nbsp; sharpness (image / blur) ≈ ${(h / blur).toFixed(1)}<br>`
          + `light collected ∝ hole area ∝ ${(st.a * st.a / 0.0625).toFixed(2)}× the default`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Two things to take from the experiment:</p>
<ul><li><b>A smaller hole is sharper</b> but collects less light. A real pinhole camera needs exposures of seconds or minutes. A computer does not care how dim the image is, so our virtual hole has size <b>zero</b>: perfectly sharp, every pixel gets exactly one ray. (Lenses and blur come back later in the course, as depth of field.)</li>
<li><b>We can put the screen in front of the hole.</b> Mathematically, a screen at distance f in front of the eye shows the same picture as the back wall at distance f behind it, just the right way up. That imaginary screen is the [[image plane]]. Our camera rays start at the eye and pass through the pixels on it.</li></ul>` },
    { type: 'callout', kind: 'history', title: '2,400 years of pinholes', html: `<p>The Chinese philosopher <b>Mozi</b> (5th–4th century BC) described the inverted image through a small hole and explained it with straight-line light. Around 1021, <b>Ibn al-Haytham</b> (Alhazen) studied it with real experiments in his <i>Book of Optics</i>. <b>Johannes Kepler</b> gave it the name <i>camera obscura</i> in 1604.</p>
<p>In 1525 <b>Albrecht Dürer</b> published a woodcut of two men drawing a lute: a string runs from a fixed point on the wall, through a wooden frame, to a point on the lute, and they mark where the string crosses the frame. That is ray casting, done by hand, 450 years before computers did it.</p>` },

    { type: 'h', text: 'From pixel numbers to a screen position' },
    { type: 'text', html: `<p>Our image is <code>width × height</code> pixels, indexed by integers: x from 0 (left) to width − 1, y from 0 (top) to height − 1. The camera does not care about resolution; it wants positions on the image plane. We get there in three small steps.</p>
<p><b>1. Use the pixel centre.</b> Pixel (0, 0) is a little square from 0 to 1 in each direction. Its centre is (0.5, 0.5). If we used the corner instead, the whole picture would shift by half a pixel and lose its symmetry.</p>
<p><b>2. Rescale to −1 … +1.</b> Divide by the size (now 0 … 1), double it (0 … 2), subtract 1 (−1 … +1). These are [[normalized device coordinates]]. The image centre becomes (0, 0). Flip y, because pixel rows count downward but “up” in the world is positive.</p>
<p><b>3. Fix the [[aspect ratio]].</b> The image is wider than tall, but both u and v now run from −1 to +1. A step in u covers more pixels than the same step in v. Multiplying u by width / height makes one unit equally long in both directions, so circles stay circles.</p>` },
    { type: 'math', formula: `u = ( 2 · (<span class="hl">x + 0.5</span>) / width − 1 ) · <span class="hb">aspect</span>
v =   1 − 2 · (<span class="hl">y + 0.5</span>) / height`, legend: [
      ['x, y', 'integer pixel indices; y = 0 is the top row'],
      ['x + 0.5', 'the centre of the pixel, not its corner'],
      ['aspect', 'width / height, e.g. 320 / 180 = 1.78'],
      ['u', 'horizontal position on the image plane: −aspect at the left edge, +aspect at the right edge'],
      ['v', 'vertical position: +1 at the top edge, −1 at the bottom edge'],
    ], caption: 'Edges of the image, not pixel centres, map to exactly ±1. The left-most pixel centre is at u = (−1 + 1/width)·aspect.' },
    { type: 'widget', title: 'Pixel to screen coordinates', caption: 'Click or drag over the grid to pick a pixel. The orange dot is its centre. Change the resolution and notice that the numbers on the right only depend on where the pixel is in the picture, not on how many pixels there are.', setup(el, api) {
      const st = { nx: 8, ny: 5, px: 5, py: 1 };
      let G = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm');
        const cell = Math.min((W - 80) / st.nx, (H - 70) / st.ny);
        const gw = cell * st.nx, gh = cell * st.ny, x0 = (W - gw) / 2, y0 = (H - gh) / 2 + 6;
        G = { cell, x0, y0 };
        st.px = Math.min(st.px, st.nx - 1); st.py = Math.min(st.py, st.ny - 1);
        for (let j = 0; j < st.ny; j++) for (let i = 0; i < st.nx; i++) {
          g.fillStyle = (i === st.px && j === st.py) ? ray : line;
          g.globalAlpha = (i === st.px && j === st.py) ? 0.45 : ((i + j) % 2 ? 0.55 : 0.8);
          g.fillRect(x0 + i * cell + 1, y0 + j * cell + 1, cell - 2, cell - 2);
          g.globalAlpha = 1;
        }
        if (cell > 18) {
          for (let i = 0; i < st.nx; i++) api.text(g, String(i), x0 + (i + 0.5) * cell, y0 - 10, mute, 'center', 11);
          for (let j = 0; j < st.ny; j++) api.text(g, String(j), x0 - 12, y0 + (j + 0.5) * cell, mute, 'center', 11);
        }
        api.line(g, [x0, y0 + gh / 2], [x0 + gw, y0 + gh / 2], nrm, 1.5, [5, 4]);
        api.line(g, [x0 + gw / 2, y0], [x0 + gw / 2, y0 + gh], nrm, 1.5, [5, 4]);
        api.text(g, '−1', x0, y0 + gh + 14, nrm, 'center', 12, 700);
        api.text(g, '0', x0 + gw / 2, y0 + gh + 14, nrm, 'center', 12, 700);
        api.text(g, '+1', x0 + gw, y0 + gh + 14, nrm, 'center', 12, 700);
        api.text(g, '+1', x0 + gw + 16, y0, nrm, 'center', 12, 700);
        api.text(g, '−1', x0 + gw + 16, y0 + gh, nrm, 'center', 12, 700);
        api.text(g, 'x →', x0 - 22, y0 - 10, mute, 'center', 11);
        const c = [x0 + (st.px + 0.5) * cell, y0 + (st.py + 0.5) * cell];
        api.circle(g, [x0 + st.px * cell, y0 + st.py * cell], 3, null, mute);
        api.circle(g, c, 5, null, ray);
        api.text(g, 'centre', c[0], c[1] + 14, ink, 'center', 11);
      }, { height: 280 });
      const pick = (x, y) => { if (!G) return; const i = Math.floor((x - G.x0) / G.cell), j = Math.floor((y - G.y0) / G.cell); if (i >= 0 && i < st.nx && j >= 0 && j < st.ny) { st.px = i; st.py = j; upd(); } };
      api.drag(f, () => [], { onEmpty: pick });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1)) return; const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); f.redraw(); });
      const c = api.controls(el);
      c.slider({ label: 'width (pixels)', min: 2, max: 16, step: 1, value: st.nx, format: v => String(v), onInput: v => { st.nx = v; f.redraw(); upd(); } });
      c.slider({ label: 'height (pixels)', min: 2, max: 12, step: 1, value: st.ny, format: v => String(v), onInput: v => { st.ny = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const px = Math.min(st.px, st.nx - 1), py = Math.min(st.py, st.ny - 1), asp = st.nx / st.ny;
        const un = 2 * (px + 0.5) / st.nx - 1, vn = 1 - 2 * (py + 0.5) / st.ny;
        r.innerHTML = `pixel (x, y) = (${px}, ${py}) → centre (${px + 0.5}, ${py + 0.5})<br>`
          + `u_ndc = 2·${px + 0.5}/${st.nx} − 1 = <b>${n3(un)}</b> &nbsp; v_ndc = 1 − 2·${py + 0.5}/${st.ny} = <b>${n3(vn)}</b><br>`
          + `aspect = ${st.nx}/${st.ny} = ${asp.toFixed(3)} → u = u_ndc · aspect = <b>${n3(un * asp)}</b>, v = <b>${n3(vn)}</b> &nbsp; (next: × tan(fov/2))`;
      }
      upd();
    } },
    { type: 'code', id: 'screen-uv', title: 'Pixel centres and a round circle', canvas: [320, 180],
      task: `<p>Write <code>screenUV(x, y)</code> that returns <code>[u, v]</code>, the [[normalized device coordinates]] of the centre of pixel (x, y): both from −1 to +1, (0, 0) in the middle of the image, v positive at the top. Do <b>not</b> multiply by the aspect ratio inside it.</p>
<p>The render below colours the background by (u, v) and draws a white disc of radius 0.6. Run it: the disc comes out as a stretched ellipse. Fix the disc test so it is round, by multiplying u by the aspect ratio there.</p>`,
      starter: `function screenUV(x, y) {
  // TODO: pixel centre, then rescale to -1..+1. Remember: y = 0 is the TOP row,
  // but v must be +1 at the top.
  const u = 0;
  const v = 0;
  return [u, v];
}

render((x, y) => {
  const [u, v] = screenUV(x, y);
  const aspect = width / height;
  // TODO: this disc is stretched. Make it round using aspect.
  const inside = u * u + v * v < 0.6 * 0.6;
  if (inside) return [1, 1, 1];
  return [u * 0.5 + 0.5, v * 0.5 + 0.5, 0.35];
});`,
      solution: `function screenUV(x, y) {
  const u = 2 * (x + 0.5) / width - 1;   // -1 at the left edge, +1 at the right edge
  const v = 1 - 2 * (y + 0.5) / height;  // +1 at the top edge, -1 at the bottom edge
  return [u, v];
}

render((x, y) => {
  const [u, v] = screenUV(x, y);
  const aspect = width / height;
  const inside = (u * aspect) ** 2 + v * v < 0.6 * 0.6;   // one unit is now equally long in x and y
  if (inside) return [1, 1, 1];
  return [u * 0.5 + 0.5, v * 0.5 + 0.5, 0.35];
});`,
      hints: [
        'Pixel centre first: <code>x + 0.5</code>. Divide by <code>width</code> to get 0…1, then <code>2 * … - 1</code> for −1…+1.',
        'For v, flip it: <code>v = 1 - 2 * (y + 0.5) / height</code>.',
        'Round disc: <code>(u * aspect) ** 2 + v * v &lt; 0.36</code>.',
      ],
      check: `expect(typeof screenUV === 'function', 'screenUV is defined');
expect(near(screenUV(0, 0), [-1 + 1 / width, 1 - 1 / height]), 'top-left pixel centre is at (−1 + 1/width, 1 − 1/height): half a pixel in from the corner');
expect(near(screenUV(width - 1, height - 1), [1 - 1 / width, -1 + 1 / height]), 'bottom-right pixel centre mirrors the top-left one');
expect(near(screenUV(width / 2 - 0.5, height / 2 - 0.5), [0, 0]), 'the exact middle of the image is (0, 0)');
expect(screenUV(3, 0)[1] > 0 && screenUV(3, height - 1)[1] < 0, 'v is positive at the top and negative at the bottom');
const f = lastRender();
const cx = Math.floor(width / 2), cy = Math.floor(height / 2);
expect(near(f(cx, cy), [1, 1, 1]), 'the centre of the image is inside the white disc');
const side = Math.floor(width * 0.74);
expect(!near(f(side, cy), [1, 1, 1]), 'the disc is round: a point at u ≈ 0.48 is outside it once u is scaled by the aspect ratio');`,
    },

    { type: 'h', text: 'Field of view: how much the camera sees' },
    { type: 'text', html: `<p>Put the image plane exactly 1 unit in front of the eye. How tall should it be? That choice is the zoom of the camera. A tall image plane catches rays from a wide cone of directions (wide angle). A short one catches only a narrow cone (telephoto).</p>
<p>We describe it by the angle of the cone, the [[field of view]] (FOV). In this course FOV is the <b>vertical</b> angle, from the bottom edge to the top edge of the image. Look at the right triangle formed by the eye, the centre of the image plane and its top edge: the side next to the eye is 1, the angle at the eye is FOV / 2, so the opposite side (half the plane’s height) is tan(FOV / 2).</p>` },
    { type: 'math', formula: `half height of the image plane = <span class="hl">tan(fov / 2)</span>
half width                     = aspect · tan(fov / 2)

pixel direction = forward + <span class="hb">u · tan(fov/2)</span> · right + <span class="hv">v · tan(fov/2)</span> · up`, legend: [
      ['fov', 'vertical [[field of view]], in degrees in our API (convert: radians = degrees · π / 180)'],
      ['tan(fov/2)', 'in a right triangle, opposite side / adjacent side. Adjacent = 1 (distance to the plane), so this is the half-height'],
      ['u, v', 'the screen coordinates from the previous step (u already includes aspect)'],
      ['forward, right, up', 'the camera’s own axes (next section). For a camera looking down −z: (0,0,−1), (1,0,0), (0,1,0)'],
    ], caption: 'Then normalize the result so the ray direction has length 1.' },
    { type: 'widget', title: 'Change the field of view', caption: 'Left: the scene from above. The camera sits at the bottom looking up the page; the orange wedge is what it sees, the blue bar is the image plane 1 unit away. Right: what the camera renders (a tiny ray tracer, 160 × 90 rays). Narrow the FOV and the image plane shrinks, so the same pixels cover a smaller patch of the world: zoom.', setup(el, api) {
      const st = { fov: 50 };
      const RW = 160, RH = 90, asp = RW / RH, CY = 0.35;
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const og = off.getContext('2d'), im = og.createImageData(RW, RH);
      const balls = [
        { c: [-1.5, 0, -4], col: [0.9, 0.3, 0.25] }, { c: [0.2, 0, -6.5], col: [0.3, 0.78, 0.4] },
        { c: [1.3, 0, -3], col: [0.3, 0.5, 0.95] }, { c: [3.2, 0, -8.5], col: [0.95, 0.8, 0.3] },
        { c: [-3.4, 0, -9], col: [0.72, 0.45, 0.92] }, { c: [0.9, 0, -12], col: [0.95, 0.55, 0.2] },
      ];
      const Ld = api.v.normalize([-0.5, 0.8, 0.4]);
      function paint() {
        const th = Math.tan(st.fov * Math.PI / 360);
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const u = (2 * (i + 0.5) / RW - 1) * asp * th, v = (1 - 2 * (j + 0.5) / RH) * th;
          const L = Math.hypot(u, v, 1), d = [u / L, v / L, -1 / L], o = [0, CY, 0];
          let best = Infinity, hit = null;
          for (const b of balls) {
            const oc = [o[0] - b.c[0], o[1] - b.c[1], o[2] - b.c[2]];
            const bb = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2], cc = oc[0] * oc[0] + oc[1] * oc[1] + oc[2] * oc[2] - 0.25, h = bb * bb - cc;
            if (h > 0) { const t = -bb - Math.sqrt(h); if (t > 1e-4 && t < best) { best = t; hit = b; } }
          }
          let col;
          if (hit) {
            const n = [(o[0] + d[0] * best - hit.c[0]) / 0.5, (o[1] + d[1] * best - hit.c[1]) / 0.5, (o[2] + d[2] * best - hit.c[2]) / 0.5];
            const s = 0.22 + 0.78 * Math.max(0, n[0] * Ld[0] + n[1] * Ld[1] + n[2] * Ld[2]);
            col = hit.col.map(x => x * s);
          } else if (d[1] < 0) {
            const t = (-0.5 - CY) / d[1], px = o[0] + d[0] * t, pz = o[2] + d[2] * t;
            const k = (Math.floor(px) + Math.floor(pz)) & 1, base = k ? 0.62 : 0.38, fog = 1 - Math.exp(-t * 0.05);
            col = [base + (0.8 - base) * fog, base + (0.85 - base) * fog, base + (0.95 - base) * fog];
          } else {
            const s = Math.min(1, d[1] * 2);
            col = [0.8 - 0.45 * s, 0.85 - 0.3 * s, 0.95 - 0.05 * s];
          }
          const q = (j * RW + i) * 4;
          im.data[q] = 255 * col[0]; im.data[q + 1] = 255 * col[1]; im.data[q + 2] = 255 * col[2]; im.data[q + 3] = 255;
        }
        og.putImageData(im, 0, 0);
      }
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
        const LW = W * 0.48, th = Math.tan(st.fov * Math.PI / 360), hh = Math.atan(asp * th);
        const s = (H - 40) / 13, cam = [LW / 2, H - 22];
        const toS = (x, z) => [cam[0] + x * s, cam[1] + z * s];
        g.save(); g.beginPath(); g.rect(0, 0, LW, H); g.clip();
        g.fillStyle = ray; g.globalAlpha = 0.14; g.beginPath(); g.moveTo(cam[0], cam[1]);
        g.lineTo(...toS(-Math.tan(hh) * 14, -14)); g.lineTo(...toS(Math.tan(hh) * 14, -14)); g.closePath(); g.fill(); g.globalAlpha = 1;
        api.line(g, cam, toS(-Math.tan(hh) * 14, -14), ray, 1.5);
        api.line(g, cam, toS(Math.tan(hh) * 14, -14), ray, 1.5);
        for (const b of balls) api.circle(g, toS(b.c[0], b.c[2]), 0.5 * s, ink, `rgb(${b.col.map(x => Math.round(x * 255)).join(',')})`, 1);
        api.line(g, toS(-asp * th, -1), toS(asp * th, -1), nrm, 4);
        api.text(g, 'image plane', toS(0, -1)[0], toS(0, -1)[1] + 13, nrm, 'center', 11, 700);
        api.circle(g, cam, 6, null, ink);
        g.restore();
        api.line(g, [LW + 1, 8], [LW + 1, H - 8], api.css('--line'), 1);
        const rw = W - LW - 16, rh = rw / asp, rx = LW + 10, ry = Math.max(8, (H - rh) / 2);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, rx, ry, rw, rh);
        api.text(g, 'what the camera sees', rx + rw / 2, ry - 0 + rh + 14, mute, 'center', 12);
      }, { height: 300 });
      const c = api.controls(el);
      c.slider({ label: 'vertical field of view', min: 5, max: 150, step: 1, value: st.fov, format: v => v + '°', onInput: v => { st.fov = v; paint(); f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const th = Math.tan(st.fov * Math.PI / 360), hfov = 2 * Math.atan(asp * th) * 180 / Math.PI;
        r.innerHTML = `vertical fov = ${st.fov}° → tan(fov/2) = <b>${th.toFixed(3)}</b> → image plane ${(2 * asp * th).toFixed(2)} × ${(2 * th).toFixed(2)} units at distance 1<br>`
          + `horizontal fov (aspect ${asp.toFixed(2)}) = 2·atan(aspect·tan(fov/2)) = ${hfov.toFixed(1)}°<br>`
          + `objects look <b>${(Math.tan(25 * Math.PI / 180) / th).toFixed(2)}×</b> as big as at 50° (ratio of tan(fov/2))`;
      }
      paint(); upd();
    } },
    { type: 'quiz', q: 'You change the vertical field of view from 60° to 30°. How much bigger does a far-away object appear in the image?', options: [
      { text: 'Exactly 2×, because the angle halved', why: 'Size on the image plane follows tan(fov/2), not the angle itself. tan is not linear.' },
      'About 2.15×, the ratio tan(30°) / tan(15°)',
      { text: 'It does not change; only the edges get cropped', why: 'The pixel count stays the same, so a smaller image plane means each pixel covers less of the world: everything is magnified.' },
      { text: 'About 4×, because the area quarters', why: 'Area does change by about 4.6×, but the question is about size (height) in the image.' },
    ], answer: 1, explain: 'The image plane’s half-height is tan(fov/2): tan(30°) = 0.577 before, tan(15°) = 0.268 after. Same pixels, 2.15× less space, so everything looks 2.15× taller. Near 0 the ratio approaches 2; for wide angles it is far from 2.' },
    { type: 'callout', kind: 'nerd', title: 'FOV and lenses', html: `<p>Photographers describe the same thing with focal length. On a 24 × 36 mm “full-frame” sensor, the vertical FOV is 2·atan(12 mm / focal length). A 50 mm lens gives 27°; a phone’s main camera (about 26 mm equivalent) gives about 50° vertically; a 200 mm telephoto about 7°. Our tan(fov/2) is just 12 / focal length in disguise: the image plane at distance 1 is the sensor scaled down.</p>` },

    { type: 'h', text: 'Pointing the camera anywhere' },
    { type: 'text', html: `<p>So far the camera looked down −z. We want to place it anywhere and aim it at anything: “stand at (0, 1, 4), look at the ball at (0, 0.5, 0)”. For that we need the camera’s own three axes, its [[camera frame]]: <b>forward</b> (where it looks), <b>right</b> and <b>up</b>, all unit length and all perpendicular to each other ([[orthonormal]]).</p>
<p><b>Forward</b> is easy: the arrow from the camera to the target, normalized. For the other two we use the cross product, which takes two vectors and returns a third one perpendicular to both. Its length is |a|·|b|·sin(angle between them).</p>` },
    { type: 'steps', title: 'Building the camera frame', items: [
      { title: 'Forward', html: '<p><code>forward = normalize(lookAt − pos)</code>. From the eye toward the target, length 1.</p>' },
      { title: 'Right', html: '<p>Right must be horizontal and perpendicular to forward. The world’s up direction is <code>(0, 1, 0)</code>. Both forward and world-up lie in the vertical plane we are looking along, so a vector perpendicular to both is horizontal and sideways: <code>right = normalize(cross(forward, (0,1,0)))</code>.</p><p>Normalize it, because when the camera tilts up or down, forward and world-up are no longer at 90°, and the cross product gets shorter (sin of the angle).</p>' },
      { title: 'Up', html: '<p>The camera’s own up must be perpendicular to both forward and right: <code>up = cross(right, forward)</code>. Two perpendicular unit vectors have a cross product of length 1, so no normalize is needed. When the camera tilts down, this up tilts back, like the top of your head when you look at your feet.</p>' },
      { title: 'Check the order', html: '<p>The cross product is not symmetric: <code>cross(a, b) = −cross(b, a)</code>. With forward = (0,0,−1): cross(forward, (0,1,0)) = (1, 0, 0). Good, right is +x. Swap the arguments and right becomes −x; up = cross(right, forward) then flips too, and the whole image comes out rotated by 180°.</p>' },
      { title: 'The pixel ray', html: '<p>Direction = forward + u·tan(fov/2)·right + v·tan(fov/2)·up, normalized. Origin = camera position. Done: every pixel has its ray.</p>' },
    ] },
    { type: 'math', formula: `<span class="hl">forward</span> = normalize(lookAt − pos)
<span class="hb">right</span>   = normalize(forward × (0, 1, 0))
<span class="hv">up</span>      = right × forward`, legend: [
      ['pos', 'where the camera (the eye, the pinhole) is'],
      ['lookAt', 'any point the camera should aim at'],
      ['×', 'the cross product: a vector perpendicular to both inputs. (a×b) = (a.y·b.z − a.z·b.y, a.z·b.x − a.x·b.z, a.x·b.y − a.y·b.x)'],
      ['(0, 1, 0)', 'the world’s up direction. In this course y is up'],
    ] },
    { type: 'widget', title: 'The camera frame, live', caption: 'The camera (white dot) stays at (0, 1, 3). Move the target with the sliders; orange = forward, red = right, green = up, the blue rectangle is the image plane. The dot products in the readout stay 0: the three arrows are always perpendicular. Now set target x = 0 and z = 3, so the target is straight above or below the camera.', setup(el, api) {
      const V = api.v;
      const st = { tx: 0, ty: 0.5, tz: -1, yaw: 0.6 };
      const pos = [0, 1, 3], th = Math.tan(25 * Math.PI / 180), asp = 16 / 9;
      let frame = null;
      const compute = () => {
        const fw = V.normalize(V.sub([st.tx, st.ty, st.tz], pos));
        const cr = V.cross(fw, [0, 1, 0]), L = V.length(cr);
        const right = L > 1e-6 ? V.div(cr, L) : [0, 0, 0];
        const up = V.cross(right, fw);
        return { fw, right, up, L };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), bad = api.css('--bad');
        const s = Math.min(W, H * 1.6) / 9.5, cx = W / 2, cy = H * 0.62, al = 0.5;
        const cY = Math.cos(st.yaw), sY = Math.sin(st.yaw);
        const P = p => { const x1 = p[0] * cY - p[2] * sY, z1 = p[0] * sY + p[2] * cY; return [cx + x1 * s, cy - (p[1] * Math.cos(al) - z1 * Math.sin(al)) * s]; };
        for (let k = -3; k <= 3; k++) { api.line(g, P([k, 0, -3]), P([k, 0, 3]), line, 1); api.line(g, P([-3, 0, k]), P([3, 0, k]), line, 1); }
        api.arrow(g, P([0, 0, 0]), P([1.2, 0, 0]), mute, 1.5); api.text(g, 'x', ...P([1.45, 0, 0]), mute, 'center', 11);
        api.arrow(g, P([0, 0, 0]), P([0, 1.2, 0]), mute, 1.5); api.text(g, 'y', ...P([0, 1.45, 0]), mute, 'center', 11);
        api.arrow(g, P([0, 0, 0]), P([0, 0, 1.2]), mute, 1.5); api.text(g, 'z', ...P([0, 0, 1.45]), mute, 'center', 11);
        frame = compute();
        const T = [st.tx, st.ty, st.tz];
        api.line(g, P(T), P([st.tx, 0, st.tz]), mute, 1, [3, 3]);
        api.line(g, P(pos), P([0, 0, 3]), mute, 1, [3, 3]);
        api.line(g, P(pos), P(T), ray, 1, [5, 4]);
        api.circle(g, P(T), 7, null, ray); api.text(g, 'target', P(T)[0], P(T)[1] - 16, ray, 'center', 12, 700);
        if (frame.L > 1e-6) {
          const c0 = V.add(pos, frame.fw);
          const corner = (a, b) => P(V.add(V.add(c0, V.mul(frame.right, a * asp * th)), V.mul(frame.up, b * th)));
          g.strokeStyle = nrm; g.lineWidth = 2; g.beginPath();
          const cs = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
          g.moveTo(...cs[0]); cs.slice(1).forEach(q => g.lineTo(...q)); g.closePath(); g.stroke();
          g.globalAlpha = 0.12; g.fillStyle = nrm; g.fill(); g.globalAlpha = 1;
          api.arrow(g, P(pos), P(V.add(pos, V.mul(frame.right, 1))), bad, 3);
          api.arrow(g, P(pos), P(V.add(pos, V.mul(frame.up, 1))), ok, 3);
          api.text(g, 'right', ...P(V.add(pos, V.mul(frame.right, 1.25))), bad, 'center', 12, 700);
          api.text(g, 'up', ...P(V.add(pos, V.mul(frame.up, 1.25))), ok, 'center', 12, 700);
        } else {
          api.text(g, 'cross(forward, worldUp) = 0: right is undefined!', W / 2, 18, bad, 'center', 14, 700);
        }
        api.arrow(g, P(pos), P(V.add(pos, frame.fw)), ray, 3.5);
        api.circle(g, P(pos), 6, null, ink);
        api.text(g, 'camera', P(pos)[0] - 30, P(pos)[1] + 4, ink, 'center', 12);
      }, { height: 330 });
      const c = api.controls(el);
      c.slider({ label: 'target x', min: -3, max: 3, step: 0.1, value: st.tx, onInput: v => { st.tx = v; f.redraw(); upd(); } });
      c.slider({ label: 'target y', min: -2, max: 4, step: 0.1, value: st.ty, onInput: v => { st.ty = v; f.redraw(); upd(); } });
      c.slider({ label: 'target z', min: -3, max: 3, step: 0.1, value: st.tz, onInput: v => { st.tz = v; f.redraw(); upd(); } });
      c.slider({ label: 'view angle', min: -1.5, max: 1.5, step: 0.01, value: st.yaw, onInput: v => { st.yaw = v; f.redraw(); } });
      const r = api.readout(el);
      function upd() {
        const fr = compute(), V2 = api.v;
        if (fr.L < 1e-6) { r.innerHTML = `forward = ${vs(fr.fw)} is parallel to world up (0, 1, 0).<br><b>cross(forward, up) = (0, 0, 0)</b>: normalizing it divides 0 by 0 and every ray becomes NaN. A camera looking straight up or down needs a different helper vector.`; return; }
        r.innerHTML = `forward = ${vs(fr.fw)} &nbsp; |cross(forward, worldUp)| = ${fr.L.toFixed(3)} (= sin of the angle between them)<br>`
          + `right = ${vs(fr.right)} &nbsp; up = ${vs(fr.up)}<br>`
          + `forward·right = ${n3(V2.dot(fr.fw, fr.right))} &nbsp; forward·up = ${n3(V2.dot(fr.fw, fr.up))} &nbsp; right·up = ${n3(V2.dot(fr.right, fr.up))} &nbsp; |up| = ${V2.length(fr.up).toFixed(3)}`;
      }
      upd();
    } },
    { type: 'callout', kind: 'warn', title: 'Looking straight up breaks the camera', html: `<p>If forward is parallel to (0, 1, 0), their cross product is the zero vector, and <code>normalize</code> has nothing to work with. Our runtime’s <code>normalize</code> returns the zero vector unchanged; many others divide by zero and give NaN, which spreads through every later calculation and renders as black or magenta pixels. In this course we simply never aim exactly straight up or down. Real engines switch to a different helper vector (for example (0, 0, 1)) when forward is nearly vertical.</p>` },
    { type: 'quiz', q: 'You accidentally write <code>right = normalize(cross([0, 1, 0], forward))</code>. What happens to the image?', options: [
      { text: 'Nothing: the cross product gives a perpendicular vector either way', why: 'It is perpendicular either way, but it points the opposite way: cross(b, a) = −cross(a, b).' },
      { text: 'It is mirrored left to right, nothing else', why: 'right flips, but up is computed from right (up = cross(right, forward)), so up flips as well.' },
      'It is rotated by 180°: left↔right and top↔bottom both swap',
      { text: 'Every ray becomes NaN', why: 'NaN only happens when the cross product is zero (looking straight up or down).' },
    ], answer: 2, explain: 'right becomes −right, and then up = cross(−right, forward) = −up. A pixel at the top-left now looks down and to the right: the picture is turned upside down and mirrored, which is a 180° rotation. Always sanity-check a new camera: an object to the right of the target must appear on the right of the image, and the sky must be at the top.' },

    { type: 'h', text: 'Write the camera' },
    { type: 'text', html: `<p>Time to write the two functions every remaining lesson of this course uses. Signatures:</p>
<ul><li><code>makeCamera(pos, lookAt, fovDeg)</code> → <code>{ pos, forward, right, up, tanHalf }</code>, where <code>fovDeg</code> is the vertical [[field of view]] in degrees and <code>tanHalf = tan(fov / 2)</code>.</li>
<li><code>cameraRay(cam, x, y)</code> → <code>{ o, d }</code>: the ray through the centre of pixel (x, y), with <code>d</code> normalized. Use the globals <code>width</code> and <code>height</code>.</li></ul>
<p>To see the result without any objects in the scene, we paint each pixel with its ray direction: map each component from −1…+1 to 0…1 with <code>d · 0.5 + 0.5</code>. Rays pointing right are reddish, up greenish, toward the viewer (+z) blueish.</p>` },
    { type: 'code', id: 'camera', title: 'makeCamera and cameraRay', canvas: [320, 180],
      task: `<p>Fill in <code>makeCamera</code> and <code>cameraRay</code>. The render paints each pixel with its ray direction as a colour.</p>
<p>What to expect: the centre ray is d = (0, 0, −1), which maps to colour (0.5, 0.5, 0), an olive green-brown (−1 maps to 0, so no blue). Moving right, d.x grows, so the image gets redder; moving up, it gets greener.</p>`,
      starter: `function makeCamera(pos, lookAt, fovDeg) {
  // TODO 1: forward = unit vector from pos toward lookAt
  const forward = [0, 0, 0];
  // TODO 2: right = normalize(cross(forward, [0, 1, 0]))
  const right = [0, 0, 0];
  // TODO 3: up = cross(right, forward)
  const up = [0, 0, 0];
  // TODO 4: tan of HALF the field of view. Math.tan wants radians: deg * PI / 180
  const tanHalf = 0;
  return { pos, forward, right, up, tanHalf };
}

function cameraRay(cam, x, y) {
  const aspect = width / height;
  // TODO 5: screen coordinates of the pixel centre (lesson section above),
  // scaled by aspect (u only) and by cam.tanHalf (both)
  const u = 0;
  const v = 0;
  // TODO 6: d = normalize(forward + u * right + v * up)
  const d = [0, 0, -1];
  return { o: cam.pos, d };
}

const cam = makeCamera([0, 0, 0], [0, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      solution: CAMERA_SRC + `

const cam = makeCamera([0, 0, 0], [0, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      hints: [
        '<code>forward = normalize(sub(lookAt, pos))</code>; <code>tanHalf = Math.tan(fovDeg * PI / 360)</code> (half of fovDeg · π / 180).',
        '<code>u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf</code> and <code>v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf</code>.',
        '<code>d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)))</code>.',
      ],
      check: `const c0 = makeCamera([0, 0, 0], [0, 0, -1], 90);
expect(near(c0.forward, [0, 0, -1]) && near(c0.right, [1, 0, 0]) && near(c0.up, [0, 1, 0]), 'a camera looking down −z has forward (0,0,−1), right (1,0,0), up (0,1,0)');
expect(near(c0.tanHalf, 1), 'fov 90° → tanHalf = tan(45°) = 1');
const mid = cameraRay(c0, width / 2 - 0.5, height / 2 - 0.5);
expect(near(mid.d, [0, 0, -1]) && near(mid.o, [0, 0, 0]), 'the ray through the exact image centre starts at the camera and points straight forward');
const a = cameraRay(c0, 0, 0).d, b = cameraRay(c0, width - 1, height - 1).d;
expect(near(length(a), 1) && near(a, [-b[0], -b[1], b[2]]), 'corner rays are unit length and mirror-symmetric: top-left = bottom-right with x and y negated');
expect(near(cameraRay(c0, -0.5, height / 2 - 0.5).d, normalize([-width / height, 0, -1])), 'the left image edge is at u = −aspect · tan(fov/2): the aspect ratio is applied to u');
expect(near(cameraRay(c0, width / 2 - 0.5, -0.5).d, normalize([0, 1, -1])), 'the top image edge is 45° up for a 90° vertical fov: v is +1 at the top');
const c1 = makeCamera([5, 2, 0], [0, 2, 0], 60);
expect(near(c1.forward, [-1, 0, 0]) && near(c1.right, [0, 0, -1]) && near(c1.up, [0, 1, 0]) && near(c1.tanHalf, Math.tan(PI / 6)), 'a camera at (5,2,0) looking at (0,2,0): forward (−1,0,0), right (0,0,−1), up (0,1,0), tanHalf = tan 30°');
const c2 = makeCamera([0, 3, 3], [0, 0, 0], 40);
expect(near(dot(c2.up, c2.forward), 0) && near(length(c2.up), 1) && c2.up[1] > 0, 'a camera tilted downward still has a unit up vector, perpendicular to forward, pointing mostly up');`,
    },
    { type: 'callout', kind: 'try', title: 'Play with it', html: `<p>In the exercise above, change <code>lookAt</code> to <code>[1, 0, -1]</code> (look 45° to the right): the colours shift toward red, because every ray now has a bigger x. Change the FOV to 10: the image becomes almost flat olive, because all rays point nearly the same way. Change it to 150: the corners get extreme.</p>` },

    { type: 'h', text: 'Your first sky' },
    { type: 'text', html: `<p>A ray that hits nothing flies off to infinity and sees the sky. The sky colour depends only on the direction, and mostly on how high the ray points: its y component, <code>d[1]</code>, from −1 (straight down) to +1 (straight up).</p>
<p>A clear sky is deep blue overhead and pale, almost white near the horizon. The reason is that near the horizon you look through far more air, and the air scatters all colours back at you. The physics behind it is called Rayleigh scattering, and it also explains why the sky is blue at all; today a gradient is enough. Below the horizon we have no ground yet, so we paint it dark.</p>` },
    { type: 'math', formula: `sky(d) = mix( <span class="hl">horizon</span>, <span class="hb">zenith</span>, d.y )           if d.y ≥ 0
        mix( ground, darker ground, min(1, −3·d.y) ) if d.y &lt; 0
sun:    if d · sunDir &gt; cos(3°), add a very bright colour`, legend: [
      ['d.y', 'the up component of the unit ray direction: 0 at the horizon, 1 straight up'],
      ['mix(a, b, t)', 'a·(1 − t) + b·t: t = 0 gives a, t = 1 gives b (the runtime’s <code>mix</code>)'],
      ['horizon, zenith', 'colours at the horizon (pale) and straight overhead (deep blue)'],
      ['d · sunDir', 'cosine of the angle between the ray and the direction to the sun; close to 1 means “almost looking at the sun”'],
      ['cos(3°)', '≈ 0.99863. Rays within 3° of the sun direction see the sun disc (the real sun is about 0.27° in radius)'],
    ] },
    { type: 'code', id: 'sky', title: 'A sky gradient with a sun', canvas: [320, 180], prelude: CAMERA_SRC,
      task: `<p>Your <code>makeCamera</code> and <code>cameraRay</code> are in the prelude (open “Code already written for you”). Write <code>sky(d)</code> for a unit direction <code>d</code>:</p>
<ul><li>if <code>d[1] &gt;= 0</code>: mix from <code>HORIZON</code> to <code>ZENITH</code> by <code>d[1]</code>;</li>
<li>otherwise: mix from <code>GROUND</code> to <code>[0.03, 0.03, 0.03]</code> by <code>min(1, -3 * d[1])</code>;</li>
<li>then, if <code>dot(d, SUN) &gt; 0.99863</code> (within 3°), add <code>[20, 18, 14]</code>: the sun is far brighter than the sky, and the display clips it to white.</li></ul>
<p>Then change <code>FOV</code> to 20 and to 120 and run again: watch the sun grow and shrink, and the horizon flatten or tilt into the corners.</p>`,
      starter: `const SUN = normalize([0.3, 0.25, -1]);
const HORIZON = [0.85, 0.9, 1.0];
const ZENITH = [0.12, 0.3, 0.75];
const GROUND = [0.3, 0.27, 0.24];

function sky(d) {
  // TODO: gradient by d[1] (see the task), then the sun
  return [0.5, 0.5, 0.5];
}

const FOV = 60;   // try 20 and 120
const cam = makeCamera([0, 1, 0], [0, 1.3, -4], FOV);
render((x, y) => sky(cameraRay(cam, x, y).d), { gamma: true });`,
      solution: `const SUN = normalize([0.3, 0.25, -1]);
const HORIZON = [0.85, 0.9, 1.0];
const ZENITH = [0.12, 0.3, 0.75];
const GROUND = [0.3, 0.27, 0.24];

function sky(d) {
  let c;
  if (d[1] >= 0) c = mix(HORIZON, ZENITH, d[1]);                       // pale at the horizon, blue overhead
  else c = mix(GROUND, [0.03, 0.03, 0.03], Math.min(1, -3 * d[1]));    // darker as we look further down
  if (dot(d, SUN) > 0.99863) c = add(c, [20, 18, 14]);                 // within 3 degrees of the sun
  return c;
}

const FOV = 60;   // try 20 and 120
const cam = makeCamera([0, 1, 0], [0, 1.3, -4], FOV);
render((x, y) => sky(cameraRay(cam, x, y).d), { gamma: true });`,
      hints: [
        'Use <code>mix(a, b, t)</code> from the runtime: <code>mix(HORIZON, ZENITH, d[1])</code>.',
        'Keep the result in a variable <code>c</code> so you can add the sun afterwards: <code>if (dot(d, SUN) &gt; 0.99863) c = add(c, [20, 18, 14]);</code>',
      ],
      check: `expect(typeof sky === 'function', 'sky is defined');
const up = sky([0, 1, 0]), hor = sky([1, 0, 0]), down = sky([0, -1, 0]);
expect(near(up, [0.12, 0.3, 0.75], 0.02), 'straight up is the zenith colour (0.12, 0.3, 0.75)');
expect(near(hor, [0.85, 0.9, 1.0], 0.02), 'at the horizon the sky is pale (0.85, 0.9, 1.0)');
expect(luminance(down) < 0.06, 'straight down is dark ground');
expect(luminance(sky(normalize([0.3, 0.25, -1]))) > 5, 'looking straight at SUN gives a very bright sun');
expect(luminance(sky(normalize([0.3, 0.6, -1]))) < 1, 'a direction 15° away from the sun is ordinary sky');
expect(near(sky([0, 0.5, -0.8660254]), mix([0.85, 0.9, 1.0], [0.12, 0.3, 0.75], 0.5), 0.02), 'halfway up (d.y = 0.5) is halfway between horizon and zenith');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Why the sun is 20 and not 1', html: `<p>Colours here are [[linear rgb]]: proportional to the actual light. The real sun is roughly 100,000 times brighter than the blue sky around it. A screen cannot show that, so the display clips everything above 1 to white. Storing the true brightness still matters: later in the course, tone mapping compresses those huge values gracefully, and once the sun lights the scene, its 20 (or 100,000) is what makes shadows sharp and bright areas bright.</p>` },
    { type: 'quiz', q: 'Why does <code>cameraRay</code> add 0.5 to the pixel index?', options: [
      { text: 'To round to the nearest integer', why: 'Nothing is rounded: x + 0.5 is a fractional position on purpose.' },
      'To aim the ray through the centre of the pixel square, keeping the image symmetric',
      { text: 'To avoid dividing by zero', why: 'width and height are never zero; the + 0.5 is about geometry, not safety.' },
    ], answer: 1, explain: 'Pixel x covers the strip from x to x + 1. Using x would shoot all rays through the top-left corners, shifting the image by half a pixel and making the leftmost and rightmost columns asymmetric. With + 0.5, the image centre sits exactly between the two middle pixels. Later, in the path tracing lessons, we will instead pick a random point inside the square for each sample: that is antialiasing.' },

    { type: 'recap', items: [
      'A [[ray]] is p(t) = o + t·d. With |d| = 1, t is the distance from the origin; t &lt; 0 is behind it.',
      'A renderer is an ideal [[pinhole camera]]: one ray per pixel through a point-sized hole, perfectly sharp. The [[image plane]] sits 1 unit in front of the eye.',
      'Pixel (x, y) → centre (x + 0.5, y + 0.5) → [[normalized device coordinates]] −1…+1 (y flipped) → u scaled by [[aspect ratio]] → both scaled by tan(fov/2).',
      'The [[camera frame]]: forward = normalize(lookAt − pos), right = normalize(forward × worldUp), up = right × forward. Order matters; straight up breaks it.',
      '<code>makeCamera(pos, lookAt, fovDeg)</code> and <code>cameraRay(cam, x, y)</code> are now yours and are reused in every later lesson.',
      'A ray that hits nothing sees the sky: a colour that depends only on its direction.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> the sky is lonely. In lesson 5 we put a ball in it. Finding where a ray hits a sphere turns out to be the quadratic equation from school, and it gives you two answers, sometimes one, sometimes none. Each case means something.</p>` },
  ],
});
}
