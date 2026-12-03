{
Course.glossary({
  'dot product': 'a · b = a<sub>x</sub>b<sub>x</sub> + a<sub>y</sub>b<sub>y</sub> + a<sub>z</sub>b<sub>z</sub>. A single number equal to |a| |b| cos θ: positive when the arrows roughly agree, zero when perpendicular, negative when they point apart.',
  'cross product': 'a × b: a new vector perpendicular to both a and b, with length |a| |b| sin θ (the area of the parallelogram they span). Its direction follows the right-hand rule.',
  'cosine': 'cos θ: the horizontal shadow of the point at angle θ on a circle of radius 1 (the horizontal side of a right triangle whose long side is 1). cos 0° = 1, cos 60° = 0.5, cos 90° = 0, cos 180° = −1.',
  'unit circle': 'A circle of radius 1 around the origin. The point on it at angle θ is (cos θ, sin θ).',
  'projection': 'The shadow of one vector on another: how far b reaches along the direction of a. Its length is b · â.',
  'normal': 'A unit vector perpendicular to a surface at a point, pointing out of the surface. It tells which way the surface faces.',
  'perpendicular': 'At a right angle (90°). Two vectors are perpendicular exactly when their dot product is 0.',
  'cosine law': 'Lambert\'s cosine law. The light a surface receives from a direction is proportional to cos θ = n · l, the cosine of the angle between the surface normal and the light direction, because a tilted surface catches a thinner slice of the beam.',
  'right-hand rule': 'Point your right hand\'s fingers along a and curl them towards b: your thumb points along a × b.',
  'orthonormal basis': 'Three unit vectors, each perpendicular to the other two. Like the x, y, z axes, but turned to any orientation, for example lined up with a surface.',
  'sine': 'sin θ: the vertical shadow of the point at angle θ on a circle of radius 1 (the vertical side of a right triangle whose long side is 1). sin 0° = 0, sin 30° = 0.5, sin 90° = 1.',
  'radian': 'The unit JavaScript uses for angles: the length of the arc that the angle cuts out of a circle of radius 1. A full turn is 2π ≈ 6.283 radians = 360°, so radians = degrees · π / 180 and degrees = radians · 180 / π.',
});

const P3 = (V, p) => {
  const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), cp = Math.cos(V.pitch), sp = Math.sin(V.pitch);
  const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
  const y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
  return [V.cx + x1 * V.s, V.cy - y2 * V.s, z2];
};
const unP3 = (V, sx, sy, h) => {
  const sp = Math.sin(V.pitch);
  if (Math.abs(sp) < 0.12) return null;
  const x1 = (sx - V.cx) / V.s, Y = (V.cy - sy) / V.s;
  const z1 = (h * Math.cos(V.pitch) - Y) / sp;
  const cy = Math.cos(V.yaw), sy2 = Math.sin(V.yaw);
  return [x1 * cy - z1 * sy2, h, x1 * sy2 + z1 * cy];
};
const orbit3 = (f, V, handles) => {
  let mode = null, last = null, act = null;
  f.canvas.style.touchAction = 'none';
  const pos = e => { const r = f.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  f.canvas.addEventListener('pointerdown', e => {
    const [x, y] = pos(e);
    act = null;
    let best = 24;
    for (const h of (handles ? handles() : [])) { const d = Math.hypot(h.x - x, h.y - y); if (d < best) { best = d; act = h; } }
    mode = act ? 'handle' : 'orbit'; last = [x, y];
    f.canvas.setPointerCapture(e.pointerId); e.preventDefault();
    if (act) { act.set(x, y); f.redraw(); }
  });
  f.canvas.addEventListener('pointermove', e => {
    const [x, y] = pos(e);
    if (!mode) { f.canvas.style.cursor = 'grab'; return; }
    if (mode === 'handle') act.set(x, y);
    else { V.yaw += (x - last[0]) * 0.01; V.pitch = Math.max(-1.45, Math.min(1.45, V.pitch + (y - last[1]) * 0.01)); }
    last = [x, y]; f.redraw();
  });
  const end = () => { mode = null; act = null; };
  f.canvas.addEventListener('pointerup', end);
  f.canvas.addEventListener('pointercancel', end);
};
const axes3 = (api, g, V, ext, faint) => {
  const line = api.css('--line');
  for (let i = -ext; i <= ext; i++) {
    api.line(g, P3(V, [i, 0, -ext]), P3(V, [i, 0, ext]), line, 1);
    api.line(g, P3(V, [-ext, 0, i]), P3(V, [ext, 0, i]), line, 1);
  }
  for (const [d, n] of [[[1, 0, 0], 'x'], [[0, 1, 0], 'y'], [[0, 0, 1], 'z']]) {
    const col = api.css('--mute'), e = ext + 0.3;
    api.line(g, P3(V, [-d[0] * e, -d[1] * e, -d[2] * e]), P3(V, [d[0] * e, d[1] * e, d[2] * e]), col, faint ? 0.8 : 1.2, [3, 4]);
    const tip = P3(V, [d[0] * e, d[1] * e, d[2] * e]);
    api.text(g, n, tip[0] + 8, tip[1] - 6, col, 'left', 11, 600);
  }
};
const f3 = v => (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3);
const v3s = a => '(' + a.map(f3).join(', ') + ')';
const f2 = v => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
const DC3 = `// your dot and cross from the exercises above
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}`;

Course.lesson({
  id: 'dot-cross',
  num: 3,
  part: 'Foundations',
  title: 'Dot and cross: angles, light and frames',
  minutes: 70,
  summary: 'The two vector products every renderer lives on: the dot product (how much two directions agree, and how much light a surface catches) and the cross product (a direction perpendicular to two others).',
  goals: [
    'read [[cosine|cos θ]] and [[sine|sin θ]] as the two shadows of a point on a circle of radius 1, and convert degrees to [[radian|radians]]',
    'compute a [[dot product]] and read its meaning: [[cosine]] of the angle, [[projection]], facing or not',
    'explain Lambert\'s [[cosine law]] and shade a surface with max(0, n · l)',
    'compute a [[cross product]], predict its direction with the [[right-hand rule]] and its length as an area',
    'build an [[orthonormal basis]] around any normal with <code>onb(n)</code>',
    'render your first shaded 3D-looking sphere',
  ],
  blocks: [
    { type: 'h', text: 'Angles as shadows' },
    { type: 'text', html: `<p>This lesson is about angles: how much two arrows agree, and how much light a tilted surface catches. An angle says how far one direction is turned away from another. In degrees: 0° is no turn, 90° a quarter turn (a square corner), 180° the opposite way, 360° all the way round. Angles are usually named with the Greek letter <b>θ</b> ("theta").</p>
<p>Renderers rarely use the angle itself. They use two numbers made from it, and you need no school memories for them: they are just shadows. Drag the point around the circle.</p>` },
    { type: 'widget', title: 'Walk around a circle', caption: 'A circle of radius 1. Drag the white knob around it: θ is how far it has turned from the right-hand side, counter-clockwise. The green bar (red when it points left) is the point\'s horizontal shadow, the violet bar its vertical shadow, the orange arc the distance walked along the circle.', setup(el, api) {
      const st = { th: 60 };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const R = Math.min(W * 0.34, H * 0.38), C = [W / 2, H / 2 + 4];
        geo = { R, C };
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), ok = api.css('--ok'), bad = api.css('--bad'), vio = api.css('--vio'), line = api.css('--line');
        api.line(g, [C[0] - R - 20, C[1]], [C[0] + R + 20, C[1]], mute, 1);
        api.line(g, [C[0], C[1] - R - 20], [C[0], C[1] + R + 20], mute, 1);
        api.circle(g, C, R, line, null, 1.5);
        api.text(g, '1', C[0] + R + 6, C[1] + 12, mute, 'left', 11);
        api.text(g, '−1', C[0] - R - 6, C[1] + 12, mute, 'right', 11);
        const a = st.th * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
        g.strokeStyle = ray; g.lineWidth = 5; g.beginPath(); g.arc(C[0], C[1], R, 0, -a, true); g.stroke();
        g.strokeStyle = ink; g.lineWidth = 1.2; g.beginPath(); g.arc(C[0], C[1], Math.min(26, R * 0.25), 0, -a, true); g.stroke();
        const P = [C[0] + R * cs, C[1] - R * sn], F = [P[0], C[1]];
        api.line(g, C, P, mute, 1.5);
        api.line(g, C, F, cs >= 0 ? ok : bad, 6);
        api.line(g, F, P, vio, 4);
        api.text(g, 'cos θ = ' + cs.toFixed(2), (C[0] + F[0]) / 2, C[1] + (sn >= 0 ? 18 : -14), cs >= 0 ? ok : bad, 'center', 12, 700);
        api.text(g, 'sin θ = ' + sn.toFixed(2), F[0] + (cs >= 0 ? 10 : -10), (C[1] + P[1]) / 2, vio, cs >= 0 ? 'left' : 'right', 12, 700);
        api.text(g, 'θ', C[0] + Math.cos(a / 2) * 38, C[1] - Math.sin(a / 2) * 38, ink, 'center', 12, 700);
        api.knob(g, P, '#fff');
        const rad = a;
        if (ro) ro.innerHTML = `θ = <b>${st.th}°</b> = ${st.th} · π / 180 = <b>${rad.toFixed(3)} radians</b> <span style="color:var(--mute)">(the length of the orange arc)</span><br>horizontal shadow: cos θ = <b>${cs.toFixed(3)}</b> · vertical shadow: sin θ = <b>${sn.toFixed(3)}</b><br><span style="color:var(--mute)">cos² θ + sin² θ = ${(cs * cs).toFixed(3)} + ${(sn * sn).toFixed(3)} = ${(cs * cs + sn * sn).toFixed(3)}: the two shadows and the radius form a right triangle, so Pythagoras holds</span>`;
      }, { height: 320 });
      api.drag(f, () => geo ? [{ x: geo.C[0] + geo.R * Math.cos(st.th * Math.PI / 180), y: geo.C[1] - geo.R * Math.sin(st.th * Math.PI / 180), set(x, y) { let d = Math.round(Math.atan2(geo.C[1] - y, x - geo.C[0]) * 180 / Math.PI); if (d < 0) d += 360; st.th = d; } }] : []);
      const c = api.controls(el);
      [0, 60, 90, 120, 180].forEach(d => c.button({ label: d + '°', onClick: () => { st.th = d; f.redraw(); } }));
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>Those two shadows have names. For a point at angle θ on a circle of radius 1 (a [[unit circle]]):</p>
<ul><li>the horizontal shadow is the [[cosine]], <code>cos θ</code>: 1 at 0°, 0.5 at 60°, 0 at 90°, −1 at 180° (negative: the shadow falls to the left). It says how much the direction agrees with the right-hand axis;</li>
<li>the vertical shadow is the [[sine]], <code>sin θ</code>: 0 at 0°, 0.5 at 30°, 1 at 90°, back to 0 at 180°.</li></ul>
<p>So the point itself sits at <code>(cos θ, sin θ)</code>: that pair is the unit vector pointing at angle θ. On a circle of radius r both shadows are r times longer: <code>(r · cos θ, r · sin θ)</code>. And because the two shadows and the radius form a right triangle whose long side is 1, Pythagoras gives <code>(cos θ)² + (sin θ)² = 1</code> for every angle. You will usually see it written <code>cos² θ + sin² θ = 1</code>.</p>
<p>One catch in code: JavaScript measures angles not in degrees but in [[radian|radians]], the length of the orange arc. The whole circle of radius 1 is 2π ≈ 6.283 long, where π ≈ 3.1416 (<code>Math.PI</code>) is the length of half of it. So 360° is 2π radians, 180° is π, 90° is π / 2 ≈ 1.571, and in general <code>radians = degrees · π / 180</code> and <code>degrees = radians · 180 / π</code>.</p>
<p><code>Math.cos</code> and <code>Math.sin</code> take radians: <code>Math.cos(60 * Math.PI / 180)</code> is 0.5. <code>Math.acos</code> goes the other way, from a horizontal shadow back to the angle (always between 0° and 180°): <code>Math.acos(0.5)</code> is 1.047 radians, which is 60°. Its maths name is the arc cosine, <code>arccos</code>.</p>` },

    { type: 'h', text: 'Multiply, then add' },
    { type: 'text', html: `<p>Adding vectors was component by component. Multiplying is more interesting, because there are two useful ways to do it, and each answers a different geometric question.</p>
<p>The first is the [[dot product]]. Its recipe is almost too simple: multiply matching components, then add the results. Two vectors go in; a single number comes out. That number looks arbitrary. It is not. Drag the arrows below and watch it: it is large when the arrows point the same way, zero when they are at a right angle, negative when they point apart.</p>` },
    { type: 'widget', title: 'What the dot product measures', caption: 'Drag the tips of a (blue) and b (violet). The green or red segment is b\'s shadow on the line of a: its projection. Tick "a is a unit vector" and the dot product becomes exactly the length of that shadow.', setup(el, api) {
      const st = { a: [3, 0.6], b: [1.4, 2.2], unit: false };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const u = Math.min(W / 11, H / 7.5), O = [W / 2 - u * 0.5, H * 0.58];
        geo = { u, O };
        const S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        const line = api.css('--line'), mute = api.css('--mute'), nrm = api.css('--nrm'), vio = api.css('--vio'), ok = api.css('--ok'), bad = api.css('--bad'), ink = api.css('--ink');
        for (let i = -12; i <= 12; i++) { api.line(g, S([i, -8]), S([i, 8]), line, 1); api.line(g, S([-12, i]), S([12, i]), line, 1); }
        let a = st.a;
        if (st.unit) { const l = Math.hypot(a[0], a[1]) || 1; a = [a[0] / l, a[1] / l]; }
        const b = st.b;
        const la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
        const d = a[0] * b[0] + a[1] * b[1];
        const ah = la > 1e-9 ? [a[0] / la, a[1] / la] : [1, 0];
        const sp = b[0] * ah[0] + b[1] * ah[1];
        const foot = [ah[0] * sp, ah[1] * sp];
        api.line(g, S([-ah[0] * 12, -ah[1] * 12]), S([ah[0] * 12, ah[1] * 12]), mute, 1, [2, 5]);
        api.line(g, S(b), S(foot), mute, 1.2, [4, 4]);
        api.line(g, S([0, 0]), S(foot), sp >= 0 ? ok : bad, 6);
        const ang1 = Math.atan2(a[1], a[0]), ang2 = Math.atan2(b[1], b[0]);
        let dA = ang2 - ang1; while (dA > Math.PI) dA -= 2 * Math.PI; while (dA < -Math.PI) dA += 2 * Math.PI;
        g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.arc(O[0], O[1], u * 0.7, -ang1, -(ang1 + dA), dA > 0); g.stroke();
        const mid = ang1 + dA / 2;
        const theta = Math.abs(dA) * 180 / Math.PI;
        api.text(g, 'θ = ' + theta.toFixed(0) + '°', O[0] + Math.cos(mid) * u * 1.15, O[1] - Math.sin(mid) * u * 1.15, ink, 'center', 12, 700);
        api.arrow(g, S([0, 0]), S(a), nrm, 3);
        api.arrow(g, S([0, 0]), S(b), vio, 3);
        api.knob(g, S(a), nrm); api.knob(g, S(b), vio);
        api.text(g, st.unit ? 'â' : 'a', S(a)[0] + 12, S(a)[1] + 14, nrm, 'left', 14, 700);
        api.text(g, 'b', S(b)[0] + 12, S(b)[1] - 12, vio, 'left', 14, 700);
        const verdict = Math.abs(d) < 0.05 ? 'zero: <b>perpendicular</b>' : d > 0 ? 'positive: they point <b>roughly the same way</b> (θ &lt; 90°)' : 'negative: they point <b>apart</b> (θ &gt; 90°)';
        if (ro) ro.innerHTML = `a · b = ${f2(a[0])}·${f2(b[0])} + ${f2(a[1])}·${f2(b[1])} = <b>${f2(d)}</b> → ${verdict}<br>|a| |b| cos θ = ${f2(la)} · ${f2(lb)} · cos ${theta.toFixed(1)}° = ${f2(la)} · ${f2(lb)} · ${f3(Math.cos(theta * Math.PI / 180))} = <b>${f2(la * lb * Math.cos(theta * Math.PI / 180))}</b><br><span style="color:var(--mute)">shadow of b on a: b · â = ${f2(sp)}${st.unit ? ' = a · b (because |a| = 1)' : ''}</span>`;
      }, { height: 340 });
      const snap = v => Math.round(v * 10) / 10;
      api.drag(f, () => {
        if (!geo) return [];
        const { u, O } = geo, S = p => [O[0] + p[0] * u, O[1] - p[1] * u];
        let a = st.a;
        if (st.unit) { const l = Math.hypot(a[0], a[1]) || 1; a = [a[0] / l, a[1] / l]; }
        return [
          { x: S(a)[0], y: S(a)[1], set(x, y) { st.a = [snap((x - O[0]) / u), snap((O[1] - y) / u)]; } },
          { x: S(st.b)[0], y: S(st.b)[1], set(x, y) { st.b = [snap((x - O[0]) / u), snap((O[1] - y) / u)]; } },
        ];
      });
      const c = api.controls(el);
      c.check({ label: 'a is a unit vector (â)', value: false, onChange: v => { st.unit = v; f.redraw(); } });
      c.button({ label: 'make them perpendicular', onClick: () => { st.b = [-st.a[1], st.a[0]]; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },

    { type: 'text', html: `<p>The first line of the readout is the recipe. As a formula:</p>` },
    { type: 'math', formula: `a · b = <span class="hl">a<sub>x</sub>b<sub>x</sub></span> + <span class="hb">a<sub>y</sub>b<sub>y</sub></span> + <span class="hv">a<sub>z</sub>b<sub>z</sub></span>`, legend: [
      ['a, b', 'two vectors'],
      ['a<sub>x</sub>b<sub>x</sub>', 'x component of a times x component of b, and the same for y and z'],
      ['a · b', 'the dot product, a single number (a [[scalar]])'],
    ], caption: 'Example: (1, 2, 3) · (4, −5, 6) = 4 − 10 + 18 = 12. And notice: v · v = x² + y² + z² = |v|², so length is √(v · v).' },

    { type: 'h', text: 'Why it measures angles' },
    { type: 'text', html: `<p>The readout showed two different formulas giving the same number every time. Tick "a is a unit vector": the dot product becomes the length of b's shadow on a, and a shadow is exactly what a cosine measured on the circle. That is the geometric meaning of the dot product:</p>` },
    { type: 'math', formula: `a · b = |a| |b| <span class="hl">cos θ</span>`, legend: [
      ['|a|, |b|', 'the lengths of the two vectors'],
      ['θ', 'the angle between them (0° to 180°)'],
      ['cos θ', 'its [[cosine]]: 1 at 0°, 0.5 at 60°, 0 at 90°, −1 at 180°'],
    ], caption: 'For unit vectors the lengths are 1, so the dot product IS the cosine of the angle. That is why renderers normalize everything.' },
    { type: 'steps', title: 'Why "multiply, then add" gives a cosine', items: [
      { title: 'Lay a along the x axis', html: '<p>Start with the easiest case: a = (1, 0), the unit arrow pointing right. Then <code>a · b = 1 · b<sub>x</sub> + 0 · b<sub>y</sub> = b<sub>x</sub></code>. The dot product simply reads off the x component of b: its horizontal shadow.</p>' },
      { title: 'That shadow is a cosine', html: '<p>If b has length 1 and stands at angle θ to a, it is a point on the unit circle, so <code>b<sub>x</sub> = cos θ</code>. A longer b is the same picture scaled up |b| times: <code>b<sub>x</sub> = |b| cos θ</code>. Example: an arrow of length 3 at 60° is b = (1.5, 2.6), and 1.5 = 3 · 0.5.</p>' },
      { title: 'A longer a', html: '<p>Stretch a to (|a|, 0). Then <code>a · b = |a| · b<sub>x</sub> = |a| |b| cos θ</code>. Example: a = (2, 0) with the same b gives 2 · 1.5 + 0 · 2.6 = 3, and 2 · 3 · cos 60° = 3.</p>' },
      { title: 'Any direction: turn the picture', html: '<p>If a does not lie along x, turn both arrows together until it does (in 3D too). Turning changes no length and not the angle between them, so |a| |b| cos θ stays the same. The components change, but a · b does not: in the widget the two lines of the readout agreed wherever the arrows pointed.</p><p>The reason: <code>(a<sub>x</sub> + b<sub>x</sub>)² = a<sub>x</sub>² + 2 a<sub>x</sub>b<sub>x</sub> + b<sub>x</sub>²</code>, and the same for y and z. Add the lines up: <code>|a + b|² = |a|² + 2 (a · b) + |b|²</code>. So a · b can be computed from three lengths alone, and turning does not change lengths.</p>' },
    ] },
    { type: 'text', html: `<p>Turn the formula around and you can measure the angle between any two arrows: divide the dot product by both lengths to get cos θ, then let <code>Math.acos</code> turn the cosine back into an angle.</p>` },
    { type: 'math', formula: `θ = arccos( a · b / (|a| |b|) )        b · â = |b| cos θ  (the <span class="hb">projection</span>)`, legend: [
      ['arccos', 'the inverse of cosine: given the cosine, returns the angle (<code>Math.acos</code>, in radians; multiply by 180/π for degrees)'],
      ['â', 'a normalized'],
      ['b · â', 'the signed length of b\'s shadow along a ([[projection]])'],
    ], caption: 'Example: (1, 0, 0) and (1, 1, 0): dot = 1, lengths 1 and √2, cos θ = 0.7071, θ = 45°.' },
    { type: 'callout', kind: 'warn', title: 'Math.acos(1.0000000000000002) is NaN', html: `<p>Floating-point rounding can push <code>a · b / (|a| |b|)</code> a hair outside [−1, 1], for example when a and b are the same vector: <code>Math.sqrt(3) * Math.sqrt(3)</code> is 2.9999999999999996, not 3. <code>Math.acos</code> of anything above 1 is NaN, and NaN poisons every pixel it touches. Always clamp: <code>Math.acos(clamp(c, -1, 1))</code>.</p>` },
    { type: 'code', id: 'dot-angle', title: 'Dot product and angles', canvas: [320, 180],
      task: `<p>Write <code>dot(a, b)</code> for 3D vectors (it replaces the built-in one) and <code>angleBetween(a, b)</code>, which returns the angle in <b>degrees</b>, safely clamped. Then run: the picture colours every direction from the centre by its dot product with <code>AIM</code>: warm where it agrees with AIM, cool where it points away, black where it is perpendicular, with white lines every 15°.</p>`,
      starter: `function dot(a, b) {
  return 0;   // TODO: multiply matching components, add them up
}

function angleBetween(a, b) {
  // TODO: cos = dot / (length(a) * length(b)), clamp it to [-1, 1],
  //       Math.acos, then convert radians to degrees (* 180 / Math.PI)
  return 0;
}

log('dot', dot([1, 2, 3], [4, -5, 6]), ' angle', angleBetween([1, 0, 0], [1, 1, 0]));

const AIM = normalize([1, 0.5, 0]);
render((x, y) => {
  const v = normalize([x + 0.5 - width / 2, height / 2 - (y + 0.5), 0]);
  const k = dot(v, AIM);                                     // cos of the angle to AIM
  if (angleBetween(v, AIM) % 15 < 0.7) return [1, 1, 1];     // a line every 15 degrees
  return k > 0 ? [k, 0.45 * k, 0.1 * k] : [0.1 * -k, 0.35 * -k, -k];
}, { gamma: true });`,
      solution: `function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function angleBetween(a, b) {
  const c = dot(a, b) / (length(a) * length(b));
  const safe = Math.min(1, Math.max(-1, c));     // rounding can push c past 1
  return Math.acos(safe) * 180 / Math.PI;
}

log('dot', dot([1, 2, 3], [4, -5, 6]), ' angle', angleBetween([1, 0, 0], [1, 1, 0]));

const AIM = normalize([1, 0.5, 0]);
render((x, y) => {
  const v = normalize([x + 0.5 - width / 2, height / 2 - (y + 0.5), 0]);
  const k = dot(v, AIM);
  if (angleBetween(v, AIM) % 15 < 0.7) return [1, 1, 1];
  return k > 0 ? [k, 0.45 * k, 0.1 * k] : [0.1 * -k, 0.35 * -k, -k];
}, { gamma: true });`,
      hints: ['<code>return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];</code>', 'In <code>angleBetween</code>: <code>const c = dot(a, b) / (length(a) * length(b));</code> then <code>Math.min(1, Math.max(-1, c))</code>.', '<code>return Math.acos(safe) * 180 / Math.PI;</code>'],
      slots: [
        { find: `  return 0;   // TODO: multiply matching components, add them up`, options: ['return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];', 'return [a[0] * b[0], a[1] * b[1], a[2] * b[2]];', 'return a[0] * b[1] + a[1] * b[2] + a[2] * b[0];', 'return (a[0] + b[0]) * (a[1] + b[1]) * (a[2] + b[2]);'] },
        { find: `  // TODO: cos = dot / (length(a) * length(b)), clamp it to [-1, 1],
  //       Math.acos, then convert radians to degrees (* 180 / Math.PI)
  return 0;`, options: ['const c = dot(a, b) / (length(a) * length(b));\nconst safe = Math.min(1, Math.max(-1, c));\nreturn Math.acos(safe) * 180 / Math.PI;', 'const c = dot(a, b) / (length(a) * length(b));\nconst safe = Math.max(-1, c);\nreturn Math.acos(safe) * 180 / Math.PI;', 'const c = dot(a, b) / (length(a) * length(b));\nconst safe = Math.min(1, Math.max(-1, c));\nreturn Math.acos(safe) * Math.PI / 180;', 'const c = dot(a, b);\nconst safe = Math.min(1, Math.max(-1, c));\nreturn Math.acos(safe) * 180 / Math.PI;'] },
      ],
      check: `expect(near(dot([1, 2, 3], [4, -5, 6]), 12), 'dot([1,2,3], [4,-5,6]) = 4 - 10 + 18 = 12');
expect(near(dot([1, 0, 0], [0, 1, 0]), 0) && near(dot([2, 3, 0], [-3, 2, 5]), 0), 'perpendicular vectors have dot product 0');
expect(near(dot([0, 3, 4], [0, 3, 4]), 25), 'v · v = |v|²: (0,3,4)·(0,3,4) = 25');
expect(near(angleBetween([1, 0, 0], [0, 1, 0]), 90, 1e-6), 'x and y axes are 90 degrees apart');
expect(near(angleBetween([1, 0, 0], [1, 1, 0]), 45, 1e-6) && near(angleBetween([2, 0, 0], [-3, 0, 0]), 180, 1e-6), '(1,0,0) and (1,1,0): 45 degrees; opposite arrows: 180 degrees (lengths do not matter)');
const self = angleBetween([1, 1, 1], [1, 1, 1]);
expect(near(self, 0, 1e-4), 'the angle between a vector and itself is 0, not NaN (did you clamp?)');`,
    },
    { type: 'quiz', q: 'Two unit vectors make an angle of 60°. What is their dot product?', options: [
      '0.5',
      { text: '60', why: 'The dot product is a cosine (times the lengths), not an angle.' },
      { text: '0.866', why: 'That is sin 60° (or cos 30°).' },
      { text: '1', why: 'Only for vectors pointing exactly the same way (θ = 0°).' },
    ], answer: 0, explain: 'For unit vectors a · b = cos θ, and cos 60° = 0.5. Useful landmarks: 0° → 1, 60° → 0.5, 90° → 0, 120° → −0.5, 180° → −1.' },

    { type: 'h', text: 'Light hitting at an angle' },
    { type: 'text', html: `<p>Here is the first piece of real lighting physics. Hold a sheet of paper under a lamp. Facing the lamp, it is bright. Tilt it, and it gets dimmer, even though the lamp did not change. Why?</p>
<p>A beam of light carries a fixed amount of energy through its cross-section. When the beam hits a surface at a slant, that same energy is spread over a <b>larger patch</b> of surface, so each bit of the surface gets less. Call θ the angle by which the light is tilted away from head-on. The patch is then 1 / cos θ times longer, so each bit of surface gets cos θ times the light. At θ = 60° the patch is twice as long (1 / 0.5), and the surface is half as bright.</p>
<p>Every surface point has a [[normal]] n: a unit vector sticking straight out of it. With <b>l</b> the unit vector pointing from the surface <i>towards</i> the light, θ is the angle between n and l, and since both have length 1, cos θ is just n · l. This is Lambert's [[cosine law]].</p>` },
    { type: 'widget', title: 'A beam on a plank', caption: 'Drag the sun around the plank. The beam always has the same width (same energy), but its footprint on the plank grows as the light tilts. The patch at the bottom right shows the resulting brightness.', setup(el, api) {
      const st = { ang: 65 };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const C = [W * 0.45, H * 0.74], R = Math.min(W * 0.36, H * 0.6), bw = R * 0.32;
        geo = { C, R };
        const ink = api.css('--ink'), mute = api.css('--mute'), nrm = api.css('--nrm'), ray = api.css('--ray'), ok = api.css('--ok'), bad = api.css('--bad');
        const a = st.ang * Math.PI / 180, l = [Math.cos(a), Math.sin(a)];
        const S = p => [C[0] + p[0], C[1] - p[1]];
        g.fillStyle = mute; g.globalAlpha = 0.35; g.fillRect(C[0] - W * 0.4, C[1], W * 0.8, 10); g.globalAlpha = 1;
        api.line(g, [C[0] - W * 0.4, C[1]], [C[0] + W * 0.4, C[1]], ink, 2);
        const cosT = l[1];
        const q = [-l[1], l[0]];
        const sun = S([l[0] * R, l[1] * R]);
        if (cosT > 0.02) {
          const xs = [];
          for (let i = 0; i <= 6; i++) {
            const s = (i / 6 - 0.5) * bw;
            const P0 = [l[0] * R * 0.92 + q[0] * s, l[1] * R * 0.92 + q[1] * s];
            const t = P0[1] / l[1], hit = [P0[0] - l[0] * t, 0];
            api.arrow(g, S(P0), S(hit), ray, 1.6);
            xs.push(hit[0]);
          }
          const x0 = Math.min(...xs), x1 = Math.max(...xs);
          g.fillStyle = ray; g.globalAlpha = 0.5; g.fillRect(C[0] + x0, C[1] - 3, x1 - x0, 6); g.globalAlpha = 1;
          api.text(g, 'footprint', C[0] + (x0 + x1) / 2, C[1] + 22, ray, 'center', 12, 700);
        }
        api.arrow(g, C, S([0, R * 0.4]), nrm, 3);
        api.text(g, 'n', C[0] + 10, C[1] - R * 0.4, nrm, 'left', 14, 700);
        api.arrow(g, C, S([l[0] * R * 0.4, l[1] * R * 0.4]), ok, 3);
        api.text(g, 'l', S([l[0] * R * 0.45, l[1] * R * 0.45])[0] + 8, S([l[0] * R * 0.45, l[1] * R * 0.45])[1], ok, 'left', 14, 700);
        api.circle(g, sun, 13, '#c98a00', '#f5b301', 2);
        const k = Math.max(0, cosT), sv = Math.round(255 * api.v.toSRGB(k));
        const pw = Math.min(90, W * 0.14);
        g.fillStyle = `rgb(${sv},${Math.round(sv * 0.97)},${Math.round(sv * 0.9)})`; g.fillRect(W - pw - 14, H - pw - 14, pw, pw);
        g.strokeStyle = api.css('--line'); g.strokeRect(W - pw - 14 + 0.5, H - pw - 14 + 0.5, pw - 1, pw - 1);
        api.text(g, 'brightness ' + k.toFixed(2), W - pw / 2 - 14, H - pw - 26, k > 0 ? ink : bad, 'center', 12, 700);
        const th = Math.acos(Math.max(-1, Math.min(1, cosT))) * 180 / Math.PI;
        if (ro) ro.innerHTML = `angle between n and l: θ = <b>${th.toFixed(0)}°</b> · n · l = cos θ = <b>${cosT.toFixed(3)}</b><br>` + (cosT > 0.02 ? `the beam's footprint is 1 / cos θ = <b>${(1 / cosT).toFixed(2)}×</b> its width, so each bit of plank gets <b>${(cosT * 100).toFixed(0)}%</b> of the light it would get facing the sun` : `<span style="color:var(--bad)">n · l ≤ 0: the sun is level with or behind the plank. It receives nothing: brightness = max(0, n · l) = 0</span>`);
      }, { height: 340 });
      api.drag(f, () => geo ? [{ x: geo.C[0] + Math.cos(st.ang * Math.PI / 180) * geo.R, y: geo.C[1] - Math.sin(st.ang * Math.PI / 180) * geo.R, set(x, y) { st.ang = Math.atan2(geo.C[1] - y, x - geo.C[0]) * 180 / Math.PI; } }] : []);
      const c = api.controls(el);
      c.button({ label: 'sun overhead', onClick: () => { st.ang = 90; f.redraw(); } });
      c.button({ label: 'θ = 60°', onClick: () => { st.ang = 30; f.redraw(); } });
      c.button({ label: 'sun below the horizon', onClick: () => { st.ang = -20; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'math', formula: `brightness = max(0, <span class="hb">n</span> · <span class="hl">l</span>) = max(0, cos θ)`, legend: [
      ['n', 'the surface [[normal]], unit length'],
      ['l', 'unit vector from the surface point towards the light'],
      ['max(0, …)', 'a light behind the surface (n · l < 0) contributes nothing, not negative light'],
    ], caption: 'This one line is the diffuse ("matte") shading of almost every renderer since the 1970s. In lesson 7 it becomes real shading with colours and shadows; in the path tracer it reappears as the cos θ in the rendering equation.' },
    { type: 'callout', kind: 'history', title: 'Johann Heinrich Lambert, 1760', html: `<p>Lambert, a Swiss-German polymath who also proved that π is irrational, described this cosine law in <i>Photometria</i> (1760), one of the first books to measure light quantitatively, with no instrument better than his own eyes comparing patches of light. A surface that scatters light equally in all directions is still called "Lambertian" today.</p>` },
    { type: 'quiz', q: 'For a surface point, n · l = −0.4. How much light does it get from that lamp?', options: [
      { text: '−0.4: it gets darker than black', why: 'Light cannot be negative. A negative value means the lamp is on the other side of the surface.' },
      { text: '0.4: only the size matters', why: 'The sign matters: negative means the light hits the back side. Taking the absolute value would light the back of every object.' },
      'None: the lamp is behind the surface, so brightness = max(0, −0.4) = 0',
    ], answer: 2, explain: 'A negative dot product means the angle is more than 90°: the light is behind the surface (for example, the dark side of the moon). Clamping with max(0, …) is part of the law.' },

    { type: 'h', text: 'The cross product: a perpendicular out of two arrows' },
    { type: 'text', html: `<p>The second product takes two 3D vectors and returns a <b>vector</b>. The [[cross product]] a × b is [[perpendicular]] to both a and b. That is exactly what we need to find the direction a surface faces from two edges lying in it (the normal of a triangle), or to build a camera's "right" direction from its "forward" and "up" in the next lesson.</p>
<p>See it first. Drag the two arrows and watch the orange one: whatever you do, it stands at a right angle to both.</p>` },
    { type: 'widget', title: 'a × b in 3D', caption: 'a (blue) and b (violet) lie on the floor; drag their tips. The slider lifts b off the floor. Orange is a × b, always perpendicular to both; its length equals the shaded area. Drag empty space to orbit.', setup(el, api) {
      const V = { yaw: -0.55, pitch: 0.5, cx: 0, cy: 0, s: 1 };
      const st = { a: [1.6, 0, 0.3], b: [0.3, 0, -1.3], swap: false };
      let ro;
      const cr = api.v.cross;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        V.cx = W / 2; V.cy = H * 0.6; V.s = Math.min(W, H) / 6.5;
        axes3(api, g, V, 2, true);
        const nrm = api.css('--nrm'), vio = api.css('--vio'), ray = api.css('--ray'), mute = api.css('--mute');
        const [A, B] = st.swap ? [st.b, st.a] : [st.a, st.b];
        const c = cr(A, B);
        const quad = [[0, 0, 0], A, [A[0] + B[0], A[1] + B[1], A[2] + B[2]], B].map(p => P3(V, p));
        g.fillStyle = vio; g.globalAlpha = 0.18; g.beginPath(); quad.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.globalAlpha = 1;
        api.line(g, quad[1], quad[2], vio, 1, [3, 3]); api.line(g, quad[3], quad[2], vio, 1, [3, 3]);
        const O = P3(V, [0, 0, 0]);
        api.line(g, P3(V, st.b), P3(V, [st.b[0], 0, st.b[2]]), mute, 1, [2, 3]);
        api.arrow(g, O, P3(V, st.a), nrm, 3);
        api.arrow(g, O, P3(V, st.b), vio, 3);
        api.arrow(g, O, P3(V, c), ray, 3.5);
        api.knob(g, P3(V, st.a), nrm); api.knob(g, P3(V, st.b), vio);
        api.text(g, 'a', P3(V, st.a)[0] + 12, P3(V, st.a)[1] + 12, nrm, 'left', 14, 700);
        api.text(g, 'b', P3(V, st.b)[0] + 12, P3(V, st.b)[1] + 12, vio, 'left', 14, 700);
        const tip = P3(V, c);
        api.text(g, st.swap ? 'b × a' : 'a × b', tip[0] + 10, tip[1] - 10, ray, 'left', 14, 700);
        const la = api.v.length(A), lb = api.v.length(B), lc = api.v.length(c);
        const th = Math.acos(Math.max(-1, Math.min(1, api.v.dot(A, B) / (la * lb || 1))));
        const comp = [['x', 1, 2], ['y', 2, 0], ['z', 0, 1]].map(([n, i, j], k) => `${n}: ${f2(A[i])}·${f2(B[j])} − ${f2(A[j])}·${f2(B[i])} = <b>${f3(c[k])}</b>`).join(' · ');
        if (ro) ro.innerHTML = `${st.swap ? 'b × a' : 'a × b'} = ${v3s(A)} × ${v3s(B)} = <b>${v3s(c)}</b><br><span style="color:var(--mute)">${comp}</span><br>length ${f3(lc)} = |a| |b| sin θ = ${f3(la)} · ${f3(lb)} · sin ${(th * 180 / Math.PI).toFixed(1)}° = ${f3(la * lb * Math.sin(th))} = the shaded area<br><span style="color:var(--mute)">check perpendicular: (a × b) · a = ${f3(api.v.dot(c, A))}, (a × b) · b = ${f3(api.v.dot(c, B))}</span>`;
      }, { height: 380 });
      const lim = p => { const l = Math.hypot(p[0], p[2]); return l > 2 ? [p[0] * 2 / l, p[1], p[2] * 2 / l] : p; };
      orbit3(f, V, () => [
        { x: P3(V, st.a)[0], y: P3(V, st.a)[1], set(x, y) { const p = unP3(V, x, y, 0); if (p) st.a = lim(p); } },
        { x: P3(V, st.b)[0], y: P3(V, st.b)[1], set(x, y) { const p = unP3(V, x, y, st.b[1]); if (p) st.b = lim(p); } },
      ]);
      const c = api.controls(el);
      c.slider({ label: 'lift b (its y)', min: -1.5, max: 1.5, step: 0.05, value: 0, onInput: v => { st.b = [st.b[0], v, st.b[2]]; f.redraw(); } });
      c.check({ label: 'swap the order: b × a', value: false, onChange: v => { st.swap = v; f.redraw(); } });
      c.button({ label: 'reset view', onClick: () => { V.yaw = -0.55; V.pitch = 0.5; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>The second line of the readout is how each component was computed. Written out:</p>` },
    { type: 'math', formula: `a × b = ( a<sub>y</sub>b<sub>z</sub> − a<sub>z</sub>b<sub>y</sub>,
          a<sub>z</sub>b<sub>x</sub> − a<sub>x</sub>b<sub>z</sub>,
          a<sub>x</sub>b<sub>y</sub> − a<sub>y</sub>b<sub>x</sub> )`, legend: [
      ['a × b', '"a cross b": a new vector perpendicular to both'],
      ['the three lines', 'the x, y and z components of the result. The x component uses only y and z; the y component only z and x; the z component only x and y'],
    ], caption: 'Example: (1, 0, 0) × (0, 1, 0) = (0·0 − 0·1, 0·0 − 1·0, 1·1 − 0·0) = (0, 0, 1). x cross y is z.' },
    { type: 'callout', kind: 'tip', title: 'Remembering the formula', html: `<p>Each component skips its own letter and uses the next two in the cycle x → y → z → x. For the x component: "y z minus z y". For y: "z x minus x z". For z: "x y minus y x". Some people remember it as <b>xyzzy</b>: x = <b>yz</b> − <b>zy</b>, and then shift every letter.</p>` },
    { type: 'text', html: `<p>The third line of the readout gave the length. Like the dot product had a cosine, the cross product has a sine: the vertical shadow from the circle at the start of this lesson.</p>` },
    { type: 'math', formula: `|a × b| = |a| |b| <span class="hl">sin θ</span>         b × a = −(a × b)         a × a = 0`, legend: [
      ['sin θ', 'the sine of the angle between a and b: 0 when parallel, 1 when perpendicular'],
      ['|a × b|', 'the length of a × b. It equals the area of the parallelogram with sides a and b (the shaded shape in the widget): base |a| times height |b| sin θ'],
      ['b × a', 'swapping the order makes the result point the opposite way'],
      ['a × a = 0', 'an arrow crossed with itself gives the zero vector (0, 0, 0)'],
    ], caption: 'Parallel vectors give the zero vector: there is no unique perpendicular to a single line. That is the failure case to watch for when building frames.' },
    { type: 'steps', title: 'The right-hand rule', items: [
      { title: 'Hand along a', html: '<p>Hold out your right hand flat, fingers pointing along a.</p>' },
      { title: 'Curl towards b', html: '<p>Curl your fingers towards b, through the smaller angle between them.</p>' },
      { title: 'Thumb = a × b', html: '<p>Your thumb points along a × b. In the widget: if b is counter-clockwise from a seen from above, a × b points up. Swap them (tick the box): the curl reverses and so does the thumb.</p>' },
      { title: 'Why right-handed matters', html: '<p>The formula itself does not know about hands. It produces x × y = z, and in our right-handed coordinates z points towards you, which matches the right hand. In a left-handed system (Unity) the very same formula matches the left hand. Mixing conventions flips normals inside out.</p>' },
    ] },
    { type: 'code', id: 'cross', title: 'Write the cross product', canvas: [320, 180],
      task: `<p>Write <code>cross(a, b)</code> using the formula above (it replaces the built-in one). The picture then uses it to turn every direction pointing out from the centre into the perpendicular direction going <i>around</i> it: <code>cross(out, [0, 0, 1])</code>. Colours show that perpendicular's x and y components: a whirlpool.</p>`,
      starter: `function cross(a, b) {
  // TODO: [ay*bz - az*by,  az*bx - ax*bz,  ax*by - ay*bx]
  return [0, 0, 0];
}

log('x × y =', cross([1, 0, 0], [0, 1, 0]));

render((x, y) => {
  const out = normalize([x + 0.5 - width / 2, height / 2 - (y + 0.5), 0]);   // away from the centre
  const around = cross(out, [0, 0, 1]);                                      // perpendicular: circles
  const r = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2);
  const stripes = 0.6 + 0.4 * Math.cos(r * 0.25 + Math.atan2(around[1], around[0]) * 3);
  return [(0.5 + 0.5 * around[0]) * stripes, (0.5 + 0.5 * around[1]) * stripes, 0.6 * stripes];
}, { gamma: true });`,
      solution: `function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],   // x: uses y and z
    a[2] * b[0] - a[0] * b[2],   // y: uses z and x
    a[0] * b[1] - a[1] * b[0],   // z: uses x and y
  ];
}

log('x × y =', cross([1, 0, 0], [0, 1, 0]));

render((x, y) => {
  const out = normalize([x + 0.5 - width / 2, height / 2 - (y + 0.5), 0]);
  const around = cross(out, [0, 0, 1]);
  const r = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2);
  const stripes = 0.6 + 0.4 * Math.cos(r * 0.25 + Math.atan2(around[1], around[0]) * 3);
  return [(0.5 + 0.5 * around[0]) * stripes, (0.5 + 0.5 * around[1]) * stripes, 0.6 * stripes];
}, { gamma: true });`,
      hints: ['Three components, each a difference of two products: <code>[a[1] * b[2] - a[2] * b[1], …, …]</code>.', 'The second one is <code>a[2] * b[0] - a[0] * b[2]</code> (z x minus x z), the third <code>a[0] * b[1] - a[1] * b[0]</code>.'],
      slots: [
        { find: `  // TODO: [ay*bz - az*by,  az*bx - ax*bz,  ax*by - ay*bx]
  return [0, 0, 0];`, options: ['return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];', 'return [a[2] * b[1] - a[1] * b[2], a[0] * b[2] - a[2] * b[0], a[1] * b[0] - a[0] * b[1]];', 'return [a[1] * b[2] - a[2] * b[1], a[0] * b[2] - a[2] * b[0], a[0] * b[1] - a[1] * b[0]];', 'return [a[1] * b[2] + a[2] * b[1], a[2] * b[0] + a[0] * b[2], a[0] * b[1] + a[1] * b[0]];'] },
      ],
      check: `expect(near(cross([1, 0, 0], [0, 1, 0]), [0, 0, 1]), 'x × y = z');
expect(near(cross([0, 1, 0], [0, 0, 1]), [1, 0, 0]) && near(cross([0, 0, 1], [1, 0, 0]), [0, 1, 0]), 'y × z = x and z × x = y');
expect(near(cross([0, 1, 0], [1, 0, 0]), [0, 0, -1]), 'swapping the order flips the result: y × x = -z');
expect(near(cross([1, 2, 3], [4, 5, 6]), [-3, 6, -3]), '(1,2,3) × (4,5,6) = (-3, 6, -3)');
const c = cross([1, 2, 3], [-2, 0.5, 4]);
expect(near(dot(c, [1, 2, 3]), 0) && near(dot(c, [-2, 0.5, 4]), 0), 'the result is perpendicular to both inputs');
expect(near(length(cross([2, 0, 0], [1, 3, 0])), 6) && near(cross([1, 2, 3], [2, 4, 6]), [0, 0, 0]), 'its length is the parallelogram area (2 · 3 = 6), and parallel vectors give zero');`,
    },
    { type: 'callout', kind: 'history', title: 'Carved into a bridge', html: `<p>On 16 October 1843, William Rowan Hamilton, walking along a canal in Dublin, suddenly saw how to multiply in 3D and carved <code>i² = j² = k² = ijk = −1</code> into Brougham Bridge. His quaternions multiply two "pure" 3D vectors into a scalar part, minus our dot product, and a vector part, our cross product. Forty years later Gibbs and Heaviside split them into the two separate products you just wrote. Quaternions survived anyway: they are how games and animation tools store rotations.</p>` },
    { type: 'quiz', q: 'a × b points straight up, (0, 2, 0). What is b × a?', options: [
      { text: '(0, 2, 0): order does not matter', why: 'That is true for the dot product, but the cross product flips sign when the order flips.' },
      '(0, −2, 0)',
      { text: '(0, 0, 0)', why: 'Zero comes from crossing parallel vectors, not from swapping order.' },
      { text: 'It depends on the angle', why: 'For any a and b, b × a = −(a × b) exactly.' },
    ], answer: 1, explain: 'Swapping the order reverses the curl of your fingers, so the thumb flips: b × a = −(a × b). Same length (same area), opposite direction.' },

    { type: 'h', text: 'A private coordinate frame for every surface point' },
    { type: 'text', html: `<p>Later in the course, at each surface point, the path tracer will pick a random direction to bounce light into, for example "30° away from the normal, towards the north-east". Such directions are easy to write in a <i>local</i> frame where the normal is the z axis. To use them, we need two more axes lying flat on the surface: a tangent t and a bitangent b, so that (t, b, n) is an [[orthonormal basis]], a tiny private x, y, z for that point.</p>
<p>Given only n, how do we find t and b? Cross products, twice. Take any helper arrow that does not point along n. Its cross product with n is perpendicular to n: normalized, that is t. Then n × t is perpendicular to both n and t: that is b. Steer n below and watch the frame follow.</p>` },
    { type: 'widget', title: 'Build a frame around n', caption: 'Steer the normal n (blue) with the sliders. Red is t, green is b; the square is the tangent plane they span. Switch to the naive helper and point n straight up to see the frame collapse. Drag to orbit.', setup(el, api) {
      const V = { yaw: -0.6, pitch: 0.4, cx: 0, cy: 0, s: 1 };
      const st = { az: 30, el: 40, naive: false };
      let ro;
      const cr = api.v.cross, dt = api.v.dot, ln = api.v.length;
      const nrmz = a => { const l = ln(a); return [a[0] / l, a[1] / l, a[2] / l]; };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        V.cx = W / 2; V.cy = H * 0.58; V.s = Math.min(W, H) / 5.2;
        axes3(api, g, V, 1, true);
        const a = st.az * Math.PI / 180, e = st.el * Math.PI / 180;
        const n = Math.abs(st.el) >= 89.99 ? [0, Math.sign(st.el), 0] : [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
        const helper = st.naive ? [0, 1, 0] : (Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]);
        const raw = cr(helper, n), rl = ln(raw);
        const t = nrmz(raw), b = cr(n, t);
        const okFrame = isFinite(t[0]) && isFinite(b[0]);
        const nrm = api.css('--nrm'), bad = api.css('--bad'), ok = api.css('--ok'), mute = api.css('--mute'), vio = api.css('--vio');
        const O = P3(V, [0, 0, 0]);
        api.arrow(g, O, P3(V, helper.map(v => v * 1.3)), vio, 1.5);
        api.text(g, 'helper', P3(V, helper.map(v => v * 1.3))[0] + 8, P3(V, helper.map(v => v * 1.3))[1] + 10, vio, 'left', 11, 600);
        if (okFrame) {
          const sq = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => P3(V, [0.6 * (i * t[0] + j * b[0]), 0.6 * (i * t[1] + j * b[1]), 0.6 * (i * t[2] + j * b[2])]));
          g.fillStyle = mute; g.globalAlpha = 0.16; g.beginPath(); sq.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.globalAlpha = 1;
          api.arrow(g, O, P3(V, t), bad, 3); api.text(g, 't', P3(V, t)[0] + 8, P3(V, t)[1] - 8, bad, 'left', 14, 700);
          api.arrow(g, O, P3(V, b), ok, 3); api.text(g, 'b', P3(V, b)[0] + 8, P3(V, b)[1] - 8, ok, 'left', 14, 700);
        }
        api.arrow(g, O, P3(V, n), nrm, 3.5); api.text(g, 'n', P3(V, n)[0] + 8, P3(V, n)[1] - 8, nrm, 'left', 14, 700);
        if (ro) ro.innerHTML = `n = ${v3s(n)} · helper = ${v3s(helper)} · |helper × n| = <b>${f3(rl)}</b>${rl < 0.05 ? ' <span style="color:var(--bad)">(almost parallel!)</span>' : ''}<br>` +
          (okFrame ? `t = ${v3s(t)}, b = ${v3s(b)}<br>t·b = ${f3(dt(t, b))}, t·n = ${f3(dt(t, n))}, b·n = ${f3(dt(b, n))} · |t| = ${f3(ln(t))}, |b| = ${f3(ln(b))} · t × b = ${v3s(cr(t, b))}` : `<span style="color:var(--bad)">t = ${t.map(String).join(', ')}: helper × n is the zero vector, normalizing divides by 0. The frame collapses into NaN.</span>`);
      }, { height: 380 });
      orbit3(f, V);
      const c = api.controls(el);
      c.slider({ label: 'n: turn around', min: 0, max: 360, step: 1, value: st.az, format: v => v.toFixed(0) + '°', onInput: v => { st.az = v; f.redraw(); } });
      c.slider({ label: 'n: tilt up / down', min: -90, max: 90, step: 1, value: st.el, format: v => v.toFixed(0) + '°', onInput: v => { st.el = v; f.redraw(); } });
      c.select({ label: 'helper', value: 'robust', options: [['robust', 'pick an axis far from n'], ['naive', 'always (0, 1, 0)']], onChange: v => { st.naive = v === 'naive'; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>The naive helper failed when n pointed along it: crossing two parallel arrows gives the zero vector, and normalizing zero gives NaN. So pick the helper depending on n. The whole recipe:</p>` },
    { type: 'math', formula: `helper = (1, 0, 0), or (0, 1, 0) if |n<sub>x</sub>| > 0.9
<span class="hl">t</span> = normalize( helper × n )
<span class="hb">b</span> = n × <span class="hl">t</span>`, legend: [
      ['n', 'the normal, a unit vector'],
      ['|n<sub>x</sub>|', 'the x component of n without its sign (<code>Math.abs(n[0])</code>). Above 0.9 means n points almost along the x axis, left or right'],
      ['helper', 'any vector not parallel to n; we pick an axis that is far from n'],
      ['t', 'tangent: perpendicular to n (and to the helper), normalized. Not the distance t along a ray; the letter is reused'],
      ['b', 'bitangent: perpendicular to both n and t; already unit length, because n and t are perpendicular and both have length 1'],
    ], caption: 'In code: onb(n) returns [t, b]. Then cross(t, b) = n: the frame is right-handed, like x, y, z. The readout of the widget checks all of this with live numbers.' },
    { type: 'code', id: 'onb', title: 'onb(n): a frame from one vector', canvas: [320, 180],
      prelude: DC3,
      task: `<p>Write <code>onb(n)</code>: given a unit normal <code>n</code>, return <code>[t, b]</code> such that t, b and n are all unit length, all mutually perpendicular, and <code>cross(t, b)</code> equals <code>n</code> (right-handed). It must work for <b>every</b> n, including straight up, straight down and <code>(0, 0, −1)</code>. This exact function comes back later in the course, when the path tracer samples bounce directions around a normal.</p>
<p>The drawing combs a sphere: at many points it draws your t (red) and b (green) flat on the surface.</p>`,
      starter: `function onb(n) {
  // TODO: 1) pick a helper axis that is not (nearly) parallel to n
  //       2) t = normalize(cross(helper, n))
  //       3) b = cross(n, t)
  const t = [1, 0, 0];
  const b = [0, 1, 0];
  return [t, b];
}

draw((ctx, w, h) => {
  ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
  const R = 0.42 * h, cx = w / 2, cy = h / 2;
  ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const u = i / 6.5, v = j / 6.5;
    if (u * u + v * v > 1) continue;
    const n = [u, v, Math.sqrt(1 - u * u - v * v)];      // a point on the front of a sphere
    const [t, b] = onb(n);
    const px = cx + u * R, py = cy - v * R, L = 9;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff6b5a'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + t[0] * L, py - t[1] * L); ctx.stroke();
    ctx.strokeStyle = '#3fd089'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + b[0] * L, py - b[1] * L); ctx.stroke();
  }
});`,
      solution: `function onb(n) {
  // an axis far from n: (1,0,0) unless n is close to the x axis
  const helper = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t = normalize(cross(helper, n));   // perpendicular to n
  const b = cross(n, t);                   // perpendicular to both, already unit length
  return [t, b];
}

draw((ctx, w, h) => {
  ctx.fillStyle = '#0b0c10'; ctx.fillRect(0, 0, w, h);
  const R = 0.42 * h, cx = w / 2, cy = h / 2;
  ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const u = i / 6.5, v = j / 6.5;
    if (u * u + v * v > 1) continue;
    const n = [u, v, Math.sqrt(1 - u * u - v * v)];
    const [t, b] = onb(n);
    const px = cx + u * R, py = cy - v * R, L = 9;
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff6b5a'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + t[0] * L, py - t[1] * L); ctx.stroke();
    ctx.strokeStyle = '#3fd089'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + b[0] * L, py - b[1] * L); ctx.stroke();
  }
});`,
      hints: ['Helper: <code>const helper = Math.abs(n[0]) &gt; 0.9 ? [0, 1, 0] : [1, 0, 0];</code>', '<code>const t = normalize(cross(helper, n));</code>', 'Then <code>const b = cross(n, t);</code> (in this order, so that cross(t, b) = n).'],
      slots: [
        { find: `  // TODO: 1) pick a helper axis that is not (nearly) parallel to n
  //       2) t = normalize(cross(helper, n))
  //       3) b = cross(n, t)
  const t = [1, 0, 0];
  const b = [0, 1, 0];`, options: ['const helper = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = normalize(cross(helper, n));\nconst b = cross(n, t);', 'const helper = Math.abs(n[1]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = normalize(cross(helper, n));\nconst b = cross(n, t);', 'const helper = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = normalize(cross(helper, n));\nconst b = cross(t, n);', 'const helper = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];\nconst t = cross(helper, n);\nconst b = cross(n, t);'] },
      ],
      check: `expect(typeof onb === 'function', 'onb(n) is defined');
const ns = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], normalize([1, 2, 3]), normalize([-0.3, 0.95, 0.1]), normalize([0.99, 0.01, 0.1]), normalize([0.2, -0.5, -0.8])];
const bad = (test) => ns.filter(n => { const r = onb(n); return !Array.isArray(r) || !test(r[0], r[1], n); }).map(n => '(' + n.map(v => +v.toFixed(2)).join(', ') + ')');
const fin = v => v.every(isFinite);
let b1 = bad((t, b) => fin(t) && fin(b));
expect(!b1.length, 'no NaN for any normal' + (b1.length ? '; NaN for n = ' + b1.join(' ') : ''));
b1 = bad((t, b) => near(length(t), 1) && near(length(b), 1));
expect(!b1.length, 't and b have length 1' + (b1.length ? '; wrong for n = ' + b1.join(' ') : ''));
b1 = bad((t, b, n) => near(dot(t, n), 0) && near(dot(b, n), 0));
expect(!b1.length, 't and b are perpendicular to n (lie flat on the surface)' + (b1.length ? '; wrong for n = ' + b1.join(' ') : ''));
b1 = bad((t, b) => near(dot(t, b), 0));
expect(!b1.length, 't and b are perpendicular to each other' + (b1.length ? '; wrong for n = ' + b1.join(' ') : ''));
b1 = bad((t, b, n) => near(cross(t, b), n));
expect(!b1.length, 'the frame is right-handed: cross(t, b) = n' + (b1.length ? '; wrong for n = ' + b1.join(' ') : ''));`,
    },
    { type: 'callout', kind: 'nerd', title: 'You cannot comb a hairy ball', html: `<p>Look closely at the combed sphere: somewhere the red ticks suddenly jump. That is not a bug you can fix. The <b>hairy ball theorem</b> (Poincaré, 1885; extended to higher dimensions by Brouwer in 1912) says no continuous choice of tangent direction exists over a whole sphere: every onb(n) recipe has a seam somewhere. Ours switches helper at |n<sub>x</sub>| = 0.9. Production renderers use a clever branch-light formula by Duff, Burgess, Christensen, Hery, Kensler, Liani and Villemin (Pixar, 2017), improving on Frisvad (2012). With <code>s = sign(n<sub>z</sub>)</code>, <code>a = −1 / (s + n<sub>z</sub>)</code>, <code>k = n<sub>x</sub> n<sub>y</sub> a</code>: t = (1 + s n<sub>x</sub>² a, s k, −s n<sub>x</sub>), b = (k, s + n<sub>y</sub>² a, −n<sub>y</sub>). Its seam sits at n<sub>z</sub> = 0, where s flips.</p>` },
    { type: 'quiz', q: 'Why does onb(n) choose its helper vector depending on n, instead of always using (0, 1, 0)?', options: [
      { text: 'To make the frame left-handed for some normals', why: 'Both helpers produce right-handed frames with t = normalize(helper × n), b = n × t.' },
      'Because helper × n is zero (or tiny and imprecise) when the helper is parallel to n, so t cannot be normalized',
      { text: 'Because (0, 1, 0) is not a unit vector', why: 'It is: its length is 1.' },
      { text: 'For speed', why: 'The branch costs time; it exists for correctness.' },
    ], answer: 1, explain: 'The cross product of parallel vectors is the zero vector (sin 0° = 0). For a floor, n = (0, 1, 0), the naive helper gives t = 0 / 0 = NaN, and every bounce off the floor would turn into NaN pixels.' },

    { type: 'h', text: 'Your first 3D-looking image' },
    { type: 'text', html: `<p>Time to put it together. Look at a sphere of radius 1 from far away down the −z axis. On screen you see a disc; each pixel inside it sees one point of the sphere's front half. Which point, and which way does it face? Cut the sphere in half and look from the side.</p>` },
    { type: 'widget', title: 'A slice through the sphere', caption: 'Side view of the sphere cut through its middle. The camera is at the top, looking down. Move the pixel\'s ray across with the slider or drag the knob; blue is the normal at the point the ray hits.', setup(el, api) {
      const st = { u: 0.6 };
      let ro, geo = null;
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const R = Math.min(W * 0.32, H * 0.34), C = [W / 2, H * 0.64];
        geo = { R, C };
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), line = api.css('--line');
        api.line(g, [C[0] - R * 1.4, C[1]], [C[0] + R * 1.4, C[1]], mute, 1);
        api.text(g, 'u →', C[0] + R * 1.4, C[1] + 14, mute, 'right', 11);
        api.text(g, 'z ↑ (towards the camera)', C[0] + 6, 14, mute, 'left', 11);
        api.line(g, [C[0], C[1] + R * 0.5], [C[0], 22], mute, 1, [2, 4]);
        g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(C[0], C[1], R, Math.PI, 2 * Math.PI); g.stroke();
        g.setLineDash([4, 5]); g.strokeStyle = line; g.beginPath(); g.arc(C[0], C[1], R, 0, Math.PI); g.stroke(); g.setLineDash([]);
        api.text(g, 'front half', C[0] - R * 0.72, C[1] - R * 0.86, ink, 'right', 11, 600);
        const u = st.u, x = C[0] + u * R, r2 = u * u;
        if (r2 <= 1) {
          const z = Math.sqrt(1 - r2), P = [x, C[1] - z * R];
          api.line(g, [x, 22], P, ray, 2.5);
          api.line(g, C, P, mute, 1.5, [4, 4]);
          api.line(g, [x, C[1]], P, ok, 3);
          api.text(g, 'z = ' + z.toFixed(2), x + (u >= 0 ? 8 : -8), C[1] - z * R / 2, ok, u >= 0 ? 'left' : 'right', 12, 700);
          api.arrow(g, P, [P[0] + u * R * 0.5, P[1] - z * R * 0.5], nrm, 3);
          api.text(g, 'n', P[0] + u * R * 0.55 + 6, P[1] - z * R * 0.55, nrm, 'left', 14, 700);
          api.knob(g, P, ray);
          if (ro) ro.innerHTML = `the pixel sits at u = <b>${u.toFixed(2)}</b> across the disc · every point of the sphere is 1 from its centre, so u² + z² = 1<br>z = √(1 − u²) = √(1 − ${r2.toFixed(3)}) = √${(1 - r2).toFixed(3)} = <b>${z.toFixed(3)}</b> <span style="color:var(--mute)">(how far the surface bulges towards the camera)</span><br>normal n = the hit point itself = (${u.toFixed(2)}, 0, ${z.toFixed(2)}), length ${Math.hypot(u, z).toFixed(3)} <span style="color:var(--mute)">(this slice is the row v = 0)</span>`;
        } else {
          api.line(g, [x, 22], [x, H - 8], ray, 2, [5, 4]);
          api.knob(g, [x, C[1]], ray);
          if (ro) ro.innerHTML = `u = <b>${u.toFixed(2)}</b> → u² = ${r2.toFixed(3)} &gt; 1 → 1 − u² = ${(1 - r2).toFixed(3)} is negative and has no square root: <b>the ray passes beside the sphere</b>`;
        }
      }, { height: 320 });
      let sl;
      api.drag(f, () => geo ? [{ x: geo.C[0] + st.u * geo.R, y: st.u * st.u <= 1 ? geo.C[1] - Math.sqrt(1 - st.u * st.u) * geo.R : geo.C[1], set(x) { st.u = Math.max(-1.3, Math.min(1.3, Math.round((x - geo.C[0]) / geo.R * 100) / 100)); if (sl) sl.set(st.u); } }] : []);
      const c = api.controls(el);
      sl = c.slider({ label: 'pixel position u', min: -1.3, max: 1.3, step: 0.01, value: st.u, format: v => v.toFixed(2), onInput: v => { st.u = v; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'text', html: `<p>The same works in both screen directions. If the pixel sits at position (u, v) relative to the disc's centre (scaled so the disc has radius 1), the point it sees is at <code>(u, v, z)</code> with <code>u² + v² + z² = 1</code>, so <code>z = √(1 − u² − v²)</code>, positive because the front faces the camera, which is towards +z.</p>
<p>And the normal is free: for a sphere of radius 1 centred at the origin, the normal at a surface point is that point itself, sticking straight out from the centre. Lambert does the rest.</p>` },
    { type: 'math', formula: `n = ( <span class="hl">u</span>, <span class="hb">v</span>, √(1 − u² − v²) )         brightness = max(0, n · l̂)`, legend: [
      ['u, v', 'pixel position relative to the disc centre, divided by the disc radius; v grows upwards'],
      ['√(1 − u² − v²)', 'how far the surface bulges towards the camera at that pixel (1 at the centre, 0 at the rim)'],
      ['l̂', 'unit vector towards the light'],
    ], caption: 'Outside the disc, u² + v² > 1 and the square root would be of a negative number: the pixel misses the sphere.' },
    { type: 'widget', title: 'Move the sun around a sphere', caption: 'Drag the sun. Over the disc, the light comes from the front; drag it outside the disc and it moves behind the sphere, leaving a crescent, like the phases of the moon. Drag the small ring to read the normal and n · l at any point.', setup(el, api) {
      const st = { sun: [0.45, 0.5], probe: [-0.2, 0.25], amb: false, normals: false };
      const off = document.createElement('canvas'), octx = off.getContext('2d');
      let ro, geo = null;
      const lightDir = s => {
        const r = Math.hypot(s[0], s[1]);
        if (r < 1e-6) return [0, 0, 1];
        const al = Math.min(2, r) * Math.PI / 2;
        return [Math.sin(al) * s[0] / r, Math.sin(al) * s[1] / r, Math.cos(al)];
      };
      const f = api.fig(el, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        const R = Math.min(W * 0.2, H * 0.24), C = [W / 2, H / 2];
        geo = { R, C };
        const l = lightDir(st.sun);
        const N = 150;
        off.width = N; off.height = N;
        const img = octx.createImageData(N, N);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const u = (i + 0.5) / N * 2 - 1, v = 1 - (j + 0.5) / N * 2, r2 = u * u + v * v, k = (j * N + i) * 4;
          if (r2 > 1) { img.data[k + 3] = 0; continue; }
          const n = [u, v, Math.sqrt(1 - r2)];
          const d = Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]) + (st.amb ? 0.04 : 0);
          const col = [d * 0.95, d * 0.5, d * 0.25].map(api.v.toSRGB);
          img.data[k] = 255 * col[0]; img.data[k + 1] = 255 * col[1]; img.data[k + 2] = 255 * col[2]; img.data[k + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
        g.fillStyle = '#07080b'; g.fillRect(0, 0, W, H);
        g.imageSmoothingEnabled = true;
        g.drawImage(off, C[0] - R, C[1] - R, 2 * R, 2 * R);
        g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.beginPath(); g.arc(C[0], C[1], R, 0, 2 * Math.PI); g.stroke();
        g.beginPath(); g.arc(C[0], C[1], 2 * R, 0, 2 * Math.PI); g.setLineDash([3, 6]); g.stroke(); g.setLineDash([]);
        const nrm = api.css('--nrm');
        if (st.normals) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
          const u = i / 4.5, v = j / 4.5;
          if (u * u + v * v > 1) continue;
          const p = [C[0] + u * R, C[1] - v * R];
          api.arrow(g, p, [p[0] + u * R * 0.35, p[1] - v * R * 0.35], nrm, 1.3);
        }
        const S = [C[0] + st.sun[0] * R, C[1] - st.sun[1] * R];
        api.circle(g, S, 12, l[2] < 0 ? '#7a5a00' : '#c98a00', l[2] < 0 ? 'rgba(245,179,1,.45)' : '#f5b301', 2);
        api.text(g, l[2] < 0 ? 'sun (behind)' : 'sun', S[0], S[1] - 22, '#f5b301', 'center', 12, 700);
        const pr = st.probe, pr2 = pr[0] * pr[0] + pr[1] * pr[1];
        const Pp = [C[0] + pr[0] * R, C[1] - pr[1] * R];
        api.circle(g, Pp, 8, '#000', null, 4); api.circle(g, Pp, 8, '#fff', null, 2);
        let txt = `l = ${v3s(l)} (towards the sun)`;
        if (pr2 <= 1) {
          const n = [pr[0], pr[1], Math.sqrt(1 - pr2)], d = n[0] * l[0] + n[1] * l[1] + n[2] * l[2];
          api.arrow(g, Pp, [Pp[0] + n[0] * R * 0.5, Pp[1] - n[1] * R * 0.5], nrm, 2.5);
          txt += `<br>at the ring: n = (u, v, √(1 − u² − v²)) = ${v3s(n)} · n · l = <b>${f3(d)}</b> → brightness <b>${f3(Math.max(0, d))}</b>${d < 0 ? ' (facing away from the sun)' : ''}`;
        } else txt += '<br><span style="color:var(--mute)">the ring is outside the disc: u² + v² &gt; 1, no surface there</span>';
        if (ro) ro.innerHTML = txt;
      }, { height: 380 });
      api.drag(f, () => {
        if (!geo) return [];
        const { R, C } = geo;
        return [
          { x: C[0] + st.probe[0] * R, y: C[1] - st.probe[1] * R, set(x, y) { st.probe = [(x - C[0]) / R, (C[1] - y) / R]; } },
          { x: C[0] + st.sun[0] * R, y: C[1] - st.sun[1] * R, set(x, y) { let s = [(x - C[0]) / R, (C[1] - y) / R]; const r = Math.hypot(s[0], s[1]); if (r > 1.98) s = [s[0] * 1.98 / r, s[1] * 1.98 / r]; st.sun = s; } },
        ];
      });
      const c = api.controls(el);
      c.check({ label: 'show normals', value: false, onChange: v => { st.normals = v; f.redraw(); } });
      c.check({ label: 'add a little ambient light (0.04)', value: false, onChange: v => { st.amb = v; f.redraw(); } });
      c.button({ label: 'sun behind the camera', onClick: () => { st.sun = [0, 0]; f.redraw(); } });
      ro = api.readout(el);
      f.redraw();
    } },
    { type: 'code', id: 'fake-sphere', title: 'Shade a sphere', canvas: [320, 180],
      prelude: DC3,
      task: `<p>Write two functions:</p>
<ul><li><code>sphereNormal(u, v)</code>: if <code>u² + v² &gt; 1</code> return <code>null</code> (miss); otherwise return the normal <code>[u, v, √(1 − u² − v²)]</code>;</li>
<li><code>lambert(n, l)</code>: <code>max(0, n · l̂)</code>, where l̂ is <code>l</code> normalized (so <code>LIGHT</code> can have any length).</li></ul>
<p>The starter turns pixels into (u, v) (flipping y, because 3D y points up) and colours the sphere. Then change <code>LIGHT</code>: try <code>[-1, 0.3, 0.4]</code>, <code>[0, 0, 1]</code> (light from the camera: no shadow side) and <code>[0.3, 0.2, -1]</code> (from behind: a thin crescent).</p>`,
      starter: `const LIGHT = [1, 1, 1];            // direction TOWARDS the light
const COLOR = [1.0, 0.45, 0.2];

function sphereNormal(u, v) {
  // TODO: outside the disc (u*u + v*v > 1) -> null
  //       inside -> [u, v, Math.sqrt(1 - u*u - v*v)]
  return null;
}

function lambert(n, l) {
  // TODO: max(0, dot(n, normalize(l)))
  return 1;
}

render((x, y) => {
  const R = 0.42 * height;                      // disc radius in pixels
  const u = (x + 0.5 - width / 2) / R;
  const v = (height / 2 - (y + 0.5)) / R;       // flip: 3D y points up
  const n = sphereNormal(u, v);
  if (n === null) return [0.02, 0.025, 0.04 + 0.06 * y / height];   // background
  const k = lambert(n, LIGHT);
  return [COLOR[0] * k, COLOR[1] * k, COLOR[2] * k];
}, { gamma: true });`,
      solution: `const LIGHT = [1, 1, 1];
const COLOR = [1.0, 0.45, 0.2];

function sphereNormal(u, v) {
  const r2 = u * u + v * v;
  if (r2 > 1) return null;                  // the pixel misses the sphere
  return [u, v, Math.sqrt(1 - r2)];         // front half bulges towards +z (the camera)
}

function lambert(n, l) {
  return Math.max(0, dot(n, normalize(l)));
}

render((x, y) => {
  const R = 0.42 * height;
  const u = (x + 0.5 - width / 2) / R;
  const v = (height / 2 - (y + 0.5)) / R;
  const n = sphereNormal(u, v);
  if (n === null) return [0.02, 0.025, 0.04 + 0.06 * y / height];
  const k = lambert(n, LIGHT);
  return [COLOR[0] * k, COLOR[1] * k, COLOR[2] * k];
}, { gamma: true });`,
      hints: ['<code>const r2 = u * u + v * v; if (r2 &gt; 1) return null;</code>', 'Inside: <code>return [u, v, Math.sqrt(1 - r2)];</code>', '<code>return Math.max(0, dot(n, normalize(l)));</code>'],
      slots: [
        { find: `  // TODO: outside the disc (u*u + v*v > 1) -> null
  //       inside -> [u, v, Math.sqrt(1 - u*u - v*v)]
  return null;`, options: ['const r2 = u * u + v * v;\nif (r2 > 1) return null;\nreturn [u, v, Math.sqrt(1 - r2)];', 'const r2 = u * u + v * v;\nif (r2 > 1) return null;\nreturn [u, v, 1 - r2];', 'const r2 = u * u + v * v;\nif (r2 > 1) return null;\nreturn [u, v, -Math.sqrt(1 - r2)];', 'const r2 = u * u + v * v;\nif (r2 < 1) return null;\nreturn [u, v, Math.sqrt(1 - r2)];'] },
        { find: `  // TODO: max(0, dot(n, normalize(l)))
  return 1;`, options: ['return Math.max(0, dot(n, normalize(l)));', 'return Math.max(0, dot(n, l));', 'return Math.abs(dot(n, normalize(l)));', 'return dot(n, normalize(l));'] },
      ],
      check: `expect(typeof sphereNormal === 'function' && typeof lambert === 'function', 'sphereNormal and lambert are defined');
expect(near(sphereNormal(0, 0), [0, 0, 1]), 'the centre of the disc faces the camera: n = (0, 0, 1)');
expect(near(sphereNormal(0.6, 0), [0.6, 0, 0.8]) && near(sphereNormal(0, -0.8), [0, -0.8, 0.6]), 'n(0.6, 0) = (0.6, 0, 0.8) and n(0, -0.8) = (0, -0.8, 0.6)');
expect(sphereNormal(0.8, 0.7) === null, 'u² + v² = 1.13 > 1 is outside the disc: null');
expect(near(lambert([0, 0, 1], [0, 0, 5]), 1), 'light straight on: brightness 1 (and l does not need to be unit length)');
expect(near(lambert([0, 0, 1], [1, 0, 1]), Math.SQRT1_2), 'light at 45 degrees: brightness cos 45° = 0.707');
expect(lambert([0, 0, 1], [0.2, 0.1, -1]) === 0, 'light from behind: brightness exactly 0, not negative');`,
    },
    { type: 'callout', kind: 'intuition', title: 'Why it looks 3D', html: `<p>You drew a flat disc, but your brain sees a ball. All the depth comes from shading: the smooth falloff of n · l from the lit side to the "terminator" line where n · l = 0. Painters have used this for centuries. Notice also what is missing: no shadow on the ground, no reflections, no light bouncing back from the surroundings into the dark side. A real path tracer will add all of that, from the same few vector operations you now own.</p>` },
    { type: 'callout', kind: 'try', title: 'Two suns and a rim', html: `<p>Add a second, blue light from the other side: <code>k2 = lambert(n, [-1, -0.2, 0.3])</code> and add <code>[0.1 * k2, 0.2 * k2, 0.5 * k2]</code> to the colour. Light adds. For a "rim light" effect, add <code>0.4 * Math.pow(1 - n[2], 3)</code>: it brightens the edge where the surface turns away from the camera.</p>` },

    { type: 'recap', items: [
      'On a circle of radius 1, the point at angle θ is (cos θ, sin θ): a horizontal shadow [[cosine|cos θ]] and a vertical shadow [[sine|sin θ]], with cos² θ + sin² θ = 1. JavaScript angles are [[radian|radians]]: radians = degrees · π / 180.',
      'The [[dot product]] a · b = a<sub>x</sub>b<sub>x</sub> + a<sub>y</sub>b<sub>y</sub> + a<sub>z</sub>b<sub>z</sub> = |a| |b| cos θ. For unit vectors it is the cosine of the angle.',
      'Its sign tells facing: positive = same side, 0 = [[perpendicular]], negative = apart. b · â is the [[projection]] of b on a.',
      'Angles: θ = arccos(a · b / (|a| |b|)), always clamp to [−1, 1] first.',
      'Lambert\'s [[cosine law]]: a surface receives light in proportion to max(0, n · l), because a tilted surface catches a thinner slice of the beam.',
      'The [[cross product]] a × b is perpendicular to both, with length = parallelogram area; b × a = −(a × b); the [[right-hand rule]] gives its direction.',
      '<code>onb(n)</code> builds a right-handed [[orthonormal basis]] (t, b, n) with a helper axis chosen far from n.',
      'A sphere\'s normal is (u, v, √(1 − u² − v²)); Lambert shading turns a disc into a ball.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> your sphere was a trick: you computed the normal from the pixel position instead of finding where a real ray hits a real sphere. In the next lesson you build a proper <b>camera</b> that shoots one ray through every pixel, at any position, looking in any direction, with any field of view. The cross product you just wrote is how it finds its "right" and "up".</p>` },
  ],
});
}
