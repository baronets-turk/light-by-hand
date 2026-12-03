{
Course.lesson({
  id: 'cheatsheet',
  num: 23,
  part: 'Going pro',
  title: 'Cheat sheet: every formula on one page',
  minutes: 20,
  summary: 'A reference card of every formula in the course, grouped by topic, with a legend and the lesson that taught it, plus a table of the classic rendering bugs.',
  goals: [
    'find any formula of the course in seconds, with every symbol explained',
    'recognise the classic bugs from their symptoms',
  ],
  blocks: [
    { type: 'text', html: `<p>This page is meant to stay open in a second tab while you build. Each box gives the formulas, a legend for their symbols and the lesson where they were derived; go back there for the “why”. Vectors are plain letters here: <code>a · b</code> is a dot product, <code>a × b</code> a cross product, <code>⊙</code> a per-channel (r, g, b) product. A few letters have two jobs (t, T, L, A); the legends say which one is meant.</p>` },

    { type: 'h', text: 'Light as numbers: colour, gamma, tone mapping' },
    { type: 'math', formula: `pixel index:              i = (y · width + x) · 4
encode (linear → sRGB):   s = 12.92 · L                          if L ≤ 0.0031308
                          s = 1.055 · L<sup>1/2.4</sup> − 0.055           otherwise
decode (sRGB → linear):   L = s / 12.92                          if s ≤ 0.04045
                          L = ((s + 0.055) / 1.055)<sup>2.4</sup>         otherwise`,
      legend: [
        ['i', 'position of the pixel’s red byte in the image array; green, blue and alpha follow at i + 1, i + 2, i + 3'],
        ['x, y, width', 'pixel column, row (0 at the top) and the number of pixels in one row'],
        ['L', '[[linear rgb|linear]] value, 0 to 1: proportional to the amount of light (all lighting maths happens here)'],
        ['s', 'the stored / displayed sRGB value, 0 to 1 (times 255 for a byte)'],
      ],
      caption: 'Lesson 1. Linear 0.5 encodes to about 0.735 (188 of 255). Decode before mixing or averaging colours, encode exactly once at the very end.' },
    { type: 'math', formula: `luminance  Y = 0.2126 R + 0.7152 G + 0.0722 B
exposure   c<sub>exposed</sub> = c · 2<sup>EV</sup>
Reinhard   shown = x / (1 + x)
ACES fit   shown = x (2.51 x + 0.03) / (x (2.43 x + 0.59) + 0.14)`,
      legend: [
        ['R, G, B, Y', 'a linear colour and its brightness as the eye judges it (green counts most, blue least)'],
        ['c, EV', 'the linear colour from the renderer, and the exposure in stops: +1 doubles the light'],
        ['x', 'an exposed linear value, per channel; it may be far above 1 (the sun, a highlight)'],
        ['shown', 'the value passed on to the sRGB encoding; Reinhard stays below 1, the ACES fit is clamped to 1'],
      ],
      caption: 'Lessons 1 and 19. Order: exposure, tone map, then sRGB encode. The ACES fit is Narkowicz’s; the engine’s <code>display: \'aces\'</code> uses Hill’s more accurate fit on the input divided by 0.6, and does the sRGB step for you.' },

    { type: 'h', text: 'Vectors, rays and intersections' },
    { type: 'math', formula: `a + b = (a<sub>x</sub> + b<sub>x</sub>, a<sub>y</sub> + b<sub>y</sub>, a<sub>z</sub> + b<sub>z</sub>)        s · a = (s·a<sub>x</sub>, s·a<sub>y</sub>, s·a<sub>z</sub>)
|a| = √(a<sub>x</sub>² + a<sub>y</sub>² + a<sub>z</sub>²)                â = a / |a|
a · b = a<sub>x</sub>b<sub>x</sub> + a<sub>y</sub>b<sub>y</sub> + a<sub>z</sub>b<sub>z</sub> = |a| |b| cos θ           θ = arccos(a · b / (|a| |b|))
a × b = (a<sub>y</sub>b<sub>z</sub> − a<sub>z</sub>b<sub>y</sub>,  a<sub>z</sub>b<sub>x</sub> − a<sub>x</sub>b<sub>z</sub>,  a<sub>x</sub>b<sub>y</sub> − a<sub>y</sub>b<sub>x</sub>)     |a × b| = |a| |b| sin θ
frame around n:  t = normalize(helper × n),  b = n × t        world = x · t + y · b + z · n
radians = degrees · π / 180`,
      legend: [
        ['a, b, s', 'two 3D vectors (arrows) and a plain number; a − b works like a + b, and the arrow from A to B is B − A'],
        ['|a|, â', 'length, and the unit vector (length 1) in the same direction'],
        ['θ', 'the angle between a and b; for unit vectors a · b is simply cos θ'],
        ['a × b', 'perpendicular to both; its length is the area of the parallelogram they span; b × a = −(a × b)'],
        ['helper', '(1, 0, 0), or (0, 1, 0) if |n<sub>x</sub>| &gt; 0.9. In code <code>onb(n)</code> returns [t, b]: tangent and bitangent (this t is not the ray distance)'],
        ['x, y, z', 'a direction in the local frame where the normal n is the z axis; the last formula turns it into a world direction'],
      ],
      caption: 'Lessons 2, 3 and 13.' },
    { type: 'math', formula: `ray:      p(t) = o + t · d                       (|d| = 1, t &gt; ε)
camera:   forward = normalize(lookAt − pos),  right = normalize(forward × (0, 1, 0)),  up = right × forward
          u = (2 (x + 0.5) / width − 1) · aspect        v = 1 − 2 (y + 0.5) / height
          d = normalize(forward + u · tan(fov/2) · right + v · tan(fov/2) · up)
GLSL:     p = (2 · fragCoord − iResolution.xy) / iResolution.y        (p.x is u, p.y is v)
orbit:    pos = target + dist · (sin(yaw)·cos(pitch),  sin(pitch),  cos(yaw)·cos(pitch))`,
      legend: [
        ['o, d, t', 'origin, unit direction, distance along the ray'],
        ['ε', 'a small distance such as 1e-4, to ignore the surface the ray starts on'],
        ['x, y', 'pixel column and row (row 0 at the top); + 0.5 aims at the pixel centre, a random number in [0, 1) instead gives anti-aliasing'],
        ['aspect, fov', 'width / height, and the vertical field of view'],
        ['fragCoord', 'the pixel centre in a shader, origin bottom-left, so no flip is needed'],
        ['yaw, pitch, dist', 'angle around the y axis, angle above the floor, and distance from the target'],
      ],
      caption: 'Lessons 4, 17 and 18.' },
    { type: 'math', formula: `sphere:   oc = o − C,  b = oc · d,  c = oc · oc − r²,  h = b² − c            (needs |d| = 1)
          miss if h &lt; 0;   t = −b − √h,  or −b + √h if the first is ≤ ε        n = (p − C) / r
plane:    t = (q − o) · n / (d · n)                     (miss if d · n ≈ 0 or t ≤ ε)
box:      for each axis i:  t₀ᵢ, t₁ᵢ = sort( (min[i] − o[i]) / d[i],  (max[i] − o[i]) / d[i] )
          tNear = largest t₀ᵢ,  tFar = smallest t₁ᵢ,  hit if tNear ≤ tFar and tFar &gt; ε
          t = tNear, or tFar if tNear ≤ ε (the ray starts inside)
facing:   front = (n · d &lt; 0);  if not front, n = −n
checker:  tile = (⌊p.x⌋ + ⌊p.z⌋) &amp; 1`,
      legend: [
        ['C, r', 'sphere centre and radius'],
        ['h', 'the discriminant: negative = miss, zero = graze, positive = two crossings'],
        ['p', 'the hit point o + t · d'],
        ['q, n', 'any point on the plane and its normal; elsewhere n is the outward normal at p'],
        ['min, max', 'opposite corners of an axis-aligned box'],
        ['front', 'true when the ray arrived from outside; after the flip, n always faces against the ray'],
        ['⌊ ⌋, &amp; 1', 'round down (<code>Math.floor</code>), and “is it odd?”: 0 or 1'],
      ],
      caption: 'Lessons 5 and 6.' },
    { type: 'math', formula: `triangle (Möller–Trumbore):
  E₁ = B − A,  E₂ = C − A,  T = o − A,  pv = d × E₂,  qv = T × E₁,  det = E₁ · pv
  u = T · pv / det,   v = d · qv / det,   t = E₂ · qv / det
  hit ⇔ |det| &gt; ε,  u ≥ 0,  v ≥ 0,  u + v ≤ 1,  t &gt; ε
barycentric:    P = w · A + u · B + v · C,   w = 1 − u − v
smooth normal:  n = normalize(w · n_A + u · n_B + v · n_C)`,
      legend: [
        ['A, B, C', 'triangle corners; E₁ and E₂ are the two edges that start at A'],
        ['T', 'here: the arrow from A to the ray origin (not the throughput)'],
        ['pv, qv, det', 'two cross products reused for all three results, and a number that is near 0 when the ray runs parallel to the triangle'],
        ['w, u, v', 'barycentric weights of A, B and C at the hit point P'],
        ['n_A, n_B, n_C', 'normals stored at the corners; the same weights blend colours and texture coordinates'],
        ['ε', 'about 1e-9 for det, 1e-4 for t'],
      ],
      caption: 'Lesson 21 (written there with O and D for the ray).' },

    { type: 'h', text: 'Shading and optics' },
    { type: 'math', formula: `cosine law:     E = E<sub>⊥</sub> · max(0, n · l)
Lambert:        colour = albedo ⊙ E<sub>light</sub> · max(0, n · l)
point light:    E = I · max(0, n · l) / d²         l = (pos − p) / d,  d = |pos − p|
shadow ray:     visible ⇔ no hit on  p + ε·n + t·l  with  0 &lt; t &lt; d
many lights:    colour = albedo ⊙ (A + Σ visible<sub>i</sub> · E<sub>i</sub> · max(0, n · l<sub>i</sub>))
Blinn–Phong:    h = normalize(l + v),   specular = k<sub>s</sub> · E · max(0, n · h)<sup>s</sup>`,
      legend: [
        ['n, l, v', 'unit normal, unit direction to the light, unit direction to the viewer'],
        ['E, E<sub>⊥</sub>', 'light landing on the surface, and what it would be for a surface facing the light head-on'],
        ['albedo', 'fraction of light the surface reflects, per channel'],
        ['I, pos, d', 'strength of a bulb, its position and its distance from p (d = ∞ for a sun): the inverse-square law'],
        ['A', 'ambient: a constant fake for sky light, deleted once you path trace'],
        ['h, k<sub>s</sub>, s', 'half vector, specular strength and shininess (an artist’s model, not physics)'],
      ],
      caption: 'Lesson 7.' },
    { type: 'math', formula: `mirror:        r = d − 2 (d · n) n
Snell:         n₁ sin θ₁ = n₂ sin θ₂
refraction:    η = n₁/n₂,  k = 1 − η² (1 − cos²θ₁),   t = η d + (η cos θ₁ − √k) n    (k &lt; 0: total internal reflection)
Fresnel:       Rs = ((n₁ cos θ₁ − n₂ cos θ₂) / (n₁ cos θ₁ + n₂ cos θ₂))²
               Rp = ((n₁ cos θ₂ − n₂ cos θ₁) / (n₁ cos θ₂ + n₂ cos θ₁))²,     R = (Rs + Rp) / 2,  T = 1 − R
Schlick:       F(θ) ≈ F0 + (1 − F0)(1 − cos θ)⁵,      F0 = ((n₁ − n₂)/(n₁ + n₂))²
Whitted:       colour = F · trace(reflected ray) + (1 − F) · trace(refracted ray)
Beer–Lambert:  T(x) = e<sup>−σ x</sup>   per channel`,
      legend: [
        ['d, n', 'incoming unit direction and the unit normal facing against it; cos θ₁ = −d · n'],
        ['r, t', 'reflected and refracted unit directions (this t is not the ray distance)'],
        ['n₁, n₂, η', 'refractive indices of the medium the ray leaves and the one it enters (air 1.0, water 1.33, glass 1.5), and their ratio'],
        ['θ₁, θ₂', 'angles between the normal and the ray, before and after the surface'],
        ['R, T', 'fraction reflected and transmitted at the surface; a path tracer picks reflection with probability R'],
        ['F0, cos θ', 'reflectance head-on: 0.04 for glass, the colour of the metal for metals. In Schlick, θ is the angle on the less dense side (in air)'],
        ['T(x), σ, x', 'fraction of light left after travelling a distance x inside a material that absorbs with strength σ; e ≈ 2.718'],
      ],
      caption: 'Lessons 8 and 9. Every smooth surface becomes a mirror at grazing angles: F → 1 as θ → 90°.' },

    { type: 'h', text: 'Measuring light and the rendering equation' },
    { type: 'math', formula: `point source:   E = Φ / (4π r²) · cos θ
solid angle:    Ω<sub>cone</sub> = 2π (1 − cos α) ≈ π α²,       dω = sin θ dθ dφ
radiance:       L = d²Φ / (dA · cos θ · dω)           [W / (m² · sr)]
irradiance:     E = ∫Ω L(ω) cos θ dω                   (uniform L ⇒ E = π L,  because ∫Ω cos θ dω = π)
BRDF:           f(ωi, ωo) = dLo(ωo) / (Li(ωi) cos θi dωi)      [1/sr]        f(ωi, ωo) = f(ωo, ωi)
energy:         ∫Ω f(ωi, ωo) cos θo dωo ≤ 1,           Lambert:  f = ρ / π`,
      legend: [
        ['Φ, r', 'power (flux) of a small lamp in watts, and the distance from it'],
        ['E', 'irradiance: power arriving per square metre'],
        ['θ', 'angle between the surface normal and the direction of the light'],
        ['α', 'half-angle of a cone in radians, for example the sun disc (about 0.0046)'],
        ['ω, dω, ∫Ω', 'a direction, a tiny bundle of directions around it (in steradians), and “add up over the whole hemisphere above the surface”'],
        ['L', 'radiance: what one ray carries; constant along a ray in empty space'],
        ['f', 'the BRDF: how much of the light arriving from ωi leaves toward ωo; swapping the two changes nothing'],
        ['ρ', 'albedo, 0 to 1 per channel'],
      ],
      caption: 'Lesson 10.' },
    { type: 'math', formula: `Lo(x, ωo) = Le(x, ωo) + ∫Ω f(x, ωi, ωo) · Li(x, ωi) · cos θi dωi
            Li(x, ωi) = Lo(x′, −ωi),   x′ = first hit from x along ωi

one sample:  Lo ≈ Le + f · Li · cos θi / p(ωi)
path:        L = Le₀ + T₁·Le₁ + T₂·Le₂ + …,     Tₖ = Tₖ₋₁ · f · cos θ / p,   T₀ = 1
image:       pixel = (sum of N path samples) / N,     error ≈ σ / √N`,
      legend: [
        ['Lo, Le, Li', 'outgoing, emitted and incoming radiance'],
        ['x, x′', 'the point being shaded and the point the incoming light comes from'],
        ['ωo, ωi, θi', 'direction toward the viewer, direction the light arrives from, and its angle to the normal'],
        ['f', 'the BRDF of the surface at x'],
        ['p(ωi)', 'the probability density with which the direction ωi was chosen'],
        ['Tₖ, Leₖ', 'throughput after k bounces (how much of light found later still reaches the camera), and the light found at bounce k'],
      ],
      caption: 'Lessons 12 and 18 (Kajiya, 1986). A path tracer is the one-sample estimator applied at every bounce, written as a loop.' },

    { type: 'h', text: 'Monte Carlo, pdfs and sampling' },
    { type: 'math', formula: `E[X] = Σ xₖ · P(X = xₖ)        Var[X] = E[(X − μ)²]        σ = √Var[X]
mean of N:     E[X̄] = μ,   σ(X̄) = σ / √N              (4× samples ⇒ half the noise)
uniform:       ∫ₐᵇ f(x) dx ≈ (b − a) · (1/N) Σᵢ f(xᵢ),      xᵢ uniform in [a, b]
any density:   ∫ f(x) dx ≈ (1/N) Σᵢ f(xᵢ) / p(xᵢ),        xᵢ drawn with density p
pdf rules:     p(x) ≥ 0,   ∫ p(x) dx = 1,   Prob(a &lt; X &lt; b) = ∫ₐᵇ p(x) dx
inverse CDF:   x = P⁻¹(u),   P(x) = ∫₋∞ˣ p(t) dt        example  p(x) = 2x:  x = √u
importance:    best p ∝ f   (zero variance in the ideal case)`,
      legend: [
        ['X, xₖ, μ', 'a random variable, its possible values, and its mean μ = E[X]'],
        ['Var, σ', 'variance and standard deviation: how much X scatters around μ'],
        ['N, X̄', 'number of samples and their average'],
        ['p', 'probability density (pdf) used to draw the samples; must be &gt; 0 wherever f ≠ 0'],
        ['P, u', 'the CDF (area under p to the left of x), and a uniform random number from <code>random()</code>'],
      ],
      caption: 'Lesson 11.' },
    { type: 'math', formula: `direction from angles:   ω = (sin θ cos φ,  sin θ sin φ,  cos θ)   in the frame t, b, n
uniform hemisphere:   cos θ = u₁,  φ = 2π u₂                         p = 1 / (2π)        Lambert weight 2ρ cos θ
cosine hemisphere:    sin θ = √u₁,  cos θ = √(1 − u₁),  φ = 2π u₂     p = cos θ / π       Lambert weight ρ
cone (sun disc):      cos θ = 1 − u₁ (1 − cos θmax),  φ = 2π u₂       p = 1 / (2π (1 − cos θmax))
GGX facet normal h:   cos θ = √((1 − u₁) / (1 + (α² − 1) u₁)),  φ = 2π u₂        p_h = D(h) (n · h)
  reflected:          l = reflect(−v, h)                              p_l = D(h) (n · h) / (4 (v · h))
Russian roulette:     continue with probability q,  then T ← T / q`,
      legend: [
        ['u₁, u₂', 'two uniform random numbers in [0, 1)'],
        ['θ, φ', 'angle from the normal (or from the cone axis) and angle around it'],
        ['p', 'the pdf per steradian of the direction produced; weight = f · cos θ / p'],
        ['θmax', 'angular radius of the sun disc'],
        ['α', 'GGX width, roughness² (next box)'],
        ['q', 'survival probability, usually min(1, max(T.r, T.g, T.b)) after a few bounces; never let it be 0'],
      ],
      caption: 'Lessons 11, 13, 15 and 16.' },

    { type: 'h', text: 'Materials and lights' },
    { type: 'math', formula: `h = normalize(l + v)                α = roughness²
D(h) = α² / (π ((n·h)² (α² − 1) + 1)²)                        ∫ D(h) (n·h) dω = 1
G₁(x) = 2 (n·x) / ((n·x) + √(α² + (1 − α²)(n·x)²)),        G = G₁(l) · G₁(v)
F ≈ F0 + (1 − F0)(1 − (v·h))⁵
f(l, v) = D · G · F / (4 (n·l)(n·v))
weight when sampling h:   f · (n·l) / p_l = F · G · (v·h) / ((n·v)(n·h))`,
      legend: [
        ['l, v, n, h', 'light direction, view direction, normal, half vector (all unit, all pointing away from the surface)'],
        ['α', 'width of the facet distribution: near 0 = mirror, 1 = very rough; clamp it to at least 0.001'],
        ['D', 'GGX normal distribution: how many microfacets face along h'],
        ['G₁, G', 'Smith masking-shadowing: the share of facets not hidden by other facets; x stands for l or v'],
        ['F, F0', 'Fresnel (Schlick); F0 = the metal’s colour for metals, 0.04 for non-metals'],
        ['p_l', 'pdf of the reflected direction (previous box); D cancels in the weight'],
      ],
      caption: 'Lessons 14 and 15 (Cook–Torrance 1982; GGX: Walter et al. 2007).' },
    { type: 'math', formula: `chance to find the sun by bouncing:   P = sin²δ · cos θs        (real sun: about 1 in 47,000)
NEE:        L += T · f · L<sub>sun</sub> · cos θ<sub>l</sub> / p<sub>sun</sub> · w<sub>sun</sub>              (only if the shadow ray is free)
BSDF hit:   L += T · L<sub>sun</sub> · w<sub>bsdf</sub>                            (only when the bounce flies into the sun)
power heuristic:    w<sub>sun</sub> = p<sub>sun</sub>² / (p<sub>sun</sub>² + p<sub>bsdf</sub>²),     w<sub>bsdf</sub> = p<sub>bsdf</sub>² / (p<sub>bsdf</sub>² + p<sub>sun</sub>²)
balance heuristic:  w<sub>i</sub> = p<sub>i</sub> / (p<sub>sun</sub> + p<sub>bsdf</sub>)
no MIS:     w<sub>sun</sub> = 1 and w<sub>bsdf</sub> = 0 after a bounce that did NEE`,
      legend: [
        ['δ, θs', 'angular radius of the sun, and the angle between the normal and the sun'],
        ['f, T, L<sub>sun</sub>', 'BRDF value, path throughput, radiance of the sun disc'],
        ['cos θ<sub>l</sub>', 'cosine between the normal and the shadow ray direction'],
        ['p<sub>sun</sub>', 'pdf of light sampling: 1 / (2π (1 − cos θmax)) for a sun disc'],
        ['p<sub>bsdf</sub>', 'pdf with which the bounce ([[bsdf|BSDF]] sampling) picks that same direction'],
        ['w', 'MIS weights; for every direction they add up to 1, so nothing is counted twice'],
      ],
      caption: 'Lessons 16 and 18 (Veach and Guibas, 1995). Perfect mirrors and glass cannot use NEE: after them, a ray that reaches the sun counts with weight 1.' },

    { type: 'h', text: 'Cameras, spectra, textures, filters' },
    { type: 'math', formula: `anti-aliasing:  pixel ≈ (1/N) Σ L(x + u₁ − ½,  y + u₂ − ½)
thin lens:   focusPoint = pos + d · FOCUS / (d · forward)
             o′ = pos + r (cos φ · right + sin φ · up),   r = APERTURE · √u₁,  φ = 2π u₂
             d′ = normalize(focusPoint − o′)
             blur radius on the focus plane:  b = a · |s − F| / s
spectrum:    X = ∫ S(λ) x̄(λ) dλ   (same for Y and Z),  then a 3×3 matrix to linear RGB
one λ:       λ = 380 + 320 · u,     T ← T · spectrumRGB(λ) / SPEC_NORM
Cauchy:      n(λ) = A + B / λ²        (BK7 glass: A ≈ 1.5046, B ≈ 0.0042 µm², λ in µm)`,
      legend: [
        ['x, y, u₁, u₂', 'the pixel centre and two fresh uniform random numbers per sample'],
        ['pos, d, forward, right, up', 'the pinhole camera and its ray; o′ and d′ are the ray actually traced'],
        ['APERTURE (a), FOCUS (F)', 'lens radius (0 = pinhole, everything sharp) and distance of the plane that stays sharp'],
        ['s', 'distance of an object from the lens'],
        ['λ, S(λ), x̄', 'wavelength in nanometres, the spectrum of the light, and a CIE colour matching function'],
        ['spectrumRGB, SPEC_NORM', 'the colour of one pure wavelength, and its average over 380–700 nm (so white stays white)'],
        ['A, B', 'here: constants of the glass; B &gt; 0 means blue bends more than red (dispersion)'],
      ],
      caption: 'Lessons 19 and 20.' },
    { type: 'math', formula: `sphere UV:       u = 0.5 + atan2(n_z, n_x) / (2π),     v = 0.5 + asin(n_y) / π
BVH cost:        ≈ c · log₂ N tests per ray instead of N
SAH:             C = C_box + (A_L/A) N_L C_prim + (A_R/A) N_R C_prim
bilateral:       out_i = Σ_j w_ij c_j / Σ_j w_ij
                 w_ij = exp(−|x_i − x_j|² / 2σ_s²) · max(0, n_i · n_j)<sup>k</sup> · exp(−|z_i − z_j| / σ_z)
RIS (ReSTIR):    w_i = p̂(x_i) / p(x_i),   pick y with probability w_i / Σ w,   estimate = f(y) / p̂(y) · (1/M) Σ w_i`,
      legend: [
        ['n, u, v', 'unit normal of a sphere, and the column and row (0 to 1) of the texture to read'],
        ['N, c', 'number of objects, and a small constant'],
        ['C_box, C_prim', 'cost of one box test and of one object test'],
        ['A_L, A_R, A; N_L, N_R', 'surface areas of the two child boxes and of the parent; number of objects on each side'],
        ['c_j, x, n, z', 'a neighbour pixel’s value (colour / albedo), and the position, normal and depth of the pixels i and j'],
        ['σ_s, σ_z, k', 'how wide the blur is and how strict the edge tests are'],
        ['p, p̂, M', 'cheap pdf the M candidates x_i are drawn from, and the target (the contribution without the shadow ray)'],
      ],
      caption: 'Lesson 21.' },

    { type: 'h', text: 'Common bugs and how to spot them' },
    { type: 'table', head: ['Symptom', 'Usual cause', 'How to spot it, how to fix it'], rows: [
      ['Black or magenta specks; pixels that stay black forever', '<b>NaN</b>: <code>sqrt</code> of a negative, <code>normalize</code> of a zero vector (a camera aimed straight up), <code>asin</code>/<code>acos</code> of 1.0000001, α = 0 in GGX, dividing by a pdf or a roulette q of 0', 'Paint NaN magenta (<code>x !== x</code> in JS, <code>isnan</code> in GLSL). Clamp before <code>sqrt</code>/<code>acos</code>, end the path when a pdf or weight is 0.'],
      ['Noise-like dark dots or stripes on lit surfaces', '<b>Shadow acne</b>: the new ray hits the surface it starts on because of rounding', 'Offset the origin: <code>p + ε·n</code> (<code>p − ε·n</code> for a refracted ray) and require <code>t &gt; ε</code>. GPU floats need a bigger ε (1e-3). Too big, and shadows detach from their objects.'],
      ['Shading too dark or too bright, changes with distance or scale', '<b>Forgot to normalize</b> a direction or normal (dot products are no longer cosines)', 'Log <code>length(d)</code>: it must be 1. Normalize after every blend of vectors.'],
      ['Milky, washed-out, low-contrast image', '<b>Gamma applied twice</b> (encoding a value that is already encoded)', 'Linear 0.5 must display as 188/255 (twice encoded: 223). Encode exactly once, at the end.'],
      ['Too dark and harsh, dark fringes where colours blend', '<b>No gamma</b>, or maths done on sRGB numbers', 'Decode colours you type or load, compute in linear, encode at the end.'],
      ['Converged image too bright or too dark everywhere', '<b>Wrong pdf</b>: sampling one distribution but dividing by another, a missing π or 2π, or a sampler that does not match its pdf (θ = (π/2)·random())', 'White furnace test: albedo 1 under a uniform white sky must vanish into it. Compare against uniform sampling: same average, more noise.'],
      ['Image brighter with NEE on than off', '<b>Double counting lights</b>: NEE adds the light, and the bounce that flies into it adds it again', 'Use MIS weights, or ignore light hits after a bounce that did NEE. NEE on and off must converge to the same image.'],
      ['Image darker with Russian roulette on', '<b>Survivors not divided by q</b>', 'After surviving: <code>T = T / q</code>. Roulette on and off must converge to the same image.'],
      ['Glass sphere black, noisy or with a dark ring', 'Refracted ray starts on the wrong side, normal not flipped when inside, too few bounces', 'Debug colours: red = refracted, green = total internal reflection. Allow at least 4–6 bounces.'],
      ['Single very bright pixels that fade very slowly', '<b>Fireflies</b>: rare paths to small bright lights (caustics)', 'Expected in a path tracer that starts every path at the camera. Bigger lights, NEE + MIS, or clamping (biased).'],
    ], caption: 'Every renderer ever written has had every one of these bugs. The fix starts with turning an intermediate value into an image.' },
    { type: 'quiz', q: 'You sample bounce directions on a Lambert surface with the <b>cosine</b> distribution, but you still divide by the <b>uniform</b> pdf 1/(2π). Under a uniform white sky, what does the converged image do?', options: [
      { text: 'It is correct, only noisier', why: 'Using the pdf of a different distribution than the one you sample from changes the expected value, not only the noise.' },
      'It converges to a wrong image: for albedo ρ the surface shows 4ρ/3 instead of ρ, so energy appears from nowhere',
      { text: 'It converges to ρ/π', why: 'The 1/π of the Lambert BRDF does not survive: with the uniform pdf it combines with 2π to give a factor 2.' },
      { text: 'It turns black', why: 'Every sample still adds a positive amount; nothing becomes zero.' },
    ], answer: 1, explain: 'Each sample is (ρ/π)·cos θ·2π = 2ρ cos θ, but cos θ now has density cos θ/π, so its mean is ∫ cos θ · (cos θ/π) dω = 2/3. The estimate averages 2ρ · 2/3 = 4ρ/3. This is exactly what the white furnace test catches.' },
    { type: 'quiz', q: 'Which statement about multiple importance sampling with the power heuristic is true?', options: [
      { text: 'Only the strategy with the higher pdf is ever used', why: 'Both strategies are always used; MIS only weighs their contributions.' },
      { text: 'The weights must add up to 1 for every pixel', why: 'They must add up to 1 for every <i>direction</i> (every path), not per pixel.' },
      'For any direction the two weights add up to 1, and each strategy gets most of the weight where its pdf is much larger',
      { text: 'MIS is needed only for perfect mirrors', why: 'Perfect mirrors are the one case where light sampling cannot be used at all; MIS matters for rough and glossy surfaces.' },
    ], answer: 2, explain: 'w_sun + w_bsdf = 1 for each direction, so the light is counted exactly once. With squares in the [[power heuristic]], a strategy with a 10× larger pdf gets about 99% of the weight.' },
    { type: 'recap', items: [
      'Colour lives in linear space; encode to sRGB once, after tone mapping.',
      'Geometry is dot, cross and the ray equation; every intersection is solving p(t) = surface.',
      'Physics is radiance, the BRDF and the rendering equation; Monte Carlo turns its integral into f · L · cos / p.',
      'Good sampling (cosine, GGX, NEE, MIS, [[russian roulette]]) changes only the noise, never the answer. If the answer changes, a pdf is wrong.',
    ] },
    { type: 'text', html: `<p>That is the whole course on one page. Every formula above was once a black box for you; now each is a few lines of code you have written yourself. Go build something beautiful, and when it breaks, come back to the bug table.</p>` },
  ],
});
}
