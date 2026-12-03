# Light by Hand — lesson authoring guide

"Light by Hand" is a self-contained interactive course that takes a complete novice (a backend software engineer who never understood 3D) to the level of writing a physically based spectral path tracer on the GPU. It is one offline HTML file (`../index.html`, the GitHub Pages entry point; the original demo renderer is `../demo.html`) built from `src/` (engine) and `lessons/*.js` (content).

The learner's words: *"all needed information should be here, all code should be done and edited here in place with a nice editor, all things should be understood by a novice. Super rich and full featured, so sexy in terms of interaction and information for a nerd like me that I can't stop learning."*

Read `lessons/00-welcome.js` first: it is the reference example of the format and the quality bar.

## Files and commands

- `lessons/NN-slug.js` — one lesson per file, or two lessons that share helpers (as `08-mirrors-glass.js` and `14-microfacets.js` do). **Wrap the whole file in `{ ... }`** (all lesson files share one global scope in the page).
- `node tools/verify.mjs lessons/NN-slug.js` — validates structure, runs every JS exercise's `solution` + `check` in Node (must all pass), checks that `starter` has no syntax error, and that every `[[term]]` exists in the glossary. Run it until it says "All good." for your files. (It runs JS in "fast mode": `render` computes only 4 rows, `progressive` only 1 frame, canvas is 48×27.)
- `node tools/build.mjs` — builds `../index.html`.
- Do **not** edit anything in `src/` or `tools/`. If you need an engine feature, work around it inside your lesson and mention it in your final report.
- Do **not** use the Playwright browser tools unless your brief says so (one browser is shared by all authors).

## Lesson object

```js
{
Course.glossary({ 'albedo': 'The fraction of light a surface reflects, per colour channel. 0 = black, 1 = white.' });
Course.lesson({
  id: 'vectors',            // unique, used in the URL ?lesson=vectors (link to a lesson with <a href="?lesson=vectors">)
  num: 2,                   // order in the course (your brief gives you the numbers)
  part: 'Foundations',      // sidebar group (your brief gives you the part names)
  title: 'Vectors: arrows that do math',
  minutes: 45,
  summary: 'One sentence shown under the title and on the course map.',
  goals: ['what the learner can do afterwards', '...'],
  blocks: [ ...see below... ],
});
}
```

## Block types

All `html`/`task`/`q`/`explain`/`caption`/legend/option strings are HTML and support glossary links: `[[albedo]]` or `[[albedo|albedos]]` (shown text after `|`). Every term you link must be defined with `Course.glossary` (in your file, or already in `00-welcome.js`: pixel, rendering, ray, path tracing, rasterization, shader, gpu, linear rgb, scene). Defining a term another file also defines is allowed (it warns); prefer defining the terms your lesson introduces.

| type | fields | notes |
|---|---|---|
| `h` | `text` | Section heading (also builds the "On this page" menu). Use 4–8 per lesson. |
| `text` | `html` | Paragraphs. Keep paragraphs short. Use `<b>`, `<i>`, `<code>`, lists. |
| `math` | `formula`, `legend: [[symbol, meaning], ...]`, `caption?` | `formula` is preformatted monospace text (unicode math: `t² · d·d`, `√`, `θ`, `∫`, `Σ`, `≈`). It may contain `<span class="hl">` (orange), `hb` (blue), `hv` (violet) to colour parts. **Always give a legend** that explains every symbol in plain words. |
| `callout` | `kind`: `tip` / `warn` / `nerd` / `history` / `intuition` / `try`, `title?`, `html` | Asides. `nerd` = deeper detail for the curious; `history` = who/when; `intuition` = a mental picture; `try` = a small experiment to do. |
| `table` | `head`, `rows`, `caption?` | |
| `steps` | `title?`, `items: [{title, html}]` | Click-through explanation; good for algorithms and derivations (one step per item). |
| `quiz` | `q`, `options` (strings or `{text, why}`), `answer` (index), `explain` | `why` explains why a wrong option is wrong. Required for lesson completion. Give 2–4 per lesson, testing understanding, not trivia. |
| `widget` | `title?`, `caption?`, `setup(el, api)` | A live interactive experiment (see Widget API). Aim for 3–6 per lesson. |
| `code` | see below | Coding exercise. 2–4 per lesson. |
| `recap` | `items`, `title?` | End-of-lesson summary list. |

## Code exercises

```js
{ type: 'code', id: 'hit-sphere',      // unique within the lesson; required
  lang: 'js',                          // 'js' (default) or 'glsl'
  title: 'Find where a ray hits a sphere',
  task: '<p>What to do, in plain words. Say exactly which function name and signature to write.</p>',
  prelude: `...`,                      // optional JS that runs before the learner's code, shown read-only ("code already written for you")
  starter: `...`,                      // what the editor starts with: a skeleton with TODO comments
  solution: `...`,                     // a correct, clean, commented solution
  hints: ['...', '...'],               // 2–3 progressive hints; the last may nearly give the answer
  check: `expect(...); expect(...);`,  // JS statements run after the code, in the same scope (can call the learner's functions)
  canvas: [320, 180],                  // output canvas size in pixels (JS default 320×180, GLSL default 480×270)
  pixelated: true,                     // optional; default true when width <= 200
  optional: true,                      // optional; not required for completion, no check needed
  autorun: true,                       // optional; runs once when the lesson opens (good for demos)
  slots: [                             // Assemble mode (tap-to-pick lines instead of typing); one entry per TODO place
    { find: `  // TODO: ...\n  const d = 0;`, options: ['right line', 'typical mistake', 'typical mistake', 'typical mistake'] },
  ],
}
```

**Text figures (book style).** A small static drawing that a paragraph talks about goes into the text block's `html`, before the paragraph it illustrates: `<figure class="tfig" data-fig="some-id"><svg viewBox="…">…</svg><figcaption>What it shows.</figcaption></figure>`. It floats right beside the text (full width on phones) and is numbered automatically as "Figure N.k" in lesson order. Refer to it with `<span class="nw">(see <button type="button" class="figref" data-fig="some-id">the figure</button>)</span>`; the button text becomes "Figure N.k" and scrolls to the figure. Colours in the SVG use the CSS tokens (`var(--ink)`, `var(--line)`, `var(--nrm)`, …) so both themes work.

**Assemble mode.** Every required exercise with TODOs has `slots`. The block then shows a ⌨️ Write / 🧩 Assemble switch (Assemble is the default on touch screens). `find` is an exact substring of `starter` (with its indentation, the TODO comment and the placeholder line), unique, in starter order; the chosen option replaces it, indented like `find`'s first line. `options[0]` is right; the UI shuffles them. 3–4 options. Wrong options are believable mistakes of the same shape (flipped sign, swapped operands, missing normalize or square, wrong factor), never mathematically equivalent to the right one, and must fail the check: verify.mjs assembles the right options (must pass) and each wrong one (must fail). GLSL options are not run by verify; run `node tools/asmtest.mjs ../.playwright-mcp/asm.js <lesson ids> - 1` and execute that file with Playwright's run-code tool.

### JS runtime (what learner code can use)

Code runs in a Web Worker. Globals available (vectors are plain arrays `[x, y, z]`):

- `width`, `height` — canvas size. `PI`.
- Vector math: `vec(x, y, z)`, `add(a, b)`, `sub(a, b)`, `mul(a, b)`, `div(a, b)` (b may be a number or a vector, works on any length), `dot`, `cross`, `length`, `normalize`, `reflect(d, n)`, `refract(d, n, eta)` (returns `null` on total internal reflection), `clamp(x, lo=0, hi=1)`, `mix(a, b, t)`, `smoothstep`, `luminance(c)`.
- Colour: `toSRGB(c)` (linear → screen), `aces(c)`, `reinhard(c)`.
- `random()` — uniform in [0, 1).
- `render(fn, opts)` — calls `fn(x, y)` for every pixel; `fn` returns `[r, g, b]` (0..1) or a number (grey). Options: `{ gamma: true }` applies sRGB, `{ tonemap: 'aces' | 'reinhard' }`, `{ exposure: stops }`. Draws progressively; the learner never needs `await`.
- `progressive(fn, opts)` — Monte Carlo accumulation: calls `fn(x, y, frame)` for every pixel, `opts.frames` times (default 64), averages, shows the running average. Same options as `render`. Keep exercise `frames` small enough to finish in < 60 s at the canvas size you pick (a 240×135 CPU path tracer at 16–32 frames is fine).
- `lastRender()` — the function last passed to `render`/`progressive` (use it in checks).
- `draw((ctx, w, h) => { ... })` — raw Canvas 2D drawing. `clear(color)`.
- `chart({ lines: [{ points: [[x, y], ...], label, color, dash }], xlabel, ylabel, logx, logy, xmin, xmax, ymin, ymax })` — quick line chart.
- `log(...)` — prints to the console under the editor (`console.log` is NOT redirected; use `log`).
- `expect(condition, message)`, `near(a, b, eps = 1e-3)` (numbers or arrays) — for checks.
- `sleep(ms)`.

Learner code may shadow any of these names (e.g. lesson 2 asks them to write their own `add` and `dot`). The `prelude` must use `function` declarations or `var` (never `const`/`let` for names the learner might also declare).

**Checks** must test behaviour with concrete numbers, with messages that teach: `expect(near(hitSphere([0,0,0],[0,0,-1],{center:[0,0,-5],radius:1}), 4), 'A ray straight at a sphere 5 units away with radius 1 hits at t = 4')`. Prefer 3–6 expects per exercise. Guard against crashes: the engine already reports "check crashed" if a function is missing. The starter must not already pass. Verify runs the solution in fast mode (4 rows only), so checks must not depend on the rendered image.

### GLSL exercises (lessons 17+)

The learner writes Shadertoy-style code: `void mainImage(out vec4 fragColor, in vec2 fragCoord)`. Available: `iResolution` (vec3), `iTime`, `iFrame` (int), `iMouse` (vec4: xy = current drag position in pixels, zw = where the drag started), `PI`, and `float random()` (already seeded per pixel and per frame). Do not declare `main`.

Extra fields for GLSL blocks:
- `accumulate: true` — the engine averages successive frames (progressive Monte Carlo); `iFrame` counts samples; any drag on the image (iMouse change) restarts the average. An exposure slider appears.
- `display: 'raw' | 'srgb' | 'aces'` — conversion applied after averaging (default `raw` = clamp, or `aces` (which includes sRGB) when `accumulate`). With `raw`, the learner does their own gamma.
- `animate: true` — redraw every frame with `iTime` (non-accumulating).
- `frames` — stop accumulating after this many samples (default 4096). `samplesPerFrame` — draws per animation frame (default 1).
- `glslPrelude` — GLSL code inserted before the learner's code, shown read-only (helpers like a scene, `intersect`, camera). The prelude may use `random()` and `PI`.
- `probes: [{ at: [u, v], rgb: [r, g, b], tol: 0.1, msg }]` — the check for GLSL: after `probeFrame` (default 1) frames, reads the displayed pixel at (u, v) (0..1, **origin bottom-left**) and compares with the expected *displayed* colour (after `display` conversion). Without probes, a GLSL block passes when it compiles. Use probes to verify the learner really did the task (e.g. sky pixel is blue, sphere centre is lit).

GLSL is not verified by `tools/verify.mjs` (only that `mainImage` exists); write it extremely carefully (GLSL ES 3.00: `1.0` not `1` for floats, no implicit int→float, `const` arrays need explicit sizes, loops need bounded constant or uniform-safe conditions).

## Widget API (`setup(el, api)`)

`el` is the widget container. Everything is drawn with Canvas 2D.

- `api.fig(el, draw, { height })` → `f` with `f.canvas`, `f.ctx`, `f.W`, `f.H`, `f.redraw()`. `draw(g, W, H, f)` is called on resize and on `f.redraw()`; sizes are CSS pixels (DPR handled). Draw with sizes relative to `W`/`H`; it must look right from 360 px to 1000 px wide.
- `api.drag(f, () => [{ x, y, set(x, y) }, ...], { radius, onEmpty(x, y) })` — draggable handles in CSS pixels; `f.redraw()` is automatic after `set`.
- `api.controls(el)` → `c.slider({label, min, max, step, value, format, onInput})`, `c.check({label, value, onChange})`, `c.select({label, options: [[value, text], ...], value, onChange})`, `c.button({label, primary, onClick})`.
- `api.readout(el)` → a `<div>` for live numbers (set `innerHTML`).
- Drawing helpers: `api.line(g, a, b, color, width, dash)`, `api.arrow(g, a, b, color, width)`, `api.circle(g, c, r, stroke, fill, width)`, `api.knob(g, p, color)` (draggable handle look), `api.text(g, str, x, y, color, align, size, weight)` (has a halo for legibility).
- `api.css('--ray')` → resolved colour. Palette: `--ink` text, `--mute` secondary, `--line` hairlines, `--panel` figure background, `--card`, `--bg`, `--ray` light/rays (orange), `--nrm` normals/geometry (blue), `--ok` green (visible/correct), `--bad` red, `--vio` math highlight. Use these so light and dark themes both work.
- `api.v` — the same vector/colour helpers as the JS runtime (`api.v.dot`, `api.v.normalize`, `api.v.aces`, ...).
- `api.loop((dt, t) => { ...; f.redraw(); })` — animation loop that only runs while the widget is on screen; returns `{ stop(), start() }`. Respect `matchMedia('(prefers-reduced-motion: reduce)')` for decorative motion.
- `api.lightRoom(el, { max })` — the landing page's 2D light-transport simulation (use only if it fits your lesson).
- `api.h(tag, cls, html)`, `api.esc(str)`, `api.rich(html)` (applies [[term]] links), `api.onDispose(fn)`.

For pixel-level CPU renders inside widgets (e.g. a small sphere), render into an offscreen canvas at low resolution (≤ 200×120) and scale it up with `drawImage`; only re-render on input, never in a loop.

## Course-wide code conventions (keep code continuous across lessons)

Vectors are arrays. A ray is `o` (origin) + `t`·`d` (direction, unit length). Names used throughout:

- Lesson 4: `makeCamera(pos, lookAt, fovDeg)` → `{ pos, forward, right, up, tanHalf }`; `cameraRay(cam, x, y)` → `{ o, d }` for pixel (x, y) (y = 0 is the top row; aspect = width / height).
- Lesson 5: `hitSphere(o, d, sphere)` with `sphere = { center, radius }` → nearest `t > 1e-4`, or `Infinity` on a miss.
- Lesson 6: `hitPlane(o, d, plane)` with `plane = { point, normal }`; `hitBox(o, d, box)` with `box = { min, max }`; `intersect(scene, o, d)` → `{ t, p, n, obj }` or `null`, `n` always facing against `d`; `scene = { objects: [...] }`, each object `{ type: 'sphere' | 'plane' | 'box', ..., material }`.
- Lesson 7+: `material = { color: [r,g,b], ... }`; light `{ dir }` (direction toward a sun) or `{ pos, power }`.
- Path tracing (12+): `radiance(scene, o, d, depth)` → `[r, g, b]`; `onb(n)` → `[t, b]` tangent frame; `sampleCosine(n)`; `sampleGGX(n, alpha)`.
- GLSL mirrors the same names (`hitSphere`, `intersect`, `radiance`, `sampleCosine`), with `struct Hit { float t; vec3 p; vec3 n; int mat; }`.

When a lesson needs earlier code, put it in `prelude` (read-only, visible). Never make the learner retype old code.

## Writing style

- The reader is smart, curious and a total beginner in 3D, maths beyond school and physics. Explain every idea from zero, in plain words, then show the formula, then let them play with it, then make them code it.
- One idea at a time. Short paragraphs (2–4 sentences). Concrete numbers ("a ray from (0,0,0) going straight forward hits a sphere 5 units away at t = 4") before abstractions.
- Every formula: what it says in words, where it comes from (derive it with `steps` when that's illuminating), a legend for every symbol, and an interactive picture.
- Give intuition (`intuition` callouts), history and the people behind ideas (`history`), deeper rabbit holes (`nerd`), and common bugs (`warn`: shadow acne, NaNs, forgetting to normalize…).
- Make it addictive: each exercise produces a visible image that gets better than the last; widgets should be playful (drag, slide, toggle, animate) and show the math live (numbers updating in a readout).
- No filler, no hype words, no emoji. English. Accurate physics and maths: double-check every formula and number.
- Each lesson ends with a `recap`, and its last text block teases the next lesson.

## Quality bar per lesson

- 40–70 minutes of material; 4–8 `h` sections.
- 3–6 widgets, each genuinely interactive and tied to the lesson's math.
- 2–4 code exercises with starter, solution, 2–3 hints, and real checks; the solutions produce a nice image when run.
- 2–4 quizzes.
- At least 3 math blocks with legends where the lesson has maths.
- Verify passes with no errors for your files.
