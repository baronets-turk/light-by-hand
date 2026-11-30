{
Course.glossary({
  'sandbox': 'A place to experiment freely. Here: complete renderers you can change without any checks or grades.',
});

Course.lesson({
  id: 'playground',
  num: 20,
  part: 'Going pro',
  title: 'The playground',
  minutes: 45,
  summary: 'Two complete path tracers, one on the CPU and one on the GPU, with glass, metals and a sun. No checks, no grades: change everything.',
  goals: [
    'read a complete path tracer and recognise every piece from the course',
    'change scenes, materials and lights with confidence',
    'debug a renderer with the classic tricks: normal views, single-bounce views, NaN hunting',
  ],
  blocks: [
    { type: 'h', text: 'Your renderer, your rules' },
    { type: 'text', html: `<p>Everything from the course is now in two programs below. The JavaScript one is slow and easy to read; it is the reference you can reason about. The GLSL one runs on the [[gpu]] and converges to a clean image in seconds; it is the one you show your friends. Both trace the same scene: a glass ball, gold, copper, a mirror, coloured plastic and a sun low in the sky.</p>
<p>This is a [[sandbox]]. Nothing here is checked. Your edits are saved in the browser, and <b>Reset</b> brings back the original whenever you break something (you will, and that is the point).</p>` },
    { type: 'table', head: ['Where in the code', 'What it does', 'Taught in'], rows: [
      ['<code>hitSphere</code>, <code>intersect</code>', 'Find the nearest surface along a ray', 'Lessons 5–6'],
      ['<code>getMat</code> / <code>scene</code>', 'Materials: diffuse, metal (GGX microfacets), glass (Fresnel + Snell)', 'Lessons 7–8, 13'],
      ['<code>sampleCosine</code>, <code>sampleGGX</code>, <code>sampleCone</code>', 'Importance sampling of the BRDF and of the sun', 'Lessons 11–13'],
      ['the <code>radiance</code> loop', 'Path tracing: bounce, multiply the throughput, Russian roulette', 'Lessons 11–12'],
      ['the sun block', 'Next event estimation and multiple importance sampling', 'Lesson 14'],
      ['camera, <code>APERTURE</code>, accumulation, ACES', 'Thin lens, progressive averaging, tone mapping', 'Lessons 4, 15–17'],
    ] },

    { type: 'h', text: 'The GPU path tracer' },
    { type: 'text', html: `<p>Press <b>Run</b>. Each frame adds one sample per pixel; watch the noise melt. <b>Drag on the image</b> to orbit the camera (the horizontal position turns it, the vertical position raises it; clicking near the centre keeps the default view). The constants at the top of the shader are the knobs: sun height and direction, sun size, lens aperture, bounces.</p>` },
    { type: 'code', id: 'gpu-sandbox', lang: 'glsl', optional: true, autorun: true, accumulate: true, display: 'aces', frames: 4096, canvas: [640, 360],
      title: 'GPU path tracer: spheres, floor, sun, sky',
      task: `<p>A complete spectral-free, RGB path tracer in about 200 lines: diffuse, GGX metal and glass materials, a sun with next event estimation and MIS, a sky, a thin-lens camera and an orbit camera on the mouse. Start with the knobs at the top, then pick a challenge from the list below.</p>`,
      starter: `// ===================== knobs: change me =====================
const int   MAX_BOUNCES = 8;
const float SUN_ELEV  = 24.0;    // degrees above the horizon
const float SUN_AZIM  = 208.0;   // degrees around the vertical axis
const float SUN_SIZE  = 0.035;   // angular radius in radians (the real sun: 0.0047)
const float SUN_POWER = 3.4;     // irradiance on a surface facing the sun
const float APERTURE  = 0.04;    // lens radius; 0.0 = pinhole, everything sharp
const float FOV       = 38.0;    // vertical field of view in degrees

// ===================== scene =====================
// spheres: xyz = centre, w = radius;  SMAT = material id of each sphere
const int NSPH = 7;
const vec4 SPH[NSPH] = vec4[NSPH](
  vec4( 0.0, 1.0,  0.0, 1.0),
  vec4(-2.2, 0.7,  0.4, 0.7),
  vec4( 2.1, 0.6,  0.8, 0.6),
  vec4( 0.9, 0.4,  2.0, 0.4),
  vec4(-0.9, 0.35, 2.1, 0.35),
  vec4( 3.3, 0.5, -1.2, 0.5),
  vec4(-3.4, 0.5, -1.0, 0.5)
);
const int SMAT[NSPH] = int[NSPH](1, 2, 3, 4, 5, 6, 7);

// kind: 0 = diffuse, 1 = metal (GGX), 2 = glass
struct Mat { int kind; vec3 col; float rough; float ior; };

Mat getMat(int id, vec3 p) {
  if (id == 0) {                                   // floor: big stone tiles
    vec2 q = floor(p.xz / 1.5);
    float k = mod(q.x + q.y, 2.0);
    return Mat(0, mix(vec3(0.52, 0.46, 0.38), vec3(0.30, 0.26, 0.22), k), 1.0, 1.5);
  }
  if (id == 1) return Mat(2, vec3(1.0), 0.0, 1.5);                    // clear glass
  if (id == 2) return Mat(1, vec3(1.0, 0.78, 0.34), 0.15, 1.5);      // gold
  if (id == 3) return Mat(0, vec3(0.70, 0.06, 0.04), 1.0, 1.5);      // red plastic
  if (id == 4) return Mat(1, vec3(0.95, 0.95, 0.93), 0.0, 1.5);      // mirror
  if (id == 5) return Mat(0, vec3(0.05, 0.20, 0.60), 1.0, 1.5);      // blue plastic
  if (id == 6) return Mat(1, vec3(0.95, 0.64, 0.54), 0.35, 1.5);     // brushed copper
  return Mat(0, vec3(0.80, 0.80, 0.78), 1.0, 1.5);                   // white plaster
}

// ===================== intersection =====================
struct Hit { float t; vec3 p; vec3 n; int mat; };

float hitSphere(vec3 o, vec3 d, vec4 s) {
  vec3 oc = o - s.xyz;
  float b = dot(oc, d);
  float c = dot(oc, oc) - s.w * s.w;
  float h = b * b - c;
  if (h < 0.0) return 1e30;
  h = sqrt(h);
  float t = -b - h;
  if (t > 1e-4) return t;
  t = -b + h;
  return t > 1e-4 ? t : 1e30;
}

bool intersect(vec3 o, vec3 d, out Hit h) {
  h.t = 1e30; h.mat = -1; h.n = vec3(0.0, 1.0, 0.0);
  if (d.y < 0.0) {
    float t = -o.y / d.y;
    if (t > 1e-4 && t < 300.0) { h.t = t; h.mat = 0; }
  }
  for (int i = 0; i < NSPH; i++) {
    float t = hitSphere(o, d, SPH[i]);
    if (t < h.t) { h.t = t; h.n = (o + d * t - SPH[i].xyz) / SPH[i].w; h.mat = SMAT[i]; }
  }
  h.p = o + d * h.t;
  return h.mat >= 0;
}

// ===================== sky and sun =====================
vec3 SUN; float SUN_COS; vec3 SUN_RAD;

vec3 sky(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.12, 0.26, 0.62), vec3(0.55, 0.66, 0.82), pow(1.0 - y, 5.0));
  float cs = max(dot(d, SUN), 0.0);
  c += vec3(1.0, 0.85, 0.65) * (0.25 * pow(cs, 6.0) + 0.9 * pow(cs, 90.0));
  return d.y < 0.0 ? c * 0.4 : c;
}

// ===================== sampling =====================
vec3 toWorld(vec3 v, vec3 n) {                      // tangent frame around n (Duff et al. 2017)
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / (s + n.z);
  float b = n.x * n.y * a;
  vec3 t = vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x);
  vec3 bt = vec3(b, s + n.y * n.y * a, -n.y);
  return t * v.x + bt * v.y + n * v.z;
}
vec3 sampleCosine(vec3 n) {
  float u1 = random(), u2 = random();
  float r = sqrt(u1), ph = 2.0 * PI * u2;
  return toWorld(vec3(r * cos(ph), r * sin(ph), sqrt(max(0.0, 1.0 - u1))), n);
}
vec3 sampleGGX(vec3 n, float a2) {                  // returns a microfacet normal (half vector)
  float u1 = random(), u2 = random();
  float ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2));
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float ph = 2.0 * PI * u1;
  return toWorld(vec3(st * cos(ph), st * sin(ph), ct), n);
}
vec3 sampleCone(vec3 d, float cosMax) {             // uniform direction inside the sun's disc
  float ct = 1.0 - random() * (1.0 - cosMax);
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float ph = 2.0 * PI * random();
  return toWorld(vec3(st * cos(ph), st * sin(ph), ct), d);
}

// ===================== BRDFs =====================
float D_ggx(float NoH, float a2) { float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float G1(float NoX, float a2) { return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX)); }
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }
float fresnel(float ci, float eta) {                // exact Fresnel for glass, unpolarised
  float s2 = eta * eta * (1.0 - ci * ci);
  if (s2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s2);
  float rs = (eta * ci - ct) / (eta * ci + ct);
  float rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}

void evalBsdf(Mat m, vec3 n, vec3 wo, vec3 wi, out vec3 f, out float pdf) {
  f = vec3(0.0); pdf = 0.0;
  float NoL = dot(n, wi), NoV = dot(n, wo);
  if (NoL <= 0.0 || NoV <= 0.0) return;
  if (m.kind == 0) { f = m.col / PI; pdf = NoL / PI; return; }
  vec3 hv = normalize(wi + wo);
  float NoH = max(dot(n, hv), 0.0), VoH = max(dot(wo, hv), 1e-6);
  float a = max(m.rough * m.rough, 1e-3), a2 = a * a;
  float D = D_ggx(NoH, a2);
  f = F_schlick(m.col, VoH) * D * G1(NoL, a2) * G1(NoV, a2) / (4.0 * NoL * NoV);
  pdf = D * NoH / (4.0 * VoH);
}

// ===================== the path tracer =====================
vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  bool specular = true;              // was the last bounce a perfect mirror/glass (or the camera)?
  float lastPdf = 0.0;
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS));
  for (int b = 0; b < MAX_BOUNCES; b++) {
    Hit h;
    if (!intersect(o, d, h)) {
      L += T * sky(d);
      if (dot(d, SUN) > SUN_COS) {   // hit the sun by chance: MIS weight against NEE
        float w = specular ? 1.0 : lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf);
        L += T * SUN_RAD * w;
      }
      break;
    }
    bool front = dot(d, h.n) < 0.0;
    vec3 n = front ? h.n : -h.n;
    Mat m = getMat(h.mat, h.p);
    vec3 wo = -d;

    if (m.kind == 2) {                                   // glass: reflect or refract
      float eta = front ? 1.0 / m.ior : m.ior;
      vec3 wi = refract(d, n, eta);
      bool refl = dot(wi, wi) < 0.5 || random() < fresnel(dot(wo, n), eta);
      if (refl) wi = reflect(d, n);
      o = h.p + (refl ? n : -n) * 2e-4;
      d = wi;
      specular = true;
    } else if (m.kind == 1 && m.rough < 0.03) {          // perfect mirror
      T *= F_schlick(m.col, dot(n, wo));
      d = reflect(d, n);
      o = h.p + n * 2e-4;
      specular = true;
    } else {
      // next event estimation: one shadow ray toward the sun
      vec3 ld = sampleCone(SUN, SUN_COS);
      float NoL = dot(n, ld);
      if (NoL > 0.0) {
        Hit sh;
        if (!intersect(h.p + n * 2e-4, ld, sh)) {
          vec3 f; float pb;
          evalBsdf(m, n, wo, ld, f, pb);
          float w = sunPdf * sunPdf / (sunPdf * sunPdf + pb * pb);
          L += T * f * SUN_RAD * NoL / sunPdf * w;
        }
      }
      // continue the path by sampling the BRDF
      vec3 wi;
      if (m.kind == 1) { float a = max(m.rough * m.rough, 1e-3); wi = reflect(d, sampleGGX(n, a * a)); }
      else wi = sampleCosine(n);
      float NoI = dot(n, wi);
      if (NoI <= 0.0) break;
      vec3 f; float pb;
      evalBsdf(m, n, wo, wi, f, pb);
      if (pb < 1e-8) break;
      T *= f * NoI / pb;
      lastPdf = pb;
      specular = false;
      d = wi;
      o = h.p + n * 2e-4;
    }
    if (b >= 3) {                                        // Russian roulette
      float q = min(max(T.r, max(T.g, T.b)), 0.95);
      if (random() > q) break;
      T /= q;
    }
  }
  return L;
}

// ===================== camera =====================
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float e = radians(SUN_ELEV), az = radians(SUN_AZIM);
  SUN = vec3(cos(e) * sin(az), sin(e), cos(e) * cos(az));
  SUN_COS = cos(SUN_SIZE);
  SUN_RAD = vec3(1.0, 0.85, 0.68) * SUN_POWER / (2.0 * PI * (1.0 - SUN_COS));

  float yaw = 0.28, pitch = 0.2;
  if (iMouse.x > 0.0 || iMouse.y > 0.0) {
    yaw += (iMouse.x / iResolution.x - 0.5) * 5.0;
    pitch = clamp(0.2 + (iMouse.y / iResolution.y - 0.5) * 1.6, 0.02, 1.3);
  }
  vec3 target = vec3(0.0, 0.75, 0.5);
  float dist = 8.2;
  vec3 pos = target + dist * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 F = normalize(target - pos);
  vec3 R = normalize(cross(F, vec3(0.0, 1.0, 0.0)));
  vec3 U = cross(R, F);
  float tanHalf = tan(radians(FOV) * 0.5);

  vec2 px = fragCoord + vec2(random(), random()) - 0.5;          // jitter = anti-aliasing
  vec2 ndc = (2.0 * px - iResolution.xy) / iResolution.y;
  vec3 dir = normalize(F + (ndc.x * R + ndc.y * U) * tanHalf);
  vec3 o = pos;
  if (APERTURE > 0.0) {                                           // thin lens = depth of field
    vec3 focusP = pos + dir * (dist / dot(dir, F));
    float r = sqrt(random()) * APERTURE, a = 2.0 * PI * random();
    o = pos + (R * cos(a) + U * sin(a)) * r;
    dir = normalize(focusP - o);
  }
  vec3 c = radiance(o, dir);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (lum > 60.0) c *= 60.0 / lum;                                // tame fireflies (a small bias)
  fragColor = vec4(c, 1.0);
}`,
    },
    { type: 'callout', kind: 'tip', title: 'Reading the GPU code', html: `<p>Three details that differ from the CPU version. Arrays of spheres are <code>const</code> arrays, because a plain shader has no scene upload here. There is no recursion in GLSL, so <code>radiance</code> is a loop that carries a throughput <code>T</code>. And the very last lines clamp absurdly bright samples ([[firefly|fireflies]]): that adds a little bias but keeps the image clean early on. Remove the clamp and compare.</p>` },

    { type: 'h', text: 'Challenges' },
    { type: 'text', html: `<p>Ordered roughly from five minutes to an evening. Each one names where to edit. Most work in both programs.</p>` },
    { type: 'table', head: ['Challenge', 'Where and how'], rows: [
      ['<b>Golden hour.</b> Make the sun set.', '<code>SUN_ELEV = 6.0</code>, and warm up the sun colour in <code>SUN_RAD</code> (more red, less blue). Lower the sky colours too.'],
      ['<b>Make the floor a mirror</b> (or wet stone).', 'In <code>getMat</code>, id 0: return a metal, <code>Mat(1, vec3(0.9), 0.05, 1.5)</code>. For wet stone, keep the tiles but use roughness 0.1–0.2.'],
      ['<b>Frosted glass.</b>', 'Rough refraction needs a microfacet normal: sample <code>mn = sampleGGX(n, a2)</code> and use it instead of <code>n</code> in <code>refract</code>, <code>reflect</code> and the Fresnel term.'],
      ['<b>Coloured glass</b> (Beer–Lambert).', 'When a ray exits the glass (<code>!front</code>), multiply <code>T *= exp(-absorb * h.t)</code> with <code>absorb = vec3(1.7, 0.12, 1.15)</code> for green.'],
      ['<b>Add a second light.</b>', 'Add an emissive material (kind 3) with <code>L += T * emission; break;</code>. A small bright sphere works but is noisy; for clean results add NEE toward it: sample a point on the sphere, test visibility, divide by the pdf.'],
      ['<b>Add fog.</b>', 'Pick a free-flight distance <code>s = -log(1.0 - random()) / density</code>. If <code>s &lt; h.t</code>, the ray scatters in the air at <code>o + d·s</code> in a random direction (isotropic), multiplied by the fog colour. Do NEE to the sun from there for light shafts.'],
      ['<b>Animate the camera.</b>', 'Add <code>0.1 * iTime</code> to <code>yaw</code>. This block keeps averaging frames while the camera moves, so the image smears: that is exactly how motion blur is rendered (random time per sample). For a sharp animation, give each sample a random time inside a short “shutter” window instead.'],
      ['<b>Dispersion.</b>', 'Bring back lesson 18: pick a wavelength when a path enters the glass, make the IOR depend on it (Cauchy), and tint the throughput by the wavelength’s colour.'],
      ['<b>More spheres.</b>', 'Increase <code>NSPH</code> and extend both arrays. Note how the frame rate drops linearly: your motivation for a BVH.'],
      ['<b>Debug views.</b>', 'Return <code>h.n * 0.5 + 0.5</code> from <code>radiance</code> at the first hit to see normals, or <code>m.col</code> to see albedo. Every renderer has these views.'],
    ] },

    { type: 'h', text: 'The CPU path tracer' },
    { type: 'text', html: `<p>The same renderer in JavaScript, in the course's own style (arrays as vectors, <code>intersect</code> returning <code>{ t, p, n, obj }</code>). It is about 1,000× slower than the GPU, so it renders 200×112 pixels and stops after <code>SETTINGS.frames</code> samples. Its advantage: you can <code>log()</code> anything, from any pixel.</p>` },
    { type: 'code', id: 'cpu-sandbox', optional: true, canvas: [200, 112], pixelated: false,
      title: 'CPU path tracer: the readable reference',
      task: `<p>Run it (about 10–30 seconds for the full image, depending on your machine). Then try: <code>nee: false</code> to see how much next event estimation helps, <code>maxDepth: 1</code> for direct light only, or change any material in <code>scene</code>.</p>`,
      starter: `const SETTINGS = { frames: 48, maxDepth: 6, nee: true, exposure: 0.7 };

// ---------- scene ----------
const scene = { objects: [
  { type: 'plane',  point: [0, 0, 0], normal: [0, 1, 0], material: { kind: 'diffuse', color: [0.52, 0.46, 0.38], color2: [0.30, 0.26, 0.22] } },
  { type: 'sphere', center: [0, 1, 0],       radius: 1,    material: { kind: 'glass', ior: 1.5 } },
  { type: 'sphere', center: [-2.2, 0.7, 0.4], radius: 0.7, material: { kind: 'metal', color: [1.0, 0.78, 0.34], rough: 0.15 } },
  { type: 'sphere', center: [2.1, 0.6, 0.8],  radius: 0.6, material: { kind: 'diffuse', color: [0.70, 0.06, 0.04] } },
  { type: 'sphere', center: [0.9, 0.4, 2.0],  radius: 0.4, material: { kind: 'metal', color: [0.95, 0.95, 0.93], rough: 0 } },
  { type: 'sphere', center: [-0.9, 0.35, 2.1], radius: 0.35, material: { kind: 'diffuse', color: [0.05, 0.20, 0.60] } },
  { type: 'sphere', center: [3.3, 0.5, -1.2], radius: 0.5, material: { kind: 'metal', color: [0.95, 0.64, 0.54], rough: 0.35 } },
  { type: 'sphere', center: [-3.4, 0.5, -1.0], radius: 0.5, material: { kind: 'diffuse', color: [0.80, 0.80, 0.78] } },
] };

// ---------- sun and sky ----------
const elev = 24 * PI / 180, azim = 208 * PI / 180;
const sun = { dir: [Math.cos(elev) * Math.sin(azim), Math.sin(elev), Math.cos(elev) * Math.cos(azim)], cosMax: Math.cos(0.05) };
sun.pdf = 1 / (2 * PI * (1 - sun.cosMax));
sun.radiance = mul([1.0, 0.85, 0.68], 3.4 * sun.pdf);       // irradiance 3.4 spread over the disc

function sky(d) {
  const y = Math.max(d[1], 0);
  let c = mix([0.12, 0.26, 0.62], [0.55, 0.66, 0.82], Math.pow(1 - y, 5));
  const cs = Math.max(dot(d, sun.dir), 0);
  c = add(c, mul([1.0, 0.85, 0.65], 0.25 * Math.pow(cs, 6) + 0.9 * Math.pow(cs, 90)));
  return d[1] < 0 ? mul(c, 0.4) : c;
}

// ---------- intersection (lessons 5-6) ----------
function hitSphere(o, d, s) {
  const oc = sub(o, s.center), b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius;
  let h = b * b - c;
  if (h < 0) return Infinity;
  h = Math.sqrt(h);
  let t = -b - h; if (t > 1e-4) return t;
  t = -b + h; return t > 1e-4 ? t : Infinity;
}
function hitPlane(o, d, pl) {
  const den = dot(d, pl.normal);
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = dot(sub(pl.point, o), pl.normal) / den;
  return t > 1e-4 && t < 300 ? t : Infinity;
}
function intersect(scene, o, d) {
  let best = Infinity, obj = null;
  for (const ob of scene.objects) {
    const t = ob.type === 'sphere' ? hitSphere(o, d, ob) : hitPlane(o, d, ob);
    if (t < best) { best = t; obj = ob; }
  }
  if (!obj) return null;
  const p = add(o, mul(d, best));
  const outward = obj.type === 'sphere' ? div(sub(p, obj.center), obj.radius) : obj.normal;
  const front = dot(d, outward) < 0;
  return { t: best, p, n: front ? outward : mul(outward, -1), obj, front };
}
function albedo(hit) {
  const m = hit.obj.material;
  if (!m.color2) return m.color;
  const k = Math.floor(hit.p[0] / 1.5) + Math.floor(hit.p[2] / 1.5);
  return ((k % 2) + 2) % 2 === 0 ? m.color : m.color2;
}

// ---------- sampling (lessons 11-13) ----------
function onb(n) {
  const s = n[2] >= 0 ? 1 : -1, a = -1 / (s + n[2]), b = n[0] * n[1] * a;
  return [[1 + s * n[0] * n[0] * a, s * b, -s * n[0]], [b, s + n[1] * n[1] * a, -n[1]]];
}
function toWorld(v, n) { const [t, b] = onb(n); return add(add(mul(t, v[0]), mul(b, v[1])), mul(n, v[2])); }
function sampleCosine(n) {
  const u1 = random(), u2 = random(), r = Math.sqrt(u1), ph = 2 * PI * u2;
  return toWorld([r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(Math.max(0, 1 - u1))], n);
}
function sampleGGX(n, alpha) {
  const a2 = alpha * alpha, u1 = random(), u2 = random();
  const ct = Math.sqrt((1 - u2) / (1 + (a2 - 1) * u2)), st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * PI * u1;
  return toWorld([st * Math.cos(ph), st * Math.sin(ph), ct], n);
}
function sampleCone(dir, cosMax) {
  const ct = 1 - random() * (1 - cosMax), st = Math.sqrt(Math.max(0, 1 - ct * ct)), ph = 2 * PI * random();
  return toWorld([st * Math.cos(ph), st * Math.sin(ph), ct], dir);
}
function G1(c, a2) { return 2 * c / (c + Math.sqrt(a2 + (1 - a2) * c * c)); }
function schlick(f0, c) { const k = Math.pow(1 - clamp(c), 5); return f0.map(f => f + (1 - f) * k); }
function fresnel(ci, eta) {
  const s2 = eta * eta * (1 - ci * ci);
  if (s2 >= 1) return 1;
  const ct = Math.sqrt(1 - s2), rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}

// ---------- the path tracer ----------
function radiance(scene, o, d) {
  let L = [0, 0, 0], T = [1, 1, 1], countSun = true;
  for (let depth = 0; depth < SETTINGS.maxDepth; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) {
      L = add(L, mul(T, sky(d)));
      if (countSun && dot(d, sun.dir) > sun.cosMax) L = add(L, mul(T, sun.radiance));
      break;
    }
    const m = hit.obj.material, n = hit.n, wo = mul(d, -1);
    if (m.kind === 'glass') {
      const eta = hit.front ? 1 / m.ior : m.ior;
      let wi = refract(d, n, eta);
      const refl = wi === null || random() < fresnel(dot(wo, n), eta);
      if (refl) wi = reflect(d, n);
      o = add(hit.p, mul(n, refl ? 2e-4 : -2e-4));
      d = normalize(wi);
      countSun = true;
    } else if (m.kind === 'metal') {
      if (m.rough < 0.03) {
        T = mul(T, schlick(m.color, dot(n, wo)));
        d = reflect(d, n);
      } else {
        const a = m.rough * m.rough, a2 = a * a;
        const hv = sampleGGX(n, a);
        const wi = reflect(d, hv), NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
        if (NoL <= 0 || NoH <= 0) break;
        // f·cos/pdf for GGX sampled through the half vector = F · G · VoH / (NoV · NoH)
        T = mul(T, mul(schlick(m.color, VoH), G1(NoL, a2) * G1(NoV, a2) * VoH / (NoV * NoH)));
        d = wi;
      }
      o = add(hit.p, mul(n, 2e-4));
      countSun = true;                       // no NEE on metals here: the sun is found by bouncing
    } else {
      const alb = albedo(hit);
      o = add(hit.p, mul(n, 2e-4));
      if (SETTINGS.nee) {
        const ld = sampleCone(sun.dir, sun.cosMax), c = dot(n, ld);
        // f · L_sun · cos / pdf with f = albedo / π
        if (c > 0 && !intersect(scene, o, ld)) L = add(L, mul(mul(T, mul(alb, sun.radiance)), c / PI / sun.pdf));
      }
      d = sampleCosine(n);
      T = mul(T, alb);                       // cosine sampling: f·cos/pdf = albedo
      countSun = !SETTINGS.nee;              // with NEE the sun was already counted: do not count it twice
    }
    if (depth >= 3) {
      const q = Math.min(0.95, Math.max(T[0], T[1], T[2]));
      if (random() > q) break;
      T = div(T, q);
    }
  }
  return L;
}

// ---------- camera (lesson 4) and the image ----------
function makeCamera(pos, lookAt, fovDeg) {
  const forward = normalize(sub(lookAt, pos)), right = normalize(cross(forward, [0, 1, 0]));
  return { pos, forward, right, up: cross(right, forward), tanHalf: Math.tan(fovDeg * PI / 360) };
}
function cameraRay(cam, x, y) {
  const px = (2 * (x + 0.5) / width - 1) * (width / height) * cam.tanHalf;
  const py = (1 - 2 * (y + 0.5) / height) * cam.tanHalf;
  return { o: cam.pos, d: normalize(add(cam.forward, add(mul(cam.right, px), mul(cam.up, py)))) };
}
const cam = makeCamera([2.23, 2.38, 8.22], [0, 0.75, 0.5], 38);

progressive((x, y) => {
  const r = cameraRay(cam, x + random() - 0.5, y + random() - 0.5);
  return radiance(scene, r.o, r.d);
}, { frames: SETTINGS.frames, tonemap: 'aces', gamma: true, exposure: SETTINGS.exposure });`,
    },
    { type: 'callout', kind: 'try', title: 'Same physics, two languages', html: `<p>The CPU version does no MIS: it does NEE only on diffuse surfaces and lets metals find the sun by bouncing. The GPU version does NEE with MIS on every rough surface. Both are correct, and both converge to the same image. Set <code>frames: 400</code> on the CPU (and be patient) and compare the copper sphere with the GPU one: the same picture, reached by different amounts of noise.</p>` },

    { type: 'h', text: 'Debugging like a pro' },
    { type: 'text', html: `<p>Renderers fail silently: no exception, just a wrong picture. The pros debug by <b>looking at intermediate quantities as images</b>. Three views solve most bugs:</p>
<ul><li><b>Normals</b> (<code>n · 0.5 + 0.5</code> as colour): a sphere should be a smooth rainbow ball with +x red, +y green, +z blue. Wrong colours on one side mean a flipped normal.</li>
<li><b>One bounce only</b> (<code>MAX_BOUNCES = 1</code> or <code>maxDepth: 1</code>): direct light and shadows only. If this is wrong, the bug is in NEE, not in the path loop.</li>
<li><b>The white furnace</b>: a white diffuse sphere (albedo 1) inside a uniformly white sky (radiance 1). Every bounce conserves energy, so the sphere must vanish into the background. Brighter means energy is created (a wrong pdf), darker means it is lost.</li></ul>` },
    { type: 'table', head: ['What you see', 'Likely cause', 'Quick test'], rows: [
      ['Black speckles or black pixels', 'NaN from <code>sqrt</code> of a negative number, <code>normalize</code> of a zero vector, or <code>asin(1.0000001)</code>', 'Colour NaNs magenta: <code>if (c != c) return vec3(1, 0, 1)</code> (NaN is the only value not equal to itself).'],
      ['Grainy dark dots all over lit surfaces', 'Shadow acne: the shadow ray hits the surface it starts on', 'Offset the origin along the normal (<code>p + n·1e-4</code>), on the correct side for refraction.'],
      ['Image too bright, and brighter with more lights or bounces', 'Double counting a light (NEE and BSDF both add it without MIS), or a pdf too small by a factor π', 'Turn NEE off: the converged image must be identical, only noisier.'],
      ['Washed-out, milky image', 'Gamma applied twice (sRGB on top of an already-sRGB display)', 'A 50% grey should show as 188 out of 255 on screen, not 225.'],
      ['Glass is black', 'Refracted ray started on the wrong side, or bounces too few', 'Debug: return green when TIR happens, red when refracting.'],
      ['Rare super-bright pixels that never go away', 'Fireflies: a caustic path through glass or a mirror found a small light', 'Normal for unidirectional path tracing. Clamp, or use bigger lights.'],
    ] },
    { type: 'quiz', q: 'You switch next event estimation off in a correct path tracer. What should happen to the converged image (after very many samples)?', options: [
      { text: 'It gets darker, because shadow rays added light', why: 'NEE adds no new light; it finds the same light with a different strategy. Without it the BSDF bounces must find the sun by chance.' },
      'Nothing: it converges to the same image, just much more slowly (more noise at the same sample count)',
      { text: 'It gets brighter, because the sun is now counted twice', why: 'Counting twice happens when NEE is on and the bounce that hits the sun is also counted without MIS. Switching NEE off removes one of the two counts.' },
    ], answer: 1, explain: 'Every unbiased estimator converges to the same answer; good sampling only changes how fast. This makes “toggle NEE and compare” one of the best correctness tests you have.' },
    { type: 'quiz', q: 'Your render shows a few pixels that are pure black on an otherwise lit wall, and they never fade with more samples. What is the most likely cause?', options: [
      { text: 'Too few samples per pixel', why: 'Noise fades with more samples. A pixel that stays exactly black is not noise.' },
      'Every path through those pixels produces NaN (not a number), for example from the same degenerate calculation each time',
      { text: 'The tone mapper clips dark values', why: 'ACES and Reinhard compress highlights; they do not turn lit pixels pure black.' },
    ], answer: 1, explain: 'NaN plus anything is NaN, so without a guard one bad sample poisons a pixel’s average forever. This course’s engine replaces NaN samples with black, so a pixel that is NaN on every sample shows as pure black. Find it by colouring NaN magenta, then hunt for sqrt of negatives, normalize of zero vectors and asin of values just above 1.' },
    { type: 'recap', title: 'You built a path tracer', items: [
      'A path tracer is one loop: intersect, read the material, add light found by NEE, sample a new direction, multiply the throughput, repeat.',
      'The same code runs on the CPU (readable, debuggable) and the GPU (fast); the physics is identical.',
      'Correctness tests: toggle NEE and compare, the white furnace, normal and one-bounce views.',
      'Every challenge in the list is one more chapter of PBRT. Pick one and go.',
    ] },
    { type: 'text', html: `<p>The last page is a reference card: every formula from the course on one page, with the lesson where it was taught, and a table of the classic bugs. Keep it open while you build.</p>` },
  ],
});
}
