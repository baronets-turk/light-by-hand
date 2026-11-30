{
Course.glossary({
  'hash function': 'A function that scrambles its input bits so that nearby inputs give unrelated-looking outputs. On the GPU we hash the pixel position and frame number to get random numbers.',
  'pcg': 'Permuted Congruential Generator: a tiny random number generator (multiply, add, then shuffle the bits by a data-dependent shift). Its one-step version is a fast, high-quality GPU hash.',
  'ping-pong buffers': 'Two textures used alternately: one frame reads A and writes B, the next reads B and writes A. Needed because a GPU pass cannot read the texture it is writing.',
  'progressive rendering': 'Adding one more sample per pixel every frame and showing the running average, so the image starts noisy and keeps getting cleaner.',
  'throughput': 'In an iterative path tracer, the product of all the surface weights (colour × cosine ÷ probability) collected along the path so far. It says how much of the light found later reaches the camera.',
  'russian roulette': 'Ending a path at random with probability 1 − q, and dividing the surviving path’s throughput by q. Saves work on paths that carry little light without biasing the average.',
  'next event estimation': 'At each bounce, also sending a shadow ray straight towards a light and adding its contribution. Finds small bright lights that random bounces would almost never hit.',
  'multiple importance sampling': 'Combining two sampling strategies that can find the same light (e.g. aiming at the sun vs. bouncing into it) with weights that sum to one, so each one is trusted where it has low noise.',
  'fresnel': 'The fraction of light a surface reflects depends on the angle: at grazing angles every surface becomes a mirror. Fresnel’s equations give the exact amount; Schlick’s formula approximates it.',
  'microfacet': 'A model of a rough surface as countless tiny perfect mirrors with randomly tilted normals. GGX is the distribution of those tilts most renderers use.',
});

const pre = s => '<pre style="background:var(--code);padding:10px 12px;border-radius:8px;overflow-x:auto;font-size:13px;line-height:1.5;margin:8px 0">' + s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</pre>';

const BASE = `const float INF = 1e30;
const float EPS = 1e-3;

struct Hit { float t; vec3 p; vec3 n; int mat; };   // n = OUTWARD normal; mat = -1 on a miss
struct Material { vec3 color; int type; float rough; float ior; };   // type: 0 diffuse, 1 metal, 2 glass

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
const vec4 SPHERES[NSPH] = vec4[NSPH](      // xyz = centre, w = radius
  vec4( 0.0, 1.0,  0.0, 1.0),
  vec4(-2.2, 0.7,  0.6, 0.7),
  vec4( 2.1, 0.6,  0.8, 0.6),
  vec4( 0.9, 0.35, 2.0, 0.35));

// The floor y = 0 is material 0, sphere i is material i + 1.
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

// Orthonormal basis around n (Duff et al. 2017): t, b, n are perpendicular unit vectors.
void onb(vec3 n, out vec3 t, out vec3 b) {
  float s = n.z >= 0.0 ? 1.0 : -1.0;
  float a = -1.0 / (s + n.z);
  float c = n.x * n.y * a;
  t = vec3(1.0 + s * n.x * n.x * a, s * c, -s * n.x);
  b = vec3(c, s + n.y * n.y * a, -n.y);
}

// Cosine-weighted direction around n: pdf = cos(theta) / PI.
vec3 sampleCosine(vec3 n) {
  float u1 = random(), u2 = random();
  float r = sqrt(u1), phi = 2.0 * PI * u2;
  vec3 t, b;
  onb(n, t, b);
  return normalize(r * cos(phi) * t + r * sin(phi) * b + sqrt(max(0.0, 1.0 - u1)) * n);
}

vec3 cameraRay(vec2 fragCoord, vec3 pos, vec3 lookAt, float fovDeg) {
  vec3 forward = normalize(lookAt - pos);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  float tanHalf = tan(radians(fovDeg) * 0.5);
  vec2 p = (2.0 * fragCoord - iResolution.xy) / iResolution.y;
  return normalize(forward + tanHalf * (p.x * right + p.y * up));
}`;

const SKY_SOFT = `
// A bright overcast-ish sky: the only light source for now.
vec3 sky(vec3 d) {
  float y = max(d.y, 0.0);
  return mix(vec3(0.62, 0.58, 0.52), vec3(0.16, 0.28, 0.6), sqrt(y));
}`;

const MAT_DIFFUSE = `
Material getMaterial(int id, vec3 p) {
  Material m;
  m.type = 0; m.rough = 1.0; m.ior = 1.5;
  if (id == 0) { float k = mod(floor(p.x) + floor(p.z), 2.0); m.color = mix(vec3(0.75), vec3(0.55), k); }
  else if (id == 1) m.color = vec3(0.8);
  else if (id == 2) m.color = vec3(0.9, 0.7, 0.3);
  else if (id == 3) m.color = vec3(0.75, 0.1, 0.08);
  else m.color = vec3(0.1, 0.2, 0.7);
  return m;
}`;

const MAT_FULL = `
Material getMaterial(int id, vec3 p) {
  Material m;
  m.type = 0; m.rough = 1.0; m.ior = 1.5;
  if (id == 0) { float k = mod(floor(p.x) + floor(p.z), 2.0); m.color = mix(vec3(0.6), vec3(0.38), k); }
  else if (id == 1) { m.type = 2; m.color = vec3(1.0); m.ior = 1.5; }                 // clear glass
  else if (id == 2) { m.type = 1; m.color = vec3(1.0, 0.78, 0.34); m.rough = 0.25; }   // gold
  else if (id == 3) m.color = vec3(0.75, 0.1, 0.08);                                  // red matte
  else { m.type = 1; m.color = vec3(0.95, 0.95, 0.93); m.rough = 0.02; }              // silver mirror
  return m;
}

// GGX microfacet helpers (lesson 13). alpha = roughness^2.
vec3 sampleGGX(vec3 n, float alpha) {           // a microfacet normal h, pdf(h) = D(h) * (n.h)
  float a2 = alpha * alpha;
  float u1 = random(), u2 = random();
  float ct = sqrt((1.0 - u2) / (1.0 + (a2 - 1.0) * u2));
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float phi = 2.0 * PI * u1;
  vec3 t, b;
  onb(n, t, b);
  return normalize(st * cos(phi) * t + st * sin(phi) * b + ct * n);
}
float G1(float NoX, float alpha) {               // Smith masking for one direction
  float a2 = alpha * alpha;
  return 2.0 * NoX / (NoX + sqrt(a2 + (1.0 - a2) * NoX * NoX));
}
vec3 F_schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0); }

// Exact Fresnel reflectance of a dielectric. ci = cos of the incoming angle, eta = n_from / n_to.
float fresnelDielectric(float ci, float eta) {
  float s2 = eta * eta * (1.0 - ci * ci);
  if (s2 >= 1.0) return 1.0;                    // total internal reflection
  float ct = sqrt(1.0 - s2);
  float rs = (eta * ci - ct) / (eta * ci + ct);
  float rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}`;

const RAD_DIFFUSE = `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0);   // light collected so far
  vec3 T = vec3(1.0);   // throughput: how much of new light still reaches the camera
  for (int bounce = 0; bounce < 8; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {                       // escaped: the sky is the light
      L += T * sky(d);
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    vec3 n = dot(d, h.n) < 0.0 ? h.n : -h.n;
    T *= m.color;                          // f * cos / pdf = (albedo/PI) * cos / (cos/PI) = albedo
    d = sampleCosine(n);
    o = h.p + EPS * n;                     // lift off the surface (no self-hits)
  }
  return L;
}`;

const MAIN_FIXED = `
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o = vec3(0.0, 1.5, 6.5);
  vec3 d = cameraRay(fragCoord, o, vec3(0.0, 0.7, 0.5), 40.0);
  fragColor = vec4(radiance(o, d), 1.0);
}`;

const RAD_MATERIALS = `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  for (int bounce = 0; bounce < 10; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) { L += T * sky(d); break; }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;        // did we hit the outside?
    vec3 n = front ? h.n : -h.n;           // normal facing the incoming ray
    vec3 wo = -d;                          // direction back towards where we came from
    if (m.type == 0) {                     // diffuse
      T *= m.color;
      d = sampleCosine(n);
      o = h.p + EPS * n;
    } else if (m.type == 1) {              // metal: GGX reflection
      float alpha = max(m.rough * m.rough, 1e-3);
      vec3 hv = sampleGGX(n, alpha);
      vec3 wi = reflect(d, hv);
      float NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
      if (NoL <= 0.0 || VoH <= 0.0) break; // reflected into the surface: the light is lost
      T *= F_schlick(m.color, VoH) * G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH);
      d = wi;
      o = h.p + EPS * n;
    } else {                               // glass: reflect OR refract, chosen by Fresnel
      float eta = front ? 1.0 / m.ior : m.ior;
      float F = fresnelDielectric(dot(wo, n), eta);
      vec3 wt = refract(d, n, eta);
      if (random() < F || dot(wt, wt) == 0.0) {
        d = reflect(d, n);
        o = h.p + EPS * n;
      } else {
        d = wt;
        o = h.p - EPS * n;                 // continue on the other side of the surface
      }
    }
  }
  return L;
}`;

const RAD_MATERIALS_STARTER = `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  for (int bounce = 0; bounce < 10; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) { L += T * sky(d); break; }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;        // did we hit the outside?
    vec3 n = front ? h.n : -h.n;           // normal facing the incoming ray
    vec3 wo = -d;                          // direction back towards where we came from
    if (m.type == 1) {
      // TODO metal: alpha = max(rough^2, 1e-3); hv = sampleGGX(n, alpha); wi = reflect(d, hv)
      //   stop if wi goes below the surface; multiply T by F * G1 * G1 * VoH / (NoV * NoH)
      T *= m.color;
      d = reflect(d, n);
      o = h.p + EPS * n;
    } else if (m.type == 2) {
      // TODO glass: eta = front ? 1/ior : ior; F = fresnelDielectric(dot(wo, n), eta)
      //   with probability F reflect, otherwise refract(d, n, eta) and step THROUGH the surface
      T *= m.color;
      d = reflect(d, n);
      o = h.p + EPS * n;
    } else {                               // diffuse (done)
      T *= m.color;
      d = sampleCosine(n);
      o = h.p + EPS * n;
    }
  }
  return L;
}`;

const ORBIT_MAIN = `
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  float yaw = 0.5, pitch = 0.25;                         // default view
  if (iMouse.x > 0.0 || iMouse.y > 0.0) {                // the image has been dragged
    yaw = 2.0 * PI * (iMouse.x / iResolution.x) - PI;    // left..right edge = -180..+180 degrees
    pitch = 0.05 + 1.3 * (iMouse.y / iResolution.y);     // bottom..top = almost level..steep
  }
  vec3 target = vec3(0.0, 0.7, 0.5);
  float dist = 7.0;
  vec3 o = target + dist * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 d = cameraRay(fragCoord, o, target, 40.0);
  fragColor = vec4(radiance(o, d), 1.0);
}`;

const SUN_PRELUDE = BASE + MAT_FULL + `

// A clear blue sky (without the sun disc) and a sun: a small bright disc of angular radius 0.035 rad.
vec3 sky(vec3 d) {
  float y = max(d.y, 0.0);
  return mix(vec3(0.22, 0.27, 0.36), vec3(0.04, 0.1, 0.3), sqrt(y));
}
const vec3 SUN_DIR = vec3(-0.5500, 0.5736, 0.6070);   // unit vector towards the sun (elevation 35 degrees)
const float SUN_COS = 0.99939;                        // cos(0.035): the sun is the cone dot(d, SUN_DIR) > SUN_COS
const vec3 SUN_RAD = vec3(800.0, 740.0, 640.0);       // radiance of the sun disc (gives an irradiance of about 3)

// Uniform direction inside the cone around dir: pdf = 1 / (2 PI (1 - cosMax)).
vec3 sampleCone(vec3 dir, float cosMax) {
  float ct = 1.0 - random() * (1.0 - cosMax);
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  float phi = 2.0 * PI * random();
  vec3 t, b;
  onb(dir, t, b);
  return normalize(st * cos(phi) * t + st * sin(phi) * b + ct * dir);
}

// The orbit camera from the previous exercise; returns the ray direction, writes the origin.
vec3 orbitCamera(vec2 fragCoord, out vec3 o) {
  float yaw = 0.5, pitch = 0.25;
  if (iMouse.x > 0.0 || iMouse.y > 0.0) {
    yaw = 2.0 * PI * (iMouse.x / iResolution.x) - PI;
    pitch = 0.05 + 1.3 * (iMouse.y / iResolution.y);
  }
  vec3 target = vec3(0.0, 0.7, 0.5);
  o = target + 7.0 * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  return cameraRay(fragCoord, o, target, 40.0);
}`;

const SUN_MAIN = `
void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 o;
  vec3 d = orbitCamera(fragCoord, o);
  vec3 c = radiance(o, d);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (lum > 50.0) c *= 50.0 / lum;       // firefly clamp: tames rare huge samples (slightly biased)
  fragColor = vec4(c, 1.0);
}`;

const RAD_SUN_TAIL = `
    } else if (m.type == 1) {              // metal (as before)
      float alpha = max(m.rough * m.rough, 1e-3);
      vec3 hv = sampleGGX(n, alpha);
      vec3 wi = reflect(d, hv);
      float NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);
      if (NoL <= 0.0 || VoH <= 0.0) break;
      T *= F_schlick(m.color, VoH) * G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH);
      d = wi;
      o = h.p + EPS * n;
      lastPdf = 0.0;                       // nearly a mirror: no NEE here, so no MIS weight later
    } else {                               // glass (as before)
      float eta = front ? 1.0 / m.ior : m.ior;
      float F = fresnelDielectric(dot(wo, n), eta);
      vec3 wt = refract(d, n, eta);
      if (random() < F || dot(wt, wt) == 0.0) { d = reflect(d, n); o = h.p + EPS * n; }
      else { d = wt; o = h.p - EPS * n; }
      lastPdf = 0.0;
    }
  }
  return L;
}`;

const RAD_SUN = `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS));   // pdf of sampleCone, per steradian
  float lastPdf = 0.0;                     // pdf of the last diffuse bounce direction; 0 = camera or mirror-like
  for (int bounce = 0; bounce < 10; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {
      vec3 env = sky(d);
      if (dot(d, SUN_DIR) > SUN_COS) {     // the ray flew into the sun disc
        float w = lastPdf > 0.0 ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0;
        env += w * SUN_RAD;
      }
      L += T * env;
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;
    vec3 n = front ? h.n : -h.n;
    vec3 wo = -d;
    if (m.type == 0) {
      // Next event estimation: a shadow ray to a random point of the sun disc.
      vec3 l = sampleCone(SUN_DIR, SUN_COS);
      float NoL = dot(n, l);
      if (NoL > 0.0 && intersect(h.p + EPS * n, l).mat < 0) {
        float bsdfPdf = NoL / PI;          // the pdf sampleCosine would have had for l
        float w = sunPdf * sunPdf / (sunPdf * sunPdf + bsdfPdf * bsdfPdf);
        L += T * (m.color / PI) * SUN_RAD * NoL / sunPdf * w;
      }
      T *= m.color;
      d = sampleCosine(n);
      lastPdf = dot(n, d) / PI;
      o = h.p + EPS * n;` + RAD_SUN_TAIL;

const RAD_SUN_STARTER = `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0), T = vec3(1.0);
  float sunPdf = 1.0 / (2.0 * PI * (1.0 - SUN_COS));   // pdf of sampleCone, per steradian
  float lastPdf = 0.0;                     // pdf of the last diffuse bounce direction; 0 = camera or mirror-like
  for (int bounce = 0; bounce < 10; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {
      vec3 env = sky(d);
      if (dot(d, SUN_DIR) > SUN_COS) {     // the ray flew into the sun disc
        float w = 1.0;                     // TODO: MIS weight (1.0 if lastPdf == 0)
        env += w * SUN_RAD;
      }
      L += T * env;
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    bool front = dot(d, h.n) < 0.0;
    vec3 n = front ? h.n : -h.n;
    vec3 wo = -d;
    if (m.type == 0) {
      // TODO next event estimation:
      //   l = sampleCone(SUN_DIR, SUN_COS); if the sun is above the surface and the shadow ray
      //   from h.p + EPS * n towards l escapes, add T * (albedo / PI) * SUN_RAD * NoL / sunPdf * w
      T *= m.color;
      d = sampleCosine(n);
      lastPdf = dot(n, d) / PI;
      o = h.p + EPS * n;` + RAD_SUN_TAIL;

Course.lesson({
  id: 'gpu-path-tracer',
  num: 16,
  part: 'The GPU',
  title: 'A path tracer on the GPU',
  minutes: 70,
  summary: 'Random numbers from bit-twiddling, a running average kept in floating-point textures, recursion unrolled into a loop, and your whole path tracer (glass, gold, the sun with NEE and MIS) converging in seconds.',
  goals: [
    'make good random numbers inside a shader with a [[hash function]] such as [[pcg|PCG]]',
    'explain [[progressive rendering]] with two float textures ([[ping-pong buffers]])',
    'turn the recursive <code>radiance</code> into a loop with a [[throughput]] variable',
    'write a GPU path tracer with diffuse, metal and glass materials, an orbit camera, and the sun via [[next event estimation]] and [[multiple importance sampling]]',
  ],
  blocks: [
    { type: 'h', text: 'Three things the GPU does not give you' },
    { type: 'text', html: `<p>Your CPU path tracer leaned on three conveniences. A [[shader]] has none of them:</p>
<ol><li><b><code>Math.random()</code>.</b> There is no random generator on the GPU. Two million pixels run at once, and a single shared generator would be a traffic jam. Each pixel needs its own stream of random numbers, and they must not look alike.</li>
<li><b>Memory between runs.</b> <code>progressive()</code> kept a big array of sums. A fragment shader writes one colour and forgets everything. To average thousands of samples we must store the sum somewhere the next frame can read.</li>
<li><b>Recursion.</b> <code>radiance()</code> called itself for each bounce. [[glsl|GLSL]] forbids recursion outright, because GPU lanes have no call stack to grow.</li></ol>
<p>Each problem has a neat solution, and together they are the skeleton of every GPU path tracer, including the demo you built. Let us take them one at a time.</p>` },

    { type: 'h', text: 'Random numbers from a hash' },
    { type: 'text', html: `<p>The trick: we do not need a <i>sequence</i> of random numbers so much as a function that turns <b>(pixel x, pixel y, frame number)</b> into a number that <i>looks</i> random. That is a [[hash function]]. Feed it neighbouring pixels and it must give unrelated outputs; feed it the next frame and it must give a fresh value.</p>
<p>Then each call to <code>random()</code> hashes the previous output again. That gives every pixel its own private sequence, starting from a seed made of its coordinates and the frame number. The course engine does exactly this before calling your <code>mainImage</code>:</p>
${pre(`uint _seed;
uint _pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;              // one step of a linear congruential generator
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;  // shuffle: shift by an amount read from the top bits
  return (w >> 22u) ^ w;
}
float random() { _seed = _pcg(_seed); return float(_seed) * (1.0 / 4294967296.0); }

// in main(), once per pixel per frame:
_seed = _pcg(uint(gl_FragCoord.x) * 1973u + _pcg(uint(gl_FragCoord.y) * 9277u + _pcg(uint(iFrame) * 26699u)));`)}
<p>This is the [[pcg|PCG]] hash. <code>uint</code> arithmetic on the GPU wraps around at 2³², exactly like the C code it came from, so the multiplications “overflow” on purpose: that is where the scrambling happens.</p>` },
    { type: 'math', formula: 's = v · 747796405 + 2891336453          (mod 2³²)\nw = ( (s >> (<span class="hl">(s >> 28) + 4</span>)) ⊕ s ) · 277803737   (mod 2³²)\nout = (w >> 22) ⊕ w          u = out / 2³²  ∈ [0, 1)', legend: [
      ['v', 'the input: a seed or the previous output, a 32-bit unsigned integer'],
      ['mod 2³²', 'keep only the lowest 32 bits; uint arithmetic does this for free'],
      ['>>', 'shift right: move bits towards the low end, dropping the lowest ones'],
      ['⊕', 'XOR, bit by bit: 1 where the two inputs differ'],
      ['(s >> 28) + 4', 'the “permutation”: the shift amount depends on the top 4 bits of s, which breaks the regular patterns of the plain LCG step'],
      ['u', 'the final float in [0, 1)'],
    ], caption: 'Jarzynski and Olano (2020) compared dozens of GPU hashes; this one-step PCG was the best trade-off between speed and quality.' },
    { type: 'widget', title: 'Good and bad random numbers', caption: 'Left: the first random() value of each pixel, as grey. Middle: histogram of all values (a good generator is flat). Right: each pixel’s first value against its second (a good generator fills the square evenly). Change the generator and the frame.', setup(el, api) {
      const RW = 96, RH = 54, u32 = v => v >>> 0;
      const pcg = v => { const s = u32(Math.imul(v, 747796405) + 2891336453); const w = u32(Math.imul(u32((s >>> ((s >>> 28) + 4)) ^ s), 277803737)); return u32((w >>> 22) ^ w); };
      const gens = {
        pcg: (x, y, f) => { let s = pcg(u32(Math.imul(x, 1973) + pcg(u32(Math.imul(y, 9277) + pcg(u32(Math.imul(f, 26699))))))); return () => { s = pcg(s); return s / 4294967296; }; },
        lcg: (x, y, f) => { let s = u32(x + RW * y + f * RW * RH); return () => { s = u32(Math.imul(s, 1664525) + 1013904223); return s / 4294967296; }; },
        tiny: (x, y, f) => { let s = (x + y * RW + f * 7) & 255; return () => { s = (5 * s + 1) & 255; return s / 256; }; },
        same: (x, y, f) => { let s = pcg(f + 1); return () => { s = pcg(s); return s / 4294967296; }; },
      };
      const notes = {
        pcg: 'PCG hash of (x, y, frame), what the engine uses: no visible structure, flat histogram, the square fills evenly.',
        lcg: 'A decent 32-bit LCG, but seeded with x + W·y: neighbouring pixels get neighbouring seeds, and one LCG step maps them to almost equal outputs. A fine generator with a bad seed is a bad generator.',
        tiny: 'An LCG with only 256 states: the outputs repeat, and consecutive pairs fall on a few straight lines (the lattice on the right).',
        same: 'Seeded with the frame only: every pixel gets the same number, so the whole image is one flat grey that flickers per frame. Averaging never removes this “noise”.',
      };
      const st = { gen: 'pcg', frame: 0, anim: false };
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const oc = off.getContext('2d'), img = oc.createImageData(RW, RH);
      let first = [], second = [];
      const compute = () => {
        first = []; second = [];
        for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
          const r = gens[st.gen](x, y, st.frame); const a = r(), b = r();
          first.push(a); second.push(b);
          const k = ((RH - 1 - y) * RW + x) * 4, g = Math.round(255 * a);
          img.data[k] = img.data[k + 1] = img.data[k + 2] = g; img.data[k + 3] = 255;
        }
        oc.putImageData(img, 0, 0);
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const mute = api.css('--mute'), ray = api.css('--ray'), ink = api.css('--ink'), line = api.css('--line');
        const iw = Math.min(W * 0.46, (H - 30) * RW / RH), ih = iw * RH / RW;
        g.imageSmoothingEnabled = false; g.drawImage(off, 8, 10, iw, ih);
        const rest = W - iw - 24, bw = rest / 2 - 8, bx = iw + 20, by = 10, bh = Math.min(ih, bw);
        const bins = new Array(16).fill(0); first.forEach(v => bins[Math.min(15, Math.floor(v * 16))]++);
        const mx = Math.max(...bins, first.length / 8);
        g.strokeStyle = line; g.strokeRect(bx, by, bw, bh);
        bins.forEach((c, i) => { g.fillStyle = ray; const hh = c / mx * (bh - 4); g.fillRect(bx + i * bw / 16 + 1, by + bh - hh, bw / 16 - 2, hh); });
        api.line(g, [bx, by + bh - first.length / 16 / mx * (bh - 4)], [bx + bw, by + bh - first.length / 16 / mx * (bh - 4)], ink, 1, [4, 4]);
        api.text(g, 'histogram', bx + bw / 2, by + bh + 12, mute, 'center', 11);
        const sx = bx + bw + 16, sw = bw;
        g.strokeStyle = line; g.strokeRect(sx, by, sw, bh);
        g.fillStyle = api.css('--nrm');
        for (let i = 0; i < first.length; i++) g.fillRect(sx + first[i] * sw - 0.75, by + bh - second[i] * bh - 0.75, 1.5, 1.5);
        api.text(g, '(1st, 2nd) pairs', sx + sw / 2, by + bh + 12, mute, 'center', 11);
      }, { height: 260 });
      const ro = api.readout(el);
      const upd = () => { compute(); const m = first.reduce((a, b) => a + b, 0) / first.length; const v = first.reduce((a, b) => a + (b - m) * (b - m), 0) / first.length; ro.innerHTML = `mean ${m.toFixed(3)} (ideal 0.500) · variance ${v.toFixed(4)} (ideal 1/12 = 0.0833)<br>${notes[st.gen]}`; f.redraw(); };
      const c = api.controls(el);
      c.select({ label: 'Generator', options: [['pcg', 'PCG hash of (x, y, frame)'], ['lcg', 'LCG seeded with x + W·y'], ['tiny', 'tiny LCG, 256 states'], ['same', 'same seed for all pixels']], value: 'pcg', onChange: v => { st.gen = v; upd(); } });
      const fs = c.slider({ label: 'iFrame', min: 0, max: 100, step: 1, value: 0, format: v => String(v), onInput: v => { st.frame = v; upd(); } });
      c.check({ label: 'animate frames', value: false, onChange: v => { st.anim = v; if (v) lp.start(); } });
      let acc = 0;
      const lp = api.loop(dt => { if (!st.anim) return false; acc += dt; if (acc > 0.12) { acc = 0; st.frame = (st.frame + 1) % 101; fs.set(st.frame); upd(); } });
      upd();
    } },
    { type: 'callout', kind: 'history', title: 'The famous sine hash', html: `<p>Many shaders online use <code>fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453)</code>. It looks random at first, but it relies on how precisely the GPU computes <code>sin</code> of large numbers, which differs between vendors, and its quality collapses for large inputs in 32-bit floats. Integer hashes like PCG give identical bits on every GPU and need no transcendental functions. Your demo still uses a cheap float hash (Dave Hoskins’ “hash without sine”) for the floor’s texture pattern, where quality hardly matters, and PCG for everything Monte Carlo.</p>` },
    { type: 'quiz', q: 'You forget the frame number and seed each pixel with its coordinates only. You accumulate 1,000 frames. What do you see?', options: [
      { text: 'A clean image, just slower to converge', why: 'Every frame repeats exactly the same random numbers per pixel, so there is nothing new to average.' },
      'The same noisy image as after one frame: each pixel repeats the same path every frame',
      { text: 'A black image', why: 'The paths still find light; they just find the same light every time.' },
    ], answer: 1, explain: 'Averaging only helps if the samples differ. With a frame-independent seed each pixel traces the identical path every frame, so the average of 1,000 copies equals the first one: frozen noise.' },

    { type: 'h', text: 'Remembering: two float textures' },
    { type: 'text', html: `<p>A Monte Carlo pixel value is the average of many samples. The GPU computes one sample per pixel per frame, so we keep a running <b>sum</b> in a texture: a 2D array of RGBA values in GPU memory. Each frame, the shader reads the old sum for its pixel, adds the new sample, and writes the new sum. To display, divide the sum by the number of samples. That is [[progressive rendering]].</p>
<p>One catch: a GPU pass may not read from the texture it is writing to. Thousands of pixels run in an unpredictable order and caches would serve stale data, so WebGL forbids that “feedback loop”. The fix is [[ping-pong buffers]]: two textures A and B. Frame 0 reads A, writes B. Frame 1 reads B, writes A. And so on, swapping each time.</p>
<p>The textures must be <b>32-bit float</b> (<code>RGBA32F</code>), not the usual 8 bits per channel. After 4,000 samples a sum may reach thousands, and one more sample must still change it by a tiny amount. Eight-bit storage would round every new sample away.</p>` },
    { type: 'math', formula: 'S₀ = 0,     S<span class="hb">ₙ</span> = S<span class="hb">ₙ₋₁</span> + x<span class="hb">ₙ</span>          (stored in the texture, frame by frame)\nshown = S<span class="hb">ₙ</span> / n          error ≈ <span class="hl">σ / √n</span>', legend: [
      ['xₙ', 'the colour of sample number n for this pixel (one random light path)'],
      ['Sₙ', 'running sum of the first n samples; the alpha channel counts n by adding 1 each frame'],
      ['shown', 'what reaches the screen: the average'],
      ['σ', 'the spread (standard deviation) of single samples: large for paths that rarely find light'],
      ['σ / √n', 'typical error of the average: 4× the samples halve the noise (lesson 10)'],
    ] },
    { type: 'widget', title: 'Ping-pong accumulation, frame by frame', caption: 'Each frame, every pixel adds one random sample (here: 1 if the path found the light, 0 if not) to its sum. Left: the shown average. Middle: which texture is read and which is written this frame. Right: the average error against the number of samples, on log–log axes; the dashed line is σ/√n.', setup(el, api) {
      const RW = 64, RH = 36, N = RW * RH;
      const truth = new Float32Array(N);
      for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
        const x = (i + 0.5) / RW * 2 - 1, y = (j + 0.5) / RH * 2 - 1;
        const ds = Math.hypot((x - 0.1) * 1.7, (y + 0.35) * 2.6);
        const shadow = Math.min(1, Math.max(0, (ds - 0.35) / 0.5));
        const sph = Math.hypot(x * 1.7 + 0.1, (y - 0.15) * 1.0) < 0.55;
        truth[j * RW + i] = sph ? 0.25 + 0.6 * Math.max(0, 0.6 - x * 0.5 + y * 0.6) : y > 0.35 ? 0.92 : 0.12 + 0.75 * shadow * shadow * (3 - 2 * shadow);
        truth[j * RW + i] = Math.min(0.97, Math.max(0.03, truth[j * RW + i]));
      }
      const sum = new Float32Array(N);
      let n = 0, errs = [];
      const off = document.createElement('canvas'); off.width = RW; off.height = RH;
      const oc = off.getContext('2d'), img = oc.createImageData(RW, RH);
      const step = k => {
        for (let q = 0; q < k; q++) {
          for (let i = 0; i < N; i++) sum[i] += Math.random() < truth[i] ? 1 : 0;
          n++;
          let e = 0; for (let i = 0; i < N; i++) { const d = sum[i] / n - truth[i]; e += d * d; }
          errs.push([n, Math.sqrt(e / N)]);
        }
        for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
          const v = n ? sum[j * RW + i] / n : 0, k2 = ((RH - 1 - j) * RW + i) * 4, gg = Math.round(255 * Math.pow(v, 1 / 2.2));
          img.data[k2] = Math.round(gg * 1.0); img.data[k2 + 1] = Math.round(gg * 0.93); img.data[k2 + 2] = Math.round(gg * 0.85); img.data[k2 + 3] = 255;
        }
        oc.putImageData(img, 0, 0);
      };
      let sigma = 0; for (let i = 0; i < N; i++) sigma += truth[i] * (1 - truth[i]); sigma = Math.sqrt(sigma / N);
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
        const iw = Math.min(W * 0.38, (H - 40) * RW / RH), ih = iw * RH / RW;
        g.imageSmoothingEnabled = false; g.drawImage(off, 8, 24, iw, ih);
        api.text(g, `shown = sum / ${n}`, 8 + iw / 2, 12, ink, 'center', 12, 600);
        const mx = iw + 26, mw = Math.min(150, W * 0.2), readA = n % 2 === 0;
        const box = (y, label, role, col) => { g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(mx, y, mw, 34); api.text(g, label, mx + mw / 2, y + 11, ink, 'center', 12, 600); api.text(g, role, mx + mw / 2, y + 25, col, 'center', 11); };
        box(30, 'texture A (RGBA32F)', readA ? 'read (old sum)' : 'write (new sum)', readA ? nrm : ray);
        box(30 + 90, 'texture B (RGBA32F)', readA ? 'write (new sum)' : 'read (old sum)', readA ? ray : nrm);
        api.text(g, 'shader: old + sample', mx + mw / 2, 30 + 62, mute, 'center', 11);
        api.arrow(g, [mx + mw * 0.25, readA ? 66 : 118], [mx + mw * 0.25, readA ? 116 : 68], mute, 1.5);
        api.text(g, `next frame: swap`, mx + mw / 2, 30 + 140, mute, 'center', 11);
        const px = mx + mw + 30, pw = W - px - 12, py = 18, ph = H - 50;
        g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(px, py, pw, ph);
        const X = v => px + Math.log10(v) / 3 * pw, Y = v => py + ph - (Math.log10(v) + 3) / 3 * ph;
        g.strokeStyle = mute; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(1), Y(sigma)); g.lineTo(X(1000), Y(sigma / Math.sqrt(1000))); g.stroke(); g.setLineDash([]);
        g.strokeStyle = ray; g.lineWidth = 2; g.beginPath(); errs.forEach(([k, e], i) => { const yy = Y(Math.max(1e-3, e)); i ? g.lineTo(X(k), yy) : g.moveTo(X(k), yy); }); g.stroke();
        api.text(g, 'samples n (1 … 1000, log)', px + pw, py + ph + 14, mute, 'right', 11);
        api.text(g, 'error', px + 4, py + 8, mute, 'left', 11);
      }, { height: 240 });
      const ro = api.readout(el);
      const upd = () => { const e = errs.length ? errs[errs.length - 1][1] : 0; ro.innerHTML = `frame ${n} · RMS error ${e.toFixed(4)} · σ/√n = ${(n ? sigma / Math.sqrt(n) : 0).toFixed(4)} · this frame reads <b>${n % 2 === 0 ? 'A' : 'B'}</b>, writes <b>${n % 2 === 0 ? 'B' : 'A'}</b>`; f.redraw(); };
      const st = { play: false };
      const c = api.controls(el);
      c.button({ label: '+1 frame', primary: true, onClick: () => { if (n < 1000) step(1); upd(); } });
      c.button({ label: '+10 frames', onClick: () => { step(Math.min(10, 1000 - n)); upd(); } });
      c.check({ label: 'play', value: false, onChange: v => { st.play = v; if (v) lp.start(); } });
      c.button({ label: 'Reset', onClick: () => { sum.fill(0); n = 0; errs = []; step(0); upd(); } });
      const lp = api.loop(() => { if (!st.play || n >= 1000) return false; step(n < 50 ? 1 : 5); upd(); });
      step(1); upd();
    } },
    { type: 'callout', kind: 'nerd', title: 'How the course engine does it', html: `<p>When an exercise has <code>accumulate</code> on, the engine wraps your <code>mainImage</code> like this, and a second tiny shader divides by the count and applies the display curve:</p>${pre(`vec4 prev = iFrame == 0 ? vec4(0.0) : texelFetch(_prev, ivec2(gl_FragCoord.xy), 0);
_out = prev + vec4(col, 1.0);       // rgb = running sum, a = number of samples`)}<p>Your demo has the same three lines at the end of its <code>main()</code>, and also resets <code>frame</code> to 0 whenever you move the camera, because samples from the old view must not be mixed into the new one.</p>` },

    { type: 'h', text: 'Bounces as a loop: throughput' },
    { type: 'text', html: `<p>The recursive CPU version said: radiance along a ray = light emitted where it lands + (surface weight) × radiance of the next ray. Unroll that once, twice, three times, and a pattern appears: every bit of light found at bounce k is multiplied by <b>all</b> the weights picked up before it. So we can walk the path forwards with two variables: <code>L</code>, the light collected so far, and <code>T</code>, the [[throughput]], the product of the weights so far.</p>` },
    { type: 'steps', title: 'From recursion to a loop', items: [
      { title: 'The recursive form', html: `<p>Lesson 11’s estimator, written for one sample path:</p>${pre(`radiance(x) = Le(x) + w₁ · radiance(next ray)     with w = f · cos θ / pdf`)}<p>Each call needs the result of the deeper call before it can finish: that is what a call stack stores.</p>` },
      { title: 'Expand it', html: `<p>Substitute the definition into itself:</p>${pre(`radiance = Le₀ + w₁ · (Le₁ + w₂ · (Le₂ + w₃ · (…)))
         = Le₀ + w₁·Le₁ + w₁·w₂·Le₂ + w₁·w₂·w₃·Le₃ + …`)}<p>Each term is a light source found at bounce k, multiplied by all weights before it.</p>` },
      { title: 'Two running variables', html: `<p>Keep <code>T = w₁·w₂·…·wₖ</code> and <code>L = sum so far</code>. At each bounce: add <code>T · Le</code> to <code>L</code>, then multiply <code>T</code> by the new weight. No call stack needed.</p>${pre(`vec3 L = vec3(0.0), T = vec3(1.0);
for (int bounce = 0; bounce < MAX; bounce++) {
  Hit h = intersect(o, d);
  if (h.mat < 0) { L += T * sky(d); break; }   // light found: add it, path ends
  L += T * emitted(h);                         // (our surfaces emit nothing)
  T *= weight;                                 // f cos / pdf of the bounce we choose
  o = h.p + EPS * n;  d = newDirection;
}`)}` },
      { title: 'Why it is exact', html: `<p>This is not an approximation of the recursion. It computes exactly the same sum, in the same order, just walking forwards. The only thing lost is the ability to <i>branch</i> (follow two rays from one point and add them). That is why the glass material picks reflection <b>or</b> refraction at random instead of following both.</p>` },
    ] },
    { type: 'math', formula: 'L = Le₀ + T₁·Le₁ + T₂·Le₂ + …,     T<span class="hb">ₖ</span> = T<span class="hb">ₖ₋₁</span> · <span class="hl">f · cos θ / pdf</span>,   T₀ = 1', legend: [
      ['L', 'radiance arriving at the camera along this path (the sample value)'],
      ['Leₖ', 'light found at bounce k (the sky, the sun, a lamp)'],
      ['Tₖ', '[[throughput]] after k bounces: what fraction of light found later still reaches the eye'],
      ['f', 'the surface’s BRDF for the chosen pair of directions'],
      ['cos θ', 'cosine between the normal and the new direction'],
      ['pdf', 'probability density of having chosen that direction'],
    ], caption: 'For a diffuse surface sampled with sampleCosine: f = albedo/π and pdf = cos θ/π, so the weight is simply the albedo.' },
    { type: 'callout', kind: 'tip', title: 'Russian roulette', html: `<p>A path whose throughput has dropped to 0.01 can only add a little light, yet costs as much per bounce as any other. [[russian roulette|Russian roulette]] ends such paths at random: after a few bounces, continue with probability q (e.g. the largest component of T, at most 0.95), and divide T by q if the path survives. On average the result is unchanged, because the survivors make up for the paths that were killed. Your demo does exactly this from bounce 3 on.</p>` },
    { type: 'widget', title: 'Divergence: a warp waits for its longest path', caption: 'One warp of 8 lanes (real ones have 32). Each lane traces one path; it ends when the path escapes or is absorbed. Lanes that finish early sit idle (grey) until the longest path in the warp is done. Change the survival chance per bounce and deal new warps.', setup(el, api) {
      const LANES = 8, MAXB = 16;
      const st = { q: 0.7, lens: [] };
      const deal = () => { st.lens = []; for (let i = 0; i < LANES; i++) { let k = 1; while (k < MAXB && Math.random() < st.q) k++; st.lens.push(k); } };
      const expected = () => { let tot = 0, ut = 0; for (let w = 0; w < 4000; w++) { let s = 0, m = 0; for (let i = 0; i < LANES; i++) { let k = 1; while (k < MAXB && Math.random() < st.q) k++; s += k; m = Math.max(m, k); } tot += LANES * m; ut += s; } return ut / tot; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const ray = api.css('--ray'), mute = api.css('--mute'), line = api.css('--line'), ink = api.css('--ink');
        const lx = 64, cw = (W - lx - 16) / MAXB, rh = (H - 40) / LANES;
        const mx = Math.max(...st.lens);
        for (let i = 0; i < LANES; i++) {
          api.text(g, `lane ${i}`, lx - 8, 14 + i * rh + rh / 2, mute, 'right', 11);
          for (let k = 0; k < MAXB; k++) {
            const x = lx + k * cw, y = 14 + i * rh;
            if (k < st.lens[i]) g.fillStyle = ray; else if (k < mx) g.fillStyle = line; else continue;
            g.fillRect(x + 1, y + 2, cw - 2, rh - 4);
          }
        }
        api.line(g, [lx + mx * cw, 6], [lx + mx * cw, 14 + LANES * rh], ink, 2, [5, 4]);
        api.text(g, 'warp done', lx + mx * cw + 6, H - 14, ink, 'left', 11, 600);
        api.text(g, 'bounce →', lx, H - 14, mute, 'left', 11);
      }, { height: 250 });
      const ro = api.readout(el);
      let exp = expected();
      const upd = () => { const s = st.lens.reduce((a, b) => a + b, 0), m = Math.max(...st.lens); ro.innerHTML = `this warp: ${s} useful bounce-steps out of ${LANES} × ${m} = ${LANES * m} → <b>${(100 * s / (LANES * m)).toFixed(0)}%</b> of the lanes busy · average over 4,000 warps: <b>${(100 * exp).toFixed(0)}%</b>`; f.redraw(); };
      const c = api.controls(el);
      c.slider({ label: 'survival chance per bounce', min: 0.1, max: 0.95, step: 0.05, value: st.q, onInput: v => { st.q = v; exp = expected(); deal(); upd(); } });
      c.button({ label: 'Deal a new warp', primary: true, onClick: () => { deal(); upd(); } });
      deal(); upd();
    } },
    { type: 'text', html: `<p>That idle grey is the price of SIMT hardware: a warp’s time is set by its slowest lane. Neighbouring pixels usually see similar things (sky next to sky, floor next to floor), so their paths have similar lengths and the waste is moderate. Production GPU renderers go further and regroup paths between bounces (“wavefront path tracing”) to keep lanes busy.</p>` },
    { type: 'quiz', q: 'A path leaves the camera, hits a red wall (albedo 0.8, 0.1, 0.1, sampled with sampleCosine), then a white floor (albedo 0.5), then escapes to a sky of radiance (2, 2, 2). What does it add to the pixel sum?', options: [
      { text: '(2, 2, 2)', why: 'The sky light is attenuated by both surfaces on the way to the camera.' },
      '(0.8, 0.1, 0.1)',
      { text: '(1.3, 0.6, 0.6)', why: 'Weights multiply, they do not add.' },
      { text: '(0.4, 0.05, 0.05)', why: 'You forgot to multiply by the sky radiance of 2.' },
    ], answer: 1, explain: 'T after two diffuse bounces = (0.8, 0.1, 0.1) × 0.5 = (0.4, 0.05, 0.05). The path adds T × sky = (0.4, 0.05, 0.05) × 2 = (0.8, 0.1, 0.1): reddish light bounced off the wall, the “colour bleeding” of [[path tracing]].' },

    { type: 'h', text: 'Porting the scene' },
    { type: 'text', html: `<p>The CPU scene was a list of objects in an array. GLSL has no dynamic lists, so the scene becomes a constant array of spheres plus the floor, and materials become a function from material id to a <code>Material</code> struct. Here is how the pieces map:</p>` },
    { type: 'table', head: ['CPU (lessons 4–14)', 'GPU (this lesson)'], rows: [
      ['<code>scene = { objects: [...] }</code>', '<code>const vec4 SPHERES[4]</code> (centre, radius) + the floor y = 0, hard-coded'],
      ['<code>intersect(scene, o, d)</code> → <code>{ t, p, n, obj }</code> or <code>null</code>', '<code>Hit intersect(vec3 o, vec3 d)</code> → <code>{ t, p, n, mat }</code>, <code>mat = -1</code> on a miss'],
      ['<code>n</code> faces against <code>d</code>', '<code>n</code> is the <b>outward</b> normal; you flip it: <code>front = dot(d, h.n) &lt; 0.0</code>. Glass needs to know whether it is entering or leaving'],
      ['<code>obj.material</code> objects', '<code>Material getMaterial(int id, vec3 p)</code>: colour, type, roughness, index of refraction'],
      ['<code>random()</code>', '<code>random()</code> (the PCG stream of this pixel and frame)'],
      ['<code>radiance(scene, o, d, depth)</code> recursive', '<code>vec3 radiance(vec3 o, vec3 d)</code> with a <code>for</code> loop'],
      ['<code>progressive(fn)</code>', '<code>accumulate: true</code>: the engine keeps the sum in float textures'],
    ] },
    { type: 'callout', kind: 'warn', title: 'Ray offsets on the GPU', html: `<p>GPU floats are 32-bit, so they carry about 7 significant digits instead of JavaScript’s 16. An offset of <code>1e-4</code> that was plenty on the CPU can be too small here, and shadow acne returns. We use <code>EPS = 1e-3</code> for every new ray origin, and offset <i>against</i> the normal when a ray refracts into glass.</p>` },
    { type: 'code', id: 'diffuse-pt', lang: 'glsl', title: 'Your first GPU path tracer', canvas: [480, 270], accumulate: true, samplesPerFrame: 2, probeFrame: 32,
      glslPrelude: BASE + SKY_SOFT + MAT_DIFFUSE,
      task: `<p>The scene, <code>intersect</code>, <code>sampleCosine</code> and the camera are written for you (open the read-only code above). The only light is the sky. Complete <code>radiance(o, d)</code> as a loop:</p>
<ol><li>If the ray escaped (<code>h.mat &lt; 0</code>), add <code>T * sky(d)</code> to <code>L</code> and stop.</li>
<li>Otherwise multiply <code>T</code> by the albedo <code>m.color</code>, choose the new direction <code>d = sampleCosine(n)</code>, and move the origin to <code>h.p + EPS * n</code>.</li></ol>
<p>Run it and watch the samples add up. You should see soft contact shadows under every sphere and colour bleeding from the red ball onto the floor. The checks look at the sky and at open floor.</p>`,
      starter: `vec3 radiance(vec3 o, vec3 d) {
  vec3 L = vec3(0.0);   // light collected so far
  vec3 T = vec3(1.0);   // throughput
  for (int bounce = 0; bounce < 8; bounce++) {
    Hit h = intersect(o, d);
    if (h.mat < 0) {
      // TODO: the ray escaped to the sky: add the sky light (weighted by T)
      break;
    }
    Material m = getMaterial(h.mat, h.p);
    vec3 n = dot(d, h.n) < 0.0 ? h.n : -h.n;   // normal facing the ray
    // TODO: update T, pick the new direction d, move the origin o
    break;
  }
  return L;
}
` + MAIN_FIXED,
      solution: RAD_DIFFUSE + '\n' + MAIN_FIXED,
      hints: ['When the ray escapes: <code>L += T * sky(d); break;</code>', 'A diffuse bounce sampled with <code>sampleCosine</code> has weight = albedo, so <code>T *= m.color;</code>', 'Then <code>d = sampleCosine(n); o = h.p + EPS * n;</code> and remove the final <code>break;</code> so the loop continues.'],
      probes: [
        { at: [0.5, 0.93], rgb: [0.74, 0.75, 0.79], tol: 0.08, msg: 'the top of the image is bright sky' },
        { at: [0.12, 0.12], rgb: [0.53, 0.6, 0.73], tol: 0.1, msg: 'open floor in the front-left corner is lit by the (bluish) sky' },
      ] },
    { type: 'callout', kind: 'try', title: 'Experiments', html: `<p>Set the loop to <code>bounce &lt; 1</code>: only paths that reach the sky after one bounce count, and the space between the spheres goes darker. Make the floor albedo <code>vec3(0.95)</code> and watch everything brighten as light bounces more. Change the sky to <code>vec3(1.0)</code> everywhere: you get a pure “ambient occlusion” render.</p>` },

    { type: 'h', text: 'Materials: gold and glass' },
    { type: 'text', html: `<p>Now give the spheres real materials. The big sphere becomes clear glass, the left one gold (roughness 0.25), the small one a polished silver mirror. Both need tools from lessons 8 and 13, now in GLSL in the read-only code.</p>
<p><b>Metal</b> uses the GGX [[microfacet]] model. <code>sampleGGX(n, alpha)</code> picks a microfacet normal <code>h</code>; the light reflects about it, <code>wi = reflect(d, h)</code>. Because we sampled <code>h</code> in proportion to the GGX distribution D, D cancels out of the weight, which keeps the noise low:</p>` },
    { type: 'math', formula: 'weight = f · cos θᵢ / pdf = <span class="hl">F(v·h) · G₁(n·l) · G₁(n·v) · (v·h) / ((n·v)(n·h))</span>\n\nwith  f = F·D·G / (4 (n·l)(n·v)),   pdf(l) = D · (n·h) / (4 (v·h))', legend: [
      ['n, v, l, h', 'normal, direction back to the viewer (wo), new direction (wi), microfacet normal'],
      ['F', '[[fresnel|Fresnel]] (Schlick): the metal’s colour at normal incidence, rising to white at grazing angles'],
      ['D', 'GGX distribution of microfacet normals; cancels between f and pdf'],
      ['G₁', 'Smith masking: the share of microfacets not hidden by their neighbours, one factor per direction'],
      ['4 (v·h)', 'the Jacobian from sampling h to sampling l = reflect(−v, h)'],
    ] },
    { type: 'text', html: `<p><b>Glass</b> splits light into a reflected and a refracted part, with the reflected fraction F given by the exact Fresnel equations. A loop cannot follow both, so it picks one at random: reflect with probability F, refract with probability 1 − F. Since the probability of each choice equals its share of the light, the weight is 1 and <code>T</code> does not change. The index ratio <code>eta</code> is 1/1.5 entering the glass and 1.5 leaving it. GLSL’s built-in <code>refract</code> returns <code>vec3(0.0)</code> on total internal reflection; treat that as a reflection.</p>` },
    { type: 'code', id: 'materials-pt', lang: 'glsl', title: 'Gold, silver and glass', canvas: [480, 270], accumulate: true, samplesPerFrame: 2, probeFrame: 48,
      glslPrelude: BASE + SKY_SOFT + MAT_FULL,
      task: `<p>The starter treats metal and glass as perfect tinted mirrors. Replace both branches:</p>
<ol><li><b>Metal</b> (<code>m.type == 1</code>): <code>alpha = max(m.rough * m.rough, 1e-3)</code>, <code>hv = sampleGGX(n, alpha)</code>, <code>wi = reflect(d, hv)</code>. If <code>dot(n, wi) &lt;= 0.0</code> or <code>dot(wo, hv) &lt;= 0.0</code>, <code>break</code> (light absorbed). Multiply <code>T</code> by the weight above.</li>
<li><b>Glass</b> (<code>m.type == 2</code>): <code>eta = front ? 1.0 / m.ior : m.ior</code>; <code>F = fresnelDielectric(dot(wo, n), eta)</code>; with probability F reflect (origin <code>h.p + EPS * n</code>), otherwise <code>d = refract(d, n, eta)</code> and origin <code>h.p - EPS * n</code>. If <code>refract</code> returns zero length, reflect.</li></ol>
<p>The checks look at the gold sphere (rough gold reflecting the bright sky and floor) and at the sky.</p>`,
      starter: RAD_MATERIALS_STARTER + '\n' + MAIN_FIXED,
      solution: RAD_MATERIALS + '\n' + MAIN_FIXED,
      hints: ['Metal: <code>float alpha = max(m.rough * m.rough, 1e-3); vec3 hv = sampleGGX(n, alpha); vec3 wi = reflect(d, hv); float NoL = dot(n, wi), NoV = dot(n, wo), NoH = dot(n, hv), VoH = dot(wo, hv);</code>', 'Then <code>if (NoL &lt;= 0.0 || VoH &lt;= 0.0) break; T *= F_schlick(m.color, VoH) * G1(NoL, alpha) * G1(NoV, alpha) * VoH / (NoV * NoH); d = wi; o = h.p + EPS * n;</code>', 'Glass: <code>float eta = front ? 1.0 / m.ior : m.ior; float F = fresnelDielectric(dot(wo, n), eta); vec3 wt = refract(d, n, eta); if (random() &lt; F || dot(wt, wt) == 0.0) { d = reflect(d, n); o = h.p + EPS * n; } else { d = wt; o = h.p - EPS * n; }</code>'],
      probes: [
        { at: [0.5, 0.93], rgb: [0.74, 0.75, 0.79], tol: 0.08, msg: 'the sky is still bright at the top' },
        { at: [0.205, 0.5], rgb: [0.71, 0.67, 0.52], tol: 0.1, msg: 'the gold sphere shows a warm reflection' },
        { at: [0.5, 0.49], rgb: [0.8, 0.8, 0.8], tol: 0.1, msg: 'the lower half of the glass ball refracts the bright sky (a lens flips the image), instead of mirroring the floor' },
      ] },
    { type: 'callout', kind: 'intuition', title: 'What to look for', html: `<p>The glass ball turns the world upside down (it is a strong lens) and throws a bright <b>caustic</b> onto the floor: light focused by refraction. It is noisy, because a diffuse floor point only finds that focused light by bouncing exactly through the glass towards the bright sky. The silver ball is a crisp mirror; the gold one blurs, because roughness 0.25 spreads the microfacets. Notice the Fresnel effect on the glass: its edges reflect much more than its centre.</p>` },

    { type: 'h', text: 'Steering the camera with iMouse' },
    { type: 'text', html: `<p>A still image is nice; flying around it is better. <code>iMouse.xy</code> holds the position of the pointer while you drag on the image (in pixels, origin bottom-left), and it stays (0, 0) until the first drag. We map it to two angles of an <b>orbit camera</b>: yaw (around the vertical axis) and pitch (up and down), always looking at the same target point.</p>` },
    { type: 'math', formula: 'pos = target + dist · ( sin(yaw)·cos(pitch),  sin(pitch),  cos(yaw)·cos(pitch) )\nyaw = 2π · iMouse.x / W − π,     pitch = 0.05 + 1.3 · iMouse.y / H', legend: [
      ['target', 'the point the camera always looks at, (0, 0.7, 0.5)'],
      ['dist', 'distance from the target, 7'],
      ['yaw', 'angle around the y axis: 0 puts the camera on the +z side'],
      ['pitch', 'angle above the floor plane (radians)'],
      ['W, H', 'image width and height, iResolution.xy'],
    ], caption: 'These are spherical coordinates: the camera lives on a sphere of radius dist around the target. Your demo uses exactly this formula in its camBasis() function, in JavaScript.' },
    { type: 'code', id: 'orbit', lang: 'glsl', title: 'An orbit camera', canvas: [480, 270], accumulate: true, samplesPerFrame: 2, probeFrame: 24,
      glslPrelude: BASE + SKY_SOFT + MAT_FULL + '\n\n' + RAD_MATERIALS,
      task: `<p>Your material path tracer is now in the read-only code. Write <code>mainImage</code> with an orbit camera:</p>
<ol><li>Start with the default view <code>yaw = 0.5</code>, <code>pitch = 0.25</code>.</li>
<li>If the image has been dragged (<code>iMouse.x &gt; 0.0 || iMouse.y &gt; 0.0</code>), compute yaw and pitch from <code>iMouse</code> with the formulas above.</li>
<li>Compute the camera position on the sphere around <code>target</code>, then <code>cameraRay(fragCoord, o, target, 40.0)</code>.</li></ol>
<p>Then drag on the image: every move restarts the average. The checks look at the default view.</p>`,
      starter: `void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec3 target = vec3(0.0, 0.7, 0.5);
  float dist = 7.0;
  float yaw = 0.0, pitch = 0.15;   // TODO: default yaw 0.5, pitch 0.25; take them from iMouse after a drag
  vec3 o = target + vec3(0.0, 1.0, 7.0);   // TODO: the point on the sphere of radius dist given by yaw and pitch
  vec3 d = cameraRay(fragCoord, o, target, 40.0);
  fragColor = vec4(radiance(o, d), 1.0);
}`,
      solution: ORBIT_MAIN,
      hints: ['Default first: <code>float yaw = 0.5, pitch = 0.25;</code> then <code>if (iMouse.x &gt; 0.0 || iMouse.y &gt; 0.0) { yaw = 2.0 * PI * (iMouse.x / iResolution.x) - PI; pitch = 0.05 + 1.3 * (iMouse.y / iResolution.y); }</code>', 'Position: <code>vec3 o = target + dist * vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));</code>'],
      probes: [
        { at: [0.5, 0.93], rgb: [0.78, 0.78, 0.79], tol: 0.08, msg: 'sky at the top of the default view' },
        { at: [0.7, 0.3], rgb: [0.35, 0.07, 0.12], tol: 0.1, msg: 'from yaw 0.5, pitch 0.25 the red ball covers this spot (lower right)' },
      ] },

    { type: 'h', text: 'The sun: next event estimation and MIS' },
    { type: 'text', html: `<p>So far the sky was big and gentle, so random bounces found it easily. Now add the sun: a disc only 0.035 radians across, but hundreds of times brighter than the sky. A cosine-sampled bounce hits it with a chance of about 1 in 800. Most samples of a sunlit floor would miss it entirely and a few would hit it with enormous values: the image would be a field of fireflies.</p>
<p>Lesson 14’s cure works unchanged on the GPU. At every diffuse hit, [[next event estimation]] sends one shadow ray towards a random point on the sun disc (<code>sampleCone</code>) and, if nothing blocks it, adds the sun’s contribution directly. When a bounced ray happens to fly into the sun anyway, [[multiple importance sampling]] decides how much each of the two strategies is trusted, so the sun is never counted twice.</p>` },
    { type: 'math', formula: 'NEE:  L += T · (albedo/π) · L<sub>sun</sub> · cos θ<sub>l</sub> / p<sub>sun</sub> · <span class="hl">w<sub>sun</sub></span>\nhit:  L += T · L<sub>sun</sub> · <span class="hl">w<sub>bsdf</sub></span>        (only if the ray flies into the disc)\nw<sub>sun</sub> = p<sub>sun</sub>² / (p<sub>sun</sub>² + p<sub>bsdf</sub>²),   w<sub>bsdf</sub> = p<sub>bsdf</sub>² / (p<sub>bsdf</sub>² + p<sub>sun</sub>²)', legend: [
      ['L<sub>sun</sub>', 'radiance of the sun disc (SUN_RAD)'],
      ['p<sub>sun</sub>', 'pdf of sampleCone: 1 / (2π(1 − cos θ<sub>max</sub>)) ≈ 260 per steradian'],
      ['p<sub>bsdf</sub>', 'pdf of the diffuse bounce for that direction: cos θ / π ≤ 0.32'],
      ['w', 'power-heuristic weights; for one direction they add up to 1'],
      ['cos θ<sub>l</sub>', 'cosine between the normal and the shadow ray direction'],
    ], caption: 'For a diffuse surface p<sub>sun</sub> ≫ p<sub>bsdf</sub>, so NEE gets almost all the weight. For a nearly mirror-like path (metal, glass) there is no NEE at all, and a ray hitting the sun counts fully: lastPdf = 0 means weight 1.' },
    { type: 'code', id: 'sun-pt', lang: 'glsl', title: 'Sunlight with NEE and MIS', canvas: [480, 270], accumulate: true, samplesPerFrame: 2, probeFrame: 24,
      glslPrelude: SUN_PRELUDE,
      task: `<p>The scene now has a clear sky and a sun (<code>SUN_DIR</code>, <code>SUN_COS</code>, <code>SUN_RAD</code>, <code>sampleCone</code> in the read-only code). The starter already adds the sun when a ray flies into it, with weight 1. Without NEE the floor stays dark and speckled. Fix it in two places:</p>
<ol><li><b>NEE</b> in the diffuse branch: <code>l = sampleCone(SUN_DIR, SUN_COS)</code>; if <code>NoL = dot(n, l) &gt; 0</code> and <code>intersect(h.p + EPS * n, l).mat &lt; 0</code> (nothing in the way), add <code>T * (m.color / PI) * SUN_RAD * NoL / sunPdf * w</code> with <code>w = sunPdf² / (sunPdf² + bsdfPdf²)</code> and <code>bsdfPdf = NoL / PI</code>.</li>
<li><b>MIS</b> when a ray hits the sun: <code>w = lastPdf² / (lastPdf² + sunPdf²)</code>, or 1 when <code>lastPdf == 0.0</code> (camera ray, metal or glass bounce).</li></ol>
<p>The checks compare a sunlit floor spot with the shadow of the glass ball after only 48 samples.</p>`,
      starter: RAD_SUN_STARTER + '\n' + SUN_MAIN,
      solution: RAD_SUN + '\n' + SUN_MAIN,
      hints: ['NEE goes before <code>T *= m.color;</code> (it must use the throughput that arrives at this surface): <code>vec3 l = sampleCone(SUN_DIR, SUN_COS); float NoL = dot(n, l);</code>', '<code>if (NoL &gt; 0.0 &amp;&amp; intersect(h.p + EPS * n, l).mat &lt; 0) { float bsdfPdf = NoL / PI; float w = sunPdf * sunPdf / (sunPdf * sunPdf + bsdfPdf * bsdfPdf); L += T * (m.color / PI) * SUN_RAD * NoL / sunPdf * w; }</code>', 'At the sun hit: <code>float w = lastPdf &gt; 0.0 ? lastPdf * lastPdf / (lastPdf * lastPdf + sunPdf * sunPdf) : 1.0;</code>'],
      probes: [
        { at: [0.85, 0.12], rgb: [0.77, 0.77, 0.8], tol: 0.1, msg: 'sunlit floor in the front-right is bright' },
        { at: [0.5, 0.93], rgb: [0.51, 0.57, 0.67], tol: 0.08, msg: 'the sky at the top is blue-grey haze near the horizon' },
        { at: [0.87, 0.3], rgb: [0.17, 0.28, 0.48], tol: 0.1, msg: 'the shadow of the red ball is dark and bluish (lit by the sky only)' },
      ] },
    { type: 'callout', kind: 'nerd', title: 'Why the firefly clamp', html: `<p><code>mainImage</code> scales down any sample brighter than 50. The culprits are caustics: a diffuse floor point that bounces through the glass ball straight into the sun. NEE cannot find that light (the shadow ray stops at the glass), so it only arrives through rare lucky bounces carrying the sun’s full radiance. Clamping removes those spikes at the cost of a slightly too dark caustic, a classic production compromise. Your demo clamps at a luminance of 150.</p>` },
    { type: 'quiz', q: 'In the solution, a ray bounced off the <b>silver mirror</b> flies into the sun. Why does it get weight 1 instead of an MIS weight?', options: [
      { text: 'Because the mirror is brighter than the floor', why: 'Brightness has nothing to do with the weights; they depend on which strategies could have produced the sample.' },
      'Because no NEE shadow ray was sent from the mirror, so this hit is the only way that light can be counted',
      { text: 'Because MIS only works for diffuse surfaces by definition', why: 'MIS works for any pair of strategies; here one of the two strategies simply was not used.' },
    ], answer: 1, explain: 'MIS weights split one contribution between strategies that could <i>both</i> have found it. At a near-mirror the code does no NEE (aiming at the sun would almost never match the reflection direction), so the bounce is the only strategy: its weight must be 1, or the sun’s reflection would be lost.' },

    { type: 'h', text: 'What you have built' },
    { type: 'text', html: `<p>Drag the camera in the last exercise and watch the image re-converge: a physically based path tracer with glass, rough metal, a mirror, a sun with soft shadows and sky light, computing hundreds of thousands of light paths per frame. Structurally, it is the renderer of your demo. What is missing is the camera of a real photographer: the image is aliased at the edges, everything is in focus, and the bright sun is crudely squeezed into the screen’s range.</p>` },
    { type: 'recap', items: [
      'GPUs have no <code>Math.random()</code>: hash (x, y, frame) with [[pcg|PCG]] and re-hash for each call. Seed with the frame too, or the noise freezes.',
      '[[progressive rendering|Progressive rendering]] keeps a running sum in RGBA32F textures; [[ping-pong buffers]] alternate because a pass cannot read what it writes.',
      'Noise falls as σ/√n: 4× the samples, half the noise.',
      'Recursion becomes a loop with [[throughput]] T: add T·Le when light is found, multiply T by f·cos/pdf at each bounce.',
      'A warp runs as long as its longest path ([[divergence]]); [[russian roulette]] trims long, dim paths without bias.',
      'Metal: sample a GGX microfacet normal and weight by F·G₁·G₁·(v·h)/((n·v)(n·h)). Glass: reflect with probability F, else refract, weight 1.',
      'A small bright sun needs [[next event estimation]], and [[multiple importance sampling]] to combine it with bounces that hit the sun by chance.',
    ] },
    { type: 'text', html: `<p><b>Next: the camera.</b> Jitter rays inside the pixel to smooth the edges, add a thin lens for depth of field, and learn how exposure, HDR, tone mapping and sRGB turn physical light values into a picture that looks like a photograph.</p>` },
  ],
});
}
