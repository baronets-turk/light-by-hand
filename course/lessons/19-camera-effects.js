{
Course.glossary({
  'anti-aliasing': 'Removing the staircase look of edges by making a pixel’s colour the average over its whole area instead of the colour at its centre.',
  'jitter': 'A small random offset. Jittering the ray inside the pixel each frame turns progressive accumulation into anti-aliasing for free.',
  'depth of field': 'The range of distances that look sharp in a photograph. Objects nearer or farther than the focus distance are blurred.',
  'thin lens': 'The simplest camera lens model: a flat disc that bends every ray through a point at the focus distance onto one point of the image.',
  'aperture': 'The opening of the lens. In a path tracer, the radius of the disc on which ray origins are chosen. Bigger aperture = shallower depth of field.',
  'circle of confusion': 'The blur disc that one point out of focus turns into. Its size grows with the aperture and with the distance from the focus plane.',
  'exposure': 'How much the camera scales the light before it is turned into an image, measured in stops: +1 stop doubles the light.',
  'stop': 'A factor of two in light. +3 stops = ×8, −2 stops = ×¼. Photographers count exposure, aperture and shutter in stops.',
  'hdr': 'High dynamic range: light values that go far beyond 1.0. A path tracer naturally produces HDR values (the sun is thousands of times brighter than a shadow).',
  'tone mapping': 'A curve that squeezes the unlimited range of HDR light into the 0..1 range of a screen, gracefully instead of clipping.',
  'aces': 'Academy Color Encoding System: the film industry’s colour standard. Its filmic tone curve (or a fitted approximation of it) is the default in games and renderers.',
  'srgb': 'The standard encoding of screen colours: linear light values are raised to roughly the power 1/2.2 so that the 256 levels per channel are spent where eyes notice differences.',
});

const pre = s => '<pre style="background:var(--code);padding:10px 12px;border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.5;margin:8px 0">' + s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</pre>';

const SCENE = `const float INF = 1e30;
const float EPS = 1e-3;
struct Hit { float t; vec3 p; vec3 n; int mat; };
struct Material { vec3 color; int type; float rough; float ior; };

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
const int NSPH = 4;
const vec4 SPHERES[NSPH] = vec4[NSPH](
  vec4( 0.0, 1.0,  0.0, 1.0), vec4(-2.2, 0.7, 0.6, 0.7), vec4(2.1, 0.6, 0.8, 0.6), vec4(0.9, 0.35, 2.0, 0.35));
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
  m.type = 0; m.rough = 1.0; m.ior = 1.5;
  if (id == 0) { float k = mod(floor(p.x) + floor(p.z), 2.0); m.color = mix(vec3(0.6), vec3(0.38), k); }
  else if (id == 1) { m.type = 2; m.color = vec3(1.0); }
  else if (id == 2) { m.type = 1; m.color = vec3(1.0, 0.78, 0.34); m.rough = 0.25; }
  else if (id == 3) m.color = vec3(0.75, 0.1, 0.08);
  else { m.type = 1; m.color = vec3(0.95, 0.95, 0.93); m.rough = 0.02; }
  return m;
}
void onb(vec3 n, out vec3 t, out vec3 b) {
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / (s + n.z);
  float c = n.x * n.y * a;
  t = vec3(1.0 + s * n.x * n.x * a, s * c, -s * n.x);
  b = vec3(c, s + n.y * n.y * a, -n.y);
}
vec3 toWorld(vec3 v, vec3 n) { vec3 t, b; onb(n, t, b); return v.x * t + v.y * b + v.z * n; }
vec3 sampleCosine(vec3 n) {
  float u1 = random(), u2 = random(), r = sqrt(u1), phi = 2.0 * PI * u2;
  return normalize(toWorld(vec3(r * cos(phi), r * sin(phi), sqrt(max(0.0, 1.0 - u1))), n));
}
vec3 sampleGGX(vec3 n, float alpha) {
  float a2 = alpha * alpha, u1 = random(), u2 = random();
  float ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2)), st = sqrt(max(0.0, 1.0 - ct * ct)), phi = 2.0 * PI * u1;
  return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), n));
}
vec3 sampleCone(vec3 dir, float cosMax) {
  float ct = 1.0 - random() * (1.0 - cosMax), st = sqrt(max(0.0, 1.0 - ct * ct)), phi = 2.0 * PI * random();
  return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), dir));
}
float G1(float NoX, float alpha) { float a2 = alpha * alpha; return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX)); }
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }
float fresnelDielectric(float ci, float eta) {
  float s2 = eta * eta * (1.0 - ci * ci);
  if (s2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s2);
  float rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}
vec3 sky(vec3 d) { float y = max(d.y, 0.0); return mix(vec3(0.22, 0.27, 0.36), vec3(0.04, 0.1, 0.3), sqrt(y)); }
const vec3 SUN_DIR = vec3(-0.5500, 0.5736, 0.6070);
const float SUN_COS = 0.99939;
const vec3 SUN_RAD = vec3(800.0, 740.0, 640.0);

// Lesson 18's path tracer: diffuse + GGX metal + glass, sun via NEE and MIS.
vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS)), lastPdf = 0.0;
  for (int bounce = 0; bounce < 10; bounce++) {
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
        float bp = NoL / PI;
        L += T * (m.color / PI) * SUN_RAD * NoL / sunPdf * (sunPdf * sunPdf / (sunPdf * sunPdf + bp * bp));
      }
      T *= m.color;
      d = sampleCosine(n);
      lastPdf = dot(n, d) / PI;
      o = h.p + EPS * n;
    } else if (m.type == 1) {
      float alpha = max(m.rough * m.rough, 1e-3);
      vec3 hv = sampleGGX(n, alpha), wi = reflect(d, hv);
      float NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
      if (NoL <= 0.0 || VoH <= 0.0) break;
      T *= F_schlick(m.color, VoH) * G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH);
      d = wi; o = h.p + EPS * n; lastPdf = 0.0;
    } else {
      float eta = front ? 1.0 / m.ior : m.ior;
      float F = fresnelDielectric(dot(wo, n), eta);
      vec3 wt = refract(d, n, eta);
      if (random() < F || dot(wt, wt) == 0.0) { d = reflect(d, n); o = h.p + EPS * n; }
      else { d = wt; o = h.p - EPS * n; }
      lastPdf = 0.0;
    }
  }
  return L;
}

// Lesson 4's makeCamera, in GLSL.
struct Camera { vec3 pos; vec3 forward; vec3 right; vec3 up; float tanHalf; };
Camera makeCamera(vec3 pos, vec3 lookAt, float fovDeg) {
  Camera c;
  c.pos = pos;
  c.forward = normalize(lookAt - pos);
  c.right = normalize(cross(c.forward, vec3(0.0, 1.0, 0.0)));
  c.up = cross(c.right, c.forward);
  c.tanHalf = tan(radians(fovDeg) * 0.5);
  return c;
}
// Lesson 18's orbit camera (drag the image).
Camera orbitCamera() {
  float yaw = 0.5, pitch = 0.25;
  if (iMouse.x > 0.0 || iMouse.y > 0.0) {
    yaw = 2.0 * PI * (iMouse.x / iResolution.x) - PI;
    pitch = 0.05 + 1.3 * (iMouse.y / iResolution.y);
  }
  vec3 target = vec3(0.0, 0.7, 0.5);
  return makeCamera(target + 7.0 * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)), target, 40.0);
}

vec3 clampFireflies(vec3 c) {
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return lum > 50.0 ? c * (50.0 / lum) : c;
}`;

const LENS_STARTER = `const float APERTURE = 0.15;   // lens radius, in scene units
const float FOCUS = 5.4;        // distance (along forward) of the plane that is sharp: the silver ball

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  Camera cam = orbitCamera();

  vec2 px = fragCoord + vec2(random(), random()) - 0.5;   // jitter (done)
  vec2 p = (2.0 * px - iResolution.xy) / iResolution.y;
  vec3 d = normalize(cam.forward + cam.tanHalf * (p.x * cam.right + p.y * cam.up));
  vec3 o = cam.pos;

  // TODO (depth of field): find where this pinhole ray meets the focus plane,
  //   pick a random point on the lens disc (radius APERTURE, in the right/up plane),
  //   and shoot from there through the focus point.

  fragColor = vec4(clampFireflies(radiance(o, d)), 1.0);
}`;

const EDGE_TEST = `
// A test strip for anti-aliasing: a vertical edge at x = 32.25 pixels, white on the left.
// It cuts pixel column 32 (which spans 32.0 .. 33.0) at one quarter of its width.
vec3 edgeTest(vec2 px) { return vec3(px.x < 32.25 ? 1.0 : 0.0); }`;

const AA_BODY = `
  if (fragCoord.x < 64.0 && fragCoord.y < 16.0) {   // the test strip in the bottom-left corner
    fragColor = vec4(edgeTest(px), 1.0);
    return;
  }
  vec2 p = (2.0 * px - iResolution.xy) / iResolution.y;
  vec3 d = normalize(cam.forward + cam.tanHalf * (p.x * cam.right + p.y * cam.up));
  fragColor = vec4(clampFireflies(radiance(cam.pos, d)), 1.0);
}`;

const AA_STARTER = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  Camera cam = orbitCamera();

  // TODO: jitter: add a random offset in [-0.5, 0.5) to both coordinates
  vec2 px = fragCoord;
` + AA_BODY;

const AA_SOLUTION = `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  Camera cam = orbitCamera();

  vec2 px = fragCoord + vec2(random(), random()) - 0.5;   // a new random point inside the pixel every frame
` + AA_BODY;

const LENS_SOLUTION = `const float APERTURE = 0.15;   // lens radius, in scene units
const float FOCUS = 5.4;        // distance (along forward) of the plane that is sharp: the silver ball

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  Camera cam = orbitCamera();

  // 1. Anti-aliasing: a random point inside the pixel, a new one every frame.
  vec2 px = fragCoord + vec2(random(), random()) - 0.5;
  vec2 p = (2.0 * px - iResolution.xy) / iResolution.y;
  vec3 d = normalize(cam.forward + cam.tanHalf * (p.x * cam.right + p.y * cam.up));

  // 2. Thin lens: the pinhole ray meets the focus plane at distance FOCUS along forward.
  vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));
  float r = APERTURE * sqrt(random());           // sqrt: uniform over the disc's area
  float a = 2.0 * PI * random();
  vec3 o = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);
  d = normalize(focusPoint - o);

  fragColor = vec4(clampFireflies(radiance(o, d)), 1.0);
}`;

const CHART_HELP = `const float EXPOSURE = 0.0;    // extra stops for the whole chart: try -2.0 and +2.0

// The test chart: x = exposure from -4 to +6 stops around middle grey (0.18).
// Three bands, bottom to top: ACES, Reinhard, plain clipping. Each band: orange below, grey above.
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float ev = mix(-4.0, 6.0, uv.x) + EXPOSURE;
  int band = int(uv.y * 3.0);
  float inBand = fract(uv.y * 3.0);
  vec3 base = inBand > 0.5 ? vec3(0.18) : vec3(0.3853, 0.1349, 0.0231);   // both have luminance 0.18
  vec3 hdr = base * exp2(ev);

  vec3 c;
  if (band == 2) c = clamp(hdr, 0.0, 1.0);
  else if (band == 1) c = tonemapReinhard(hdr);
  else c = tonemapACES(hdr);
  c = toSRGB(c);

  if (inBand < 0.015 || inBand > 0.985) c = vec3(0.0);                      // band separators
  if (inBand < 0.08 && abs(fract(ev + 0.5) - 0.5) < 0.02) c = vec3(0.5);   // a tick at every whole stop
  fragColor = vec4(c, 1.0);
}`;

const CHART_STARTER = `// TODO: x / (1 + x), per channel
vec3 tonemapReinhard(vec3 x) {
  return x;
}

// TODO: Narkowicz's ACES fit: (x (2.51 x + 0.03)) / (x (2.43 x + 0.59) + 0.14), clamped to 0..1
vec3 tonemapACES(vec3 x) {
  return x;
}

// TODO: sRGB encoding: 12.92 c below 0.0031308, else 1.055 c^(1/2.4) - 0.055 (clamp c to 0..1 first)
vec3 toSRGB(vec3 c) {
  return c;
}

` + CHART_HELP;

const CHART_SOLUTION = `vec3 tonemapReinhard(vec3 x) {
  return x / (1.0 + x);
}

vec3 tonemapACES(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  vec3 lo = 12.92 * c;
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(0.0031308, c));       // step: 0 below the threshold, 1 above
}

` + CHART_HELP;

const TM_PRELUDE = `// An HDR test chart: x from 0 to width spans exposures from -4 to +8 stops around middle grey 0.18.
// Rows: neutral grey, a saturated orange flame, a sky blue. Values go far above 1.
function hdrChart(x, y, h) {
  var ev = -4 + 12 * x / width;
  var base = [[0.18, 0.18, 0.18], [0.3853, 0.1349, 0.0231], [0.07, 0.17, 0.62]][Math.min(2, Math.floor(3 * y / h))];
  var k = Math.pow(2, ev);
  return [base[0] * k, base[1] * k, base[2] * k];
}`;

Course.lesson({
  id: 'camera-effects',
  num: 19,
  part: 'The GPU',
  title: 'A real camera: edges, focus and film',
  minutes: 60,
  summary: 'Your renders look computer-made: hard jagged edges, everything sharp, and light simply cut off at 1.0. Real cameras average over each pixel, focus through a lens, and compress light like film. You add all three.',
  goals: [
    'explain [[anti-aliasing]] as an average over the pixel area, and get it for free with [[jitter]]',
    'add [[depth of field]] with a [[thin lens]]: [[aperture]], focus distance, [[circle of confusion]]',
    'measure [[exposure]] in [[stop|stops]] and turn [[hdr|HDR]] light into screen values with [[tone mapping]] (Reinhard, [[aces|ACES]])',
    'apply the [[srgb|sRGB]] encoding at the very end, and know why the order of these steps matters',
  ],
  blocks: [
    { type: 'h', text: 'A pixel is a little square, not a point' },
    { type: 'text', html: `<p>The GPU path tracer of lesson 18 shoots every ray through the pixel’s exact centre. A pixel near the edge of a sphere is then either fully “sphere” or fully “floor”, nothing in between, and edges become staircases. A camera sensor does not work like that: each sensor cell collects all the light that falls on its little square. Its value is the <b>average</b> of the image over the pixel’s area.</p>
<p>You have met the cure before. <a href="?lesson=sampling">Lesson 13</a> called it [[anti-aliasing]], and your CPU path tracers since lesson 12 already aimed each ray at <code>x + random() - 0.5</code>. Here is why that one line is enough. An average over an area is an integral, and you compute integrals with Monte Carlo: pick random points inside the pixel, trace a ray through each, average. Our renderer is <i>already</i> averaging many samples per pixel over time. If every frame shoots through a different random point of the pixel ([[jitter]]), anti-aliasing comes for free, with zero extra cost.</p>` },
    { type: 'widget', title: 'Coverage of a pixel', caption: 'A magnified 10 × 6 pixel patch with a dark shape whose edge you can drag (the two handles). Each pixel’s grey level is its estimated coverage. Dots show where the samples landed: orange when they hit the shape. Hover a pixel to read its numbers. Compare one centre sample with many jittered ones.', setup(el, api) {
      const PW = 10, PH = 6;
      const st = { a: [0.8, 5.6], b: [9.3, 0.6], mode: 'centre', n: 16, seed: 1, hov: null };
      let cells = [];
      let rnd = 1;
      const rand = () => { rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0; return rnd / 4294967296; };
      const inside = (x, y) => { const ax = st.a[0], ay = st.a[1], bx = st.b[0], by = st.b[1]; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0; };
      let geo = null;
      const samples = (i, j) => {
        const s = [];
        if (st.mode === 'centre') s.push([i + 0.5, j + 0.5]);
        else if (st.mode === 'grid') { const k = Math.round(Math.sqrt(st.n)); for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) s.push([i + (u + 0.5) / k, j + (v + 0.5) / k]); }
        else for (let q = 0; q < st.n; q++) s.push([i + rand(), j + rand()]);
        return s;
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        rnd = st.seed * 7919 + 17;
        const cell = Math.min((W - 20) / PW, (H - 20) / PH), x0 = (W - cell * PW) / 2, y0 = 10;
        geo = { x0, y0, cell };
        let err = 0;
        const dots = [];
        cells = [];
        for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
          const s = samples(i, j);
          let hit = 0; s.forEach(p => { const h = inside(p[0], p[1]); if (h) hit++; dots.push([p[0], p[1], h]); });
          const est = hit / s.length;
          let tr = 0; for (let u = 0; u < 24; u++) for (let v = 0; v < 24; v++) if (inside(i + (u + 0.5) / 24, j + (v + 0.5) / 24)) tr++;
          cells.push({ s, hit, est, tr: tr / 576 });
          err += Math.abs(est - tr / 576);
          const gv = Math.round(255 * Math.pow(0.92 - 0.82 * est, 1 / 2.2));
          g.fillStyle = `rgb(${gv},${gv},${Math.min(255, gv + 6)})`;
          g.fillRect(x0 + i * cell, y0 + j * cell, cell - 1, cell - 1);
        }
        const ray = api.css('--ray'), nrm = api.css('--nrm');
        dots.forEach(([x, y, h]) => api.circle(g, [x0 + x * cell, y0 + y * cell], st.mode === 'centre' ? 3.5 : 2.2, null, h ? ray : nrm));
        const A = [x0 + st.a[0] * cell, y0 + st.a[1] * cell], B = [x0 + st.b[0] * cell, y0 + st.b[1] * cell];
        api.line(g, A, B, api.css('--vio'), 1.5, [5, 4]);
        api.knob(g, A, api.css('--vio')); api.knob(g, B, api.css('--vio'));
        f.err = err / (PW * PH);
        let hv = 'Hover a pixel to see its samples counted.';
        if (st.hov) {
          const [hi, hj] = st.hov, cl = cells[hj * PW + hi];
          g.strokeStyle = api.css('--ink'); g.lineWidth = 2.5; g.strokeRect(x0 + hi * cell, y0 + hj * cell, cell - 1, cell - 1);
          const p0 = cl.s[0], xi = [p0[0] - hi, p0[1] - hj];
          hv = `pixel (${hi}, ${hj}): <b>${cl.hit}</b> of ${cl.s.length} samples inside → estimated coverage ${cl.hit} / ${cl.s.length} = <b>${cl.est.toFixed(3)}</b> · true coverage ${cl.tr.toFixed(3)}<br>` +
            (st.mode === 'jitter' ? `its first sample: u₁ = ${xi[0].toFixed(3)}, u₂ = ${xi[1].toFixed(3)} → offset from the centre (u₁ − ½, u₂ − ½) = (${(xi[0] - 0.5).toFixed(3)}, ${(xi[1] - 0.5).toFixed(3)})` : st.mode === 'centre' ? 'one sample at offset (0, 0): the coverage can only be 0 or 1' : `a fixed grid: the same offsets in every pixel and every frame`);
        }
        if (ro) ro.innerHTML = `average |estimated − true coverage| per pixel: <b>${f.err.toFixed(3)}</b> · ${st.mode === 'centre' ? '1 sample' : (st.mode === 'grid' ? Math.round(Math.sqrt(st.n)) ** 2 : st.n) + ' samples'} per pixel<br>${hv}`;
      }, { height: 300 });
      const ro = api.readout(el);
      f.canvas.addEventListener('pointermove', e => {
        if (!geo) return;
        const r = f.canvas.getBoundingClientRect();
        const i = Math.floor((e.clientX - r.left - geo.x0) / geo.cell), j = Math.floor((e.clientY - r.top - geo.y0) / geo.cell);
        const nh = i >= 0 && j >= 0 && i < PW && j < PH ? [i, j] : null;
        if (String(nh) !== String(st.hov)) { st.hov = nh; f.redraw(); }
      });
      api.drag(f, () => geo ? [
        { x: geo.x0 + st.a[0] * geo.cell, y: geo.y0 + st.a[1] * geo.cell, set: (x, y) => { st.a = [(x - geo.x0) / geo.cell, (y - geo.y0) / geo.cell]; } },
        { x: geo.x0 + st.b[0] * geo.cell, y: geo.y0 + st.b[1] * geo.cell, set: (x, y) => { st.b = [(x - geo.x0) / geo.cell, (y - geo.y0) / geo.cell]; } },
      ] : []);
      const c = api.controls(el);
      c.select({ label: 'Samples', options: [['centre', 'one ray through the centre'], ['grid', 'regular grid'], ['jitter', 'random (jittered)']], value: 'centre', onChange: v => { st.mode = v; f.redraw(); } });
      c.slider({ label: 'samples per pixel', min: 1, max: 64, step: 1, value: 16, format: v => String(v), onInput: v => { st.n = v; f.redraw(); } });
      c.button({ label: 'New random samples', onClick: () => { st.seed++; f.redraw(); } });
    } },
    { type: 'callout', kind: 'intuition', title: 'Why random beats a regular grid', html: `<p>A regular grid of 4 × 4 samples gives 17 possible coverage values, and for edges that line up with the grid it can still be visibly wrong in a repeating pattern. Random positions trade that pattern for noise, which keeps falling as samples accumulate and which the eye forgives much more easily. Production renderers use the stratified points of lesson 13 (one random point per grid cell, which that lesson also called “jittered”) or low-discrepancy points: random, but spread evenly. In this lesson “jitter” means only the plain random offset inside the pixel.</p>` },
    { type: 'text', html: `<p>What the widget counted, written as a formula: a pixel’s value is the average of the image over its little square, and we estimate that average with random points inside it. Each sample needs two fresh random numbers between 0 and 1, u₁ and u₂ as in lesson 11, one per axis. Subtracting ½ turns each into an offset between −½ and +½, centred on the pixel.</p>` },
    { type: 'math', formula: 'pixel = (1 / area) ∫<sub>pixel</sub> L(x, y) dx dy  ≈  (1/N) Σ L(x<sub>c</sub> + <span class="hl">u₁ − ½</span>, y<sub>c</sub> + <span class="hl">u₂ − ½</span>)', legend: [
      ['L(x, y)', 'the radiance seen through the image point (x, y)'],
      ['∫<sub>pixel</sub> … dx dy', 'add up over every point of the pixel’s square (an integral over an area, like the square you threw darts at in lesson 11)'],
      ['area', 'the pixel’s area: 1 in pixel units, so dividing by it changes nothing here'],
      ['x<sub>c</sub>, y<sub>c</sub>', 'the pixel’s centre, which is what fragCoord holds (for example 32.5, 8.5)'],
      ['u₁, u₂', 'two fresh random numbers in [0, 1) per sample, so the offset is in [−½, ½)'],
      ['Σ, N', 'the sum over all samples, and their number: the frames accumulated so far'],
    ] },
    { type: 'code', id: 'aa-dof', lang: 'glsl', title: 'Jittered pixels', canvas: [480, 270], accumulate: true, samplesPerFrame: 8, probeFrame: 512,
      glslPrelude: SCENE + EDGE_TEST,
      task: `<p>The whole path tracer from lesson 18 is in the read-only code, plus a <code>Camera</code> struct (<code>pos</code>, <code>forward</code>, <code>right</code>, <code>up</code>, <code>tanHalf</code>) and <code>orbitCamera()</code>. Add [[anti-aliasing]]: before computing <code>p</code>, add a random offset in [−0.5, 0.5) to both coordinates of <code>fragCoord</code>.</p>
<p>The bottom-left corner shows a small test strip: an edge at x = 32.25 pixels, white on its left. Pixel column 32 covers x from 32 to 33, so a quarter of it is white. Without jitter its centre (32.5) is on the dark side and the column is black. With jitter it settles at coverage 0.25. Zoom in on the strip, then look at the edges of the balls.</p>`,
      starter: AA_STARTER,
      solution: AA_SOLUTION,
      hints: ['<code>random()</code> is in [0, 1); <code>random() - 0.5</code> is in [−0.5, 0.5).', 'Two at once: <code>vec2 px = fragCoord + vec2(random(), random()) - 0.5;</code>'],
      slots: [
        { find: `  // TODO: jitter: add a random offset in [-0.5, 0.5) to both coordinates
  vec2 px = fragCoord;`, options: ['vec2 px = fragCoord + vec2(random(), random()) - 0.5;', 'vec2 px = fragCoord + vec2(random(), random());', 'vec2 px = fragCoord + 2.0 * vec2(random(), random()) - 1.0;', 'vec2 px = floor(fragCoord) + vec2(random(), random()) - 0.5;'] },
      ],
      probes: [
        { at: [0.0677083, 0.0314815], rgb: [0.594, 0.594, 0.594], tol: 0.07, msg: 'test strip, pixel column 32: a quarter covered, so its average is 0.25 (0.59 on screen after the display curve)' },
        { at: [0.0656250, 0.0314815], rgb: [0.888, 0.888, 0.888], tol: 0.03, msg: 'test strip, column 31: fully on the white side' },
        { at: [0.0697917, 0.0314815], rgb: [0, 0, 0], tol: 0.03, msg: 'test strip, column 33: fully on the dark side' },
      ] },

    { type: 'h', text: 'Depth of field with a thin lens' },
    { type: 'text', html: `<p>A pinhole camera sees everything sharp. Real cameras gather light through a lens with a finite opening, the [[aperture]], and only one distance, the focus distance, is perfectly sharp. A point nearer or farther is smeared into a little disc, the [[circle of confusion]]. That is [[depth of field]], and it is the single strongest cue that tells your eye “this is a photograph”.</p>
<p>The [[thin lens]] model gives a simple rule for a path tracer: all rays that leave from anywhere on the lens and pass through the same point of the <b>focus plane</b> belong to the same pixel. Look at it from the side before any code.</p>` },
    { type: 'widget', title: 'Thin lens, side view', caption: 'The lens is on the left, the dashed line is the focus plane. “One pixel’s rays”: the dashed ray is the pinhole ray of one pixel; every lens ray of that pixel passes through the same focus point. “One object point”: drag the point; the orange bar on the focus plane is its blur disc. Vertical scale is exaggerated so the lens is visible.', setup(el, api) {
      const st = { mode: 'pixel', a: 0.15, F: 5.4, s: 9, h: 0.5, py: 0.5 };
      const MAXD = 14, TH = Math.tan(20 * Math.PI / 180);
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), vio = api.css('--vio');
        const VS = st.mode === 'pixel' ? 1.5 : 5;
        const x0 = 50, sx = (W - x0 - 20) / MAXD, cy = H / 2, sy = sx * VS;
        const X = x => x0 + x * sx, Y = y => cy - y * sy;
        geo = { X, Y, sx, sy, x0, cy };
        api.line(g, [X(0), cy], [X(MAXD), cy], api.css('--line'), 1);
        g.fillStyle = nrm; g.globalAlpha = 0.3; g.beginPath(); g.ellipse(X(0), cy, 6, Math.max(1, st.a * sy), 0, 0, 7); g.fill(); g.globalAlpha = 1;
        api.line(g, [X(0), Y(st.a)], [X(0), Y(-st.a)], nrm, 3);
        api.text(g, 'lens', X(0), Y(st.a) - 12, nrm, 'center', 12, 600);
        api.line(g, [X(st.F), 14], [X(st.F), H - 14], mute, 1.5, [6, 5]);
        api.text(g, `focus plane F = ${st.F.toFixed(1)}`, X(st.F), H - 6, mute, 'center', 11);
        if (st.mode === 'pixel') {
          const len = Math.hypot(1, st.py * TH), d = [1 / len, st.py * TH / len];
          const tF = st.F / d[0], fp = [d[0] * tF, d[1] * tF];
          api.line(g, [X(0), Y(0)], [X(MAXD), Y(d[1] / d[0] * MAXD)], ink, 1.2, [5, 4]);
          [-1, -0.5, 0, 0.5, 1].forEach(k => { const yl = k * st.a, sl = (fp[1] - yl) / fp[0]; api.line(g, [X(0), Y(yl)], [X(MAXD), Y(yl + sl * MAXD)], ray, 1.5); api.circle(g, [X(0), Y(yl)], 3, null, ray); });
          api.knob(g, [X(fp[0]), Y(fp[1])], vio);
          api.text(g, 'focus point', X(fp[0]) + 12, Y(fp[1]) - 14, vio, 'left', 11, 600);
          ro.innerHTML = `pixel height p.y = ${st.py.toFixed(2)} → pinhole direction d = normalize(forward + tanHalf·p.y·up) = (${d[0].toFixed(3)}, ${d[1].toFixed(3)})<br>` +
            `dot(d, forward) = <b>${d[0].toFixed(3)}</b>: each unit along d moves only that much forward · FOCUS / dot(d, forward) = ${st.F.toFixed(1)} / ${d[0].toFixed(3)} = <b>${tF.toFixed(3)}</b> units along d<br>` +
            `focusPoint = pos + d·${tF.toFixed(3)} = (<b>${fp[0].toFixed(2)}</b>, ${fp[1].toFixed(2)}): its forward distance is exactly FOCUS. The 5 lens rays start at different heights and all pass through it.`;
        } else {
          const P = [st.s, st.h];
          const ends = [st.a, -st.a].map(yl => yl + (P[1] - yl) * st.F / P[0]);
          const far = Math.max(P[0], st.F);
          [st.a, -st.a].forEach(yl => { const yEnd = yl + (P[1] - yl) * far / P[0]; api.line(g, [X(0), Y(yl)], [X(far), Y(yEnd)], ray, 1.5); });
          api.line(g, [X(0), Y(0)], [X(far), Y(P[1] * far / P[0])], ray, 1, [3, 4]);
          api.line(g, [X(st.F), Y(ends[0])], [X(st.F), Y(ends[1])], ray, 6);
          api.knob(g, [X(P[0]), Y(P[1])], vio);
          api.text(g, 'object point', X(P[0]), Y(P[1]) - 16, vio, 'center', 11);
          const b = st.a * Math.abs(st.s - st.F) / st.s;
          const pxr = b / st.F / (2 * TH / 270);
          ro.innerHTML = `s = ${st.s.toFixed(2)} · blur radius on the focus plane b = a·|s − F|/s = ${st.a.toFixed(2)} × ${Math.abs(st.s - st.F).toFixed(2)} / ${st.s.toFixed(2)} = <b>${b.toFixed(3)}</b> · on a 270-pixel-tall image with a 40° field of view: <b>${pxr.toFixed(1)} px</b>`;
        }
      }, { height: 300 });
      const ro = api.readout(el);
      api.drag(f, () => geo && st.mode === 'object' ? [{ x: geo.X(st.s), y: geo.Y(st.h), set: (x, y) => { st.s = Math.max(0.8, Math.min(MAXD, (x - geo.x0) / geo.sx)); st.h = Math.max(-0.6, Math.min(0.6, (geo.cy - y) / geo.sy)); } }] : []);
      const c = api.controls(el);
      c.select({ label: 'Show', options: [['pixel', 'one pixel’s rays'], ['object', 'one object point']], value: st.mode, onChange: v => { st.mode = v; f.redraw(); } });
      c.slider({ label: 'pixel height p.y', min: -1, max: 1, step: 0.01, value: st.py, onInput: v => { st.py = v; f.redraw(); } });
      c.slider({ label: 'aperture a', min: 0, max: 0.5, step: 0.01, value: st.a, onInput: v => { st.a = v; f.redraw(); } });
      c.slider({ label: 'focus distance F', min: 1, max: 13, step: 0.1, value: st.F, format: v => v.toFixed(1), onInput: v => { st.F = v; f.redraw(); } });
    } },
    { type: 'text', html: `<figure class="tfig" data-fig="focus-distance"><svg viewBox="8 12 212 186" role="img" aria-label="Side view: a ray d leaves the camera tilted 30 degrees from forward; a unit step along d advances only dot(d, forward) forward, so reaching the focus plane at forward distance FOCUS takes FOCUS divided by dot(d, forward) along d.">
<line x1="190" y1="22" x2="190" y2="150"stroke="var(--mute)" stroke-width="1.25" stroke-dasharray="5 4"/>
<line x1="20" y1="150" x2="201" y2="150" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M208 150L200 146.5V153.5Z" fill="var(--ink)"/>
<line x1="20" y1="150" x2="190" y2="51.85" stroke="var(--ray)" stroke-width="1.25"/>
<line x1="80.62" y1="115" x2="80.62" y2="150" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3"/>
<line x1="20" y1="150" x2="80.62" y2="150" stroke="var(--nrm)" stroke-width="2.5"/>
<line x1="20" y1="150" x2="73.69" y2="119" stroke="var(--ray)" stroke-width="2"/>
<path d="M80.62 115L75.44 122.03L71.94 115.97Z" fill="var(--ray)"/>
<circle cx="20" cy="150" r="3" fill="var(--ink)"/>
<circle cx="190" cy="51.85" r="3.5" fill="var(--vio)"/>
<path d="M20 180H190M20 175V185M190 175V185" stroke="var(--mute)" stroke-width="1"/>
<text class="halo" x="105" y="184" text-anchor="middle">FOCUS</text>
<text x="74" y="110" text-anchor="end">d</text>
<text class="halo strong" x="126" y="80" text-anchor="end">FOCUS / dot(d, fwd)</text>
<text x="50" y="165" text-anchor="middle">dot(d, fwd)</text>
<text x="208" y="166" text-anchor="end">forward</text>
</svg><figcaption>A step of length 1 along the tilted ray d (thick orange) moves you only dot(d, forward) (blue) towards the focus plane (dashed). The plane is FOCUS away in the forward direction, so the ray must run FOCUS / dot(d, forward) to reach it, at the focus point (violet).</figcaption></figure>
<p>Move the pixel up and down: the further from the centre, the more d tilts away from <code>forward</code>. A step of length 1 along d then gets you only <code>dot(d, forward)</code> closer to the focus plane, so you must travel longer along d to reach it: <code>FOCUS / dot(d, forward)</code> <span class="nw">(see <button type="button" class="figref" data-fig="focus-distance">the figure</button>).</span> That is the one formula of the recipe. So, for each sample:</p>` },
    { type: 'steps', title: 'One thin-lens camera ray', items: [
      { title: 'Pinhole direction', html: `<p>Compute the usual ray <code>d</code> through the (jittered) pixel, as if the camera were a pinhole at <code>cam.pos</code>.</p>` },
      { title: 'Focus point', html: `<p>Follow it to the focus plane: the plane perpendicular to <code>forward</code> at distance <code>FOCUS</code>. Along d, the forward distance grows by <code>dot(d, forward)</code> per unit, so</p>${pre(`vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));`)}<p>Every ray of this pixel must pass through this point. That is what “in focus” means.</p>` },
      { title: 'Point on the lens', html: `<p>Pick a random point on the lens disc of radius <code>APERTURE</code>, in the plane spanned by <code>right</code> and <code>up</code>. Use <code>r = APERTURE · √u₁</code>, angle <code>2π u₂</code>, with two more random numbers u₁, u₂: the square root makes points uniform over the disc’s area (without it they bunch up in the centre; you used the same √ for the disc of lesson 13).</p>${pre(`float r = APERTURE * sqrt(random());
float a = 2.0 * PI * random();
vec3 o = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);`)}` },
      { title: 'New ray', html: `<p>Shoot from the lens point through the focus point: <code>d = normalize(focusPoint − o)</code>. Points on the focus plane are hit by all these rays at the same place, so they stay sharp; everything else is hit at slightly different places, and the average blurs it.</p>` },
    ] },
    { type: 'text', html: `<p>How blurry does an object get? Switch the widget above to “one object point” and drag the point nearer and farther. The orange bar on the focus plane is the blur: zero when the point sits on the plane, growing on both sides. Similar triangles give its size:</p>` },
    { type: 'math', formula: 'blur radius on the focus plane:  b = <span class="hl">a</span> · |s − <span class="hb">F</span>| / s\nin pixels:  b · H / (2 · F · tan(fov/2))', legend: [
      ['a', 'aperture: the lens radius (APERTURE)'],
      ['F', 'focus distance (FOCUS), measured along forward'],
      ['s', 'distance of the object point from the lens, also measured along forward'],
      ['|s − F|', 'how far the object is from the focus plane; the bars mean “drop the sign”'],
      ['b', 'radius of the blur disc, measured on the focus plane: the [[circle of confusion]] of our virtual camera'],
      ['H, fov', 'image height in pixels and vertical field of view: at distance F the image is 2 · F · tan(fov/2) units tall (lesson 4), shared by H pixels'],
    ], caption: 'Derivation: two rays from the lens edges (heights +a and −a) through the object point at distance s reach the focus plane at heights that differ by 2a · |1 − F/s|, by similar triangles; b is half of that. Behind the focus plane the blur never exceeds the aperture (b approaches a for objects at infinity). In front of it there is no limit: at s = F/4 the blur is already 3a.' },
    { type: 'callout', kind: 'nerd', title: 'And a real camera?', html: `<p>A real lens with focal length f focuses an object at distance s onto a sensor at distance v behind it, with <code>1/f = 1/s + 1/v</code> (the thin lens equation). The f-number is f divided by the aperture <i>diameter</i>: f/2.8 means a big opening and shallow focus, f/16 a small one and nearly everything sharp. Our “focus plane” model gives exactly the same blur pattern as that sensor geometry, scaled; we just skip the sensor and the image flip. Your demo’s aperture slider prints an approximate f-number for this reason.</p>` },
    { type: 'code', id: 'thin-lens', lang: 'glsl', title: 'A thin lens', canvas: [480, 270], accumulate: true, samplesPerFrame: 8, probeFrame: 256,
      glslPrelude: SCENE,
      task: `<p>Your jitter is already in <code>mainImage</code>, and so is step 1 of the recipe above, the pinhole direction <code>d</code>. Now add [[depth of field]] with steps 2 to 4:</p>
<ol><li>Compute <code>focusPoint</code>, where the pinhole ray <code>d</code> meets the plane at distance <code>FOCUS</code>.</li>
<li>Choose a uniform random point on the lens disc of radius <code>APERTURE</code>, in the plane of <code>cam.right</code> and <code>cam.up</code>. That is the new origin <code>o</code>.</li>
<li>Aim the new ray from <code>o</code> through <code>focusPoint</code>.</li></ol>
<p><code>FOCUS = 5.4</code> is the distance of the small silver ball: it should stay crisp while the glass ball, the gold ball and the horizon go soft. The checks compare edges that only blur with a working lens.</p>`,
      starter: LENS_STARTER,
      solution: LENS_SOLUTION,
      hints: ['Focus point: <code>vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));</code>', 'Lens point and new ray: <code>float r = APERTURE * sqrt(random()); float a = 2.0 * PI * random(); vec3 o = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up); d = normalize(focusPoint - o);</code>'],
      slots: [
        { find: `  // TODO (depth of field): find where this pinhole ray meets the focus plane,
  //   pick a random point on the lens disc (radius APERTURE, in the right/up plane),
  //   and shoot from there through the focus point.`, options: [
          'vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));\nfloat r = APERTURE * sqrt(random());\nfloat a = 2.0 * PI * random();\no = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);\nd = normalize(focusPoint - o);',
          'vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));\nfloat r = APERTURE * sqrt(random());\nfloat a = 2.0 * PI * random();\no = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);\nd = normalize(o - focusPoint);',
          'vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));\nfloat r = APERTURE * sqrt(random());\nfloat a = 2.0 * PI * random();\no = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);\nd = normalize(focusPoint - cam.pos);',
          'vec3 focusPoint = cam.pos + d * (FOCUS / dot(d, cam.forward));\nfloat r = APERTURE * sqrt(random());\nfloat a = 2.0 * PI * random();\no = cam.pos + r * (cos(a) * cam.right + sin(a) * cam.up);\nd = normalize(focusPoint + o);',
        ] },
      ],
      probes: [
        { at: [0.476, 0.369], rgb: [0.55, 0.56, 0.61], tol: 0.12, msg: 'just beside the glass ball’s contact shadow: a pinhole camera shows deep shadow here, the out-of-focus lens blends it with the bright floor' },
        { at: [0.395, 0.469], rgb: [0.48, 0.5, 0.57], tol: 0.12, msg: 'next to the out-of-focus gold ball the edge has melted into a soft halo' },
        { at: [0.5531, 0.3035], rgb: [0.72, 0.21, 0.19], tol: 0.1, msg: 'the silver ball sits on the focus plane, so the red ball reflected in it stays crisp' },
      ] },
    { type: 'callout', kind: 'try', title: 'Experiments', html: `<p>Set <code>FOCUS = 7.9</code> to focus on the gold ball, or <code>3.0</code> for a macro shot of the floor in front. Push <code>APERTURE</code> to 0.5 and look at the sun’s reflection in the silver ball when it is out of focus: it becomes a bright disc, the shape of the lens. That is <b>bokeh</b>. Replace the disc by a hexagon and the bokeh turns hexagonal, like a real lens with six aperture blades.</p>` },
    { type: 'quiz', q: 'You double <code>APERTURE</code>. What happens to the blur of a ball that is twice as far away as the focus plane?', options: [
      { text: 'Nothing: only the focus distance matters', why: 'b = a·|s − F|/s grows linearly with the aperture a.' },
      'Its blur radius doubles',
      { text: 'It quadruples, because the lens area quadruples', why: 'More area means more light in a real camera, but the blur radius depends linearly on the radius.' },
      { text: 'It becomes sharp', why: 'Only points on the focus plane are sharp, for any aperture.' },
    ], answer: 1, explain: 'b = a·|s − F|/s, linear in a. With s = 2F that is a·F / 2F = a/2: half the lens radius. Double the lens radius and the blur doubles with it. (In a real camera the doubled radius would also let in 4× the light, which photographers compensate with a faster shutter.)' },

    { type: 'h', text: 'Exposure: counting light in stops' },
    { type: 'text', html: `<p>The rest of this lesson returns to the end of <a href="?lesson=pixels">lesson 1</a>, where exposure, tone mapping and sRGB were a slider and two formulas. Now your own renderer produces the light, so you build that chain yourself.</p>
<p>The numbers your path tracer produces are physical: radiance in some unit. The sky here is about 0.2, a sunlit floor 0.4, the sun itself 800. A screen shows 0 to 1. Something must decide which scene value becomes “white”. A photographer calls that [[exposure]].</p>
<p>Exposure is a single multiplication, but people measure it in [[stop|stops]], powers of two, because our eyes respond to ratios, not differences: going from 1 to 2 looks like the same step as going from 100 to 200. One stop doubles the light.</p>` },
    { type: 'widget', title: 'Which scene values fit on the screen?', caption: 'Scene values from your renderer on a doubling scale: each grid step is one stop, ×2. The orange window is what a screen can show after exposure: values that land above 1 clip to white, values far below it are black. Slide the exposure and watch the window move.', setup(el, api) {
      const items = [['shadow', 0.05], ['sky', 0.2], ['sunlit floor', 0.4], ['sun on gold', 40], ['sun disc', 800]];
      const LO = -8, HI = 11, st = { ev: 0 };
      const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), line = api.css('--line'), ink = api.css('--ink'), ray = api.css('--ray');
        const pl = 16, pr = W - 16, X = lg => pl + (lg - LO) / (HI - LO) * (pr - pl), ay = H * 0.62;
        for (let s = LO; s <= HI; s++) { api.line(g, [X(s), ay - 6], [X(s), ay + 6], line, 1); if (s % 3 === 0) api.text(g, s >= 0 ? String(2 ** s) : '1/' + 2 ** -s, X(s), ay + 18, mute, 'center', 10); }
        api.line(g, [pl, ay], [pr, ay], mute, 1.5);
        const w0 = Math.max(LO, -8 - st.ev), w1 = Math.min(HI, -st.ev);
        if (w1 > w0) {
          g.fillStyle = ray; g.globalAlpha = 0.18; g.fillRect(X(w0), ay - 50, X(w1) - X(w0), 64); g.globalAlpha = 1;
          g.strokeStyle = ray; g.lineWidth = 2; g.strokeRect(X(w0), ay - 50, X(w1) - X(w0), 64);
          api.text(g, 'what the screen can show', (X(w0) + X(w1)) / 2, ay - 60, ray, 'center', 11, 600);
        }
        items.forEach(([nm, v], k) => {
          const x = X(Math.log2(v)), e = v * Math.pow(2, st.ev), c = Math.round(255 * srgb(e));
          g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(x - 9, ay - 34, 18, 18);
          g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(x - 9, ay - 34, 18, 18);
          api.text(g, nm, x, k % 2 ? ay + 36 : ay + 50, ink, 'center', 10, 600);
        });
        api.text(g, 'scene value (log scale, ×2 per step)', pr, H - 8, mute, 'right', 10);
        ro.innerHTML = items.map(([nm, v]) => { const e = v * Math.pow(2, st.ev); return `${nm}: ${v} × 2<sup>${st.ev.toFixed(1)}</sup> = ${e < 10 ? e.toFixed(4) : e.toFixed(0)} → ${e >= 1 ? '<b>clipped to white</b>' : e < 1 / 256 ? '<b>black</b>' : 'shown at ' + e.toFixed(3)}`; }).join('<br>');
      }, { height: 220 });
      const ro = api.readout(el);
      api.controls(el).slider({ label: 'exposure EV (stops)', min: -10, max: 4, step: 0.5, value: 0, format: v => (v > 0 ? '+' : '') + v.toFixed(1), onInput: v => { st.ev = v; f.redraw(); } });
    } },
    { type: 'callout', kind: 'try', html: '<p>Find an exposure where the sun disc is no longer clipped: about −10 stops. Now look at the shadow. No single setting shows both: that is the problem the next sections solve.</p>' },
    { type: 'math', formula: 'c<sub>exposed</sub> = c · 2<sup><span class="hl">EV</span></sup>', legend: [
      ['c', 'the HDR colour from the renderer (linear RGB)'],
      ['EV', 'exposure value in stops: +1 doubles, −1 halves, +3 multiplies by 8'],
    ], caption: 'The exposure slider under every accumulating exercise in this course is exactly this, applied after averaging and before the display curve.' },
    { type: 'text', html: `<p>Exposure alone does not solve the problem. A real scene can span 15 stops or more, from the inside of a shadow to a reflection of the sun. Scale it so the shadows are visible and the bright parts exceed 1; scale it so nothing exceeds 1 and everything else is black. Values above 1 are [[hdr|HDR]], and simply clipping them throws away detail and, as you will see, colour.</p>` },

    { type: 'h', text: 'HDR and tone mapping' },
    { type: 'text', html: `<p>[[tone mapping|Tone mapping]] is a curve that takes any light value, however large, and returns a screen value between 0 and 1. It leaves dark and middle values almost unchanged and gently compresses the bright ones, so they approach white without ever hitting a wall. Film did this chemically; digital cameras and renderers do it with a formula. Compare three curves before reading them: plain clipping, Reinhard’s and the film-like ACES curve.</p>` },
    { type: 'widget', title: 'Three tone curves and what they do to colour', caption: 'Top: the curves, with scene value on a logarithmic axis (each grid line is one stop); drag the marker along the axis to read all three at one value. Bottom: a strip of one colour getting brighter and brighter, shown through each curve (and then sRGB-encoded for your screen). Watch the bright end of the clipped strip change hue.', setup(el, api) {
      const cols = { flame: [1.0, 0.35, 0.06], sky: [0.15, 0.35, 1.0], skin: [0.8, 0.5, 0.35], green: [0.2, 1.0, 0.25] };
      const st = { col: 'flame', ev: 0, lg: 1 };
      const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
      const acesF = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
      const curves = [['clip', x => Math.min(1, x), '#e5484d'], ['Reinhard', x => x / (1 + x), '#3e63dd'], ['ACES fit', acesF, '#30a46c']];
      let geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), line = api.css('--line'), ink = api.css('--ink');
        const pl = 70, pr = W - 14, pt = 12, ph = H * 0.48;
        const X = lg => pl + (lg + 6) / 12 * (pr - pl), Y = v => pt + ph - v * ph;
        geo = { X, Y, pl, pr, pt, ph };
        const xv = Math.pow(2, st.lg);
        ro.innerHTML = `x = ${xv < 1 ? xv.toFixed(3) : xv.toFixed(2)} → clip: min(x, 1) = <b>${Math.min(1, xv).toFixed(3)}</b> · Reinhard: x / (1 + x) = ${xv.toFixed(2)} / ${(1 + xv).toFixed(2)} = <b>${(xv / (1 + xv)).toFixed(3)}</b> · ACES fit: <b>${acesF(xv).toFixed(3)}</b>`;
        for (let s = -6; s <= 6; s++) api.line(g, [X(s), pt], [X(s), pt + ph], line, 1);
        [0, 0.5, 1].forEach(v => { api.line(g, [pl, Y(v)], [pr, Y(v)], line, 1); api.text(g, v.toFixed(1), pl - 6, Y(v), mute, 'right', 10); });
        api.text(g, 'scene value (log₂): 1/64 … 1 … 64', pr, pt + ph + 12, mute, 'right', 10);
        curves.forEach(([name, fn, col], k) => {
          g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath();
          for (let i = 0; i <= 240; i++) { const lg = -6 + 12 * i / 240, v = fn(Math.pow(2, lg)); i ? g.lineTo(X(lg), Y(v)) : g.moveTo(X(lg), Y(v)); }
          g.stroke();
          api.text(g, name, pl + 8, pt + 10 + k * 15, col, 'left', 11, 600);
        });
        api.line(g, [X(st.lg), pt], [X(st.lg), pt + ph], ink, 1.2, [4, 3]);
        curves.forEach(([, fn, col]) => api.circle(g, [X(st.lg), Y(fn(xv))], 4.5, null, col));
        api.knob(g, [X(st.lg), pt + ph], ink);
        const base = cols[st.col], lum = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
        const sy0 = pt + ph + 26, sh = (H - sy0 - 8) / 3, N = 48;
        curves.forEach(([name, fn], k) => {
          for (let i = 0; i < N; i++) {
            const lg = -4 + 10 * (i + 0.5) / N + st.ev, kk = Math.pow(2, lg) * 0.18 / lum;
            const c = base.map(v => Math.round(255 * srgb(fn(v * kk))));
            g.fillStyle = `rgb(${c.join(',')})`;
            g.fillRect(pl + i * (pr - pl) / N, sy0 + k * sh, (pr - pl) / N + 0.5, sh - 3);
          }
          api.text(g, name, pl - 4, sy0 + k * sh + sh / 2, ink, 'right', 10, 600);
        });
      }, { height: 380 });
      const ro = api.readout(el);
      const setX = x => { if (geo) st.lg = Math.max(-6, Math.min(6, (x - geo.pl) / (geo.pr - geo.pl) * 12 - 6)); };
      api.drag(f, () => geo ? [{ x: geo.X(st.lg), y: geo.pt + geo.ph, set: x => setX(x) }] : [], { onEmpty: (x, y) => { if (geo && y < geo.pt + geo.ph + 6) setX(x); } });
      const c = api.controls(el);
      c.select({ label: 'Colour', options: [['flame', 'orange flame'], ['sky', 'deep blue'], ['skin', 'skin tone'], ['green', 'green laser']], value: 'flame', onChange: v => { st.col = v; f.redraw(); } });
      c.slider({ label: 'exposure (stops)', min: -3, max: 3, step: 0.1, value: 0, format: v => (v > 0 ? '+' : '') + v.toFixed(1), onInput: v => { st.ev = v; f.redraw(); } });
    } },
    { type: 'callout', kind: 'try', html: '<p>Drag the marker on the curve plot to x = 1: clipping gives 1, Reinhard 0.5, ACES about 0.8. Then drag far right: clipping has been stuck at 1 for a while, Reinhard creeps towards 1, ACES reaches it smoothly. In the strips, pick the orange flame and push the exposure up.</p>' },
    { type: 'text', html: `<p>The three curves you just compared, as formulas. Each takes an exposed linear value x and returns a screen value in 0..1:</p>` },
    { type: 'math', formula: 'clip(x)     = min(x, 1)\nReinhard(x) = x / (1 + x)\nACES fit(x) = x(2.51x + 0.03) / (x(2.43x + 0.59) + 0.14)', legend: [
      ['x', 'an exposed linear value, applied per channel (or to luminance, see below)'],
      ['clip', 'what you get with no tone mapping: everything above 1 is lost'],
      ['Reinhard', 'the curve of lesson 1 (Erik Reinhard et al., 2002): 0.5 becomes 0.33, 1 becomes 0.5, and no input ever reaches 1'],
      ['ACES fit', 'Krzysztof Narkowicz’s 2016 fit of the ACES filmic curve: a toe that deepens shadows, a shoulder that rolls off highlights'],
    ] },
    { type: 'callout', kind: 'warn', title: 'Per-channel curves shift hue', html: `<p>Clip an orange (1.0, 0.35, 0.06) at 8× brightness: red clips first, green follows, blue is still rising, so the colour drifts orange → yellow → white. Per-channel Reinhard drifts more gently but also desaturates bright colours. That is why tone mapping a fire or a sunset is hard. One fix is to tone map the <b>luminance</b> only and scale the colour by the same factor; another is ACES, which was designed by colour scientists to roll bright colours towards white the way film does.</p>` },
    { type: 'code', id: 'tonemap-js', title: 'Exposure and two Reinhard curves', canvas: [360, 180],
      prelude: TM_PRELUDE,
      task: `<p>Write three functions on <code>[r, g, b]</code> arrays:</p>
<ol><li><code>exposure(c, ev)</code>: multiply every channel by 2<sup>ev</sup>.</li>
<li><code>reinhard(c)</code>: <code>x / (1 + x)</code> on each channel.</li>
<li><code>reinhardLum(c)</code>: compute the luminance <code>L = luminance(c)</code> (built in: 0.2126 r + 0.7152 g + 0.0722 b), its tone-mapped value <code>Lt = L / (1 + L)</code>, and scale the whole colour by <code>Lt / L</code>. Return black for black input (no division by zero).</li></ol>
<p>The code at the bottom renders the HDR chart from the read-only code (grey, orange and blue rows, −4 to +8 stops left to right) with <code>reinhardLum</code>. Change it to <code>reinhard</code> and compare the bright orange.</p>`,
      starter: `function exposure(c, ev) {
  // TODO: multiply by 2 to the power ev
  return c;
}

function reinhard(c) {
  // TODO: x / (1 + x) for each channel
  return c;
}

function reinhardLum(c) {
  // TODO: tone map the luminance, keep the colour ratios
  return c;
}

render((x, y) => toSRGB(reinhardLum(exposure(hdrChart(x, y, height), 0))));`,
      solution: `function exposure(c, ev) {
  const k = Math.pow(2, ev);
  return [c[0] * k, c[1] * k, c[2] * k];
}

function reinhard(c) {
  return c.map(x => x / (1 + x));
}

function reinhardLum(c) {
  const L = luminance(c);
  if (L <= 0) return [0, 0, 0];
  const Lt = L / (1 + L);
  return c.map(x => x * Lt / L);      // same ratios between channels, new brightness
}

render((x, y) => toSRGB(reinhardLum(exposure(hdrChart(x, y, height), 0))));`,
      hints: ['<code>Math.pow(2, ev)</code> is 2<sup>ev</sup>. Then multiply each channel: <code>c.map(x =&gt; x * k)</code>.', '<code>reinhard</code>: <code>return c.map(x =&gt; x / (1 + x));</code>', '<code>reinhardLum</code>: <code>const L = luminance(c); if (L &lt;= 0) return [0, 0, 0]; const Lt = L / (1 + L); return c.map(x =&gt; x * Lt / L);</code>'],
      slots: [
        { find: `  // TODO: multiply by 2 to the power ev
  return c;`, options: ['return c.map(x => x * Math.pow(2, ev));', 'return c.map(x => x * Math.pow(ev, 2));', 'return c.map(x => x * 2 * ev);', 'return c.map(x => x + Math.pow(2, ev));'] },
        { find: `  // TODO: x / (1 + x) for each channel
  return c;`, options: ['return c.map(x => x / (1 + x));', 'return c.map(x => 1 / (1 + x));', 'return c.map(x => x / (1 + luminance(c)));', 'return c.map(x => Math.min(x, 1));'] },
        { find: `  // TODO: tone map the luminance, keep the colour ratios
  return c;`, options: [
          'const L = luminance(c);\nif (L <= 0) return [0, 0, 0];\nconst Lt = L / (1 + L);\nreturn c.map(x => x * Lt / L);',
          'const L = luminance(c);\nif (L < 0) return [0, 0, 0];\nconst Lt = L / (1 + L);\nreturn c.map(x => x * Lt / L);',
          'const L = luminance(c);\nif (L <= 0) return [0, 0, 0];\nconst Lt = L / (1 + L);\nreturn c.map(x => x * L / Lt);',
          'const L = luminance(c);\nif (L <= 0) return [0, 0, 0];\nconst Lt = L / (1 + L);\nreturn c.map(x => x * Lt);',
        ] },
      ],
      check: `expect(near(exposure([1, 0.5, 0.25], 1), [2, 1, 0.5]), '+1 stop doubles: exposure([1, 0.5, 0.25], 1) = [2, 1, 0.5]');
expect(near(exposure([1, 1, 1], -2), [0.25, 0.25, 0.25]), '−2 stops is a quarter');
expect(near(reinhard([1, 3, 0]), [0.5, 0.75, 0]), 'reinhard([1, 3, 0]) = [0.5, 0.75, 0]');
expect(reinhard([1000, 1000, 1000])[0] < 1, 'Reinhard never reaches 1, even for 1000');
expect(near(reinhardLum([2, 2, 2]), [2 / 3, 2 / 3, 2 / 3]), 'for grey, reinhardLum equals per-channel Reinhard: 2 → 2/3');
const o = reinhardLum([4, 1, 0]);
expect(near(o[0] / o[1], 4, 1e-6) && near(o[2], 0), 'reinhardLum keeps the ratio between channels (4 : 1 : 0)');
expect(near(luminance(o), luminance([4, 1, 0]) / (1 + luminance([4, 1, 0])), 1e-6), 'the luminance of the result is L / (1 + L)');
expect(near(reinhardLum([0, 0, 0]), [0, 0, 0]), 'black stays black (no 0 / 0)');` },

    { type: 'h', text: 'sRGB: the very last step' },
    { type: 'text', html: `<p>One more conversion remains, and you wrote it yourself in <a href="?lesson=pixels">lesson 1</a>. Screens do not expect [[linear rgb|linear]] values: they expect values encoded with the [[srgb|sRGB]] curve, roughly a power of 1/2.2, which spends more of the 256 levels on dark tones, where our eyes are most sensitive. Linear 0.5 (half the light) is stored as 0.735. Forget the encoding and the image looks too dark and too contrasty; apply it twice and everything looks washed out.</p>` },
    { type: 'widget', title: 'Linear light vs encoded values', caption: 'The same eleven linear light levels (0, 0.1, …, 1). Top row: sent to the screen without encoding, as if they were sRGB values: the darks are crushed. Bottom row: correctly encoded. Drag the slider to read the curve.', setup(el, api) {
      const st = { v: 0.5 };
      const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), ray = api.css('--ray'), line = api.css('--line'), ink = api.css('--ink');
        const sw = Math.min(46, (W * 0.55 - 20) / 11), sx = 110;
        for (let i = 0; i <= 10; i++) {
          const v = i / 10;
          g.fillStyle = `rgb(${Array(3).fill(Math.round(255 * v)).join(',')})`; g.fillRect(sx + i * sw, 20, sw - 2, 40);
          const e = Math.round(255 * srgb(v)); g.fillStyle = `rgb(${e},${e},${e})`; g.fillRect(sx + i * sw, 80, sw - 2, 40);
        }
        api.text(g, 'not encoded', sx - 8, 40, mute, 'right', 11); api.text(g, 'sRGB encoded', sx - 8, 100, mute, 'right', 11);
        const px = sx + 11 * sw + 30, pw = W - px - 16, py = 14, ph = H - 40;
        if (pw > 80) {
          g.strokeStyle = line; g.strokeRect(px, py, pw, ph);
          g.strokeStyle = api.css('--mute'); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(px, py + ph); g.lineTo(px + pw, py); g.stroke(); g.setLineDash([]);
          g.strokeStyle = ray; g.lineWidth = 2.2; g.beginPath();
          for (let i = 0; i <= 100; i++) { const v = i / 100; const xx = px + v * pw, yy = py + ph - srgb(v) * ph; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
          g.stroke();
          const xx = px + st.v * pw, yy = py + ph - srgb(st.v) * ph;
          api.line(g, [xx, py + ph], [xx, yy], ink, 1, [3, 3]); api.line(g, [px, yy], [xx, yy], ink, 1, [3, 3]);
          api.circle(g, [xx, yy], 4, null, ray);
          api.text(g, 'linear →', px + pw, py + ph + 14, mute, 'right', 10);
        }
        ro.innerHTML = `linear ${st.v.toFixed(3)} → sRGB ${srgb(st.v).toFixed(3)} → byte ${Math.round(255 * srgb(st.v))}`;
      }, { height: 200 });
      const ro = api.readout(el);
      api.controls(el).slider({ label: 'linear value', min: 0, max: 1, step: 0.005, value: 0.5, format: v => v.toFixed(3), onInput: v => { st.v = v; f.redraw(); } });
    } },
    { type: 'text', html: `<p>The curve you just read, written out. It is a power curve with a tiny straight piece near black:</p>` },
    { type: 'math', formula: 'sRGB(c) = 12.92 · c                     if c ≤ 0.0031308\n          1.055 · c<sup>1/2.4</sup> − 0.055       otherwise', legend: [
      ['c', 'a linear value in 0..1, after exposure and tone mapping'],
      ['12.92 · c', 'a short straight segment near black, which avoids the infinite slope of a pure power curve at 0'],
      ['1/2.4', 'the exponent of the main segment; with the offset it behaves like a pure power of about 1/2.2 overall'],
    ] },
    { type: 'text', html: `<p>So the full pipeline from light to screen, in this order, is:</p>${pre(`1. average the samples           (linear radiance, HDR)
2. multiply by 2^EV               (exposure)
3. tone map                        (HDR -> 0..1, still linear)
4. encode with sRGB                (linear -> display values)
5. write 8-bit values to the screen`)}
<p>The course engine’s <code>display: 'aces'</code> mode does steps 2 to 4 for you, with a slightly more accurate ACES fit (by Stephen Hill) and the input scaled by 1/0.6, exactly like the display shader of your demo. With <code>display: 'raw'</code> the engine only clamps, and the shader must do everything itself. That is the next exercise.</p>` },
    { type: 'quiz', q: 'Why does the engine tone map <b>after</b> averaging all samples, instead of tone mapping each sample in the shader?', options: [
      { text: 'It is faster', why: 'Speed is similar; the reason is correctness.' },
      'Tone mapping is not linear, so the average of tone-mapped samples is not the tone-mapped average: bright samples would be squashed before they count',
      { text: 'Because sRGB must come first', why: 'sRGB is the very last step, after tone mapping.' },
    ], answer: 1, explain: 'Take two samples, 0 and 10. Their average is 5, which Reinhard maps to 0.83. Tone map first and you get 0 and 0.91, averaging 0.45: half as bright. Every non-linear step must come after the Monte Carlo average.' },
    { type: 'code', id: 'tonemap-glsl', lang: 'glsl', title: 'A tone-mapping test chart on the GPU', canvas: [480, 270], display: 'raw',
      task: `<p>This shader draws a test chart: exposure from −4 to +6 stops left to right, and three bands (bottom: ACES, middle: Reinhard, top: plain clipping), each with orange in its lower half and grey in its upper half. The display mode is <code>raw</code>, so your shader must output final screen values. Implement:</p>
<ol><li><code>tonemapReinhard(x)</code>: <code>x / (1 + x)</code>.</li>
<li><code>tonemapACES(x)</code>: the Narkowicz fit, clamped to 0..1.</li>
<li><code>toSRGB(c)</code>: the piecewise sRGB encoding (clamp first). Hint: <code>mix(lo, hi, step(0.0031308, c))</code> picks per channel without an <code>if</code>.</li></ol>
<p>Then compare the three bands at the right end. The checks read several patches and compare them with the exact formulas.</p>`,
      starter: CHART_STARTER,
      solution: CHART_SOLUTION,
      hints: ['GLSL operators work per component on vectors: <code>return x / (1.0 + x);</code> is the whole Reinhard function.', 'ACES: <code>return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);</code>', 'sRGB: <code>c = clamp(c, 0.0, 1.0); vec3 lo = 12.92 * c; vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055; return mix(lo, hi, step(0.0031308, c));</code>'],
      slots: [
        { find: `// TODO: x / (1 + x), per channel
vec3 tonemapReinhard(vec3 x) {
  return x;`, options: [
          'vec3 tonemapReinhard(vec3 x) {\n  return x / (1.0 + x);',
          'vec3 tonemapReinhard(vec3 x) {\n  return 1.0 / (1.0 + x);',
          'vec3 tonemapReinhard(vec3 x) {\n  return x / (1.0 - x);',
          'vec3 tonemapReinhard(vec3 x) {\n  float L = dot(x, vec3(0.2126, 0.7152, 0.0722));\n  return x / (1.0 + L);',
        ] },
        { find: `// TODO: Narkowicz's ACES fit: (x (2.51 x + 0.03)) / (x (2.43 x + 0.59) + 0.14), clamped to 0..1
vec3 tonemapACES(vec3 x) {
  return x;`, options: [
          'vec3 tonemapACES(vec3 x) {\n  vec3 y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);\n  return clamp(y, 0.0, 1.0);',
          'vec3 tonemapACES(vec3 x) {\n  vec3 y = (x * (2.43 * x + 0.59)) / (x * (2.51 * x + 0.03) + 0.14);\n  return clamp(y, 0.0, 1.0);',
          'vec3 tonemapACES(vec3 x) {\n  vec3 y = (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14);\n  return clamp(y, 0.0, 1.0);',
          'vec3 tonemapACES(vec3 x) {\n  vec3 y = x / (1.0 + x);\n  return clamp(y, 0.0, 1.0);',
        ] },
        { find: `// TODO: sRGB encoding: 12.92 c below 0.0031308, else 1.055 c^(1/2.4) - 0.055 (clamp c to 0..1 first)
vec3 toSRGB(vec3 c) {
  return c;`, options: [
          'vec3 toSRGB(vec3 c) {\n  c = clamp(c, 0.0, 1.0);\n  vec3 lo = 12.92 * c;\n  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;\n  return mix(lo, hi, step(0.0031308, c));',
          'vec3 toSRGB(vec3 c) {\n  c = clamp(c, 0.0, 1.0);\n  vec3 lo = 12.92 * c;\n  vec3 hi = 1.055 * pow(c, vec3(2.4)) - 0.055;\n  return mix(lo, hi, step(0.0031308, c));',
          'vec3 toSRGB(vec3 c) {\n  c = clamp(c, 0.0, 1.0);\n  vec3 lo = 12.92 * c;\n  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;\n  return mix(lo, hi, step(c, vec3(0.0031308)));',
          'vec3 toSRGB(vec3 c) {\n  c = clamp(c, 0.0, 1.0);\n  vec3 lo = 12.92 * c;\n  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) + 0.055;\n  return mix(lo, hi, step(0.0031308, c));',
        ] },
      ],
      probes: [
        { at: [0.75, 0.75], rgb: [1.0, 1.0, 0.55], tol: 0.03, msg: 'clipping, orange at +3.5 stops: red and green are cut off, the flame turns yellow (1, 1, 0.55)' },
        { at: [0.15, 0.917], rgb: [0.197, 0.197, 0.197], tol: 0.03, msg: 'clipping, grey at −2.5 stops: just the sRGB encoding, 0.197' },
        { at: [0.45, 0.583], rgb: [0.489, 0.489, 0.489], tol: 0.03, msg: 'Reinhard, grey at +0.5 stops: 0.489' },
        { at: [0.75, 0.417], rgb: [0.914, 0.801, 0.494], tol: 0.03, msg: 'Reinhard, orange at +3.5 stops: desaturated but still orange (0.91, 0.80, 0.49)' },
        { at: [0.75, 0.083], rgb: [0.991, 0.945, 0.659], tol: 0.03, msg: 'ACES, orange at +3.5 stops: rolling towards white (0.99, 0.95, 0.66)' },
        { at: [0.15, 0.25], rgb: [0.16, 0.16, 0.16], tol: 0.03, msg: 'ACES, grey at −2.5 stops: the toe makes darks a bit darker, 0.16' },
      ] },
    { type: 'callout', kind: 'nerd', title: 'Why the demo uses c / 0.6', html: `<p>Narkowicz’s formula has a brightness boost of 1/0.6 built in: he notes that multiplying the input by 0.6 first gives back the original ACES curve. Hill’s more accurate fit (which the engine and your demo use) has no such boost, so both divide the input by 0.6 to land at a similar brightness. Hill’s version also includes the two colour matrices of ACES; Narkowicz’s is the curve alone, applied per channel. These factors are taste, not physics: they decide which scene value looks like mid grey on screen. That is exactly what the exposure slider adjusts.</p>` },

    { type: 'h', text: 'From simulation to photograph' },
    { type: 'text', html: `<p>Go back to the lens exercise and play with its exposure slider: at −2 stops the sun’s highlights on the metals keep their detail, at +2 the shadows open up and the sky burns to white, and ACES makes both look like film instead of like a computer. Every image you have ever seen from a modern renderer went through this same chain: average, expose, tone map, encode.</p>` },
    { type: 'recap', items: [
      'A pixel’s value is the average over its area; [[jitter|jittering]] the ray inside the pixel every frame gives [[anti-aliasing]] for free in a progressive renderer.',
      'A [[thin lens]]: shoot from a random point on the [[aperture]] disc through the point where the pinhole ray meets the focus plane.',
      'The blur radius on the focus plane is b = a·|s − F|/s: linear in the aperture, zero at the focus distance, at most a behind the focus plane, unlimited close to the lens.',
      '[[exposure|Exposure]] multiplies by 2<sup>EV</sup>; one [[stop]] = a factor of 2.',
      '[[tone mapping|Tone mapping]] compresses [[hdr|HDR]] into 0..1: clip loses detail and shifts hue, Reinhard x/(1+x) is gentle, [[aces|ACES]] looks like film.',
      'The order is fixed: average → exposure → tone map → [[srgb|sRGB]] encode. Non-linear steps after averaging, sRGB last.',
    ] },
    { type: 'text', html: `<p><b>Next: colour itself.</b> So far “red”, “green” and “blue” were just three numbers. Real light is a spectrum of wavelengths, and glass bends each one differently. In the last lesson of this part you make a glass ball split sunlight into a rainbow, and then you read your own demo’s source code from top to bottom.</p>` },
  ],
});
}
