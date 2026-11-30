{
Course.glossary({
  'random variable': 'A number whose value is decided by chance, like the result of a die roll or the brightness of one random light path. It has a distribution: which values are possible and how likely each is.',
  'expected value': 'The long-run average of a random variable: what you get if you average infinitely many samples. Written E[X] or μ (mu). A die has expected value 3.5.',
  'variance': 'How spread out a random variable is: the expected squared distance from its mean, Var[X] = E[(X − μ)²]. In rendering, variance is noise.',
  'standard deviation': 'The square root of the variance, σ (sigma). It has the same units as the variable and measures the typical size of a deviation from the mean.',
  'law of large numbers': 'The average of N independent samples of a random variable approaches its expected value as N grows. It is why Monte Carlo methods work.',
  'monte carlo': 'Computing a number (usually an integral) by averaging random samples. Named after the casino in Monaco. Error falls like 1/√N, regardless of how many dimensions the integral has.',
  'pdf': 'Probability density function p(x): how densely the probability of a continuous random variable is packed around x. Probabilities are areas under it: P(a < X < b) = ∫ₐᵇ p(x) dx. It integrates to 1 and can be larger than 1.',
  'cdf': 'Cumulative distribution function P(x): the probability that the random variable is at most x. It grows from 0 to 1, and its slope is the pdf.',
  'inverse transform sampling': 'Turning a uniform random number u into a sample with a desired pdf by solving P(x) = u for x, where P is the CDF. Also called the inverse CDF method.',
  'importance sampling': 'Monte Carlo with a non-uniform pdf that puts more samples where the integrand is large, dividing each sample by its pdf so the average stays correct. Lowers the variance when p looks like f.',
  'unbiased': 'An estimator is unbiased when its expected value equals the true answer exactly. Its error is pure noise that averages away with more samples.',
});

const MC_H = 280;
const mcRand = Math.random;

Course.lesson({
  id: 'monte-carlo',
  num: 10,
  part: 'The physics of light',
  title: 'Monte Carlo: integrals by rolling dice',
  minutes: 65,
  summary: 'Probability from zero: random variables, expected value, variance, densities. Then the method that powers every modern renderer: estimate any integral by averaging random samples, and make it converge faster with importance sampling.',
  goals: [
    'compute the [[expected value]], [[variance]] and [[standard deviation]] of a simple [[random variable]]',
    'explain the [[law of large numbers]] and why the error of an average falls like 1/√N',
    'estimate integrals with the [[monte carlo|Monte Carlo]] estimator (1/N) Σ f(xᵢ) / p(xᵢ)',
    'read and use a [[pdf]] and a [[cdf]], and sample any distribution by [[inverse transform sampling]]',
    'sample uniform directions on a hemisphere, and explain why [[importance sampling]] reduces noise',
  ],
  blocks: [
    { type: 'h', text: 'Why a renderer needs dice' },
    { type: 'text', html: `<p>Lesson 9 ended with a problem. The light at a pixel is an integral over all directions at the first hit point, and each of those directions needs an integral at the next hit point, and so on. One bounce is a 2D integral, two bounces 4D, ten bounces 20D. A grid with just 10 points per dimension would need 10²⁰ evaluations for one pixel.</p>
<p>The way out sounds like a joke: <b>pick random points, and average</b>. The error of that average shrinks like <code>1/√N</code> whether the integral has 1 dimension or 1000. It is slow, but it never explodes. To use it correctly you need a little probability, and this lesson builds it from nothing.</p>` },
    { type: 'callout', kind: 'history', title: 'Solitaire, a bomb, and a casino', html: `<p>In 1946 the mathematician Stanisław Ulam was recovering from an illness and playing solitaire. He wondered about the chance of winning a game, failed to compute it with combinatorics, and realized it would be easier to just play a hundred games and count. Back at Los Alamos he and John von Neumann used the same idea on the ENIAC computer to simulate neutrons moving through material: follow random particles, average what happens. Nicholas Metropolis named the method after the Monte Carlo casino, where Ulam's uncle liked to gamble.</p><p>The idea is older: in 1777 Georges-Louis Leclerc, Comte de Buffon, showed that dropping needles on a floor of parallel boards estimates π. Kajiya's path tracer (1986) is the same method as Ulam's neutrons, with photons.</p>` },

    { type: 'h', text: 'Random variables and expected value' },
    { type: 'text', html: `<p>A <b>[[random variable]]</b> is a number decided by chance. Roll a die: the result X is 1, 2, 3, 4, 5 or 6, each with probability 1/6. The <b>[[expected value]]</b> (or mean) is the probability-weighted average of the possible values:</p>` },
    { type: 'math', formula: `E[X] = Σ xₖ · P(X = xₖ)          die:  (1 + 2 + 3 + 4 + 5 + 6) · 1/6 = <span class="hl">3.5</span>

Var[X] = E[(X − μ)²] = E[X²] − μ²       die:  91/6 − 3.5² = 35/12 ≈ <span class="hb">2.917</span>
σ = √Var[X]                              die:  σ ≈ <span class="hb">1.708</span>`, legend: [
      ['E[X], μ', '[[expected value]]: the long-run average. A die never shows 3.5, yet that is its mean.'],
      ['xₖ, P(X = xₖ)', 'each possible value and its probability (the probabilities add up to 1)'],
      ['Var[X]', '[[variance]]: the average squared distance from the mean. Big variance = wildly scattered results.'],
      ['E[X²]', 'the mean of the squares: for a die (1 + 4 + 9 + 16 + 25 + 36)/6 = 91/6'],
      ['σ', '[[standard deviation]]: square root of the variance, in the same units as X'],
    ], caption: 'The two numbers that describe a random variable well enough for everything in this course: where it is centred, and how much it scatters.' },
    { type: 'text', html: `<p>Now average N independent rolls. The average is itself a random variable. Its expected value is still 3.5, but its variance is <b>N times smaller</b>: independent errors partly cancel. Variance shrinks like <code>1/N</code>, so the standard deviation shrinks like <code>1/√N</code>. That is the <b>[[law of large numbers]]</b> with a speed attached.</p>` },
    { type: 'math', formula: `X̄ = (X₁ + … + X_N) / N        E[X̄] = μ        Var[X̄] = σ² / N        σ(X̄) = <span class="hl">σ / √N</span>`, legend: [
      ['X̄', 'the average of N independent samples (one experiment)'],
      ['E[X̄] = μ', 'on average, the average is right: it is an [[unbiased]] estimate of μ'],
      ['σ / √N', 'the typical error of the average: 100 samples are 10× more precise than 1, and 10,000 samples only 100× more'],
    ], caption: 'Why noise in a path-traced image falls like 1/√(samples per pixel).' },
    { type: 'widget', title: 'Roll dice until the average settles', caption: 'Roll and watch the histogram (bars) approach the true probabilities (ticks) and the running average approach the expected value. Switch to "sum of two dice" for a distribution that is not flat: expected value 7, variance 35/6.',
      setup(el, api) {
        const st = { mode: 1, rolls: [], hist: new Array(13).fill(0), sum: 0, sum2: 0, path: [] };
        const roll = () => { let v = 1 + Math.floor(mcRand() * 6); if (st.mode === 2) v += 1 + Math.floor(mcRand() * 6); st.hist[v]++; st.sum += v; st.sum2 += v * v; const n = st.path.length + 1; st.path.push(st.sum / n); };
        const probs = () => { const p = new Array(13).fill(0); if (st.mode === 1) for (let k = 1; k <= 6; k++) p[k] = 1 / 6; else for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) p[a + b] += 1 / 36; return p; };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
          const n = st.path.length, p = probs();
          const lo = st.mode === 1 ? 1 : 2, hi = st.mode === 1 ? 6 : 12, k = hi - lo + 1;
          const hw = W < 560 ? W - 20 : W * 0.45, hx = 10, hy0 = 20, hy1 = H - 30;
          const bw = hw / k, pmax = st.mode === 1 ? 0.3 : 0.25;
          for (let v = lo; v <= hi; v++) {
            const x = hx + (v - lo) * bw;
            const fr = n ? st.hist[v] / n : 0;
            g.fillStyle = nrm; g.globalAlpha = 0.75; g.fillRect(x + 3, hy1 - Math.min(1, fr / pmax) * (hy1 - hy0), bw - 6, Math.min(1, fr / pmax) * (hy1 - hy0)); g.globalAlpha = 1;
            const py = hy1 - p[v] / pmax * (hy1 - hy0);
            api.line(g, [x + 1, py], [x + bw - 1, py], ray, 3);
            api.text(g, String(v), x + bw / 2, hy1 + 12, mute, 'center', 12);
          }
          api.text(g, 'frequency (bars) vs probability (orange)', hx, 10, mute, 'left', 11);
          if (W >= 560) {
            const gx0 = W * 0.52, gx1 = W - 12, gy0 = 20, gy1 = H - 30;
            const mu = st.mode === 1 ? 3.5 : 7, span = st.mode === 1 ? 2.5 : 5;
            const Y = v => gy0 + (1 - (v - (mu - span)) / (2 * span)) * (gy1 - gy0);
            api.line(g, [gx0, gy1], [gx1, gy1], line, 1); api.line(g, [gx0, gy0], [gx0, gy1], line, 1);
            api.line(g, [gx0, Y(mu)], [gx1, Y(mu)], ink, 1.5, [5, 4]);
            api.text(g, 'μ = ' + mu, gx1, Y(mu) - 10, ink, 'right', 12);
            if (n) {
              const L = Math.log10(Math.max(10, n));
              g.strokeStyle = ray; g.lineWidth = 2; g.beginPath();
              const stepN = Math.max(1, Math.floor(n / 600));
              for (let i = 0; i < n; i += stepN) { const x = gx0 + Math.log10(i + 1) / L * (gx1 - gx0), y = Math.max(gy0, Math.min(gy1, Y(st.path[i]))); i ? g.lineTo(x, y) : g.moveTo(x, y); }
              g.stroke();
            }
            api.text(g, 'running average vs rolls (log scale)', gx0, 10, mute, 'left', 11);
          }
        }, { height: MC_H });
        const c = api.controls(el);
        const doN = k => { for (let i = 0; i < k; i++) roll(); upd(); };
        c.button({ label: 'Roll 1', primary: true, onClick: () => doN(1) });
        c.button({ label: 'Roll 10', onClick: () => doN(10) });
        c.button({ label: 'Roll 1000', onClick: () => doN(1000) });
        c.button({ label: 'Reset', onClick: () => { reset(); upd(); } });
        c.select({ label: 'Experiment', options: [['1', 'one die'], ['2', 'sum of two dice']], value: '1', onChange: v => { st.mode = +v; reset(); upd(); } });
        const ro = api.readout(el);
        function reset() { st.hist = new Array(13).fill(0); st.sum = 0; st.sum2 = 0; st.path = []; }
        function upd() {
          const n = st.path.length, m = n ? st.sum / n : 0, v = n ? st.sum2 / n - m * m : 0;
          const mu = st.mode === 1 ? 3.5 : 7, vt = st.mode === 1 ? 35 / 12 : 35 / 6;
          ro.innerHTML = `rolls: <b>${n}</b> · average <b>${n ? m.toFixed(3) : '–'}</b> (μ = ${mu}) · sample variance ${n ? v.toFixed(3) : '–'} (true ${vt.toFixed(3)}) · σ ${n ? Math.sqrt(v).toFixed(3) : '–'} · expected error of the average σ/√N ≈ <b>${n ? (Math.sqrt(vt) / Math.sqrt(n)).toFixed(3) : '–'}</b>`;
          f.redraw();
        }
        upd();
      } },
    { type: 'quiz', q: 'A pixel averaged over 64 samples has noise (standard deviation) 0.04. How many samples do you need to bring it down to 0.01?', options: [
      { text: '256', why: '4× the samples halves the noise: 0.04 → 0.02. You need another factor of 2.' },
      '1024',
      { text: '128', why: 'Doubling samples only divides the noise by √2 ≈ 1.41.' },
      { text: '16', why: 'Fewer samples means more noise, not less.' },
    ], answer: 1, explain: 'Noise falls like 1/√N. Dividing it by 4 needs 4² = 16× the samples: 64 × 16 = 1024.' },

    { type: 'h', text: 'Monte Carlo integration' },
    { type: 'text', html: `<p>An integral <code>∫ₐᵇ f(x) dx</code> is the area under a curve, which equals the width <code>(b − a)</code> times the <i>average height</i> of f. And an average height can be estimated by measuring f at random points. If X is uniformly random in [a, b], then <code>(b − a) · f(X)</code> is a random variable whose expected value is exactly the integral. Average N of them:</p>` },
    { type: 'math', formula: `∫ₐᵇ f(x) dx  ≈  (b − a) · (1/N) Σᵢ f(xᵢ)          xᵢ uniform in [a, b]

general form:   ∫ f(x) dx  ≈  (1/N) Σᵢ <span class="hl">f(xᵢ) / p(xᵢ)</span>         xᵢ drawn with density p`, legend: [
      ['xᵢ', 'the i-th random sample point'],
      ['N', 'number of samples'],
      ['p(x)', 'the [[pdf]] the samples are drawn from. Uniform on [a, b] means p = 1/(b − a), which gives the first formula.'],
      ['f(xᵢ) / p(xᵢ)', 'one sample\'s estimate. Dividing by p corrects for where samples land: regions sampled more often count less per sample.'],
    ], caption: 'The Monte Carlo estimator. It is [[unbiased]]: E[f(X)/p(X)] = ∫ (f(x)/p(x)) · p(x) dx = ∫ f(x) dx, as long as p > 0 wherever f ≠ 0.' },
    { type: 'callout', kind: 'intuition', title: 'Estimating π with darts', html: `<p>Throw darts uniformly at the square [0, 1] × [0, 1]. The quarter disc x² + y² ≤ 1 has area π/4, so the fraction of darts inside it estimates π/4. In integral language: f(x, y) = 1 inside the disc, 0 outside, p = 1 on the square, and the estimator is the average of f. Each dart is a coin flip with success probability π/4 ≈ 0.785.</p>` },
    { type: 'code', id: 'estimate-pi', title: 'Estimate π by throwing darts', canvas: [270, 270],
      task: `<p>Write <code>estimatePi(N)</code>: throw N random points <code>(random(), random())</code>, count how many land inside the quarter disc <code>x² + y² ≤ 1</code>, and return <code>4 · inside / N</code>.</p><p>The program logs the estimate for increasing N and draws 3000 darts.</p>`,
      starter: `function estimatePi(N) {
  let inside = 0;
  for (let i = 0; i < N; i++) {
    // TODO: one dart
  }
  return 0;
}

for (const N of [10, 100, 1000, 10000, 100000, 1000000]) {
  const est = estimatePi(N);
  log('N = ' + N + ':  π ≈ ' + est.toFixed(5) + '   error ' + Math.abs(est - PI).toFixed(5));
}

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    const x = random(), y = random();
    ctx.fillStyle = x * x + y * y <= 1 ? '#ff7a45' : '#7d97ff';
    ctx.fillRect(x * w - 1, (1 - y) * h - 1, 2, 2);
  }
});`,
      solution: `function estimatePi(N) {
  let inside = 0;
  for (let i = 0; i < N; i++) {
    const x = random(), y = random();
    if (x * x + y * y <= 1) inside++;
  }
  return 4 * inside / N;
}

for (const N of [10, 100, 1000, 10000, 100000, 1000000]) {
  const est = estimatePi(N);
  log('N = ' + N + ':  π ≈ ' + est.toFixed(5) + '   error ' + Math.abs(est - PI).toFixed(5));
}

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    const x = random(), y = random();
    ctx.fillStyle = x * x + y * y <= 1 ? '#ff7a45' : '#7d97ff';
    ctx.fillRect(x * w - 1, (1 - y) * h - 1, 2, 2);
  }
});`,
      hints: ['Inside the loop: <code>const x = random(), y = random();</code> then <code>if (x * x + y * y &lt;= 1) inside++;</code>', 'Return <code>4 * inside / N</code>.'],
      check: `const e = estimatePi(400000);
expect(Math.abs(e - PI) < 0.015, 'With 400,000 darts the estimate is within 0.015 of π (got ' + e.toFixed(4) + ')');
let s = 0, s2 = 0; const R = 200;
for (let i = 0; i < R; i++) { const v = estimatePi(100); s += v; s2 += v * v; }
const m = s / R, sd = Math.sqrt(s2 / R - m * m);
expect(Math.abs(m - PI) < 0.08, 'The average of many 100-dart estimates is close to π (unbiased): ' + m.toFixed(3));
expect(sd > 0.08 && sd < 0.25, 'A 100-dart estimate scatters with σ ≈ 4·√(0.785·0.215/100) ≈ 0.16 (measured ' + sd.toFixed(3) + '): it really is random');`,
    },
    { type: 'widget', title: 'Watch the error shrink like 1/√N', caption: 'Eight independent Monte Carlo runs estimate the same integral; each line is one run\'s running estimate as the number of samples grows (log scale). The dashed funnel is the truth ± 2σ/√N. Every run eventually stays inside the funnel, and the funnel narrows slowly: 100× the samples, 10× narrower.',
      setup(el, api) {
        const fns = {
          sq: { name: '∫₀¹ x² dx = 1/3', a: 0, b: 1, f: x => x * x, truth: 1 / 3 },
          sin: { name: '∫₀^π sin x dx = 2', a: 0, b: Math.PI, f: x => Math.sin(x), truth: 2 },
          spike: { name: '∫₀¹ spike = 0.1', a: 0, b: 1, f: x => (x > 0.45 && x < 0.55 ? 1 : 0), truth: 0.1 },
        };
        const st = { key: 'sq', runs: [], n: 0 };
        const MAXN = 20000, R = 8;
        const sigma = () => { const F = fns[st.key]; let s = 0, s2 = 0; const M = 20000; for (let i = 0; i < M; i++) { const v = (F.b - F.a) * F.f(F.a + (i + 0.5) / M * (F.b - F.a)); s += v; s2 += v * v; } return Math.sqrt(Math.max(0, s2 / M - (s / M) ** 2)); };
        let sig = sigma();
        const reset = () => { st.runs = Array.from({ length: R }, () => ({ sum: 0, pts: [] })); st.n = 0; sig = sigma(); loop.start(); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), line = api.css('--line');
          const F = fns[st.key];
          const x0 = 46, x1 = W - 12, y0 = 14, y1 = H - 30;
          const spread = Math.max(sig * 1.1, F.truth * 0.6);
          const X = n => x0 + Math.log10(n) / Math.log10(MAXN) * (x1 - x0);
          const Y = v => y0 + (1 - (v - (F.truth - spread)) / (2 * spread)) * (y1 - y0);
          api.line(g, [x0, y1], [x1, y1], line, 1); api.line(g, [x0, y0], [x0, y1], line, 1);
          [1, 10, 100, 1000, 10000].forEach(n => { api.line(g, [X(n), y1], [X(n), y1 + 4], mute, 1); api.text(g, String(n), X(n), y1 + 14, mute, 'center', 11); });
          api.line(g, [x0, Y(F.truth)], [x1, Y(F.truth)], ink, 1.5);
          for (const sgn of [-1, 1]) {
            g.strokeStyle = mute; g.setLineDash([5, 4]); g.lineWidth = 1.2; g.beginPath();
            for (let k = 0; k <= 100; k++) { const n = Math.pow(MAXN, k / 100); const y = Math.max(y0, Math.min(y1, Y(F.truth + sgn * 2 * sig / Math.sqrt(n)))); k ? g.lineTo(X(n), y) : g.moveTo(X(n), y); }
            g.stroke(); g.setLineDash([]);
          }
          const pal = ['#ff7a45', '#7d97ff', '#3fd089', '#f2c94c', '#d77dff', '#ff5d8f', '#4fd1d9', '#c0c0c0'];
          st.runs.forEach((r, i) => {
            g.strokeStyle = pal[i]; g.lineWidth = 1.6; g.beginPath();
            r.pts.forEach(([n, v], k) => { const y = Math.max(y0, Math.min(y1, Y(v))); k ? g.lineTo(X(n), y) : g.moveTo(X(n), y); });
            g.stroke();
          });
          api.text(g, F.name, x0 + 6, y0 + 8, ink, 'left', 12, 600);
        }, { height: MC_H });
        const c = api.controls(el);
        c.select({ label: 'Integral', options: Object.keys(fns).map(k => [k, fns[k].name]), value: st.key, onChange: v => { st.key = v; reset(); } });
        c.button({ label: 'Restart', onClick: reset });
        const ro = api.readout(el);
        const loop = api.loop(() => {
          if (st.n >= MAXN) return false;
          const F = fns[st.key];
          const target = Math.min(MAXN, Math.max(st.n + 1, Math.ceil(st.n * 1.04)));
          for (const r of st.runs) {
            for (let n = st.n; n < target; n++) r.sum += (F.b - F.a) * F.f(F.a + mcRand() * (F.b - F.a));
            r.pts.push([target, r.sum / target]);
          }
          st.n = target;
          const errs = st.runs.map(r => Math.abs(r.sum / st.n - F.truth));
          const rms = Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
          ro.innerHTML = `N = <b>${st.n}</b> samples per run · RMS error of the 8 runs: <b>${rms.toExponential(2)}</b> · prediction σ/√N = ${(sig / Math.sqrt(st.n)).toExponential(2)} (σ of one sample = ${sig.toFixed(3)})`;
          f.redraw();
        });
        reset();
      } },
    { type: 'code', id: 'mc-integrate', title: 'Integrate anything, and measure the error', canvas: [360, 220],
      task: `<p>Write <code>mcIntegrate(f, a, b, N)</code>: the uniform Monte Carlo estimate of <code>∫ₐᵇ f(x) dx</code>, that is <code>(b − a)</code> times the average of <code>f(a + (b − a) · random())</code> over N samples.</p><p>The program estimates <code>∫₀¹ x² dx = 1/3</code> and <code>∫₀^π sin x dx = 2</code>, then charts the average error over 20 runs against N on a log-log plot, next to the reference line 1/√N.</p>`,
      starter: `function mcIntegrate(f, a, b, N) {
  let sum = 0;
  // TODO
  return 0;
}

log('∫ x² on [0, 1]   ≈ ' + mcIntegrate(x => x * x, 0, 1, 100000) + '  (exact 1/3)');
log('∫ sin on [0, π]  ≈ ' + mcIntegrate(Math.sin, 0, PI, 100000) + '  (exact 2)');

const errSq = [], errSin = [], ref = [];
for (const N of [10, 30, 100, 300, 1000, 3000, 10000, 30000]) {
  let e1 = 0, e2 = 0;
  for (let r = 0; r < 20; r++) {
    e1 += Math.abs(mcIntegrate(x => x * x, 0, 1, N) - 1 / 3);
    e2 += Math.abs(mcIntegrate(Math.sin, 0, PI, N) - 2);
  }
  errSq.push([N, e1 / 20]); errSin.push([N, e2 / 20]); ref.push([N, 1 / Math.sqrt(N)]);
}
chart({ lines: [{ points: errSq, label: 'x²' }, { points: errSin, label: 'sin' }, { points: ref, label: '1/√N', dash: true, color: '#888' }], logx: true, logy: true, xlabel: 'N', ylabel: 'mean |error|' });`,
      solution: `function mcIntegrate(f, a, b, N) {
  let sum = 0;
  for (let i = 0; i < N; i++) sum += f(a + (b - a) * random());
  return (b - a) * sum / N;
}

log('∫ x² on [0, 1]   ≈ ' + mcIntegrate(x => x * x, 0, 1, 100000) + '  (exact 1/3)');
log('∫ sin on [0, π]  ≈ ' + mcIntegrate(Math.sin, 0, PI, 100000) + '  (exact 2)');

const errSq = [], errSin = [], ref = [];
for (const N of [10, 30, 100, 300, 1000, 3000, 10000, 30000]) {
  let e1 = 0, e2 = 0;
  for (let r = 0; r < 20; r++) {
    e1 += Math.abs(mcIntegrate(x => x * x, 0, 1, N) - 1 / 3);
    e2 += Math.abs(mcIntegrate(Math.sin, 0, PI, N) - 2);
  }
  errSq.push([N, e1 / 20]); errSin.push([N, e2 / 20]); ref.push([N, 1 / Math.sqrt(N)]);
}
chart({ lines: [{ points: errSq, label: 'x²' }, { points: errSin, label: 'sin' }, { points: ref, label: '1/√N', dash: true, color: '#888' }], logx: true, logy: true, xlabel: 'N', ylabel: 'mean |error|' });`,
      hints: ['Loop N times: <code>sum += f(a + (b - a) * random());</code>', 'Return the width times the average: <code>(b - a) * sum / N</code>.'],
      check: `expect(near(mcIntegrate(x => x * x, 0, 1, 200000), 1 / 3, 0.006), '∫₀¹ x² dx ≈ 1/3');
expect(near(mcIntegrate(Math.sin, 0, PI, 200000), 2, 0.02), '∫₀^π sin x dx ≈ 2');
expect(near(mcIntegrate(x => 1, 2, 5, 10), 3, 1e-9), 'A constant 1 on [2, 5] gives exactly the width, 3, with zero noise');
expect(near(mcIntegrate(x => x, -1, 1, 200000), 0, 0.01), 'An odd function on [−1, 1] integrates to about 0 (works with negative a)');
let e10 = 0, e1000 = 0; for (let r = 0; r < 200; r++) { e10 += Math.abs(mcIntegrate(x => x * x, 0, 1, 10) - 1 / 3); e1000 += Math.abs(mcIntegrate(x => x * x, 0, 1, 1000) - 1 / 3); }
expect(e10 / e1000 > 6 && e10 / e1000 < 16, '100× more samples gives about 10× less error (measured ' + (e10 / e1000).toFixed(1) + '×)');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Slope −1/2 versus slope −2', html: `<p>In lesson 9 the grid (midpoint rule) had error slope −2 on the same kind of plot. In one dimension Monte Carlo loses badly. But a grid's error in d dimensions with N points falls like N<sup>−2/d</sup>: for d = 4 (two bounces) that is already only N<sup>−1/2</sup>, the same as Monte Carlo, and for d = 20 it is N<sup>−0.1</sup>. Monte Carlo stays at N<sup>−1/2</sup> forever. That is the whole reason renderers are random.</p>` },

    { type: 'h', text: 'Probability densities' },
    { type: 'text', html: `<p>A die has six values, each with a probability. A uniformly random number in [0, 1] has infinitely many values, and each single value has probability 0. Instead we describe it with a <b>[[pdf|probability density function]]</b> <code>p(x)</code>: probabilities are areas under the curve.</p>
<p>A density is not a probability. The uniform distribution on [0, 0.5] has <code>p(x) = 2</code>: a density larger than 1 is fine, as long as the total area is 1. Think of p as "probability per unit of x", just like irradiance is "power per unit of area". The <b>[[cdf]]</b> <code>P(x)</code> accumulates the area from the left: it starts at 0, ends at 1 and never decreases.</p>` },
    { type: 'math', formula: `Prob(a < X < b) = ∫ₐᵇ p(x) dx          ∫ p(x) dx = 1          p(x) ≥ 0

P(x) = ∫₋∞ˣ p(t) dt          E[g(X)] = ∫ g(x) · p(x) dx`, legend: [
      ['p(x)', 'the [[pdf]]: probability per unit length near x'],
      ['P(x)', 'the [[cdf]]: probability that X ≤ x. Its slope is p(x).'],
      ['E[g(X)]', 'the expected value of any function of X: the sum becomes an integral weighted by the density. This is the line that proves the Monte Carlo estimator unbiased.'],
    ], caption: 'Continuous random variables in four formulas.' },

    { type: 'h', text: 'Sampling any distribution: the inverse CDF' },
    { type: 'text', html: `<p>Computers give you uniform random numbers <code>u</code> in [0, 1). How do you get samples whose density is, say, <code>p(x) = 2x</code> on [0, 1] (more samples near 1)? The trick is <b>[[inverse transform sampling]]</b>: solve <code>P(x) = u</code> for x. Since the CDF stretches regions where p is large over a bigger share of [0, 1], uniform u's land there more often.</p>` },
    { type: 'math', formula: `X = P⁻¹(U)          example  p(x) = 2x:   P(x) = x²   ⇒   <span class="hl">X = √U</span>

exponential  p(x) = λ e^(−λx):   P(x) = 1 − e^(−λx)   ⇒   X = −ln(1 − U) / λ`, legend: [
      ['U', 'a uniform random number in [0, 1), from random()'],
      ['P⁻¹', 'the inverse of the CDF: given a probability level u, the x where the CDF reaches it'],
      ['√U', 'samples with density 2x: √ pushes small u values up toward 1, where the density is large'],
      ['λ', 'rate of an exponential distribution; you will use this one for fog and smoke (distances between collisions)'],
    ], caption: 'Recipe: integrate the pdf to get the CDF, set it equal to u, solve for x.' },
    { type: 'widget', title: 'From uniform u to any density', caption: 'Drag u up and down the CDF axis (right). The horizontal line hits the CDF curve at x = P⁻¹(u). Where the CDF is steep (high density), a whole range of u maps to a narrow range of x: samples pile up. Throw samples to see the histogram (left) match the pdf.',
      setup(el, api) {
        const dists = {
          lin: { name: 'p(x) = 2x', p: x => 2 * x, P: x => x * x, inv: u => Math.sqrt(u), xmax: 1 },
          cub: { name: 'p(x) = 3x²', p: x => 3 * x * x, P: x => x * x * x, inv: u => Math.cbrt(u), xmax: 1 },
          tent: { name: 'tent, peak at 0.5', p: x => (x < 0.5 ? 4 * x : 4 * (1 - x)), P: x => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)), inv: u => (u < 0.5 ? Math.sqrt(u / 2) : 1 - Math.sqrt((1 - u) / 2)), xmax: 1 },
          exp: { name: 'exponential, λ = 3', p: x => 3 * Math.exp(-3 * x), P: x => 1 - Math.exp(-3 * x), inv: u => -Math.log(1 - u) / 3, xmax: 1.5 },
        };
        const st = { key: 'lin', u: 0.5, hist: new Array(30).fill(0), n: 0, last: [] };
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok');
          const D = dists[st.key];
          const half = W / 2, pad = 34;
          const ax = (x0, x1, y0, y1) => { api.line(g, [x0, y1], [x1, y1], line, 1); api.line(g, [x0, y0], [x0, y1], line, 1); };
          const lx0 = pad, lx1 = half - 14, ly0 = 18, ly1 = H - 28;
          const pmax = st.key === 'exp' ? 3 : (st.key === 'cub' ? 3 : 2);
          const LX = x => lx0 + x / D.xmax * (lx1 - lx0), LY = v => ly1 - v / (pmax * 1.1) * (ly1 - ly0);
          ax(lx0, lx1, ly0, ly1);
          if (st.n) {
            const bw = (lx1 - lx0) / 30;
            for (let k = 0; k < 30; k++) { const dens = st.hist[k] / st.n / (D.xmax / 30); g.fillStyle = nrm; g.globalAlpha = 0.55; const y = LY(Math.min(dens, pmax * 1.1)); g.fillRect(lx0 + k * bw + 1, y, bw - 2, ly1 - y); g.globalAlpha = 1; }
          }
          g.strokeStyle = ray; g.lineWidth = 2.5; g.beginPath();
          for (let k = 0; k <= 200; k++) { const x = k / 200 * D.xmax, y = LY(D.p(x)); k ? g.lineTo(LX(x), y) : g.moveTo(LX(x), y); }
          g.stroke();
          api.text(g, 'pdf p(x) and histogram', lx0 + 4, 8, mute, 'left', 11);
          const rx0 = half + pad, rx1 = W - 14, ry0 = 18, ry1 = H - 28;
          const RX = x => rx0 + x / D.xmax * (rx1 - rx0), RY = v => ry1 - v * (ry1 - ry0);
          fig.r = { rx0, RY, ry0, ry1 };
          ax(rx0, rx1, ry0, ry1);
          g.strokeStyle = nrm; g.lineWidth = 2.5; g.beginPath();
          for (let k = 0; k <= 200; k++) { const x = k / 200 * D.xmax, y = RY(D.P(x)); k ? g.lineTo(RX(x), y) : g.moveTo(RX(x), y); }
          g.stroke();
          const x = D.inv(st.u), xc = Math.min(D.xmax, x);
          api.line(g, [rx0, RY(st.u)], [RX(xc), RY(st.u)], ok, 2);
          api.arrow(g, [RX(xc), RY(st.u)], [RX(xc), ry1], ok, 2);
          api.knob(g, [rx0, RY(st.u)], ok);
          api.text(g, 'u', rx0 - 14, RY(st.u), ok, 'center', 13, 700);
          api.text(g, 'x', RX(xc), ry1 + 14, ok, 'center', 13, 700);
          api.text(g, 'CDF P(x)', rx0 + 4, 8, mute, 'left', 11);
          st.last.forEach(v => { if (v <= D.xmax) api.circle(g, [LX(v), ly1 - 3], 2.5, null, ok); });
        }, { height: MC_H });
        api.drag(f, () => { const r = f.r; if (!r) return []; return [{ x: r.rx0, y: r.RY(st.u), set(x, y) { st.u = Math.max(0.001, Math.min(0.999, (r.ry1 - y) / (r.ry1 - r.ry0))); upd(); } }]; });
        const c = api.controls(el);
        c.select({ label: 'Density', options: Object.keys(dists).map(k => [k, dists[k].name]), value: st.key, onChange: v => { st.key = v; st.hist = new Array(30).fill(0); st.n = 0; st.last = []; upd(); } });
        const throwN = k => { const D = dists[st.key]; st.last = []; for (let i = 0; i < k; i++) { const x = D.inv(mcRand()); st.n++; if (x < D.xmax) st.hist[Math.min(29, Math.floor(x / D.xmax * 30))]++; if (i < 40) st.last.push(x); } upd(); };
        c.button({ label: 'Throw 20', onClick: () => throwN(20) });
        c.button({ label: 'Throw 5000', primary: true, onClick: () => throwN(5000) });
        c.button({ label: 'Clear', onClick: () => { st.hist = new Array(30).fill(0); st.n = 0; st.last = []; upd(); } });
        const ro = api.readout(el);
        function upd() {
          const D = dists[st.key], x = D.inv(st.u);
          ro.innerHTML = `u = <b>${st.u.toFixed(3)}</b> → x = P⁻¹(u) = <b>${x.toFixed(3)}</b> · density there p(x) = ${D.p(x).toFixed(3)} · samples thrown: ${st.n}`;
          f.redraw();
        }
        upd();
      } },
    { type: 'code', id: 'inverse-cdf', title: 'An inverse-CDF sampler', canvas: [360, 200],
      task: `<p>Write <code>sample2x()</code> that returns a random number in [0, 1] with density <code>p(x) = 2x</code>, using one call to <code>random()</code> and the inverse CDF.</p><p>The program draws a histogram of 100,000 samples next to the pdf, then uses your sampler for an importance-sampled estimate of <code>∫₀¹ x² dx</code>: with p(x) = 2x each sample contributes <code>f(x)/p(x) = x/2</code>. Compare the spread of the two estimators in the log.</p>`,
      starter: `function sample2x() {
  // TODO: invert the CDF P(x) = x²
  return random();
}

const N = 100000, bins = new Array(20).fill(0);
let mean = 0;
for (let i = 0; i < N; i++) { const x = sample2x(); mean += x / N; bins[Math.min(19, Math.floor(x * 20))]++; }
log('sample mean = ' + mean.toFixed(4) + '   (expected value of p(x) = 2x is 2/3 = 0.6667)');

const hist = [];
bins.forEach((c, k) => { const d = c / N * 20; hist.push([k / 20, d], [(k + 1) / 20, d]); });
chart({ lines: [{ points: hist, label: 'histogram' }, { points: [[0, 0], [1, 2]], label: 'p(x) = 2x', dash: true }], xlabel: 'x', ylabel: 'density', ymin: 0, ymax: 2.2 });

// the same integral, two ways: spread of single-sample estimates
let su = 0, su2 = 0, si = 0, si2 = 0;
for (let i = 0; i < N; i++) {
  const u = random(); const a = u * u; su += a; su2 += a * a;
  const x = sample2x(); const b = (x * x) / (2 * x); si += b; si2 += b * b;
}
log('uniform:    estimate ' + (su / N).toFixed(4) + ', σ of one sample ' + Math.sqrt(su2 / N - (su / N) ** 2).toFixed(4));
log('importance: estimate ' + (si / N).toFixed(4) + ', σ of one sample ' + Math.sqrt(si2 / N - (si / N) ** 2).toFixed(4));`,
      solution: `function sample2x() {
  // CDF: P(x) = ∫₀ˣ 2t dt = x². Solve x² = u.
  return Math.sqrt(random());
}

const N = 100000, bins = new Array(20).fill(0);
let mean = 0;
for (let i = 0; i < N; i++) { const x = sample2x(); mean += x / N; bins[Math.min(19, Math.floor(x * 20))]++; }
log('sample mean = ' + mean.toFixed(4) + '   (expected value of p(x) = 2x is 2/3 = 0.6667)');

const hist = [];
bins.forEach((c, k) => { const d = c / N * 20; hist.push([k / 20, d], [(k + 1) / 20, d]); });
chart({ lines: [{ points: hist, label: 'histogram' }, { points: [[0, 0], [1, 2]], label: 'p(x) = 2x', dash: true }], xlabel: 'x', ylabel: 'density', ymin: 0, ymax: 2.2 });

// the same integral, two ways: spread of single-sample estimates
let su = 0, su2 = 0, si = 0, si2 = 0;
for (let i = 0; i < N; i++) {
  const u = random(); const a = u * u; su += a; su2 += a * a;
  const x = sample2x(); const b = (x * x) / (2 * x); si += b; si2 += b * b;
}
log('uniform:    estimate ' + (su / N).toFixed(4) + ', σ of one sample ' + Math.sqrt(su2 / N - (su / N) ** 2).toFixed(4));
log('importance: estimate ' + (si / N).toFixed(4) + ', σ of one sample ' + Math.sqrt(si2 / N - (si / N) ** 2).toFixed(4));`,
      hints: ['The CDF of 2x is <code>P(x) = x²</code> (the area of a triangle with base x and height 2x).', 'Solve <code>x² = u</code>: <code>return Math.sqrt(random());</code>'],
      check: `const S = []; for (let i = 0; i < 100000; i++) S.push(sample2x());
expect(S.every(x => x >= 0 && x <= 1), 'All samples are in [0, 1]');
const m = S.reduce((a, b) => a + b, 0) / S.length;
expect(near(m, 2 / 3, 0.006), 'The sample mean is about 2/3 = ∫ x · 2x dx (got ' + m.toFixed(4) + ')');
const below = S.filter(x => x < 0.5).length / S.length;
expect(near(below, 0.25, 0.01), 'P(X < 0.5) = 0.5² = 0.25: a quarter of the samples are below 0.5 (got ' + below.toFixed(3) + ')');
const top = S.filter(x => x > 0.9).length / S.length;
expect(near(top, 1 - 0.81, 0.01), 'P(X > 0.9) = 1 − 0.9² = 0.19 (got ' + top.toFixed(3) + ')');`,
    },
    { type: 'quiz', q: 'You sample x with density p(x) = 3x² on [0, 1]. Which line generates such samples from u = random()?', options: [
      { text: 'x = 3 · u²', why: 'That is the pdf formula applied to u, and it even gives values up to 3, outside [0, 1].' },
      { text: 'x = u³', why: 'u³ pushes samples toward 0, where p(x) = 3x² is small. That is the opposite of what we want.' },
      'x = ∛u (cube root)',
      { text: 'x = u / 3', why: 'This is uniform on [0, 1/3], unrelated to 3x².' },
    ], answer: 2, explain: 'The CDF is ∫₀ˣ 3t² dt = x³. Setting x³ = u gives x = u^(1/3). Roots pull small u up toward 1, matching a density that grows with x.' },

    { type: 'h', text: 'Random directions on a hemisphere' },
    { type: 'text', html: `<p>A path tracer needs random <b>directions</b>, not numbers. "Uniform on the hemisphere" means equal probability per steradian: the pdf with respect to solid angle is constant, and since the hemisphere has 2π sr, it is <code>p(ω) = 1/(2π)</code>. How do we turn two uniform numbers into such a direction? The tempting answer (θ uniform in [0, π/2], φ uniform in [0, 2π]) is wrong, and the steps show why.</p>` },
    { type: 'steps', title: 'Deriving a uniform hemisphere sampler', items: [
      { title: 'Target', html: `<p>We want <code>p(ω) = 1 / (2π)</code> per steradian, for every direction with polar angle θ ≤ π/2 from the normal (the z axis).</p>` },
      { title: 'Change of variables', html: `<p>We will generate the two angles θ and φ. A tiny rectangle <code>dθ × dφ</code> covers solid angle <code>dω = sin θ dθ dφ</code> (lesson 9). The probability of landing in it must be the same however we describe it, so <code>p(θ, φ) dθ dφ = p(ω) dω</code>, which gives</p><pre>p(θ, φ) = sin θ / (2π)</pre><p>Not constant in θ: there is more sphere near the horizon (sin θ large) than at the pole. Uniform θ would crowd directions near the pole.</p>` },
      { title: 'Split into two 1D problems', html: `<p>The density factors into a φ part and a θ part: <code>p(φ) = 1/(2π)</code> (uniform azimuth) and <code>p(θ) = sin θ</code> on [0, π/2] (check: ∫₀^π/2 sin θ dθ = 1).</p>` },
      { title: 'Invert the CDF of θ', html: `<pre>P(θ) = ∫₀^θ sin t dt = 1 − cos θ = u₁   ⇒   cos θ = 1 − u₁</pre><p>And because <code>1 − u₁</code> is uniform too, simply <code>cos θ = u₁</code>. The height z = cos θ of a uniform hemisphere direction is uniform in [0, 1]. This is Archimedes' hat-box theorem: slices of a sphere of equal height have equal area.</p>` },
      { title: 'Build the vector', html: `<pre>z = u₁
r = √(1 − z²)          (= sin θ)
φ = 2π · u₂
ω = (r cos φ, r sin φ, z)</pre><p>That is a unit vector around +z with pdf 1/(2π). Lesson 12 shows how to rotate it to any normal.</p>` },
    ] },
    { type: 'code', id: 'hemisphere', title: 'Uniform hemisphere directions, and ∫ cos θ dω by Monte Carlo', canvas: [360, 180],
      task: `<p>Write <code>sampleUniformHemisphere()</code> returning a unit vector <code>[x, y, z]</code> with <code>z ≥ 0</code>, uniform over the hemisphere around +z (use the steps above).</p>
<p>Then write <code>estimateCosIntegral(N)</code>: the Monte Carlo estimate of <code>∫ cos θ dω</code> over the hemisphere. With pdf <code>1/(2π)</code>, each sample contributes <code>cos θ / (1/(2π)) = 2π · z</code>. The answer should approach π, the number from lesson 9.</p>
<p>The picture shows 1500 of your directions from the side (left) and from above (right).</p>`,
      starter: `function sampleUniformHemisphere() {
  // TODO: z = cos(theta) is uniform in [0, 1]; phi is uniform in [0, 2π]
  return [0, 0, 1];
}

function estimateCosIntegral(N) {
  // TODO: average of cos(theta) / pdf
  return 0;
}

for (const N of [10, 100, 1000, 10000, 100000]) log('N = ' + N + ':  ∫ cos θ dω ≈ ' + estimateCosIntegral(N).toFixed(4) + '   (π = 3.1416)');

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  const R = h * 0.42;
  ctx.strokeStyle = '#444'; ctx.beginPath(); ctx.arc(w * 0.25, h * 0.85, R * 1.6, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(w * 0.75, h * 0.5, R, 0, 2 * Math.PI); ctx.stroke();
  for (let i = 0; i < 1500; i++) {
    const d = sampleUniformHemisphere();
    ctx.fillStyle = 'rgba(255,122,69,0.7)';
    ctx.fillRect(w * 0.25 + d[0] * R * 1.6 - 1, h * 0.85 - d[2] * R * 1.6 - 1, 2, 2);
    ctx.fillStyle = 'rgba(125,151,255,0.7)';
    ctx.fillRect(w * 0.75 + d[0] * R - 1, h * 0.5 - d[1] * R - 1, 2, 2);
  }
});`,
      solution: `function sampleUniformHemisphere() {
  const z = random();                       // cos(theta), uniform in [0, 1]
  const r = Math.sqrt(Math.max(0, 1 - z * z)); // sin(theta)
  const phi = 2 * PI * random();
  return [r * Math.cos(phi), r * Math.sin(phi), z];
}

function estimateCosIntegral(N) {
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const d = sampleUniformHemisphere();
    sum += d[2] / (1 / (2 * PI));  // f / pdf
  }
  return sum / N;
}

for (const N of [10, 100, 1000, 10000, 100000]) log('N = ' + N + ':  ∫ cos θ dω ≈ ' + estimateCosIntegral(N).toFixed(4) + '   (π = 3.1416)');

draw((ctx, w, h) => {
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
  const R = h * 0.42;
  ctx.strokeStyle = '#444'; ctx.beginPath(); ctx.arc(w * 0.25, h * 0.85, R * 1.6, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(w * 0.75, h * 0.5, R, 0, 2 * Math.PI); ctx.stroke();
  for (let i = 0; i < 1500; i++) {
    const d = sampleUniformHemisphere();
    ctx.fillStyle = 'rgba(255,122,69,0.7)';
    ctx.fillRect(w * 0.25 + d[0] * R * 1.6 - 1, h * 0.85 - d[2] * R * 1.6 - 1, 2, 2);
    ctx.fillStyle = 'rgba(125,151,255,0.7)';
    ctx.fillRect(w * 0.75 + d[0] * R - 1, h * 0.5 - d[1] * R - 1, 2, 2);
  }
});`,
      hints: [
        '<code>const z = random(); const r = Math.sqrt(1 - z * z); const phi = 2 * PI * random();</code> then return <code>[r * Math.cos(phi), r * Math.sin(phi), z]</code>.',
        'The estimator: average <code>d[2] * 2 * PI</code> over N samples (z is cos θ, and dividing by the pdf 1/(2π) multiplies by 2π).',
      ],
      check: `const S = []; for (let i = 0; i < 50000; i++) S.push(sampleUniformHemisphere());
expect(S.every(d => Math.abs(length(d) - 1) < 1e-6), 'Every direction has length 1');
expect(S.every(d => d[2] >= 0), 'Every direction is in the upper hemisphere (z ≥ 0)');
const mz = S.reduce((a, d) => a + d[2], 0) / S.length;
expect(near(mz, 0.5, 0.01), 'The average height z (= cos θ) is 1/2 for uniform directions (got ' + mz.toFixed(3) + ')');
const hi = S.filter(d => d[2] > 0.5).length / S.length;
expect(near(hi, 0.5, 0.01), 'Half the directions are within 60° of the pole (z > 0.5). Uniform θ would give 2/3: got ' + hi.toFixed(3));
const mx = S.reduce((a, d) => a + d[0], 0) / S.length, my = S.reduce((a, d) => a + d[1], 0) / S.length;
expect(Math.abs(mx) < 0.01 && Math.abs(my) < 0.01, 'No preferred azimuth: average x and y are about 0');
expect(near(estimateCosIntegral(200000), PI, 0.02), '∫ cos θ dω ≈ π');`,
    },
    { type: 'callout', kind: 'warn', title: 'The most common sampling bug', html: `<p><code>θ = (π/2) · random()</code> looks uniform but is not: it puts as many directions in the tiny cap near the pole as in the huge band near the horizon. Your renders would be subtly too bright or too dark, never noisy-looking, so the bug hides for months. Always test a sampler statistically (mean of z, fraction above a height) the way the check above does.</p>` },

    { type: 'h', text: 'Importance sampling: aim your samples' },
    { type: 'text', html: `<p>The estimator <code>f(x)/p(x)</code> works with any pdf that is positive where f is non-zero. Its average is always right. But its <b>variance</b> depends on p. If p looks like f, then f/p is nearly the same number for every sample, and the noise collapses. In the extreme, <code>p = f / ∫f</code> gives <code>f/p = ∫f</code> exactly, for every sample: zero variance from a single sample. (We can't do that in general, because it requires knowing ∫f, the answer.) If p is small where f is large, a rare sample gets divided by a tiny p and explodes: the noise gets worse than uniform.</p>` },
    { type: 'math', formula: `Var[f(X)/p(X)] = ∫ f(x)² / p(x) dx − (∫ f(x) dx)²        ideal:  <span class="hl">p(x) ∝ f(x)</span>  ⇒  Var = 0`, legend: [
      ['f(X)/p(X)', 'one importance-sampled estimate'],
      ['∫ f²/p dx', 'large when p is small where f is large: those samples are rare but enormous'],
      ['p ∝ f', 'the density has the same shape as the integrand; every sample returns exactly ∫ f'],
    ], caption: '[[importance sampling|Importance sampling]]: same mean, different variance. Path tracers live or die by it.' },
    { type: 'widget', title: 'Uniform versus importance sampling for a peaked function', caption: 'The orange curve is f (a sharp bump at 0.7 on a small floor). The blue curve is the pdf p: a mix of uniform and a tent around a center you choose. Dots are 60 samples; their height is the estimate f/p each one gives. With p matched to the bump, all dots sit near the true integral (dashed). Move the tent away from the bump and watch the variance blow up.',
      setup(el, api) {
        const st = { m: 0.8, c: 0.7, h: 0.15, samples: [] };
        const f = x => Math.exp(-0.5 * ((x - 0.7) / 0.04) ** 2) + 0.05;
        let truth = 0; for (let i = 0; i < 20000; i++) truth += f((i + 0.5) / 20000) / 20000;
        const tent = x => { const d = Math.abs(x - st.c); return d < st.h ? (1 - d / st.h) / st.h : 0; };
        const p = x => (1 - st.m) + st.m * tent(x);
        const sample = () => { let x; if (mcRand() < st.m) { x = st.c + st.h * (mcRand() + mcRand() - 1); } else x = mcRand(); return x; };
        const stats = () => {
          let s = 0, s2 = 0; const M = 20000;
          for (let i = 0; i < M; i++) { const x = sample(); const v = (x >= 0 && x <= 1) ? f(x) / p(x) : 0; s += v; s2 += v * v; }
          const mean = s / M; return { mean, sd: Math.sqrt(Math.max(0, s2 / M - mean * mean)) };
        };
        let sdU = 0; { let s = 0, s2 = 0; for (let i = 0; i < 20000; i++) { const v = f(mcRand()); s += v; s2 += v * v; } sdU = Math.sqrt(s2 / 20000 - (s / 20000) ** 2); }
        const fig = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ink = api.css('--ink'), ok = api.css('--ok');
          const x0 = 36, x1 = W - 12, y0 = 14, y1 = H - 26;
          const ymax = 1.3;
          const X = x => x0 + x * (x1 - x0), Y = v => y1 - Math.min(v, ymax * 1.4) / ymax * (y1 - y0) * 0.95;
          api.line(g, [x0, y1], [x1, y1], line, 1); api.line(g, [x0, y0], [x0, y1], line, 1);
          const curve = (fn, col, sc) => { g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); for (let k = 0; k <= 400; k++) { const x = k / 400, y = Math.max(y0, Y(fn(x) * sc)); k ? g.lineTo(X(x), y) : g.moveTo(X(x), y); } g.stroke(); };
          curve(f, ray, 1);
          let pm = 0; for (let k = 0; k <= 400; k++) pm = Math.max(pm, p(k / 400));
          curve(p, nrm, 1 / Math.max(pm, 1));
          api.line(g, [x0, Y(truth)], [x1, Y(truth)], ink, 1.2, [5, 4]);
          api.text(g, '∫f = ' + truth.toFixed(4), x1, Y(truth) - 9, ink, 'right', 11);
          st.samples.forEach(([x, v]) => { const y = Math.max(y0, Y(v)); api.circle(g, [X(x), y], 3, null, ok); });
          api.text(g, 'f (orange), p scaled to fit (blue), estimates f/p (green dots)', x0 + 4, y0 + 2, mute, 'left', 11);
        }, { height: MC_H });
        const c = api.controls(el);
        const re = () => { st.samples = []; for (let i = 0; i < 60; i++) { const x = sample(); if (x >= 0 && x <= 1) st.samples.push([x, f(x) / p(x)]); } upd(); };
        c.slider({ label: 'Mix m (0 = uniform)', min: 0, max: 0.98, step: 0.02, value: st.m, onInput: v => { st.m = v; re(); } });
        c.slider({ label: 'Tent centre', min: 0.2, max: 0.8, step: 0.01, value: st.c, onInput: v => { st.c = v; re(); } });
        c.slider({ label: 'Tent half-width', min: 0.04, max: 0.2, step: 0.01, value: st.h, onInput: v => { st.h = v; re(); } });
        c.button({ label: 'New samples', primary: true, onClick: re });
        const ro = api.readout(el);
        function upd() {
          const s = stats();
          const est = st.samples.reduce((a, q) => a + q[1], 0) / Math.max(1, st.samples.length);
          ro.innerHTML = `this batch of ${st.samples.length}: estimate <b>${est.toFixed(4)}</b> (true ${truth.toFixed(4)}) · σ of one sample: <b>${s.sd.toFixed(3)}</b> vs uniform ${sdU.toFixed(3)} · ` +
            (s.sd < sdU ? `same accuracy with <b>${(sdU * sdU / Math.max(1e-9, s.sd * s.sd)).toFixed(1)}×</b> fewer samples` : `<b style="color:var(--bad)">${(s.sd * s.sd / (sdU * sdU)).toFixed(1)}× worse</b> than uniform`);
          fig.redraw();
        }
        re();
      } },
    { type: 'quiz', q: 'You importance-sample with a pdf p, but forget to divide by p(xᵢ) and just average f(xᵢ). What happens?', options: [
      { text: 'Only the noise changes; the average is still right', why: 'Without the division, the average converges to ∫ f · p, not ∫ f.' },
      'The estimate converges to the wrong value: regions sampled more often get counted too much (bias)',
      { text: 'Nothing, if p is a valid pdf', why: 'Validity of p is not enough; the 1/p factor is what cancels the uneven sampling.' },
      { text: 'The estimate becomes zero', why: 'It stays positive; it just converges to E[f(X)] = ∫ f p, a different number.' },
    ], answer: 1, explain: 'E[f(X)] with X ~ p is ∫ f(x) p(x) dx. Dividing by p turns it back into ∫ f. This is the most common bug in path tracers: a cosine-weighted direction used without its pdf makes everything too bright or too dark, no matter how many samples.' },
    { type: 'callout', kind: 'intuition', title: 'What this means for light', html: `<p>At a matte surface, the integrand is <code>(albedo/π) · Li · cos θ</code>. We usually do not know Li in advance, but we know the cos θ: directions near the normal matter more than grazing ones. Lesson 12 samples directions with density proportional to cos θ, and the noise drops for free. Lesson 14 aims samples at the lights, which is importance sampling for the Li part.</p>` },

    { type: 'recap', items: [
      'A [[random variable]] has an [[expected value]] (its long-run average) and a [[variance]] (its spread); σ is the square root of the variance.',
      'The average of N independent samples has the same mean and σ/√N spread: the [[law of large numbers]], with its 1/√N speed.',
      '[[monte carlo|Monte Carlo]]: ∫ f ≈ (1/N) Σ f(xᵢ)/p(xᵢ). It is [[unbiased]] for any pdf that covers f, and its error ignores the number of dimensions.',
      'A [[pdf]] is a density (probability per unit), the [[cdf]] its running integral. Sample any pdf with x = P⁻¹(u).',
      'Uniform hemisphere directions: z = cos θ uniform in [0, 1], φ uniform in [0, 2π], pdf 1/(2π) per steradian.',
      '[[importance sampling|Importance sampling]] with p shaped like f keeps the mean and cuts the variance; a bad p makes it worse.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> you have everything to solve the rendering equation. Lesson 11 writes it down term by term, turns it into a one-sample Monte Carlo estimator per bounce, and makes your ray tracer a path tracer: soft sky light, colour bleeding and, yes, noise that falls like 1/√N.</p>` },
  ],
});
}
