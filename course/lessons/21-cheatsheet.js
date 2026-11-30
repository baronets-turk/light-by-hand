{
Course.lesson({
  id: 'cheatsheet',
  num: 21,
  part: 'Going pro',
  title: 'Cheat sheet: every formula on one page',
  minutes: 20,
  summary: 'A reference card of every formula in the course, grouped by topic, with a legend and the lesson that taught it, plus a table of the classic rendering bugs.',
  goals: [
    'find any formula of the course in seconds, with every symbol explained',
    'recognise the classic bugs from their symptoms',
  ],
  blocks: [
    { type: 'text', html: `<p>This page is meant to stay open in a second tab while you build. Each box gives the formula, a legend for every symbol and the lesson where it was derived; go back there for the “why”. Vectors are bold-free here: <code>a · b</code> is a dot product, <code>a × b</code> a cross product, <code>⊙</code> a per-channel (r, g, b) product.</p>` },

    { type: 'h', text: 'Light as numbers: colour, gamma, tone mapping' },
    { type: 'math', formula: `encode (linear → sRGB):   s = 12.92 · L                    if L ≤ 0.0031308
                          s = 1.055 · L^(1/2.4) − 0.055     otherwise
decode (sRGB → linear):   L = s / 12.92                    if s ≤ 0.04045
                          L = ((s + 0.055) / 1.055)^2.4     otherwise`,
      legend: [
        ['L', '[[linear rgb|linear]] value: proportional to the amount of light (all lighting maths happens here)'],
        ['s', 'the stored / displayed value, spaced for the eye, not for physics'],
      ],
      caption: 'Lesson 1. Linear 0.5 encodes to about 0.735 (188 of 255). Decode before mixing or averaging colours, encode exactly once at the very end.' },
    { type: 'math', formula: `luminance  Y = 0.2126 R + 0.7152 G + 0.0722 B
exposure   L′ = L · 2^EV
Reinhard   shown = x / (1 + x)
ACES (Hill fit)   c′ = M_out · RRT(M_in · c)
           RRT(v) = (v(v + 0.0245786) − 0.000090537) / (v(0.983729 v + 0.432951) + 0.238081)`,
      legend: [
        ['Y', 'perceived brightness of a linear colour (green counts most, blue least)'],
        ['EV', 'exposure in stops; +1 doubles the light'],
        ['x', 'a linear value that may be far above 1 (the sun, a highlight)'],
        ['M_in, M_out', '3×3 colour matrices into and out of the ACES working space'],
        ['RRT', 'the S-shaped filmic curve: soft toe for shadows, soft shoulder for highlights'],
      ],
      caption: 'Lessons 1 and 17. Order: exposure, tone map, then sRGB encode. The GPU blocks apply ACES for you with display: \'aces\'.' },

    { type: 'h', text: 'Vectors, rays and intersections' },
    { type: 'math', formula: `a + b = (aₓ + bₓ, a_y + b_y, a_z + b_z)        s · a = (s aₓ, s a_y, s a_z)
|a| = √(aₓ² + a_y² + a_z²)                     â = a / |a|
a · b = aₓbₓ + a_yb_y + a_zb_z = |a| |b| cos θ
a × b = (a_y b_z − a_z b_y,  a_z bₓ − aₓ b_z,  aₓ b_y − a_y bₓ)     |a × b| = |a| |b| sin θ
frame around n:  t = normalize(helper × n),  b = n × t`,
      legend: [
        ['a, b', '3D vectors (arrows); points are vectors from the origin'],
        ['|a|, â', 'length, and the unit vector (length 1) in the same direction'],
        ['θ', 'the angle between a and b'],
        ['a × b', 'perpendicular to both; length = area of the parallelogram they span; b × a = −(a × b)'],
        ['helper', '(1, 0, 0), or (0, 1, 0) if n is almost parallel to x; t, b, n form a private frame (tangent, bitangent, normal)'],
      ],
      caption: 'Lessons 2 and 3. Target minus start: the arrow from A to B is B − A.' },
    { type: 'math', formula: `ray:      p(t) = o + t · d                       (|d| = 1, t > ε)
camera:   px = (2(x + 0.5)/W − 1) · (W/H) · tan(fov/2)
          py = (1 − 2(y + 0.5)/H) · tan(fov/2)
          d  = normalize(forward + px · right + py · up)`,
      legend: [
        ['o, d, t', 'origin, unit direction, distance along the ray'],
        ['x, y', 'pixel column and row (row 0 at the top); + 0.5 aims at the pixel centre, a random offset in [0, 1) gives anti-aliasing'],
        ['W, H', 'image width and height in pixels'],
        ['fov', 'vertical field of view'],
        ['forward, right, up', 'the camera frame: forward = normalize(lookAt − pos), right = normalize(forward × worldUp), up = right × forward'],
      ],
      caption: 'Lesson 4.' },
    { type: 'math', formula: `sphere:   oc = o − C,  b = oc · d,  c = oc · oc − r²,  h = b² − c
          miss if h < 0;   t = −b − √h  (or −b + √h if that is ≤ ε)     n = (p − C) / r
plane:    t = (q − o) · n / (d · n)                     (miss if d · n ≈ 0 or t ≤ ε)
box:      t₁, t₂ = (min_i − o_i)/d_i, (max_i − o_i)/d_i  per axis, sorted
          t_near = max of the t₁,  t_far = min of the t₂,  hit ⇔ t_near ≤ t_far and t_far > ε`,
      legend: [
        ['C, r', 'sphere centre and radius'],
        ['h', 'the discriminant: negative = miss, zero = graze, positive = two crossings'],
        ['q, n', 'any point on the plane and its normal'],
        ['min, max', 'opposite corners of an axis-aligned box'],
        ['ε', 'a small distance such as 1e-4, to ignore the surface the ray starts on'],
      ],
      caption: 'Lessons 5 and 6. Face the normal against the ray: if n · d > 0, the ray is inside (front = false), so flip n.' },
    { type: 'math', formula: `triangle (Möller–Trumbore):
  E₁ = B − A,  E₂ = C − A,  T = o − A,  pv = d × E₂,  qv = T × E₁,  det = E₁ · pv
  u = T · pv / det,   v = d · qv / det,   t = E₂ · qv / det
  hit ⇔ |det| > ε,  u ≥ 0,  v ≥ 0,  u + v ≤ 1,  t > ε
barycentric:  P = (1 − u − v) · A + u · B + v · C`,
      legend: [
        ['A, B, C', 'triangle corners'],
        ['u, v', 'barycentric weights of B and C; the weight of A is 1 − u − v'],
        ['pv, qv', 'two cross products, reused for all three results'],
      ],
      caption: 'Lesson 19. The same u, v blend vertex normals (smooth shading) and texture coordinates.' },

    { type: 'h', text: 'Shading and optics' },
    { type: 'math', formula: `Lambert:        colour = albedo ⊙ E_light · max(0, n · l)
point light:    E = I · max(0, n · l) / d²         l = (pos − p) / d,  d = |pos − p|
shadow ray:     visible ⇔ no hit on  p + ε n + t l,  0 < t < d
Blinn–Phong:    h = normalize(l + v),   specular = k_s · E · max(0, n · h)^s`,
      legend: [
        ['n, l, v', 'unit normal, direction to the light, direction to the viewer'],
        ['albedo', 'fraction of light the surface reflects, per channel'],
        ['I, d', 'light intensity and its distance: the inverse-square law'],
        ['k_s, s', 'specular strength and shininess (an artist model, not physics)'],
      ],
      caption: 'Lesson 7.' },
    { type: 'math', formula: `mirror:        r = d − 2 (d · n) n
Snell:         n₁ sin θ₁ = n₂ sin θ₂
refraction:    η = n₁/n₂,  k = 1 − η² (1 − cos² θ₁),   t = η d + (η cos θ₁ − √k) n    (k < 0: total internal reflection)
Fresnel:       R_s = ((n₁ cos θ₁ − n₂ cos θ₂) / (n₁ cos θ₁ + n₂ cos θ₂))²
               R_p = ((n₁ cos θ₂ − n₂ cos θ₁) / (n₁ cos θ₂ + n₂ cos θ₁))²,     R = (R_s + R_p)/2,  T = 1 − R
Schlick:       F(θ) ≈ F₀ + (1 − F₀)(1 − cos θ)⁵,      F₀ = ((n₁ − n₂)/(n₁ + n₂))²
Beer–Lambert:  T(x) = e^(−σ x)   per channel`,
      legend: [
        ['d, n', 'incoming direction and the normal facing against it (cos θ₁ = −d · n)'],
        ['n₁, n₂, η', 'refractive indices of the two media (air 1.0, water 1.33, glass 1.5) and their ratio'],
        ['R, T', 'fraction reflected and transmitted; a path picks reflection with probability R'],
        ['F₀', 'reflectance at normal incidence: 0.04 for glass and plastic, the coloured “specular colour” for metals'],
        ['σ, x', 'absorption coefficient (per channel) and distance travelled inside the medium'],
      ],
      caption: 'Lesson 8. Every edge gets mirror-like at grazing angles: F → 1 as θ → 90°.' },

    { type: 'h', text: 'Measuring light and the rendering equation' },
    { type: 'math', formula: `point source:   E = Φ / (4π r²) · cos θ
solid angle:    Ω_cone = 2π (1 − cos α) ≈ π α²,       dω = sin θ dθ dφ
radiance:       L = d²Φ / (dA · cos θ · dω)           [W / (m² · sr)]
irradiance:     E = ∫_Ω L(ω) cos θ dω                  (uniform L ⇒ E = π L)
BRDF:           f(ωᵢ, ωₒ) = dLₒ(ωₒ) / (Lᵢ(ωᵢ) cos θᵢ dωᵢ)      [1/sr]
energy:         ∫_Ω f(ωᵢ, ωₒ) cos θₒ dωₒ ≤ 1,      Lambert:  f = ρ / π`,
      legend: [
        ['Φ', 'power (flux) in watts'],
        ['E', 'irradiance: power arriving per square metre'],
        ['α', 'half-angle of a cone, for example the sun disc'],
        ['L', 'radiance: what one ray carries; constant along a ray in empty space'],
        ['f', 'the BRDF: how much light arriving from ωᵢ leaves toward ωₒ'],
        ['ρ', 'albedo; the π comes from ∫ cos θ dω = π over the hemisphere'],
      ],
      caption: 'Lesson 9.' },
    { type: 'math', formula: `Lₒ(x, ωₒ) = L_e(x, ωₒ) + ∫_Ω f(x, ωᵢ, ωₒ) · Lᵢ(x, ωᵢ) · cos θᵢ dωᵢ
           Lᵢ(x, ωᵢ) = Lₒ(x′, −ωᵢ),   x′ = first hit from x along ωᵢ

one sample:  Lₒ ≈ L_e + f · Lᵢ · cos θᵢ / p(ωᵢ)
path:        L = L_e₀ + T₁ L_e₁ + T₂ L_e₂ + …,     T_k = T_(k−1) · f cos θ / p,   T₀ = 1`,
      legend: [
        ['Lₒ, L_e, Lᵢ', 'outgoing, emitted and incoming radiance'],
        ['x, x′', 'the point being shaded and the point the incoming light comes from'],
        ['p(ωᵢ)', 'the probability density of the sampled direction'],
        ['T_k', 'path throughput after k bounces: how much of the light found later reaches the camera'],
      ],
      caption: 'Lessons 11 and 16 (Kajiya, 1986). A path tracer is this estimator applied recursively, written as a loop.' },

    { type: 'h', text: 'Monte Carlo, pdfs and sampling' },
    { type: 'math', formula: `E[X] = Σ xₖ P(X = xₖ)        Var[X] = E[X²] − E[X]²        σ = √Var
mean of N:     E[X̄] = μ,   σ(X̄) = σ / √N              (4× samples ⇒ half the noise)
estimator:     ∫ f(x) dx ≈ (1/N) Σᵢ f(xᵢ) / p(xᵢ),     xᵢ drawn with density p
pdf rules:     p(x) ≥ 0,   ∫ p(x) dx = 1
inverse CDF:   X = P⁻¹(U),   P(x) = ∫ p,   U uniform in [0, 1)
importance:    best p ∝ f   (zero variance in the ideal case)`,
      legend: [
        ['X, μ', 'a random variable and its mean'],
        ['N', 'number of samples'],
        ['p', 'probability density used to draw the samples; must be > 0 wherever f ≠ 0'],
        ['U', 'a uniform random number, random() in the code'],
      ],
      caption: 'Lesson 10.' },
    { type: 'math', formula: `uniform hemisphere:   cos θ = u₁,  φ = 2π u₂                      p = 1 / (2π)
cosine hemisphere:    r = √u₁,  φ = 2π u₂,  z = √(1 − u₁)         p = cos θ / π
cone (sun disc):      cos θ = 1 − u₁ (1 − cos α),  φ = 2π u₂      p = 1 / (2π (1 − cos α))
GGX half vector:      cos θ_h = √((1 − u₁) / (1 + (α² − 1) u₁))    p_h = D(h) (n · h)
  reflected:          l = reflect(−v, h)                            p_l = D(h) (n · h) / (4 (v · h))
Russian roulette:     continue with probability q,  then T ← T / q`,
      legend: [
        ['u₁, u₂', 'two uniform random numbers'],
        ['θ, φ', 'angle from the normal (or cone axis) and angle around it; build the vector in the local frame, then rotate with t, b, n'],
        ['α (cone)', 'angular radius of the sun disc'],
        ['α (GGX)', 'roughness² (see microfacets)'],
        ['q', 'survival probability, often max(T.r, T.g, T.b) capped at 0.95'],
      ],
      caption: 'Lessons 10, 12, 13 and 14. With cosine sampling, f · cos θ / p for a Lambert surface is just the albedo.' },

    { type: 'h', text: 'Materials and lights' },
    { type: 'math', formula: `h = normalize(l + v)                α = roughness²
D(h) = α² / (π ((n·h)² (α² − 1) + 1)²)
G₁(x) = 2 (n·x) / ((n·x) + √(α² + (1 − α²)(n·x)²)),        G = G₁(l) · G₁(v)
F = F₀ + (1 − F₀)(1 − (v·h))⁵
f(l, v) = D · G · F / (4 (n·l)(n·v))
weight when sampling h ∝ D (n·h):   f (n·l) / p_l = F · G · (v·h) / ((n·v)(n·h))`,
      legend: [
        ['l, v, n, h', 'light direction, view direction, normal, half vector (all unit, all pointing away from the surface)'],
        ['D', 'GGX normal distribution: how many microfacets face along h'],
        ['G₁, G', 'Smith masking-shadowing: facets hidden by other facets'],
        ['F', 'Fresnel (Schlick); F₀ = metal colour for metals, 0.04 for dielectrics'],
      ],
      caption: 'Lesson 13 (Cook–Torrance 1982, GGX: Walter et al. 2007).' },
    { type: 'math', formula: `NEE:        L += T · f · L_sun · cos θ_l / p_sun · w_sun
BSDF hit:   L += T · L_sun · w_bsdf                     (only when the bounce flies into the light)
power heuristic:    w_sun = p_sun² / (p_sun² + p_bsdf²),     w_bsdf = p_bsdf² / (p_bsdf² + p_sun²)
balance heuristic:  w_a = p_a / (p_a + p_b)
no MIS:     either never count the light on a BSDF hit after NEE (w_bsdf = 0), or skip NEE`,
      legend: [
        ['p_sun', 'pdf of the light-sampling strategy, here 1 / (2π (1 − cos α)) for a sun disc'],
        ['p_bsdf', 'pdf of the BSDF-sampling strategy for the same direction'],
        ['w', 'MIS weights; for every direction they sum to 1, so nothing is counted twice'],
        ['f, T', 'BRDF value and path throughput'],
      ],
      caption: 'Lessons 14 and 16 (Veach and Guibas, 1995). Perfect mirrors and glass cannot use NEE: after them, count the light with weight 1.' },

    { type: 'h', text: 'Cameras, spectra, textures, filters' },
    { type: 'math', formula: `thin lens:   o′ = pos + r (cos φ · right + sin φ · up),   r = A √u₁,  φ = 2π u₂
             focus point  f_p = pos + d · (focusDist / (d · forward))
             d′ = normalize(f_p − o′)
spectral:    λ uniform in [380, 700] nm,   weight = rgb(λ) / mean rgb
Cauchy:      n(λ) = A + B / λ²        (BK7 glass: A ≈ 1.5046, B ≈ 0.0042 μm²)`,
      legend: [
        ['A (lens)', 'aperture radius; 0 = pinhole, everything sharp'],
        ['focusDist', 'distance of the plane that stays sharp'],
        ['λ', 'wavelength; one path carries one wavelength through dispersive glass'],
        ['rgb(λ)', 'the colour of a pure wavelength (CIE colour matching functions → XYZ → linear sRGB)'],
        ['A, B (Cauchy)', 'material constants; B > 0 means blue bends more than red (dispersion)'],
      ],
      caption: 'Lessons 17 and 18.' },
    { type: 'math', formula: `smooth normal:   n = normalize(w n_A + u n_B + v n_C)
sphere UV:       u = 0.5 + atan2(n_z, n_x) / (2π),     v = 0.5 + asin(n_y) / π
BVH cost:        ≈ log₂ N box tests per ray instead of N
SAH:             C = C_box + (A_L/A) N_L C_prim + (A_R/A) N_R C_prim
bilateral:       out_i = Σ_j w_ij c_j / Σ_j w_ij,    w_ij = spatial · normal · depth similarity
RIS (ReSTIR):    w_i = p̂(x_i)/p(x_i),   pick y ∝ w,   estimate f(y)/p̂(y) · (1/M) Σ w_i`,
      legend: [
        ['w, u, v', 'barycentric weights of the hit point'],
        ['A_L, A_R, A', 'surface areas of the child boxes and the parent box'],
        ['N_L, N_R', 'number of primitives on each side of the split'],
        ['c_j', 'neighbour pixel value (demodulated: colour / albedo)'],
        ['p, p̂', 'cheap source pdf and target function (unshadowed contribution)'],
      ],
      caption: 'Lesson 19.' },

    { type: 'h', text: 'Common bugs and how to spot them' },
    { type: 'table', head: ['Symptom', 'Usual cause', 'How to spot it, how to fix it'], rows: [
      ['Black or magenta specks; pixels that stay black forever', '<b>NaN</b>: <code>sqrt</code> of a negative, <code>normalize</code> of a zero vector, <code>asin</code>/<code>acos</code> of 1.0000001, 0/0 in a pdf', 'Paint NaN magenta (<code>x !== x</code> in JS, <code>isnan</code> in GLSL). Clamp before <code>sqrt</code>/<code>asin</code>, skip samples with pdf ≈ 0.'],
      ['Noise-like dark dots or stripes on lit surfaces', '<b>Shadow acne</b>: the new ray hits the surface it starts on because of rounding', 'Offset the origin: <code>p + n·ε</code> (or <code>− n·ε</code> when refracting inward); require <code>t &gt; ε</code>.'],
      ['Shading too dark or too bright, varies with distance or scale', '<b>Forgot to normalize</b> a direction or normal (dot products are no longer cosines)', 'Assert <code>|d| ≈ 1</code> in debug builds; normalize after every blend or transform.'],
      ['Milky, washed-out, low-contrast image', '<b>Gamma applied twice</b> (encode on top of an already encoded value), or mixing in sRGB space', 'Linear 0.5 must display as 188/255. Encode exactly once, at the end.'],
      ['Converged image consistently too bright or too dark', '<b>Wrong pdf</b>: sampling one distribution but dividing by another, missing π or 2π', 'White furnace test: albedo 1 in a white sky must vanish. Compare against uniform sampling: same average, more noise.'],
      ['Image brighter with NEE on than off', '<b>Double counting lights</b>: NEE adds the light, and the BSDF bounce that hits it adds it again', 'Use MIS weights, or ignore light hits after a bounce that did NEE. NEE on/off must converge to the same image.'],
      ['Glass sphere black or with a dark ring', 'Refraction ray starts on the wrong side, normal not flipped when inside, too few bounces', 'Debug colours: red = refracted, green = total internal reflection. Allow at least 4–6 bounces.'],
      ['Single very bright pixels that fade very slowly', '<b>Fireflies</b>: rare paths to small bright lights (caustics)', 'Expected with unidirectional path tracing. Bigger lights, NEE + MIS, or clamping (biased).'],
    ], caption: 'Every renderer ever written has had every one of these bugs. The fix starts with turning an intermediate value into an image.' },
    { type: 'quiz', q: 'You sample bounce directions on a Lambert surface with the <b>cosine</b> distribution, but you still divide by the <b>uniform</b> pdf 1/(2π). Under a uniform white sky, what does the converged image do?', options: [
      { text: 'It is correct, only noisier', why: 'Using the pdf of a different distribution than the one you sample from changes the expected value, not only the noise.' },
      'It converges to a wrong image: for albedo ρ the surface shows 4ρ/3 instead of ρ, so energy appears from nowhere',
      { text: 'It converges to ρ/π', why: 'The 1/π of the Lambert BRDF does not cancel here; with the uniform pdf it combines with 2π to give a factor 2.' },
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
