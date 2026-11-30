{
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
    { type: 'widget', title: 'Follow one pixel backwards', caption: 'Drag across the image grid on the left to pick a pixel. A ray leaves the eye through that pixel, hits the scene, and asks the light whether it can see it. Green line: the light is visible. Grey: the point is in shadow.', setup(el, api) {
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
      ['Idea', 'For each triangle, find the pixels it covers', 'For each pixel, find what the ray through it hits'],
      ['Speed', 'Extremely fast; every game uses it', 'Slower; needs many samples per pixel'],
      ['Shadows, reflections, glass', 'Faked with separate tricks', 'Come out naturally from the physics'],
      ['Used by', 'Games, UIs, maps', 'Film (Pixar, Disney), Blender Cycles, product shots, modern game lighting'],
    ], caption: 'This course teaches ray tracing, because it teaches the physics of light. Once you understand it, rasterization is easy.' },
    { type: 'steps', title: 'The road from zero to a physically based renderer', items: [
      { title: 'Numbers', html: '<p>Pixels, colour and light as numbers. Why <code>0.5</code> on screen is not half the light. (Lessons 1–3)</p>' },
      { title: 'Geometry', html: '<p>Vectors, rays, a camera, and finding where a ray hits a sphere, a plane or a box. School algebra, used cleverly. (Lessons 4–6)</p>' },
      { title: 'First images', html: '<p>Lighting, shadows, mirrors and glass. You will have a classic ray tracer, the kind from 1980. (Lessons 7–8)</p>' },
      { title: 'Physics', html: '<p>How light is measured, probability and Monte Carlo, and the rendering equation. Your renderer becomes a <b>path tracer</b>. (Lessons 9–14)</p>' },
      { title: 'GPU', html: '<p>Port everything to a [[shader]] so the [[gpu]] runs millions of light paths per second. Tone mapping, depth of field, colour dispersion. (Lessons 15–18)</p>' },
      { title: 'Pro', html: '<p>Triangles, acceleration structures, textures, denoising and where research is today. (Lesson 19)</p>' },
    ] },
    { type: 'h', text: 'Your first program' },
    { type: 'text', html: `<p>Below is a real code editor. The code runs in your browser and draws into the black box on the right. The <code>render</code> function calls your function once per pixel with its coordinates <code>x</code> and <code>y</code>, and you return a colour as <code>[red, green, blue]</code>, each from 0 (none) to 1 (full).</p>
<p>Keyboard: <b>⌘/Ctrl + Enter</b> runs, <b>Tab</b> indents, <b>⌘/Ctrl + /</b> comments a line out. Your code is saved automatically.</p>` },
    { type: 'code', id: 'first', title: 'Paint the screen', canvas: [320, 180],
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
    { type: 'code', id: 'gradient', title: 'Use the coordinates', canvas: [320, 180],
      task: `<p>A constant colour is boring. Pixels know where they are: <code>x</code> goes from 0 (left) to <code>width − 1</code>, and <code>y</code> from 0 (top) to <code>height − 1</code>. Dividing by the size gives a number from 0 to 1.</p>
<p>Write a function <code>colorAt(x, y)</code> that makes red grow from 0 on the left to 1 on the right, and green grow from 0 at the top to 1 at the bottom. Blue stays 0.2. Then render it.</p>`,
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
    { type: 'callout', kind: 'nerd', title: 'What actually ran', html: `<p>Your function was called <b>57,600 times</b> (320 × 180), once per pixel, inside a Web Worker so the page stays responsive. A GPU [[shader]] does exactly the same thing, except it runs thousands of pixels at the same moment. In lesson 15 you will write this exact gradient in GLSL.</p>` },
    { type: 'code', id: 'peek', lang: 'glsl', optional: true, title: 'Sneak peek: a GPU version', canvas: [480, 270], animate: true,
      task: `<p>Not an exercise yet, just a taste of lesson 15. This is GLSL, the language of GPU [[shader|shaders]]. Press Run: the GPU computes every pixel 60 times a second. Try changing <code>0.2</code> to <code>sin(iTime)</code>.</p>`,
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
  ],
});
}
