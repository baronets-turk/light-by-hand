{
Course.glossary({
  'rgb': 'Red, green, blue: a colour written as three numbers, one per kind of light a screen can emit.',
  'channel': 'One of the numbers that make up a colour: the red channel, the green channel, the blue channel (and sometimes alpha, for transparency).',
  'additive colour': 'Mixing by adding light: red light plus green light gives yellow, all three give white. Screens and projectors work this way. Paint is the opposite (subtractive).',
  'framebuffer': 'The block of memory that holds the image: one long array of numbers, row after row, that the screen reads.',
  'resolution': 'How many pixels an image has, written width × height, e.g. 1920 × 1080.',
  'aspect ratio': 'Width divided by height. 1920 × 1080 has aspect ratio 16 : 9 ≈ 1.78.',
  'srgb': 'The standard way screens and image files encode colour numbers. The stored number is not proportional to light: it is bent by a curve so that equal steps look equally different to the eye.',
  'gamma': 'The curve between the stored number and the light the screen emits, roughly light = number to the power 2.2. "Gamma correction" means applying the opposite curve before storing.',
  'hdr': 'High dynamic range: light values above 1 (brighter than the screen\'s white). Real scenes have them; a renderer keeps them as floating-point numbers.',
  'tone mapping': 'Squeezing high-dynamic-range light values into the 0..1 range a screen can show, ideally without ugly clipping.',
  'metamerism': 'Two lights made of different mixes of pure colours (different spectra) that look like exactly the same colour, because they excite the three kinds of colour sensors (cones) in the eye equally.',
});

const enc1 = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const dec1 = s => { s = Math.min(1, Math.max(0, s)); return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
const byte1 = v => Math.round(255 * Math.min(1, Math.max(0, v)));
const rgbCss1 = c => `rgb(${byte1(c[0])},${byte1(c[1])},${byte1(c[2])})`;
const swatch1 = c => `<span style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;border:1px solid var(--line);background:${rgbCss1(c)}"></span>`;

Course.lesson({
  id: 'pixels',
  num: 1,
  part: 'Foundations',
  title: 'Pixels, colour and light',
  minutes: 60,
  summary: 'How a colour becomes three numbers, how an image becomes one long array, and why the number 0.5 on your screen is not half the light.',
  goals: [
    'explain why three numbers (red, green, blue) are enough to show almost any colour',
    'find any pixel inside an image array with <code>(y · width + x) · 4</code>',
    'draw shapes and patterns with <code>render()</code> using distances and <code>Math.floor</code>',
    'convert between [[linear rgb|linear light]] and [[srgb]] screen numbers, and mix colours correctly',
    'say why a renderer keeps light values above 1',
  ],
  blocks: [
    { type: 'h', text: 'Three numbers fool your eye' },
    { type: 'text', html: `<p>Real light is a mix of many pure colours, the ones a rainbow spreads out from violet to deep red. How much of each pure colour is in the mix is the light's <b>spectrum</b>: a whole curve, not one number. Your eye does not measure that curve. It has only <b>three kinds of colour sensors</b> (cone cells): one reacts most to the red end of the rainbow, one to the green middle, one to the blue end. Every colour you have ever seen is just three signals sent to your brain.</p>
<p>That is a huge shortcut for us. A screen does not need to reproduce the real spectrum of a sunset. It only needs three tiny lamps per [[pixel]], a red, a green and a blue one, and the right brightness for each, so that your three cone types get the same three signals. That is [[rgb|RGB]]: each colour is three numbers, one per [[channel]].</p>` },
    { type: 'widget', title: 'Three lamps on a dark wall', caption: 'Drag the coloured lamps, dim them with the sliders, and drag the small white ring to measure the light at any spot. Where lamps overlap, their light adds up.', setup(el, api) {
      const L = [
        { c: [1, 0, 0], p: [0.37, 0.4], k: 1 },
        { c: [0, 1, 0], p: [0.63, 0.4], k: 1 },
        { c: [0, 0, 1], p: [0.5, 0.66], k: 1 },
      ];
      const probe = [0.5, 0.49];
      const off = document.createElement('canvas'), octx = off.getContext('2d');
      const names = { '100': 'red', '010': 'green', '001': 'blue', '110': 'yellow', '011': 'cyan', '101': 'magenta', '111': 'white' };
      const cname = c => {
        const m = Math.max(c[0], c[1], c[2]);
        if (m < 0.04) return 'black';
        const key = c.map(v => v > m * 0.5 ? 1 : 0).join('');
        const n = names[key];
        if (key === '111') return m < 0.6 ? 'grey' : 'white';
        return (m < 0.5 ? 'dark ' : '') + n;
      };
      const lightAt = (x, y, W, H) => {
        const r = 0.27 * H, s = [0, 0, 0];
        for (const l of L) {
          const d = Math.hypot(x - l.p[0] * W, y - l.p[1] * H);
          const a = l.k * (1 - api.v.smoothstep(0.82 * r, r, d));
          s[0] += l.c[0] * a; s[1] += l.c[1] * a; s[2] += l.c[2] * a;
        }
        return s;
      };
      let ro;
      const f = api.fig(el, (g, W, H) => {
        const RW = 220, RH = Math.max(1, Math.round(RW * H / W));
        off.width = RW; off.height = RH;
        const img = octx.createImageData(RW, RH);
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const c = lightAt((i + 0.5) / RW * W, (j + 0.5) / RH * H, W, H);
          const k = (j * RW + i) * 4;
          img.data[k] = byte1(enc1(c[0] + 0.012)); img.data[k + 1] = byte1(enc1(c[1] + 0.012)); img.data[k + 2] = byte1(enc1(c[2] + 0.014)); img.data[k + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, 0, 0, W, H);
        L.forEach(l => api.knob(g, [l.p[0] * W, l.p[1] * H], rgbCss1(l.c)));
        const P = [probe[0] * W, probe[1] * H];
        api.circle(g, P, 9, '#000', null, 4); api.circle(g, P, 9, '#fff', null, 2);
        const c = lightAt(P[0], P[1], W, H);
        if (ro) ro.innerHTML = `At the ring: red <b>${c[0].toFixed(2)}</b> + green <b>${c[1].toFixed(2)}</b> + blue <b>${c[2].toFixed(2)}</b> → ${swatch1(c.map(enc1))} you see <b>${cname(c)}</b>`;
      }, { height: 320 });
      const cl = x => Math.min(0.97, Math.max(0.03, x));
      api.drag(f, () => [
        ...L.map(l => ({ x: l.p[0] * f.W, y: l.p[1] * f.H, set(x, y) { l.p = [cl(x / f.W), cl(y / f.H)]; } })),
        { x: probe[0] * f.W, y: probe[1] * f.H, set(x, y) { probe[0] = cl(x / f.W); probe[1] = cl(y / f.H); } },
      ], { radius: 26 });
      const c = api.controls(el);
      ['red', 'green', 'blue'].forEach((n, i) => c.slider({ label: n + ' lamp', min: 0, max: 1, step: 0.01, value: 1, onInput: v => { L[i].k = v; f.redraw(); } }));
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'callout', kind: 'intuition', title: 'Light adds, paint subtracts', html: `<p>In school you learnt that yellow and blue paint make green. That is mixing by <i>taking light away</i>: each pigment absorbs part of the spectrum. Screens do the opposite, [[additive colour]]: each lamp <i>adds</i> light. Red light plus green light is yellow, and all three at full power is white. A renderer simulates light, so all our mixing will be additive.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Different light, same colour', html: `<p>Because the eye reduces a whole spectrum to three numbers, many different spectra look identical. Yellow light from a sodium street lamp (one single pure yellow) and "yellow" from your screen (a red lamp plus a green lamp, with no pure yellow in it at all) can look exactly the same. This is called [[metamerism]], and it is the only reason RGB screens work. Near the end of the course you will render with full spectra and see where three numbers are not enough: glass prisms splitting white light into a rainbow.</p>` },
    { type: 'quiz', q: 'A screen pixel shows red at full power, green at full power and blue at zero. What colour do you see?', options: [
      { text: 'Brown', why: 'Brown is a dark orange, and comes from mixing paints. Here we add light, and full red plus full green is very bright.' },
      'Yellow',
      { text: 'Dark olive green', why: 'That is what you get from mixing red and green paint (or mixing their numbers wrongly, as you will see later in this lesson).' },
      { text: 'White', why: 'White needs all three lamps; blue is off here.' },
    ], answer: 1, explain: 'Red light plus green light excites the "red" and the "green" cones together, the same way pure yellow light does. Look closely at a yellow area of an old screen with a magnifier: you will see only red and green dots.' },

    { type: 'h', text: 'An image is one long list of numbers' },
    { type: 'text', html: `<p>In the editor you write a channel as a number from 0 to 1. In a stored image the same range is usually one byte: an integer from 0 (lamp off) to 255 (full power). That gives 256 × 256 × 256 ≈ 16.7 million colours. Many formats add a fourth byte, <b>alpha</b>, for transparency, so one pixel is 4 bytes: <code>R, G, B, A</code>.</p>
<p>Memory has no rows or columns, only addresses. So the picture is flattened into one long array, the [[framebuffer]]: the first row of pixels from left to right, then the second row, and so on. You met this in lesson 0: the pixel at column <code>x</code>, row <code>y</code> (row 0 is the <b>top</b>) is pixel number <code>y · width + x</code>. The new part is that each pixel now takes 4 bytes. Click pixels below and watch where their bytes sit.</p>` },
    { type: 'widget', title: 'Zoom into an image', caption: 'A 32 × 20 picture of a sunset. Zoom in until you see the numbers, click any pixel (or use the arrow buttons), and watch where it lives in the flat array.', setup(el, api) {
      const IW = 32, IH = 20;
      const data = new Uint8ClampedArray(IW * IH * 4);
      for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
        let c;
        const sun = Math.hypot(x + 0.5 - 21, y + 0.5 - 11);
        if (y < 13) {
          const t = y / 12;
          c = [20 + t * 230, 24 + t * 110, 90 - t * 30];
          if (sun < 4.5) c = [255, 222, 130];
          else if (sun < 6) c = [c[0] * 0.5 + 128, c[1] * 0.5 + 90, c[2] * 0.5 + 30];
        } else {
          const t = (y - 13) / 6;
          c = [30 - t * 15, 50 - t * 20, 95 - t * 35];
          if (Math.abs(x + 0.5 - 21) < 4 - (y - 13) * 0.4 && (x + y) % 3) c = [240, 160, 80];
        }
        const k = (y * IW + x) * 4;
        data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
      }
      const st = { sel: [21, 11], zoom: 1, x0: 0, y0: 0 };
      let ro, geo = null;
      const keepInView = (cols, rows) => {
        st.x0 = Math.min(Math.max(0, IW - cols), Math.max(0, st.x0));
        st.y0 = Math.min(Math.max(0, IH - rows), Math.max(0, st.y0));
        if (st.sel[0] < st.x0) st.x0 = st.sel[0];
        if (st.sel[0] + 1 > st.x0 + cols) st.x0 = st.sel[0] + 1 - cols;
        if (st.sel[1] < st.y0) st.y0 = st.sel[1];
        if (st.sel[1] + 1 > st.y0 + rows) st.y0 = st.sel[1] + 1 - rows;
        st.x0 = Math.min(Math.max(0, IW - cols), Math.max(0, st.x0));
        st.y0 = Math.min(Math.max(0, IH - rows), Math.max(0, st.y0));
      };
      const f = api.fig(el, (g, W, H) => {
        g.fillStyle = api.css('--panel'); g.fillRect(0, 0, W, H);
        const cols = IW / st.zoom;
        let cell = W / cols;
        if (IH * cell > H && st.zoom === 1) cell = H / IH;
        const visCols = W / cell, visRows = H / cell;
        keepInView(Math.min(IW, visCols), Math.min(IH, visRows));
        const offX = visCols > IW ? (W - IW * cell) / 2 : 0;
        const offY = visRows > IH ? (H - IH * cell) / 2 : 0;
        geo = { cell, offX, offY };
        const xa = Math.floor(st.x0), ya = Math.floor(st.y0);
        for (let y = ya; y < Math.min(IH, ya + Math.ceil(visRows) + 1); y++) for (let x = xa; x < Math.min(IW, xa + Math.ceil(visCols) + 1); x++) {
          const k = (y * IW + x) * 4, px = offX + (x - st.x0) * cell, py = offY + (y - st.y0) * cell;
          g.fillStyle = `rgb(${data[k]},${data[k + 1]},${data[k + 2]})`;
          g.fillRect(px, py, cell + 0.6, cell + 0.6);
          if (cell >= 10) { g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, cell, cell); }
          if (cell >= 46) {
            const lum = 0.2126 * dec1(data[k] / 255) + 0.7152 * dec1(data[k + 1] / 255) + 0.0722 * dec1(data[k + 2] / 255);
            const col = lum > 0.25 ? '#000' : '#fff', fs = Math.min(13, cell / 4.2);
            g.font = `600 ${fs}px ui-monospace, Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col;
            ['R ', 'G ', 'B '].forEach((p, q) => g.fillText(p + data[k + q], px + cell / 2, py + cell * (0.27 + q * 0.23)));
          }
        }
        const sx = offX + (st.sel[0] - st.x0) * cell, sy = offY + (st.sel[1] - st.y0) * cell;
        g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeRect(sx, sy, cell, cell);
        g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.strokeRect(sx, sy, cell, cell);
        const [x, y] = st.sel, i = (y * IW + x) * 4;
        const parts = [];
        for (let j = Math.max(0, i - 8); j < Math.min(data.length, i + 12); j++) {
          const s = String(data[j]);
          parts.push(j >= i && j < i + 4 ? `<b style="color:var(--ray)">${s}</b>` : s);
        }
        if (ro) ro.innerHTML = `pixel x = <b>${x}</b>, y = <b>${y}</b> → pixel number y · width + x = ${y} · ${IW} + ${x} = <b>${y * IW + x}</b> → × 4 bytes per pixel → byte index i = <b>${i}</b><br>data[${i} … ${i + 3}] = R ${data[i]}, G ${data[i + 1]}, B ${data[i + 2]}, A ${data[i + 3]} ${swatch1([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255])}<br><span style="color:var(--mute)">the array around it:</span> <code>… ${parts.join(' ')} …</code><br><span style="color:var(--mute)">whole image: ${IW} × ${IH} = ${IW * IH} pixels = ${IW * IH * 4} bytes</span>`;
      }, { height: 320 });
      const pick = (mx, my) => {
        if (!geo) return;
        const x = Math.floor((mx - geo.offX) / geo.cell + st.x0), y = Math.floor((my - geo.offY) / geo.cell + st.y0);
        if (x >= 0 && x < IW && y >= 0 && y < IH) st.sel = [x, y];
      };
      api.drag(f, () => [], { onEmpty: pick });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1)) return; const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); f.redraw(); });
      const c = api.controls(el);
      c.slider({ label: 'zoom', min: 1, max: 8, step: 0.25, value: 1, format: v => v.toFixed(2) + '×', onInput: v => { st.zoom = v; const cols = IW / v; st.x0 = st.sel[0] + 0.5 - cols / 2; st.y0 = st.sel[1] + 0.5 - (f.H / (f.W / cols)) / 2; f.redraw(); } });
      const mv = (dx, dy) => { st.sel = [Math.min(IW - 1, Math.max(0, st.sel[0] + dx)), Math.min(IH - 1, Math.max(0, st.sel[1] + dy))]; f.redraw(); };
      c.button({ label: '←', onClick: () => mv(-1, 0) });
      c.button({ label: '→', onClick: () => mv(1, 0) });
      c.button({ label: '↑', onClick: () => mv(0, -1) });
      c.button({ label: '↓', onClick: () => mv(0, 1) });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'callout', kind: 'try', title: 'Feel the formula', html: `<p>Select a pixel and press → once: the index grows by 4. Press ↓ once: it grows by 32 · 4 = 128, one whole row. That jump size, <code>width · 4</code>, is called the <b>stride</b> of the image. Off-by-one stride bugs produce the classic "slanted, sheared image" glitch.</p>` },
    { type: 'text', html: `<p>Written as one formula, the start of a pixel's bytes is:</p>` },
    { type: 'math', formula: `i = (<span class="hl">y</span> · width + <span class="hb">x</span>) · 4`, legend: [
      ['i', 'index of the pixel\'s red byte in the array; green is at i + 1, blue at i + 2, alpha at i + 3'],
      ['y', 'row number, counting from 0 at the top'],
      ['width', 'how many pixels one row has'],
      ['x', 'column number, counting from 0 at the left'],
      ['4', 'bytes per pixel (R, G, B, A)'],
    ], caption: '<code>y · width</code> skips all the full rows above; <code>+ x</code> walks along the current row; <code>· 4</code> turns a pixel number into a byte number.' },
    { type: 'callout', kind: 'nerd', title: 'Bytes on screen, floats in the renderer', html: `<p>Bytes are fine for <i>storing</i> a finished picture, but terrible for computing light: 256 steps is too coarse, and nothing can go above 255. Our renderer works with ordinary floating-point numbers from start to finish, and only converts to bytes at the very last moment, when it writes the image. In the editor, <code>render()</code> does that conversion for you: you return floats from 0 to 1, it multiplies by 255.</p>` },
    { type: 'quiz', q: 'An image is 10 pixels wide, stored as RGBA bytes. At which array index does the pixel at x = 3, y = 2 start?', options: [
      { text: '23', why: '23 is the pixel number (2 · 10 + 3). Each pixel takes 4 bytes, so multiply by 4.' },
      { text: '32', why: 'That is 3 · 10 + 2: x and y swapped, and the · 4 forgotten. Rows (y) are the big steps, and each pixel is 4 bytes.' },
      '92',
      { text: '128', why: 'That is (3 · 10 + 2) · 4: x and y are swapped. Row y skips y · width pixels.' },
    ], answer: 2, explain: '(y · width + x) · 4 = (2 · 10 + 3) · 4 = 23 · 4 = 92. Bytes 92, 93, 94, 95 hold its R, G, B, A.' },

    { type: 'h', text: 'Resolution, coordinates and your first shapes' },
    { type: 'text', html: `<p>The [[resolution]] is the size of the grid: a 320 × 180 canvas has 57,600 pixels. Its [[aspect ratio]] is 320 / 180 = 16 : 9. In the editor, <code>width</code> and <code>height</code> hold these sizes.</p>
<p>Remember that <b><code>y</code> grows downwards</b>: row 0 is the top. (In 3D we will flip this: there, y points up.)</p>
<p>How do you draw a disc? Every pixel asks one question: "how far am I from the disc's centre?" Closer than the radius means inside. Try it on a tiny screen before any formula.</p>` },
    { type: 'widget', title: 'How far is this pixel?', caption: 'Hover or tap a pixel to measure it. Drag the white knob to move the disc\'s centre, and change the radius. Orange pixels passed the test "distance < radius".', setup(el, api) {
      const GW = 16, GH = 10;
      const st = { c: [8, 5], R: 3.6, sel: [11, 3], corner: false };
      let ro, geo = null;
      const pc = (x, y) => st.corner ? [x, y] : [x + 0.5, y + 0.5];
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), bad = api.css('--bad'), line = api.css('--line'), card = api.css('--card');
        const cs = Math.min((W - 24) / GW, (H - 24) / GH), ox = (W - cs * GW) / 2, oy = (H - cs * GH) / 2;
        geo = { cs, ox, oy };
        const S = p => [ox + p[0] * cs, oy + p[1] * cs];
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const p = pc(x, y), d = Math.hypot(p[0] - st.c[0], p[1] - st.c[1]);
          g.fillStyle = d < st.R ? ray : card;
          g.globalAlpha = d < st.R ? 0.75 : 1;
          g.fillRect(ox + x * cs + 1, oy + y * cs + 1, cs - 2, cs - 2);
          g.globalAlpha = 1;
          g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(ox + x * cs + 1, oy + y * cs + 1, cs - 2, cs - 2);
        }
        api.circle(g, S(st.c), st.R * cs, mute, null, 1.2);
        const [sx, sy] = st.sel, p = pc(sx, sy);
        g.strokeStyle = ink; g.lineWidth = 2.5; g.strokeRect(ox + sx * cs, oy + sy * cs, cs, cs);
        const C = S(st.c), P = S(p), K = S([p[0], st.c[1]]);
        api.line(g, C, K, bad, 2.5, [5, 4]);
        api.line(g, K, P, ok, 2.5, [5, 4]);
        api.line(g, C, P, nrm, 3);
        api.circle(g, P, 4, null, ink);
        api.knob(g, C, '#fff');
        const dx = p[0] - st.c[0], dy = p[1] - st.c[1], d = Math.hypot(dx, dy);
        if (Math.abs(dx) * cs > 26) api.text(g, 'dx', (C[0] + K[0]) / 2, K[1] + (dy >= 0 ? -10 : 12), bad, 'center', 12, 700);
        if (Math.abs(dy) * cs > 26) api.text(g, 'dy', K[0] + (dx >= 0 ? 12 : -12), (K[1] + P[1]) / 2, ok, dx >= 0 ? 'left' : 'right', 12, 700);
        const n = v => (+v.toFixed(2)).toString();
        if (ro) ro.innerHTML = `pixel (${sx}, ${sy}) is measured from ${st.corner ? 'its <b>corner</b>' : 'its <b>centre</b>'} (${n(p[0])}, ${n(p[1])}); the disc's centre is (${n(st.c[0])}, ${n(st.c[1])})<br>` +
          `across: dx = ${n(p[0])} − ${n(st.c[0])} = <b>${n(dx)}</b> · down: dy = ${n(p[1])} − ${n(st.c[1])} = <b>${n(dy)}</b><br>` +
          `distance d = √(dx² + dy²) = √(${n(dx * dx)} + ${n(dy * dy)}) = √${n(dx * dx + dy * dy)} = <b>${d.toFixed(2)}</b><br>` +
          `d ${d < st.R ? '&lt;' : '≥'} R = ${n(st.R)} → <b>${d < st.R ? 'inside: orange' : 'outside'}</b>`;
      }, { height: 320 });
      const toCell = (x, y) => geo ? [Math.floor((x - geo.ox) / geo.cs), Math.floor((y - geo.oy) / geo.cs)] : null;
      const pick = (x, y) => { const q = toCell(x, y); if (q && q[0] >= 0 && q[1] >= 0 && q[0] < GW && q[1] < GH && (q[0] !== st.sel[0] || q[1] !== st.sel[1])) { st.sel = q; f.redraw(); } };
      api.drag(f, () => geo ? [{ x: geo.ox + st.c[0] * geo.cs, y: geo.oy + st.c[1] * geo.cs, set(x, y) { st.c = [Math.max(0, Math.min(GW, Math.round((x - geo.ox) / geo.cs * 2) / 2)), Math.max(0, Math.min(GH, Math.round((y - geo.oy) / geo.cs * 2) / 2))]; } }] : [], { onEmpty: pick });
      f.canvas.addEventListener('pointermove', e => { if (e.buttons & 1) return; const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); });
      const c = api.controls(el);
      c.slider({ label: 'radius R', min: 1, max: 6, step: 0.1, value: st.R, format: v => v.toFixed(1), onInput: v => { st.R = v; f.redraw(); } });
      c.check({ label: 'measure from the pixel\'s corner instead of its centre', value: false, onChange: v => { st.corner = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>Look at the coloured lines. The red leg goes straight across (dx), the green leg goes straight down (dy), and the blue line is the distance. They form a <b>right triangle</b> (one corner is a square corner), and for right triangles Pythagoras says: the squares of the two short sides add up to the square of the long side, <code>d² = dx² + dy²</code>. Here <code>dx²</code> means dx · dx. The square root <code>√</code> undoes a square (√25 = 5 because 5 · 5 = 25), so <code>d = √(dx² + dy²)</code>. With dx = 3 and dy = 4: d = √(9 + 16) = √25 = 5. The next lesson shows why it works.</p>
<figure class="tfig" data-fig="pixel-middle"><svg viewBox="8 6 214 180" role="img" aria-label="A piece of the pixel grid: pixel (3, 2) is outlined, a dot marks its middle (3.5, 2.5), and a blue line runs from that dot to the disc's centre.">
<path class="grid" d="M30 30V174M66 30V174M102 30V174M138 30V174M174 30V174M210 30V174M30 30H210M30 66H210M30 102H210M30 138H210M30 174H210"/>
<g class="ax">
<text x="66" y="20" text-anchor="middle">3</text><text x="102" y="20" text-anchor="middle">4</text><text x="138" y="20" text-anchor="middle">5</text><text x="174" y="20" text-anchor="middle">6</text>
<text x="20" y="66" text-anchor="middle" dominant-baseline="central">2</text><text x="20" y="102" text-anchor="middle" dominant-baseline="central">3</text><text x="20" y="138" text-anchor="middle" dominant-baseline="central">4</text>
</g>
<rect x="66" y="66" width="36" height="36" fill="var(--ink)" fill-opacity=".06" stroke="var(--ink)" stroke-width="1.75"/>
<line x1="84" y1="84" x2="174" y2="138" stroke="var(--nrm)" stroke-width="2"/>
<circle cx="66" cy="66" r="3" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.25"/>
<text class="halo" x="61" y="60" text-anchor="end">(3, 2)</text>
<circle cx="84" cy="84" r="3.5" fill="var(--ink)"/>
<text class="halo strong" x="84" y="120" text-anchor="middle">(3.5, 2.5)</text>
<circle cx="174" cy="138" r="6" fill="#fff" stroke="var(--ink)" stroke-width="1.25"/>
</svg><figcaption>Pixel (3, 2) is the outlined square between grid lines 3 and 4 across and 2 and 3 down. The distance to the disc's centre (white knob) is measured from its middle (3.5, 2.5), not from its corner (3, 2).</figcaption></figure>
<p>One more thing in the picture: the blue line does not start at a corner of the square you point at, but at the small dot in its <b>middle</b> <span class="nw">(see <button type="button" class="figref" data-fig="pixel-middle">the figure</button>).</span> A pixel is a little square, and a distance is measured between two points, so each square needs one point to stand for it. We take its middle: pixel (3, 2) covers x from 3 to 4 and y from 2 to 3, so its middle is (3.5, 2.5). The first line of the readout shows this point for the square you pick.</p>
<p>Why the middle and not a corner? At the start the white knob sits on a grid line in the middle, with 8 columns on each side (if you moved it, drag it back). Look at the fifth row from the top: 4 orange squares left of the knob, 4 right of it. Now tick the checkbox to measure every square from its top-left corner instead. The same row has 3 on the left and 4 on the right: the disc has moved half a square right and down, away from where you put it.</p>` },
    { type: 'math', formula: `d = √( (<span class="hl">p<sub>x</sub></span> − c<sub>x</sub>)² + (<span class="hl">p<sub>y</sub></span> − c<sub>y</sub>)² )        inside if  d &lt; R`, legend: [
      ['p<sub>x</sub>, p<sub>y</sub>', 'the pixel centre: x + 0.5, y + 0.5'],
      ['c<sub>x</sub>, c<sub>y</sub>', 'centre of the disc, in pixels'],
      ['d', 'distance from the pixel centre to the disc centre'],
      ['R', 'radius of the disc'],
    ], caption: 'A shape described by "distance from something" is the seed of a whole family of techniques (signed distance fields) you will meet again.' },
    { type: 'code', id: 'disc', title: 'Draw a disc with a distance', canvas: [320, 180],
      task: `<p>Complete <code>disc(x, y)</code>. Compute the distance <code>d</code> from the pixel centre <code>(x + 0.5, y + 0.5)</code> to the canvas centre <code>(cx, cy)</code>. If <code>d &lt; R</code> return orange <code>[1, 0.5, 0.1]</code>, otherwise dark blue <code>[0.05, 0.05, 0.15]</code>.</p>`,
      starter: `const cx = width / 2, cy = height / 2;
const R = 0.35 * height;

function disc(x, y) {
  // the centre of this pixel
  const px = x + 0.5, py = y + 0.5;
  // TODO: distance from (px, py) to (cx, cy)
  const d = 0;
  // TODO: inside (d < R) -> orange, outside -> dark blue
  return [0.05, 0.05, 0.15];
}

render(disc);`,
      solution: `const cx = width / 2, cy = height / 2;
const R = 0.35 * height;

function disc(x, y) {
  const px = x + 0.5, py = y + 0.5;
  const dx = px - cx, dy = py - cy;
  const d = Math.sqrt(dx * dx + dy * dy);   // Pythagoras
  if (d < R) return [1, 0.5, 0.1];          // inside: orange
  return [0.05, 0.05, 0.15];                // outside: dark blue
}

render(disc);`,
      hints: ['<code>const dx = px - cx, dy = py - cy;</code> then <code>Math.sqrt(dx * dx + dy * dy)</code>.', 'Then <code>if (d &lt; R) return [1, 0.5, 0.1];</code> before the last return.'],
      slots: [
        { find: `  // TODO: distance from (px, py) to (cx, cy)
  const d = 0;`, options: ['const dx = px - cx, dy = py - cy;\nconst d = Math.sqrt(dx * dx + dy * dy);', 'const dx = px - cx, dy = py - cy;\nconst d = dx * dx + dy * dy;', 'const dx = px - cx, dy = py - cy;\nconst d = Math.abs(dx) + Math.abs(dy);', 'const dx = px - cx, dy = py - cy;\nconst d = Math.sqrt(dx * dx + dy * dy) - R;'] },
        { find: `  // TODO: inside (d < R) -> orange, outside -> dark blue
  return [0.05, 0.05, 0.15];`, options: ['if (d < R) return [1, 0.5, 0.1];\nreturn [0.05, 0.05, 0.15];', 'if (d > R) return [1, 0.5, 0.1];\nreturn [0.05, 0.05, 0.15];', 'if (d < 2 * R) return [1, 0.5, 0.1];\nreturn [0.05, 0.05, 0.15];', 'if (d < R * R) return [1, 0.5, 0.1];\nreturn [0.05, 0.05, 0.15];'] },
      ],
      check: `expect(typeof disc === 'function', 'disc(x, y) is defined');
const X = Math.floor(width / 2), Y = Math.floor(height / 2);
expect(near(disc(X, Y), [1, 0.5, 0.1], 0.05), 'the pixel at the centre is orange [1, 0.5, 0.1]');
expect(near(disc(X, Math.floor(height / 2 - 0.3 * height)), [1, 0.5, 0.1], 0.05), 'a pixel 0.3 × height above the centre is still inside (orange)');
expect(near(disc(X + Math.floor(0.2 * height), Y - Math.floor(0.2 * height)), [1, 0.5, 0.1], 0.05), 'a pixel 0.2 × height right and 0.2 × height up (0.28 × height away diagonally) is inside: the disc is round');
expect(near(disc(Math.floor(width / 2 + 0.45 * height), Y), [0.05, 0.05, 0.15], 0.05), 'a pixel 0.45 × height right of the centre is outside (dark blue)');
expect(near(disc(0, 0), [0.05, 0.05, 0.15], 0.05), 'the top-left corner is outside (dark blue)');`,
    },
    { type: 'callout', kind: 'try', title: 'Make it glow', html: `<p>The edge of your disc is jagged: each pixel is either fully in or fully out. Replace the <code>if</code> with a soft blend: <code>const t = smoothstep(R + 1, R - 1, d); return mix([0.05, 0.05, 0.15], [1, 0.5, 0.1], t);</code>. <code>smoothstep(a, b, x)</code> goes smoothly from 0 to 1 as <code>x</code> moves from <code>a</code> to <code>b</code>. <code>mix(a, b, t)</code> blends two colours: t = 0 gives a, t = 1 gives b, t = 0.5 the half-way colour. Now try <code>R + 40</code> instead of <code>R + 1</code>: a sun with a halo.</p>` },
    { type: 'text', html: `<p>Next, a pattern made of squares. The question each pixel asks now is "which square am I in?" Hover the tiny screen below and change the square size.</p>` },
    { type: 'widget', title: 'Which square is this pixel in?', caption: 'Each thick-bordered block is one square of S × S pixels. Hover or tap a pixel; the readout shows the column and row of its square and whether their sum is even.', setup(el, api) {
      const GW = 24, GH = 12;
      const st = { S: 4, sel: [13, 6] };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
        const padT = 30, padL = 34;
        const cs = Math.min((W - padL - 12) / GW, (H - padT - 12) / GH), ox = padL + (W - padL - 12 - cs * GW) / 2, oy = padT;
        geo = { cs, ox, oy };
        const S = st.S;
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const even = (Math.floor(x / S) + Math.floor(y / S)) % 2 === 0;
          const v = byte1(even ? 0.85 : 0.15);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(ox + x * cs, oy + y * cs, cs, cs);
          g.strokeStyle = 'rgba(128,128,128,.35)'; g.lineWidth = 0.5; g.strokeRect(ox + x * cs, oy + y * cs, cs, cs);
        }
        for (let k = 0; k <= GW; k += S) api.line(g, [ox + k * cs, oy], [ox + k * cs, oy + GH * cs], nrm, 2);
        for (let k = 0; k <= GH; k += S) api.line(g, [ox, oy + k * cs], [ox + GW * cs, oy + k * cs], nrm, 2);
        for (let k = 0; k * S < GW; k++) api.text(g, 'col ' + k, ox + (Math.min(GW, (k + 0.5) * S)) * cs, oy - 12, mute, 'center', cs * S > 44 ? 11 : 9);
        for (let k = 0; k * S < GH; k++) api.text(g, String(k), ox - 8, oy + Math.min(GH, (k + 0.5) * S) * cs, mute, 'right', 11);
        const [sx, sy] = st.sel;
        g.strokeStyle = ray; g.lineWidth = 3; g.strokeRect(ox + sx * cs, oy + sy * cs, cs, cs);
        const col = Math.floor(sx / S), row = Math.floor(sy / S), sum = col + row;
        if (ro) ro.innerHTML = `pixel x = <b>${sx}</b> → col = Math.floor(${sx} / ${S}) = Math.floor(${(sx / S).toFixed(2)}) = <b>${col}</b><br>pixel y = <b>${sy}</b> → row = Math.floor(${sy} / ${S}) = Math.floor(${(sy / S).toFixed(2)}) = <b>${row}</b><br>col + row = ${col} + ${row} = <b>${sum}</b> → ${sum % 2 === 0 ? 'even → <b>light</b>' : 'odd → <b>dark</b>'} <span style="color:var(--mute)">(${sum} % 2 = ${sum % 2})</span>`;
      }, { height: 300 });
      const pick = (x, y) => { if (!geo) return; const q = [Math.floor((x - geo.ox) / geo.cs), Math.floor((y - geo.oy) / geo.cs)]; if (q[0] >= 0 && q[1] >= 0 && q[0] < GW && q[1] < GH && (q[0] !== st.sel[0] || q[1] !== st.sel[1])) { st.sel = q; f.redraw(); } };
      const ev = e => { const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); };
      f.canvas.addEventListener('pointermove', ev);
      f.canvas.addEventListener('pointerdown', ev);
      const c = api.controls(el);
      c.slider({ label: 'square size S', min: 2, max: 8, step: 1, value: st.S, format: v => v + ' px', onInput: v => { st.S = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>So <code>Math.floor(x / S)</code> tells you <i>which</i> square of size <code>S</code> the pixel is in: for <code>S = 20</code>, pixels 0–19 give 0, pixels 20–39 give 1, and so on. Moving to a neighbouring square changes either the column or the row by one, so <code>col + row</code> flips between even and odd: that is the checkerboard.</p>` },
    { type: 'code', id: 'checker', title: 'A checkerboard with Math.floor', canvas: [320, 180],
      task: `<p>Complete <code>checker(x, y)</code> with squares of size <code>S = 20</code> pixels. Compute <code>col = Math.floor(x / S)</code> and <code>row = Math.floor(y / S)</code>. When <code>col + row</code> is even, return the number <code>0.85</code> (light grey), otherwise <code>0.15</code> (dark grey). Returning a single number from <code>render</code> means a grey.</p>`,
      starter: `const S = 20;   // size of one square in pixels

function checker(x, y) {
  // TODO: which column of squares is x in? which row is y in?
  const col = 0;
  const row = 0;
  // TODO: (col + row) even -> 0.85, odd -> 0.15.   Hint: n % 2 is 0 for even n
  return 0.85;
}

render(checker);`,
      solution: `const S = 20;

function checker(x, y) {
  const col = Math.floor(x / S);
  const row = Math.floor(y / S);
  return (col + row) % 2 === 0 ? 0.85 : 0.15;
}

render(checker);`,
      hints: ['<code>const col = Math.floor(x / S);</code> and the same for <code>row</code> with <code>y</code>.', '<code>return (col + row) % 2 === 0 ? 0.85 : 0.15;</code>'],
      slots: [
        { find: `  // TODO: which column of squares is x in? which row is y in?
  const col = 0;
  const row = 0;`, options: ['const col = Math.floor(x / S);\nconst row = Math.floor(y / S);', 'const col = Math.floor(x * S);\nconst row = Math.floor(y * S);', 'const col = Math.round(x / S);\nconst row = Math.round(y / S);', 'const col = x % S;\nconst row = y % S;'] },
        { find: `  // TODO: (col + row) even -> 0.85, odd -> 0.15.   Hint: n % 2 is 0 for even n
  return 0.85;`, options: ['return (col + row) % 2 === 0 ? 0.85 : 0.15;', 'return (col + row) % 2 === 1 ? 0.85 : 0.15;', 'return (col * row) % 2 === 0 ? 0.85 : 0.15;', 'return col % 2 === 0 ? 0.85 : 0.15;'] },
      ],
      check: `expect(typeof checker === 'function', 'checker(x, y) is defined');
const g = v => typeof v === 'number' ? v : v[0];
expect(near(g(checker(0, 0)), 0.85, 0.01), 'the top-left square is light (0.85)');
expect(near(g(checker(15, 5)), 0.85, 0.01), 'pixel (15, 5) is in the first square too: light');
expect(near(g(checker(19, 19)), 0.85, 0.01), 'pixel (19, 19) is still in the first square: light');
expect(near(g(checker(20, 0)), 0.15, 0.01), 'pixel (20, 0) starts the second column: dark (0.15)');
expect(near(g(checker(5, 25)), 0.15, 0.01), 'pixel (5, 25) is in the second row: dark');
expect(near(g(checker(25, 45)), 0.15, 0.01) && near(g(checker(45, 45)), 0.85, 0.01), 'squares keep alternating further away: (25, 45) dark, (45, 45) light');`,
    },
    { type: 'callout', kind: 'tip', title: 'You will see this checkerboard again', html: `<p>Use the same <code>Math.floor</code> trick on the <i>3D position</i> where a ray hits the ground, and you get the endless checkered floor of every classic ray tracing picture. You will build it at the end of the next lesson.</p>` },

    { type: 'h', text: 'The screen is not a ruler for light' },
    { type: 'text', html: `<p>Here is the surprise of this lesson. Send the number 0.5 (byte 128) to a screen. How much light comes out, compared with 1.0? Half, surely? Test it with your own eyes before reading on.</p>` },
    { type: 'widget', title: 'Find the real 50% grey', caption: 'The left patch is made of alternating black and white lines, one screen pixel each, so on average it emits exactly 50% of white\'s light. Step back from the screen (or squint) and move the slider until the solid patch looks just as bright.', setup(el, api) {
      const st = { b: 128, reveal: false };
      const half = byte1(enc1(0.5));
      let ro;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const d = f.canvas.width / W;
        const ax = Math.round(0.06 * W * d), aw = Math.round(0.4 * W * d), ay = Math.round(0.1 * H * d), ah = Math.round(0.68 * H * d);
        const img = g.createImageData(aw, ah);
        for (let y = 0; y < ah; y++) { const v = ((ay + y) % 2) ? 255 : 0; for (let x = 0; x < aw; x++) { const k = (y * aw + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; } }
        g.putImageData(img, ax, ay);
        g.fillStyle = `rgb(${st.b},${st.b},${st.b})`;
        g.fillRect(0.54 * W, 0.1 * H, 0.4 * W, 0.68 * H);
        const ink = api.css('--ink');
        api.text(g, 'lines: exactly 50% light', 0.26 * W, 0.88 * H, ink, 'center', 12);
        api.text(g, `solid: byte ${st.b}`, 0.74 * W, 0.88 * H, ink, 'center', 12);
        if (st.reveal) {
          g.fillStyle = `rgb(${half},${half},${half})`;
          g.fillRect(0.54 * W, 0.1 * H, 0.4 * W, 0.12 * H);
          api.text(g, 'byte ' + half, 0.74 * W, 0.16 * H, '#000', 'center', 11, 600);
        }
        const s = st.b / 255;
        if (ro) ro.innerHTML = `solid patch: byte <b>${st.b}</b> = stored ${s.toFixed(3)}` + (st.reveal ? ` → emits <b>${(dec1(s) * 100).toFixed(1)}%</b> of white's light<br>physics answer: 50% light = stored ${enc1(0.5).toFixed(3)} = <b>byte ${half}</b>. Byte 128 (the "obvious" half) emits only ${(dec1(128 / 255) * 100).toFixed(1)}%.` : '');
      }, { height: 220 });
      const c = api.controls(el);
      c.slider({ label: 'solid grey (byte)', min: 0, max: 255, step: 1, value: 128, format: v => String(v), onInput: v => { st.b = v; f.redraw(); } });
      c.check({ label: 'show the physics answer', value: false, onChange: v => { st.reveal = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'callout', kind: 'warn', title: 'If the lines look grey and blurry', html: `<p>The experiment needs one line per real screen pixel. With browser zoom other than 100%, or some display scaling settings, lines get smeared and the result shifts. Reset zoom (⌘/Ctrl + 0) and try again. On a screen that follows sRGB closely, the match lands near byte 188, far above 128.</p>` },
    { type: 'text', html: `<p>Most people land near byte 188, not 128. Byte 128 emits only <b>about 22%</b> of white's light, not half.</p>
<p>Screens and image files use [[srgb|sRGB]] encoding. The stored number is bent by a curve, informally called [[gamma]]: light ≈ number<sup>2.2</sup>, read "the number to the power 2.2" (the box below explains powers). The reason is your eye. You are far more sensitive to differences between dark shades than between bright ones. If bytes were proportional to light, most of the 256 steps would be wasted on bright shades you cannot tell apart, and the dark shades would show visible bands. The curve spends more codes on darks, roughly matching how bright things <i>look</i>.</p>
<p>So there are two different "brightness numbers": <b>light</b> (physical, [[linear rgb|linear]], what a renderer computes) and the <b>stored number</b> (bent to match what the eye sees, what the screen expects).</p>` },
    { type: 'callout', kind: 'intuition', title: 'Powers that are not whole numbers', html: `<p>You know squaring: 0.5<sup>2</sup> = 0.5 · 0.5 = 0.25. The small raised number is the <b>power</b>. It does not have to be whole: 0.5<sup>2.2</sup> ≈ 0.22, a little below 0.5<sup>2</sup>. Nobody computes that by hand; in code it is <code>Math.pow(0.5, 2.2)</code>.</p>
<p>Two facts are all you need. For a number between 0 and 1, a power above 1 pushes it <b>down</b> (0.5<sup>2.2</sup> ≈ 0.22) and a power below 1 pushes it <b>up</b> (0.5<sup>1/2.2</sup> ≈ 0.73), while 0 and 1 stay where they are. And the power 1/2.2 <b>undoes</b> the power 2.2, the way a square root undoes a square: 0.22<sup>1/2.2</sup> ≈ 0.5.</p>
<p>That is the experiment you just did: the screen turns a stored number into light with the power 2.2, so to get 50% light you must store 0.5<sup>1/2.2</sup> ≈ 0.73, which is byte 186. The exact sRGB formula below moves this to 188.</p>` },
    { type: 'widget', title: 'Two ramps from black to white', caption: 'Top: the stored number goes up in equal steps. Bottom: the light goes up in equal steps. Move the slider: the same grey sits at very different places on the two ramps. The chart is the sRGB curve that links them.', setup(el, api) {
      const st = { L: 0.18, steps: false, zoom: false };
      const KNEE = 0.0031308;
      let ro;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
        const x0 = 14, x1 = W - 14, rw = x1 - x0, rh = Math.min(42, H * 0.12);
        const yA = 30, yB = yA + rh + 30;
        const q = u => st.steps ? Math.round(u * 10) / 10 : u;
        for (let i = 0; i < rw; i += 1) {
          const u = q(i / (rw - 1));
          const a = byte1(u), b = byte1(enc1(u));
          g.fillStyle = `rgb(${a},${a},${a})`; g.fillRect(x0 + i, yA, 1.5, rh);
          g.fillStyle = `rgb(${b},${b},${b})`; g.fillRect(x0 + i, yB, 1.5, rh);
        }
        g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(x0, yA, rw, rh); g.strokeRect(x0, yB, rw, rh);
        api.text(g, 'equal steps in the STORED NUMBER (what bytes do)', x0, yA - 16, ink, 'left', 12, 600);
        api.text(g, 'equal steps in LIGHT (what physics does)', x0, yB + rh + 16, ink, 'left', 12, 600);
        const s = enc1(st.L);
        const pa = [x0 + s * rw, yA + rh + 7], pb = [x0 + st.L * rw, yB - 7];
        g.strokeStyle = ray; g.lineWidth = 1.5; g.lineJoin = 'round';
        const my = (pa[1] + pb[1]) / 2;
        g.beginPath(); g.moveTo(pa[0], pa[1]); g.bezierCurveTo(pa[0], my, pb[0], my, pb[0], pb[1]); g.stroke();
        g.fillStyle = ray;
        g.beginPath(); g.moveTo(pa[0], yA + rh); g.lineTo(pa[0] - 5, pa[1]); g.lineTo(pa[0] + 5, pa[1]); g.fill();
        g.beginPath(); g.moveTo(pb[0], yB); g.lineTo(pb[0] - 5, pb[1]); g.lineTo(pb[0] + 5, pb[1]); g.fill();
        const gy0 = yB + rh + 40, gy1 = H - 26, gx0 = x0 + 34, gx1 = Math.min(x1, gx0 + (gy1 - gy0) * 1.9);
        const xmax = st.zoom ? 0.01 : 1, ymax = st.zoom ? Math.pow(xmax, 1 / 2.2) * 1.05 : 1;
        const X = u => gx0 + Math.min(u, xmax) / xmax * (gx1 - gx0), Y = v => gy1 - Math.min(v, ymax) / ymax * (gy1 - gy0);
        api.line(g, [X(0), Y(0)], [X(xmax), Y(0)], mute, 1); api.line(g, [X(0), Y(0)], [X(0), Y(ymax)], mute, 1);
        if (st.zoom) {
          g.strokeStyle = mute; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath();
          for (let i = 0; i <= 200; i++) { const u = i / 200 * xmax, w = Math.pow(u, 1 / 2.2); i ? g.lineTo(X(u), Y(w)) : g.moveTo(X(u), Y(w)); }
          g.stroke(); g.setLineDash([]);
          api.text(g, 'pure power: vertical at 0', X(xmax), Y(Math.pow(xmax, 1 / 2.2)) - 12, mute, 'right', 11);
          api.line(g, [X(KNEE), Y(0)], [X(KNEE), Y(ymax)], api.css('--ok'), 1.2, [2, 3]);
          api.text(g, 'straight part ends', X(KNEE) + 4, Y(ymax * 0.12), api.css('--ok'), 'left', 11, 600);
        } else api.line(g, [X(0), Y(0)], [X(1), Y(1)], line, 1.5, [5, 5]);
        g.strokeStyle = nrm; g.lineWidth = 2.5; g.beginPath();
        for (let i = 0; i <= 200; i++) { const u = i / 200 * xmax; i ? g.lineTo(X(u), Y(enc1(u))) : g.moveTo(X(u), Y(enc1(u))); }
        g.stroke();
        if (st.L <= xmax) {
          api.line(g, [X(st.L), Y(0)], [X(st.L), Y(s)], ray, 1.5, [3, 3]);
          api.line(g, [X(0), Y(s)], [X(st.L), Y(s)], ray, 1.5, [3, 3]);
          api.circle(g, [X(st.L), Y(s)], 5, null, ray);
        }
        api.text(g, 'light → ' + xmax, X(xmax), Y(0) + 13, mute, 'right', 11);
        api.text(g, 'stored', X(0) - 4, Y(ymax) + 2, mute, 'right', 11);
        api.text(g, String(+ymax.toFixed(2)), X(0) - 6, Y(ymax) + 14, mute, 'right', 11);
        api.text(g, '0', X(0) - 6, Y(0), mute, 'right', 11);
        api.text(g, 'sRGB curve', X(0.55 * xmax), Y(enc1(0.55 * xmax)) + (st.zoom ? 16 : -14), nrm, 'left', 12, 600);
        if (!st.zoom) api.text(g, 'no curve', X(0.72), Y(0.72) + 14, mute, 'left', 11);
        const Ls = +st.L.toFixed(st.zoom ? 5 : 4);
        const branch = st.L <= KNEE
          ? `L = ${Ls} ≤ ${KNEE}: <b>straight part</b><br>s = 12.92 · ${Ls}<br>&nbsp;&nbsp;= <b>${s.toFixed(4)}</b>`
          : `L = ${Ls} &gt; ${KNEE}: <b>curved part</b><br>s = 1.055 · ${Ls}<sup>1/2.4</sup> − 0.055<br>&nbsp;&nbsp;= 1.055 · ${Math.pow(st.L, 1 / 2.4).toFixed(4)} − 0.055<br>&nbsp;&nbsp;= ${(1.055 * Math.pow(st.L, 1 / 2.4)).toFixed(4)} − 0.055<br>&nbsp;&nbsp;= <b>${s.toFixed(4)}</b>`;
        if (ro) ro.innerHTML = `light <b>${Ls}</b> (${(st.L * 100).toFixed(2)}% of white) → stored number <b>${s.toFixed(3)}</b> = byte <b>${byte1(s)}</b> ${swatch1([s, s, s])}<br>${branch}<br><span style="color:var(--mute)">This grey sits ${(st.L * 100).toFixed(0)}% along the bottom ramp and ${(s * 100).toFixed(0)}% along the top one. The stored-number ramp looks evenly spaced; the light ramp rushes to bright.</span>`;
      }, { height: 374 });
      const c = api.controls(el);
      const sl = c.slider({ label: 'light (linear)', min: 0, max: 1, step: 0.0005, value: st.L, format: v => v.toFixed(st.zoom ? 5 : 4), onInput: v => { st.L = v; f.redraw(); } });
      c.check({ label: 'show 11 steps instead of a smooth ramp', value: false, onChange: v => { st.steps = v; f.redraw(); } });
      c.check({ label: 'zoom the chart and the slider into the darkest 1%', value: false, onChange: v => {
        st.zoom = v;
        if (v) { sl.input.max = 0.01; sl.input.step = 0.00001; if (st.L > 0.01) st.L = 0.002; }
        else { sl.input.max = 1; sl.input.step = 0.0005; st.L = Math.round(st.L / 0.0005) * 0.0005; }
        sl.set(st.L); f.redraw();
      } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>So far we used the rough rule light ≈ number<sup>2.2</sup>. The real sRGB standard is not one formula but <b>two parts</b>, and which one you use depends on how dark the light is.</p>
<p>Why two: tick the zoom box above and look near black. The pure power curve (dashed) stands vertical at 0, so a tiny change of a very dark light would jump to a big change of the stored number. To avoid that, sRGB starts with a short <b>straight part</b> from black up to light 0.0031308 (0.3% of white) and only then switches to the <b>curved part</b>, the power curve. The readout above says which part the slider is on.</p>
<p>Going from light to stored number is called <b>encoding</b>. Read it as an <i>if</i>: first look at how dark L is, then use the matching line.</p>` },
    { type: 'math', formula: `if L ≤ 0.0031308:
  s = 12.92 · <span class="hl">L</span>
otherwise:
  s = 1.055 · <span class="hl">L</span><sup>1/2.4</sup> − 0.055`, legend: [
      ['L', 'linear light, 0 (none) to 1 (the screen\'s white)'],
      ['s', 'the stored sRGB number, 0 to 1 (multiply by 255 for a byte)'],
      ['0.0031308', 'where the straight part ends and the curved part begins'],
      ['12.92', 'how steep the straight part is (s grows 12.92 times as fast as L), picked so the two parts meet without a jump: at L = 0.0031308 both give s = 0.04045'],
      ['1.055, 0.055', 'stretch and shift the curve so white stays white: <span class="nw">1.055 · 1 − 0.055 = 1</span>'],
      ['1/2.4', 'the power (below 1, so it pushes numbers up); with the stretch and shift the whole curve ends up close to the rough s ≈ L<sup>1/2.2</sup>'],
    ], caption: 'Example: L = 0.18 (a "middle grey" card reflects 18% of light) is above 0.0031308, so the second line applies: 0.18<sup>1/2.4</sup> ≈ 0.4894, and 1.055 · 0.4894 − 0.055 ≈ 0.461, byte 118. It looks halfway between black and white. You do not need to remember these numbers: the standard fixes them, and code just copies them.' },
    { type: 'text', html: `<p>Going back, from stored number to light, is <b>decoding</b>: the same two parts, each undone step by step in reverse order. The straight part multiplied by 12.92, so divide by 12.92. The curved part took the power 1/2.4, multiplied by 1.055 and subtracted 0.055; so add 0.055 back, divide by 1.055, and take the power 2.4, which undoes the power 1/2.4. The switch point is now a stored number, 0.04045, the value where the two parts meet.</p>` },
    { type: 'math', formula: `if s ≤ 0.04045:
  L = <span class="hb">s</span> / 12.92
otherwise:
  L = ( (<span class="hb">s</span> + 0.055) / 1.055 )<sup>2.4</sup>`, legend: [
      ['s', 'stored sRGB number, 0 to 1 (a byte divided by 255)'],
      ['L', 'linear light, 0 to 1'],
      ['0.04045', 'where the straight part ends: 12.92 · 0.0031308 ≈ 0.04045'],
      ['12.92, 0.055, 1.055, 2.4', 'the constants of the encoding, each step undone: divide instead of multiply, add instead of subtract, power 2.4 instead of 1/2.4'],
    ], caption: 'Example: s = 0.5 is above 0.04045, so the second line applies: (0.5 + 0.055) / 1.055 ≈ 0.526, and 0.526<sup>2.4</sup> ≈ 0.214. The stored number 0.5 stands for only about 21% of white\'s light.' },
    { type: 'callout', kind: 'history', title: 'Where gamma came from', html: `<p>Old CRT televisions turned voltage into light with a natural power curve, light ≈ voltage<sup>2.2</sup> to 2.5. Instead of fixing every TV, cameras applied the inverse curve before broadcasting. By luck, that same curve also matches human perception, so it was kept when flat screens arrived. In 1996 HP and Microsoft wrote it down as <b>sRGB</b> (standardised as IEC 61966-2-1 in 1999). It is still the default for the web, JPEG and PNG files, and almost every monitor.</p>` },
    { type: 'code', id: 'ramps', title: 'Encode light for the screen', canvas: [320, 120],
      task: `<p>Write <code>toScreen(v)</code>: the sRGB encoding from the formula above, for one number. The starter then draws two ramps: the <b>top</b> one sends the light value raw, the <b>bottom</b> one through your <code>toScreen</code>. (Do not use the built-in <code>toSRGB</code>; the check compares against it.)</p>
<p>Which ramp has light growing evenly? Which one <i>looks</i> even? Explain the difference to yourself before you read the callout below.</p>`,
      starter: `// linear light (0..1)  ->  the number the screen expects (sRGB, 0..1)
function toScreen(v) {
  v = Math.min(1, Math.max(0, v));
  // TODO:  v <= 0.0031308  ->  12.92 * v
  //        otherwise       ->  1.055 * v^(1/2.4) - 0.055   (use Math.pow)
  return v;
}

render((x, y) => {
  const light = x / (width - 1);           // 0 on the left, 1 on the right
  if (y < height / 2) return light;         // top: light sent raw
  return toScreen(light);                   // bottom: encoded for the screen
});`,
      solution: `function toScreen(v) {
  v = Math.min(1, Math.max(0, v));
  if (v <= 0.0031308) return 12.92 * v;         // straight part near black
  return 1.055 * Math.pow(v, 1 / 2.4) - 0.055;  // power curve
}

render((x, y) => {
  const light = x / (width - 1);
  if (y < height / 2) return light;
  return toScreen(light);
});`,
      hints: ['Use an <code>if</code>: <code>if (v &lt;= 0.0031308) return 12.92 * v;</code>', 'The power is <code>Math.pow(v, 1 / 2.4)</code>; then multiply by 1.055 and subtract 0.055.'],
      slots: [
        { find: `  // TODO:  v <= 0.0031308  ->  12.92 * v
  //        otherwise       ->  1.055 * v^(1/2.4) - 0.055   (use Math.pow)
  return v;`, options: ['if (v <= 0.0031308) return 12.92 * v;\nreturn 1.055 * Math.pow(v, 1 / 2.4) - 0.055;', 'if (v <= 0.0031308) return 12.92 * v;\nreturn 1.055 * Math.pow(v, 2.4) - 0.055;', 'if (v <= 0.0031308) return v / 12.92;\nreturn 1.055 * Math.pow(v, 1 / 2.4) - 0.055;', 'if (v <= 0.0031308) return 12.92 * v;\nreturn Math.pow(v, 1 / 2.2);'] },
      ],
      check: `expect(typeof toScreen === 'function', 'toScreen(v) is defined');
expect(near(toScreen(0), 0) && near(toScreen(1), 1), 'black stays 0 and white stays 1');
expect(near(toScreen(0.5), 0.7354), 'half the light is stored as 0.735 (byte 188)');
expect(near(toScreen(0.18), 0.4614), 'middle grey 0.18 is stored as 0.461 (byte 118)');
expect(near(toScreen(0.002), 0.02584), 'very dark values use the straight part: 0.002 · 12.92 = 0.0258');
expect(near(toScreen(0.7), toSRGB(0.7)), 'matches the built-in toSRGB at 0.7');`,
    },
    { type: 'callout', kind: 'intuition', title: 'What you just saw', html: `<p>The bottom ramp is the honest one: its <i>light</i> grows in equal steps. It looks lopsided, rushing to bright, because your eye compresses bright light. The top ramp looks evenly spaced but its light grows slowly at first and fast at the end. Rule for the whole course: <b>compute in linear light, encode once at the end</b>. That is what <code>render(fn, { gamma: true })</code> does for you.</p>` },
    { type: 'quiz', q: 'Your renderer computed that a pixel receives exactly 25% of the light of the brightest white. You write it to the image with no conversion, as byte 64. What happens?', options: [
      { text: 'It shows correctly: 64 is 25% of 255', why: 'The screen does not treat bytes as light. It decodes byte 64 (stored 0.25) to about 5% of white\'s light.' },
      'It looks much too dark: byte 64 emits only about 5% of white\'s light',
      { text: 'It looks much too bright', why: 'Skipping the encoding makes things darker, not brighter: the screen applies its power curve to a number that was never lifted.' },
    ], answer: 1, explain: 'Decoding 0.25 gives ((0.25 + 0.055) / 1.055)<sup>2.4</sup> ≈ 0.051. The correct byte is 255 · toScreen(0.25) ≈ 137. Forgetting this step is the number one reason beginner renders look too dark and too contrasty.' },

    { type: 'h', text: 'Mixing colours: do it in light' },
    { type: 'text', html: `<p>Physical mixing means <b>adding or averaging light</b>. Blur, smoothing jagged edges, resizing a photo, motion blur, averaging many random samples in a path tracer: all of them are averages of light. If your colours are stored as sRGB numbers, averaging those numbers directly is wrong, because the numbers are not proportional to light.</p>
<p>The worst case is a red/green edge. Halfway, you want half of the red light plus half of the green light. Averaging the stored numbers gives (0.5, 0.5, 0) which decodes to only 21% red and 21% green light: a dark muddy band that does not exist in reality. See it below: move the marker into the middle of the blur.</p>` },
    { type: 'widget', title: 'Blur an edge two ways', caption: 'Both strips blur the same hard edge. The top strip averages the stored numbers; the bottom strip averages the light. Drag the white marker to read the values, change the blur width and the colour pair.', setup(el, api) {
      const pairs = { rg: [[1, 0, 0], [0, 1, 0]], by: [[0, 0, 1], [1, 1, 0]], bw: [[0, 0, 0], [1, 1, 1]], mg: [[1, 0, 1], [0, 1, 0]] };
      const st = { pair: 'rg', r: 0.2, probe: 0.5 };
      let ro, geo = null;
      const at = (u) => {
        const [A, B] = pairs[st.pair];
        const w = Math.min(1, Math.max(0, (u - (0.5 - st.r)) / (2 * st.r)));
        const naive = A.map((a, i) => a + (B[i] - a) * w);
        const correct = A.map((a, i) => enc1(dec1(a) + (dec1(B[i]) - dec1(a)) * w));
        return { w, naive, correct };
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink');
        const x0 = 14, x1 = W - 14, sw = x1 - x0, sh = Math.min(70, H * 0.28);
        const yA = 30, yB = yA + sh + 46;
        geo = { x0, sw, yA, yB, sh };
        for (let i = 0; i < sw; i++) {
          const r = at(i / (sw - 1));
          g.fillStyle = rgbCss1(r.naive); g.fillRect(x0 + i, yA, 1.5, sh);
          g.fillStyle = rgbCss1(r.correct); g.fillRect(x0 + i, yB, 1.5, sh);
        }
        api.text(g, 'average of the stored numbers (wrong)', x0, yA - 13, ink, 'left', 12, 600);
        api.text(g, 'average of the light (right)', x0, yB - 13, ink, 'left', 12, 600);
        const px = x0 + st.probe * sw;
        [[yA, sh], [yB, sh]].forEach(([y, h]) => { api.line(g, [px, y - 3], [px, y + h + 3], '#000', 4); api.line(g, [px, y - 3], [px, y + h + 3], '#fff', 2); });
        api.knob(g, [px, (yA + sh + yB) / 2], '#fff');
        const r = at(st.probe);
        const lumN = api.v.luminance(r.naive.map(dec1)), lumC = api.v.luminance(r.correct.map(dec1));
        const [A, B] = pairs[st.pair], la = A.map(dec1), lb = B.map(dec1), lm = la.map((a, i) => (1 - r.w) * a + r.w * lb[i]);
        const t3 = v => '(' + v.map(x => x.toFixed(2)).join(', ') + ')';
        if (ro) ro.innerHTML = `mix amount t = <b>${r.w.toFixed(2)}</b><br>wrong: stored (${r.naive.map(v => v.toFixed(2)).join(', ')}) ${swatch1(r.naive)} → brightness (light) <b>${lumN.toFixed(3)}</b><br>right: stored (${r.correct.map(v => v.toFixed(2)).join(', ')}) ${swatch1(r.correct)} → brightness (light) <b>${lumC.toFixed(3)}</b>` + (lumC > 0.001 ? ` <span style="color:var(--mute)">· the wrong one lost ${Math.max(0, (1 - lumN / lumC) * 100).toFixed(0)}% of the light</span>` : '') +
          `<br><span style="color:var(--mute)">the right one, step by step: decode → light ${t3(la)} and ${t3(lb)} → (1 − ${r.w.toFixed(2)}) · first + ${r.w.toFixed(2)} · second = ${t3(lm)} → encode → stored ${t3(r.correct)}</span>`;
      }, { height: 250 });
      api.drag(f, () => geo ? [{ x: geo.x0 + st.probe * geo.sw, y: (geo.yA + geo.sh + geo.yB) / 2, set(x) { st.probe = Math.min(1, Math.max(0, (x - geo.x0) / geo.sw)); } }] : [], { radius: 40 });
      const c = api.controls(el);
      c.select({ label: 'colours', value: 'rg', options: [['rg', 'red | green'], ['by', 'blue | yellow'], ['mg', 'magenta | green'], ['bw', 'black | white']], onChange: v => { st.pair = v; f.redraw(); } });
      c.slider({ label: 'blur width', min: 0.02, max: 0.48, step: 0.01, value: st.r, onInput: v => { st.r = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>The last line of the readout is the whole recipe. Written as a formula:</p>` },
    { type: 'math', formula: `mix<sub>correct</sub>(a, b, t) = encode( (1 − <span class="hl">t</span>) · decode(a) + <span class="hl">t</span> · decode(b) )`, legend: [
      ['a, b', 'two colours as stored sRGB numbers (0..1 per channel)'],
      ['t', 'how much of b: 0 gives a, 1 gives b, 0.5 the average'],
      ['decode', 'sRGB number → linear light (the second formula above)'],
      ['encode', 'linear light → sRGB number (the first formula above)'],
    ], caption: 'Decode, do the math on light, encode back. The same recipe applies to every lighting computation in this course.' },
    { type: 'callout', kind: 'history', title: 'A bug in almost every image program', html: `<p>In 2007 Eric Brasseur published "Gamma error in picture scaling", showing that nearly every popular image editor and browser shrank photos by averaging sRGB numbers directly. His test images turned into flat grey or completely different pictures when scaled down. Many programs have since added a "linear" option; many still have not. Font rendering, gradients in CSS and blur filters have had the same problem.</p>` },
    { type: 'code', id: 'mix', title: 'Mix two colours correctly', canvas: [320, 140],
      prelude: `// your toScreen from the previous exercise
function toScreen(v) {
  v = Math.min(1, Math.max(0, v));
  if (v <= 0.0031308) return 12.92 * v;
  return 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}`,
      task: `<p>Write <code>toLinear(s)</code>, the sRGB decoding for one number, and <code>mixLinear(a, b, t)</code>, which mixes two sRGB colours <code>a</code> and <code>b</code> (arrays of three numbers) by amount <code>t</code> the physically correct way: decode each channel, mix, encode back with <code>toScreen</code>. For the mixing step use the built-in <code>mix(a, b, t)</code>: it computes (1 − t) · a + t · b for every channel of two arrays. The starter draws a red→green blend: the top half mixes the stored numbers directly (wrong), the bottom half uses your function.</p>`,
      starter: `// sRGB number (0..1)  ->  linear light (0..1)
function toLinear(s) {
  // TODO:  s <= 0.04045  ->  s / 12.92
  //        otherwise     ->  ((s + 0.055) / 1.055)^2.4
  return s;
}

// mix two sRGB colours: t = 0 gives a, t = 1 gives b
function mixLinear(a, b, t) {
  // TODO: 1) decode both colours (a.map(toLinear))  2) mix  3) encode back with toScreen
  return mix(a, b, t);
}

const RED = [1, 0, 0], GREEN = [0, 1, 0];
render((x, y) => {
  const t = smoothstep(0.2 * width, 0.8 * width, x);
  if (y < height / 2) return mix(RED, GREEN, t);   // top: mixes stored numbers
  return mixLinear(RED, GREEN, t);                  // bottom: mixes light
});`,
      solution: `function toLinear(s) {
  if (s <= 0.04045) return s / 12.92;
  return Math.pow((s + 0.055) / 1.055, 2.4);
}

function mixLinear(a, b, t) {
  const la = a.map(v => toLinear(v));     // 1) stored numbers -> light
  const lb = b.map(v => toLinear(v));
  const m = mix(la, lb, t);               // 2) mix the light
  return m.map(v => toScreen(v));         // 3) light -> stored numbers
}

const RED = [1, 0, 0], GREEN = [0, 1, 0];
render((x, y) => {
  const t = smoothstep(0.2 * width, 0.8 * width, x);
  if (y < height / 2) return mix(RED, GREEN, t);
  return mixLinear(RED, GREEN, t);
});`,
      hints: ['<code>toLinear</code> mirrors <code>toScreen</code>: <code>if (s &lt;= 0.04045) return s / 12.92;</code> otherwise <code>Math.pow((s + 0.055) / 1.055, 2.4)</code>.', 'In <code>mixLinear</code>: <code>const la = a.map(v =&gt; toLinear(v));</code>, the same for <code>b</code>, then <code>mix(la, lb, t)</code>.', 'Finish with <code>return m.map(v =&gt; toScreen(v));</code>'],
      slots: [
        { find: `  // TODO:  s <= 0.04045  ->  s / 12.92
  //        otherwise     ->  ((s + 0.055) / 1.055)^2.4
  return s;`, options: ['if (s <= 0.04045) return s / 12.92;\nreturn Math.pow((s + 0.055) / 1.055, 2.4);', 'if (s <= 0.04045) return s / 12.92;\nreturn Math.pow((s + 0.055) / 1.055, 1 / 2.4);', 'if (s <= 0.04045) return s * 12.92;\nreturn Math.pow((s + 0.055) / 1.055, 2.4);', 'if (s <= 0.04045) return s / 12.92;\nreturn Math.pow((s - 0.055) / 1.055, 2.4);'] },
        { find: `  // TODO: 1) decode both colours (a.map(toLinear))  2) mix  3) encode back with toScreen
  return mix(a, b, t);`, options: ['const m = mix(a.map(toLinear), b.map(toLinear), t);\nreturn m.map(toScreen);', 'const m = mix(a.map(toScreen), b.map(toScreen), t);\nreturn m.map(toLinear);', 'const m = mix(a.map(toLinear), b.map(toLinear), t);\nreturn m;', 'const m = mix(a, b, t);\nreturn m.map(toScreen);'] },
      ],
      check: `expect(typeof toLinear === 'function' && typeof mixLinear === 'function', 'toLinear and mixLinear are defined');
expect(near(toLinear(0.5), 0.2140), 'stored 0.5 decodes to 0.214 of the light');
expect(near(toLinear(0.02), 0.02 / 12.92, 1e-5), 'very dark values use the straight part: 0.02 / 12.92');
expect(near(toLinear(toScreen(0.3)), 0.3), 'toLinear undoes toScreen');
expect(near(mixLinear([1, 0, 0], [0, 1, 0], 0.5), [0.7354, 0.7354, 0], 2e-3), 'half red + half green light = stored (0.735, 0.735, 0), a bright yellow, not muddy (0.5, 0.5, 0)');
expect(near(mixLinear([0.2, 0.6, 0.9], [0.2, 0.6, 0.9], 0.37), [0.2, 0.6, 0.9], 1e-3), 'mixing a colour with itself gives the same colour');
expect(near(mixLinear([0.1, 0.2, 0.3], [0.9, 0.8, 0.7], 0), [0.1, 0.2, 0.3], 1e-3), 't = 0 gives a');`,
    },
    { type: 'callout', kind: 'warn', title: 'The rule, and the classic bug', html: `<p>Every colour you type or load from an image file (colour pickers, PNG and JPEG textures, CSS hex codes) is sRGB. Decode it before using it in lighting. Every value your renderer computes is linear. Encode it only when writing the final image. Mixing up the two gives renders that look "almost right but cheap": too contrasty, with dark fringes around bright edges.</p>` },

    { type: 'h', text: 'Light brighter than white' },
    { type: 'text', html: `<p>A screen's white is the brightest thing it can show, but the real world does not stop there. A sunny day outdoors (up to about 100,000 lux in direct sun; lux is the unit for how much light falls on a surface) is roughly a thousand times brighter than a living room lit by lamps (around 100 lux), and the sun's disc itself is far brighter still. Your eyes and cameras cope by adjusting <b>exposure</b>: how much of the light they let in.</p>
<p>A physically based renderer computes real light, so its numbers go far above 1. That is [[hdr]], high dynamic range. Clipping everything above 1 to 1 throws away information: a lamp at 4 and a lamp at 40 both become flat white. Instead we do two things. First we choose an exposure: multiply all light by one number. Photographers count it in <b>stops</b>: +1 stop doubles the light, −1 stop halves it, so +3 stops is 2 · 2 · 2 = 8 times the light (written 2<sup>3</sup>). Then we apply a [[tone mapping]] curve that squeezes bright values gently towards 1 instead of cutting them off.</p>` },
    { type: 'widget', title: 'Exposure and tone mapping', caption: 'Six patches of real scene light, from a shadow to a sun reflection. Change the exposure and the curve that squeezes them into what the screen can show.', setup(el, api) {
      const P = [['shadow', 0.03], ['grey card', 0.18], ['white paper', 0.8], ['blue sky', 3], ['lamp', 20], ['sun glint', 300]];
      const st = { ev: 0, mode: 'clip' };
      let ro;
      const tm = x => st.mode === 'clip' ? Math.min(1, x) : st.mode === 'reinhard' ? x / (1 + x) : api.v.aces([x, x, x])[0];
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), bad = api.css('--bad');
        const n = P.length, gap = 8, pw = (W - 28 - gap * (n - 1)) / n, ph = H * 0.5;
        let clipped = 0;
        P.forEach(([name, v], i) => {
          const x = 14 + i * (pw + gap), lin = v * Math.pow(2, st.ev), d = tm(lin), s = enc1(d);
          if (st.mode === 'clip' && lin >= 1) clipped++;
          g.fillStyle = rgbCss1([s, s, s]); g.fillRect(x, 16, pw, ph);
          g.strokeStyle = api.css('--line'); g.lineWidth = 1; g.strokeRect(x + 0.5, 16.5, pw - 1, ph - 1);
          const fs = pw < 80 ? 10 : 12;
          api.text(g, name, x + pw / 2, 16 + ph + 16, ink, 'center', fs, 600);
          api.text(g, 'light ' + (+lin.toPrecision(3)), x + pw / 2, 16 + ph + 33, mute, 'center', fs);
          api.text(g, 'byte ' + byte1(s), x + pw / 2, 16 + ph + 50, st.mode === 'clip' && lin >= 1 ? bad : mute, 'center', fs);
        });
        if (ro) ro.innerHTML = st.mode === 'clip'
          ? `exposure ${st.ev >= 0 ? '+' : ''}${st.ev} stops (×${(+Math.pow(2, st.ev).toPrecision(3))}) · <b>${clipped}</b> of 6 patches are clipped to pure white and look identical`
          : `exposure ${st.ev >= 0 ? '+' : ''}${st.ev} stops (×${(+Math.pow(2, st.ev).toPrecision(3))}) · ${st.mode === 'reinhard' ? 'Reinhard: shown = x / (1 + x), never quite reaches 1' : 'ACES, a curve from the film industry: bright values level off gently, with a little extra contrast'}. Bright patches stay different from each other.`;
      }, { height: 230 });
      const c = api.controls(el);
      c.slider({ label: 'exposure', min: -6, max: 4, step: 0.5, value: 0, format: v => (v > 0 ? '+' : '') + v + ' stops', onInput: v => { st.ev = v; f.redraw(); } });
      c.select({ label: 'curve', value: 'clip', options: [['clip', 'clip at 1'], ['reinhard', 'Reinhard: x / (1 + x)'], ['aces', 'ACES (film look)']], onChange: v => { st.mode = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'math', formula: `shown = <span class="hl">x</span> / (1 + <span class="hl">x</span>)`, legend: [
      ['x', 'linear light after exposure: 0 or any positive number, however large'],
      ['shown', 'linear value sent on to the sRGB encoding, always below 1'],
    ], caption: 'The simplest tone mapping curve (Reinhard et al., 2002). The bottom is always 1 bigger than the top, so the result can never reach 1. Small x pass almost unchanged (0.1 / 1.1 ≈ 0.09); x = 1 lands at 1 / 2 = 0.5; huge x come close to 1 (300 / 301 ≈ 0.997). In the editor: <code>render(fn, { tonemap: \'reinhard\' })</code> or <code>\'aces\'</code>, a curve from the film industry that lesson 19 explains.' },
    { type: 'callout', kind: 'nerd', title: 'Why floats are the natural format', html: `<p>A 32-bit float covers values from about 10<sup>−38</sup> (a decimal point, 37 zeros, then a 1) to 10<sup>38</sup> (a 1 followed by 38 zeros), with roughly 7 significant digits everywhere. That fits light, which spans many orders of magnitude, perfectly. HDR file formats such as OpenEXR (created at Industrial Light &amp; Magic) store half- or full-precision floats per channel for exactly this reason. Lesson after lesson, your renderer will keep everything as floats and decide how to show it only at the end.</p>` },
    { type: 'quiz', q: 'Why does a physically based renderer keep light values above 1 instead of clamping as it goes?', options: [
      { text: 'Because screens can display values above 1', why: 'Ordinary screens cannot; values above 1 are kept for computing, and squeezed only at the end.' },
      'Because real light really is brighter than "white", and later steps (exposure, tone mapping, reflections, averaging) need the true amounts',
      { text: 'To save memory', why: 'Floats take more memory than bytes, not less.' },
    ], answer: 1, explain: 'A mirror reflecting the sun must still be blinding, even though the mirror only reflects 90%. If the sun had been clamped to 1, its reflection would be 0.9: dimmer than a white wall. Clamp once, at the end, with a tone mapping curve.' },

    { type: 'recap', items: [
      'The eye has three kinds of cones, so three numbers ([[rgb|RGB]]) describe a visible colour. Light mixes by adding.',
      'An image is one flat array; the pixel at (x, y) starts at index <code>(y · width + x) · 4</code>. Row 0 is the top.',
      'Shapes come from per-pixel tests: distance from a centre for a disc, <code>Math.floor(x / S)</code> for squares.',
      'Screens expect [[srgb|sRGB]] numbers, not light: stored 0.5 emits about 21% light, and 50% light is stored as 0.735.',
      'Compute and mix in linear light; decode inputs, encode the output once.',
      'Real light goes above 1 ([[hdr|HDR]]). Keep floats, apply exposure and [[tone mapping]] at the very end.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> so far everything was flat. To aim rays into a 3D world we need a way to talk about positions and directions in space: <b>vectors</b>. By the end of the next lesson your checkerboard will be lying on the ground in perspective, stretching to the horizon.</p>` },
  ],
});
}
