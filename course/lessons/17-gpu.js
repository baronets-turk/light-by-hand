{
Course.glossary({
  'glsl': 'OpenGL Shading Language: the C-like language GPU programs are written in for WebGL. Typed, with built-in vectors (<code>vec3</code>) and maths functions.',
  'fragment shader': 'The GPU program that runs once per pixel (per “fragment”) and outputs its colour. Every pixel runs the same code with a different <code>fragCoord</code>.',
  'uniform': 'A shader input that has the same value for every pixel during one draw, set from JavaScript: the time, the resolution, the mouse, the camera.',
  'swizzling': 'Picking and reordering vector components by name: <code>v.zyx</code>, <code>c.rgb</code>, <code>p.xy</code>. Free on the GPU.',
  'warp': 'A group of 32 (sometimes 64) GPU lanes that execute the same instruction at the same time on different pixels. AMD calls it a wavefront, Apple a SIMD-group.',
  'divergence': 'When lanes of one warp need different branches of an <code>if</code> or different loop counts. The warp runs every needed path one after another with some lanes idle, so it costs the sum of the paths.',
  'smoothstep': 'A built-in S-shaped ramp: 0 below <code>edge0</code>, 1 above <code>edge1</code>, a smooth curve in between. Used for soft, anti-aliased edges.',
  'lambert': 'Lambert’s cosine law: a matte surface receives light in proportion to cos θ = n · l, the cosine of the angle between its normal and the direction to the light.',
});

const pre = s => '<pre style="background:var(--code);padding:10px 12px;border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.5;margin:8px 0">' + s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</pre>';

const SPHERE_HELPERS = `const float INF = 1e30;

// Nearest t > 1e-4 where the ray o + t*d hits the sphere, or INF on a miss. d must have length 1.
float hitSphere(vec3 o, vec3 d, vec3 center, float radius) {
  vec3 oc = o - center;
  float b = dot(oc, d);
  float c = dot(oc, oc) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return INF;
  h = sqrt(h);
  float t = -b - h;
  if (t > 1e-4) return t;
  t = -b + h;
  return t > 1e-4 ? t : INF;
}

// Same as lesson 4's makeCamera + cameraRay, but fragCoord.y already grows upwards.
vec3 cameraRay(vec2 fragCoord, vec3 pos, vec3 lookAt, float fovDeg) {
  vec3 forward = normalize(lookAt - pos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  float tanHalf = tan(radians(fovDeg) * 0.5);
  vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
  return normalize(forward + tanHalf * (p.x * right + p.y * up));
}

vec3 sky(vec3 d) {
  return mix(vec3(0.9, 0.85, 0.8), vec3(0.25, 0.45, 0.85), clamp(d.y, 0.0, 1.0));
}`;

const SHADOW_PRELUDE = SPHERE_HELPERS + `

const vec3 SPHERE_C = vec3(0.0, 1.0, 0.0);
const vec3 SUN_DIR = vec3(-0.5302, 0.6893, 0.4935);   // normalize(vec3(-1.0, 1.3, 0.93)): towards the sun
const vec3 SUN_COL = vec3(1.0, 0.95, 0.88);

struct Hit { float t; vec3 p; vec3 n; int mat; };   // mat: 0 = floor, 1 = sphere

vec3 floorAlbedo(vec3 p) {
  float checker = mod(floor(p.x) + floor(p.z), 2.0);
  return mix(vec3(0.75), vec3(0.5), checker);
}`;

const SHADE_SOLUTION_BODY = `
  vec3 col = sky(d);
  if (t < INF) {
    vec3 p = o + t * d;
    vec3 n = (p - center) / 1.0;                   // unit normal: divide by the radius
    float diffuse = max(dot(n, sunDir), 0.0);       // Lambert: cos of the angle to the sun
    vec3 albedo = vec3(0.8, 0.3, 0.2);
    col = albedo * (diffuse * vec3(1.0, 0.95, 0.9) + 0.2 * sky(n));
  }
  fragColor = vec4(col, 1.0);
}`;

Course.lesson({
  id: 'gpu',
  num: 17,
  part: 'The GPU',
  title: 'The GPU: a million tiny painters',
  minutes: 60,
  summary: 'Why a graphics card is thousands of slow painters working at once, what a fragment shader is, and GLSL from a JavaScript programmer’s point of view. You end with a ray-traced sphere, a floor and a shadow running at 60 frames per second.',
  goals: [
    'explain why the [[gpu]] beats the CPU at rendering, and where it does not',
    'read and write [[glsl|GLSL]]: types, <code>vec3</code>, [[swizzling]], float literals, [[uniform|uniforms]]',
    'write a <code>mainImage</code> [[fragment shader]] that draws shapes from maths',
    'port your ray–sphere intersection, camera and [[lambert|Lambert]] shading to the GPU, with a floor and hard shadows',
  ],
  blocks: [
    { type: 'h', text: 'One fast worker or ten thousand slow ones' },
    { type: 'text', html: `<p>Your CPU path tracer from the last lessons computed every [[pixel]] one after another (or on a handful of cores). A 320 × 180 image with 64 samples per pixel took tens of seconds. The demo you built on your own, the one with the glass and gold spheres, renders a full-screen image with a <i>thousand</i> samples per pixel in a few seconds. Same physics. The difference is the chip.</p>
<p>A CPU core is a brilliant generalist: it does several billion steps per second and is full of tricks for running one long, unpredictable program fast (it guesses which way each <code>if</code> will go before it knows, and keeps recently used data close at hand). A [[gpu]] gives up all of that cleverness and spends the chip on <b>thousands of simple arithmetic lanes</b> instead. A lane is one small worker that can do the sums for one pixel at a time: one of the painters in this lesson's title. Each lane is slower than a CPU core, but rendering is the perfect job for them: two million pixels, all running the same function, none waiting for another.</p>` },
    { type: 'widget', title: 'Painting one image: CPU cores vs GPU lanes', caption: 'Each cell is a pixel. A CPU core finishes a pixel in 1 tick; a GPU lane is slower and needs 4 ticks, but there are hundreds of them. Change the counts and press Restart. Notice how the GPU paints in waves: a whole batch of pixels finishes at the same moment.', setup(el, api) {
      const COLS = 48, ROWS = 27, N = COLS * ROWS, CPU_COST = 1, GPU_COST = 4;
      const st = { cores: 1, lanes: 256, t: 0 };
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const img = [];
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const x = (i + 0.5) / COLS * 2 - 1, y = 1 - (j + 0.5) / ROWS * 2;
        const px = x * COLS / ROWS, py = y + 0.05;
        const r2 = px * px + py * py;
        let c;
        if (r2 < 0.42) { const z = Math.sqrt(0.42 - r2); const n = [px, py, z].map(v => v / Math.sqrt(0.42)); const l = Math.max(0, n[0] * -0.5 + n[1] * 0.6 + n[2] * 0.62); c = [0.95 * l + 0.08, 0.45 * l + 0.04, 0.2 * l + 0.05]; }
        else c = [0.25 + 0.3 * (1 - y) * 0.5, 0.4 + 0.2 * (1 - y) * 0.5, 0.8];
        img.push(c.map(v => Math.round(255 * Math.min(1, Math.pow(v, 0.8)))));
      }
      const doneAt = (lanes, cost) => Math.min(N, Math.floor(st.t / cost) * lanes);
      const total = (lanes, cost) => Math.ceil(N / lanes) * cost;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), line = api.css('--line');
        const gap = 18, pw = (W - gap * 3) / 2, cell = Math.min(pw / COLS, (H - 70) / ROWS);
        const gw = cell * COLS, gh = cell * ROWS;
        const panes = [
          { x: gap + (pw - gw) / 2, label: `CPU · ${st.cores} core${st.cores > 1 ? 's' : ''}`, lanes: st.cores, cost: CPU_COST },
          { x: gap * 2 + pw + (pw - gw) / 2, label: `GPU · ${st.lanes} lanes`, lanes: st.lanes, cost: GPU_COST },
        ];
        const top = 34;
        panes.forEach(p => {
          const done = doneAt(p.lanes, p.cost), busyEnd = Math.min(N, done + p.lanes);
          g.fillStyle = line; g.fillRect(p.x - 1, top - 1, gw + 2, gh + 2);
          for (let k = 0; k < N; k++) {
            const i = k % COLS, j = Math.floor(k / COLS);
            if (k < done) { const c = img[k]; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; }
            else if (k < busyEnd) g.fillStyle = ray;
            else continue;
            g.fillRect(p.x + i * cell, top + j * cell, Math.ceil(cell), Math.ceil(cell));
          }
          const tt = total(p.lanes, p.cost);
          api.text(g, p.label, p.x + gw / 2, 16, ink, 'center', 14, 600);
          api.text(g, done >= N ? `done in ${tt} ticks` : `${done} / ${N} pixels`, p.x + gw / 2, top + gh + 18, done >= N ? api.css('--ok') : mute, 'center');
        });
      }, { height: 300 });
      const ro = api.readout(el);
      const upd = () => {
        const a = total(st.cores, CPU_COST), b = total(st.lanes, GPU_COST);
        ro.innerHTML = `CPU: ⌈${N} / ${st.cores}⌉ × ${CPU_COST} = <b>${a}</b> ticks · GPU: ⌈${N} / ${st.lanes}⌉ × ${GPU_COST} = <b>${b}</b> ticks · GPU is <b>${(a / b).toFixed(1)}×</b> faster. A full-HD frame has 2,073,600 pixels.`;
      };
      const c = api.controls(el);
      c.slider({ label: 'CPU cores', min: 1, max: 16, step: 1, value: 1, format: v => String(v), onInput: v => { st.cores = v; st.t = 0; upd(); lp.start(); } });
      c.slider({ label: 'GPU lanes', min: 32, max: 1312, step: 32, value: 256, format: v => String(v), onInput: v => { st.lanes = v; st.t = 0; upd(); lp.start(); } });
      c.button({ label: 'Restart', primary: true, onClick: () => { st.t = 0; lp.start(); } });
      upd();
      const lp = api.loop(dt => {
        const end = Math.max(total(st.cores, CPU_COST), total(st.lanes, GPU_COST));
        st.t = reduce ? end : Math.min(end, st.t + dt * 140);
        f.redraw();
        if (st.t >= end) return false;
      });
    } },
    { type: 'math', formula: 'time ≈ ⌈ <span class="hl">N</span> / <span class="hb">lanes</span> ⌉ × <span class="hv">t₁</span>', legend: [
      ['N', 'number of pixels (or of independent jobs)'],
      ['lanes', 'how many pixels are computed at the same moment'],
      ['t₁', 'time to compute one pixel on one lane'],
      ['⌈ ⌉', 'round up: a half-full last wave still costs a full wave'],
    ], caption: 'The widget at its starting values: N = 1296 pixels. GPU: ⌈1296 / 256⌉ = ⌈5.06⌉ = 6 waves × 4 ticks = 24 ticks. CPU: ⌈1296 / 1⌉ × 1 = 1296 ticks, 54 times longer. A GPU lane has a bigger t₁ than a CPU core, but thousands of lanes win as long as N is huge and the jobs do not depend on each other. Rendering is exactly that.' },
    { type: 'callout', kind: 'nerd', title: 'Lanes move in lockstep', html: `<p>GPU lanes are not independent: they are grouped into [[warp|warps]] of 32 that execute <i>the same instruction</i> at the same time, each on its own pixel (this is called SIMT, “single instruction, multiple threads”). If half the pixels of a warp take the <code>if</code> branch and half the <code>else</code>, the warp runs both branches one after the other with half its lanes switched off. This is [[divergence]], and it is why a path tracer on the GPU likes paths of similar length. You will see it in the next lesson.</p>` },
    { type: 'quiz', q: 'Which job would a GPU <b>not</b> speed up much?', options: [
      { text: 'Computing the colour of 2 million pixels with the same function', why: 'This is the ideal GPU job: many independent pieces of identical work.' },
      { text: 'Blurring an image (each output pixel averages its neighbours)', why: 'Each output pixel only reads the input; all of them can run at once. GPUs are great at this.' },
      'Following a linked list where each step needs the result of the previous one',
      { text: 'Tracing 10,000 independent light paths', why: 'Independent paths run in parallel nicely; that is the whole next lesson.' },
    ], answer: 2, explain: 'A chain of dependent steps cannot be split between lanes: only one lane can work at a time, and a single GPU lane is slower than a CPU core. Parallel hardware needs parallel work.' },

    { type: 'h', text: 'A fragment shader is your render function' },
    { type: 'text', html: `<p>In lesson 0 you wrote <code>render((x, y) =&gt; [r, g, b])</code>: a function from pixel position to colour. On the GPU the same idea is called a [[fragment shader]]. In this course you write it in the style of the website Shadertoy:</p>
${pre(`void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  fragColor = vec4(uv.x, uv.y, 0.5, 1.0);
}`)}
<p><code>fragCoord</code> is the pixel position (the input), <code>fragColor</code> is the colour you write (the output: red, green, blue and alpha, the opacity from lesson 1, which you can leave at 1). Three words are new. <code>void</code> says the function returns nothing. <code>in</code> marks a parameter the function only reads. <code>out</code> marks a parameter the function fills in: whatever you assign to <code>fragColor</code> is what the caller gets back. The GPU calls <code>mainImage</code> once for every pixel, all of them at once. There is no loop over pixels anywhere in your code: <b>the loop is the hardware</b>.</p>
<p>Two details differ from your JavaScript <code>render</code>, and both cause classic bugs:</p>
<ul><li><code>fragCoord</code> is the pixel <i>centre</i>: the bottom-left pixel is (0.5, 0.5), not (0, 0).</li>
<li>The origin is the <b>bottom-left</b> corner and y grows <b>upwards</b>, as in maths. In the CPU lessons it was the other way round: y = 0 was the <b>top</b> row and y grew downwards. So <code>uv.y</code> is 0 at the bottom edge here, and a picture ported line by line from a CPU lesson comes out upside down.</li></ul>` },
    { type: 'widget', title: 'Where am I? fragCoord, uv and centred coordinates', caption: 'A tiny 16 × 9 “screen”. Drag over it to pick a pixel. The readout shows the three coordinate systems you will use in every shader. Switch the colouring to see each one as an image.', setup(el, api) {
      let RW = 16, RH = 9;
      const st = { i: 11, j: 6, mode: 'uv', div: 'h' };
      const pOf = (fx, fy) => st.div === 'h' ? [(2 * fx - RW) / RH, (2 * fy - RH) / RH] : [(2 * fx - RW) / RW, (2 * fy - RH) / RH];
      let geom = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
        const cell = Math.min((W - 60) / RW, (H - 50) / RH), gw = cell * RW, gh = cell * RH;
        const x0 = (W - gw) / 2, y0 = 14;
        geom = { x0, y0, cell };
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const fx = i + 0.5, fy = j + 0.5, u = fx / RW, v = fy / RH;
          const [px, py] = pOf(fx, fy), xMax = st.div === 'h' ? RW / RH : 1;
          let c;
          if (st.mode === 'uv') c = [u, v, 0.5];
          else if (st.mode === 'p') c = [0.5 + 0.5 * px / xMax, 0.5 + 0.5 * py, 0.5];
          else { const d = Math.hypot(px, py); c = d < 0.7 ? [1, 0.5, 0.1] : [0.05, 0.07, 0.15]; }
          g.fillStyle = `rgb(${c.map(v => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2))).join(',')})`;
          g.fillRect(x0 + i * cell, y0 + (RH - 1 - j) * cell, cell - 1, cell - 1);
        }
        api.line(g, [x0 + gw / 2, y0], [x0 + gw / 2, y0 + gh], 'rgba(255,255,255,.5)', 1, [4, 4]);
        api.line(g, [x0, y0 + gh / 2], [x0 + gw, y0 + gh / 2], 'rgba(255,255,255,.5)', 1, [4, 4]);
        const cx = x0 + (st.i + 0.5) * cell, cy = y0 + (RH - 1 - st.j + 0.5) * cell;
        g.strokeStyle = ray; g.lineWidth = 3; g.strokeRect(x0 + st.i * cell, y0 + (RH - 1 - st.j) * cell, cell - 1, cell - 1);
        api.circle(g, [cx, cy], 3, null, ray);
        api.circle(g, [x0, y0 + gh], 5, null, nrm);
        api.text(g, '(0, 0)', x0 - 4, y0 + gh + 14, nrm, 'center', 12, 600);
        api.text(g, `(${RW}, ${RH})`, x0 + gw + 4, y0 - 2, mute, 'center', 12);
        api.text(g, 'x →', x0 + gw - 10, y0 + gh + 14, mute, 'right', 12);
        api.text(g, '↑ y', x0 - 22, y0 + 10, mute, 'center', 12);
        api.text(g, 'p = (0, 0)', x0 + gw / 2 + 4, y0 + gh / 2 - 10, ink, 'left', 11);
      }, { height: 300 });
      const pick = (x, y) => { if (!geom) return; const i = Math.floor((x - geom.x0) / geom.cell), jr = Math.floor((y - geom.y0) / geom.cell); if (i >= 0 && i < RW && jr >= 0 && jr < RH) { st.i = i; st.j = RH - 1 - jr; upd(); f.redraw(); } };
      api.drag(f, () => [], { onEmpty: pick });
      f.canvas.addEventListener('pointermove', e => { if (!(e.buttons & 1)) return; const r = f.canvas.getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top); });
      const c = api.controls(el);
      c.select({ label: 'Colour by', options: [['uv', 'uv = fragCoord / iResolution.xy'], ['p', 'p = centred coordinates'], ['disc', 'length(p) < 0.7 (a disc)']], value: 'uv', onChange: v => { st.mode = v; f.redraw(); } });
      c.select({ label: 'screen', options: [['16x9', '16 × 9 (wide)'], ['9x9', '9 × 9 (square)'], ['24x9', '24 × 9 (very wide)']], value: '16x9', onChange: v => { [RW, RH] = v.split('x').map(Number); st.i = Math.min(st.i, RW - 1); st.j = Math.min(st.j, RH - 1); upd(); f.redraw(); } });
      c.select({ label: 'p divides by', options: [['h', 'the height for both (correct)'], ['own', 'width for x, height for y (squashed)']], value: 'h', onChange: v => { st.div = v; upd(); f.redraw(); } });
      const ro = api.readout(el);
      const upd = () => {
        const fx = st.i + 0.5, fy = st.j + 0.5, p = pOf(fx, fy);
        const how = st.div === 'h' ? `(2·fragCoord − res) / res.y = ((${2 * fx} − ${RW}) / ${RH}, (${2 * fy} − ${RH}) / ${RH})` : `((${2 * fx} − ${RW}) / ${RW}, (${2 * fy} − ${RH}) / ${RH})`;
        ro.innerHTML = `fragCoord = (<b>${fx.toFixed(1)}</b>, <b>${fy.toFixed(1)}</b>) · uv = fragCoord / (${RW}, ${RH}) = (${(fx / RW).toFixed(3)}, ${(fy / RH).toFixed(3)})<br>p = ${how} = (<b>${p[0].toFixed(3)}</b>, <b>${p[1].toFixed(3)}</b>) · length(p) = ${Math.hypot(p[0], p[1]).toFixed(3)} · x runs from ${(-(st.div === 'h' ? RW / RH : 1) + 1 / (st.div === 'h' ? RH : RW)).toFixed(2)} to ${((st.div === 'h' ? RW / RH : 1) - 1 / (st.div === 'h' ? RH : RW)).toFixed(2)}`;
      };
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Colour by "length(p) &lt; 0.7" and switch "p divides by" to the squashed version: on the wide screen the disc stretches into a wide ellipse, because one unit of x now covers more pixels than one unit of y. On the square screen both versions agree. Dividing both coordinates by the height keeps one unit the same size in x and y.</p>' },
    { type: 'math', formula: 'uv = fragCoord / iResolution.xy\n<span class="hl">p</span>  = (2 · fragCoord − iResolution.xy) / iResolution.y', legend: [
      ['fragCoord', 'pixel centre in pixels, origin bottom-left: (0.5, 0.5) … (W − 0.5, H − 0.5)'],
      ['iResolution', 'image size in pixels (a [[uniform]]; .xy is width and height)'],
      ['uv', '0..1 across the image in both directions; handy for gradients and texture lookups'],
      ['p', 'centred coordinates: (0, 0) in the middle, y from −1 (bottom) to +1 (top), x scaled by the same unit so circles stay round'],
    ], caption: 'Dividing both components of p by the <i>height</i> keeps one unit equal in x and y. Dividing x by the width instead would squash circles into ellipses on a wide screen.' },
    { type: 'text', html: `<p>Where do <code>iResolution</code> and <code>iTime</code> come from? They are [[uniform|uniforms]]: values the JavaScript side sets once per frame, the same for every pixel. Before your code, the course engine quietly adds a header, and after it a real <code>main()</code> that calls yours:</p>
${pre(`#version 300 es
precision highp float;
uniform vec3 iResolution;   // width, height, 1
uniform float iTime;        // seconds since Run
uniform int iFrame;         // frame (or sample) number: 0, 1, 2, ...
uniform vec4 iMouse;        // xy = drag position in pixels, zw = where the drag started
#define PI 3.14159265359
float random();             // a fresh random number in [0, 1) on every call
// ... your code ...
void main() { mainImage(colour, gl_FragCoord.xy); /* then accumulate or show */ }`)}` },

    { type: 'h', text: 'GLSL for a JavaScript programmer' },
    { type: 'text', html: `<p>[[glsl|GLSL]] looks like C. If you know JavaScript, almost everything carries over except the types: GLSL is strictly typed, and the GPU wants to know exactly what each number is so it can pack the work into its lanes.</p>` },
    { type: 'table', head: ['', 'JavaScript (this course)', 'GLSL'], rows: [
      ['Numbers', '<code>let x = 1;</code> (all numbers are doubles)', '<code>float x = 1.0;</code> · <code>int i = 1;</code> · <code>uint u = 1u;</code>: three different types'],
      ['Float literal', '<code>1</code> and <code>1.0</code> are the same', '<code>1</code> is an int. <code>float x = 1;</code> is a <b>compile error</b>. Write <code>1.0</code>'],
      ['Mixing types', '<code>2 * 0.5</code> just works', '<code>2 * 0.5</code> is an error (int × float). Write <code>2.0 * 0.5</code> or <code>float(i) * 0.5</code>'],
      ['Variables', '<code>let</code> / <code>const</code>, any value', 'the type comes first and never changes: <code>float t = 3.0;</code> · <code>const float INF = 1e30;</code>'],
      ['Vectors', '<code>[x, y, z]</code> arrays + <code>add</code>, <code>mul</code>, <code>dot</code>', '<code>vec2</code>, <code>vec3</code>, <code>vec4</code> types. <code>vec3 v = vec3(x, y, z);</code> with real operators: <code>a + b</code>, <code>2.0 * v</code>, <code>a * b</code> (per component)'],
      ['Building vectors', '<code>[0.5, 0.5, 0.5]</code>, <code>[...v, 1]</code>', '<code>vec3(0.5)</code> repeats one number: (0.5, 0.5, 0.5). <code>vec4(v, 1.0)</code> glues a <code>vec3</code> and a number into a <code>vec4</code>'],
      ['Components', '<code>v[0]</code>, <code>v[1]</code>, <code>v[2]</code>', '<code>v.x v.y v.z</code> or <code>v.r v.g v.b</code>, and [[swizzling]]: <code>v.zyx</code>, <code>c.rgb</code>, <code>p.xy</code>'],
      ['Functions', '<code>function f(a, b) {…}</code>', '<code>float f(vec3 a, float b) {…}</code>; must be defined above its first use'],
      ['Outputs', 'return an array or object', 'one return value, plus <code>out</code> / <code>inout</code> parameters for more'],
      ['Objects', '<code>{ t, p, n, obj }</code>', 'a <code>struct</code>, a fixed list of typed fields: <code>struct Hit { float t; vec3 p; vec3 n; int mat; };</code> then <code>Hit h; h.t = 1.0;</code>'],
      ['Recursion', 'allowed', '<b>forbidden</b>. A function may not call itself, even indirectly. Use a loop'],
      ['Arrays', 'grow and shrink freely', 'fixed size known at compile time: <code>vec3 a[4];</code>'],
      ['Maths', '<code>Math.sqrt</code>, <code>clamp</code>, <code>mix</code>…', 'built in and fast, with no <code>Math.</code> prefix: <code>sqrt</code>, <code>pow</code>, <code>abs</code>, <code>floor</code>, <code>sin</code>, <code>cos</code>, <code>clamp</code>, <code>mix</code>, <code>smoothstep</code>, <code>length</code>, <code>dot</code>, <code>cross</code>, <code>normalize</code>, <code>reflect</code>, <code>refract</code>'],
      ['Printing', '<code>log(x)</code>', 'none. You debug by <b>outputting values as colours</b>'],
    ], caption: 'The two errors every beginner hits in the first hour: writing <code>1</code> where a float is needed, and multiplying an int by a float.' },
    { type: 'widget', title: 'The swizzle machine', caption: 'Set a vector with the sliders, pick a swizzle, and see what comes out. The swatches show the vectors as colours (x = red, y = green, z = blue). Swizzles cost nothing on the GPU: they only choose which components to read.', setup(el, api) {
      const st = { v: [0.9, 0.5, 0.1], mask: 'zyx' };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute');
        const idx = { x: 0, y: 1, z: 2, r: 0, g: 1, b: 2 };
        const out = st.mask.split('').map(ch => st.v[idx[ch]]);
        const sw = (c, x, y, s) => { const cc = [c[0], c[1] !== undefined ? c[1] : c[0], c[2] !== undefined ? c[2] : 0]; g.fillStyle = `rgb(${cc.map(v => Math.round(255 * Math.pow(v, 1 / 2.2))).join(',')})`; g.fillRect(x, y, s, s); g.strokeStyle = api.css('--line'); g.lineWidth = 1; g.strokeRect(x, y, s, s); };
        const s = Math.min(90, H * 0.4), y = H * 0.3;
        sw(st.v, W * 0.18 - s / 2, y, s);
        api.text(g, `v = vec3(${st.v.map(x => x.toFixed(2)).join(', ')})`, W * 0.18, y + s + 20, ink, 'center', 13, 600);
        const names = ['x', 'y', 'z'];
        st.mask.split('').forEach((ch, k) => {
          const from = [W * 0.18 - s / 2 + (idx[ch] + 0.5) * s / 3, y - 10];
          const to = [W * 0.72 - s / 2 + (k + 0.5) * s / Math.max(3, st.mask.length), y - 10];
          g.strokeStyle = ['#e5484d', '#30a46c', '#3e63dd'][idx[ch]]; g.lineWidth = 2;
          g.beginPath(); g.moveTo(from[0], from[1]); g.bezierCurveTo(from[0], 6, to[0], 6, to[0], to[1]); g.stroke();
          api.text(g, names[idx[ch]], from[0], y - 4, mute, 'center', 11);
        });
        api.arrow(g, [W * 0.33, y + s / 2], [W * 0.55, y + s / 2], mute, 2);
        api.text(g, '.' + st.mask, W * 0.44, y + s / 2 - 14, api.css('--vio'), 'center', 16, 700);
        sw(out, W * 0.72 - s / 2, y, s);
        const ty = out.length === 1 ? 'float' : out.length === 2 ? 'vec2' : out.length === 3 ? 'vec3' : 'vec4';
        api.text(g, `v.${st.mask} = ${ty}(${out.map(x => x.toFixed(2)).join(', ')})`, W * 0.72, y + s + 20, ink, 'center', 13, 600);
        if (out.length !== 3) api.text(g, out.length < 3 ? '(swatch fills missing channels for display only)' : '', W * 0.72, y + s + 40, mute, 'center', 11);
      }, { height: 230 });
      const c = api.controls(el);
      ['x', 'y', 'z'].forEach((n, i) => c.slider({ label: `v.${n}`, min: 0, max: 1, step: 0.01, value: st.v[i], onInput: v => { st.v[i] = v; f.redraw(); } }));
      c.select({ label: 'Swizzle', options: ['zyx', 'xyz', 'xxx', 'yzx', 'xy', 'zz', 'x', 'bgr', 'rrg', 'xyzx'].map(m => [m, '.' + m]), value: 'zyx', onChange: v => { st.mask = v; f.redraw(); } });
    } },
    { type: 'callout', kind: 'warn', title: 'Swizzle rules', html: `<p>You can read any combination (<code>v.xxy</code>), but the letters must come from one set: <code>v.xg</code> mixes position names and colour names and does not compile. When you <i>write</i> through a swizzle, each component may appear only once: <code>v.xy = vec2(1.0)</code> is fine, <code>v.xx = …</code> is an error.</p>` },
    { type: 'code', id: 'gradient', lang: 'glsl', title: 'Hello, GPU: a gradient', canvas: [480, 270],
      task: `<p>Make the red channel grow from 0 on the left to 1 on the right, green from 0 at the <b>bottom</b> to 1 at the top, and blue go the opposite way to red (1 on the left, 0 on the right).</p>
<p>Compute <code>uv</code> by dividing <code>fragCoord</code> by <code>iResolution.xy</code>, then build the colour. Try to write the colour in one line with a swizzle: <code>vec4(uv, …, 1.0)</code> works because a <code>vec2</code> can fill two slots of a <code>vec4</code>.</p>`,
      starter: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // fragCoord is the pixel centre in pixels, (0.5, 0.5) is bottom-left.
  vec2 uv = vec2(0.0);   // TODO: divide fragCoord by the image size, iResolution.xy

  // TODO: red = uv.x, green = uv.y, blue = 1 - uv.x
  fragColor = vec4(0.0, 0.0, 0.5, 1.0);
}`,
      solution: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;          // 0..1 in both directions
  fragColor = vec4(uv, 1.0 - uv.x, 1.0);          // (r, g) = uv, b = 1 - u, alpha = 1
}`,
      hints: ['<code>vec2 uv = fragCoord / iResolution.xy;</code> divides each component separately.', 'Blue is <code>1.0 - uv.x</code>. Note the <code>1.0</code>: <code>1 - uv.x</code> is an int minus a float and does not compile.', '<code>fragColor = vec4(uv, 1.0 - uv.x, 1.0);</code>'],
      slots: [
        { find: `  vec2 uv = vec2(0.0);   // TODO: divide fragCoord by the image size, iResolution.xy`, options: ['vec2 uv = fragCoord / iResolution.xy;', 'vec2 uv = fragCoord / iResolution.y;', 'vec2 uv = iResolution.xy / fragCoord;', 'vec2 uv = fragCoord / iResolution.yx;'] },
        { find: `  // TODO: red = uv.x, green = uv.y, blue = 1 - uv.x
  fragColor = vec4(0.0, 0.0, 0.5, 1.0);`, options: ['fragColor = vec4(uv, 1.0 - uv.x, 1.0);', 'fragColor = vec4(uv.yx, 1.0 - uv.x, 1.0);', 'fragColor = vec4(uv, 1.0 - uv.y, 1.0);', 'fragColor = vec4(uv, 1 - uv.x, 1.0);'] },
      ],
      probes: [
        { at: [0.1, 0.1], rgb: [0.1, 0.1, 0.9], tol: 0.05, msg: 'bottom-left area is (0.1, 0.1, 0.9): little red, little green, lots of blue' },
        { at: [0.9, 0.2], rgb: [0.9, 0.2, 0.1], tol: 0.05, msg: 'bottom-right area is mostly red' },
        { at: [0.5, 0.9], rgb: [0.5, 0.9, 0.5], tol: 0.05, msg: 'top-middle is bright green' },
      ] },

    { type: 'h', text: 'Shapes from distances' },
    { type: 'text', html: `<p>A shader cannot “draw a circle” the way a canvas API does. It can only answer, for one pixel, “what colour am I?”. So a shape is a <b>test</b>: a pixel belongs to a disc of radius r if its distance from the centre is less than r. In centred coordinates that is <code>length(p) &lt; r</code>.</p>
<p>A hard test gives a jagged edge, because each pixel is either fully in or fully out. The fix is to make the edge a short ramp, one pixel to each side of the true edge, with [[smoothstep]]. One pixel in <code>p</code> units is <code>2.0 / iResolution.y</code> (p spans 2 units over the image height).</p>` },
    { type: 'widget', title: 'Hard edge vs smoothstep edge', caption: 'Top: the ramp that decides “how much inside” as a function of distance. Bottom: a low-resolution disc rendered with it, magnified so you can see the pixels. Drag the width to 0 to get a hard step and its staircase. The distance slider moves the probe along the ramp.', setup(el, api) {
      const st = { w: 1.0, r: 0.62, d: 0.6 };
      const RW = 64, RH = 36;
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const oc = off.getContext('2d'), id = oc.createImageData(RW, RH);
      const ss = (a, b, x) => { if (b <= a) return x < a ? 0 : 1; const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
      const renderDisc = () => {
        const w = st.w * 2 / RH;
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const px = (2 * (i + 0.5) - RW) / RH, py = (2 * (j + 0.5) - RH) / RH;
          const inside = 1 - ss(st.r - w, st.r + w, Math.hypot(px, py));
          const c = [0.05 + 0.95 * inside, 0.07 + 0.43 * inside, 0.15 - 0.05 * inside];
          const k = ((RH - 1 - j) * RW + i) * 4;
          for (let q = 0; q < 3; q++) id.data[k + q] = Math.round(255 * Math.pow(c[q], 1 / 2.2));
          id.data[k + 3] = 255;
        }
        oc.putImageData(id, 0, 0);
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray');
        const ph = H * 0.36, pl = 40, pr = W - 20, pt = 14;
        const X = d => pl + (d - 0.3) / 0.64 * (pr - pl), Y = v => pt + ph - v * ph;
        api.line(g, [pl, Y(0)], [pr, Y(0)], mute, 1); api.line(g, [pl, Y(1)], [pr, Y(1)], api.css('--line'), 1);
        const w = st.w * 2 / RH;
        g.strokeStyle = ray; g.lineWidth = 2.5; g.beginPath();
        for (let k = 0; k <= 200; k++) { const d = 0.3 + 0.64 * k / 200; const v = 1 - ss(st.r - w, st.r + w, d); k ? g.lineTo(X(d), Y(v)) : g.moveTo(X(d), Y(v)); }
        g.stroke();
        api.line(g, [X(st.r), pt], [X(st.r), pt + ph], api.css('--nrm'), 1.5, [4, 4]);
        api.text(g, 'r', X(st.r) + 8, pt + 6, api.css('--nrm'), 'left', 12, 600);
        if (st.d >= 0.3 && st.d <= 0.94) { api.line(g, [X(st.d), pt], [X(st.d), pt + ph], api.css('--vio'), 1, [2, 3]); api.circle(g, [X(st.d), Y(1 - ss(st.r - w, st.r + w, st.d))], 5, null, api.css('--vio')); }
        api.text(g, 'inside', pl - 6, Y(1), mute, 'right', 11); api.text(g, '0', pl - 6, Y(0), mute, 'right', 11);
        api.text(g, 'distance from centre, length(p) →', pr, pt + ph + 14, mute, 'right', 11);
        const bh = H - ph - 66, bw = bh * RW / RH, bx = (W - bw) / 2, by = ph + 42;
        g.imageSmoothingEnabled = false;
        g.drawImage(off, bx, by, bw, bh);
        api.text(g, `${RW} × ${RH} pixels, magnified`, bx + bw / 2, H - 8, mute, 'center', 11);
      }, { height: 380 });
      const ro = api.readout(el);
      const upd = () => {
        const w = st.w * 2 / RH, e0 = st.r - w, e1 = st.r + w;
        let s;
        if (e1 <= e0) s = `w = 0: a hard test. d = ${st.d.toFixed(3)} ${st.d < st.r ? '&lt;' : '≥'} r = ${st.r.toFixed(2)} → inside = <b>${st.d < st.r ? 1 : 0}</b>`;
        else {
          const t = Math.min(1, Math.max(0, (st.d - e0) / (e1 - e0))), sm = t * t * (3 - 2 * t);
          s = `ramp from e₀ = r − w = ${e0.toFixed(3)} to e₁ = r + w = ${e1.toFixed(3)} (w = ${st.w.toFixed(1)} px = ${w.toFixed(3)} in p units)<br>d = ${st.d.toFixed(3)} → s = clamp((d − e₀) / (e₁ − e₀)) = <b>${t.toFixed(3)}</b> → smoothstep = s²·(3 − 2s) = <b>${sm.toFixed(3)}</b> → inside = 1 − smoothstep = <b>${(1 - sm).toFixed(3)}</b>`;
        }
        ro.innerHTML = s;
      };
      const redo = () => { renderDisc(); f.redraw(); upd(); };
      const c = api.controls(el);
      c.slider({ label: 'edge half-width w (pixels)', min: 0, max: 4, step: 0.1, value: st.w, format: v => v.toFixed(1), onInput: v => { st.w = v; redo(); } });
      c.slider({ label: 'radius r', min: 0.2, max: 0.9, step: 0.01, value: st.r, onInput: v => { st.r = v; redo(); } });
      c.slider({ label: 'distance d = length(p)', min: 0.3, max: 0.94, step: 0.002, value: st.d, format: v => v.toFixed(3), onInput: v => { st.d = v; f.redraw(); upd(); } });
      renderDisc(); upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Set w to 1 pixel and slide the distance slowly through r: inside falls from 1 to 0 over about two pixels, through 0.5 exactly at r. Then set w = 0: inside jumps from 1 to 0 at r, and the magnified disc gets a staircase edge.</p>' },
    { type: 'math', formula: 'smoothstep(e₀, e₁, x) = s² · (3 − 2s),   s = clamp((x − e₀) / (e₁ − e₀), 0, 1)\ninside = 1 − smoothstep(<span class="hl">r − w</span>, <span class="hl">r + w</span>, length(p))', legend: [
      ['e₀, e₁', 'where the ramp starts (output 0) and ends (output 1)'],
      ['s', 'how far x is along the ramp, clamped to 0..1'],
      ['s² (3 − 2s)', 'a cubic with zero slope at both ends, so the edge has no visible kink'],
      ['r', 'disc radius'],
      ['w', 'half the edge width; about one pixel, 2 / iResolution.y'],
    ] },
    { type: 'code', id: 'disc', lang: 'glsl', title: 'An anti-aliased disc', canvas: [480, 270],
      task: `<p>Draw an orange disc of radius 0.5 in the middle of the image on a dark blue background, with a soft edge about one pixel wide.</p>
<p>Compute the distance <code>d = length(p)</code>, then <code>inside = 1.0 - smoothstep(r - px, r + px, d)</code> where <code>px = 2.0 / iResolution.y</code> is one pixel in <code>p</code> units. <code>mix(background, disc, inside)</code> then blends the two colours.</p>`,
      starter: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  // centred coordinates: (0, 0) in the middle, y from -1 (bottom) to +1 (top)
  vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;

  vec3 background = vec3(0.05, 0.07, 0.15);
  vec3 disc = vec3(1.0, 0.5, 0.1);
  float r = 0.5;

  // TODO 1: d = distance from p to the centre
  // TODO 2: inside = 1.0 in the disc, 0.0 outside, a smooth ramp ~1 pixel wide at the edge
  float inside = 0.0;

  fragColor = vec4(mix(background, disc, inside), 1.0);
}`,
      solution: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;

  vec3 background = vec3(0.05, 0.07, 0.15);
  vec3 disc = vec3(1.0, 0.5, 0.1);
  float r = 0.5;

  float d = length(p);                            // distance from the centre
  float px = 2.0 / iResolution.y;                 // one pixel in p units
  float inside = 1.0 - smoothstep(r - px, r + px, d);

  fragColor = vec4(mix(background, disc, inside), 1.0);
}`,
      hints: ['<code>float d = length(p);</code> is the distance from (0, 0).', '<code>smoothstep(a, b, d)</code> goes from 0 to 1 as d goes from a to b. You want the opposite (1 inside), so use <code>1.0 - smoothstep(...)</code>.', '<code>float px = 2.0 / iResolution.y; float inside = 1.0 - smoothstep(r - px, r + px, d);</code>'],
      slots: [
        { find: `  // TODO 1: d = distance from p to the centre
  // TODO 2: inside = 1.0 in the disc, 0.0 outside, a smooth ramp ~1 pixel wide at the edge
  float inside = 0.0;`, options: [
          'float d = length(p);\nfloat px = 2.0 / iResolution.y;\nfloat inside = 1.0 - smoothstep(r - px, r + px, d);',
          'float d = length(p);\nfloat px = 2.0 / iResolution.y;\nfloat inside = smoothstep(r - px, r + px, d);',
          'float d = length(p) - r;\nfloat px = 2.0 / iResolution.y;\nfloat inside = 1.0 - smoothstep(r - px, r + px, d);',
          'float d = length(p);\nfloat px = 1.0;\nfloat inside = 1.0 - smoothstep(r - px, r + px, d);',
        ] },
      ],
      probes: [
        { at: [0.5, 0.5], rgb: [1.0, 0.5, 0.1], tol: 0.05, msg: 'the centre is orange' },
        { at: [0.6, 0.5], rgb: [1.0, 0.5, 0.1], tol: 0.05, msg: 'a point inside, right of centre, is orange' },
        { at: [0.75, 0.5], rgb: [0.05, 0.07, 0.15], tol: 0.05, msg: 'a point outside the radius is background' },
        { at: [0.5, 0.95], rgb: [0.05, 0.07, 0.15], tol: 0.05, msg: 'the top edge is background' },
      ] },
    { type: 'callout', kind: 'try', title: 'Play with it', html: `<p>Replace <code>length(p)</code> with <code>max(abs(p.x), abs(p.y))</code>: you get a square. With <code>abs(p.x) + abs(p.y)</code> a diamond. Add <code>0.05 * sin(atan(p.y, p.x) * 8.0)</code> to <code>r</code> for a flower (<code>atan(p.y, p.x)</code> is the angle of <code>p</code> around the centre, like <code>Math.atan2</code>). Every shape is just a distance function; this idea grows into “signed distance fields”, a whole art form on Shadertoy.</p>` },
    { type: 'quiz', q: 'You write <code>float x = 1 / 2;</code> in GLSL. What happens?', options: [
      { text: 'x is 0.5', why: 'That is what JavaScript would do, but GLSL is typed.' },
      { text: 'x is 0, because 1 / 2 is integer division', why: 'Integer division would give 0, but GLSL ES does not even let you store an int in a float without a conversion.' },
      'It does not compile: 1 / 2 is an int and GLSL ES never converts int to float implicitly',
    ], answer: 2, explain: '<code>1 / 2</code> is an int expression (value 0), and assigning it to a <code>float</code> is a type error in GLSL ES 3.00. Write <code>1.0 / 2.0</code>, or <code>float(i) / 2.0</code> when you start from an int variable.' },

    { type: 'h', text: 'Ray tracing in a shader' },
    { type: 'text', html: `<p>Now the real thing. Everything you wrote on the CPU in lessons 4 to 7 fits in a few dozen lines of GLSL: a camera that turns a pixel into a [[ray]], a ray–sphere test, a normal, and Lambert’s cosine law. The structure is identical; only the syntax changes.</p>` },
    { type: 'steps', title: 'From pixel to colour, the GPU way', items: [
      { title: 'Camera ray', html: `<p>Same construction as lesson 4: forward, right and up vectors from the camera position and the point it looks at, then a direction through the pixel. Because <code>fragCoord.y</code> already grows upwards, there is no minus sign on y.</p>${pre(`vec3 forward = normalize(lookAt - pos);
vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
vec3 up = cross(right, forward);
vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
vec3 d = normalize(forward + tanHalf * (p.x * right + p.y * up));`)}` },
      { title: 'Ray–sphere', html: `<p>Lesson 5’s quadratic, simplified because <code>d</code> has length 1: with <code>oc = o − center</code>, the hits are at <code>t = −b ± √(b² − c)</code> where <code>b = oc·d</code> and <code>c = oc·oc − r²</code>. Negative <code>b² − c</code> means a miss. Take the nearer root if it is in front of the ray, otherwise the farther one.</p>` },
      { title: 'Normal', html: `<p>On a sphere the normal at hit point <code>p</code> points from the centre through <code>p</code>: <code>n = (p − center) / radius</code>. Dividing by the radius already makes it unit length, no <code>normalize</code> needed.</p>` },
      { title: 'Shading', html: `<p>[[lambert|Lambert]]: received light ∝ <code>max(dot(n, sunDir), 0.0)</code>. Multiply by the surface colour (albedo) and the sun colour. Add a small “ambient” term so the side facing away from the sun is not pitch black; it stands in for sky light until the next lesson computes that properly.</p>` },
      { title: 'Output', html: `<p>Write the colour in [[linear rgb]]. In these exercises the engine applies the sRGB encoding from lesson 1 after your shader (<code>display: srgb</code>), so do not add a gamma yourself.</p>` },
    ] },
    { type: 'math', formula: 'h = b² − c,   b = (o − C) · d,   c = |o − C|² − r²\nt = −b − √h   (or −b + √h if the first is behind the ray)\ncolour = albedo · ( <span class="hl">max(n · l, 0)</span> · sun + 0.2 · sky(n) )', legend: [
      ['o, d', 'ray origin and unit direction'],
      ['C, r', 'sphere centre and radius'],
      ['h', 'the discriminant; negative means the ray misses'],
      ['n', 'unit surface normal at the hit point'],
      ['l', 'unit direction from the surface towards the sun'],
      ['sky(n)', 'the sky colour in the direction of the normal, a cheap ambient term'],
    ] },
    { type: 'callout', kind: 'warn', title: 'There is no Infinity in GLSL', html: `<p>JavaScript’s <code>hitSphere</code> returned <code>Infinity</code> on a miss. GLSL ES has no infinity literal (and <code>1.0 / 0.0</code> is not guaranteed to give one), so we use a big constant: <code>const float INF = 1e30;</code>. A hit is then simply <code>t &lt; INF</code>, and “keep the nearest hit” stays <code>if (t &lt; best)</code>.</p>` },
    { type: 'callout', kind: 'tip', title: 'Debug by colour', html: `<p>No <code>log()</code> on the GPU. When something looks wrong in the next exercise, output the value you doubt as a colour: <code>fragColor = vec4(n * 0.5 + 0.5, 1.0)</code> shows normals (a sphere becomes a smooth rainbow ball), <code>vec4(vec3(t / 10.0), 1.0)</code> shows distance. If you see a single flat colour, the value is constant or the branch never runs. Your demo has exactly this as its “Surface normals” view.</p>` },
    { type: 'code', id: 'sphere', lang: 'glsl', title: 'A ray-traced sphere on the GPU', canvas: [480, 270], display: 'srgb',
      task: `<p>Port your ray–sphere intersection to GLSL and shade the sphere with Lambert’s law.</p>
<ol><li>Complete <code>hitSphere(o, d, center, radius)</code>: return the nearest <code>t &gt; 1e-4</code>, or <code>INF</code> on a miss.</li>
<li>In <code>mainImage</code>, compute the normal <code>n</code> at the hit point and <code>diffuse = max(dot(n, sunDir), 0.0)</code>.</li></ol>
<p>The camera and the shading formula are already written. The checks look at the lit centre of the sphere, its dark lower-left side, and the sky.</p>`,
      starter: `const float INF = 1e30;

// Nearest t > 1e-4 where the ray o + t*d hits the sphere, or INF on a miss. d has length 1.
float hitSphere(vec3 o, vec3 d, vec3 center, float radius) {
  // TODO: oc = o - center, b = dot(oc, d), c = dot(oc, oc) - radius * radius, h = b * b - c
  //       miss if h < 0; else try t = -b - sqrt(h), then t = -b + sqrt(h)
  return INF;
}

vec3 cameraRay(vec2 fragCoord, vec3 pos, vec3 lookAt, float fovDeg) {
  vec3 forward = normalize(lookAt - pos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  float tanHalf = tan(radians(fovDeg) * 0.5);
  vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
  return normalize(forward + tanHalf * (p.x * right + p.y * up));
}

vec3 sky(vec3 d) {
  return mix(vec3(0.9, 0.85, 0.8), vec3(0.25, 0.45, 0.85), clamp(d.y, 0.0, 1.0));
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.0, 4.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 1.0, 0.0), 45.0);
  vec3 center = vec3(0.0, 1.0, 0.0);
  vec3 sunDir = normalize(vec3(1.0, 1.0, 1.0));
  float t = hitSphere(o, d, center, 1.0);

  vec3 col = sky(d);
  if (t < INF) {
    vec3 p = o + t * d;
    vec3 n = vec3(0.0, 0.0, 1.0);   // TODO: the real normal
    float diffuse = 1.0;            // TODO: Lambert
    vec3 albedo = vec3(0.8, 0.3, 0.2);
    col = albedo * (diffuse * vec3(1.0, 0.95, 0.9) + 0.2 * sky(n));
  }
  fragColor = vec4(col, 1.0);
}`,
      solution: SPHERE_HELPERS + `

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.0, 4.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 1.0, 0.0), 45.0);
  vec3 center = vec3(0.0, 1.0, 0.0);
  vec3 sunDir = normalize(vec3(1.0, 1.0, 1.0));
  float t = hitSphere(o, d, center, 1.0);
` + SHADE_SOLUTION_BODY,
      hints: ['The body of <code>hitSphere</code> is lesson 5 line by line: <code>vec3 oc = o - center; float b = dot(oc, d); float c = dot(oc, oc) - radius * radius; float h = b * b - c;</code>', 'Then <code>if (h &lt; 0.0) return INF; h = sqrt(h); float t = -b - h; if (t &gt; 1e-4) return t; t = -b + h; return t &gt; 1e-4 ? t : INF;</code>', 'Normal: <code>vec3 n = (p - center) / 1.0;</code> (radius 1). Lambert: <code>float diffuse = max(dot(n, sunDir), 0.0);</code>'],
      slots: [
        { find: `  // TODO: oc = o - center, b = dot(oc, d), c = dot(oc, oc) - radius * radius, h = b * b - c
  //       miss if h < 0; else try t = -b - sqrt(h), then t = -b + sqrt(h)
  return INF;`, options: [
          'vec3 oc = o - center;\nfloat b = dot(oc, d);\nfloat c = dot(oc, oc) - radius * radius;\nfloat h = b * b - c;\nif (h < 0.0) return INF;\nh = sqrt(h);\nfloat t = -b - h;\nif (t > 1e-4) return t;\nt = -b + h;\nreturn t > 1e-4 ? t : INF;',
          'vec3 oc = center - o;\nfloat b = dot(oc, d);\nfloat c = dot(oc, oc) - radius * radius;\nfloat h = b * b - c;\nif (h < 0.0) return INF;\nh = sqrt(h);\nfloat t = -b - h;\nif (t > 1e-4) return t;\nt = -b + h;\nreturn t > 1e-4 ? t : INF;',
          'vec3 oc = o - center;\nfloat b = dot(oc, d);\nfloat c = dot(oc, oc) + radius * radius;\nfloat h = b * b - c;\nif (h < 0.0) return INF;\nh = sqrt(h);\nfloat t = -b - h;\nif (t > 1e-4) return t;\nt = -b + h;\nreturn t > 1e-4 ? t : INF;',
          'vec3 oc = o - center;\nfloat b = dot(oc, d);\nfloat c = dot(oc, oc) - radius * radius;\nfloat h = b * b - c;\nif (h < 0.0) return INF;\nh = sqrt(h);\nfloat t = -b + h;\nif (t > 1e-4) return t;\nt = -b - h;\nreturn t > 1e-4 ? t : INF;',
        ] },
        { find: `    vec3 n = vec3(0.0, 0.0, 1.0);   // TODO: the real normal`, options: ['vec3 n = p - center;', 'vec3 n = center - p;', 'vec3 n = p - o;', 'vec3 n = -d;'] },
        { find: `    float diffuse = 1.0;            // TODO: Lambert`, options: ['float diffuse = max(dot(n, sunDir), 0.0);', 'float diffuse = dot(n, sunDir);', 'float diffuse = max(dot(n, -sunDir), 0.0);', 'float diffuse = max(dot(n, d), 0.0);'] },
      ],
      probes: [
        { at: [0.5, 0.5], rgb: [0.8, 0.52, 0.42], tol: 0.08, msg: 'the centre of the sphere faces the camera and is lit (sun at 55° from it)' },
        { at: [0.38, 0.32], rgb: [0.42, 0.25, 0.2], tol: 0.08, msg: 'the lower-left of the sphere faces away from the sun and gets only ambient light' },
        { at: [0.08, 0.92], rgb: [0.86, 0.87, 0.91], tol: 0.06, msg: 'the top-left corner is pale sky near the horizon' },
      ] },
    { type: 'code', id: 'animate', lang: 'glsl', optional: true, title: 'Make the sun move', canvas: [480, 270], display: 'srgb', animate: true,
      task: `<p>Uniforms change every frame. Make the sun circle around the sphere using <code>iTime</code> (seconds since Run): replace the fixed <code>sunDir</code> with <code>normalize(vec3(cos(iTime), 0.8, sin(iTime)))</code>. With <code>animate</code> on, the GPU recomputes all 129,600 pixels every frame; the status line shows the frame rate.</p>
<p>Then experiment: a second, blue light from the opposite side; a pulsing radius <code>1.0 + 0.1 * sin(3.0 * iTime)</code>; a terminator that turns orange at sunset.</p>`,
      starter: SPHERE_HELPERS + `

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.0, 4.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 1.0, 0.0), 45.0);
  vec3 center = vec3(0.0, 1.0, 0.0);
  vec3 sunDir = normalize(vec3(1.0, 1.0, 1.0));   // TODO: make it move with iTime
  float t = hitSphere(o, d, center, 1.0);
` + SHADE_SOLUTION_BODY,
      solution: SPHERE_HELPERS + `

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.0, 4.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 1.0, 0.0), 45.0);
  vec3 center = vec3(0.0, 1.0, 0.0);
  vec3 sunDir = normalize(vec3(cos(iTime), 0.8, sin(iTime)));   // circles once every 2π seconds
  float t = hitSphere(o, d, center, 1.0);
` + SHADE_SOLUTION_BODY,
      hints: ['<code>vec3 sunDir = normalize(vec3(cos(iTime), 0.8, sin(iTime)));</code>'] },

    { type: 'h', text: 'A floor, a struct and a shadow' },
    { type: 'text', html: `<p>One sphere floating in the sky has no sense of place. A floor and a shadow anchor it. You need three things you already know from lessons 6 and 7:</p>
<ul><li><b>A plane hit.</b> The floor is the plane y = 0 with normal (0, 1, 0). A ray reaches height 0 at <code>t = −o.y / d.y</code>, which is useful only if <code>d.y &lt; 0</code> (the ray goes down) and <code>t &gt; 1e-4</code>.</li>
<li><b>Nearest hit.</b> <code>intersect(o, d)</code> tries every object and keeps the smallest t, returning a <code>Hit</code> struct: the GLSL twin of the CPU’s <code>{ t, p, n, obj }</code>.</li>
<li><b>A shadow ray.</b> From the hit point, ask <code>intersect</code> again in the direction of the sun. If anything is hit, the sun is blocked and only the ambient term remains.</li></ul>` },
    { type: 'math', formula: 't_floor = −o.y / d.y          (only if d.y < 0)\nlit = <span class="hl">intersect(p + ε·n, l).t == INF</span> ? 1 : 0\ncolour = albedo · ( lit · max(n · l, 0) · sun + 0.2 · sky(n) )', legend: [
      ['o.y, d.y', 'height of the ray origin and vertical part of the direction'],
      ['p, n', 'hit point and its normal'],
      ['ε', 'a small offset (1e-3) that lifts the shadow ray off the surface'],
      ['l', 'direction towards the sun'],
      ['lit', '1 if nothing blocks the way to the sun, else 0'],
    ], caption: 'Without the ε offset, the shadow ray can hit the very surface it starts on because of rounding, speckling the image with “shadow acne” (lesson 7).' },
    { type: 'code', id: 'shadow', lang: 'glsl', title: 'Floor and shadow', canvas: [480, 270], display: 'srgb',
      glslPrelude: SHADOW_PRELUDE,
      task: `<p>The read-only code above gives you <code>hitSphere</code>, <code>cameraRay</code>, <code>sky</code>, the <code>Hit</code> struct, the sun and a checkerboard <code>floorAlbedo(p)</code>. Write:</p>
<ol><li><code>hitPlane(o, d)</code>: the <code>t</code> where the ray meets the floor y = 0, or <code>INF</code> (when <code>d.y &gt;= 0</code> or t ≤ 1e-4).</li>
<li>The floor part of <code>intersect</code>: if the plane is nearer than what was found, store t, the point, the normal (0, 1, 0) and <code>mat = 0</code>.</li>
<li>The shadow test in <code>mainImage</code>: set <code>lit</code> to 0 when <code>intersect(h.p + 1e-3 * h.n, SUN_DIR)</code> hits anything.</li></ol>`,
      starter: `float hitPlane(vec3 o, vec3 d) {
  // TODO: the floor y = 0. Only rays going down (d.y < 0) can hit it.
  return INF;
}

Hit intersect(vec3 o, vec3 d) {
  Hit h;
  h.t = INF; h.p = vec3(0.0); h.n = vec3(0.0, 1.0, 0.0); h.mat = -1;
  float ts = hitSphere(o, d, SPHERE_C, 1.0);
  if (ts < h.t) { h.t = ts; h.p = o + ts * d; h.n = h.p - SPHERE_C; h.mat = 1; }
  // TODO: the floor (mat = 0), if it is nearer
  return h;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.6, 5.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 0.7, 0.0), 45.0);
  Hit h = intersect(o, d);
  vec3 col = sky(d);
  if (h.t < INF) {
    vec3 albedo = h.mat == 0 ? floorAlbedo(h.p) : vec3(0.8, 0.3, 0.2);
    float lit = 1.0;   // TODO: 0.0 if the way to the sun is blocked
    float diffuse = max(dot(h.n, SUN_DIR), 0.0);
    col = albedo * (lit * diffuse * SUN_COL + 0.2 * sky(h.n));
  }
  fragColor = vec4(col, 1.0);
}`,
      solution: `float hitPlane(vec3 o, vec3 d) {
  if (d.y >= 0.0) return INF;          // going up or sideways: never reaches y = 0
  float t = -o.y / d.y;
  return t > 1e-4 ? t : INF;
}

Hit intersect(vec3 o, vec3 d) {
  Hit h;
  h.t = INF; h.p = vec3(0.0); h.n = vec3(0.0, 1.0, 0.0); h.mat = -1;
  float ts = hitSphere(o, d, SPHERE_C, 1.0);
  if (ts < h.t) { h.t = ts; h.p = o + ts * d; h.n = h.p - SPHERE_C; h.mat = 1; }
  float tp = hitPlane(o, d);
  if (tp < h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, 1.0, 0.0); h.mat = 0; }
  return h;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.6, 5.0);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 0.7, 0.0), 45.0);
  Hit h = intersect(o, d);
  vec3 col = sky(d);
  if (h.t < INF) {
    vec3 albedo = h.mat == 0 ? floorAlbedo(h.p) : vec3(0.8, 0.3, 0.2);
    Hit s = intersect(h.p + 1e-3 * h.n, SUN_DIR);   // shadow ray towards the sun
    float lit = s.t < INF ? 0.0 : 1.0;
    float diffuse = max(dot(h.n, SUN_DIR), 0.0);
    col = albedo * (lit * diffuse * SUN_COL + 0.2 * sky(h.n));
  }
  fragColor = vec4(col, 1.0);
}`,
      hints: ['<code>hitPlane</code>: <code>if (d.y &gt;= 0.0) return INF; float t = -o.y / d.y; return t &gt; 1e-4 ? t : INF;</code>', 'In <code>intersect</code>, copy the sphere line and adapt it: <code>float tp = hitPlane(o, d); if (tp &lt; h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, 1.0, 0.0); h.mat = 0; }</code>', 'Shadow: <code>Hit s = intersect(h.p + 1e-3 * h.n, SUN_DIR); float lit = s.t &lt; INF ? 0.0 : 1.0;</code>'],
      slots: [
        { find: `  // TODO: the floor y = 0. Only rays going down (d.y < 0) can hit it.
  return INF;`, options: [
          'if (d.y >= 0.0) return INF;\nfloat t = -o.y / d.y;\nreturn t > 1e-4 ? t : INF;',
          'if (d.y >= 0.0) return INF;\nfloat t = o.y / d.y;\nreturn t > 1e-4 ? t : INF;',
          'if (d.y <= 0.0) return INF;\nfloat t = -o.y / d.y;\nreturn t > 1e-4 ? t : INF;',
          'if (d.y >= 0.0) return INF;\nfloat t = -o.y * d.y;\nreturn t > 1e-4 ? t : INF;',
        ] },
        { find: `  // TODO: the floor (mat = 0), if it is nearer`, options: [
          'float tp = hitPlane(o, d);\nif (tp < h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, 1.0, 0.0); h.mat = 0; }',
          'float tp = hitPlane(o, d);\nif (tp > h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, 1.0, 0.0); h.mat = 0; }',
          'float tp = hitPlane(o, d);\nif (tp < h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, -1.0, 0.0); h.mat = 0; }',
          'float tp = hitPlane(o, d);\nif (tp < h.t) { h.t = tp; h.p = o + tp * d; h.n = vec3(0.0, 1.0, 0.0); h.mat = 1; }',
        ] },
        { find: `    float lit = 1.0;   // TODO: 0.0 if the way to the sun is blocked`, options: [
          'Hit s = intersect(h.p + 1e-3 * h.n, SUN_DIR);\nfloat lit = s.t < INF ? 0.0 : 1.0;',
          'Hit s = intersect(h.p + 1e-3 * h.n, -SUN_DIR);\nfloat lit = s.t < INF ? 0.0 : 1.0;',
          'Hit s = intersect(h.p + 1e-3 * h.n, SUN_DIR);\nfloat lit = s.t < INF ? 1.0 : 0.0;',
          'Hit s = intersect(o, SUN_DIR);\nfloat lit = s.t < INF ? 0.0 : 1.0;',
        ] },
      ],
      probes: [
        { at: [0.85, 0.15], rgb: [0.77, 0.77, 0.79], tol: 0.08, msg: 'open floor in front-right is in sunlight' },
        { at: [0.62, 0.37], rgb: [0.19, 0.26, 0.36], tol: 0.08, msg: 'the floor right behind the sphere lies in its shadow (only bluish sky light)' },
        { at: [0.5, 0.95], rgb: [0.9, 0.89, 0.91], tol: 0.06, msg: 'the top of the image is sky' },
      ] },
    { type: 'callout', kind: 'intuition', title: 'Why the shadow is bluish', html: `<p>In the shadow only the ambient term <code>0.2 · sky(n)</code> remains, and for the floor <code>sky(n)</code> is the blue of the zenith. Real shadows on a sunny day are bluish for exactly this reason: they are lit by the blue sky and not by the yellowish sun. Our ambient term is a crude guess at that light. In the next lesson the sky light will be computed for real, by path tracing, and the shadows will get soft edges and darkening where the sphere touches the floor.</p>` },
    { type: 'quiz', q: 'A friend’s shader starts its shadow rays exactly at the hit point, <code>intersect(h.p, SUN_DIR)</code>, and its hit functions accept any <code>t &gt; 0.0</code>. The sunlit side of the sphere is covered in random dark speckles. Why?', options: [
      { text: 'The sun direction is not normalised', why: 'SUN_DIR is a unit vector; normalisation does not create speckles.' },
      'Rounding puts some hit points slightly below the surface, so the shadow ray hits the very surface it starts on at a tiny t',
      { text: 'The GPU computes in low precision and the floor is too far away', why: 'The floor is not involved: the speckles are where the sphere shadows itself, at distances near zero.' },
    ], answer: 1, explain: 'Floating-point rounding scatters hit points a hair above or below the surface. Those below “see” the surface they stand on and call themselves shadowed. This is the shadow acne of lesson 7. Your shader has two guards against it: the hit functions ignore <code>t</code> below 1e-4, and the shadow ray starts 1e-3 above the surface.' },

    { type: 'h', text: 'What changed, and what comes next' },
    { type: 'text', html: `<p>Run the shadow exercise again and watch how fast the image appears: the GPU traces two rays for each of 129,600 pixels in less time than the screen takes to show one frame. (To see a number, run “Make the sun move”: its status line shows the frames per second.) Your CPU version of the same image took about a second. That speed is what makes real [[path tracing]] practical: instead of one shadow ray per pixel, we can afford hundreds of random bounces per pixel per second.</p>
<p>But the GPU has rules the CPU did not: no built-in random numbers (the engine's <code>random()</code> is something you will build yourself), no recursion, and no memory of the previous frame unless you build it. The next lesson solves all three.</p>` },
    { type: 'recap', items: [
      'A [[gpu]] trades per-core cleverness for thousands of lanes running the same program on different pixels; rendering is ideal work for it.',
      'A [[fragment shader]] is your <code>render</code> callback: <code>mainImage(out vec4 fragColor, in vec2 fragCoord)</code>, called for every pixel at once.',
      '<code>fragCoord</code> is a pixel centre with the origin at the bottom-left; <code>p = (2·fragCoord − iResolution.xy) / iResolution.y</code> gives centred, square coordinates.',
      '[[glsl|GLSL]] is typed: <code>1.0</code> not <code>1</code>, no implicit int → float, real vector operators, [[swizzling]], structs, no recursion.',
      '[[uniform|Uniforms]] (<code>iTime</code>, <code>iResolution</code>, <code>iMouse</code>) are the same for all pixels and change between frames.',
      'Shapes are tests on distances; [[smoothstep]] gives anti-aliased edges.',
      'Ray–sphere, ray–plane, nearest hit, Lambert and shadow rays port to GLSL almost line by line.',
    ] },
    { type: 'text', html: `<p><b>Next: a path tracer on the GPU.</b> You will build random numbers out of bit-twiddling, keep a running average of millions of samples in floating-point textures, turn the recursive <code>radiance</code> into a loop, and watch a scene with glass and gold converge in seconds.</p>` },
  ],
});
}
