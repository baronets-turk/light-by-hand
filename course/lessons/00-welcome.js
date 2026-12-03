{
const CW = 320, CH = 180;

function screenFrame(g, api, W, H, cw, ch) {
  const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
  const padL = W < 520 ? 58 : 96, padR = W < 520 ? 54 : 104, padT = 46, padB = 52;
  const sw = Math.min(W - padL - padR, (H - padT - padB) * cw / ch), sh = sw * ch / cw;
  const ox = padL + (W - padL - padR - sw) / 2, oy = padT;
  g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(ox, oy, sw, sh);
  api.arrow(g, [ox, oy - 18], [ox + sw, oy - 18], ray, 2.5);
  api.text(g, 'x →', ox + sw / 2, oy - 34, ray, 'center', 13, 700);
  api.text(g, '0', ox, oy - 34, ray, 'center', 12);
  api.text(g, `width − 1 = ${cw - 1}`, ox + sw, oy - 34, ray, 'right', 12);
  api.arrow(g, [ox - 18, oy], [ox - 18, oy + sh], nrm, 2.5);
  api.text(g, 'y ↓', ox - 30, oy + sh / 2, nrm, 'right', 13, 700);
  api.text(g, '0', ox - 26, oy + 6, nrm, 'right', 12);
  api.text(g, `${ch - 1}`, ox - 26, oy + sh - 6, nrm, 'right', 12);
  api.text(g, '= height − 1', ox - 26, oy + sh + 12, nrm, 'right', 11);
  api.line(g, [ox, oy + sh + 18], [ox + sw, oy + sh + 18], mute, 1);
  api.line(g, [ox, oy + sh + 12], [ox, oy + sh + 24], mute, 1);
  api.line(g, [ox + sw, oy + sh + 12], [ox + sw, oy + sh + 24], mute, 1);
  api.text(g, `width = ${cw} pixels`, ox + sw / 2, oy + sh + 34, mute, 'center', 12);
  api.line(g, [ox + sw + 14, oy], [ox + sw + 14, oy + sh], mute, 1);
  api.line(g, [ox + sw + 8, oy], [ox + sw + 20, oy], mute, 1);
  api.line(g, [ox + sw + 8, oy + sh], [ox + sw + 20, oy + sh], mute, 1);
  api.text(g, 'height', ox + sw + 24, oy + sh / 2 - 9, mute, 'left', 12);
  api.text(g, `= ${ch} px`, ox + sw + 24, oy + sh / 2 + 9, mute, 'left', 12);
  return { ox, oy, sw, sh };
}

Course.glossary({
  'pixel': 'One dot of the screen. It shows one colour, stored as three numbers: red, green and blue.',
  'rendering': 'Computing an image from a description of a scene: shapes, materials, lights and a camera.',
  'ray': 'A half-line: a start point plus a direction. In rendering, a ray is the path a bit of light travels along.',
  'path tracing': 'A rendering method that follows random paths of light through many bounces and averages them. It simulates real light transport, so shadows, reflections and indirect light come out on their own.',
  'rasterization': 'The method games use: for each triangle, find which pixels it covers. Very fast, but most lighting effects must be faked.',
  'shader': 'A small program that runs on the GPU, usually once per pixel, all pixels in parallel.',
  'gpu': 'Graphics Processing Unit: a chip with thousands of small cores that run the same program on many pixels at the same time.',
  'linear rgb': 'Colour numbers proportional to the real amount of light. Twice the number means twice the light. All lighting math happens here.',
  'scene': 'Everything the renderer knows about the world: objects, their materials, the lights and the camera.',
});

Course.lesson({
  id: 'welcome',
  num: 0,
  part: 'Start here',
  title: 'What rendering really is',
  minutes: 20,
  summary: 'The one question every renderer answers, the plan for this course, and your first program in the built-in editor.',
  goals: [
    'explain in one sentence what a renderer computes',
    'know the difference between [[rasterization]] and [[ray]] tracing',
    'run and change code in the editor, and pass your first check',
  ],
  blocks: [
    { type: 'h', text: 'One question, two million times' },
    { type: 'text', html: `<p>A screen is a grid of tiny dots called [[pixel|pixels]]. A full-HD screen has 1920 × 1080 ≈ 2 million of them. <b>[[rendering|Rendering]] is answering one question for every pixel: what colour should it be?</b></p>
<p>To answer it realistically, we pretend the pixel is a tiny camera sensor and ask: <i>which light arrives here, and where did that light come from?</i> Follow that question backwards through the [[scene]] and you get shadows, reflections, glass and soft light, all from the same idea.</p>` },
    { type: 'widget', title: 'Follow one pixel backwards', caption: 'Picture the screen as a window between the eye and the scene. Drag along the column of pixels labelled "screen" to pick one. A [[ray]] (a straight line of sight) leaves the eye through that pixel and hits the scene. From the hit point we look towards the light. Green dashed line: the light is visible, so the point is lit. Grey: something is in the way, so the point is in shadow. The short blue arrow shows which way the surface faces at the hit point.', setup(el, api) {
      const st = { px: 9 };
      const N = 16;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), ok = api.css('--ok'), nrm = api.css('--nrm');
        const eye = [W * 0.08, H * 0.55];
        const sx = W * 0.24, top = H * 0.14, bot = H * 0.92, cell = (bot - top) / N;
        f.grid = { sx, top, cell };
        for (let i = 0; i < N; i++) {
          g.fillStyle = i === st.px ? ray : api.css('--line');
          g.fillRect(sx - 6, top + i * cell + 1, 12, cell - 2);
        }
        api.text(g, 'screen', sx, top - 14, mute, 'center');
        api.circle(g, eye, 7, null, ink);
        api.text(g, 'eye', eye[0], eye[1] + 20, ink, 'center');
        const floorY = H * 0.86;
        api.line(g, [sx + 20, floorY], [W - 10, floorY], mute, 2);
        const sc = [W * 0.66, floorY - H * 0.2], sr = H * 0.2;
        api.circle(g, sc, sr, ink, api.css('--panel'), 2);
        const L = [W * 0.86, H * 0.12];
        api.circle(g, L, 9, null, '#f5b301');
        api.text(g, 'light', L[0], L[1] - 20, ink, 'center');
        const p = [sx, top + (st.px + 0.5) * cell];
        const d = api.v.normalize([p[0] - eye[0], p[1] - eye[1], 0]);
        const o = [eye[0], eye[1], 0];
        let t = Infinity, n = null, hitWhat = '';
        const oc = [o[0] - sc[0], o[1] - sc[1], 0];
        const b = api.v.dot(oc, d), q = b * b - (api.v.dot(oc, oc) - sr * sr);
        if (q >= 0) { const tt = -b - Math.sqrt(q); if (tt > 0) { t = tt; hitWhat = 'sphere'; } }
        if (d[1] > 0) { const tf = (floorY - o[1]) / d[1]; if (tf > 0 && tf < t) { t = tf; hitWhat = 'floor'; } }
        if (t === Infinity) {
          api.arrow(g, eye, [eye[0] + d[0] * W, eye[1] + d[1] * W], ray, 2.5);
          api.text(g, 'misses everything: sky colour', W * 0.6, H * 0.06, ray, 'center');
          return;
        }
        const P = [o[0] + d[0] * t, o[1] + d[1] * t];
        api.arrow(g, eye, P, ray, 2.5);
        if (hitWhat === 'sphere') n = api.v.normalize([P[0] - sc[0], P[1] - sc[1], 0]); else n = [0, -1, 0];
        const toL = [L[0] - P[0], L[1] - P[1], 0], dl = api.v.length(toL), ld = api.v.normalize(toL);
        let vis = api.v.dot(ld, n) > 0;
        if (vis && hitWhat === 'floor') {
          const oc2 = [P[0] - sc[0], P[1] - sc[1], 0], b2 = api.v.dot(oc2, ld), q2 = b2 * b2 - (api.v.dot(oc2, oc2) - sr * sr);
          if (q2 >= 0 && -b2 - Math.sqrt(q2) > 0 && -b2 - Math.sqrt(q2) < dl) vis = false;
        }
        api.line(g, P, L, vis ? ok : mute, 2, [6, 5]);
        api.arrow(g, P, [P[0] + n[0] * 40, P[1] + n[1] * 40], nrm, 2);
        api.circle(g, P, 5, null, ink);
        api.text(g, `hit the ${hitWhat}: ${vis ? 'lit' : 'in shadow'}`, P[0], P[1] + (hitWhat === 'floor' ? 22 : -22), ink, 'center');
      }, { height: 320 });
      api.drag(f, () => [], { onEmpty: (x, y) => { if (!f.grid) return; const k = Math.floor((y - f.grid.top) / f.grid.cell); if (k >= 0 && k < N) st.px = k; } });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1) || !f.grid) return; const r = f.canvas.getBoundingClientRect(); const k = Math.floor((e.clientY - r.top - f.grid.top) / f.grid.cell); if (k >= 0 && k < N && k !== st.px) { st.px = k; f.redraw(); } });
    } },
    { type: 'h', text: 'Two ways to make pixels' },
    { type: 'table', head: ['', '[[rasterization|Rasterization]]', 'Ray tracing / [[path tracing]]'], rows: [
      ['Idea', 'Build every shape out of flat triangles. For each triangle, find the pixels it covers', 'For each pixel, find what the ray through it hits'],
      ['Speed', 'Extremely fast; every game uses it', 'Slower; every pixel needs many rays'],
      ['Shadows, reflections, glass', 'Faked with separate tricks', 'Come out naturally from the physics'],
      ['Used by', 'Games, UIs, maps', 'Film (Pixar, Disney), Blender Cycles, product shots, modern game lighting'],
    ], caption: 'This course teaches ray tracing, because it teaches the physics of light. Once you understand it, rasterization is easy.' },
    { type: 'steps', title: 'The road from zero to a physically based renderer', items: [
      { title: 'Numbers', html: '<p>Pixels, colour and light as numbers. Why <code>0.5</code> on screen is not half the light. (Lesson 1)</p>' },
      { title: 'Vectors', html: '<p>Positions and directions in 3D written as numbers, and the few operations on them that a renderer needs: lengths, angles, how much light a tilted surface catches. (Lessons 2–3)</p>' },
      { title: 'Geometry', html: '<p>Rays, a camera, and finding where a ray hits a sphere, a plane or a box. School algebra, used cleverly. (Lessons 4–6)</p>' },
      { title: 'First images', html: '<p>Lighting, shadows, mirrors and glass. You will have a classic ray tracer, the kind from 1980. (Lessons 7–9)</p>' },
      { title: 'Physics', html: '<p>How light is measured, how to get an answer by averaging many random tries, and the one equation that describes all the light in a scene. Your renderer becomes a <b>path tracer</b>, then learns shiny materials and how to make less noise. (Lessons 10–16)</p>' },
      { title: 'GPU', html: '<p>Port everything to a [[shader]] so the [[gpu]] runs millions of light paths per second. Then make it behave like a real camera (focus, exposure) and split white light into a rainbow. (Lessons 17–20)</p>' },
      { title: 'Pro', html: '<p>Triangles, ways to make a million of them fast, textures, noise removal and where research is today. (Lesson 21)</p>' },
      { title: 'Playground and cheat sheet', html: '<p>Two complete path tracers to change freely, and every formula of the course on one page. (Lessons 22–23)</p>' },
    ] },
    { type: 'h', text: 'Your first program' },
    { type: 'text', html: `<p>Below is a real code editor. The code runs in your browser and draws into the black box on the right. The <code>render</code> function calls your function once per pixel with its coordinates <code>x</code> and <code>y</code>, and you return a colour as <code>[red, green, blue]</code>, each from 0 (none) to 1 (full).</p>
<p>Keyboard: <b>⌘/Ctrl + Enter</b> runs, <b>Tab</b> indents, <b>⌘/Ctrl + /</b> comments a line out. Your code is saved automatically.</p>` },
    { type: 'code', id: 'first', title: 'Paint the screen', canvas: [CW, CH],
      task: `<p>Run the code as it is. Then change it so the whole image is <b>orange</b>: full red, about half green, no blue. Run again. The check below the editor tells you when it is right.</p>`,
      starter: `render((x, y) => {
  return [0.1, 0.2, 0.6];
});`,
      solution: `render((x, y) => {
  return [1, 0.5, 0];
});`,
      hints: ['A colour is three numbers: <code>[red, green, blue]</code>.', 'Orange is lots of red, some green, no blue: <code>[1, 0.5, 0]</code>.'],
      check: `const f = lastRender();
expect(typeof f === 'function', 'You called render(...) with a function');
const c = f(10, 10);
expect(Array.isArray(c) && c.length === 3, 'The function returns three numbers [r, g, b]');
expect(near(c[0], 1, 0.1), 'Red is full (about 1)');
expect(c[1] > 0.3 && c[1] < 0.7, 'Green is about half');
expect(near(c[2], 0, 0.1), 'Blue is zero');`,
    },
    { type: 'h', text: 'Where is each pixel?' },
    { type: 'text', html: `<p>So far every pixel got the same colour. To colour them differently, your function has to know <i>which</i> pixel it is painting. That is what <code>x</code> and <code>y</code> are: the pixel's column and row.</p>
<ul><li>Counting starts in the <b>top-left corner</b>, at 0, like array indices.</li>
<li><code>x</code> grows to the <b>right</b>: column 0, 1, 2…</li>
<li><code>y</code> grows <b>down</b>: row 0, 1, 2… A screen counts rows like lines of text on a page, top to bottom. School graphs go up; screens go down.</li></ul>
<p>Play with this tiny screen before reading on. Every square is one pixel.</p>` },
    { type: 'widget', title: 'A tiny screen', caption: 'Hover or tap a pixel. Change the size with the sliders and watch the number of the last column and the last row.', setup(el, api) {
      const st = { w: 12, h: 7, sel: [7, 2] };
      let ro = null;
      const f = api.fig(el, (g, W, H, f) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), card = api.css('--card');
        const padL = 70, padR = 84, padT = 58, padB = 52;
        const cs = Math.min((W - padL - padR) / st.w, (H - padT - padB) / st.h, 56);
        const gw = cs * st.w, gh = cs * st.h, ox = padL + (W - padL - padR - gw) / 2, oy = padT;
        f.map = { ox, oy, cs };
        for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) {
          const on = st.sel[0] === x && st.sel[1] === y;
          g.fillStyle = on ? ray : card;
          g.fillRect(ox + x * cs + 1, oy + y * cs + 1, cs - 2, cs - 2);
          g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(ox + x * cs + 1, oy + y * cs + 1, cs - 2, cs - 2);
        }
        const every = cs >= 20 ? 1 : Math.ceil(20 / cs);
        for (let x = 0; x < st.w; x++) if (x % every === 0 || x === st.w - 1) api.text(g, String(x), ox + (x + 0.5) * cs, oy - 12, x === st.w - 1 || x === st.sel[0] ? ray : mute, 'center', 12, x === st.w - 1 ? 700 : 500);
        for (let y = 0; y < st.h; y++) api.text(g, String(y), ox - 10, oy + (y + 0.5) * cs, y === st.h - 1 || y === st.sel[1] ? nrm : mute, 'right', 12, y === st.h - 1 ? 700 : 500);
        api.arrow(g, [ox, oy - 32], [ox + gw, oy - 32], ray, 2.5);
        api.text(g, 'x →', ox + gw / 2, oy - 46, ray, 'center', 13, 700);
        api.arrow(g, [ox - 34, oy], [ox - 34, oy + gh], nrm, 2.5);
        api.text(g, 'y ↓', ox - 42, oy + gh / 2, nrm, 'right', 13, 700);
        api.line(g, [ox, oy + gh + 16], [ox + gw, oy + gh + 16], mute, 1);
        api.line(g, [ox, oy + gh + 10], [ox, oy + gh + 22], mute, 1);
        api.line(g, [ox + gw, oy + gh + 10], [ox + gw, oy + gh + 22], mute, 1);
        api.text(g, `width = ${st.w} pixels`, ox + gw / 2, oy + gh + 34, mute, 'center', 12);
        api.line(g, [ox + gw + 14, oy], [ox + gw + 14, oy + gh], mute, 1);
        api.line(g, [ox + gw + 8, oy], [ox + gw + 20, oy], mute, 1);
        api.line(g, [ox + gw + 8, oy + gh], [ox + gw + 20, oy + gh], mute, 1);
        api.text(g, 'height', ox + gw + 24, oy + gh / 2 - 9, mute, 'left', 12);
        api.text(g, `= ${st.h} px`, ox + gw + 24, oy + gh / 2 + 9, mute, 'left', 12);
        if (cs >= 40) { g.font = '700 12px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(`${st.sel[0]},${st.sel[1]}`, ox + (st.sel[0] + 0.5) * cs, oy + (st.sel[1] + 0.5) * cs); }
        if (ro) ro.innerHTML = `This pixel: <b>x = ${st.sel[0]}</b> (column), <b>y = ${st.sel[1]}</b> (row).<br>The screen is ${st.w} × ${st.h}, so x runs 0…<b>${st.w - 1}</b> = width − 1 and y runs 0…<b>${st.h - 1}</b> = height − 1.<br>In memory the pixels sit in one long array, row after row: this one is number y · width + x = ${st.sel[1]} · ${st.w} + ${st.sel[0]} = <b>${st.sel[1] * st.w + st.sel[0]}</b>.`;
      }, { height: 360 });
      ro = api.readout(el);
      const pick = e => {
        const m = f.map; if (!m) return;
        const r = f.canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - r.left - m.ox) / m.cs), y = Math.floor((e.clientY - r.top - m.oy) / m.cs);
        if (x >= 0 && y >= 0 && x < st.w && y < st.h && (x !== st.sel[0] || y !== st.sel[1])) { st.sel = [x, y]; f.redraw(); }
      };
      f.canvas.addEventListener('pointermove', pick);
      f.canvas.addEventListener('pointerdown', pick);
      const c = api.controls(el);
      c.slider({ label: 'width', min: 2, max: 24, step: 1, value: st.w, format: v => String(v), onInput: v => { st.w = v; st.sel[0] = Math.min(st.sel[0], v - 1); f.redraw(); } });
      c.slider({ label: 'height', min: 2, max: 12, step: 1, value: st.h, format: v => String(v), onInput: v => { st.h = v; st.sel[1] = Math.min(st.sel[1], v - 1); f.redraw(); } });
    } },
    { type: 'callout', kind: 'intuition', title: 'Why the last one is width − 1', html: `<p>It is the off-by-one you know from arrays: 5 items have indices 0…4, and the last one is <code>arr[arr.length − 1]</code>. A row of ${CW} pixels has columns 0…${CW - 1}.</p>` },
    { type: 'quiz', q: `The exercise canvas is ${CW} × ${CH} pixels. What are the coordinates of the <b>bottom-right</b> pixel?`, options: [
      { text: `(${CW}, ${CH})`, why: `Counting starts at 0, so ${CW} columns are numbered 0…${CW - 1}. Pixel ${CW} would be one past the edge.` },
      `(${CW - 1}, ${CH - 1})`,
      { text: `(${CW - 1}, 0)`, why: 'y = 0 is the top row. That is the top-right pixel.' },
      { text: `(0, ${CH - 1})`, why: 'x = 0 is the left column. That is the bottom-left pixel.' },
    ], answer: 1, explain: `Right edge: x = width − 1 = ${CW - 1}. Bottom edge: y = height − 1 = ${CH - 1}.` },
    { type: 'h', text: 'From "which pixel" to "how far across"' },
    { type: 'text', html: `<p>Say you want the image to get redder from left to right. How red should column <code>x = 240</code> be? The number alone does not tell you. On a screen ${CW} pixels wide, 240 is three quarters of the way across. On a phone 1170 pixels wide, it is only a fifth of the way across.</p>
<p>What matters is <b>how far across</b> the pixel is, as a share of the whole row. It is the same idea as a progress bar: <i>done ÷ total</i>. Drag the marker, then change the screen width.</p>` },
    { type: 'widget', title: 'One row of pixels as a progress bar', caption: 'When you change the width, the marker stays at the same place on the bar: x changes, the share does not (on the toy screens it shifts a little, because the marker has to sit on a whole pixel).', setup(el, api) {
      const st = { w: CW, share: 0.75 };
      let ro = null;
      const xOf = () => Math.min(st.w - 1, Math.floor(st.share * st.w));
      const f = api.fig(el, (g, W, H, f) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), line = api.css('--line'), card = api.css('--card');
        const L = 40, R = W - 40, bw = R - L, by = H * 0.38, bh = 46;
        f.map = { L, bw, by, bh };
        const x = xOf();
        g.fillStyle = card; g.fillRect(L, by, bw, bh);
        g.fillStyle = ray; g.globalAlpha = 0.22; g.fillRect(L, by, bw * x / st.w, bh); g.globalAlpha = 1;
        if (st.w <= 40) for (let i = 0; i <= st.w; i++) api.line(g, [L + bw * i / st.w, by], [L + bw * i / st.w, by + bh], line, 1);
        g.strokeStyle = ink; g.lineWidth = 1.5; g.strokeRect(L, by, bw, bh);
        const mx = L + bw * (x + 0.5) / st.w;
        g.fillStyle = ray; g.fillRect(L + bw * x / st.w, by, Math.max(2, bw / st.w), bh);
        api.knob(g, [mx, by + bh / 2], ink);
        api.text(g, `x = ${x}`, mx, by - 16, ray, 'center', 14, 700);
        api.text(g, '0', L, by - 16, mute, 'center', 12);
        api.text(g, `${st.w - 1}`, R, by - 16, mute, 'right', 12);
        api.text(g, `row of ${st.w.toLocaleString()} pixels`, L, by + bh + 20, mute, 'left', 12);
        const sy = by + bh + 54;
        api.line(g, [L, sy], [R, sy], mute, 1);
        [0, 0.25, 0.5, 0.75, 1].forEach(t => { api.line(g, [L + bw * t, sy - 5], [L + bw * t, sy + 5], mute, 1); api.text(g, t === 0 ? '0' : t === 1 ? '1' : String(t), L + bw * t, sy + 18, mute, 'center', 12); });
        api.text(g, 'share of the way across', R, sy - 14, mute, 'right', 12);
        api.circle(g, [L + bw * x / st.w, sy], 5, null, ray);
        if (ro) ro.innerHTML = `x = <b>${x}</b> in a row of <b>${st.w.toLocaleString()}</b> pixels &nbsp;→&nbsp; ${x} ÷ ${st.w.toLocaleString()} = <b>${(x / st.w).toFixed(3)}</b> &nbsp;→&nbsp; ${(100 * x / st.w).toFixed(1)}% of the way across`;
      }, { height: 220 });
      ro = api.readout(el);
      const set = px => { const m = f.map; if (!m) return; st.share = Math.max(0, Math.min(0.9999, (px - m.L) / m.bw)); };
      api.drag(f, () => { const m = f.map; return m ? [{ x: m.L + m.bw * (xOf() + 0.5) / st.w, y: m.by + m.bh / 2, set: x => set(x) }] : []; }, { onEmpty: x => set(x) });
      const c = api.controls(el);
      c.select({ label: 'screen width', options: [['8', '8 pixels (toy)'], ['32', '32 pixels'], [String(CW), `${CW} pixels (the exercise)`], ['1170', '1,170 pixels (phone)'], ['1920', '1,920 pixels (full HD)']], value: String(CW), onChange: v => { st.w = Number(v); f.redraw(); } });
    } },
    { type: 'text', html: `<p>So the share is <code>x / width</code>: 0 at the left edge, 0.5 in the middle, almost 1 at the right edge. Rows work the same way: <code>y / height</code> is 0 at the top and almost 1 at the bottom. Graphics people call these two shares <b>u</b> (across) and <b>v</b> (down). They are just names.</p>` },
    { type: 'math', formula: 'u = x / width     how far across: 0 … almost 1\nv = y / height    how far down:   0 … almost 1', legend: [
      ['x, y', 'the pixel\'s column and row, whole numbers from 0'],
      ['width, height', `the size of the screen in pixels (${CW} and ${CH} in the exercises)`],
      ['u, v', 'the same position as a share of the screen, independent of its size'],
    ] },
    { type: 'h', text: 'Shares become colours' },
    { type: 'text', html: `<p>Each of the three colour numbers (red, green, blue) is called a <b>channel</b>, and it also goes from 0 to 1. So a share can go straight into a channel. If red = <code>u</code>, pixels on the left get no red and pixels on the right get full red, with a smooth fade in between. That fade is called a <b>gradient</b>.</p>
<p>Build one yourself: choose what goes into each channel, then drag the dot and read the numbers.</p>` },
    { type: 'widget', title: 'Build a gradient', caption: 'This is the exercise canvas drawn large. Under it is the same choice written as code, with the values for the pixel under the dot in the comments.', setup(el, api) {
      const EX = { '0': () => 0, 'u': (u) => u, 'v': (u, v) => v, '1 − u': (u) => 1 - u, '1 − v': (u, v) => 1 - v };
      const st = { r: '0', g: '0', b: 0.2, x: 240, y: 45 };
      const img = document.createElement('canvas');
      img.width = 96; img.height = Math.round(96 * CH / CW);
      let ro = null;
      const fmt = n => (+n).toFixed(2);
      const f = api.fig(el, (g, W, H, f) => {
        g.clearRect(0, 0, W, H);
        const ig = img.getContext('2d'), id = ig.createImageData(img.width, img.height);
        for (let j = 0; j < img.height; j++) for (let i = 0; i < img.width; i++) {
          const u = i / img.width, v = j / img.height, k = (j * img.width + i) * 4;
          id.data[k] = 255 * EX[st.r](u, v); id.data[k + 1] = 255 * EX[st.g](u, v); id.data[k + 2] = 255 * st.b; id.data[k + 3] = 255;
        }
        ig.putImageData(id, 0, 0);
        const ink = api.css('--ink');
        const tmp = { ox: 0, oy: 0, sw: 0, sh: 0 };
        Object.assign(tmp, screenFrame(g, api, W, H, CW, CH));
        g.imageSmoothingEnabled = true;
        g.drawImage(img, tmp.ox, tmp.oy, tmp.sw, tmp.sh);
        screenFrame(g, api, W, H, CW, CH);
        f.map = tmp;
        const px = tmp.ox + (st.x + 0.5) / CW * tmp.sw, py = tmp.oy + (st.y + 0.5) / CH * tmp.sh;
        api.line(g, [px, tmp.oy], [px, py], 'rgba(255,255,255,.85)', 1.2, [4, 4]);
        api.line(g, [tmp.ox, py], [px, py], 'rgba(255,255,255,.85)', 1.2, [4, 4]);
        api.knob(g, [px, py], ink);
        api.text(g, `(${st.x}, ${st.y})`, px + (st.x > CW * 0.7 ? -12 : 12), py - 14, ink, st.x > CW * 0.7 ? 'right' : 'left', 13, 700);
        const u = st.x / CW, v = st.y / CH, col = [EX[st.r](u, v), EX[st.g](u, v), st.b];
        const sw = `rgb(${col.map(c => Math.round(255 * c)).join(',')})`;
        const js = e => e.replace('−', '-');
        const lines = [
          ['function colorAt(x, y) {', `// x = ${st.x}, y = ${st.y}`],
          ['  const u = x / width;', `// ${st.x} / ${CW} = ${u.toFixed(3)}`],
          ['  const v = y / height;', `// ${st.y} / ${CH} = ${v.toFixed(3)}`],
          [`  return [${js(st.r)}, ${js(st.g)}, ${+st.b.toFixed(2)}];`, `// [${col.map(fmt).join(', ')}]`],
          ['}', ''],
        ];
        const pad = Math.max(...lines.map(l => l[0].length)) + 3;
        if (ro) ro.innerHTML = `<pre style="margin:0;font:inherit;white-space:pre;overflow-x:auto">${lines.map(([c, cm], i) => api.esc(c.padEnd(pad)) + `<span style="color:var(--mute)">${api.esc(cm)}</span>` + (i === 3 ? ` <span style="display:inline-block;width:40px;height:14px;border-radius:4px;vertical-align:middle;background:${sw};border:1px solid var(--line)"></span>` : '')).join('\n')}</pre>`;
      }, { height: 340 });
      ro = api.readout(el);
      const set = (x, y) => { const m = f.map; if (!m) return; st.x = Math.max(0, Math.min(CW - 1, Math.floor((x - m.ox) / m.sw * CW))); st.y = Math.max(0, Math.min(CH - 1, Math.floor((y - m.oy) / m.sh * CH))); };
      api.drag(f, () => { const m = f.map; return m ? [{ x: m.ox + (st.x + 0.5) / CW * m.sw, y: m.oy + (st.y + 0.5) / CH * m.sh, set }] : []; }, { onEmpty: set });
      const c = api.controls(el);
      const opts = Object.keys(EX).map(k => [k, k]);
      c.select({ label: 'red =', options: opts, value: st.r, onChange: v => { st.r = v; f.redraw(); } });
      c.select({ label: 'green =', options: opts, value: st.g, onChange: v => { st.g = v; f.redraw(); } });
      c.slider({ label: 'blue =', min: 0, max: 1, step: 0.05, value: st.b, format: v => v.toFixed(2), onInput: v => { st.b = v; f.redraw(); } });
    } },
    { type: 'callout', kind: 'try', html: '<p>It starts as one constant colour, like the first exercise: red 0, green 0, blue 0.2 (a dark blue). Set <b>red = u</b> and watch the fade appear. Then <b>green = v</b>. Then try <b>red = 1 − u</b>: the fade flips. Drag the dot into each corner and read the numbers.</p>' },
    { type: 'code', id: 'gradient', title: 'Use the coordinates', canvas: [CW, CH],
      task: `<p>Now write in code the gradient you just built: red = <code>u</code>, green = <code>v</code>, blue = 0.2.</p>
<p><code>u</code> is already computed for you. Compute <code>v</code> the same way, return the three channels, and run. Hover the result to check the numbers at any pixel.</p>`,
      starter: `function colorAt(x, y) {
  const u = x / width;
  const v = 0;
  return [0, 0, 0.2];
}

render(colorAt);`,
      solution: `function colorAt(x, y) {
  const u = x / width;
  const v = y / height;
  return [u, v, 0.2];
}

render(colorAt);`,
      hints: ['<code>v</code> should be <code>y / height</code>, the same idea as <code>u</code>.', 'Return <code>[u, v, 0.2]</code>.'],
      check: `expect(typeof colorAt === 'function', 'colorAt is defined');
expect(near(colorAt(0, 0), [0, 0, 0.2]), 'top-left pixel is dark blue (0, 0, 0.2)');
expect(near(colorAt(width / 2, 0), [0.5, 0, 0.2]), 'top-middle has red = 0.5');
expect(near(colorAt(0, height / 2), [0, 0.5, 0.2]), 'left-middle has green = 0.5');`,
    },
    { type: 'callout', kind: 'nerd', title: 'What actually ran', html: `<p>Your function was called <b>${(CW * CH).toLocaleString('en-US')} times</b> (${CW} × ${CH}), once per pixel, inside a Web Worker so the page stays responsive. A GPU [[shader]] does exactly the same thing, except it runs thousands of pixels at the same moment. In lesson 17 you will write a gradient like this one in GLSL.</p>` },
    { type: 'code', id: 'peek', lang: 'glsl', optional: true, title: 'Sneak peek: a GPU version', canvas: [480, 270], animate: true,
      task: `<p>Not an exercise yet, just a taste of lesson 17. This is GLSL, the language of GPU [[shader|shaders]]. Press Run: the GPU computes every pixel 60 times a second. Try changing <code>0.2</code> to <code>0.5 + 0.5 * sin(iTime)</code>: the blue now pulses. (<code>iTime</code> is the number of seconds since the start, and <code>sin</code> swings smoothly between −1 and 1. Lesson 3 explains it.)</p>`,
      starter: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv.x, 1.0 - uv.y, 0.2, 1.0);
}`,
      solution: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv.x, 1.0 - uv.y, 0.5 + 0.5 * sin(iTime), 1.0);
}`,
    },
    { type: 'quiz', q: 'What does a renderer compute?', options: [
      { text: 'A list of triangles', why: 'Triangles are an input (the scene), not the output.' },
      'A colour for every pixel of the image',
      { text: 'The position of the camera', why: 'The camera is part of the scene description you give to the renderer.' },
    ], answer: 1, explain: 'Everything else (rays, materials, lights) exists only to answer “what colour is this pixel?”.' },
    { type: 'recap', items: [
      'An image is a grid of [[pixel|pixels]]; each pixel is three numbers (red, green, blue).',
      'A renderer is a function from pixel position to colour, run millions of times.',
      'Ray tracing follows light backwards from the eye; that is why it gets shadows and reflections right.',
      'The editor runs your code with <code>render((x, y) =&gt; [r, g, b])</code> and checks your answer.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> what the three numbers of a colour really mean, how a whole image is stored, and why the number 0.5 on your screen is not half the light.</p>` },
  ],
});
}
