# Light by Hand

An interactive course that takes you from "what is a pixel" to writing a physically based spectral path tracer on the GPU. Everything runs in the browser: explanations, live experiments, quizzes, and coding exercises in a built-in editor that checks your answers.

**Open it:** https://baronets-turk.github.io/light-by-hand/

- 24 lessons: pixels and colour, vectors, cameras and rays, intersections, shading, mirrors, glass, radiometry, Monte Carlo, path tracing, sampling, microfacet materials, sampling glossy surfaces, NEE and MIS, GLSL on the GPU, camera effects and tone mapping, spectral rendering, BVHs and denoising.
- 74 coding exercises (JavaScript and GLSL) with automatic checks, hints and solutions.
- 87 interactive experiments, 65 quizzes, a glossary of 189 terms.
- [`demo.html`](https://baronets-turk.github.io/light-by-hand/demo.html): the WebGL2 spectral path tracer the course teaches you to read.

`index.html` is a single offline file: download it and it works without a network.

## Where your progress lives

- **Static page** (GitHub Pages, or the file opened directly): progress and your code are kept in the browser's localStorage, so they're tied to that browser and address.
- **With the local server**: run `make serve` and open http://127.0.0.1:4173/. Progress is also saved to `~/.light-by-hand/progress.json` (one backup per day next to it), so it survives clearing the browser and is shared by every browser on the machine. The sidebar shows which mode is active. Two browsers never erase each other: finished exercises are merged, and for code the newer edit wins.
- Settings: `PORT` (default 4173), `HOST` (default 127.0.0.1), `LBH_DATA` (data folder).

## Source

- `course/src/` — the engine (editor, JS worker runtime, GLSL runner, widgets, styles).
- `course/server/` — the optional progress server (`bun test course/server` runs its tests).
- `course/lessons/` — one file per lesson.
- `node course/tools/verify.mjs` — runs every exercise solution against its checks.
- `node course/tools/build.mjs` — rebuilds `index.html`.
- `course/AUTHORING.md` — the lesson format.
