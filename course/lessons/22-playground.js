{
Course.glossary({
  'sandbox': 'A place to experiment freely. Here: complete renderers you can change without any checks or grades.',
});

Course.lesson({
  id: 'playground',
  num: 22,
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
    { type: 'text', html: `<p>Everything from the course is now in two programs below. The JavaScript one is slow and easy to read; it is the reference you can reason about. The GLSL one runs on the [[gpu]] and converges to a clean image in seconds; it is the one you show your friends. Both trace the same scene: a glass ball, gold, copper, a mirror, matte coloured balls and a sun low in the sky.</p>
<p>This is a [[sandbox]]. Nothing here is checked. Your edits are saved in the browser, and <b>Reset</b> brings back the original whenever you break something (you will, and that is the point).</p>` },
    { type: 'table', head: ['Where in the code', 'What it does', 'Taught in'], rows: [
      ['<code>hitSphere</code>, <code>intersect</code>', 'Find the nearest surface along a ray', 'Lessons 5–6 (GLSL: 17)'],
      ['<code>getMaterial</code> / <code>scene</code>', 'Materials: diffuse, metal (GGX microfacets), glass (Fresnel + Snell)', 'Lessons 7–9, 14'],
      ['<code>onb</code>, <code>sampleCosine</code>, <code>sampleGGX</code>, <code>sampleCone</code>', 'Importance sampling of the BRDF and of the sun', 'Lessons 13–16'],
      ['the <code>radiance</code> loop', 'Path tracing: bounce, multiply the throughput, Russian roulette', 'Lessons 12–13, 18'],
      ['the sun block, <code>evalBsdf</code>', 'Next event estimation and multiple importance sampling', 'Lessons 16, 18'],
      ['camera, <code>APERTURE</code>, accumulation, ACES', 'Thin lens, progressive averaging, tone mapping', 'Lessons 4, 18–19'],
    ] },

    { type: 'h', text: 'The GPU path tracer' },
    { type: 'text', html: `<p>Press <b>Run</b>. Each frame adds one sample per pixel; watch the noise melt. <b>Drag on the image</b> to orbit the camera (the horizontal position turns it, the vertical position raises it; clicking near the centre keeps the default view). The constants at the top of the shader are the knobs: sun height and direction, sun size, lens aperture, bounces.</p>` },
    { type: 'code', id: 'gpu-sandbox', lang: 'glsl', optional: true, autorun: true, accumulate: true, display: 'aces', frames: 4096, canvas: [640, 360],
      title: 'GPU path tracer: spheres, floor, sun, sky',
      task: `<p>A complete RGB path tracer in about 250 lines, with the function names of lessons 18 and 19: diffuse, GGX metal and glass materials, a sun with next event estimation and MIS, a sky, a thin-lens camera and an orbit camera on the mouse. Start with the knobs at the top, then pick a challenge from the list below.</p>`,
      starter: `// ===================== knobs: change me =====================
const int   MAX_BOUNCES = 8;
const float SUN_ELEV  = 24.0;    // degrees above the horizon
const float SUN_AZIM  = 208.0;   // degrees around the vertical axis
const float SUN_SIZE  = 0.035;   // angular radius in radians (the real sun: 0.0046)
const float SUN_POWER = 3.4;     // irradiance on a surface facing the sun
const float APERTURE  = 0.04;    // lens radius; 0.0 = pinhole, everything sharp
const float FOV       = 38.0;    // vertical field of view in degrees

const float INF = 1e30;          // "no hit": GLSL has no Infinity (lesson 17)
const float EPS = 1e-3;          // new rays start this far off the surface (lesson 18)

// ===================== scene =====================
// spheres: xyz = centre, w = radius;  SMAT = material id of each sphere (the floor is material 0)
const int NSPH = 7;
const vec4 SPHERES[NSPH] = vec4[NSPH](
  vec4( 0.0, 1.0,  0.0, 1.0),
  vec4(-2.2, 0.7,  0.4, 0.7),
  vec4( 2.1, 0.6,  0.8, 0.6),
  vec4( 0.9, 0.4,  2.0, 0.4),
  vec4(-0.9, 0.35, 2.1, 0.35),
  vec4( 3.3, 0.5, -1.2, 0.5),
  vec4(-3.4, 0.5, -1.0, 0.5)
);
const int SMAT[NSPH] = int[NSPH](1, 2, 3, 4, 5, 6, 7);

// The Material of lesson 18. type: 0 = diffuse, 1 = metal (GGX), 2 = glass
struct Material { vec3 color; int type; float rough; float ior; };

// Material(color, type, rough, ior) for a material id; p is the hit point (for the tiles)
Material getMaterial(int id, vec3 p) {
  if (id == 0) {                                   // floor: big stone tiles
    vec2 q = floor(p.xz / 1.5);
    float k = mod(q.x + q.y, 2.0);
    return Material(mix(vec3(0.52, 0.46, 0.38), vec3(0.30, 0.26, 0.22), k), 0, 1.0, 1.5);
  }
  if (id == 1) return Material(vec3(1.0), 2, 0.0, 1.5);                    // clear glass
  if (id == 2) return Material(vec3(1.0, 0.78, 0.34), 1, 0.15, 1.5);      // gold
  if (id == 3) return Material(vec3(0.70, 0.06, 0.04), 0, 1.0, 1.5);      // matte red
  if (id == 4) return Material(vec3(0.95, 0.95, 0.93), 1, 0.0, 1.5);      // mirror
  if (id == 5) return Material(vec3(0.05, 0.20, 0.60), 0, 1.0, 1.5);      // matte blue
  if (id == 6) return Material(vec3(0.95, 0.64, 0.54), 1, 0.35, 1.5);     // brushed copper
  return Material(vec3(0.80, 0.80, 0.78), 0, 1.0, 1.5);                   // white plaster
}

// ===================== intersection (lessons 5, 6, 17) =====================
struct Hit { float t; vec3 p; vec3 n; int mat; };   // n = OUTWARD normal; mat = -1 on a miss

float hitSphere(vec3 o, vec3 d, vec3 center, float radius) {
  vec3 oc = o - center;
  float b = dot(oc, d);
  float c = dot(oc, oc) - radius * radius;
  float h = b * b - c;                             // the discriminant
  if (h < 0.0) return INF;
  h = sqrt(h);
  float t = -b - h;
  if (t > 1e-4) return t;
  t = -b + h;
  return t > 1e-4 ? t : INF;
}

Hit intersect(vec3 o, vec3 d) {
  Hit h;
  h.t = INF; h.n = vec3(0.0, 1.0, 0.0); h.mat = -1;
  if (d.y < 0.0) {                                 // the floor y = 0
    float t = -o.y / d.y;
    if (t > 1e-4 && t < 300.0) { h.t = t; h.mat = 0; }
  }
  for (int i = 0; i < NSPH; i++) {
    float t = hitSphere(o, d, SPHERES[i].xyz, SPHERES[i].w);
    if (t < h.t) { h.t = t; h.mat = SMAT[i]; h.n = (o + t * d - SPHERES[i].xyz) / SPHERES[i].w; }
  }
  h.p = o + h.t * d;
  return h;
}

// ===================== sky and sun =====================
vec3 SUN_DIR; float SUN_COS; vec3 SUN_RAD;          // set in mainImage from the knobs

vec3 sky(vec3 d) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.12, 0.26, 0.62), vec3(0.55, 0.66, 0.82), pow(1.0 - y, 5.0));
  float cs = max(dot(d, SUN_DIR), 0.0);
  c += vec3(1.0, 0.85, 0.65) * (0.25 * pow(cs, 6.0) + 0.9 * pow(cs, 90.0));   // a soft glow around the sun
  return d.y < 0.0 ? c * 0.4 : c;
}

// ===================== sampling (lessons 13, 15, 16) =====================
// Tangent frame around n: the branch-free onb of lesson 18 (Duff et al. 2017).
void onb(vec3 n, out vec3 t, out vec3 b) {
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / (s + n.z);
  float c = n.x * n.y * a;
  t = vec3(1.0 + s * n.x * n.x * a, s * c, -s * n.x);
  b = vec3(c, s + n.y * n.y * a, -n.y);
}
vec3 toWorld(vec3 v, vec3 n) { vec3 t, b; onb(n, t, b); return v.x * t + v.y * b + v.z * n; }

vec3 sampleCosine(vec3 n) {                         // pdf = cos(theta) / PI
  float u1 = random(), u2 = random();
  float r = sqrt(u1), phi = 2.0 * PI * u2;
  return normalize(toWorld(vec3(r * cos(phi), r * sin(phi), sqrt(max(0.0, 1.0 - u1))), n));
}
vec3 sampleGGX(vec3 n, float alpha) {               // a microfacet normal h, pdf(h) = D(h) * (n.h)
  float a2 = alpha * alpha;
  float u1 = random(), u2 = random();
  float ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2));
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float phi = 2.0 * PI * u1;
  return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), n));
}
vec3 sampleCone(vec3 dir, float cosMax) {           // uniform inside the sun's disc, pdf = 1 / (2 PI (1 - cosMax))
  float ct = 1.0 - random() * (1.0 - cosMax);
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float phi = 2.0 * PI * random();
  return normalize(toWorld(vec3(st * cos(phi), st * sin(phi), ct), dir));
}

// ===================== materials (lessons 9 and 14) =====================
// alpha = roughness^2
float D_ggx(float NoH, float alpha) {               // how many microfacets face along h
  float a2 = alpha * alpha;
  float k = NoH * NoH * (a2 - 1.0) + 1.0;
  return a2 / (PI * k * k);
}
float G1(float NoX, float alpha) {                  // Smith masking for one direction
  float a2 = alpha * alpha;
  return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX));
}
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }

// Exact Fresnel reflectance of glass. ci = cos of the incoming angle, eta = n_from / n_to.
float fresnelDielectric(float ci, float eta) {
  float s2 = eta * eta * (1.0 - ci * ci);
  if (s2 >= 1.0) return 1.0;                        // total internal reflection
  float ct = sqrt(1.0 - s2);
  float rs = (eta * ci - ct) / (eta * ci + ct);
  float rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}

// The BRDF value f for the pair (wo, wi), and the pdf with which the bounce below
// would have picked wi. Lesson 16's evalBsdf: MIS needs both numbers.
void evalBsdf(Material m, vec3 n, vec3 wo, vec3 wi, out vec3 f, out float pdf) {
  f = vec3(0.0); pdf = 0.0;
  float NoL = dot(n, wi), NoV = dot(n, wo);
  if (NoL <= 0.0 || NoV <= 0.0) return;
  if (m.type == 0) { f = m.color / PI; pdf = NoL / PI; return; }     // Lambert, cosine sampling
  vec3 hv = normalize(wi + wo);                                      // half vector
  float NoH = max(dot(n, hv), 0.0), VoH = max(dot(wo, hv), 1e-6);
  float alpha = max(m.rough * m.rough, 1e-3);
  float D = D_ggx(NoH, alpha);
  f = F_schlick(m.color, VoH) * D * G1(NoL, alpha) * G1(NoV, alpha) / (4.0 * NoL * NoV);   // Cook-Torrance
  pdf = D * NoH / (4.0 * VoH);                                       // GGX sampling
}

// ===================== the path tracer (lessons 12, 13, 16, 18) =====================
vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0);                // light collected so far
  vec3 T = vec3(1.0);                // throughput: how much of new light still reaches the camera
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS));   // pdf of sampleCone, per steradian
  float lastPdf = 0.0;               // pdf of the last bounce direction; 0 = camera, mirror or glass
  for (int bounce = 0; bounce < MAX_BOUNCES; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {                 // escaped: the sky, and maybe the sun disc
      vec3 env = sky(d);
      if (dot(d, SUN_DIR) > SUN_COS) {   // flew into the sun by chance: MIS weight against NEE
        float w = lastPdf > 0.0 ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0;
        env += w * SUN_RAD;
      }
      L += T * env;
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;      // did we hit the outside?
    vec3 n = front ? h.n : -h.n;         // normal facing the incoming ray
    vec3 wo = -d;                        // direction back towards where we came from

    if (m.type == 2) {                                   // glass: reflect OR refract, chosen by Fresnel
      float eta = front ? 1.0 / m.ior : m.ior;
      float F = fresnelDielectric(dot(wo, n), eta);
      vec3 wt = refract(d, n, eta);                      // vec3(0.0) on total internal reflection
      if (random() < F || dot(wt, wt) < 0.5) { d = reflect(d, n); o = h.p + EPS * n; }
      else { d = wt; o = h.p - EPS * n; }                // continue on the other side of the surface
      lastPdf = 0.0;                                     // no NEE here: a sun hit counts in full
    } else if (m.type == 1 && m.rough < 0.03) {          // polished metal: a perfect mirror
      T *= F_schlick(m.color, dot(n, wo));
      d = reflect(d, n);
      o = h.p + EPS * n;
      lastPdf = 0.0;
    } else {                                             // diffuse or rough metal
      // next event estimation: one shadow ray to a random point of the sun disc
      vec3 l = sampleCone(SUN_DIR, SUN_COS);
      float NoL = dot(n, l);
      if (NoL > 0.0 && intersect(h.p + EPS * n, l).mat < 0) {
        vec3 f; float bsdfPdf;                           // the pdf the bounce below would have had for l
        evalBsdf(m, n, wo, l, f, bsdfPdf);
        float w = sunPdf * sunPdf / (sunPdf * sunPdf + bsdfPdf * bsdfPdf);
        L += T * f * SUN_RAD * NoL / sunPdf * w;
      }
      // continue the path: sample the BRDF (GGX for metal, cosine for diffuse)
      vec3 wi;
      if (m.type == 1) wi = reflect(d, sampleGGX(n, max(m.rough * m.rough, 1e-3)));
      else wi = sampleCosine(n);
      vec3 f; float pdf;
      evalBsdf(m, n, wo, wi, f, pdf);
      if (pdf < 1e-8) break;                             // sampled into the surface: the light is lost
      T *= f * dot(n, wi) / pdf;                         // throughput *= f * cos / pdf
      lastPdf = pdf;
      d = wi;
      o = h.p + EPS * n;
    }
    if (bounce >= 3) {                                   // Russian roulette (lesson 13)
      float q = min(max(T.r, max(T.g, T.b)), 0.95);
      if (random() >= q) break;
      T /= q;
    }
  }
  return L;
}

// ===================== camera (lessons 4, 18, 19) =====================
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float elev = radians(SUN_ELEV), azim = radians(SUN_AZIM);
  SUN_DIR = vec3(cos(elev) * sin(azim), sin(elev), cos(elev) * cos(azim));
  SUN_COS = cos(SUN_SIZE);
  SUN_RAD = vec3(1.0, 0.85, 0.68) * SUN_POWER / (2.0 * PI * (1.0 - SUN_COS));   // radiance = irradiance / solid angle

  float yaw = 0.28, pitch = 0.2;                                  // the orbit camera of lesson 18
  if (iMouse.x > 0.0 || iMouse.y > 0.0) {                         // the image has been dragged
    yaw += (iMouse.x / iResolution.x - 0.5) * 5.0;
    pitch = clamp(0.2 + (iMouse.y / iResolution.y - 0.5) * 1.6, 0.02, 1.3);
  }
  vec3 target = vec3(0.0, 0.75, 0.5);
  float dist = 8.2;
  vec3 pos = target + dist * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 forward = normalize(target - pos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  float tanHalf = tan(radians(FOV) * 0.5);

  vec2 px = fragCoord + vec2(random(), random()) - 0.5;          // jitter = anti-aliasing
  vec2 p = (2.0 * px - iResolution.xy) / iResolution.y;
  vec3 d = normalize(forward + tanHalf * (p.x * right + p.y * up));
  vec3 o = pos;
  if (APERTURE > 0.0) {                                           // thin lens = depth of field, focused on the target
    vec3 focusPoint = pos + d * (dist / dot(d, forward));
    float r = APERTURE * sqrt(random()), a = 2.0 * PI * random();
    o = pos + r * (cos(a) * right + sin(a) * up);
    d = normalize(focusPoint - o);
  }
  vec3 c = radiance(o, d);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (lum > 60.0) c *= 60.0 / lum;                                // firefly clamp: tames rare huge samples (a small bias)
  fragColor = vec4(c, 1.0);
}`,
    },
    { type: 'callout', kind: 'tip', title: 'Reading the GPU code', html: `<p>Three details that differ from the CPU version below. The scene is a <code>const</code> array of spheres plus the function <code>getMaterial(id)</code>, because GLSL has no objects to put in a list. Every rough surface looks for the sun in two ways, with a shadow ray (NEE) and with its bounce, and <code>evalBsdf</code> supplies the two pdfs for the MIS weights, as in lessons 16 and 18 (BSDF is the general word for a BRDF that may also transmit light). And the very last lines clamp absurdly bright samples ([[firefly|fireflies]]): that adds a little bias but keeps the image clean early on. Remove the clamp and compare.</p>` },

    { type: 'h', text: 'Challenges' },
    { type: 'text', html: `<p>Ordered from five minutes to an evening. The names are those of the GPU program; the CPU program has the same pieces.</p>` },
    { type: 'table', head: ['Challenge', 'Where and how'], rows: [
      ['<b>Golden hour.</b> Make the sun set.', '<code>SUN_ELEV = 6.0</code>, and warm up the sun colour <code>vec3(1.0, 0.85, 0.68)</code> in the <code>SUN_RAD</code> line of <code>mainImage</code> (less green, much less blue). Darken the two sky colours in <code>sky</code> too.'],
      ['<b>Debug views.</b>', 'In <code>radiance</code>, right after the line <code>vec3 wo = -d;</code>, add <code>return h.n * 0.5 + 0.5;</code> to see normals (lesson 5), or <code>return m.color;</code> to see albedo. Every renderer has these views.'],
      ['<b>More spheres.</b>', 'Increase <code>NSPH</code>, add a line to <code>SPHERES</code> and a material id to <code>SMAT</code>. Every ray tests every sphere, so each new one makes every frame slower: the reason for the BVH of lesson 21.'],
      ['<b>Make the floor shiny.</b>', 'In <code>getMaterial</code>, id 0: return a metal, <code>Material(vec3(0.9), 1, 0.05, 1.5)</code>. A roughness below 0.03 gives a perfect mirror; 0.1–0.3 with the tile colours gives brushed metal.'],
      ['<b>Coloured glass</b> (Beer–Lambert, lesson 9).', 'A ray that hits the glass from the inside (<code>!front</code>) has just travelled <code>h.t</code> through it. In the glass branch add <code>if (!front) T *= exp(-absorb * h.t);</code> with <code>vec3 absorb = vec3(1.7, 0.12, 1.15)</code> for green.'],
      ['<b>Motion blur.</b>', 'After the <code>iMouse</code> block add <code>yaw += 0.3 * random();</code>. Every sample now sees the camera at a different moment of a short swing, and the average is a photograph with motion blur. (<code>0.1 * iTime</code> also moves the camera, but this block averages every frame since the start, so the whole sweep smears into one picture.)'],
      ['<b>Add a lamp.</b>', 'Give one sphere a new material type 3 whose colour is its emitted light, e.g. <code>Material(vec3(20.0, 12.0, 5.0), 3, 1.0, 1.5)</code>, and right after <code>getMaterial</code> add <code>if (m.type == 3) { L += T * m.color; break; }</code> (lesson 13). Paths find it only by bouncing into it, so a small lamp is noisy. Harder: give it NEE. Seen from a surface point, a sphere of radius r at distance dist is a disc of directions like the sun, with <code>cosMax = sqrt(1 − r²/dist²)</code>; copy the sun block, and weight the lucky hits with <code>lastPdf</code> as for the sun, so the lamp is not counted twice.'],
      ['<b>Frosted glass.</b>', 'Give the glass a roughness (say 0.3). In the glass branch pick a microfacet normal <code>vec3 hv = sampleGGX(n, m.rough * m.rough);</code> and use <code>hv</code> instead of <code>n</code> in <code>fresnelDielectric</code>, <code>refract</code> and <code>reflect</code>. Keep <code>n</code> for the offset, on the side the new ray leaves: <code>o = h.p + (dot(d, n) &gt; 0.0 ? EPS : -EPS) * n;</code>. (This skips the G term: slightly too bright at grazing angles, fine for playing.)'],
      ['<b>Dispersion.</b>', 'Bring back lesson 20: copy <code>gauss</code>, <code>spectrumRGB</code>, <code>SPEC_NORM</code> and your <code>iorAt</code> and <code>sampleWavelength</code>. Keep <code>float lambda = 0.0;</code> per path; at the first glass hit pick the wavelength once (<code>if (lambda == 0.0) lambda = sampleWavelength(T);</code>) and use <code>iorAt(lambda)</code> instead of <code>m.ior</code>.'],
      ['<b>Add fog.</b>', 'After <code>intersect</code>, draw the distance to the next fog droplet: <code>float s = -log(1.0 - random()) / density;</code> with a density near 0.03 (the inverse-CDF recipe of lesson 11 applied to Beer–Lambert’s e<sup>−density·s</sup>; <code>log</code> undoes <code>exp</code>). If <code>s &lt; min(h.t, 60.0)</code>, the ray scatters in the air: move <code>o</code> to <code>o + d * s</code>, pick a uniformly random direction on the whole sphere (z = 1 − 2·random(), then as in lesson 11), multiply <code>T</code> by the fog colour, set <code>lastPdf = 0.0</code> and <code>continue</code>. The 60 ends the fog near the scene so the sky stays visible. Light shafts also need a shadow ray to the sun from the fog point: an evening’s work.'],
    ] },

    { type: 'h', text: 'The CPU path tracer' },
    { type: 'text', html: `<p>The same renderer in JavaScript, in the course's own style (arrays as vectors, <code>intersect</code> returning <code>{ t, p, n, obj, front }</code>). It is about 1,000× slower than the GPU, so it renders 200×112 pixels and stops after <code>SETTINGS.frames</code> samples. Its advantage: you can <code>log()</code> anything, from any pixel.</p>` },
    { type: 'code', id: 'cpu-sandbox', optional: true, canvas: [200, 112], pixelated: false,
      title: 'CPU path tracer: the readable reference',
      task: `<p>Run it (about 10–30 seconds for the full image, depending on your machine). Then try: <code>nee: false</code> to see how much next event estimation helps, <code>maxDepth: 1</code> for direct light only, or change any material in <code>scene</code>.</p>`,
      starter: `const SETTINGS = { frames: 48, maxDepth: 6, nee: true, exposure: 0.7 };
const EPS = 1e-3;                          // new rays start this far off the surface

// ---------- scene (lesson 6); material = { type: 'diffuse' | 'metal' | 'glass', ... } ----------
const scene = { objects: [
  { type: 'plane',  point: [0, 0, 0], normal: [0, 1, 0], material: { type: 'diffuse', color: [0.52, 0.46, 0.38], color2: [0.30, 0.26, 0.22] } },
  { type: 'sphere', center: [0, 1, 0],       radius: 1,    material: { type: 'glass', ior: 1.5 } },
  { type: 'sphere', center: [-2.2, 0.7, 0.4], radius: 0.7, material: { type: 'metal', color: [1.0, 0.78, 0.34], rough: 0.15 } },
  { type: 'sphere', center: [2.1, 0.6, 0.8],  radius: 0.6, material: { type: 'diffuse', color: [0.70, 0.06, 0.04] } },
  { type: 'sphere', center: [0.9, 0.4, 2.0],  radius: 0.4, material: { type: 'metal', color: [0.95, 0.95, 0.93], rough: 0 } },
  { type: 'sphere', center: [-0.9, 0.35, 2.1], radius: 0.35, material: { type: 'diffuse', color: [0.05, 0.20, 0.60] } },
  { type: 'sphere', center: [3.3, 0.5, -1.2], radius: 0.5, material: { type: 'metal', color: [0.95, 0.64, 0.54], rough: 0.35 } },
  { type: 'sphere', center: [-3.4, 0.5, -1.0], radius: 0.5, material: { type: 'diffuse', color: [0.80, 0.80, 0.78] } },
] };

// ---------- sun and sky ----------
const elev = 24 * PI / 180, azim = 208 * PI / 180;
// the sun: every direction within 0.05 radians of sun.dir (a little bigger than the GPU's 0.035: less noise)
const sun = { dir: [Math.cos(elev) * Math.sin(azim), Math.sin(elev), Math.cos(elev) * Math.cos(azim)], cosMax: Math.cos(0.05) };
sun.pdf = 1 / (2 * PI * (1 - sun.cosMax));                  // pdf of sampleCone = 1 / solid angle of the disc
sun.radiance = mul([1.0, 0.85, 0.68], 3.4 * sun.pdf);       // irradiance 3.4 spread over the disc

function sky(d) {
  const y = Math.max(d[1], 0);
  let c = mix([0.12, 0.26, 0.62], [0.55, 0.66, 0.82], Math.pow(1 - y, 5));
  const cs = Math.max(dot(d, sun.dir), 0);
  c = add(c, mul([1.0, 0.85, 0.65], 0.25 * Math.pow(cs, 6) + 0.9 * Math.pow(cs, 90)));   // a soft glow around the sun
  return d[1] < 0 ? mul(c, 0.4) : c;
}

// ---------- intersection (lessons 5-6) ----------
function hitSphere(o, d, s) {
  const oc = sub(o, s.center), b = dot(oc, d), c = dot(oc, oc) - s.radius * s.radius;
  let h = b * b - c;                       // the discriminant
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
  const front = dot(d, outward) < 0;       // did we hit the outside?
  return { t: best, p, n: front ? outward : mul(outward, -1), obj, front };
}
function albedoAt(hit) {                   // the floor has two colours: 1.5-unit tiles
  const m = hit.obj.material;
  if (!m.color2) return m.color;
  const k = Math.floor(hit.p[0] / 1.5) + Math.floor(hit.p[2] / 1.5);
  return ((k % 2) + 2) % 2 === 0 ? m.color : m.color2;
}

// ---------- sampling (lessons 13-16) ----------
function onb(n) {                          // tangent frame [t, b] around n
  const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = normalize(cross(a, n));
  return [t, cross(n, t)];
}
function toWorld(v, n) { const [t, b] = onb(n); return add(add(mul(t, v[0]), mul(b, v[1])), mul(n, v[2])); }
function sampleCosine(n) {                 // pdf = cos θ / π
  const u1 = random(), u2 = random(), r = Math.sqrt(u1), phi = 2 * PI * u2;
  return toWorld([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(Math.max(0, 1 - u1))], n);
}
function sampleGGX(n, alpha) {             // a microfacet normal h, pdf(h) = D(h) · (n·h)
  const a2 = alpha * alpha, u1 = random(), u2 = random();
  const cosT = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1)), sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT)), phi = 2 * PI * u2;
  return toWorld([sinT * Math.cos(phi), sinT * Math.sin(phi), cosT], n);
}
function sampleCone(dir, cosMax) {         // uniform inside the sun's disc, pdf = 1 / (2π (1 − cosMax))
  const cosT = 1 - random() * (1 - cosMax), sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT)), phi = 2 * PI * random();
  return toWorld([sinT * Math.cos(phi), sinT * Math.sin(phi), cosT], dir);
}

// ---------- materials (lessons 9 and 14); alpha = roughness² ----------
function G1(NoX, alpha) { const a2 = alpha * alpha; return 2 * NoX / (NoX + Math.sqrt(a2 + (1 - a2) * NoX * NoX)); }
function F_schlick(F0, c) { const k = Math.pow(1 - clamp(c), 5); return F0.map(f => f + (1 - f) * k); }
// exact Fresnel reflectance of glass: ci = cos of the incoming angle, eta = n_from / n_to
function fresnelDielectric(ci, eta) {
  const s2 = eta * eta * (1 - ci * ci);
  if (s2 >= 1) return 1;                   // total internal reflection
  const ct = Math.sqrt(1 - s2), rs = (eta * ci - ct) / (eta * ci + ct), rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}

// ---------- the path tracer (lessons 12-16) ----------
function radiance(scene, o, d) {
  let L = [0, 0, 0];                       // light collected so far
  let T = [1, 1, 1];                       // throughput: how much of new light still reaches the camera
  let countSun = true;                     // may a ray that flies into the sun disc add the sun's light?
  for (let depth = 0; depth < SETTINGS.maxDepth; depth++) {
    const hit = intersect(scene, o, d);
    if (!hit) {                            // escaped: the sky, and maybe the sun disc
      L = add(L, mul(T, sky(d)));
      if (countSun && dot(d, sun.dir) > sun.cosMax) L = add(L, mul(T, sun.radiance));
      break;
    }
    const m = hit.obj.material, n = hit.n, wo = mul(d, -1);
    if (m.type === 'glass') {              // reflect OR refract, chosen by Fresnel
      const eta = hit.front ? 1 / m.ior : m.ior;
      const wt = refract(d, n, eta);       // null on total internal reflection
      if (wt === null || random() < fresnelDielectric(dot(wo, n), eta)) {
        d = reflect(d, n);
        o = add(hit.p, mul(n, EPS));
      } else {
        d = normalize(wt);
        o = sub(hit.p, mul(n, EPS));       // continue on the other side of the surface
      }
      countSun = true;
    } else if (m.type === 'metal') {
      if (m.rough < 0.03) {                // polished: a perfect mirror
        T = mul(T, F_schlick(m.color, dot(n, wo)));
        d = reflect(d, n);
      } else {                             // rough: sample a GGX microfacet and mirror off it
        const alpha = Math.max(m.rough * m.rough, 1e-3);
        const hv = sampleGGX(n, alpha), wi = reflect(d, hv);
        const NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
        if (NoL <= 0 || VoH <= 0) break;   // reflected into the surface: the light is lost
        // f · cos / pdf = F · G1(l) · G1(v) · (v·h) / ((n·v)(n·h))
        T = mul(T, mul(F_schlick(m.color, VoH), G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH)));
        d = wi;
      }
      o = add(hit.p, mul(n, EPS));
      countSun = true;                     // no NEE on metals here: the sun is found by bouncing
    } else {                               // diffuse
      const alb = albedoAt(hit);
      o = add(hit.p, mul(n, EPS));
      if (SETTINGS.nee) {                  // next event estimation: a shadow ray to a random point of the sun
        const l = sampleCone(sun.dir, sun.cosMax), NoL = dot(n, l);
        // f · L_sun · cos / pdf, with f = albedo / π
        if (NoL > 0 && !intersect(scene, o, l)) L = add(L, mul(mul(T, mul(alb, sun.radiance)), NoL / PI / sun.pdf));
      }
      d = sampleCosine(n);
      T = mul(T, alb);                     // cosine sampling: f · cos / pdf = albedo
      countSun = !SETTINGS.nee;            // with NEE the sun is already counted: never count it twice
    }
    if (depth >= 3) {                      // Russian roulette
      const q = Math.min(0.95, Math.max(T[0], T[1], T[2]));
      if (random() >= q) break;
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
    { type: 'callout', kind: 'try', title: 'Same physics, two languages', html: `<p>The CPU version does no MIS: it does NEE only on diffuse surfaces and lets metals find the sun by bouncing. The GPU version does NEE with MIS on every rough surface. Both are correct: for the same scene they converge to the same image. The two scenes differ in two knobs only: the CPU sun disc is a little bigger (0.05 rad, to keep the noise down) and its camera is a pinhole. Set <code>SUN_SIZE = 0.05</code> and <code>APERTURE = 0.0</code> on the GPU, <code>frames: 400</code> on the CPU (and be patient), and compare the copper sphere: the same picture, reached by different amounts of noise.</p>` },

    { type: 'h', text: 'Debugging like a pro' },
    { type: 'text', html: `<p>Renderers fail silently: no exception, just a wrong picture. The pros debug by <b>looking at intermediate quantities as images</b>. Three views solve most bugs:</p>
<ul><li><b>Normals</b> (<code>n · 0.5 + 0.5</code> as colour): a sphere should be a smooth rainbow ball with +x red, +y green, +z blue. Wrong colours on one side mean a flipped normal.</li>
<li><b>One bounce only</b> (<code>MAX_BOUNCES = 1</code> or <code>maxDepth: 1</code>): direct sunlight and shadows only (glass and mirrors turn black: they have no light of their own). If this is wrong, the bug is in the intersection or in NEE, not in the bounces.</li>
<li><b>The white furnace</b> (lesson 10): a white diffuse sphere (albedo 1) inside a uniformly white sky (radiance 1). Every bounce conserves energy, so the sphere must vanish into the background. Brighter means energy is created (a wrong pdf), darker means it is lost.</li></ul>` },
    { type: 'table', head: ['What you see', 'Likely cause', 'Quick test'], rows: [
      ['Black speckles or black pixels', 'NaN from <code>sqrt</code> of a negative number, <code>normalize</code> of a zero vector, or <code>asin(1.0000001)</code>', 'Colour NaNs magenta. GLSL, before <code>fragColor</code>: <code>if (any(isnan(c))) c = vec3(1.0, 0.0, 1.0);</code>. JavaScript: <code>if (c[0] !== c[0])</code> (NaN is the only value not equal to itself).'],
      ['Grainy dark dots all over lit surfaces', 'Shadow acne: the shadow ray hits the surface it starts on', 'Offset the origin along the normal (<code>p + EPS·n</code>, or <code>p − EPS·n</code> for a refracted ray).'],
      ['Image too bright, and brighter with more lights or bounces', 'Double counting a light (NEE and BSDF both add it without MIS), or a pdf too small by a factor π', 'Turn NEE off: the converged image must be identical, only noisier.'],
      ['Washed-out, milky image', 'Gamma applied twice (sRGB on top of an already-sRGB display)', 'Without tone mapping, a linear 0.5 should show as 188 out of 255 on screen, not 223.'],
      ['Glass is black', 'Refracted ray started on the wrong side, or bounces too few', 'Debug: return green when TIR happens, red when refracting.'],
      ['Rare super-bright pixels that fade only very slowly', 'Fireflies: a caustic path through glass or a mirror found a small light', 'Normal for a path tracer that starts every path at the camera. Clamp, or use bigger lights.'],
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
