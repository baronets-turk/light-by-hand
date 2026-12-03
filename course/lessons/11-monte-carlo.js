{
Course.glossary({
  'random variable': 'A number whose value is decided by chance, like the result of a die roll or the brightness of one random light path. It has a distribution: which values are possible and how likely each is.',
  'expected value': 'The long-run average of a random variable: what you get if you average infinitely many samples. Written E[X] or μ (mu). A die has expected value 3.5.',
  'variance': 'How spread out a random variable is: the expected squared distance from its mean, Var[X] = E[(X − μ)²]. In rendering, variance is noise.',
  'standard deviation': 'The square root of the variance, σ (sigma). It has the same units as the variable and measures the typical size of a deviation from the mean.',
  'law of large numbers': 'The average of N independent samples of a random variable approaches its expected value as N grows. It is why Monte Carlo methods work.',
  'monte carlo': 'Computing a number (usually an integral) by averaging random samples. Named after the casino in Monaco. Error falls like 1/√N, regardless of how many dimensions the integral has.',
  'pdf': 'Probability density function p(x): how densely the probability of a continuous random variable is packed around x. Probabilities are areas under it: Prob(a < X < b) = ∫ₐᵇ p(x) dx. The total area under it is 1, and its height can be larger than 1.',
  'cdf': 'Cumulative distribution function P(x): the probability that the random variable is at most x. It grows from 0 to 1, and its slope is the pdf.',
  'inverse transform sampling': 'Turning a uniform random number u into a sample with a desired pdf by solving P(x) = u for x, where P is the CDF. Also called the inverse CDF method.',
  'importance sampling': 'Monte Carlo with a non-uniform pdf that puts more samples where the function being integrated is large, dividing each sample by its pdf so the average stays correct. Lowers the variance when p looks like f.',
  'unbiased': 'An estimator is unbiased when its expected value equals the true answer exactly. Its error is pure noise that averages away with more samples.',
});

const MC_H = 280;
const mcRand = Math.random;

Course.lesson({
  id: 'monte-carlo',
  num: 11,
  part: 'The physics of light',
  title: 'Monte Carlo: integrals by rolling dice',
  minutes: 75,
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
    { type: 'text', html: `<p>Lesson 10 ended with a problem. The light at a pixel is an integral over all directions at the first hit point, and each of those directions needs an integral at the next hit point, and so on. A direction takes two numbers (θ and φ), so one bounce is a 2D integral, two bounces 4D, ten bounces 20D. A grid with just 10 points per dimension would need 10²⁰ evaluations for one pixel.</p>
<p>The way out sounds like a joke: <b>pick random points, and average</b>. The error of that average shrinks like <code>1/√N</code> whether the integral has 1 dimension or 1000. It is slow, but it never explodes. To use it correctly you need a little probability, and this lesson builds it from nothing.</p>` },
    { type: 'callout', kind: 'history', title: 'Solitaire, a bomb, and a casino', html: `<p>In 1946 the mathematician Stanisław Ulam was recovering from an illness and playing solitaire. He wondered about the chance of winning a game, failed to compute it with combinatorics, and realized it would be easier to just play a hundred games and count. Back at Los Alamos he and John von Neumann used the same idea on the ENIAC computer to simulate neutrons moving through material: follow random particles, average what happens. Nicholas Metropolis named the method after the Monte Carlo casino, where Ulam's uncle liked to gamble.</p><p>The idea is older: in 1777 Georges-Louis Leclerc, Comte de Buffon, showed that dropping needles on a floor of parallel boards estimates π. Kajiya's path tracer (1986) is the same method as Ulam's neutrons, with photons.</p>` },

    { type: 'h', text: 'Random variables and expected value' },
    { type: 'text', html: `<p>A <b>[[random variable]]</b> is a number decided by chance. Roll a die: the result is 1, 2, 3, 4, 5 or 6, each with probability 1/6. A <b>probability</b> is the share of tries in which something happens in the long run, from 0 (never) to 1 (always): a given face comes up in about one roll out of six. You cannot predict one roll. But roll many times and average the results, and something predictable appears. Try it.</p>` },
    { type: 'widget', title: 'Roll dice until the average settles', caption: 'Roll and watch two things: the bars (how often each face came up) approach the orange ticks (the true probabilities), and the running average on the right settles on one number. Switch to "sum of two dice" for a distribution that is not flat.',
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
            const mu = p.reduce((a, pk, k) => a + k * pk, 0), span = st.mode === 1 ? 2.5 : 5;
            const Y = v => gy0 + (1 - (v - (mu - span)) / (2 * span)) * (gy1 - gy0);
            api.line(g, [gx0, gy1], [gx1, gy1], line, 1); api.line(g, [gx0, gy0], [gx0, gy1], line, 1);
            api.line(g, [gx0, Y(mu)], [gx1, Y(mu)], ink, 1.5, [5, 4]);
            api.text(g, 'long-run average ' + +mu.toFixed(2), gx1, Y(mu) - 10, ink, 'right', 12);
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
          const n = st.path.length, m = n ? st.sum / n : 0;
          const p = probs(), mu = p.reduce((a, pk, k) => a + k * pk, 0);
          const terms = p.map((pk, k) => pk ? k : null).filter(k => k !== null);
          ro.innerHTML = `rolls: <b>${n}</b> · average so far <b>${n ? m.toFixed(3) : '–'}</b> · it settles at <b>${mu.toFixed(2)}</b>` + (st.mode === 1 ? ` = (${terms.join(' + ')}) / ${terms.length}` : ' = Σ value × probability over the 11 possible sums');
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<p>For one die the average settles at 3.5, a value the die can never show. That long-run average is called the <b>[[expected value]]</b> (or mean), written <code>E[X]</code> or <code>μ</code> (mu). You can compute it without rolling: every face appears 1/6 of the time, so add each value times its probability.</p>` },
    { type: 'math', formula: `E[X] = Σ xₖ · P(X = xₖ)          die:  1·⅙ + 2·⅙ + 3·⅙ + 4·⅙ + 5·⅙ + 6·⅙ = <span class="hl">3.5</span>`, legend: [
      ['X', 'the random variable: here, the number a die shows'],
      ['xₖ', 'each possible value (1, 2, … 6)'],
      ['P(X = xₖ)', 'the probability of that value (1/6 each; all probabilities add up to 1)'],
      ['Σ', '"add up over all k"'],
      ['E[X], μ', 'the [[expected value]]: the long-run average. E with square brackets is "expected value of"; it has nothing to do with the irradiance E of lesson 10.'],
    ] },
    { type: 'h', text: 'How much does it scatter?' },
    { type: 'text', html: `<p>The mean is not the whole story. A die with faces 3, 3, 3, 4, 4, 4 also averages 3.5, but every roll lands close to 3.5. A die with 1, 1, 1, 6, 6, 6 averages 3.5 too, and every roll is far from it. For a renderer this matters: the scatter of single samples is what you see as noise. Drag the faces and watch how far each one sits from the average.</p>` },
    { type: 'widget', title: 'Same average, different spread', caption: 'Six faces of a die. Drag a dot up or down to change the number printed on that face, or pick a preset. The dashed line is the average. Under each face: its distance from the average, squared.',
      setup(el, api) {
        const presets = { fair: [1, 2, 3, 4, 5, 6], lazy: [3, 3, 3, 4, 4, 4], wild: [1, 1, 1, 6, 6, 6], lopsided: [1, 1, 1, 1, 1, 6] };
        const st = { faces: presets.fair.slice() };
        let ro = null;
        const stats = () => {
          const m = st.faces.reduce((a, b) => a + b, 0) / st.faces.length;
          const sq = st.faces.map(v => (v - m) ** 2);
          const vr = sq.reduce((a, b) => a + b, 0) / sq.length;
          return { m, sq, vr, sd: Math.sqrt(vr) };
        };
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
          const L = 40, R = W - 12, T = 16, B = H - 44;
          const cw = (R - L) / 6;
          const Y = v => B - (v - 0.5) / 6 * (B - T);
          fig.map = { L, cw, Y, T, B };
          for (let v = 1; v <= 6; v++) { api.line(g, [L, Y(v)], [R, Y(v)], line, 1); api.text(g, String(v), L - 10, Y(v), mute, 'right', 11); }
          const s = stats();
          api.line(g, [L, Y(s.m)], [R, Y(s.m)], ink, 1.5, [5, 4]);
          api.text(g, 'average ' + s.m.toFixed(2), R, Y(s.m) - 10, ink, 'right', 12, 600);
          st.faces.forEach((v, i) => {
            const cx = L + (i + 0.5) * cw;
            api.line(g, [cx, Y(s.m)], [cx, Y(v)], ray, 3);
            api.knob(g, [cx, Y(v)], nrm);
            api.text(g, 'face ' + (i + 1), cx, B + 16, mute, 'center', 11);
            api.text(g, 'd² = ' + s.sq[i].toFixed(2), cx, B + 32, ray, 'center', 11, 600);
          });
          if (ro) ro.innerHTML = `faces ${st.faces.join(', ')} → average = (${st.faces.join(' + ')}) / 6 = <b>${s.m.toFixed(3)}</b><br>squared distances d² = ${s.sq.map(q => q.toFixed(2)).join(', ')} → their average = <b>${s.vr.toFixed(3)}</b> → its square root = <b>${s.sd.toFixed(3)}</b>`;
        }, { height: 280 });
        ro = api.readout(el);
        api.drag(f, () => { const m = f.map; if (!m) return []; return st.faces.map((v, i) => ({ x: m.L + (i + 0.5) * m.cw, y: m.Y(v), set(x, y) { st.faces[i] = Math.max(1, Math.min(6, Math.round(0.5 + (m.B - y) / (m.B - m.T) * 6))); } })); });
        const c = api.controls(el);
        c.select({ label: 'Preset', options: [['fair', 'fair die 1…6'], ['lazy', '3, 3, 3, 4, 4, 4'], ['wild', '1, 1, 1, 6, 6, 6'], ['lopsided', '1, 1, 1, 1, 1, 6']], value: 'fair', onChange: v => { st.faces = presets[v].slice(); f.redraw(); } });
      } },
    { type: 'callout', kind: 'try', html: '<p>Compare the presets "3, 3, 3, 4, 4, 4" and "1, 1, 1, 6, 6, 6": same average, very different numbers in the last line of the readout. Then drag one face of the fair die to 6 and watch the average move and every d² change.</p>' },
    { type: 'text', html: `<p>The average of the squared distances is the <b>[[variance]]</b>. Squaring makes every distance positive and punishes big misses more than small ones. Its square root, the <b>[[standard deviation]]</b> σ (sigma), brings the number back to the units of the die: "a typical roll lands about σ away from the mean". For the fair die you just read them off: 2.917 and 1.708.</p>` },
    { type: 'math', formula: `Var[X] = E[(X − μ)²]          die:  (6.25 + 2.25 + 0.25 + 0.25 + 2.25 + 6.25) / 6 ≈ <span class="hb">2.917</span>
σ = √Var[X]                    die:  √2.917 ≈ <span class="hb">1.708</span>`, legend: [
      ['X − μ', 'how far one outcome is from the mean (the orange bars)'],
      ['E[(X − μ)²]', 'the average of the squared distances (the d² row), weighted by probability'],
      ['Var[X]', '[[variance]]: big variance = wildly scattered results'],
      ['σ', '[[standard deviation]]: square root of the variance, in the same units as X'],
    ], caption: 'The two numbers that describe a random variable well enough for everything in this course: where it is centred (μ) and how much it scatters (σ).' },
    { type: 'h', text: 'Averages scatter less' },
    { type: 'text', html: `<p>Now the step that powers every renderer. Roll N dice and average them: call that one experiment. The result is again a random number, because a second experiment gives a slightly different average. How much do these averages scatter? Repeat the experiment many times and look.</p>` },
    { type: 'widget', title: 'Repeat the experiment 500 times', caption: 'One experiment = roll N dice and average them. The widget runs 500 experiments and draws a histogram of the 500 averages: each bar counts how many averages fell into that small range. Raise N and watch the histogram get narrower. The bracket marks ± one standard deviation of the 500 averages.',
      setup(el, api) {
        const faces = [1, 2, 3, 4, 5, 6], R = 500, Ns = [1, 2, 4, 8, 16, 32, 64, 128, 256];
        const mu = faces.reduce((a, b) => a + b, 0) / 6;
        const sd1 = Math.sqrt(faces.reduce((a, b) => a + (b - mu) ** 2, 0) / 6);
        const st = { k: 2, avgs: [] };
        let ro = null;
        const spread = () => { const m = st.avgs.reduce((a, b) => a + b, 0) / st.avgs.length; return Math.sqrt(st.avgs.reduce((a, b) => a + (b - m) ** 2, 0) / st.avgs.length); };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
          const L = 16, Rr = W - 16, T = 30, B = H - 28, bins = 50;
          const X = v => L + (v - 1) / 5 * (Rr - L);
          const counts = new Array(bins).fill(0);
          st.avgs.forEach(a => counts[Math.min(bins - 1, Math.floor((a - 1) / 5 * bins))]++);
          const cmax = Math.max(1, ...counts), bw = (Rr - L) / bins;
          g.fillStyle = nrm; g.globalAlpha = 0.7;
          counts.forEach((cnt, i) => { const h = cnt / cmax * (B - T); g.fillRect(L + i * bw + 0.5, B - h, Math.max(1, bw - 1), h); });
          g.globalAlpha = 1;
          api.line(g, [L, B], [Rr, B], line, 1);
          for (let v = 1; v <= 6; v++) api.text(g, String(v), X(v), B + 14, mute, 'center', 11);
          api.line(g, [X(mu), T - 6], [X(mu), B], ink, 1.5, [5, 4]);
          const s = spread();
          api.line(g, [X(mu - s), T - 12], [X(mu + s), T - 12], ray, 2.5);
          api.line(g, [X(mu - s), T - 18], [X(mu - s), T - 6], ray, 2);
          api.line(g, [X(mu + s), T - 18], [X(mu + s), T - 6], ray, 2);
          api.text(g, '± ' + s.toFixed(3), X(mu + s) + 6, T - 12, ray, 'left', 12, 700);
          if (ro) { const N = Ns[st.k]; ro.innerHTML = `N = <b>${N}</b> dice per experiment · ${R} experiments · spread of the averages (their σ) = <b>${s.toFixed(3)}</b><br>σ of one roll ÷ √N = ${sd1.toFixed(3)} ÷ √${N} = ${sd1.toFixed(3)} ÷ ${Math.sqrt(N).toFixed(2)} = <b>${(sd1 / Math.sqrt(N)).toFixed(3)}</b>`; }
        }, { height: 240 });
        ro = api.readout(el);
        const run = () => { const N = Ns[st.k]; st.avgs = []; for (let r = 0; r < R; r++) { let s = 0; for (let i = 0; i < N; i++) s += faces[Math.floor(Math.random() * 6)]; st.avgs.push(s / N); } f.redraw(); };
        const c = api.controls(el);
        c.slider({ label: 'Dice per experiment', min: 0, max: Ns.length - 1, step: 1, value: st.k, format: v => 'N = ' + Ns[v], onInput: v => { st.k = v; run(); } });
        c.button({ label: 'Run 500 again', primary: true, onClick: run });
        run();
      } },
    { type: 'callout', kind: 'try', html: '<p>Read the spread at N = 4, then at N = 16 (4× more dice), then at N = 64. Each time N grows 4×, the spread halves. Compare it with the second line of the readout.</p>' },
    { type: 'text', html: `<p>That is the rule: the average of N independent samples (independent: one roll does not influence the next) has the same mean as one sample, but its scatter is <code>σ / √N</code>. Independent errors partly cancel: some rolls land too high, some too low. Four times the samples halve the error; a hundred times the samples cut it tenfold. The fact that averages settle on the mean at all is the <b>[[law of large numbers]]</b>; <code>σ / √N</code> tells you how fast.</p>` },
    { type: 'math', formula: `X̄ = (X₁ + … + X_N) / N        E[X̄] = μ        σ(X̄) = <span class="hl">σ / √N</span>`, legend: [
      ['X̄', '"X bar": the average of N independent samples (one experiment)'],
      ['E[X̄] = μ', 'on average, the average is right: it is an [[unbiased]] estimate of μ'],
      ['σ / √N', 'the typical error of the average: 100 samples are 10× more precise than 1, and 10,000 samples only 100× more'],
    ], caption: 'Why noise in a path-traced image falls like 1/√(samples per pixel).' },
    { type: 'quiz', q: 'A pixel averaged over 64 samples has noise (standard deviation) 0.04. How many samples do you need to bring it down to 0.01?', options: [
      { text: '256', why: '4× the samples halves the noise: 0.04 → 0.02. You need another factor of 2.' },
      '1024',
      { text: '128', why: 'Doubling samples only divides the noise by √2 ≈ 1.41.' },
      { text: '16', why: 'Fewer samples means more noise, not less.' },
    ], answer: 1, explain: 'Noise falls like 1/√N. Dividing it by 4 needs 4² = 16× the samples: 64 × 16 = 1024.' },

    { type: 'h', text: 'Monte Carlo integration' },
    { type: 'text', html: `<p>In lesson 10 the sign ∫ meant "cut into thin pieces, multiply, add up", and the pieces were rings of sky. For a curve <code>f(x)</code> the pieces are thin vertical strips. A strip at position x has height <code>f(x)</code> and a tiny width, written <code>dx</code>, so its area is <code>f(x) · dx</code>. Adding up all strips from x = a to x = b gives <code>∫ₐᵇ f(x) dx</code>: <b>the area under the curve</b> between a and b.</p>
<p>With numbers: <code>f(x) = x²</code> from 0 to 1, cut into four strips of width 0.25, each as tall as the curve in its middle: (0.016 + 0.141 + 0.391 + 0.766) × 0.25 ≈ 0.328. Thinner strips settle on 1/3, the value of <code>∫₀¹ x² dx</code>.</p>
<p>Any area under a curve can be flattened into a rectangle of the same area: same width <code>b − a</code>, and a height equal to the <i>average height</i> of the curve (here: width 1, average height 1/3). An average is exactly what random samples are good at. Measure the curve at random spots, average the heights, multiply by the width.</p>` },
    { type: 'widget', title: 'Area as width × average height', caption: 'Each random point x measures the curve height f(x) (thin bar). The shaded rectangle has the width of the interval and the average of all measured heights. Its area is the estimate; watch it approach the true area under the curve.',
      setup(el, api) {
        const fns = {
          sq: { name: 'f(x) = x² on [0, 1]', a: 0, b: 1, f: x => x * x, truth: 1 / 3, ymax: 1 },
          sin: { name: 'f(x) = sin x on [0, π]', a: 0, b: Math.PI, f: x => Math.sin(x), truth: 2, ymax: 1 },
          bump: { name: 'a bump on [0, 2]', a: 0, b: 2, f: x => Math.exp(-(((x - 1.2) / 0.3) ** 2)), truth: 0, ymax: 1 },
        };
        let tb = 0; { const F = fns.bump, M = 20000; for (let i = 0; i < M; i++) tb += F.f(F.a + (i + 0.5) / M * (F.b - F.a)) * (F.b - F.a) / M; } fns.bump.truth = tb;
        const st = { key: 'sin', xs: [] };
        let ro = null;
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok');
          const F = fns[st.key];
          const L = 30, R = W - 14, T = 18, B = H - 26;
          const X = x => L + (x - F.a) / (F.b - F.a) * (R - L), Y = v => B - v / (F.ymax * 1.15) * (B - T);
          const n = st.xs.length, avg = n ? st.xs.reduce((s, x) => s + F.f(x), 0) / n : 0;
          if (n) { g.fillStyle = ok; g.globalAlpha = 0.18; g.fillRect(X(F.a), Y(avg), X(F.b) - X(F.a), B - Y(avg)); g.globalAlpha = 1; api.line(g, [X(F.a), Y(avg)], [X(F.b), Y(avg)], ok, 2); api.text(g, 'average height ' + avg.toFixed(3), R, Y(avg) - 10, ok, 'right', 12, 600); }
          g.fillStyle = ray; g.globalAlpha = 0.12; g.beginPath(); g.moveTo(X(F.a), B);
          for (let k = 0; k <= 200; k++) { const x = F.a + k / 200 * (F.b - F.a); g.lineTo(X(x), Y(F.f(x))); }
          g.lineTo(X(F.b), B); g.closePath(); g.fill(); g.globalAlpha = 1;
          g.strokeStyle = ray; g.lineWidth = 2.5; g.beginPath();
          for (let k = 0; k <= 200; k++) { const x = F.a + k / 200 * (F.b - F.a); k ? g.lineTo(X(x), Y(F.f(x))) : g.moveTo(X(x), Y(F.f(x))); }
          g.stroke();
          const show = st.xs.slice(-120);
          show.forEach((x, i) => { g.globalAlpha = i === show.length - 1 ? 1 : 0.35; api.line(g, [X(x), B], [X(x), Y(F.f(x))], nrm, i === show.length - 1 ? 2.5 : 1); });
          g.globalAlpha = 1;
          api.line(g, [L, B], [R, B], line, 1);
          api.text(g, F.a === 0 ? '0' : String(F.a), X(F.a), B + 14, mute, 'center', 11);
          api.text(g, st.key === 'sin' ? 'π' : String(F.b), X(F.b), B + 14, mute, 'center', 11);
          if (ro) {
            const w = F.b - F.a, last = st.xs[n - 1];
            ro.innerHTML = n
              ? `last point x = ${last.toFixed(3)}, height f(x) = ${F.f(last).toFixed(3)}<br>points: <b>${n}</b> · average height = <b>${avg.toFixed(4)}</b> · width b − a = ${w.toFixed(4)} · estimate = ${w.toFixed(4)} × ${avg.toFixed(4)} = <b>${(w * avg).toFixed(4)}</b> · true area <b>${F.truth.toFixed(4)}</b>`
              : 'Press "+1 point".';
          }
        }, { height: 260 });
        ro = api.readout(el);
        const add = k => { const F = fns[st.key]; for (let i = 0; i < k; i++) st.xs.push(F.a + Math.random() * (F.b - F.a)); f.redraw(); };
        const c = api.controls(el);
        c.button({ label: '+1 point', primary: true, onClick: () => add(1) });
        c.button({ label: '+10', onClick: () => add(10) });
        c.button({ label: '+1000', onClick: () => add(1000) });
        c.button({ label: 'Reset', onClick: () => { st.xs = []; f.redraw(); } });
        c.select({ label: 'Curve', options: Object.keys(fns).map(k => [k, fns[k].name]), value: st.key, onChange: v => { st.key = v; st.xs = []; f.redraw(); } });
      } },
    { type: 'text', html: `<p>That is the whole method. Written as a formula: pick N points <code>xᵢ</code> uniformly at random in [a, b] (uniformly: every spot between a and b is equally likely), average <code>f(xᵢ)</code>, multiply by the width. In code, <code>random()</code> returns a new uniform random number between 0 and 1 on every call, so <code>a + (b − a) * random()</code> is a uniform point in [a, b].</p>` },
    { type: 'math', formula: `∫ₐᵇ f(x) dx  ≈  <span class="hl">(b − a) · (1/N) Σᵢ f(xᵢ)</span>          xᵢ uniform in [a, b]`, legend: [
      ['∫ₐᵇ f(x) dx', 'the area under the curve f between x = a and x = b'],
      ['xᵢ', 'the i-th random point (the thin bars in the widget)'],
      ['N', 'number of points'],
      ['(1/N) Σᵢ f(xᵢ)', 'the average measured height (the green line)'],
      ['b − a', 'the width of the interval'],
    ], caption: 'The [[monte carlo|Monte Carlo]] estimator (an estimator is a recipe that turns random samples into a guess of a number). It is [[unbiased]]: the expected value of (b − a) · f(X), with X uniform, is exactly the area. Its error falls like σ/√N, as with the dice.' },
    { type: 'callout', kind: 'intuition', title: 'Estimating π with darts', html: `<p>The same idea in 2D. Throw darts uniformly at the square [0, 1] × [0, 1]. The quarter disc x² + y² ≤ 1 has area π/4. Let f(x, y) = 1 inside the disc and 0 outside: its average over the square is the fraction of darts inside, and the square's area is 1, so that fraction estimates π/4. Each dart is a coin flip with success probability π/4 ≈ 0.785.</p>` },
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
      slots: [
        { find: `    // TODO: one dart`, options: ['const x = random(), y = random();\nif (x * x + y * y <= 1) inside++;', 'const x = random(), y = random();\nif (x + y <= 1) inside++;', 'const x = random();\nif (x * x + x * x <= 1) inside++;', 'const x = random(), y = random();\nif (x * x + y * y <= 1) inside += 4;'] },
        { find: `  return 0;`, options: ['return 4 * inside / N;', 'return inside / N;', 'return 4 * N / inside;', 'return 4 * inside;'] },
      ],
      check: `const e = estimatePi(400000);
expect(Math.abs(e - PI) < 0.015, 'With 400,000 darts the estimate is within 0.015 of π (got ' + e.toFixed(4) + ')');
let s = 0, s2 = 0; const R = 200;
for (let i = 0; i < R; i++) { const v = estimatePi(100); s += v; s2 += v * v; }
const m = s / R, sd = Math.sqrt(s2 / R - m * m);
expect(Math.abs(m - PI) < 0.08, 'The average of many 100-dart estimates is close to π (unbiased): ' + m.toFixed(3));
expect(sd > 0.08 && sd < 0.25, 'A 100-dart estimate scatters with σ ≈ 4·√(0.785·0.215/100) ≈ 0.16 (measured ' + sd.toFixed(3) + '): it really is random');`,
    },
    { type: 'widget', title: 'Watch the error shrink like 1/√N', caption: 'Eight independent Monte Carlo runs estimate the same integral; each line is one run\'s running estimate as the number of samples grows (log scale). The dashed funnel is the truth ± 2σ/√N. The runs stay inside the funnel about 95% of the time, and the funnel narrows slowly: 100× the samples, 10× narrower.',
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
          ro.innerHTML = `N = <b>${st.n}</b> samples per run · typical error of the 8 runs (root of their mean squared error): <b>${rms.toExponential(2)}</b> · prediction σ/√N = ${(sig / Math.sqrt(st.n)).toExponential(2)} (σ of one sample = ${sig.toFixed(3)})`;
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
      slots: [
        { find: `  // TODO
  return 0;`, options: [
          'for (let i = 0; i < N; i++) {\n  sum += f(a + (b - a) * random());\n}\nreturn (b - a) * sum / N;',
          'for (let i = 0; i < N; i++) {\n  sum += f(a + (b - a) * random());\n}\nreturn sum / N;',
          'for (let i = 0; i < N; i++) {\n  sum += f(a + b * random());\n}\nreturn (b - a) * sum / N;',
          'for (let i = 0; i < N; i++) {\n  sum += f(a + (b - a) * random());\n}\nreturn sum / (N * (b - a));',
        ] },
      ],
      check: `expect(near(mcIntegrate(x => x * x, 0, 1, 200000), 1 / 3, 0.006), '∫₀¹ x² dx ≈ 1/3');
expect(near(mcIntegrate(Math.sin, 0, PI, 200000), 2, 0.02), '∫₀^π sin x dx ≈ 2');
expect(near(mcIntegrate(x => 1, 2, 5, 10), 3, 1e-9), 'A constant 1 on [2, 5] gives exactly the width, 3, with zero noise');
expect(near(mcIntegrate(x => x, -1, 1, 200000), 0, 0.015), 'f(x) = x on [−1, 1] integrates to about 0: the negative left half cancels the right half (works with negative a)');
let e10 = 0, e1000 = 0; for (let r = 0; r < 200; r++) { e10 += Math.abs(mcIntegrate(x => x * x, 0, 1, 10) - 1 / 3); e1000 += Math.abs(mcIntegrate(x => x * x, 0, 1, 1000) - 1 / 3); }
expect(e10 / e1000 > 6 && e10 / e1000 < 16, '100× more samples gives about 10× less error (measured ' + (e10 / e1000).toFixed(1) + '×)');`,
    },
    { type: 'callout', kind: 'nerd', title: 'Slope −1/2 versus slope −2', html: `<p>In lesson 10 the grid (midpoint rule) had error slope −2 on the same kind of plot. In one dimension Monte Carlo loses badly. But a grid's error in d dimensions with N points falls like N<sup>−2/d</sup>: for d = 4 (two bounces) that is already only N<sup>−1/2</sup>, the same as Monte Carlo, and for d = 20 it is N<sup>−0.1</sup>. Monte Carlo stays at N<sup>−1/2</sup> forever. That is the whole reason renderers are random.</p>` },

    { type: 'h', text: 'Probability densities' },
    { type: 'text', html: `<p>A die has six values, each with a probability. A random number in [0, 1] has infinitely many values, and the chance of hitting exactly 0.5 is zero. So we can't list probabilities per value. What we can do is throw many samples, sort them into bins and draw a histogram. The trick is how tall to make each bar.</p>
<p>Make the bar height <b>(share of samples in the bin) ÷ (bin width)</b>. Then the bar's <i>area</i> is the share of samples in it, the areas of all bars add up to 1, and the heights stop depending on how wide you made the bins. Try it.</p>` },
    { type: 'widget', title: 'From histogram to density', caption: 'Top: a histogram of random samples, each bar as tall as (share of samples in it) ÷ (bin width); the orange curve is the shape the bars approach. Bottom: the share of samples to the left of the marker, for every marker position. Drag the marker.',
      setup(el, api) {
        const shapes = {
          flat: { name: 'flat on [0, w]', p: (x, w) => (x >= 0 && x <= w ? 1 / w : 0), P: (x, w) => Math.max(0, Math.min(1, x / w)), draw: w => w * Math.random(), peak: w => [1 / w, '1/w'] },
          ramp: { name: 'ramp on [0, w]: more samples to the right', p: (x, w) => (x >= 0 && x <= w ? 2 * x / (w * w) : 0), P: (x, w) => Math.max(0, Math.min(1, (x / w) ** 2)), draw: w => w * Math.sqrt(Math.random()), peak: w => [2 / w, '2/w'] },
        };
        const XMAX = 2;
        const st = { key: 'flat', w: 0.5, bins: 10, xs: [], xq: 0.3 };
        let ro = null;
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok');
          const S = shapes[st.key];
          const L = 34, R = W - 14, T1 = 16, B1 = H * 0.56, T2 = B1 + 28, B2 = H - 22;
          const X = x => L + x / XMAX * (R - L);
          const pmax = Math.max(1, S.p(st.w, st.w), S.p(st.w * 0.999, st.w)) * 1.2;
          const Y1 = v => B1 - Math.min(v, pmax) / pmax * (B1 - T1), Y2 = v => B2 - v * (B2 - T2);
          fig.map = { X, L, R };
          const bw = st.w / st.bins, n = st.xs.length;
          const counts = new Array(st.bins).fill(0);
          st.xs.forEach(x => counts[Math.min(st.bins - 1, Math.floor(x / bw))]++);
          const xq = Math.min(st.xq, XMAX);
          if (n) {
            counts.forEach((cnt, i) => {
              const h = cnt / n / bw, x0 = i * bw;
              g.fillStyle = (x0 + bw) <= xq ? ok : nrm; g.globalAlpha = 0.6;
              g.fillRect(X(x0) + 0.5, Y1(h), Math.max(1, X(x0 + bw) - X(x0) - 1), B1 - Y1(h));
              g.globalAlpha = 1;
            });
          }
          g.strokeStyle = ray; g.lineWidth = 2.2; g.beginPath();
          for (let k = 0; k <= 300; k++) { const x = k / 300 * XMAX; const y = Y1(S.p(x, st.w)); k ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }
          g.stroke();
          api.line(g, [L, B1], [R, B1], line, 1); api.line(g, [L, T1], [L, B1], line, 1);
          api.line(g, [L, Y1(1)], [R, Y1(1)], mute, 1, [3, 4]);
          api.text(g, '1', L - 8, Y1(1), mute, 'right', 11);
          const [pk, pkName] = S.peak(st.w);
          if (Math.abs(pk - 1) > 0.05) {
            api.line(g, [L - 4, Y1(pk)], [L + 4, Y1(pk)], ray, 2);
            api.text(g, `${+pk.toFixed(2)} = ${pkName}`, L + 8, Y1(pk) - 9, ray, 'left', 11, 700);
          }
          api.text(g, 'height = share ÷ bin width', R, T1, mute, 'right', 11);
          api.line(g, [L, B2], [R, B2], line, 1); api.line(g, [L, T2], [L, B2], line, 1);
          api.text(g, '1', L - 8, Y2(1), mute, 'right', 11);
          api.text(g, '0', L - 8, Y2(0), mute, 'right', 11);
          g.strokeStyle = nrm; g.lineWidth = 2.2; g.beginPath();
          for (let k = 0; k <= 300; k++) { const x = k / 300 * XMAX; const y = Y2(S.P(x, st.w)); k ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }
          g.stroke();
          api.text(g, 'share of samples left of x', L + 6, T2 - 8, mute, 'left', 11);
          [0, 0.5, 1, 1.5, 2].forEach(v => api.text(g, String(v), X(v), B2 + 12, mute, 'center', 11));
          api.line(g, [X(xq), T1], [X(xq), B2], ok, 1.5, [4, 3]);
          api.knob(g, [X(xq), Y2(S.P(xq, st.w))], ok);
          fig.map.ky = Y2(S.P(xq, st.w));
          if (ro) {
            const tall = counts.indexOf(Math.max(...counts));
            const area = counts.reduce((a, c) => a + c / Math.max(1, n) / bw * bw, 0);
            const left = st.xs.filter(x => x <= xq).length;
            ro.innerHTML = n
              ? `samples: <b>${n}</b> · bin width = w ÷ bins = ${st.w} ÷ ${st.bins} = ${bw.toFixed(3)}<br>tallest bar: ${counts[tall]} samples = ${(counts[tall] / n).toFixed(3)} of all → height ${(counts[tall] / n).toFixed(3)} ÷ ${bw.toFixed(3)} = <b>${(counts[tall] / n / bw).toFixed(2)}</b> · total area of all bars = <b>${area.toFixed(3)}</b><br>left of x = ${xq.toFixed(2)}: ${left} samples = <b>${(left / n).toFixed(3)}</b> of all (the curve says ${S.P(xq, st.w).toFixed(3)})`
              : 'Press "Throw 2000".';
          }
        }, { height: 340 });
        ro = api.readout(el);
        api.drag(f, () => { const m = f.map; if (!m) return []; return [{ x: m.X(st.xq), y: m.ky, set(x) { st.xq = Math.max(0, Math.min(XMAX, (x - m.L) / (m.R - m.L) * XMAX)); } }]; }, { onEmpty: x => { const m = f.map; if (m) st.xq = Math.max(0, Math.min(XMAX, (x - m.L) / (m.R - m.L) * XMAX)); } });
        const c = api.controls(el);
        const throw2000 = () => { const S = shapes[st.key]; for (let i = 0; i < 2000; i++) st.xs.push(S.draw(st.w)); f.redraw(); };
        const restart = () => { st.xs = []; throw2000(); };
        c.select({ label: 'Shape', options: Object.keys(shapes).map(k => [k, shapes[k].name]), value: st.key, onChange: v => { st.key = v; restart(); } });
        c.slider({ label: 'Range w', min: 0.25, max: 2, step: 0.25, value: st.w, format: v => v.toFixed(2), onInput: v => { st.w = v; restart(); } });
        c.slider({ label: 'Bins', min: 4, max: 40, step: 1, value: st.bins, format: v => String(v), onInput: v => { st.bins = v; f.redraw(); } });
        c.button({ label: 'Throw 2000 more', primary: true, onClick: throw2000 });
        c.button({ label: 'Start over', onClick: restart });
        throw2000();
      } },
    { type: 'callout', kind: 'try', html: '<p>Flat shape, range w = 0.5: the bars stand at height 2, above the dotted line at 1, yet the total area is still 1. Change the number of bins: the heights stay put. Now drag the marker and watch the bottom curve: it climbs fastest where the bars are tallest.</p>' },
    { type: 'text', html: `<p>The curve the bars approach is the <b>[[pdf|probability density function]]</b> <code>p(x)</code>. It is "probability per unit of x", like irradiance is "power per unit of area" (lesson 10). It is not a probability, so it can be larger than 1 (you just saw 2), as long as the total area under it is 1. Probabilities are <i>areas</i> under it.</p>
<p>The bottom curve, the area to the left of x, is the <b>[[cdf]]</b> <code>P(x)</code>: the probability that a sample is at most x. It starts at 0, ends at 1, never decreases, and is steepest where the density is highest.</p>` },
    { type: 'math', formula: `Prob(a < X < b) = ∫ₐᵇ p(x) dx          ∫ p(x) dx = 1          p(x) ≥ 0

P(x) = ∫₋∞ˣ p(t) dt`, legend: [
      ['X', 'the random variable (one sample); a, b and x are fixed positions'],
      ['p(x)', 'the [[pdf]]: probability per unit length near x (the top curve)'],
      ['∫ₐᵇ p(x) dx', 'the area under p between a and b: the share of samples that land there'],
      ['∫ p(x) dx = 1', 'without limits: over the whole range. The total area is 1, because every sample lands somewhere.'],
      ['P(x)', 'the [[cdf]]: the area to the left of x (the bottom curve), that is Prob(X ≤ x). Its slope is p(x).'],
      ['∫₋∞ˣ p(t) dt', '"from the far left (−∞, minus infinity) up to x". The letter t only names the position of each strip, because x is already taken for the upper end.'],
    ], caption: 'For a random variable that can take any value in a range (a continuous one), probabilities are areas under the density.' },
    { type: 'callout', kind: 'nerd', title: 'Expected value with a density', html: `<p>For a die the mean was Σ value × probability. With a density the sum becomes an integral: <code>E[g(X)] = ∫ g(x) · p(x) dx</code>. With X uniform on [a, b] (so p = 1/(b − a)) and g = (b − a) · f, this gives <code>E[(b − a) f(X)] = ∫ f(x) dx</code>: the proof that the Monte Carlo estimator is unbiased.</p>` },

    { type: 'h', text: 'Sampling any distribution: the inverse CDF' },
    { type: 'text', html: `<p>Computers give you uniform random numbers <code>u</code> in [0, 1). How do you get samples whose density is, say, <code>p(x) = 2x</code> on [0, 1], with more samples near 1? Use the CDF backwards. Pick a uniform <code>u</code> on the CDF's vertical axis, go across until you hit the curve, and read off x below. Where the CDF is steep, a wide range of u lands on a narrow range of x, so samples pile up exactly where the density is high.</p>` },
    { type: 'widget', title: 'From uniform u to any density', caption: 'Drag u up and down the CDF axis (right). The horizontal line hits the CDF curve at x. Where the CDF is steep (high density), a whole range of u maps to a narrow range of x: samples pile up. Throw samples to see the histogram (left) match the pdf.',
      setup(el, api) {
        const dists = {
          lin: { name: 'p(x) = 2x', p: x => 2 * x, P: x => x * x, inv: u => Math.sqrt(u), xmax: 1, solve: u => `P(x) = x² = ${u.toFixed(3)} → x = √${u.toFixed(3)}` },
          cub: { name: 'p(x) = 3x²', p: x => 3 * x * x, P: x => x * x * x, inv: u => Math.cbrt(u), xmax: 1, solve: u => `P(x) = x³ = ${u.toFixed(3)} → x = ∛${u.toFixed(3)}` },
          tent: { name: 'tent, peak at 0.5', p: x => (x < 0.5 ? 4 * x : 4 * (1 - x)), P: x => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)), inv: u => (u < 0.5 ? Math.sqrt(u / 2) : 1 - Math.sqrt((1 - u) / 2)), xmax: 1, solve: u => u < 0.5 ? `P(x) = 2x² = ${u.toFixed(3)} → x = √(${u.toFixed(3)} / 2)` : `P(x) = 1 − 2(1 − x)² = ${u.toFixed(3)} → x = 1 − √((1 − ${u.toFixed(3)}) / 2)` },
          exp: { name: 'exponential, λ = 3', p: x => 3 * Math.exp(-3 * x), P: x => 1 - Math.exp(-3 * x), inv: u => -Math.log(1 - u) / 3, xmax: 1.5, solve: u => `P(x) = 1 − e^(−3x) = ${u.toFixed(3)} → x = −ln(1 − ${u.toFixed(3)}) / 3` },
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
          ro.innerHTML = `u = <b>${st.u.toFixed(3)}</b> · solve ${D.solve(st.u)} = <b>${x.toFixed(3)}</b> · density there p(x) = ${D.p(x).toFixed(3)} · samples thrown: ${st.n}`;
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<figure class="tfig" data-fig="cdf-triangle"><svg viewBox="17 22 200 164" role="img" aria-label="The line p(x) = 2x rising from 0 to 2 over [0, 1]; the area under it to the left of x is a shaded triangle with base x and height 2x.">
<path d="M40 160L136 160L136 88Z" fill="var(--ok)" fill-opacity=".18"/>
<path class="grid" d="M40 100H200M40 40H200M200 160V40"/>
<path d="M40 32V160H208" fill="none" stroke="var(--ink)" stroke-width="1.25"/>
<path d="M136 160V88" stroke="var(--ok)" stroke-width="2"/>
<path d="M40 160L200 40" stroke="var(--ray)" stroke-width="2"/>
<text x="40" y="176" text-anchor="middle">0</text>
<text class="strong" x="136" y="176" text-anchor="middle">x</text>
<text x="200" y="176" text-anchor="middle">1</text>
<text x="33" y="100" text-anchor="end" dominant-baseline="central">1</text>
<text x="33" y="40" text-anchor="end" dominant-baseline="central">2</text>
<text class="halo" x="142" y="124" dominant-baseline="central">2x</text>
<text class="halo strong" x="110" y="140" text-anchor="middle" dominant-baseline="central">x²</text>
<text x="156.8" y="66.4" text-anchor="end">p(x) = 2x</text>
</svg><figcaption>The density p(x) = 2x is the orange line. The share of samples below x is the green area under it: a triangle with base x and height 2x, so its area is ½ · x · 2x = x².</figcaption></figure>
<p>What you did by dragging has a name: <b>[[inverse transform sampling]]</b>. Going from u back to x means solving <code>P(x) = u</code> for x. For <code>p(x) = 2x</code>, the area to the left of x is a triangle with base x and height 2x <span class="nw">(see <button type="button" class="figref" data-fig="cdf-triangle">the figure</button>),</span> so <code>P(x) = x²</code>, and solving <code>x² = u</code> gives <code>x = √u</code>.</p>` },
    { type: 'math', formula: `x = P⁻¹(u)          example  p(x) = 2x:   P(x) = x² = u,   so   <span class="hl">x = √u</span>`, legend: [
      ['u', 'a uniform random number in [0, 1), from random() (the knob on the right axis)'],
      ['P⁻¹', 'the inverse of the CDF, the CDF read backwards: given a level u, the x where the CDF reaches it. The ⁻¹ here means "inverse function", not 1/P.'],
      ['√u', 'samples with density 2x: √ pushes small u values up toward 1, where the density is large (u = 0.25 becomes x = 0.5)'],
    ], caption: 'Recipe: find the CDF (the area under the pdf to the left of x), set it equal to u, solve for x.' },
    { type: 'callout', kind: 'nerd', title: 'One more you will meet: the exponential', html: `<p>The widget\'s last density is <code>p(x) = λ e^(−λx)</code>. Its CDF is <code>1 − e^(−λx)</code>, and solving for x gives <code>x = −ln(1 − u) / λ</code>. It describes the distance light travels in fog or smoke before it hits a particle, with λ (lambda) the density of the medium: the Beer–Lambert law of lesson 9, turned into a sampler. (ln is the natural logarithm, <code>Math.log</code> in JavaScript: it undoes e to a power.) The "add fog" challenge in the playground of lesson 22 uses exactly this line.</p>` },
    { type: 'code', id: 'inverse-cdf', title: 'An inverse-CDF sampler', canvas: [360, 200],
      task: `<p>Write <code>sample2x()</code> that returns a random number in [0, 1] with density <code>p(x) = 2x</code>, using one call to <code>random()</code> and the inverse CDF.</p><p>The program draws a histogram of 100,000 of your samples next to the pdf, and logs their mean (it should be 2/3).</p>`,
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
chart({ lines: [{ points: hist, label: 'histogram' }, { points: [[0, 0], [1, 2]], label: 'p(x) = 2x', dash: true }], xlabel: 'x', ylabel: 'density', ymin: 0, ymax: 2.2 });`,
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
chart({ lines: [{ points: hist, label: 'histogram' }, { points: [[0, 0], [1, 2]], label: 'p(x) = 2x', dash: true }], xlabel: 'x', ylabel: 'density', ymin: 0, ymax: 2.2 });`,
      hints: ['The CDF of 2x is <code>P(x) = x²</code> (the area of a triangle with base x and height 2x).', 'Solve <code>x² = u</code>: <code>return Math.sqrt(random());</code>'],
      slots: [
        { find: `  // TODO: invert the CDF P(x) = x²
  return random();`, options: ['return Math.sqrt(random());', 'return random() * random();', 'return 1 - Math.sqrt(random());', 'return 2 * random();'] },
      ],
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
    { type: 'text', html: `<figure class="tfig" data-fig="hemi-angles"><svg viewBox="16 22 202 160" role="img" aria-label="A dome over a flat disc, the normal n pointing straight up, and one direction ω from the centre to the dome: θ is its angle from n, φ the angle of its shadow on the disc, measured around n.">
<path d="M26 140A86 29.4 0 0 1 198 140" fill="none" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M26 140A86 29.4 0 0 0 198 140" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M26 140A86 86 0 0 1 198 140" fill="none" stroke="var(--ink)" stroke-width="1.25"/>
<path class="grid" d="M112 140L198 140"/>
<path d="M112 140L163.9 153.9L163.9 101.9" fill="none" stroke="var(--mute)" stroke-width="1" stroke-dasharray="3 3"/>
<path d="M112 140L112 47.4" stroke="var(--nrm)" stroke-width="2"/>
<path d="M112 41.4L115.2 48.4L108.8 48.4Z" fill="var(--nrm)"/>
<path d="M112 140L159.1 105.5" stroke="var(--ray)" stroke-width="2"/>
<path d="M163.9 101.9L160.2 108.6L156.4 103.5Z" fill="var(--ray)"/>
<path d="M112 115.8L113.5 116.2L114.9 116.8L116.4 117.5L117.8 118.3L119.2 119.3L120.6 120.3L121.9 121.5L123.2 122.7L124.4 124.1L125.5 125.5L126.6 127L127.6 128.6" fill="none" stroke="var(--ink)" stroke-width="1"/>
<path d="M143 140L142.9 140.6L142.8 141.2L142.5 141.7L142.2 142.3L141.8 142.9L141.3 143.4L140.7 144L140 144.5L139.2 145.1L138.4 145.6L137.4 146L136.4 146.5" fill="none" stroke="var(--ink)" stroke-width="1"/>
<circle cx="112" cy="140" r="2.5" fill="var(--ink)"/>
<text x="120" y="47.4">n</text>
<text class="strong" x="170.9" y="97.9">ω</text>
<text class="halo" x="124.6" y="111.1" text-anchor="middle" dominant-baseline="central">θ</text>
<text class="halo" x="154.7" y="145.8" text-anchor="middle" dominant-baseline="central">φ</text>
</svg><figcaption>The direction ω (orange) runs from the centre to a point on the dome. θ is its tilt away from the normal n; φ is where its shadow on the disc points, measured around n from a fixed line (grey).</figcaption></figure>
<p>A path tracer needs random <b>directions</b>, not numbers. Picture the unit hemisphere above a surface, with the normal pointing up along z. A direction is a point on that dome. "Uniform" means every patch of the dome with the same area gets the same share of directions.</p>
<p>A direction is described by two angles: θ (theta), the angle from the normal, and φ (phi), the angle around it <span class="nw">(see <button type="button" class="figref" data-fig="hemi-angles">the figure</button>).</span> The tempting recipe is "pick θ uniformly in [0, 90°] and φ uniformly in [0, 360°]". Try it, and compare it with a second recipe: pick the <i>height</i> z uniformly in [0, 1].</p>` },
    { type: 'widget', title: 'Two ways to pick a random direction', caption: 'Left: 1500 random directions seen from the side, with the dome cut into five bands of equal height. Right: the share of directions in each band. Five bands of equal area should each get 20%. The highlighted band shows why equal heights mean equal areas.',
      setup(el, api) {
        const BANDS = 5;
        const st = { method: 'theta', band: 2, pts: [] };
        let ro = null;
        const gen = () => {
          st.pts = [];
          for (let i = 0; i < 1500; i++) {
            const u1 = Math.random(), phi = 2 * Math.PI * Math.random();
            const z = st.method === 'theta' ? Math.cos(u1 * Math.PI / 2) : u1;
            const r = Math.sqrt(Math.max(0, 1 - z * z));
            st.pts.push([r * Math.cos(phi), z]);
          }
        };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line'), ok = api.css('--ok');
          const half = W * 0.56;
          const R = Math.min(half * 0.44, H * 0.78), cx = half / 2, cy = H - 24;
          for (let k = 1; k < BANDS; k++) { const z = k / BANDS, r = Math.sqrt(1 - z * z); api.line(g, [cx - r * R, cy - z * R], [cx + r * R, cy - z * R], line, 1, [3, 3]); }
          g.strokeStyle = line; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, R, Math.PI, 0); g.stroke();
          api.line(g, [cx - R * 1.08, cy], [cx + R * 1.08, cy], mute, 1.5);
          const z1 = st.band / BANDS, z2 = (st.band + 1) / BANDS;
          const a1 = Math.asin(z1), a2 = Math.asin(z2);
          g.strokeStyle = ok; g.lineWidth = 5;
          g.beginPath(); g.arc(cx, cy, R, -a2, -a1); g.stroke();
          g.beginPath(); g.arc(cx, cy, R, Math.PI + a1, Math.PI + a2); g.stroke();
          g.fillStyle = st.method === 'theta' ? ray : nrm; g.globalAlpha = 0.5;
          st.pts.forEach(([x, z]) => g.fillRect(cx + x * R * 0.98 - 1, cy - z * R * 0.98 - 1, 2, 2));
          g.globalAlpha = 1;
          api.arrow(g, [cx, cy], [cx, cy - R * 1.12], ink, 1.5);
          api.text(g, 'n', cx + 8, cy - R * 1.1, ink, 'left', 12, 700);
          const counts = new Array(BANDS).fill(0);
          st.pts.forEach(([, z]) => counts[Math.min(BANDS - 1, Math.floor(z * BANDS))]++);
          const bx0 = half + 14, bx1 = W - 12, by0 = 20, by1 = H - 24;
          const rowH = (by1 - by0) / BANDS, smax = 0.4;
          counts.forEach((cnt, k) => {
            const share = cnt / st.pts.length, y = by1 - (k + 1) * rowH;
            g.fillStyle = k === st.band ? ok : (st.method === 'theta' ? ray : nrm); g.globalAlpha = 0.7;
            g.fillRect(bx0, y + 3, Math.min(1, share / smax) * (bx1 - bx0), rowH - 6); g.globalAlpha = 1;
            api.text(g, (100 * share).toFixed(0) + '%', bx0 + 4, y + rowH / 2, ink, 'left', 11, 600);
          });
          const tx = bx0 + (1 / BANDS) / smax * (bx1 - bx0);
          api.line(g, [tx, by0], [tx, by1], ink, 1.2, [4, 3]);
          api.text(g, '20%', tx, by0 - 8, ink, 'center', 11);
          api.text(g, 'share per band (top band at top)', bx0, by1 + 14, mute, 'left', 11);
          if (ro) {
            const zm = (z1 + z2) / 2, rm = Math.sqrt(1 - zm * zm), dz = z2 - z1, circ = 2 * Math.PI * rm, slant = dz / rm;
            ro.innerHTML = `recipe: <b>${st.method === 'theta' ? 'θ uniform' : 'height z uniform'}</b> · shares from bottom band to top: ${counts.map(c => (100 * c / st.pts.length).toFixed(1) + '%').join(', ')}<br>highlighted band, z from ${z1.toFixed(1)} to ${z2.toFixed(1)}: at its middle the ring has radius √(1 − z²) = ${rm.toFixed(3)}, so its length is 2π · ${rm.toFixed(3)} = ${circ.toFixed(3)}; the band is slanted, so its width along the dome is ${dz.toFixed(1)} ÷ ${rm.toFixed(3)} = ${slant.toFixed(3)}; area ≈ ${circ.toFixed(3)} × ${slant.toFixed(3)} = <b>${(circ * slant).toFixed(3)}</b>`;
          }
        }, { height: 260 });
        ro = api.readout(el);
        const c = api.controls(el);
        c.select({ label: 'Recipe', options: [['theta', 'θ uniform in [0°, 90°]'], ['z', 'height z uniform in [0, 1]']], value: st.method, onChange: v => { st.method = v; gen(); f.redraw(); } });
        c.slider({ label: 'Highlighted band', min: 1, max: BANDS, step: 1, value: st.band + 1, format: v => v === 1 ? '1 (horizon)' : v === BANDS ? BANDS + ' (top)' : String(v), onInput: v => { st.band = v - 1; f.redraw(); } });
        c.button({ label: 'Resample', onClick: () => { gen(); f.redraw(); } });
        gen();
      } },
    { type: 'callout', kind: 'try', html: '<p>With "θ uniform", the top band gets far more than 20%: directions crowd around the normal. Switch to "height z uniform": every band gets about 20%. Then move the highlighted band from the horizon to the top and read the last line: the ring gets shorter, the band gets wider along the dome, and the two effects cancel. The area stays the same.</p>' },
    { type: 'text', html: `<p>That is Archimedes' hat-box theorem: slices of a sphere with equal height have equal area. Near the horizon a band is a long ring, but steep and thin; near the top it is a short ring, but wide and flat. So a uniform direction has a uniform height <code>z = cos θ</code>. Pick z uniformly, pick the angle φ around the normal uniformly, and build the vector.</p>` },
    { type: 'math', formula: `z = u₁                    height = cos θ, uniform in [0, 1]
r = √(1 − z²)             radius of the circle at that height (= sin θ)
φ = 2π · u₂               angle around the normal
ω = ( r cos φ,  r sin φ,  z )          <span class="hl">p(ω) = 1 / (2π)</span> per steradian`, legend: [
      ['u₁, u₂', 'two independent uniform random numbers from random()'],
      ['z, r', 'the height of the direction and the radius of its circle; z² + r² = 1 makes ω unit length'],
      ['φ', 'the angle around the normal'],
      ['p(ω)', 'the density per unit of [[solid angle]]: the whole hemisphere is 2π sr (lesson 10) and every part of it is equally likely, so the density is 1/(2π) everywhere'],
    ], caption: 'Uniform hemisphere sampling around +z. Lesson 13 shows how to rotate it around any normal.' },
    { type: 'callout', kind: 'nerd', title: 'The same result with the inverse CDF', html: `<p>A tiny rectangle <code>dθ × dφ</code> covers solid angle <code>dω = sin θ dθ dφ</code> (lesson 10). Probability is the same however you describe the patch, so <code>p(θ, φ) dθ dφ = p(ω) dω</code>, which gives <code>p(θ, φ) = sin θ / (2π)</code>: not constant in θ, which is why uniform θ crowds the pole. It splits into <code>p(φ) = 1/(2π)</code> and <code>p(θ) = sin θ</code> on [0, π/2]. The CDF of θ is <code>1 − cos θ</code>; setting it to u₁ gives <code>cos θ = 1 − u₁</code>, and since 1 − u₁ is uniform too, simply <code>cos θ = u₁</code>.</p>` },
    { type: 'code', id: 'hemisphere', title: 'Uniform hemisphere directions, and ∫ cos θ dω by Monte Carlo', canvas: [360, 180],
      task: `<p>Write <code>sampleUniformHemisphere()</code> returning a unit vector <code>[x, y, z]</code> with <code>z ≥ 0</code>, uniform over the hemisphere around +z (use the recipe above).</p>
<p>Then write <code>estimateCosIntegral(N)</code>: the Monte Carlo estimate of <code>∫ cos θ dω</code> over the hemisphere. It is the same "width × average height" as before: instead of an interval of width b − a we now average over the hemisphere, whose size is 2π sr, and the "height" at a direction is <code>cos θ = z</code>. So the estimate is <code>2π × (average of z)</code>. The answer should approach π, the number from lesson 10.</p>
<p>The picture shows 1500 of your directions from the side (left) and from above (right).</p>`,
      starter: `function sampleUniformHemisphere() {
  // TODO: z = cos(theta) is uniform in [0, 1]; phi is uniform in [0, 2π]
  return [0, 0, 1];
}

function estimateCosIntegral(N) {
  // TODO: 2π × (average of cos(theta) = z over N directions)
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
    sum += d[2];                 // cos(theta) is the height z
  }
  return 2 * PI * sum / N;       // size of the hemisphere × average height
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
        'The estimator: add up <code>d[2]</code> (that is z = cos θ) over N directions from <code>sampleUniformHemisphere()</code>, then return <code>2 * PI * sum / N</code> (2π is the size of the hemisphere in steradians).',
      ],
      slots: [
        { find: `  // TODO: z = cos(theta) is uniform in [0, 1]; phi is uniform in [0, 2π]
  return [0, 0, 1];`, options: [
          'const z = random();\nconst r = Math.sqrt(1 - z * z);\nconst phi = 2 * PI * random();\nreturn [r * Math.cos(phi), r * Math.sin(phi), z];',
          'const z = Math.cos(PI / 2 * random());\nconst r = Math.sqrt(1 - z * z);\nconst phi = 2 * PI * random();\nreturn [r * Math.cos(phi), r * Math.sin(phi), z];',
          'const z = random();\nconst r = Math.sqrt(1 - z * z);\nconst phi = PI * random();\nreturn [r * Math.cos(phi), r * Math.sin(phi), z];',
          'const z = random();\nconst r = Math.sqrt(1 - z);\nconst phi = 2 * PI * random();\nreturn [r * Math.cos(phi), r * Math.sin(phi), z];',
        ] },
        { find: `  // TODO: 2π × (average of cos(theta) = z over N directions)
  return 0;`, options: [
          'let sum = 0;\nfor (let i = 0; i < N; i++) {\n  const d = sampleUniformHemisphere();\n  sum += d[2];\n}\nreturn 2 * PI * sum / N;',
          'let sum = 0;\nfor (let i = 0; i < N; i++) {\n  const d = sampleUniformHemisphere();\n  sum += d[2];\n}\nreturn sum / (2 * PI * N);',
          'let sum = 0;\nfor (let i = 0; i < N; i++) {\n  const d = sampleUniformHemisphere();\n  sum += d[2];\n}\nreturn PI * sum / N;',
          'let sum = 0;\nfor (let i = 0; i < N; i++) {\n  const d = sampleUniformHemisphere();\n  sum += d[0];\n}\nreturn 2 * PI * sum / N;',
        ] },
      ],
      check: `const S = []; for (let i = 0; i < 50000; i++) S.push(sampleUniformHemisphere());
expect(S.every(d => Math.abs(length(d) - 1) < 1e-6), 'Every direction has length 1');
expect(S.every(d => d[2] >= 0), 'Every direction is in the upper hemisphere (z ≥ 0)');
const mz = S.reduce((a, d) => a + d[2], 0) / S.length;
expect(near(mz, 0.5, 0.01), 'The average height z (= cos θ) is 1/2 for uniform directions (got ' + mz.toFixed(3) + ')');
const hi = S.filter(d => d[2] > 0.5).length / S.length;
expect(near(hi, 0.5, 0.01), 'Half the directions are within 60° of the pole (z > 0.5). Uniform θ would give 2/3: got ' + hi.toFixed(3));
const mx = S.reduce((a, d) => a + d[0], 0) / S.length, my = S.reduce((a, d) => a + d[1], 0) / S.length;
expect(Math.abs(mx) < 0.015 && Math.abs(my) < 0.015, 'No preferred side around the normal: average x and y are about 0');
expect(near(estimateCosIntegral(200000), PI, 0.02), '∫ cos θ dω ≈ π');`,
    },
    { type: 'callout', kind: 'warn', title: 'The most common sampling bug', html: `<p><code>θ = (π/2) · random()</code> looks uniform but is not: it puts as many directions in the tiny cap near the pole as in the huge band near the horizon. Your renders would be subtly too bright or too dark, never noisy-looking, so the bug hides for months. Always test a sampler statistically (mean of z, fraction above a height) the way the check above does.</p>` },

    { type: 'h', text: 'Importance sampling: aim your samples' },
    { type: 'text', html: `<p>So far every sample was uniform, and each one counted <code>(b − a) · f(x)</code>. Look at that factor again: a uniform density on [a, b] is <code>p = 1/(b − a)</code>, so each sample counted <code>f(x) / p(x)</code>. The same on the hemisphere: <code>2π · cos θ</code> is <code>cos θ</code> divided by the density <code>1/(2π)</code>.</p>
<p>Written this way, the rule works for <i>any</i> density. If you sample a region more often (p high), each sample there must count less; if you sample a region rarely (p low), each sample there must count more. Dividing by p does exactly that, and the average stays right.</p>
<p>Why bother? A curve with a sharp peak is badly served by uniform samples: most land on the flat part, and the rare ones on the peak swing the average wildly. Send more samples to the peak and divide by p. Play with it.</p>` },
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
          const lq = st.samples[st.samples.length - 1];
          ro.innerHTML = (lq ? `last dot: x = ${lq[0].toFixed(3)}, f(x) = ${f(lq[0]).toFixed(3)}, p(x) = ${p(lq[0]).toFixed(3)} → f/p = <b>${lq[1].toFixed(3)}</b><br>` : '') + `this batch of ${st.samples.length}: estimate <b>${est.toFixed(4)}</b> (true ${truth.toFixed(4)}) · σ of one sample: <b>${s.sd.toFixed(3)}</b> vs uniform ${sdU.toFixed(3)} · ` +
            (s.sd < sdU ? `same accuracy with <b>${(sdU * sdU / Math.max(1e-9, s.sd * s.sd)).toFixed(1)}×</b> fewer samples` : `<b style="color:var(--bad)">${(s.sd * s.sd / (sdU * sdU)).toFixed(1)}× worse</b> than uniform`);
          fig.redraw();
        }
        re();
      } },
    { type: 'callout', kind: 'try', html: '<p>Start with mix m = 0: plain uniform sampling, dots everywhere from near 0 to above 1. Raise m: the dots gather near the dashed line. Now drag the tent centre to 0.3, away from the bump: the few samples that still hit the bump have a tiny p, their f/p explodes, and the readout turns red.</p>' },
    { type: 'text', html: `<p>That is <b>[[importance sampling]]</b>. Its average is right for any density that is positive wherever f is not zero. Its noise depends on p. When p has the shape of f, f/p is nearly the same number for every sample. In the extreme, <code>p = f / ∫f</code> would give every sample exactly <code>∫f</code>: zero noise. You can't do that in general, because it requires knowing ∫f, the answer. When p is small where f is large, a rare sample gets divided by a tiny p and explodes.</p>` },
    { type: 'math', formula: `∫ f(x) dx  ≈  (1/N) Σᵢ <span class="hl">f(xᵢ) / p(xᵢ)</span>          xᵢ drawn with density p`, legend: [
      ['xᵢ', 'the i-th random sample; N is how many you take'],
      ['p(x)', 'the [[pdf]] the samples are drawn from (the blue curve). Uniform on [a, b] means p = 1/(b − a), which gives back width × average.'],
      ['f(xᵢ) / p(xᵢ)', 'one sample\'s estimate (the height of a green dot)'],
    ], caption: 'The general Monte Carlo estimator. It is [[unbiased]] as long as p > 0 wherever f ≠ 0. Path tracers live or die by the choice of p.' },
    { type: 'callout', kind: 'nerd', title: 'The noise as a formula', html: `<p>The variance of one sample is <code>Var[f(X)/p(X)] = ∫ f(x)² / p(x) dx − (∫ f(x) dx)²</code>. The first term is large when p is small where f is large: those samples are rare but enormous. With p proportional to f, that is <code>p = f / ∫f</code>, the two terms are equal and the variance is 0.</p>` },
    { type: 'quiz', q: 'You importance-sample with a pdf p, but forget to divide by p(xᵢ) and just average f(xᵢ). What happens?', options: [
      { text: 'Only the noise changes; the average is still right', why: 'Without the division, the average converges to ∫ f · p, not ∫ f.' },
      'The estimate converges to the wrong value: regions sampled more often get counted too much (bias)',
      { text: 'Nothing, if p is a valid pdf', why: 'Validity of p is not enough; the 1/p factor is what cancels the uneven sampling.' },
      { text: 'The estimate becomes zero', why: 'It stays positive; it just converges to E[f(X)] = ∫ f p, a different number.' },
    ], answer: 1, explain: 'When X is drawn with density p, the long-run average of f(X) is ∫ f(x) p(x) dx: every region is counted in proportion to how often it is sampled. Dividing by p turns it back into ∫ f. This is the most common bug in path tracers: a cosine-weighted direction used without its pdf makes everything too bright or too dark, no matter how many samples.' },
    { type: 'callout', kind: 'intuition', title: 'What this means for light', html: `<p>At a matte surface, the function under the integral (the <i>integrand</i>) is <code>(albedo/π) · Li · cos θ</code>. We usually do not know Li in advance, but we know the cos θ: directions near the normal matter more than grazing ones. Lesson 13 samples directions with density proportional to cos θ, and the noise drops for free. Lesson 16 aims samples at the lights, which is importance sampling for the Li part.</p>` },

    { type: 'recap', items: [
      'A [[random variable]] has an [[expected value]] (its long-run average) and a [[variance]] (its spread); σ is the square root of the variance.',
      'The average of N independent samples has the same mean and σ/√N spread: the [[law of large numbers]], with its 1/√N speed.',
      '[[monte carlo|Monte Carlo]]: ∫ f ≈ (1/N) Σ f(xᵢ)/p(xᵢ). It is [[unbiased]] for any pdf that covers f, and its error ignores the number of dimensions.',
      'A [[pdf]] is a density (probability per unit), the [[cdf]] its running integral. Sample any pdf with x = P⁻¹(u).',
      'Uniform hemisphere directions: z = cos θ uniform in [0, 1], φ uniform in [0, 2π], pdf 1/(2π) per steradian.',
      '[[importance sampling|Importance sampling]] with p shaped like f keeps the mean and cuts the variance; a bad p makes it worse.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> you have everything to solve the rendering equation. Lesson 12 writes it down term by term, turns it into a one-sample Monte Carlo estimator per bounce, and makes your ray tracer a path tracer: soft sky light, colour bleeding and, yes, noise that falls like 1/√N.</p>` },
  ],
});
}
