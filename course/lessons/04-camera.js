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

const MAKECAM_SRC = `function makeCamera(pos, lookAt, fovDeg) {
  const forward = normalize(sub(lookAt, pos));
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const tanHalf = Math.tan(fovDeg * PI / 360);   // tan(fov / 2), fov in radians = fovDeg * PI / 180
  return { pos, forward, right, up, tanHalf };
}`;

const CAMRAY_SRC = `function cameraRay(cam, x, y) {
  const aspect = width / height;
  const u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;
  const v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  const d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)));
  return { o: cam.pos, d };
}`;

const CAMERA_SRC = MAKECAM_SRC + '\n\n' + CAMRAY_SRC;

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
    { type: 'text', html: `<p>In lesson 0 we said a renderer follows light backwards: from the eye, through a pixel, into the [[scene]]. The thing we follow is a [[ray]]: a start point and a direction. You rode one in lesson 2; here is a quick refresher before we build a camera out of them.</p>
<p>To name the points <i>on</i> the ray we use one number, <b>t</b>: start at the origin, walk <i>t</i> steps of the direction vector. Slide t below and watch the readout do the arithmetic.</p>` },
    { type: 'widget', title: 'Walk along a ray', caption: 'Drag the dot labelled o (the origin) and the blue dot (direction d). Slide t. The ticks mark t = 1, 2, 3, … Negative t lies behind the origin (dashed): mathematically on the line, but not part of the ray. Tick the box to use a direction of length 2 and watch t stop meaning distance.', setup(el, api) {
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
    { type: 'math', formula: `p(<span class="hl">t</span>) = <span class="hb">o</span> + <span class="hl">t</span> · <span class="hv">d</span>`, legend: [
      ['p(t)', 'the point on the ray after walking t steps (a 3D position)'],
      ['o', 'the origin: where the ray starts (for camera rays, the eye)'],
      ['d', 'the direction: which way the ray goes. We always keep it at length 1 (a “unit vector”)'],
      ['t', 'the [[parameter t]]: how far along the ray. If |d| = 1, t is exactly the distance from o'],
    ], caption: 'In code: <code>add(o, mul(d, t))</code>. Three multiplications and three additions.' },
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
          + `light collected grows with the hole’s area: <b>${(st.a * st.a / 0.0625).toFixed(2)}×</b> the default`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Two things to take from the experiment:</p>
<ul><li><b>A smaller hole is sharper</b> but collects less light. A real pinhole camera needs exposures of seconds or minutes. A computer does not care how dim the image is, so our virtual hole has size <b>zero</b>: perfectly sharp, every pixel gets exactly one ray. (Lenses and blur come back later in the course, as depth of field.)</li>
<li><b>We can put the screen in front of the hole.</b> Mathematically, a screen at distance f in front of the eye shows the same picture as the back wall at distance f behind it, just the right way up. That imaginary screen is the [[image plane]]. Our camera rays start at the eye and pass through the pixels on it.</li></ul>` },
    { type: 'callout', kind: 'history', title: '2,400 years of pinholes', html: `<p>The Chinese philosopher <b>Mozi</b> (5th–4th century BC) described the inverted image through a small hole and explained it with straight-line light. Around 1021, <b>Ibn al-Haytham</b> (Alhazen) studied it with real experiments in his <i>Book of Optics</i>. <b>Johannes Kepler</b> gave it the name <i>camera obscura</i> in 1604.</p>
<p>In 1525 <b>Albrecht Dürer</b> published a woodcut of two men drawing a lute: a string runs from a fixed point on the wall, through a wooden frame, to a point on the lute, and they mark where the string crosses the frame. That is ray casting, done by hand, more than 400 years before computers did it (1968).</p>` },

    { type: 'h', text: 'From pixel numbers to a screen position' },
    { type: 'text', html: `<p>Our image is <code>width × height</code> pixels, indexed by integers: x from 0 (left) to width − 1, y from 0 (top) to height − 1, as in lesson 0. The camera does not care about resolution; it wants a position on the image: “a bit left of the middle, near the top”. Lesson 0 already turned x into a share of the width, 0 … 1. Here we want a slightly different ruler: <b>0 in the middle</b>, −1 at the left edge, +1 at the right edge.</p>
<p>Pick pixels below and read how the readout gets there. Then tick the box and aim at the pixel’s corner instead of its centre: compare the left-most and the right-most column.</p>` },
    { type: 'widget', title: 'Pixel to screen coordinates', caption: 'Click or drag over the grid to pick a pixel. The orange dot is the point we aim at. Change the resolution: the numbers depend on where the pixel is in the picture, not on how many pixels there are.', setup(el, api) {
      const st = { nx: 8, ny: 5, px: 5, py: 1, corner: false };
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
        const off = st.corner ? 0 : 0.5;
        const c = [x0 + (st.px + off) * cell, y0 + (st.py + off) * cell];
        api.circle(g, c, 5, null, ray);
        api.text(g, st.corner ? 'corner' : 'centre', c[0], c[1] + 14, ink, 'center', 11);
      }, { height: 280 });
      const pick = (x, y) => { if (!G) return; const i = Math.floor((x - G.x0) / G.cell), j = Math.floor((y - G.y0) / G.cell); if (i >= 0 && i < st.nx && j >= 0 && j < st.ny) { st.px = i; st.py = j; upd(); } };
      api.drag(f, () => [], { onEmpty: pick });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1)) return; const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); f.redraw(); });
      const c = api.controls(el);
      c.slider({ label: 'width (pixels)', min: 2, max: 16, step: 1, value: st.nx, format: v => String(v), onInput: v => { st.nx = v; f.redraw(); upd(); } });
      c.slider({ label: 'height (pixels)', min: 2, max: 12, step: 1, value: st.ny, format: v => String(v), onInput: v => { st.ny = v; f.redraw(); upd(); } });
      c.check({ label: 'aim at the corner (x) instead of the centre (x + 0.5)', value: false, onChange: v => { st.corner = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const px = Math.min(st.px, st.nx - 1), py = Math.min(st.py, st.ny - 1), off = st.corner ? 0 : 0.5;
        const sx = px + off, sy = py + off;
        const share = sx / st.nx, un = 2 * share - 1, vshare = sy / st.ny, vn = 1 - 2 * vshare;
        const uL = 2 * off / st.nx - 1, uR = 2 * (st.nx - 1 + off) / st.nx - 1;
        r.innerHTML = `1. pixel (${px}, ${py}) → aim at ${st.corner ? 'its corner' : 'its centre'} (${sx}, ${sy})<br>`
          + `2. share of the width: ${sx} / ${st.nx} = ${share.toFixed(3)} → ×2 − 1 → u = <b>${n3(un)}</b> &nbsp; share of the height: ${sy} / ${st.ny} = ${vshare.toFixed(3)} → 1 − 2·share → v = <b>${n3(vn)}</b><br>`
          + `left-most column u = ${n3(uL)}, right-most column u = ${n3(uR)} → ${Math.abs(uL + uR) < 1e-9 ? '<b>symmetric</b> around 0' : `<b>lopsided</b>: the picture is shifted by half a pixel`}`;
      }
      upd();
    } },
    { type: 'text', html: `<p>The readout did two small steps, one at a time:</p>
<p><b>1. Aim at the pixel centre.</b> Pixel x is a little square from x to x + 1. Its centre is x + 0.5. With the corner, the left-most column sits exactly on the edge (−1) but the right-most one stops a whole pixel short of +1: the picture is lopsided, shifted half a pixel to the left. With the centre, both ends are half a pixel in from the edge.</p>
<p><b>2. Rescale to −1 … +1.</b> Divide by the size to get the share (0 … 1, as in lesson 0), double it (0 … 2), subtract 1 (−1 … +1). For v we use 1 − 2·share instead, because pixel rows count downward but “up” in the world is positive. These positions are called [[normalized device coordinates]]: the image centre is (0, 0) whatever the resolution.</p>
<p>There is one catch. Both u and v now run from −1 to +1, but the image is wider than it is tall. Watch what that does to a circle.</p>` },
    { type: 'widget', title: 'Squeeze a circle into the screen', caption: 'The white region is every pixel where u² + v² is less than 0.6². Change the screen shape. Drag the orange probe and read the test. Then tick the box to multiply u by width / height first.', setup(el, api) {
      const R = 0.6;
      const RES = { '180x180': [180, 180], '320x180': [320, 180], '400x120': [400, 120], '160x240': [160, 240] };
      const st = { res: '320x180', fix: false, p: [0.42, 0.25] };
      let M = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), card = api.css('--card'), line = api.css('--line'), nrm = api.css('--nrm');
        const [rw, rh] = RES[st.res], asp = rw / rh;
        const k = Math.min((W - 60) / rw, (H - 50) / rh), sw = rw * k, sh = rh * k, ox = (W - sw) / 2, oy = (H - sh) / 2;
        M = { ox, oy, sw, sh };
        g.fillStyle = card; g.fillRect(ox, oy, sw, sh);
        g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(ox, oy, sw, sh);
        const cx = ox + sw / 2, cy = oy + sh / 2;
        const rx = st.fix ? R * sh / 2 : R * sw / 2, ry = R * sh / 2;
        g.save(); g.beginPath(); g.rect(ox, oy, sw, sh); g.clip();
        g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
        g.restore();
        api.line(g, [ox, cy], [ox + sw, cy], line, 1, [4, 4]);
        api.line(g, [cx, oy], [cx, oy + sh], line, 1, [4, 4]);
        api.text(g, 'u = −1', ox, oy + sh + 14, nrm, 'center', 11, 700);
        api.text(g, 'u = +1', ox + sw, oy + sh + 14, nrm, 'center', 11, 700);
        api.text(g, 'v = +1', ox + sw + 6, oy, nrm, 'left', 11, 700);
        api.text(g, 'v = −1', ox + sw + 6, oy + sh, nrm, 'left', 11, 700);
        api.text(g, `${rw} × ${rh} pixels`, ox, oy - 12, mute, 'left', 12);
        const pp = [ox + (st.p[0] + 1) / 2 * sw, oy + (1 - st.p[1]) / 2 * sh];
        api.knob(g, pp, api.css('--ray'));
      }, { height: 300 });
      api.drag(f, () => {
        if (!M) return [];
        return [{ x: M.ox + (st.p[0] + 1) / 2 * M.sw, y: M.oy + (1 - st.p[1]) / 2 * M.sh, set(x, y) { st.p = [Math.max(-1, Math.min(1, (x - M.ox) / M.sw * 2 - 1)), Math.max(-1, Math.min(1, 1 - (y - M.oy) / M.sh * 2))]; upd(); } }];
      });
      const c = api.controls(el);
      c.select({ label: 'screen', options: Object.keys(RES).map(k => [k, k.replace('x', ' × ')]), value: st.res, onChange: v => { st.res = v; f.redraw(); upd(); } });
      c.check({ label: 'multiply u by aspect = width / height', value: false, onChange: v => { st.fix = v; f.redraw(); upd(); } });
      const r = api.readout(el);
      function upd() {
        const [rw, rh] = RES[st.res], asp = rw / rh, [u, v] = st.p, uu = st.fix ? u * asp : u, s = uu * uu + v * v;
        const dw = st.fix ? R * rh : R * rw, dh = R * rh;
        r.innerHTML = `probe: u = ${n3(u)}, v = ${n3(v)}${st.fix ? ` &nbsp; aspect = ${rw} / ${rh} = ${asp.toFixed(3)} → u · aspect = ${n3(uu)}` : ''}<br>`
          + `${st.fix ? '(u·aspect)²' : 'u²'} + v² = ${n3(uu * uu)} + ${n3(v * v)} = <b>${n3(s)}</b> ${s < R * R ? '&lt;' : '≥'} ${n3(R * R)} → <b>${s < R * R ? 'inside' : 'outside'}</b><br>`
          + `the disc covers ${Math.round(dw)} × ${Math.round(dh)} pixels → <b>${Math.round(dw) === Math.round(dh) ? 'a circle' : 'stretched into an ellipse'}</b>`;
      }
      upd();
    } },
    { type: 'text', html: `<p>Without the fix, one unit of u is half the image <i>width</i> and one unit of v is half the image <i>height</i>. On a wide screen a unit of u is longer, so the disc stretches sideways. That is step 3:</p>
<p><b>3. Fix the [[aspect ratio]].</b> Multiply u by aspect = width / height. Now one unit is equally long in both directions, u runs from −aspect to +aspect, and circles stay circles.</p>
<p>The three steps as one formula:</p>` },
    { type: 'math', formula: `u = ( 2 · (<span class="hl">x + 0.5</span>) / width − 1 ) · <span class="hb">aspect</span>
v =   1 − 2 · (<span class="hl">y + 0.5</span>) / height`, legend: [
      ['x, y', 'integer pixel indices; y = 0 is the top row'],
      ['x + 0.5', 'step 1: the centre of the pixel, not its corner'],
      ['2 · share − 1', 'step 2: from 0 … 1 to −1 … +1 (and 1 − 2 · share for v, to flip it)'],
      ['aspect', 'step 3: width / height, e.g. 320 / 180 = 1.78'],
      ['u', 'horizontal position on the image: −aspect at the left edge, +aspect at the right edge'],
      ['v', 'vertical position: +1 at the top edge, −1 at the bottom edge'],
    ], caption: 'The edges of the image, not the outermost pixel centres, sit at exactly u = −aspect and +aspect, v = −1 and +1. The left-most pixel centre is half a pixel in: u = (−1 + 1/width)·aspect.' },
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
      slots: [
        { find: `  // TODO: pixel centre, then rescale to -1..+1. Remember: y = 0 is the TOP row,
  // but v must be +1 at the top.
  const u = 0;
  const v = 0;`, options: [
          'const u = 2 * (x + 0.5) / width - 1;\nconst v = 1 - 2 * (y + 0.5) / height;',
          'const u = 2 * x / width - 1;\nconst v = 1 - 2 * y / height;',
          'const u = 2 * (x + 0.5) / width - 1;\nconst v = 2 * (y + 0.5) / height - 1;',
          'const u = (x + 0.5) / width - 0.5;\nconst v = 0.5 - (y + 0.5) / height;',
        ] },
        { find: `  // TODO: this disc is stretched. Make it round using aspect.
  const inside = u * u + v * v < 0.6 * 0.6;`, options: [
          'const inside = (u * aspect) ** 2 + v * v < 0.6 * 0.6;',
          'const inside = (u / aspect) ** 2 + v * v < 0.6 * 0.6;',
          'const inside = u * u + (v * aspect) ** 2 < 0.6 * 0.6;',
        ] },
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
    { type: 'text', html: `<p>Our screen positions u and v are pure numbers. To turn them into directions we place the image in the world: a flat [[image plane]] exactly 1 unit in front of the eye. How tall should it be? That choice is the zoom of the camera. A tall plane catches rays from a wide cone of directions (wide angle). A short one catches only a narrow cone (telephoto).</p>
<p>Below is the camera from the side. Drag the top edge of the image plane up and down and watch the angle at the eye.</p>` },
    { type: 'widget', title: 'How tall is the image plane?', caption: 'Side view: the eye on the left, the image plane 1 unit to the right. Drag the orange handle (the top edge of the plane). The angle at the eye is half the field of view; the orange side is half the plane’s height.', setup(el, api) {
      const st = { h: 0.58 };
      const TABLE = [10, 20, 30, 45, 60, 75];
      let M = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio'), line = api.css('--line');
        const U = Math.min((W - 80) / 1.6, (H - 30) / 2 / 2.2), ex = Math.max(40, (W - 1.6 * U) / 2), ey = H / 2;
        M = { U, ex, ey };
        const toS = p => [ex + p[0] * U, ey - p[1] * U];
        for (let k = -2; k <= 2; k++) api.line(g, toS([1, k]), toS([1.08, k]), mute, 1);
        api.line(g, toS([1, -2.2]), toS([1, 2.2]), line, 1, [3, 4]);
        api.line(g, toS([1, -st.h]), toS([1, st.h]), nrm, 5);
        g.fillStyle = ray; g.globalAlpha = 0.12; g.beginPath(); g.moveTo(...toS([0, 0])); g.lineTo(...toS([1.6, st.h * 1.6])); g.lineTo(...toS([1.6, -st.h * 1.6])); g.closePath(); g.fill(); g.globalAlpha = 1;
        api.line(g, toS([0, 0]), toS([1.6, st.h * 1.6]), ray, 1.5);
        api.line(g, toS([0, 0]), toS([1.6, -st.h * 1.6]), ray, 1.5);
        api.line(g, toS([0, 0]), toS([1, 0]), ink, 2);
        api.line(g, toS([1, 0]), toS([1, st.h]), ray, 3);
        const a = Math.atan(st.h);
        g.strokeStyle = vio; g.lineWidth = 2; g.beginPath(); g.arc(ex, ey, U * 0.3, -a, 0); g.stroke();
        api.text(g, `${(a * 180 / Math.PI).toFixed(1)}°`, ex + U * 0.36, ey - U * 0.3 * Math.sin(a / 2) - 4, vio, 'left', 12, 700);
        api.text(g, '1', ex + U * 0.5, ey + 12, ink, 'center', 13, 700);
        api.text(g, `h = ${st.h.toFixed(2)}`, ex + U + 12, ey - st.h * U / 2, ray, 'left', 13, 700);
        api.text(g, 'image plane', ex + U, ey + 2.2 * U + 4, nrm, 'center', 11, 700);
        api.circle(g, [ex, ey], 6, null, ink);
        api.text(g, 'eye', ex - 10, ey, ink, 'right', 12);
        api.knob(g, toS([1, st.h]), ray);
      }, { height: 300 });
      api.drag(f, () => M ? [{ x: M.ex + M.U, y: M.ey - st.h * M.U, set(x, y) { st.h = Math.max(0.05, Math.min(2.2, (M.ey - y) / M.U)); upd(); } }] : []);
      const r = api.readout(el);
      function upd() {
        const a = Math.atan(st.h), deg = a * 180 / Math.PI;
        r.innerHTML = `half-angle = ${deg.toFixed(1)}° → field of view = 2 · ${deg.toFixed(1)}° = <b>${(2 * deg).toFixed(1)}°</b> &nbsp; half-height h = <b>${st.h.toFixed(3)}</b><br>`
          + `on the unit circle (lesson 3): sin ${deg.toFixed(1)}° = ${Math.sin(a).toFixed(3)}, cos ${deg.toFixed(1)}° = ${Math.cos(a).toFixed(3)} → sin / cos = <b>${Math.tan(a).toFixed(3)}</b> = h<br>`
          + 'angle → h: ' + TABLE.map(d => { const v = Math.tan(d * Math.PI / 180).toFixed(2); return Math.abs(d - deg) < 2.5 ? `<b>${d}° → ${v}</b>` : `${d}° → ${v}`; }).join(' &nbsp; ');
      }
      upd();
    } },
    { type: 'text', html: `<figure class="tfig" data-fig="tan-stretch"><svg viewBox="16 14 214 152" role="img" aria-label="Side view at 30 degrees: a small triangle under the unit circle with sides cos and sin, stretched along the ray until its bottom side is 1, where its height on the image plane is sin divided by cos.">
<path class="grid" d="M180 140A150 150 0 0 0 126.42 25.09"/>
<line x1="180" y1="30" x2="180" y2="150" stroke="var(--nrm)" stroke-width="1.5"/>
<line x1="30" y1="140" x2="180" y2="140" stroke="var(--ink)" stroke-width="1.5"/>
<line x1="159.9" y1="140" x2="159.9" y2="65" stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="4 3"/>
<line x1="180" y1="140" x2="180" y2="53.4" stroke="var(--ray)" stroke-width="2.5"/>
<line x1="30" y1="140" x2="180" y2="53.4" stroke="var(--ray)" stroke-width="1.5"/>
<path d="M58 140A28 28 0 0 0 54.25 126" fill="none" stroke="var(--vio)" stroke-width="1.5"/>
<text x="64" y="134">30°</text>
<circle cx="30" cy="140" r="3.5" fill="var(--ink)"/>
<circle cx="159.9" cy="65" r="3" fill="var(--ink)"/>
<circle cx="180" cy="53.4" r="3.5" fill="var(--ray)"/>
<text class="halo" x="153" y="56" text-anchor="end">(cos, sin)</text>
<text x="154" y="108" text-anchor="end">sin</text>
<text x="159.9" y="155" text-anchor="middle">cos</text>
<text x="181" y="155" text-anchor="middle">1</text>
<text class="strong" x="186" y="100">sin/cos</text>
</svg><figcaption>At 30°: the dashed triangle under the unit circle has bottom side cos = 0.87 and height sin = 0.5. Slide it out along the orange ray to the image plane (blue), where the bottom side is 1: every side grows by 1 / cos, so the height becomes sin / cos = 0.58.</figcaption></figure>
<p>Two things to notice. The height does not grow in step with the angle: 30° gives 0.58, but 60° gives 1.73, three times as much, and near 90° it shoots off to infinity. And the readout found h a second way: on the unit circle from lesson 3, the point at that angle is (cos, sin); stretch that triangle along the ray until its side along the eye’s axis is 1, and its height becomes sin / cos <span class="nw">(see <button type="button" class="figref" data-fig="tan-stretch">the figure</button>).</span></p>
<p>That ratio has a name: the <b>tangent</b>, written tan. It is nothing new, only a short name for sin divided by cos: tan(angle) = sin(angle) / cos(angle). Read it as a slope: for every 1 unit a ray at that angle travels forward, it climbs tan(angle) units. Our plane is 1 unit forward, so its half-height <i>is</i> tan of the angle. In JavaScript it is <code>Math.tan</code>, which wants radians, like <code>Math.cos</code> in lesson 3.</p>
<p>Photographers and renderers describe the zoom by the full angle, the [[field of view]] (FOV). In this course FOV is the <b>vertical</b> angle, from the bottom edge to the top edge of the image, so the angle in the triangle is FOV / 2.</p>` },
    { type: 'math', formula: `half height of the image plane = <span class="hl">tan(fov / 2)</span>
half width                     = aspect · tan(fov / 2)`, legend: [
      ['fov', 'vertical [[field of view]], in degrees in our API. Math.tan wants radians: radians = degrees · π / 180'],
      ['tan(fov/2)', 'the tangent of half the field of view: sin / cos of that angle. It says how far a ray at that angle has climbed after 1 unit forward, which is where the top edge of the plane is'],
      ['aspect', 'width / height: the plane is wider than tall by exactly the image’s shape'],
    ], caption: 'So a pixel at screen position (u, v) sits at height v · tan(fov/2) and sideways u · tan(fov/2) on the plane (u already includes aspect).' },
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
          + `half-width = aspect · tan(fov/2) = ${asp.toFixed(2)} · ${th.toFixed(3)} = ${(asp * th).toFixed(3)} → the angle whose tan is that (<code>Math.atan</code>) is ${(hfov / 2).toFixed(1)}° → horizontal fov = 2 · ${(hfov / 2).toFixed(1)}° = <b>${hfov.toFixed(1)}°</b><br>`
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
    { type: 'callout', kind: 'nerd', title: 'FOV and lenses', html: `<p>Photographers describe the same thing with focal length. On a 24 × 36 mm “full-frame” sensor, the vertical FOV is 2·atan(12 mm / focal length), where atan is tan run backwards: it takes the ratio and returns the angle (<code>Math.atan</code>). A 50 mm lens gives 27°; a phone’s main camera (about 26 mm equivalent) gives about 50° vertically; a 200 mm telephoto about 7°. Our tan(fov/2) is just 12 / focal length in disguise: the image plane at distance 1 is the sensor scaled down.</p>` },

    { type: 'h', text: 'Pointing the camera anywhere' },
    { type: 'text', html: `<p>So far the camera looked down −z. We want to place it anywhere and aim it at anything: “stand at (0, 1, 4), look at the ball at (0, 0.5, 0)”. For that we need the camera’s own three axes, its [[camera frame]]: <b>forward</b> (where it looks), <b>right</b> and <b>up</b>, all unit length and all perpendicular to each other ([[orthonormal]]).</p>
<p><b>Forward</b> is easy: the arrow from the camera to the target, normalized. For the other two we use the cross product from lesson 3: it takes two vectors and returns a third one perpendicular to both. Move the target below and watch the three arrows follow; the readout shows each cross product with its numbers.</p>` },
    { type: 'widget', title: 'The camera frame, live', caption: 'The camera stays at (0, 1, 3). Move the target with the sliders; orange = forward, red = right, green = up, the blue rectangle is the image plane. The dot products in the readout stay 0: the three arrows are always perpendicular. Now set target x = 0 and z = 3, so the target is straight above or below the camera.', setup(el, api) {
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
        const T = [st.tx, st.ty, st.tz], cr = V2.cross(fr.fw, [0, 1, 0]);
        r.innerHTML = `forward = normalize(target − camera) = normalize(${vs(V2.sub(T, pos))}) = <b>${vs(fr.fw)}</b><br>`
          + `cross(forward, (0, 1, 0)) = ${vs(cr)}, length ${fr.L.toFixed(3)} → right = <b>${vs(fr.right)}</b> &nbsp; up = cross(right, forward) = <b>${vs(fr.up)}</b><br>`
          + `forward·right = ${n3(V2.dot(fr.fw, fr.right))} &nbsp; forward·up = ${n3(V2.dot(fr.fw, fr.up))} &nbsp; right·up = ${n3(V2.dot(fr.right, fr.up))} &nbsp; |up| = ${V2.length(fr.up).toFixed(3)}`;
      }
      upd();
    } },
    { type: 'steps', title: 'Building the camera frame', items: [
      { title: 'Forward', html: '<p><code>forward = normalize(lookAt − pos)</code>. From the eye toward the target, length 1.</p>' },
      { title: 'Right', html: '<p>Right must be horizontal and perpendicular to forward. The world’s up direction is <code>(0, 1, 0)</code>. Both forward and world-up lie in the vertical plane we are looking along, so a vector perpendicular to both is horizontal and sideways: <code>right = normalize(cross(forward, (0,1,0)))</code>.</p><p>Normalize it, because when the camera tilts up or down, forward and world-up are no longer at 90°, and the cross product gets shorter. In the widget, raise target y and watch |cross(forward, worldUp)| drop below 1.</p>' },
      { title: 'Up', html: '<p>The camera’s own up must be perpendicular to both forward and right: <code>up = cross(right, forward)</code>. Two perpendicular unit vectors have a cross product of length 1, so no normalize is needed. When the camera tilts down, this up tilts back, like the top of your head when you look at your feet.</p>' },
      { title: 'Check the order', html: '<p>The cross product is not symmetric: <code>cross(a, b) = −cross(b, a)</code>. With forward = (0,0,−1): cross(forward, (0,1,0)) = (1, 0, 0). Good, right is +x. Swap the arguments and right becomes −x; up = cross(right, forward) then flips too, and the whole image comes out rotated by 180°.</p>' },
    ] },
    { type: 'math', formula: `<span class="hl">forward</span> = normalize(lookAt − pos)
<span class="hb">right</span>   = normalize(forward × (0, 1, 0))
<span class="hv">up</span>      = right × forward`, legend: [
      ['pos', 'where the camera (the eye, the pinhole) is'],
      ['lookAt', 'any point the camera should aim at'],
      ['×', 'the cross product: a vector perpendicular to both inputs. (a×b) = (a.y·b.z − a.z·b.y, a.z·b.x − a.x·b.z, a.x·b.y − a.y·b.x)'],
      ['(0, 1, 0)', 'the world’s up direction. In this course y is up'],
    ] },
    { type: 'callout', kind: 'warn', title: 'Looking straight up breaks the camera', html: `<p>If forward is parallel to (0, 1, 0), their cross product is the zero vector, and <code>normalize</code> has nothing to work with. Our runtime’s <code>normalize</code> returns the zero vector unchanged; many others divide by zero and give NaN, which spreads through every later calculation and renders as black or magenta pixels. In this course we simply never aim exactly straight up or down. Real engines switch to a different helper vector (for example (0, 0, 1)) when forward is nearly vertical.</p>` },
    { type: 'quiz', q: 'You accidentally write <code>right = normalize(cross([0, 1, 0], forward))</code>. What happens to the image?', options: [
      { text: 'Nothing: the cross product gives a perpendicular vector either way', why: 'It is perpendicular either way, but it points the opposite way: cross(b, a) = −cross(a, b).' },
      { text: 'It is mirrored left to right, nothing else', why: 'right flips, but up is computed from right (up = cross(right, forward)), so up flips as well.' },
      'It is rotated by 180°: left↔right and top↔bottom both swap',
      { text: 'Every ray becomes NaN', why: 'NaN only happens when the cross product is zero (looking straight up or down).' },
    ], answer: 2, explain: 'right becomes −right, and then up = cross(−right, forward) = −up. A pixel at the top-left now looks down and to the right: the picture is turned upside down and mirrored, which is a 180° rotation. Always sanity-check a new camera: an object to the right of the target must appear on the right of the image, and the sky must be at the top.' },

    { type: 'h', text: 'Write the camera' },
    { type: 'text', html: `<p>Time to write the two functions every remaining lesson of this course uses, one at a time. First the camera itself:</p>
<ul><li><code>makeCamera(pos, lookAt, fovDeg)</code> → <code>{ pos, forward, right, up, tanHalf }</code>, where <code>fovDeg</code> is the vertical [[field of view]] in degrees and <code>tanHalf = tan(fov / 2)</code>, the half-height of the image plane.</li></ul>
<p>To see the result without any objects in the scene, the render paints each pixel with its ray direction: each component mapped from −1…+1 to 0…1 with <code>d · 0.5 + 0.5</code>. Rays pointing right are reddish, up greenish, toward the viewer (+z) blueish. The function that makes those rays, <code>cameraRay</code>, is written for you this time; you write it next.</p>` },
    { type: 'code', id: 'camera', title: 'makeCamera', canvas: [320, 180], prelude: CAMRAY_SRC,
      task: `<p>Fill in <code>makeCamera</code>: the three axes of the [[camera frame]] and <code>tanHalf</code>. The render paints each pixel with its ray direction as a colour.</p>
<p>What to expect: the camera looks 45° to the right, so the centre ray is d ≈ (0.71, 0, −0.71), colour ≈ (0.85, 0.5, 0.15): orange-brown. Change <code>lookAt</code> to <code>[0, 0, -1]</code> and the centre turns olive, (0.5, 0.5, 0).</p>`,
      starter: `function makeCamera(pos, lookAt, fovDeg) {
  // TODO 1: forward = unit vector from pos toward lookAt
  const forward = [0, 0, 0];
  // TODO 2: right = forward × world up [0, 1, 0] (in this order), normalized
  const right = [0, 0, 0];
  // TODO 3: up = right × forward (in this order)
  const up = [0, 0, 0];
  // TODO 4: tan of HALF the field of view. Math.tan wants radians: deg * PI / 180
  const tanHalf = 0;
  return { pos, forward, right, up, tanHalf };
}

const cam = makeCamera([0, 0, 0], [1, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      solution: MAKECAM_SRC + `

const cam = makeCamera([0, 0, 0], [1, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      hints: [
        '<code>forward = normalize(sub(lookAt, pos))</code>.',
        'a × b in code is <code>cross(a, b)</code>: <code>right = normalize(cross(forward, [0, 1, 0]))</code>, <code>up = cross(right, forward)</code>.',
        '<code>tanHalf = Math.tan(fovDeg * PI / 360)</code>: half of fovDeg · π / 180.',
      ],
      slots: [
        { find: `  // TODO 1: forward = unit vector from pos toward lookAt
  const forward = [0, 0, 0];`, options: ['const forward = normalize(sub(lookAt, pos));', 'const forward = normalize(sub(pos, lookAt));', 'const forward = sub(lookAt, pos);', 'const forward = normalize(lookAt);'] },
        { find: `  // TODO 2: right = forward × world up [0, 1, 0] (in this order), normalized
  const right = [0, 0, 0];`, options: ['const right = normalize(cross(forward, [0, 1, 0]));', 'const right = normalize(cross([0, 1, 0], forward));', 'const right = cross(forward, [0, 1, 0]);', 'const right = normalize(cross(forward, [1, 0, 0]));'] },
        { find: `  // TODO 3: up = right × forward (in this order)
  const up = [0, 0, 0];`, options: ['const up = cross(right, forward);', 'const up = cross(forward, right);', 'const up = [0, 1, 0];', 'const up = cross(right, [0, 1, 0]);'] },
        { find: `  // TODO 4: tan of HALF the field of view. Math.tan wants radians: deg * PI / 180
  const tanHalf = 0;`, options: ['const tanHalf = Math.tan(fovDeg * PI / 360);', 'const tanHalf = Math.tan(fovDeg * PI / 180);', 'const tanHalf = Math.tan(fovDeg / 2);', 'const tanHalf = Math.tan(fovDeg * PI / 180) / 2;'] },
      ],
      check: `const c0 = makeCamera([0, 0, 0], [0, 0, -1], 90);
expect(near(c0.forward, [0, 0, -1]) && near(c0.right, [1, 0, 0]) && near(c0.up, [0, 1, 0]), 'a camera looking down −z has forward (0,0,−1), right (1,0,0), up (0,1,0)');
expect(near(c0.tanHalf, 1), 'fov 90° → tanHalf = tan(45°) = 1');
const c1 = makeCamera([5, 2, 0], [0, 2, 0], 60);
expect(near(c1.forward, [-1, 0, 0]) && near(c1.right, [0, 0, -1]) && near(c1.up, [0, 1, 0]) && near(c1.tanHalf, Math.tan(PI / 6)), 'a camera at (5,2,0) looking at (0,2,0): forward (−1,0,0), right (0,0,−1), up (0,1,0), tanHalf = tan 30°');
const c2 = makeCamera([0, 3, 3], [0, 0, 0], 40);
expect(near(length(c2.forward), 1) && near(length(c2.right), 1), 'forward and right are unit length even for a tilted camera (normalize both)');
expect(near(dot(c2.up, c2.forward), 0) && near(length(c2.up), 1) && c2.up[1] > 0, 'a camera tilted downward still has a unit up vector, perpendicular to forward, pointing mostly up');`,
    },
    { type: 'h', text: 'One ray per pixel' },
    { type: 'text', html: `<p>Now every piece is ready: screen position (u, v) from the pixel, the half-height tan(fov/2), and the three camera arrows. A pixel’s ray starts at the eye and goes to its spot on the image plane. To walk there: one step <b>forward</b> (the plane is 1 unit away), then sideways along <b>right</b>, then along <b>up</b>. Pick a pixel and watch the three arrows add up.</p>` },
    { type: 'widget', title: 'Assemble a pixel ray', caption: 'The camera (the dot labelled “camera”) and its image plane, a 16 × 9 grid of pixels (blue). Orange: one step forward to the plane’s centre. Red: sideways along right. Green: along up. They end on the chosen pixel (filled). The dashed line is the pixel’s ray; the violet dot is its direction d after normalizing (length 1).', setup(el, api) {
      const V = api.v, NX = 16, NY = 9, asp = NX / NY;
      const st = { px: 12, py: 2, fov: 50, aim: 0.35, yaw: 0.55 };
      const pos = [0, 0.8, 1.5];
      const frame = () => {
        const look = V.add(pos, [Math.sin(st.aim), -0.25, -Math.cos(st.aim)]);
        const fw = V.normalize(V.sub(look, pos)), right = V.normalize(V.cross(fw, [0, 1, 0])), up = V.cross(right, fw);
        const th = Math.tan(st.fov * Math.PI / 360);
        const un = 2 * (st.px + 0.5) / NX - 1, vn = 1 - 2 * (st.py + 0.5) / NY;
        const u = un * asp * th, v = vn * th;
        const B = V.add(pos, fw), Cp = V.add(B, V.mul(right, u)), D = V.add(Cp, V.mul(up, v));
        const sum = V.sub(D, pos), L = V.length(sum), d = V.div(sum, L);
        return { fw, right, up, th, un, vn, u, v, B, Cp, D, sum, L, d };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), bad = api.css('--bad'), vio = api.css('--vio');
        const al = 0.45, cY = Math.cos(st.yaw), sY = Math.sin(st.yaw);
        const Q = p => { const x1 = p[0] * cY - p[2] * sY, z1 = p[0] * sY + p[2] * cY; return [x1, p[1] * Math.cos(al) - z1 * Math.sin(al)]; };
        const F = frame();
        const thFit = Math.max(F.th, Math.tan(30 * Math.PI / 180));
        const fitPts = [pos, F.B, V.add(pos, V.mul(F.d, 1.6))];
        for (const a of [-1, 1]) for (const b of [-1, 1]) fitPts.push(V.add(V.add(F.B, V.mul(F.right, a * asp * thFit)), V.mul(F.up, b * thFit)));
        const qs = fitPts.map(Q), xs = qs.map(q => q[0]), ys = qs.map(q => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const s = Math.min((W - 48) / Math.max(0.1, x1 - x0), (H - 48) / Math.max(0.1, y1 - y0));
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, cx = W / 2, cy = H / 2;
        const P = p => { const q = Q(p); return [cx + (q[0] - mx) * s, cy - (q[1] - my) * s]; };
        const gy = pos[1] - 0.8;
        for (let k = -4; k <= 4; k++) { api.line(g, P([k, gy, -4]), P([k, gy, 4]), line, 1); api.line(g, P([-4, gy, k]), P([4, gy, k]), line, 1); }
        const pt = (a, b) => P(V.add(V.add(F.B, V.mul(F.right, a * asp * F.th)), V.mul(F.up, b * F.th)));
        for (let i = 0; i <= NX; i++) { const a = 2 * i / NX - 1; api.line(g, pt(a, -1), pt(a, 1), nrm, i === 0 || i === NX ? 2 : 0.6); }
        for (let j = 0; j <= NY; j++) { const b = 1 - 2 * j / NY; api.line(g, pt(-1, b), pt(1, b), nrm, j === 0 || j === NY ? 2 : 0.6); }
        const a0 = 2 * st.px / NX - 1, a1 = 2 * (st.px + 1) / NX - 1, b0 = 1 - 2 * st.py / NY, b1 = 1 - 2 * (st.py + 1) / NY;
        g.fillStyle = nrm; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(...pt(a0, b0)); g.lineTo(...pt(a1, b0)); g.lineTo(...pt(a1, b1)); g.lineTo(...pt(a0, b1)); g.closePath(); g.fill(); g.globalAlpha = 1;
        api.line(g, P(pos), P(V.add(pos, V.mul(F.d, 3.2))), mute, 1.5, [5, 4]);
        api.arrow(g, P(pos), P(F.B), ray, 4);
        if (Math.abs(F.u) > 1e-3) api.arrow(g, P(F.B), P(F.Cp), bad, 4);
        if (Math.abs(F.v) > 1e-3) api.arrow(g, P(F.Cp), P(F.D), ok, 4);
        api.circle(g, P(V.add(pos, F.d)), 6, null, vio);
        api.circle(g, P(pos), 7, null, ink);
        const mid = (a, b) => { const p = P(a), q = P(b); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
        const fl = mid(pos, F.B);
        api.text(g, 'forward', fl[0], fl[1] + 16, ray, 'center', 13, 700);
        if (Math.abs(F.u) > 1e-3) { const m = mid(F.B, F.Cp); api.text(g, 'u·tan·right', m[0], m[1] + 16, bad, 'center', 13, 700); }
        if (Math.abs(F.v) > 1e-3) { const m = mid(F.Cp, F.D); api.text(g, 'v·tan·up', m[0] + 10, m[1], ok, 'left', 13, 700); }
        const dl = P(V.add(pos, F.d));
        api.text(g, 'd', dl[0] - 10, dl[1] - 12, vio, 'center', 13, 700);
        api.text(g, 'camera', Math.max(28, P(pos)[0]), P(pos)[1] + 20, ink, 'center', 13, 700);
      }, { height: 400 });
      const c = api.controls(el);
      c.slider({ label: 'pixel x', min: 0, max: NX - 1, step: 1, value: st.px, format: v => String(v), onInput: v => { st.px = v; f.redraw(); upd(); } });
      c.slider({ label: 'pixel y', min: 0, max: NY - 1, step: 1, value: st.py, format: v => String(v), onInput: v => { st.py = v; f.redraw(); upd(); } });
      c.slider({ label: 'field of view', min: 10, max: 100, step: 1, value: st.fov, format: v => v + '°', onInput: v => { st.fov = v; f.redraw(); upd(); } });
      c.slider({ label: 'turn the camera', min: -1, max: 1, step: 0.01, value: st.aim, onInput: v => { st.aim = v; f.redraw(); upd(); } });
      c.slider({ label: 'view angle', min: -1.5, max: 1.5, step: 0.01, value: st.yaw, onInput: v => { st.yaw = v; f.redraw(); } });
      const r = api.readout(el);
      function upd() {
        const F = frame();
        r.innerHTML = `pixel (${st.px}, ${st.py}) of ${NX} × ${NY}: u = ${n3(F.un)} · ${asp.toFixed(3)} · tan(${st.fov / 2}°) = ${n3(F.un)} · ${asp.toFixed(3)} · ${F.th.toFixed(3)} = <b>${n3(F.u)}</b> &nbsp; v = ${n3(F.vn)} · ${F.th.toFixed(3)} = <b>${n3(F.v)}</b><br>`
          + `<span style="color:var(--ray)">forward ${vs(F.fw)}</span> + <span style="color:var(--bad)">${n3(F.u)} · right ${vs(F.right)}</span> + <span style="color:var(--ok)">${n3(F.v)} · up ${vs(F.up)}</span><br>`
          + `= ${vs(F.sum)}, length ${F.L.toFixed(3)} → d = sum / ${F.L.toFixed(3)} = <b>${vs(F.d)}</b>`;
      }
      upd();
    } },
    { type: 'math', formula: `d = normalize( <span class="hl">forward</span> + <span class="hb">u · tan(fov/2)</span> · right + <span class="hv">v · tan(fov/2)</span> · up )
o = camera position`, legend: [
      ['u, v', 'the pixel’s screen position from the section above (u already includes aspect)'],
      ['tan(fov/2)', 'the half-height of the image plane, so u · tan(fov/2) and v · tan(fov/2) are real distances on it'],
      ['forward, right, up', 'the [[camera frame]] from makeCamera'],
      ['normalize', 'the sum points to the right spot but is longer than 1; we keep ray directions at length 1'],
    ] },
    { type: 'text', html: `<p>Second function:</p>
<ul><li><code>cameraRay(cam, x, y)</code> → <code>{ o, d }</code>: the ray through the centre of pixel (x, y), with <code>d</code> normalized. Use the globals <code>width</code> and <code>height</code>.</li></ul>` },
    { type: 'code', id: 'camera-ray', title: 'cameraRay', canvas: [320, 180], prelude: MAKECAM_SRC,
      task: `<p>Your <code>makeCamera</code> is in the prelude. Fill in <code>cameraRay</code>: the screen position of the pixel centre, scaled by aspect (u only) and by <code>cam.tanHalf</code> (both), then the direction as in the widget.</p>
<p>What to expect: the centre ray is d = (0, 0, −1), colour (0.5, 0.5, 0), olive (−1 maps to 0, so no blue). Moving right, d.x grows, so the image gets redder; moving up, it gets greener.</p>`,
      starter: `function cameraRay(cam, x, y) {
  const aspect = width / height;
  // TODO 1: screen position of the pixel centre, -1..+1, v positive at the top
  // TODO 2: scale u by aspect, then both by cam.tanHalf
  const u = 0;
  const v = 0;
  // TODO 3: d = normalize(forward + u * right + v * up)
  const d = [0, 0, -1];
  return { o: cam.pos, d };
}

const cam = makeCamera([0, 0, 0], [0, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      solution: CAMRAY_SRC + `

const cam = makeCamera([0, 0, 0], [0, 0, -1], 60);
render((x, y) => {
  const { d } = cameraRay(cam, x, y);
  return add(mul(d, 0.5), 0.5);   // direction -1..1  ->  colour 0..1
});`,
      hints: [
        'Same as <code>screenUV</code>: <code>2 * (x + 0.5) / width - 1</code> and <code>1 - 2 * (y + 0.5) / height</code>.',
        '<code>u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf</code> and <code>v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf</code>.',
        '<code>d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)))</code>.',
      ],
      slots: [
        { find: `  // TODO 1: screen position of the pixel centre, -1..+1, v positive at the top
  // TODO 2: scale u by aspect, then both by cam.tanHalf
  const u = 0;
  const v = 0;`, options: [
          'const u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;\nconst v = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;',
          'const u = (2 * (x + 0.5) / width - 1) * cam.tanHalf;\nconst v = (1 - 2 * (y + 0.5) / height) * aspect * cam.tanHalf;',
          'const u = (2 * (x + 0.5) / width - 1) * aspect;\nconst v = (1 - 2 * (y + 0.5) / height);',
          'const u = (2 * (x + 0.5) / width - 1) * aspect * cam.tanHalf;\nconst v = (2 * (y + 0.5) / height - 1) * cam.tanHalf;',
        ] },
        { find: `  // TODO 3: d = normalize(forward + u * right + v * up)
  const d = [0, 0, -1];`, options: [
          'const d = normalize(add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v)));',
          'const d = add(add(cam.forward, mul(cam.right, u)), mul(cam.up, v));',
          'const d = normalize(add(add([0, 0, -1], mul(cam.right, u)), mul(cam.up, v)));',
          'const d = normalize(add(add(cam.forward, mul(cam.up, u)), mul(cam.right, v)));',
        ] },
      ],
      check: `const c0 = makeCamera([0, 0, 0], [0, 0, -1], 90);
const mid = cameraRay(c0, width / 2 - 0.5, height / 2 - 0.5);
expect(near(mid.d, [0, 0, -1]) && near(mid.o, [0, 0, 0]), 'the ray through the exact image centre starts at the camera and points straight forward');
const a = cameraRay(c0, 0, 0).d, b = cameraRay(c0, width - 1, height - 1).d;
expect(near(length(a), 1) && near(a, [-b[0], -b[1], b[2]]), 'corner rays are unit length and mirror-symmetric: top-left = bottom-right with x and y negated');
expect(near(cameraRay(c0, -0.5, height / 2 - 0.5).d, normalize([-width / height, 0, -1])), 'the left image edge is at u = −aspect · tan(fov/2): the aspect ratio is applied to u');
expect(near(cameraRay(c0, width / 2 - 0.5, -0.5).d, normalize([0, 1, -1])), 'the top image edge is 45° up for a 90° vertical fov: v is +1 at the top');
const c6 = makeCamera([0, 0, 0], [0, 0, -1], 60);
expect(near(cameraRay(c6, width / 2 - 0.5, -0.5).d, normalize([0, Math.tan(PI / 6), -1])), 'with a 60° fov the top edge is 30° up: u and v are both scaled by cam.tanHalf');
const c1 = makeCamera([5, 2, 0], [0, 2, 0], 60);
const r1 = cameraRay(c1, width / 2 - 0.5, height / 2 - 0.5);
expect(near(r1.d, [-1, 0, 0]) && near(r1.o, [5, 2, 0]), 'with a turned camera the centre ray follows cam.forward and starts at cam.pos: use the camera’s axes, not fixed ones');`,
    },
    { type: 'callout', kind: 'try', title: 'Play with it', html: `<p>In the exercise above, change <code>lookAt</code> to <code>[1, 0, -1]</code> (look 45° to the right): the colours shift toward red, because every ray now has a bigger x. Change the FOV to 10: the image becomes almost flat olive, because all rays point nearly the same way. Change it to 150: the corners get extreme.</p>` },

    { type: 'h', text: 'Your first sky' },
    { type: 'text', html: `<p>A ray that hits nothing flies off to infinity and sees the sky. The sky colour depends only on the direction, and mostly on how high the ray points: its y component, <code>d[1]</code>, from −1 (straight down) to +1 (straight up).</p>
<p>A clear sky is deep blue overhead and pale, almost white near the horizon. The reason is that near the horizon you look through far more air, and the air scatters all colours back at you. The physics behind it is called Rayleigh scattering, and it also explains why the sky is blue at all; today a gradient is enough. Below the horizon we have no ground yet, so we paint it dark.</p>
<p>Drag the direction around and watch the colour follow d.y. Then aim it at the sun.</p>` },
    { type: 'widget', title: 'The sky, one direction at a time', caption: 'A vertical slice through all directions, seen from the side, facing the sun. The ring shows the colour each direction sees. Drag the handle on the ring to aim a ray. The yellow mark is the sun: rays within 3° of it see the sun disc.', setup(el, api) {
      const V = api.v;
      const SUN = V.normalize([0.3, 0.25, -1]), HORIZON = [0.85, 0.9, 1.0], ZENITH = [0.12, 0.3, 0.75], GROUND = [0.3, 0.27, 0.24], DARK = [0.03, 0.03, 0.03], SUNC = [20, 18, 14];
      const COS3 = Math.cos(3 * Math.PI / 180);
      const hz = V.normalize([SUN[0], 0, SUN[2]]);
      const dirOf = a => [Math.cos(a) * hz[0], Math.sin(a), Math.cos(a) * hz[2]];
      const sunA = Math.atan2(SUN[1], Math.hypot(SUN[0], SUN[2]));
      const st = { a: 0.45 };
      const sky = d => {
        const base = d[1] >= 0 ? V.mix(HORIZON, ZENITH, d[1]) : V.mix(GROUND, DARK, Math.min(1, -3 * d[1]));
        const sun = V.dot(d, SUN) > COS3;
        return { base, sun, c: sun ? V.add(base, SUNC) : base };
      };
      const rgb = c => `rgb(${c.map(x => Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, x))))).join(',')})`;
      let M = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute');
        const R = Math.min(W * 0.36, H * 0.4), cx = W / 2, cy = H / 2;
        M = { R, cx, cy };
        const N = 180;
        for (let k = 0; k < N; k++) {
          const a0 = -Math.PI + 2 * Math.PI * k / N, a1 = a0 + 2 * Math.PI / N + 0.01;
          g.strokeStyle = rgb(sky(dirOf((a0 + a1) / 2)).c); g.lineWidth = 18;
          g.beginPath(); g.arc(cx, cy, R, -a1, -a0); g.stroke();
        }
        api.line(g, [cx - R - 24, cy], [cx + R + 24, cy], mute, 1, [5, 4]);
        api.text(g, 'horizon', cx + R + 24, cy - 10, mute, 'right', 11);
        api.text(g, 'up', cx, cy - R - 20, mute, 'center', 11);
        api.text(g, 'down', cx, cy + R + 20, mute, 'center', 11);
        api.text(g, 'toward the sun →', cx + R + 24, cy + 12, mute, 'right', 11);
        const sp = [cx + Math.cos(sunA) * (R + 16), cy - Math.sin(sunA) * (R + 16)];
        api.circle(g, sp, 6, ink, '#ffd84a', 1.5);
        const d = dirOf(st.a), hp = [cx + Math.cos(st.a) * R, cy - Math.sin(st.a) * R];
        api.arrow(g, [cx, cy], [cx + Math.cos(st.a) * (R - 14), cy - Math.sin(st.a) * (R - 14)], ink, 2.5);
        api.circle(g, [cx, cy], 5, null, ink);
        const s = sky(d);
        g.fillStyle = rgb(s.c); g.strokeStyle = ink; g.lineWidth = 1.5;
        g.fillRect(12, 12, 46, 46); g.strokeRect(12, 12, 46, 46);
        api.text(g, 'this ray', 35, 68, ink, 'center', 11);
        api.knob(g, hp, ink);
      }, { height: 320 });
      api.drag(f, () => M ? [{ x: M.cx + Math.cos(st.a) * M.R, y: M.cy - Math.sin(st.a) * M.R, set(x, y) { st.a = Math.atan2(M.cy - y, x - M.cx); upd(); } }] : [], { onEmpty: (x, y) => { if (M) { st.a = Math.atan2(M.cy - y, x - M.cx); upd(); } } });
      const r = api.readout(el);
      function upd() {
        const d = dirOf(st.a), s = sky(d), cs = V.dot(d, SUN), ang = Math.acos(Math.max(-1, Math.min(1, cs))) * 180 / Math.PI;
        r.innerHTML = `d = ${vs(d)} &nbsp; d.y = <b>${n2(d[1])}</b><br>`
          + (d[1] >= 0 ? `d.y ≥ 0 → mix(horizon, zenith, ${n2(d[1])}) = <b>${vs(s.base)}</b>` : `d.y &lt; 0 → mix(ground, dark, min(1, −3 · ${n2(d[1])}) = ${n2(Math.min(1, -3 * d[1]))}) = <b>${vs(s.base)}</b>`) + '<br>'
          + `d · sunDir = ${cs.toFixed(5)} = cos ${ang.toFixed(1)}° ${s.sun ? `&gt; cos 3° = ${COS3.toFixed(5)} → <b>sun!</b> add ${vs(SUNC)}` : `&lt; cos 3° = ${COS3.toFixed(5)} → no sun`}`;
      }
      upd();
    } },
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
      slots: [
        { find: `  // TODO: gradient by d[1] (see the task), then the sun
  return [0.5, 0.5, 0.5];`, options: [
          'let c;\nif (d[1] >= 0) c = mix(HORIZON, ZENITH, d[1]);\nelse c = mix(GROUND, [0.03, 0.03, 0.03], Math.min(1, -3 * d[1]));\nif (dot(d, SUN) > 0.99863) c = add(c, [20, 18, 14]);\nreturn c;',
          'let c;\nif (d[1] >= 0) c = mix(ZENITH, HORIZON, d[1]);\nelse c = mix(GROUND, [0.03, 0.03, 0.03], Math.min(1, -3 * d[1]));\nif (dot(d, SUN) > 0.99863) c = add(c, [20, 18, 14]);\nreturn c;',
          'let c;\nif (d[1] >= 0) c = mix(HORIZON, ZENITH, d[1]);\nelse c = mix(GROUND, [0.03, 0.03, 0.03], Math.min(1, 3 * d[1]));\nif (dot(d, SUN) > 0.99863) c = add(c, [20, 18, 14]);\nreturn c;',
          'let c;\nif (d[1] >= 0) c = mix(HORIZON, ZENITH, d[1]);\nelse c = mix(GROUND, [0.03, 0.03, 0.03], Math.min(1, -3 * d[1]));\nif (dot(d, SUN) > 3) c = add(c, [20, 18, 14]);\nreturn c;',
        ] },
      ],
      check: `expect(typeof sky === 'function', 'sky is defined');
const up = sky([0, 1, 0]), hor = sky([1, 0, 0]), down = sky([0, -1, 0]);
expect(near(up, [0.12, 0.3, 0.75], 0.02), 'straight up is the zenith colour (0.12, 0.3, 0.75)');
expect(near(hor, [0.85, 0.9, 1.0], 0.02), 'at the horizon the sky is pale (0.85, 0.9, 1.0)');
expect(luminance(down) < 0.06, 'straight down is dark ground');
expect(luminance(sky(normalize([0.3, 0.25, -1]))) > 5, 'looking straight at SUN gives a very bright sun');
expect(luminance(sky(normalize([0.3, 0.6, -1]))) < 1, 'a direction about 16° away from the sun is ordinary sky');
expect(near(sky([0, 0.5, -0.8660254]), mix([0.85, 0.9, 1.0], [0.12, 0.3, 0.75], 0.5), 0.02), 'halfway up (d.y = 0.5) is halfway between horizon and zenith');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Why the sun is 20 and not 1', html: `<p>Colours here are [[linear rgb]]: proportional to the actual light. The real sun is roughly 200,000 times brighter than the blue sky around it. A screen cannot show that, so the display clips everything above 1 to white. Storing the true brightness still matters: later in the course, tone mapping compresses those huge values gracefully, and once the sun lights the scene, its 20 (or 200,000) is what makes sunlit surfaces so much brighter than shaded ones.</p>` },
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
