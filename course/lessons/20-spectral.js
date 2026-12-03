{
Course.glossary({
  'wavelength': 'The distance between two crests of a light wave. Visible light spans about 380 nm (violet) to 700 nm (red); 1 nm is a millionth of a millimetre.',
  'spectrum': 'How much light there is at each wavelength. White sunlight has a broad, fairly flat spectrum; a laser has a single spike.',
  'colour matching functions': 'Three curves x̄(λ), ȳ(λ), z̄(λ), standardised in 1931, that say how much each wavelength contributes to the three numbers X, Y, Z that describe a colour as a standard human sees it.',
  'cie xyz': 'The colour space defined by the colour matching functions (CIE 1931). Y is luminance. Every visible colour has non-negative X, Y, Z; RGB spaces are linear transforms of it.',
  'gamut': 'The set of colours a colour space or screen can show. Pure spectral colours lie outside the sRGB gamut and need negative RGB values.',
  'dispersion': 'The refractive index of a material depends on the wavelength, so different colours bend by different angles. It splits white light into a rainbow.',
  'refractive index': 'n = speed of light in vacuum ÷ speed in the material. Glass ≈ 1.5, water ≈ 1.33. Snell’s law n₁ sin θ₁ = n₂ sin θ₂ uses it.',
  'cauchy': 'Cauchy’s law (1836): n(λ) ≈ A + B/λ². A simple, accurate-enough model of how the refractive index of clear glass falls with wavelength.',
  'caustic': 'A bright pattern of light focused by curved glass or mirrors: the bright spot under a glass of water, the lines at the bottom of a pool.',
  'spectral rendering': 'Rendering with wavelengths instead of three RGB numbers. Needed for dispersion, and more accurate for some materials and lights.',
});

const pre = s => '<pre style="background:var(--code);padding:10px 12px;border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.5;margin:8px 0">' + s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</pre>';
const L = (n, t) => `<b>lesson ${n}</b> (<a href="?lesson=${t[0]}">${t[1]}</a>)`;
const LS = {
  1: ['pixels', 'Pixels, colour and light'], 3: ['dot-cross', 'Dot and cross: angles, light and frames'], 4: ['camera', 'Rays and a camera made of them'],
  5: ['sphere', 'Hitting a sphere'], 6: ['shapes', 'Planes, boxes and a whole scene'], 7: ['shading', 'Light and shadow'], 8: ['mirrors-glass', 'Mirrors and recursion'],
  9: ['glass', 'Glass'],
  10: ['radiometry', 'Measuring light: watts, steradians and radiance'], 11: ['monte-carlo', 'Monte Carlo: integrals by rolling dice'],
  12: ['path-tracing', 'Path tracing: the rendering equation, solved by dice'], 13: ['sampling', 'Smarter samples: cosine weighting, Russian roulette, strata'],
  14: ['microfacets', 'Microfacets: metals, plastic and everything glossy'], 15: ['ggx-sampling', 'Sampling glossy surfaces'], 16: ['nee-mis', 'Less noise: aim at the light, then mix strategies'],
  17: ['gpu', 'The GPU: a million tiny painters'], 18: ['gpu-path-tracer', 'A path tracer on the GPU'], 19: ['camera-effects', 'A real camera: edges, focus and film'],
  20: ['spectral', 'this lesson'],
};
const ref = n => L(n, LS[n]);

const cmf = l => {
  const g = (x, mu, s1, s2) => { const t = (x - mu) / (x < mu ? s1 : s2); return Math.exp(-0.5 * t * t); };
  return [
    1.056 * g(l, 599.8, 37.9, 31.0) + 0.362 * g(l, 442.0, 16.0, 26.7) - 0.065 * g(l, 501.1, 20.4, 26.2),
    0.821 * g(l, 568.8, 46.9, 40.5) + 0.286 * g(l, 530.9, 16.3, 31.1),
    1.217 * g(l, 437.0, 11.8, 36.0) + 0.681 * g(l, 459.0, 26.0, 13.8),
  ];
};
const xyz2rgb = c => [3.2406 * c[0] - 1.5372 * c[1] - 0.4986 * c[2], -0.9689 * c[0] + 1.8758 * c[1] + 0.0415 * c[2], 0.0557 * c[0] - 0.2040 * c[1] + 1.0570 * c[2]];
const SPEC_NORM = [0.55030, 0.36044, 0.34155];
const srgbByte = v => Math.round(255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - 0.055));
const wlColour = l => { const r = xyz2rgb(cmf(l)).map(v => Math.max(0, v)); const m = Math.max(...r, 1e-6); return r.map(v => srgbByte(v / m)); };

const SPEC_PRELUDE = `const float INF = 1e30;
const float EPS = 1e-3;
struct Hit { float t; vec3 p; vec3 n; int mat; };
struct Material { vec3 color; int type; float rough; float ior; };

// --- the two functions YOU write below (declared here so radiance can call them) ---
float iorAt(float lambda);                 // refractive index of the glass at wavelength lambda (nm)
float sampleWavelength(inout vec3 T);      // pick a wavelength for this path and weight T; returns it

float hitSphere(vec3 o, vec3 d, vec3 center, float radius) {
  vec3 oc = o - center;
  float b = dot(oc, d), c = dot(oc, oc) - radius * radius, h = b * b - c;
  if (h < 0.0) return INF;
  h = sqrt(h);
  float t = -b - h;
  if (t > 1e-4) return t;
  t = -b + h;
  return t > 1e-4 ? t : INF;
}
const int NSPH = 2;
const vec4 SPHERES[NSPH] = vec4[NSPH](vec4(0.0, 1.0, 0.0, 1.0), vec4(-2.0, 0.5, -0.8, 0.5));
Hit intersect(vec3 o, vec3 d) {
  Hit h;
  h.t = INF; h.n = vec3(0.0, 1.0, 0.0); h.mat = -1;
  if (d.y < 0.0) { float t = -o.y / d.y; if (t > 1e-4) { h.t = t; h.mat = 0; } }
  for (int i = 0; i < NSPH; i++) {
    float t = hitSphere(o, d, SPHERES[i].xyz, SPHERES[i].w);
    if (t < h.t) { h.t = t; h.mat = i + 1; h.n = (o + t * d - SPHERES[i].xyz) / SPHERES[i].w; }
  }
  h.p = o + h.t * d;
  return h;
}
Material getMaterial(int id, vec3 p) {
  Material m;
  m.type = 0; m.rough = 1.0; m.ior = 1.5; m.color = vec3(0.7);       // 0: plain light floor
  if (id == 1) { m.type = 2; m.color = vec3(1.0); }                   // 1: dispersive crystal
  else if (id == 2) { m.type = 1; m.color = vec3(1.0, 0.78, 0.34); m.rough = 0.2; }   // 2: gold
  return m;
}
void onb(vec3 n, out vec3 t, out vec3 b) {
  float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), c = n.x * n.y * a;
  t = vec3(1.0 + s * n.x * n.x * a, s * c, -s * n.x);
  b = vec3(c, s + n.y * n.y * a, -n.y);
}
vec3 toWorld(vec3 v, vec3 n) { vec3 t, b; onb(n, t, b); return v.x * t + v.y * b + v.z * n; }
vec3 sampleCosine(vec3 n) { float u1 = random(), u2 = random(), r = sqrt(u1), phi = 2.0 * PI * u2; return normalize(toWorld(vec3(r * cos(phi), r * sin(phi), sqrt(max(0.0, 1.0 - u1))), n)); }
vec3 sampleGGX(vec3 n, float alpha) {
  float a2 = alpha * alpha, u1 = random(), u2 = random();
  float ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2)), st = sqrt(max(0.0, 1.0 - ct * ct)), phi = 2.0 * PI * u1;
  return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), n));
}
vec3 sampleCone(vec3 dir, float cosMax) { float ct = 1.0 - random() * (1.0 - cosMax), st = sqrt(max(0.0, 1.0 - ct * ct)), phi = 2.0 * PI * random(); return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), dir)); }
float G1(float NoX, float alpha) { float a2 = alpha * alpha; return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX)); }
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }
float fresnelDielectric(float ci, float eta) {
  float s2 = eta * eta * (1.0 - ci * ci);
  if (s2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s2), rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}

// The eye/camera response to one wavelength, in linear sRGB (the same fit your demo uses).
float gauss(float x, float mu, float s1, float s2) { float t = (x - mu) / (x < mu ? s1 : s2); return exp(-0.5 * t * t); }
vec3 spectrumRGB(float l) {
  float X = 1.056 * gauss(l, 599.8, 37.9, 31.0) + 0.362 * gauss(l, 442.0, 16.0, 26.7) - 0.065 * gauss(l, 501.1, 20.4, 26.2);
  float Y = 0.821 * gauss(l, 568.8, 46.9, 40.5) + 0.286 * gauss(l, 530.9, 16.3, 31.1);
  float Z = 1.217 * gauss(l, 437.0, 11.8, 36.0) + 0.681 * gauss(l, 459.0, 26.0, 13.8);
  vec3 rgb = vec3(3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z);
  return max(rgb, 0.0);
}
const vec3 SPEC_NORM = vec3(0.55030, 0.36044, 0.34155);   // average of spectrumRGB over 380..700 nm

// A dark evening sky and a white sun, 20 degrees high, 0.07 rad in radius, irradiance 1.6.
vec3 sky(vec3 d) { float y = max(d.y, 0.0); return mix(vec3(0.06, 0.07, 0.1), vec3(0.01, 0.02, 0.06), sqrt(y)); }
const vec3 SUN_DIR = vec3(-0.6645, 0.342, -0.6645);
const float SUN_COS = 0.9975510;
const vec3 SUN_RAD = vec3(104.0);

// Caustic helper: 70% of diffuse bounces go towards the crystal ball (a cone of directions),
// 30% are cosine-weighted. floorPdf is the pdf of that mixture, so the estimate stays unbiased.
const vec3 BALL_C = vec3(0.0, 1.0, 0.0);
const float P_BALL = 0.7;
float ballCos(vec3 p) { vec3 v = BALL_C - p; return sqrt(max(0.0, 1.0 - 1.0 / dot(v, v))); }   // ball radius 1
float floorPdf(vec3 p, vec3 n, vec3 w) {
  float cm = ballCos(p);
  float pBall = dot(w, normalize(BALL_C - p)) > cm ? 1.0 / (2.0 * PI * (1.0 - cm)) : 0.0;
  return (1.0 - P_BALL) * max(dot(n, w), 0.0) / PI + P_BALL * pBall;
}

vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS)), lastPdf = 0.0;
  float lambda = 0.0;                      // 0 = no wavelength yet: the path still carries all of them as RGB
  for (int bounce = 0; bounce < 12; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {
      vec3 env = sky(d);
      if (dot(d, SUN_DIR) > SUN_COS) env += SUN_RAD * (lastPdf > 0.0 ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0);
      L += T * env;
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;
    vec3 n = front ? h.n : -h.n, wo = -d;
    if (m.type == 0) {
      vec3 l = sampleCone(SUN_DIR, SUN_COS);
      float NoL = dot(n, l);
      if (NoL > 0.0 && intersect(h.p + EPS * n, l).mat < 0) {
        float bp = floorPdf(h.p, n, l);
        L += T * (m.color / PI) * SUN_RAD * NoL / sunPdf * (sunPdf * sunPdf / (sunPdf * sunPdf + bp * bp));
      }
      vec3 nd = random() >= P_BALL ? sampleCosine(n) : sampleCone(normalize(BALL_C - h.p), ballCos(h.p));
      float NoD = dot(n, nd);
      if (NoD <= 0.0) break;
      float pdf = floorPdf(h.p, n, nd);
      T *= (m.color / PI) * NoD / pdf;
      d = nd;
      lastPdf = pdf;
      o = h.p + EPS * n;
    } else if (m.type == 1) {
      float alpha = max(m.rough * m.rough, 1e-3);
      vec3 hv = sampleGGX(n, alpha), wi = reflect(d, hv);
      float NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
      if (NoL <= 0.0 || VoH <= 0.0) break;
      T *= F_schlick(m.color, VoH) * G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH);
      d = wi; o = h.p + EPS * n; lastPdf = 0.0;
    } else {
      if (lambda == 0.0) lambda = sampleWavelength(T);   // first dispersive hit: commit to one wavelength
      float ior = iorAt(lambda);
      float eta = front ? 1.0 / ior : ior;
      float F = fresnelDielectric(dot(wo, n), eta);
      vec3 wt = refract(d, n, eta);
      if (random() < F || dot(wt, wt) == 0.0) { d = reflect(d, n); o = h.p + EPS * n; }
      else { d = wt; o = h.p - EPS * n; }
      lastPdf = 0.0;
    }
  }
  return L;
}

vec3 cameraRay(vec2 fragCoord, out vec3 o) {
  float yaw = 2.36, pitch = 0.5;
  if (iMouse.x > 0.0 || iMouse.y > 0.0) { yaw = 2.0 * PI * (iMouse.x / iResolution.x) - PI; pitch = 0.05 + 1.3 * (iMouse.y / iResolution.y); }
  vec3 target = vec3(0.95, 0.35, 0.95);
  o = target + 6.5 * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 f = normalize(target - o), r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f);
  vec2 p = (2.0 * (fragCoord + vec2(random(), random()) - 0.5) - iResolution.xy) / iResolution.y;
  return normalize(f + tan(radians(20.0)) * (p.x * r + p.y * u));
}`;

const SPEC_MAIN = `
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o;
  vec3 d = cameraRay(fragCoord, o);
  vec3 c = radiance(o, d);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (lum > 300.0) c *= 300.0 / lum;       // a gentle firefly clamp
  fragColor = vec4(c, 1.0);
}`;

const SPEC_STARTER = `const float CAUCHY_B = 0.04;   // µm²; real crown glass is about 0.004, we exaggerate 10x

// TODO 1: Cauchy's law with lambda in micrometres, shifted so that n(550 nm) = 1.5:
//         n = 1.5 + CAUCHY_B * (1 / λµm² - 1 / 0.55²)
float iorAt(float lambda) {
  return 1.5;
}

// TODO 2: pick lambda uniformly in [380, 700) nm, multiply T by spectrumRGB(lambda) / SPEC_NORM, return lambda
float sampleWavelength(inout vec3 T) {
  return 550.0;
}
` + SPEC_MAIN;

const SPEC_SOLUTION = `const float CAUCHY_B = 0.04;   // µm²; real crown glass is about 0.004, we exaggerate 10x

float iorAt(float lambda) {
  float lu = lambda * 1e-3;                                  // nm -> µm
  return 1.5 + CAUCHY_B * (1.0 / (lu * lu) - 1.0 / (0.55 * 0.55));
}

float sampleWavelength(inout vec3 T) {
  float lambda = 380.0 + 320.0 * random();                   // uniform: pdf = 1/320 per nm
  T *= spectrumRGB(lambda) / SPEC_NORM;                      // colour of this wavelength, normalised so white stays white
  return lambda;
}
` + SPEC_MAIN;

Course.lesson({
  id: 'spectral',
  num: 20,
  part: 'The GPU',
  title: 'Rainbows: spectral rendering, and reading your own demo',
  minutes: 70,
  summary: 'Light is not three numbers but a spectrum of wavelengths. You learn how eyes turn a spectrum into colour, why glass splits white light, and make a crystal ball throw a rainbow caustic. Then you read your own path tracer, function by function, and recognise every line.',
  goals: [
    'describe light as a [[spectrum]] of [[wavelength|wavelengths]] and explain how the [[colour matching functions]] turn it into [[cie xyz|XYZ]] and RGB',
    'explain [[dispersion]] with Snell’s law and [[cauchy|Cauchy’s law]] n(λ) = A + B/λ²',
    'write a [[spectral rendering|spectral]] path tracer that samples one wavelength per path and keeps white white',
    'read the full source of your WebGL2 demo and map every function to the lesson that taught it',
  ],
  blocks: [
    { type: 'h', text: 'Light is a spectrum' },
    { type: 'text', html: `<p>Since <a href="?lesson=pixels">lesson 1</a> a colour has been three numbers, red, green and blue. That lesson also said this is a shortcut: real light is a mix of pure colours. Physically, light is a wave, and a pure colour is one [[wavelength]]: the distance from one crest of the wave to the next. Your eyes respond to wavelengths from about 380 nanometres (violet) to about 700 nm (deep red); a nanometre, nm, is a millionth of a millimetre. Sunlight contains all of them in roughly equal amounts; we call that mixture white. A sodium street lamp emits almost only 589 nm; a red laser only 650 nm.</p>
<p>A [[spectrum]] S(λ) says how much light there is at each wavelength. The Greek letter λ (“lambda”) is the usual symbol for a wavelength, and S(λ) reads “the amount S at wavelength λ”. An RGB triple is what remains after an eye or a camera has <i>summarised</i> that spectrum. Usually the summary is enough. It fails exactly when wavelengths are treated differently by the scene, and glass is the classic case: it bends violet more than red. To render a rainbow you must trace wavelengths.</p>` },
    { type: 'h', text: 'From a spectrum to RGB: the colour matching functions' },
    { type: 'text', html: `<p>The eye has three kinds of colour sensors, the cone cells of lesson 1, sensitive to long, medium and short wavelengths. In 1931 the CIE (the International Commission on Illumination) turned colour-matching experiments with real observers into a standard: three curves, the [[colour matching functions]] x̄(λ), ȳ(λ), z̄(λ). Read them “x bar, y bar, z bar”; the bar is only part of the name. Multiply a spectrum by each curve and add up over all wavelengths: you get three numbers X, Y, Z, the [[cie xyz|CIE XYZ]] colour. Two spectra with the same XYZ look identical to a standard observer, even if the spectra differ. That is the [[metamerism]] of lesson 1, and it is why three numbers are usually enough.</p>` },
    { type: 'widget', title: 'The colour matching functions', caption: 'The three curves (Wyman–Sloan–Shirley fit). In “single wavelength” mode the slider picks one wavelength: see its X, Y, Z, the resulting linear RGB (always with at least one negative component, explained below), and its colour. In “band” mode the spectrum is a grey bump of adjustable width; shade its product with one curve to see where X, Y or Z comes from. Make the band wide and the colour approaches white.', setup(el, api) {
      const st = { mode: 'single', l: 520, w: 30, prod: 'y' };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), line = api.css('--line'), ink = api.css('--ink');
        const pl = 36, pr = W - 110, pt = 12, ph = H - 64;
        const X = l => pl + (l - 380) / 340 * (pr - pl), Y = v => pt + ph - v / 1.85 * ph;
        [0, 0.5, 1, 1.5].forEach(v => { api.line(g, [pl, Y(v)], [pr, Y(v)], line, 1); api.text(g, v.toFixed(1), pl - 5, Y(v), mute, 'right', 10); });
        if (st.mode === 'band') {
          g.fillStyle = 'rgba(160,160,160,0.25)'; g.beginPath(); g.moveTo(X(380), Y(0));
          for (let l = 380; l <= 720; l += 2) g.lineTo(X(l), Y(Math.exp(-0.5 * ((l - st.l) / st.w) ** 2)));
          g.lineTo(X(720), Y(0)); g.fill();
          const pk = { x: 0, y: 1, z: 2 }[st.prod];
          if (pk !== undefined) {
            g.fillStyle = ['#e5484d', '#30a46c', '#3e63dd'][pk]; g.globalAlpha = 0.35; g.beginPath(); g.moveTo(X(380), Y(0));
            for (let l = 380; l <= 720; l += 2) g.lineTo(X(l), Y(Math.max(0, Math.exp(-0.5 * ((l - st.l) / st.w) ** 2) * cmf(l)[pk])));
            g.lineTo(X(720), Y(0)); g.fill(); g.globalAlpha = 1;
          }
        }
        [['#e5484d', 0, 'x̄'], ['#30a46c', 1, 'ȳ'], ['#3e63dd', 2, 'z̄']].forEach(([col, k, nm]) => {
          g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath();
          for (let l = 380; l <= 720; l += 2) { const v = cmf(l)[k]; l === 380 ? g.moveTo(X(l), Y(v)) : g.lineTo(X(l), Y(v)); }
          g.stroke();
          const lp = [600, 555, 445][k]; api.text(g, nm, X(lp) + 8, Y(cmf(lp)[k]) - 8, col, 'left', 13, 700);
        });
        for (let l = 380; l < 720; l += 2) { const c = wlColour(l); g.fillStyle = `rgb(${c.join(',')})`; g.fillRect(X(l), pt + ph + 8, X(l + 2) - X(l) + 0.5, 14); }
        api.text(g, 'wavelength (nm)', pr, H - 10, mute, 'right', 10);
        [400, 500, 600, 700].forEach(l => api.text(g, String(l), X(l), pt + ph + 32, mute, 'center', 10));
        api.line(g, [X(st.l), pt], [X(st.l), pt + ph + 22], ink, 1.5, [4, 3]);
        const { rgb } = info();
        const cl = rgb.map(v => Math.max(0, v)), m = Math.max(...cl, 1e-6);
        const sw = cl.map(v => srgbByte(v / m));
        g.fillStyle = `rgb(${sw.join(',')})`; g.fillRect(W - 92, pt + 10, 80, 80);
        g.strokeStyle = line; g.strokeRect(W - 92, pt + 10, 80, 80);
        api.text(g, 'colour', W - 52, pt + 102, mute, 'center', 10);
      }, { height: 300 });
      const info = () => {
        let xyz;
        if (st.mode === 'single') xyz = cmf(st.l);
        else { xyz = [0, 0, 0]; let s = 0; for (let l = 380; l <= 720; l += 1) { const w = Math.exp(-0.5 * ((l - st.l) / st.w) ** 2); s += w; const c = cmf(l); for (let k = 0; k < 3; k++) xyz[k] += w * c[k]; } xyz = xyz.map(v => v / s); }
        return { xyz, rgb: xyz2rgb(xyz) };
      };
      const ro = api.readout(el);
      const upd = () => { f.redraw(); const { xyz, rgb } = info(); ro.innerHTML = `${st.mode === 'single' ? 'λ = ' + st.l + ' nm' : 'band around ' + st.l + ' nm, width ' + st.w + ' nm'} · XYZ = (${xyz.map(v => v.toFixed(3)).join(', ')}) · linear RGB = (${rgb.map(v => `<b style="color:${v < 0 ? 'var(--bad)' : 'inherit'}">${v.toFixed(3)}</b>`).join(', ')})${rgb.some(v => v < 0) ? ' · negative: outside the sRGB [[gamut]], clamped for display' : ''}`.replace('[[gamut]]', 'gamut') + (st.mode === 'single' ? `<br>One wavelength alone: X = x̄(${st.l}), Y = ȳ(${st.l}), Z = z̄(${st.l}), simply the heights of the three curves at the dashed line.` : `<br>A band: each number is the area under S·curve divided by the area under S. ${st.prod !== 'none' ? `The shaded area is S·${{ x: 'x̄', y: 'ȳ', z: 'z̄' }[st.prod]}: its size gives ${st.prod.toUpperCase()} = ${xyz['xyz'.indexOf(st.prod)].toFixed(3)}.` : ''}`); };
      const c = api.controls(el);
      c.select({ label: 'Spectrum', options: [['single', 'single wavelength'], ['band', 'Gaussian band']], value: 'single', onChange: v => { st.mode = v; upd(); } });
      c.slider({ label: 'wavelength λ (nm)', min: 380, max: 720, step: 1, value: st.l, format: v => String(v), onInput: v => { st.l = v; upd(); } });
      c.slider({ label: 'band width (nm)', min: 5, max: 200, step: 1, value: st.w, format: v => String(v), onInput: v => { st.w = v; upd(); } });
      c.select({ label: 'Shade (band mode)', options: [['none', 'nothing'], ['x', 'S · x̄'], ['y', 'S · ȳ'], ['z', 'S · z̄']], value: st.prod, onChange: v => { st.prod = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Single wavelength: slide from 380 to 700 nm and watch which curves are high: violet is mostly z̄, green mostly ȳ, red mostly x̄. Band mode: shade S·ȳ, then widen the band to 200 nm: all three numbers become similar, and the colour turns almost white.</p>' },
    { type: 'text', html: `<p>What the widget computed, as formulas. “Multiply and add up over all wavelengths” is an integral, written ∫ … dλ. The three results X, Y, Z are the colour in [[cie xyz|CIE XYZ]]:</p>` },
    { type: 'math', formula: 'X = ∫ S(λ) <span class="hl">x̄(λ)</span> dλ,   Y = ∫ S(λ) <span class="hl">ȳ(λ)</span> dλ,   Z = ∫ S(λ) <span class="hl">z̄(λ)</span> dλ', legend: [
      ['S(λ)', 'the spectrum: light power at wavelength λ (the grey bump in the widget)'],
      ['x̄, ȳ, z̄', 'the CIE 1931 colour matching functions; ȳ is also the eye’s brightness sensitivity, so Y is luminance'],
      ['∫ … dλ', 'add up over all wavelengths: the shaded area in the widget'],
      ['X, Y, Z', 'the colour in CIE XYZ'],
    ], caption: 'Renderers do not store the measured tables: your demo uses an analytic fit by Wyman, Sloan and Shirley (2013) made of a few lopsided Gaussian bumps: very close to the measured tables, and cheap on a GPU.' },
    { type: 'callout', kind: 'nerd', title: 'From XYZ to RGB: one fixed 3 × 3 matrix', html: `<p>The widget’s “linear RGB” numbers come from multiplying X, Y, Z by the standard matrix for [[linear rgb|linear]] sRGB. A matrix here is just a table of nine fixed weights: each output is a weighted sum of the three inputs; the result still needs the sRGB encoding of lesson 1 for the screen. In the exercise this is already done for you inside <code>spectrumRGB</code>.</p>${pre(`R =  3.2406·X − 1.5372·Y − 0.4986·Z
G = −0.9689·X + 1.8758·Y + 0.0415·Z
B =  0.0557·X − 0.2040·Y + 1.0570·Z`)}` },
    { type: 'callout', kind: 'nerd', title: 'Negative RGB', html: `<p>Pick 500 nm: its red component is negative. No mix of the sRGB primaries can reproduce a pure spectral cyan; it lies outside the sRGB [[gamut]]. That is not a bug in the formula. For rendering it is harmless, because we never display one wavelength alone: we average many, and the sum of a whole spectrum is (almost always) inside the gamut. Your demo clamps each wavelength’s RGB at 0 before averaging, a small and common simplification.</p>` },
    { type: 'quiz', q: 'Two lamps have different spectra but the same X, Y and Z. What does a person see?', options: [
      'The same colour: XYZ is exactly what the eye’s three cone types report, summarised',
      { text: 'Different colours, because the spectra differ', why: 'The eye only has three kinds of colour receptors; everything it can tell apart shows up in X, Y, Z.' },
      { text: 'The same colour only if both are white', why: 'Metamerism works for any colour, not only white.' },
    ], answer: 0, explain: 'This is metamerism. It is also why a three-number RGB renderer works most of the time. It breaks when the scene treats wavelengths differently: the two lamps can make the same red shirt look different, and glass bends their wavelengths differently.' },

    { type: 'h', text: 'Dispersion: why glass makes rainbows' },
    { type: 'text', html: `<p>Lesson 9 bent rays with Snell’s law using one [[refractive index]], n = 1.5 for glass. Really, n depends on wavelength: light slows down in glass more for violet than for red, so violet bends more. That is [[dispersion]]. A prism uses it to fan white light into a rainbow; raindrops do it in the sky; a cut diamond’s “fire” is the same effect, stronger.</p>
<p>A prism shows it best. Two numbers describe the glass here: A, its overall index, and B, how much more violet is bent than red. The small plot in the corner shows the index for each wavelength.</p>` },
    { type: 'widget', title: 'A prism', caption: 'A narrow beam of white light (13 wavelengths from 400 to 700 nm) enters a glass prism from the left. Each wavelength refracts by Snell’s law with its own index n(λ), plotted in the corner. Set B to zero and the rainbow collapses into one white ray.', setup(el, api) {
      const st = { A: 1.5, B: 0.012, ang: -8, pin: false };
      const nOf = lam => { const lu = lam / 1000; return st.pin ? st.A + st.B * (1 / (lu * lu) - 1 / (0.55 * 0.55)) : st.A + st.B / (lu * lu); };
      const refr = (d, n, eta) => { const ci = -(d[0] * n[0] + d[1] * n[1]); const k = 1 - eta * eta * (1 - ci * ci); if (k < 0) return null; const a = eta * ci - Math.sqrt(k); return [eta * d[0] + a * n[0], eta * d[1] + a * n[1]]; };
      const f = api.fig(el, (g, W, H) => {
        g.fillStyle = '#0b0c10'; g.fillRect(0, 0, W, H);
        const cx = W * 0.45, cy = H * 0.55, s = Math.min(W, H * 1.6) * 0.28;
        const P = [[cx, cy - s * 0.9], [cx + s * 0.78, cy + s * 0.45], [cx - s * 0.78, cy + s * 0.45]];
        const ctr = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
        const segs = [0, 1, 2].map(i => { const a = P[i], b = P[(i + 1) % 3]; let n = [-(b[1] - a[1]), b[0] - a[0]]; const l = Math.hypot(n[0], n[1]); n = [n[0] / l, n[1] / l]; const m = [(a[0] + b[0]) / 2 - ctr[0], (a[1] + b[1]) / 2 - ctr[1]]; if (n[0] * m[0] + n[1] * m[1] < 0) n = [-n[0], -n[1]]; return { a, b, n }; });
        g.fillStyle = 'rgba(160,200,255,0.08)'; g.strokeStyle = 'rgba(200,225,255,0.6)'; g.lineWidth = 1.5;
        g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke();
        const hitSeg = (o, d) => { let best = null; segs.forEach(sg => { const e = [sg.b[0] - sg.a[0], sg.b[1] - sg.a[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-9) return; const w = [sg.a[0] - o[0], sg.a[1] - o[1]]; const t = (w[0] * e[1] - w[1] * e[0]) / den, u = (w[0] * d[1] - w[1] * d[0]) / den; if (t > 1e-6 && u >= 0 && u <= 1 && (!best || t < best.t)) best = { t, n: sg.n }; }); return best; };
        const ar = st.ang * Math.PI / 180;
        const entry = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2];
        const d0 = [Math.cos(ar), Math.sin(ar)];
        const o0 = [entry[0] - d0[0] * W, entry[1] - d0[1] * W];
        g.globalCompositeOperation = 'lighter';
        const outs = [];
        for (let i = 0; i < 13; i++) {
          const lam = 400 + 25 * i, n = nOf(lam), c = wlColour(lam);
          g.strokeStyle = `rgba(${c.join(',')},0.85)`; g.lineWidth = 2;
          let o = o0, d = d0, inside = false;
          for (let k = 0; k < 6; k++) {
            const h = hitSeg(o, d);
            if (!h) { g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(o[0] + d[0] * W * 2, o[1] + d[1] * W * 2); g.stroke(); if (k > 0) outs.push([lam, Math.atan2(d[1], d[0])]); break; }
            const p = [o[0] + d[0] * h.t, o[1] + d[1] * h.t];
            g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(p[0], p[1]); g.stroke();
            const nn = (d[0] * h.n[0] + d[1] * h.n[1]) < 0 ? h.n : [-h.n[0], -h.n[1]];
            const eta = inside ? n : 1 / n;
            const t = refr(d, nn, eta);
            if (t) { d = t; inside = !inside; } else { const dd = d[0] * nn[0] + d[1] * nn[1]; d = [d[0] - 2 * dd * nn[0], d[1] - 2 * dd * nn[1]]; }
            o = [p[0] + d[0] * 1e-3, p[1] + d[1] * 1e-3];
          }
        }
        g.globalCompositeOperation = 'source-over';
        g.font = '600 12px -apple-system, system-ui, sans-serif'; g.fillStyle = '#ddd'; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText('white light', 14, 16);
        const pw = Math.min(150, W * 0.34), ph = 74, px = W - pw - 10, py = 22;
        const n0 = nOf(700), n1 = nOf(400), lo = Math.min(n0, n1) - 0.005, hi = Math.max(n0, n1) + 0.005;
        g.fillStyle = 'rgba(11,12,16,0.85)'; g.fillRect(px - 4, py - 4, pw + 8, ph + 22);
        g.strokeStyle = 'rgba(200,225,255,0.5)'; g.lineWidth = 1; g.strokeRect(px, py, pw, ph);
        for (let lam = 400; lam < 700; lam += 5) {
          const c = wlColour(lam), x1 = px + (lam - 400) / 300 * pw, x2 = px + (lam + 5 - 400) / 300 * pw;
          g.strokeStyle = `rgb(${c.join(',')})`; g.lineWidth = 2; g.beginPath();
          g.moveTo(x1, py + ph - (nOf(lam) - lo) / (hi - lo) * ph); g.lineTo(x2, py + ph - (nOf(lam + 5) - lo) / (hi - lo) * ph); g.stroke();
        }
        g.font = '600 11px -apple-system, system-ui, sans-serif'; g.fillStyle = '#ddd'; g.textAlign = 'left';
        g.fillText('n(λ)', px + 4, py + 10);
        g.textAlign = 'center'; g.fillText('400 nm', px + 18, py + ph + 10); g.fillText('700 nm', px + pw - 18, py + ph + 10);
        const a = outs.find(x => x[0] === 400), b = outs.find(x => x[0] === 700);
        const form = st.pin ? `n(λ) = A + B·(1/λ² − 1/0.55²)` : `n(λ) = A + B/λ²`;
        ro.innerHTML = `${form}, λ in µm: n(400 nm) = ${nOf(400).toFixed(4)} · n(550 nm) = <b>${nOf(550).toFixed(4)}</b> · n(700 nm) = ${nOf(700).toFixed(4)}` + (a && b ? ` · violet and red leave ${(Math.abs(a[1] - b[1]) * 180 / Math.PI).toFixed(2)}° apart` : ' · some colours are trapped by total internal reflection');
      }, { height: 320 });
      const ro = api.readout(el);
      const upd = () => f.redraw();
      const c = api.controls(el);
      c.slider({ label: 'A', min: 1.3, max: 1.9, step: 0.01, value: st.A, onInput: v => { st.A = v; upd(); } });
      c.slider({ label: 'B (µm²)', min: 0, max: 0.05, step: 0.001, value: st.B, format: v => v.toFixed(3), onInput: v => { st.B = v; upd(); } });
      c.slider({ label: 'beam angle (°)', min: -30, max: 20, step: 0.5, value: st.ang, format: v => v.toFixed(1), onInput: v => { st.ang = v; upd(); } });
      c.check({ label: 'keep green (550 nm) at exactly A', value: false, onChange: v => { st.pin = v; upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>Set B to 0: one white ray. Raise B slowly and watch the fan open; the corner plot tilts more and more. Then tick “keep green at exactly A” and move B again: green stays where it was, and only the other colours spread out around it. The exercise uses that version.</p>' },
    { type: 'text', html: `<p>The index curve in the corner has a name. For clear glass in the visible range, Augustin-Louis Cauchy’s 1836 formula fits measurements well:</p>` },
    { type: 'math', formula: 'n(λ) = <span class="hl">A</span> + <span class="hb">B</span> / λ²          n₁ · sin θ₁ = n₂(λ) · sin θ₂', legend: [
      ['λ', 'wavelength. Tables of A and B expect it in micrometres (µm): 1 µm = 1000 nm, so visible light is 0.38 … 0.70 µm'],
      ['A', 'the index the glass would have for very long wavelengths; about 1.5046 for BK7, a common optical glass'],
      ['B', 'how strongly the index rises towards blue; about 0.0042 µm² for BK7'],
      ['n₁, n₂(λ)', 'the indices on the two sides of the surface, as in lesson 9: 1 for air, n(λ) for the glass'],
      ['θ₁, θ₂', 'angles of the ray to the normal before and after the surface'],
    ], caption: 'For BK7 this gives n = 1.531 at 400 nm (0.0042 / 0.4² = 0.026 above A) and 1.513 at 700 nm: a difference of only about 1%, yet enough for a prism to separate the colours by more than a degree. In the exercise we use a B ten times larger, so the effect is easy to see in a small scene.' },
    { type: 'callout', kind: 'history', title: 'Newton’s prism', html: `<p>In 1666 Isaac Newton let sunlight through a hole in his shutter onto a prism and saw an elongated band of colours. The radical part was his second experiment: he isolated one colour with a slit and sent it through a second prism. It bent again but did not split any further. White light, he concluded, is a mixture, and the prism merely sorts it. Every spectral renderer is a computerised version of that experiment.</p>` },

    { type: 'h', text: 'One wavelength per path' },
    { type: 'text', html: `<p>A light path through dispersive glass bends differently for every wavelength, so a single path cannot carry “all colours” any more. The standard solution: when a path first meets dispersive glass, it <b>commits to one random wavelength</b> λ and follows the geometry for that λ only. Its colour contribution is then the RGB response to that single wavelength. Averaging thousands of paths with random wavelengths reassembles the full spectrum, a Monte Carlo integral over λ on top of the one over paths.</p>
<p>Paths that never touch dispersive glass do not need a wavelength at all: they keep their ordinary RGB throughput, which is far less noisy. Your demo does exactly this “lazy” choice (<code>if (lambda == 0.0) …</code>).</p>
<p>The only subtle part is the weight: how much colour one wavelength contributes. White light, the same amount of every wavelength, must average to exactly (1, 1, 1). Otherwise every refracted object gets a tint. Try the obvious choice first: use the RGB colour of the wavelength, <code>spectrumRGB(λ)</code>, as it is.</p>` },
    { type: 'widget', title: 'Does white stay white?', caption: 'Each click traces paths that pick a random wavelength and add its weighted colour to a running average, as a spectral renderer does for white light. The strip shows the last few samples: each one is a single, saturated spectral colour. Compare the weights.', setup(el, api) {
      const modes = {
        raw: { name: 'spectrumRGB(λ), as it is', fn: l => xyz2rgb(cmf(l)).map(v => Math.max(0, v)) },
        hue: { name: 'display colour of λ (brightest channel = 1)', fn: l => { const r = xyz2rgb(cmf(l)).map(v => Math.max(0, v)); const m = Math.max(...r, 1e-6); return r.map(v => v / m); } },
        norm: { name: 'spectrumRGB(λ) / SPEC_NORM', fn: l => xyz2rgb(cmf(l)).map((v, k) => Math.max(0, v) / SPEC_NORM[k]) },
      };
      const st = { mode: 'raw', sum: [0, 0, 0], n: 0, last: [], lastL: 0 };
      const add = k => { for (let i = 0; i < k; i++) { const l = 380 + 320 * Math.random(); const c = modes[st.mode].fn(l); for (let j = 0; j < 3; j++) st.sum[j] += c[j]; st.n++; st.last.push(l); st.lastL = l; } st.last = st.last.slice(-40); };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), line = api.css('--line');
        const avg = st.n ? st.sum.map(v => v / st.n) : [0, 0, 0];
        const m = Math.max(1, ...avg);
        const sq = Math.min(120, W * 0.28);
        g.fillStyle = `rgb(${avg.map(v => srgbByte(v / m)).join(',')})`; g.fillRect(12, 16, sq, sq); g.strokeStyle = line; g.strokeRect(12, 16, sq, sq);
        api.text(g, 'running average', 12 + sq / 2, sq + 28, mute, 'center', 11);
        const bx = sq + 28, bw = W - bx - 12;
        ['R', 'G', 'B'].forEach((nm, k) => {
          const y = 22 + k * 34;
          g.fillStyle = line; g.fillRect(bx, y, bw, 18);
          g.fillStyle = ['#e5484d', '#30a46c', '#3e63dd'][k]; g.fillRect(bx, y, Math.min(1.5, avg[k]) / 1.5 * bw, 18);
          api.line(g, [bx + bw / 1.5, y - 4], [bx + bw / 1.5, y + 22], api.css('--ink'), 1.5, [3, 3]);
          api.text(g, `${nm} ${avg[k].toFixed(3)}`, bx + 6, y + 9, api.css('--ink'), 'left', 11, 600);
        });
        api.text(g, '1.0', bx + bw / 1.5, 14, mute, 'center', 10);
        const sw = bw / 40;
        st.last.forEach((l, i) => { const c = wlColour(l); g.fillStyle = `rgb(${c.join(',')})`; g.fillRect(bx + i * sw, 128, sw - 1, 20); });
        api.text(g, 'last samples', bx, 158, mute, 'left', 10);
      }, { height: 170 });
      const ro = api.readout(el);
      const f3 = c => '(' + c.map(v => v.toFixed(3)).join(', ') + ')';
      const upd = () => {
        f.redraw();
        const l = st.lastL, raw = xyz2rgb(cmf(l)).map(v => Math.max(0, v)), w = modes[st.mode].fn(l);
        const avg = st.n ? st.sum.map(v => v / st.n) : [0, 0, 0];
        ro.innerHTML = `${st.n.toLocaleString()} samples · weight = ${modes[st.mode].name} · average ${f3(avg)} (target (1, 1, 1))` +
          (st.n ? `<br>last sample: λ = ${l.toFixed(1)} nm → spectrumRGB = ${f3(raw)} → weight ${f3(w)}` + (st.mode === 'norm' ? ` = ${f3(raw)} / SPEC_NORM ${f3(SPEC_NORM)}` : '') : '');
      };
      const clear = () => { st.sum = [0, 0, 0]; st.n = 0; st.last = []; };
      const c = api.controls(el);
      c.select({ label: 'Weight', options: Object.entries(modes).map(([k, v]) => [k, v.name]), value: st.mode, onChange: v => { st.mode = v; clear(); add(10); upd(); } });
      c.button({ label: '+10 paths', primary: true, onClick: () => { add(10); upd(); } });
      c.button({ label: '+1000 paths', onClick: () => { add(1000); upd(); } });
      c.button({ label: 'Reset', onClick: () => { clear(); upd(); } });
      add(10); upd();
    } },
    { type: 'callout', kind: 'try', html: `<p>With the weight “as it is”, press +1000 a few times: the average settles near (${SPEC_NORM.map(v => v.toFixed(2)).join(', ')}), a dim pink, not white. The display colours are no better. Now pick the last weight: it divides by exactly those numbers, called <code>SPEC_NORM</code>, and the average goes to (1, 1, 1).</p>` },
    { type: 'text', html: `<p>So the fix is to divide by the average colour of all wavelengths. Here is why that is exactly right, in four steps.</p>` },
    { type: 'steps', title: 'Deriving the wavelength weight', items: [
      { title: 'What we want', html: `<p>The RGB colour of a spectrum S(λ), normalised so that S(λ) = 1 everywhere (white) gives (1, 1, 1):</p>${pre(`RGB = ∫ S(λ) c(λ) dλ  /  ∫ c(λ) dλ        c(λ) = spectrumRGB(λ), per channel`)}` },
      { title: 'One random wavelength', html: `<p>Monte Carlo (lesson 11): pick λ with density p(λ), estimate the integral by value ÷ density. With λ uniform on [380, 700], p = 1/320 per nm:</p>${pre(`∫ S(λ) c(λ) dλ  ≈  S(λ) c(λ) / (1/320)  =  320 · S(λ) c(λ)`)}` },
      { title: 'Normalise', html: `<p>Divide by ∫ c(λ) dλ = 320 · (average of c over the range). The 320s cancel:</p>${pre(`weight = c(λ) / average(c)  =  spectrumRGB(λ) / SPEC_NORM`)}<p><code>SPEC_NORM</code> is the average of spectrumRGB over 380–700 nm, computed once: (0.5503, 0.3604, 0.3416). Your demo computes the same numbers in JavaScript (<code>specNorm()</code>) and passes them as a uniform.</p>` },
      { title: 'Combine with the path', html: `<p>Multiply the path’s throughput by this weight once, at the moment the wavelength is chosen. From then on S(λ) is whatever the path picks up: the geometry (which depends on λ through n(λ)) and the light it finally finds.</p>` },
    ] },
    { type: 'math', formula: 'λ = 380 + 320·u,     T ← T · <span class="hl">spectrumRGB(λ) / SPEC_NORM</span>\nn(λ) = 1.5 + B · (1/λ² − 1/0.55²)      (λ in µm)', legend: [
      ['u', 'a uniform random number in [0, 1), from random()'],
      ['λ', 'the path’s wavelength: 380 to 700 nm in the first line; divide by 1000 to get µm for the second'],
      ['T', 'the path’s RGB throughput (lesson 18); ← means “replace T by”'],
      ['SPEC_NORM', 'the average of spectrumRGB(λ) over 380–700 nm, per channel'],
      ['B', 'Cauchy’s B; the −1/0.55² term shifts A so that n(550 nm) = 1.5 exactly, which keeps the glass’s average look unchanged'],
    ] },
    { type: 'callout', kind: 'nerd', title: 'Hero wavelengths and the colour noise', html: `<p>Each spectral path contributes one saturated colour, so glass converges with coloured speckles before it settles. Production renderers reduce this with “hero wavelength” sampling (Wilkie et al., 2014): each path carries four wavelengths spread across the spectrum, and falls back to a single one only when dispersion actually separates them. Another shortcut in our renderer: materials like the gold are still RGB. A fully spectral renderer would also give metals, paints and lights spectral data, which matters for effects like the colour of skin under fluorescent light.</p>` },
    { type: 'code', id: 'rainbow', lang: 'glsl', title: 'A crystal ball throws a rainbow', canvas: [480, 270], accumulate: true, samplesPerFrame: 16, probeFrame: 1024,
      glslPrelude: SPEC_PRELUDE,
      task: `<p>The scene: a crystal ball on a light floor, a gold ball, a dark evening sky, and a white sun low behind the ball, so the ball focuses sunlight into a [[caustic]] on the floor in front of it. The path tracer (read-only) already does everything except two functions, which it calls through declarations at the top:</p>
<ol><li><code>iorAt(lambda)</code>: Cauchy’s law, <code>1.5 + CAUCHY_B * (1/λ² − 1/0.55²)</code>, with λ in µm. <code>lambda</code> arrives in nanometres, so convert it first: multiply by <code>1e-3</code> (550 nm = 0.55 µm).</li>
<li><code>sampleWavelength(T)</code>: pick λ uniformly in [380, 700), multiply <code>T</code> by <code>spectrumRGB(lambda) / SPEC_NORM</code>, return λ.</li></ol>
<p>With the starter the caustic is a plain white blob. With your code its edge splits into a rainbow ring. The caustic needs a few seconds to settle; the checks look at colour fringes and neutral colours seen through the crystal. Drag on the image to look from elsewhere.</p>`,
      starter: SPEC_STARTER,
      solution: SPEC_SOLUTION,
      hints: ['In <code>iorAt</code>: <code>float lu = lambda * 1e-3;</code> converts nm to µm; then <code>return 1.5 + CAUCHY_B * (1.0 / (lu * lu) - 1.0 / (0.55 * 0.55));</code>', 'In <code>sampleWavelength</code>: <code>float lambda = 380.0 + 320.0 * random();</code>', 'Then <code>T *= spectrumRGB(lambda) / SPEC_NORM; return lambda;</code>'],
      slots: [
        { find: `// TODO 1: Cauchy's law with lambda in micrometres, shifted so that n(550 nm) = 1.5:
//         n = 1.5 + CAUCHY_B * (1 / λµm² - 1 / 0.55²)
float iorAt(float lambda) {
  return 1.5;`, options: [
          'float iorAt(float lambda) {\n  float lu = lambda * 1e-3;\n  return 1.5 + CAUCHY_B * (1.0 / (lu * lu) - 1.0 / (0.55 * 0.55));',
          'float iorAt(float lambda) {\n  float lu = lambda;\n  return 1.5 + CAUCHY_B * (1.0 / (lu * lu) - 1.0 / (0.55 * 0.55));',
          'float iorAt(float lambda) {\n  float lu = lambda * 1e-3;\n  return 1.5 + CAUCHY_B * (1.0 / (0.55 * 0.55) - 1.0 / (lu * lu));',
          'float iorAt(float lambda) {\n  float lu = lambda * 1e-3;\n  return 1.5 + CAUCHY_B / (lu * lu);',
        ] },
        { find: `// TODO 2: pick lambda uniformly in [380, 700) nm, multiply T by spectrumRGB(lambda) / SPEC_NORM, return lambda
float sampleWavelength(inout vec3 T) {
  return 550.0;`, options: [
          'float sampleWavelength(inout vec3 T) {\n  float lambda = 380.0 + 320.0 * random();\n  T *= spectrumRGB(lambda) / SPEC_NORM;\n  return lambda;',
          'float sampleWavelength(inout vec3 T) {\n  float lambda = 380.0 + 320.0 * random();\n  T *= spectrumRGB(lambda);\n  return lambda;',
          'float sampleWavelength(inout vec3 T) {\n  float lambda = 380.0 + 700.0 * random();\n  T *= spectrumRGB(lambda) / SPEC_NORM;\n  return lambda;',
          'float sampleWavelength(inout vec3 T) {\n  float lambda = 380.0 + 320.0 * random();\n  T *= SPEC_NORM / spectrumRGB(lambda);\n  return lambda;',
        ] },
      ],
      probes: [
        { at: [0.66, 0.6], rgb: [0.4, 0.42, 0.46], tol: 0.07, msg: 'seen through the crystal, the plain floor still looks neutral grey: white stays white' },
        { at: [0.739, 0.502], rgb: [0.4, 0.4, 0.34], tol: 0.07, msg: 'near the bottom of the crystal, the refracted edge of the shadow has a warm fringe (red bends less than blue)' },
        { at: [0.639, 0.491], rgb: [0.36, 0.29, 0.33], tol: 0.07, msg: 'on the other side the fringe is magenta instead of plain shadow' },
        { at: [0.9, 0.2], rgb: [0.42, 0.44, 0.48], tol: 0.05, msg: 'sunlit floor far from the crystal is unchanged' },
      ] },
    { type: 'callout', kind: 'try', title: 'Experiments', html: `<p>Set <code>CAUCHY_B</code> to 0.0042, the real value for crown glass: the rainbow shrinks to a thin fringe, as in real life. Try 0.1 for a psychedelic one. Remove <code>/ SPEC_NORM</code> and watch the glass and the caustic turn dark and pinkish: that is what the normalisation protects. Make <code>sampleWavelength</code> always use <code>lambda = 450.0</code> (with the same weight code): everything seen through the crystal, and its caustic, turns a single deep blue, bent the way 450 nm light bends. The rest of the scene never asks for a wavelength and keeps its colours.</p>` },
    { type: 'callout', kind: 'nerd', title: 'How the caustic converges in seconds', html: `<p>The caustic is sunlight that went sun → crystal → floor. Our path tracer finds it backwards: from the floor, a bounce must pass through the ball and land inside the tiny sun. With plain cosine sampling that happens a few times in a thousand. So the read-only code cheats, honestly: 70% of floor bounces aim at the ball (<code>sampleCone</code> towards it), 30% are cosine-weighted, and the weight divides by the pdf of that <i>mixture</i> (<code>floorPdf</code>), exactly like the demo’s plastic material. The average is unchanged; only the noise drops. Production renderers do this automatically and more cleverly (“path guiding”), or trace light from the sun forwards (“photon mapping”, “bidirectional path tracing”).</p>` },
    { type: 'quiz', q: 'A path goes camera → floor → sky and never touches the crystal ball. When does it choose a wavelength?', options: [
      { text: 'At the camera, like every path', why: 'It could, but it would add colour noise for nothing: nothing on this path depends on wavelength.' },
      'Never: it keeps its RGB throughput, which represents all wavelengths at once',
      { text: 'At the floor, because diffuse reflection is spectral', why: 'In our scene the floor is described in RGB; only the glass has a wavelength-dependent behaviour.' },
    ], answer: 1, explain: 'Choosing a wavelength turns a smooth RGB sample into one saturated spectral sample, which is noisier. Delaying the choice until it matters (the first dispersive surface) keeps everything else as clean as in an RGB renderer.' },

    { type: 'h', text: 'Read your demo' },
    { type: 'text', html: `<p>Open your own <a href="demo.html" target="_blank"><code>demo.html</code></a>, the spectral path tracer you built before this course, in an editor next to this page. Twenty lessons ago it was a wall of unfamiliar code. Now we read it together, top to bottom. Each piece below quotes the demo and names the lesson that taught it.</p>
<p>First the big picture. The file contains <b>two fragment shaders and a JavaScript loop</b>:</p>` },
    { type: 'widget', title: 'One frame of your demo', caption: 'Click a box to see what it does and where it lives in demo.html. The moving dot is one frame: JavaScript sets uniforms, the trace shader adds one sample per pixel into a float texture, the show shader turns the average into screen colours.', setup(el, api) {
      const boxes = [
        { k: 'js', t: 'JavaScript loop', s: 'camBasis · lighting · uniforms', html: `<b>loop()</b> runs every animation frame. It calls <code>renderSample()</code> 1 to 8 times (more when the GPU is fast, fewer while you drag), then <code>display()</code>. <code>renderSample()</code> uploads the camera (<code>camBasis()</code>: the orbit camera of ${ref(18)}), the sun and sky (<code>lighting()</code>), bounce count and frame number as uniforms, binds texture <code>tex[cur]</code> for reading and framebuffer <code>fbo[1 - cur]</code> for writing, draws one big triangle, and swaps <code>cur</code>. Any camera move calls <code>reset()</code>: frame = 0.` },
        { k: 'trace', t: 'fsTrace', s: 'radiance() for one sample', html: `The path tracer: for each pixel, seed the PCG generator with pixel and frame, build a jittered thin-lens camera ray (${ref(19)}), call <code>radiance()</code>, clamp fireflies, and write <code>prev + vec4(c, 1.0)</code>. The defines <code>NS</code>, <code>NB</code>, <code>NM</code> (numbers of spheres, boxes, materials) are pasted into the source by JavaScript before compiling, because GLSL arrays need sizes known at compile time (${ref(17)}).` },
        { k: 'tex', t: 'Float textures', s: 'RGBA32F × 2, ping-pong', html: `<code>makeTargets()</code> creates two <code>RGBA32F</code> textures with framebuffers, sized to the window × render scale. Their rgb channels hold the running sum, alpha the sample count. Two of them because a pass cannot read what it writes (${ref(18)}). The demo refuses to start without <code>EXT_color_buffer_float</code>, the extension that allows rendering into float textures.` },
        { k: 'show', t: 'fsShow', s: 'exposure · ACES · sRGB · dither', html: `Divides the sum by the count, multiplies by <code>2^EV</code> (the exposure slider), applies ACES (Hill’s fit, with the 1/0.6 scale) and the sRGB curve (${ref(19)}). Then it adds ±½ of an 8-bit step of noise (<code>h12</code>, a float hash): <b>dithering</b>, which hides the banding that smooth gradients like the sky would otherwise show after rounding to 256 levels.` },
        { k: 'screen', t: 'Canvas', s: '8-bit sRGB', html: `The default framebuffer. <code>preserveDrawingBuffer: true</code> keeps its contents, so “Save PNG” can read them with <code>canvas.toDataURL()</code> at any moment.` },
      ];
      const st = { sel: 'trace', t: 0 };
      let rects = [];
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
        const n = boxes.length, gap = 14, bw = (W - gap * (n + 1)) / n, bh = 66, y = 28;
        rects = boxes.map((b, i) => ({ x: gap + i * (bw + gap), y, w: bw, h: bh, k: b.k }));
        rects.forEach((r, i) => {
          const on = r.k === st.sel;
          g.fillStyle = on ? api.css('--card') : api.css('--panel'); g.fillRect(r.x, r.y, r.w, r.h);
          g.strokeStyle = on ? ray : line; g.lineWidth = on ? 2.5 : 1.2; g.strokeRect(r.x, r.y, r.w, r.h);
          api.text(g, boxes[i].t, r.x + r.w / 2, r.y + 22, ink, 'center', Math.min(13, bw / 8), 700);
          api.text(g, boxes[i].s, r.x + r.w / 2, r.y + 44, mute, 'center', Math.min(10.5, bw / 11));
          if (i < n - 1) api.arrow(g, [r.x + r.w + 2, r.y + r.h / 2], [r.x + r.w + gap - 2, r.y + r.h / 2], mute, 1.5);
        });
        const tr = rects[1], tx = rects[2];
        g.strokeStyle = nrm; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tx.x + tx.w / 2, tx.y + tx.h); g.bezierCurveTo(tx.x + tx.w / 2, tx.y + tx.h + 34, tr.x + tr.w / 2, tr.y + tr.h + 34, tr.x + tr.w / 2, tr.y + tr.h + 4); g.stroke();
        api.text(g, 'previous sum (read)', (tx.x + tr.x + tr.w) / 2 + 4, tr.y + tr.h + 34, nrm, 'center', 10);
        const k = (st.t % 1) * (n - 1), i = Math.floor(k), fr = k - i;
        if (rects[i + 1]) { const a = rects[i], b = rects[i + 1]; api.circle(g, [a.x + a.w / 2 + (b.x - a.x) * fr, y - 12], 5, null, ray); }
        api.text(g, 'one frame →', 8, 10, mute, 'left', 10);
      }, { height: 150 });
      const info = api.h('div', 'readout');
      el.append(info);
      const sel = k => { st.sel = k; info.innerHTML = api.rich(boxes.find(b => b.k === k).html); f.redraw(); };
      f.canvas.addEventListener('click', e => { const r = f.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; const hit = rects.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (hit) sel(hit.k); });
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!reduce) api.loop(dt => { st.t += dt * 0.5; f.redraw(); });
      sel('trace');
    } },
    { type: 'steps', title: 'fsTrace, function by function', items: [
      { title: 'Random numbers', html: `${pre(`uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float rnd() { seed = pcg(seed); return float(seed >> 8u) * (1.0 / 16777216.0); }
// in main():
seed = pcg(uint(ip.x) + pcg(uint(ip.y) + pcg(uFrame)));`)}<p>The PCG hash, seeded from pixel x, y and the frame number: ${ref(18)}. Exactly what the course engine prepends to your exercises, under the name <code>random()</code>.</p>` },
      { title: 'Camera ray', html: `${pre(`vec2 px = gl_FragCoord.xy + vec2(rnd(), rnd()) - 0.5;          // jitter: anti-aliasing
vec2 ndc = (2.0 * px - uRes) / uRes.y;                            // centred coordinates
vec3 dir = normalize(uCamF + (ndc.x * uCamR + ndc.y * uCamU) * uTanHalf);
vec3 ro = uCamPos, rd = dir;                                      // the pinhole ray
if (uAperture > 0.0 && uMode == 0) {
  vec3 fp = uCamPos + dir * (uFocus / dot(dir, uCamF));           // point on the focus plane
  float r = sqrt(rnd()) * uAperture, a = 2.0 * PI * rnd();        // point on the lens disc
  ro = uCamPos + uCamR * cos(a) * r + uCamU * sin(a) * r;
  rd = normalize(fp - ro);
}`)}<p>The camera basis of ${ref(4)}, centred coordinates from ${ref(17)}, jitter and the thin lens of ${ref(19)}, line for line what you wrote. The camera vectors themselves come from <code>camBasis()</code> in JavaScript: the orbit formula of ${ref(18)}. Clicking an object calls <code>pick()</code>, which traces one ray on the CPU and sets <code>cam.focus</code> to the hit distance along the view direction: click-to-focus.</p>` },
      { title: 'iSphere', html: `${pre(`float iSphere(vec3 ro, vec3 rd, vec4 s) {
  vec3 oc = ro - s.xyz;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - s.w * s.w;
  float h = b * b - c;
  if (h < 0.0) return -1.0;
  h = sqrt(h);
  float t = -b - h;
  if (t > EPS) return t;
  t = -b + h;
  return t > EPS ? t : -1.0;
}`)}<p>The ray–sphere quadratic of ${ref(5)}, simplified for a unit direction. The demo returns −1 on a miss where you returned <code>INF</code>; <code>trace()</code> checks <code>t &gt; 0.0</code>. A sphere is a <code>vec4</code>: centre in xyz, radius in w.</p>` },
      { title: 'iBox', html: `${pre(`float ca = cos(P.w), sa = sin(P.w);
vec3 o = ro - P.xyz;
vec3 lo = vec3(ca * o.x + sa * o.z, o.y, -sa * o.x + ca * o.z);   // rotate the ray into box space
vec3 ld = vec3(ca * rd.x + sa * rd.z, rd.y, -sa * rd.x + ca * rd.z);
vec3 m = 1.0 / ld;
vec3 k = abs(m) * S.xyz;
vec3 n0 = -m * lo;
vec3 t1 = n0 - k, t2 = n0 + k;                 // entry and exit t of the three slabs
float tN = max(max(t1.x, t1.y), t1.z);
float tF = min(min(t2.x, t2.y), t2.z);
if (tN > tF || tF < EPS) return;`)}<p>The slab method of ${ref(6)}: a box is the overlap of three slabs, the ray enters the box at the latest slab entry <code>tN</code> and leaves at the earliest exit <code>tF</code>. Two twists. The box is turned around the y axis by the angle <code>P.w</code>, so instead of turning the box, the code turns the <i>ray</i> the other way. That is the trick lesson 6 left as an extension, and the only new formula here: a turn by an angle mixes x and z with its cos and sin (${ref(3)}), new x = cos·x + sin·z, new z = −sin·x + cos·z, while y stays. And the box is centred at the origin of its own space with half-sizes <code>S.xyz</code>, which turns the slab formulas into <code>n0 ± k</code>. The normal is the axis whose slab produced tN, picked branch-free with <code>step()</code>, then rotated back to world space.</p>` },
      { title: 'trace', html: `${pre(`bool trace(vec3 ro, vec3 rd, out Hit h) {
  h.t = 1e20; h.m = -1; h.n = vec3(0, 1, 0);
  if (rd.y < 0.0) {
    float t = -ro.y / rd.y;
    if (t > EPS) { h.t = t; h.n = vec3(0, 1, 0); h.m = 0; }
  }
  for (int i = 0; i < NS; i++) { ... keep the nearest sphere ... }
  for (int i = 0; i < NB; i++) iBox(ro, rd, uBoxP[i], uBoxS[i], h);
  return h.m >= 0;
}`)}<p>Your <code>intersect()</code> from ${ref(6)} and ${ref(17)}: the floor plane y = 0, then every sphere and box, keeping the smallest t. Like our GPU version it returns the <i>outward</i> normal; <code>radiance()</code> flips it with <code>front</code>. Scene data arrives as uniform arrays (<code>uSph</code>, <code>uBoxP</code>, <code>uBoxS</code>), uploaded once by <code>uploadScene()</code>.</p>` },
      { title: 'Materials and the floor', html: `${pre(`struct Mat { int type; vec3 col; float rough; float ior; float disp; vec3 absorb; };
Mat getMat(int i, vec3 p) { ... if (b.w > 0.5) floorPattern(p, m); return m; }`)}<p>Three material types: 0 = diffuse with a clear coat (plastic, lacquer, concrete), 1 = metal, 2 = glass, as in ${ref(14)} and ${ref(18)}. The floor’s colour and roughness come from <code>floorPattern()</code>: tiles from <code>fract(p.xz / 1.6)</code>, mottling from <code>fbm</code> (five octaves of value noise made with Dave Hoskins’ <code>hash2</code>). A procedural texture: computed from the hit point, no image needed.</p>` },
      { title: 'sky', html: `${pre(`vec3 c = mix(uSkyZen, uSkyHor, pow(1.0 - y, 5.0));
float cs = max(dot(d, uSunDir), 0.0);
c += uSunGlow * (0.35 * pow(cs, 6.0) + 1.2 * pow(cs, 90.0));`)}<p>A gradient from zenith to horizon plus a soft glow around the sun (two cosine lobes, an artistic stand-in for atmospheric scattering). The sun disc itself is not part of <code>sky()</code>: it is added in <code>radiance()</code> with its MIS weight. In JavaScript, <code>lighting()</code> computes the sun’s radiance as irradiance divided by the disc’s solid angle 2π(1 − cos r) (${ref(10)}), and tints sun and sky towards orange as the sun sets.</p>` },
      { title: 'onb, sampleCos, sampleCone', html: `${pre(`void onb(vec3 n, out vec3 t, out vec3 b) { ... }        // Duff et al. 2017
vec3 sampleCos(vec3 n)  { r = sqrt(u1), ph = 2π u2, z = sqrt(1 − u1) }
vec3 sampleCone(vec3 d, float cmax) { ct = 1 − rnd() (1 − cmax) ... }`)}<p>A tangent frame around a normal (${ref(3)}), cosine-weighted hemisphere sampling (${ref(13)}), and uniform sampling of the sun’s cone of directions (${ref(16)}). <code>toWorld()</code> turns a local (x, y, z) into world space with that frame.</p>` },
      { title: 'GGX: D_ggx, G1, F_schlick, sampleGGX', html: `${pre(`float D_ggx(float NoH, float a2) { float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float G1(float NoX, float a2) { return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX)); }
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }
vec3 sampleGGX(vec3 n, float a2) { ct = sqrt((1 − u2) / (1 + (a2 − 1) u2)) ... }`)}<p>The microfacet model of ${ref(14)} and ${ref(15)}. Note the demo passes <code>a2 = α²</code> (with α = roughness²) instead of α, to save a multiplication.</p>` },
      { title: 'evalBsdf', html: `${pre(`if (m.type == 1) {                                        // metal
  f = F_schlick(m.col, VoH) * D * G / (4.0 * NoL * NoV);
  pdf = pdfSpec;  return;
}
float Fs = F_schlick(vec3(0.04), VoH).x;                    // clear coat, F0 = 4%
f = m.col / PI * (1.0 - Fs) + vec3(Fs * D * G / (4.0 * NoL * NoV));
pdf = PSPEC * pdfSpec + (1.0 - PSPEC) * NoL / PI;`)}<p>Returns the BSDF value and the pdf of the sampling strategy, which NEE’s MIS weight and the bounce weight both need (${ref(14)}, ${ref(15)}, ${ref(16)}). The plastic material is a <i>mixture</i>: 30% of bounces sample the GGX coat, 70% the diffuse base. Whichever was used, the correct pdf is the mixture’s pdf, the weighted sum of both, so a direction that both strategies could produce is never overcounted.</p>` },
      { title: 'Glass', html: `${pre(`if (!front) T *= exp(-m.absorb * h.t);                    // Beer–Lambert inside coloured glass
if (m.disp > 0.0) {
  if (lambda == 0.0) { lambda = 380.0 + 320.0 * rnd(); T *= spectrumRGB(lambda) / uSpecNorm; }
  float lu = lambda * 1e-3;
  ior += m.disp * (1.0 / (lu * lu) - 1.0 / (0.55 * 0.55)); // Cauchy
}
bool refl = rnd() < fresnelDielectric(c, eta);`)}<p>Exact Fresnel and Snell (${ref(9)}), random choice between reflection and refraction (${ref(18)}), absorption that grows exponentially with the distance travelled inside the glass (the Beer–Lambert law of ${ref(9)}), and the spectral code of ${ref(20)}: your <code>sampleWavelength</code> and <code>iorAt</code>, inline. For frosted glass the normal is replaced by a sampled GGX microfacet normal and the path is weighted by Walter et al.’s (2007) estimator, capped at 4 to avoid fireflies.</p>` },
      { title: 'radiance: NEE and MIS', html: `${pre(`vec3 ld = sampleCone(uSunDir, uSunCos);                    // NEE: aim at the sun
if (NoL > 0.0 && !trace(p + n * EPS, ld, sh)) {
  evalBsdf(m, n, wo, ld, f, pb);
  float w = sunPdf * sunPdf / (sunPdf * sunPdf + pb * pb);   // power heuristic
  L += T * f * uSunRad * NoL / sunPdf * w;
}
...
if (dot(rd, uSunDir) > uSunCos) {                           // a bounce flew into the sun
  float w = lastNEE ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0;
  env += uSunRad * w;
}`)}<p>The loop with throughput <code>T</code> (${ref(18)}), next event estimation and the power heuristic (${ref(16)}). <code>lastNEE</code> plays the role of our <code>lastPdf &gt; 0</code>: after glass or a perfect mirror there was no NEE, so the sun counts fully. Perfect mirrors (<code>rough &lt; 0.03</code>) skip the GGX machinery and just reflect, weighted by Schlick.</p>` },
      { title: 'Russian roulette', html: `${pre(`if (b >= 3) {
  float q = min(max(T.r, max(T.g, T.b)), 0.95);
  if (rnd() > q) break;
  T /= q;
}`)}<p>After three bounces, a path survives with probability q equal to its brightest throughput channel (at most 95%), and survivors are boosted by 1/q so the average is unchanged: ${ref(13)}.</p>` },
      { title: 'main: accumulate', html: `${pre(`vec3 c = radiance(ro, rd);
if (any(isnan(c)) || any(isinf(c))) c = vec3(0);
float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
if (lum > 150.0) c *= 150.0 / lum;                         // firefly clamp
vec4 prev = uFrame == 0u ? vec4(0) : texelFetch(uPrev, ip, 0);
outColor = prev + vec4(c, 1.0);`)}<p>A NaN guard (one bad sample would poison a pixel’s sum forever), the firefly clamp, and progressive accumulation into the float texture (${ref(18)}). The view modes “Surface normals” and “Albedo” (<code>uMode</code> 1 and 2) return early from <code>radiance()</code> with debug colours, exactly the “debug by colour” trick of ${ref(17)}.</p>` },
    ] },
    { type: 'text', html: `<p>One idea in <code>evalBsdf</code> is new: a sampler that is a <b>mixture</b>. Plastic flips a coin, then samples either the glossy coat or the diffuse base. Which pdf do you divide by? Try both on a one-dimensional toy, where the true answer is known.</p>` },
    { type: 'widget', title: 'Two samplers, one pdf', caption: 'We estimate the area under f (black), which is exactly 1.8. Strategy A (grey) picks x uniformly in [0, 1]; strategy B (blue) picks x only in [0.6, 0.8], where f is high. Each sample uses A with probability 0.7 and B with 0.3. The violet line is the pdf of the whole mixture. Compare dividing by the pdf of the branch that fired with dividing by the mixture pdf.', setup(el, api) {
      const PA = 0.7, B0 = 0.6, B1 = 0.8, pB = 1 / (B1 - B0), TRUE = 1 + 4 * (B1 - B0);
      const fx = x => x >= B0 && x < B1 ? 5 : 1;
      const pdfA = () => 1, pdfB = x => x >= B0 && x < B1 ? pB : 0, pdfMix = x => PA * pdfA(x) + (1 - PA) * pdfB(x);
      const st = { mode: 'branch', sum: 0, n: 0, last: [] };
      const add = k => {
        for (let i = 0; i < k; i++) {
          const useA = Math.random() < PA, x = useA ? Math.random() : B0 + (B1 - B0) * Math.random();
          const p = st.mode === 'mix' ? pdfMix(x) : (useA ? pdfA(x) : pdfB(x));
          const v = fx(x) / p;
          st.sum += v; st.n++; st.last.push({ x, useA, p, v });
        }
        st.last = st.last.slice(-60);
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), nrm = api.css('--nrm'), vio = api.css('--vio'), ray = api.css('--ray'), line = api.css('--line');
        const pl = 30, pr = W - 14, pt = 14, pb = H - 70, X = x => pl + x * (pr - pl), Y = v => pb - v / 5.5 * (pb - pt);
        api.line(g, [pl, pb], [pr, pb], line, 1);
        [0, 1, 5].forEach(v => api.text(g, String(v), pl - 6, Y(v), mute, 'right', 10));
        const curve = (fn, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); for (let i = 0; i <= 400; i++) { const x = i / 400; i ? g.lineTo(X(x), Y(fn(Math.min(x, 0.9999)))) : g.moveTo(X(x), Y(fn(x))); } g.stroke(); g.setLineDash([]); };
        g.fillStyle = ink; g.globalAlpha = 0.08; g.fillRect(X(0), Y(1), X(1) - X(0), pb - Y(1)); g.fillRect(X(B0), Y(5), X(B1) - X(B0), Y(1) - Y(5)); g.globalAlpha = 1;
        curve(fx, ink, 2.2);
        curve(pdfA, mute, 1.5, [5, 4]);
        curve(pdfB, nrm, 1.5, [5, 4]);
        curve(pdfMix, vio, 2);
        st.last.forEach(s => api.line(g, [X(s.x), pb + 4], [X(s.x), pb + 14], s.useA ? mute : nrm, 1.5));
        api.text(g, 'f', X(0.3), Y(1) - 10, ink, 'center', 12, 700);
        api.text(g, 'mixture pdf', X(0.7), Y(pdfMix(0.7)) - 10, vio, 'center', 11, 600);
        const avg = st.n ? st.sum / st.n : 0, by = H - 34, bw = pr - pl, sc = v => Math.min(1, v / (TRUE * 1.5)) * bw;
        g.fillStyle = line; g.fillRect(pl, by, bw, 14);
        g.fillStyle = Math.abs(avg - TRUE) < 0.05 ? api.css('--ok') : ray; g.fillRect(pl, by, sc(avg), 14);
        api.line(g, [pl + sc(TRUE), by - 4], [pl + sc(TRUE), by + 18], ink, 2);
        api.text(g, `average ${avg.toFixed(3)}`, pl + 4, by + 7, ink, 'left', 11, 600);
        api.text(g, `true area ${TRUE.toFixed(1)}`, pl + sc(TRUE) + 4, by - 9, ink, 'left', 10);
      }, { height: 280 });
      const ro = api.readout(el);
      const upd = () => {
        f.redraw();
        const s = st.last[st.last.length - 1];
        ro.innerHTML = `${st.n.toLocaleString()} samples · average f/pdf = <b>${(st.n ? st.sum / st.n : 0).toFixed(3)}</b>, true area ${TRUE.toFixed(1)}` + (s ? `<br>last sample: strategy ${s.useA ? 'A' : 'B'}, x = ${s.x.toFixed(3)}, f = ${fx(s.x)}, ` +
          (st.mode === 'mix' ? `mixture pdf = ${PA}·${pdfA(s.x)} + ${(1 - PA).toFixed(1)}·${pdfB(s.x)} = ${s.p.toFixed(2)}` : `pdf of strategy ${s.useA ? 'A' : 'B'} alone = ${s.p.toFixed(2)}`) + ` → f / pdf = <b>${s.v.toFixed(3)}</b>` : '');
      };
      const clear = () => { st.sum = 0; st.n = 0; st.last = []; };
      const c = api.controls(el);
      c.select({ label: 'Divide by', options: [['branch', 'the pdf of the branch that fired'], ['mix', 'the mixture pdf']], value: st.mode, onChange: v => { st.mode = v; clear(); upd(); } });
      c.button({ label: '+100 samples', primary: true, onClick: () => { add(100); upd(); } });
      c.button({ label: '+10000 samples', onClick: () => { add(10000); upd(); } });
      c.button({ label: 'Reset', onClick: () => { clear(); upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'try', html: '<p>With “the branch that fired”, add 10,000 samples several times: the average settles near 1.56, not 1.8. The x values between 0.6 and 0.8 can come from <i>both</i> strategies, so how often they really appear is set by the mixture, not by either branch alone. Dividing by one branch’s pdf gives those samples the wrong weight. Switch to the mixture pdf: the average goes to 1.8.</p>' },
    { type: 'quiz', q: 'In the demo, the plastic material picks the GGX coat with probability 0.3 and the diffuse base with 0.7. Why does <code>evalBsdf</code> return <code>pdf = 0.3·pdfSpec + 0.7·NoL/π</code> even when the diffuse branch was chosen?', options: [
      { text: 'To make the image brighter', why: 'A pdf only normalises; the right pdf makes the estimate unbiased, not brighter.' },
      'Because the same direction could have been produced by either branch, so its true probability density is the mixture of both',
      { text: 'Because GLSL cannot return different values from different branches', why: 'It can; this is a mathematical choice, not a language limitation.' },
    ], answer: 1, explain: 'The sampler as a whole is “with 30% GGX, else cosine”. Its density for direction ω is 0.3·p<sub>GGX</sub>(ω) + 0.7·p<sub>cos</sub>(ω), no matter which branch actually fired. Dividing by only the chosen branch’s pdf would count directions that both branches can produce twice.' },
    { type: 'callout', kind: 'tip', title: 'Make it yours', html: `<p>Now that you can read it, change it: add a sphere to <code>SPHERES</code> (and a material to <code>MATS</code>), give the crystal real BK7 dispersion (<code>disp: 0.0042</code>), add a second light, or port the hexagonal bokeh you tried in ${ref(19)}. The playground lesson at the end of the course gives you a full GPU path tracer to edit in place.</p>` },

    { type: 'h', text: 'The whole journey' },
    { type: 'text', html: `<p>Three lessons ago your shaders drew a gradient. Now you have written, on the GPU, a progressive spectral path tracer with physically based materials, next event estimation with multiple importance sampling, a thin-lens camera, filmic tone mapping and dispersion. Every one of those words is something you have derived, played with and coded. That is the core of every production renderer; what remains is scale.</p>` },
    { type: 'recap', items: [
      'Light is a [[spectrum]]; colour is what the [[colour matching functions]] make of it: X, Y, Z = ∫ S·x̄, ∫ S·ȳ, ∫ S·z̄, then three fixed weighted sums (a 3 × 3 matrix) give linear sRGB.',
      'Pure spectral colours are outside the sRGB [[gamut]] (negative components); averages of many wavelengths are fine.',
      '[[dispersion|Dispersion]]: n depends on λ, [[cauchy|Cauchy]] n = A + B/λ²; violet bends more than red.',
      'A spectral path commits to one random wavelength at its first dispersive surface, weight spectrumRGB(λ) / SPEC_NORM, so white stays white.',
      'Your demo: a JavaScript loop, a trace shader that adds one sample per pixel into ping-pong float textures, and a display shader with exposure, ACES, sRGB and dithering.',
      'Every function in it, from <code>pcg</code> to <code>radiance</code>, is something you have now written yourself.',
    ] },
    { type: 'text', html: `<p><b>Next: going pro.</b> Real scenes are millions of triangles, not eight spheres. The next lesson shows how production renderers find the nearest triangle among millions in a few dozen steps (BVHs), how textures and normal maps add detail, and how denoisers turn 16 noisy samples into a clean frame.</p>` },
  ],
});
}
