{
Course.glossary({
  'radiometry': 'The science of measuring light as energy: how many watts, through which area, in which directions.',
  'radiant flux': 'Total light power, in watts (W): energy per second, counted over all directions. Symbol Φ (phi).',
  'irradiance': 'Light power arriving per unit area of a surface, in W/m². Symbol E. Bright sunlight at noon is about 1000 W/m².',
  'radiance': 'Light power per unit area per unit solid angle, in W/(m²·sr). Symbol L. It is the quantity carried by a single ray, stays constant along the ray in empty space, and is what a camera pixel measures.',
  'solid angle': 'The 3D version of an angle: how big something looks from a point, measured as the area it covers on a unit sphere around that point. Unit: steradian.',
  'steradian': 'The unit of solid angle (sr). The whole sphere of directions is 4π ≈ 12.57 sr, a hemisphere 2π ≈ 6.28 sr, the Sun about 0.000068 sr.',
  'hemisphere': 'Half of the sphere of directions: all directions on the outer side of a surface, within 90° of its normal.',
  'brdf': 'Bidirectional Reflectance Distribution Function f(ωi, ωo): for light arriving from direction ωi, how much radiance leaves toward ωo per unit of irradiance. Unit 1/sr. It is the mathematical description of a material.',
  'albedo': 'The fraction of light a surface reflects, per colour channel. 0 = black, 1 = white. Fresh snow is about 0.85, asphalt about 0.07. Written ρ (rho) in formulas.',
  'lambertian': 'A perfectly matte surface: it looks equally bright from every direction. Its BRDF is a constant, albedo / π.',
  'inverse-square law': 'The irradiance from a small light source falls like 1/r²: twice the distance, a quarter of the light, because the same power spreads over a sphere of area 4πr².',
  'cosine factor': 'The cos θ in lighting formulas: a beam hitting a surface at angle θ from the normal spreads over 1/cos θ more area, so the irradiance drops by cos θ. Also called Lambert\'s cosine law.',
  'white furnace test': 'A renderer test: put a white (albedo 1), energy-conserving object inside a uniformly white environment. If the renderer is correct the object becomes invisible; if it shows up, energy is being created or lost.',
  'energy conservation': 'For a surface: it can never reflect more light than it receives. For a BRDF: ∫ f · cos θ dω ≤ 1 for every incoming direction.',
});

const RAD_FIG_H = 300;

Course.lesson({
  id: 'radiometry',
  num: 10,
  part: 'The physics of light',
  title: 'Measuring light: watts, steradians and radiance',
  minutes: 70,
  summary: 'Which number travels along a ray? Build up power, irradiance and radiance from zero, meet solid angles, and derive the BRDF of a matte surface, albedo / π.',
  goals: [
    'tell [[radiant flux]], [[irradiance]] and [[radiance]] apart, with their units',
    'measure a [[solid angle]] in [[steradian|steradians]] and compute the Sun\'s',
    'explain the [[inverse-square law]] and the [[cosine factor]]',
    'explain why radiance stays constant along a ray, and why that makes it the right quantity for a renderer',
    'define a [[brdf|BRDF]], check [[energy conservation]] numerically, and derive the Lambert BRDF = albedo / π',
  ],
  blocks: [
    { type: 'h', text: 'Which number does a ray carry?' },
    { type: 'text', html: `<p>Up to lesson 9 your ray tracer returned "a colour" from every ray, and you made up the brightness of lights until the picture looked right. That works for one image. It does not work if you want the picture to come out right <i>by itself</i>: a sunny room should be 100 times brighter than a candle-lit one, a white wall should never reflect more light than falls on it, and the noise in a path tracer should average out to the true answer.</p>
<p>For that, the number on a ray must be a real physical quantity with units. The field that defines these quantities is <b>[[radiometry]]</b>. It has a reputation for being confusing because of its many similar words. The trick is to build them in order, each one from the previous by dividing by one more thing:</p>` },
    { type: 'table', head: ['Quantity', 'Symbol', 'Unit', 'Question it answers', 'Example'], rows: [
      ['[[radiant flux|Power (radiant flux)]]', 'Φ', 'W', 'How much light in total?', 'An LED bulb emits ~3 W of visible light'],
      ['[[irradiance|Irradiance]]', 'E', 'W/m²', 'How much light lands on each square metre?', 'Noon sun: ~1000 W/m². Office desk: ~2 W/m²'],
      ['[[radiance|Radiance]]', 'L', 'W/(m²·sr)', 'How much light flows along one ray?', 'Sun\'s disc: ~15,000,000. Clear blue sky: ~30 (all wavelengths, rough)'],
    ], caption: 'Each line divides the previous one by something: first by area, then by solid angle. This lesson builds them one at a time.' },
    { type: 'callout', kind: 'intuition', title: 'Rain on a roof', html: `<p>Think of light as rain. <b>Power</b> is litres per second falling on the whole town. <b>Irradiance</b> is litres per second landing on one square metre of your roof: it depends on how heavy the rain is and on how the roof is tilted. <b>Radiance</b> is the rain coming from one particular direction of the sky: the rain falling straight down versus the rain blown in sideways. A camera pixel looks in one direction only, so radiance is what it sees.</p>` },

    { type: 'h', text: 'Power and irradiance' },
    { type: 'text', html: `<p><b>[[radiant flux|Radiant flux]]</b> Φ (the Greek capital phi) is light energy per second, in watts. Light arrives in tiny packets called photons, but one watt of green light is about 2.8 · 10¹⁸ of them per second (a 28 with 17 zeros). That is so many that we can treat light as a smooth fluid and cut it into pieces as small as we like.</p>
<p><b>[[irradiance|Irradiance]]</b> E is the power landing on a surface, divided by its area: <code>E = Φ / A</code>. 100 W of light spread evenly over a 50 m² floor is 2 W/m². When the light is not even (brighter under the lamp, dimmer at the sides), take a tiny patch: the power on that patch divided by the patch's area. It tells you how brightly a surface is lit. You met both things that change it in lesson 7: distance to the light, and the angle of the surface. Here they are again, now in real watts.</p>` },
    { type: 'widget', title: 'A lamp over a floor', caption: 'Drag the lamp and the probe point on the floor. The strip under the floor shows the irradiance along it (brighter = more). Doubling the height divides the light directly below by four. Points to the side get less for two reasons: they are further away and the light arrives at a slant.',
      setup(el, api) {
        const st = { lamp: [0.5, 1.6], probe: 1.2, power: 100 };
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
          const sc = Math.min((W - 40) / 5, (H - 70) / 3.2);
          const floorY = H - 46;
          const X = x => W / 2 + (x - 0.5) * sc, Y = y => floorY - y * sc;
          fig.map = { X, Y, sc, floorY };
          const I = st.power / (4 * Math.PI);
          const E = x => { const dx = x - st.lamp[0], h = st.lamp[1], r = Math.hypot(dx, h); return I * (h / r) / (r * r); };
          const x0 = 0.5 - (W / 2) / sc, x1 = 0.5 + (W / 2) / sc;
          const ref = I / (st.lamp[1] * st.lamp[1]);
          for (let px = 0; px < W; px += 2) {
            const x = x0 + (px / W) * (x1 - x0);
            const v = Math.pow(Math.min(1, E(x) / (ref * 1.05)), 1 / 2.2);
            g.fillStyle = `rgb(${Math.round(255 * v)},${Math.round(235 * v)},${Math.round(200 * v)})`;
            g.fillRect(px, floorY + 4, 2, 16);
          }
          api.line(g, [0, floorY], [W, floorY], mute, 2);
          const L = [X(st.lamp[0]), Y(st.lamp[1])];
          g.save(); g.globalAlpha = 0.25;
          for (let k = 1; k <= 6; k++) { g.beginPath(); g.arc(L[0], L[1], k * 0.5 * sc, 0, Math.PI * 2); g.strokeStyle = ray; g.lineWidth = 1; g.stroke(); }
          g.restore();
          const P = [X(st.probe), floorY];
          api.line(g, L, P, ray, 2, [6, 4]);
          api.arrow(g, P, [P[0], P[1] - 0.6 * sc], nrm, 2);
          api.line(g, L, [L[0], floorY], line, 1, [3, 4]);
          const h = st.lamp[1], dx = st.probe - st.lamp[0], r = Math.hypot(dx, h), cos = h / r;
          const ang = Math.atan2(dx, h);
          g.beginPath(); g.strokeStyle = nrm; g.lineWidth = 1.5;
          g.arc(P[0], P[1], 0.35 * sc, -Math.PI / 2, -Math.PI / 2 - ang, ang > 0); g.stroke();
          api.text(g, 'θ', P[0] - Math.sin(ang / 2) * 0.48 * sc, P[1] - Math.cos(ang / 2) * 0.48 * sc, nrm, 'center', 13, 700);
          api.circle(g, L, 10, null, '#f5b301');
          api.knob(g, L, '#f5b301');
          api.knob(g, P, nrm);
          api.text(g, 'lamp ' + st.power + ' W', L[0] + 14, L[1] - 12, ink, 'left', 12);
          api.text(g, 'irradiance along the floor', 8, floorY + 32, mute, 'left', 11);
        }, { height: RAD_FIG_H });
        api.drag(f, () => {
          const m = f.map; if (!m) return [];
          return [
            { x: m.X(st.lamp[0]), y: m.Y(st.lamp[1]), set(x, y) { st.lamp = [0.5 + (x - f.W / 2) / m.sc, Math.max(0.3, Math.min(3, (m.floorY - y) / m.sc))]; upd(); } },
            { x: m.X(st.probe), y: m.floorY, set(x) { st.probe = 0.5 + (x - f.W / 2) / m.sc; upd(); } },
          ];
        });
        const c = api.controls(el);
        c.slider({ label: 'Lamp power Φ', min: 10, max: 400, step: 10, value: st.power, format: v => v + ' W', onInput: v => { st.power = v; upd(); } });
        const ro = api.readout(el);
        function upd() {
          const I = st.power / (4 * Math.PI), h = st.lamp[1], dx = st.probe - st.lamp[0], r = Math.hypot(dx, h), cos = h / r;
          const E = I * cos / (r * r);
          ro.innerHTML = `height <b>${h.toFixed(2)} m</b> · distance to probe r = <b>${r.toFixed(2)} m</b> · θ = ${(Math.acos(cos) * 180 / Math.PI).toFixed(1)}°, cos θ = <b>${cos.toFixed(3)}</b><br>` +
            `E = Φ/(4πr²) · cos θ = ${st.power}/(4π·${(r * r).toFixed(2)}) · ${cos.toFixed(3)} = <b>${E.toFixed(2)} W/m²</b> · directly below the lamp: ${(I / (h * h)).toFixed(2)} W/m²`;
          f.redraw();
        }
        upd();
      } },
    { type: 'math', formula: `E = <span class="hl">Φ / (4π r²)</span> · <span class="hb">cos θ</span>`, legend: [
      ['E', '[[irradiance]] on a small surface patch, in W/m²'],
      ['Φ', 'the power of a small lamp that shines equally in all directions (W)'],
      ['4π r²', 'the area of a sphere of radius r: the lamp\'s power spreads over it. This is the [[inverse-square law]] of lesson 7.'],
      ['r', 'distance from the lamp to the patch, in metres (lesson 7 called it d)'],
      ['θ', 'angle between the patch\'s normal and the direction to the lamp'],
      ['cos θ', 'the [[cosine factor]]: a tilted patch catches less of the light'],
    ], caption: 'Irradiance from a small lamp that shines equally in all directions: the formula the readout above evaluates. Valid when the lamp is small compared to r.' },
    { type: 'text', html: `<p>The cosine deserves its own picture. A beam of sunlight 1 m wide carries a fixed power. If it hits the ground straight on, that power lands on 1 m². If the ground is tilted by θ, the same beam is smeared over <code>1 / cos θ</code> m², so each square metre gets <code>cos θ</code> times as much. That is the main reason winter is cold: at 50° north, the noon sun in December is only about 16.5° above the horizon, so the beam arrives 73.5° from the vertical and cos 73.5° ≈ 0.28. Each square metre of ground gets little more than a quarter of the head-on sunlight.</p>` },
    { type: 'widget', title: 'The cosine factor: same beam, bigger footprint', caption: 'A parallel beam (sunlight) of fixed width falls on a board. Tilt the board: the footprint grows like 1/cos θ, so the irradiance falls like cos θ. The graph on the right is cos θ, with your current angle marked.',
      setup(el, api) {
        const st = { th: 40 };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), ok = api.css('--ok'), line = api.css('--line');
          const lw = W * 0.58, cx = lw / 2, cy = H * 0.68, bw = Math.min(lw * 0.22, 90);
          const th = st.th * Math.PI / 180;
          const foot = bw / Math.max(0.02, Math.cos(th));
          for (let k = 0; k <= 8; k++) {
            const x = cx - bw / 2 + k * bw / 8;
            const yHit = cy + (x - cx) * Math.tan(th);
            api.arrow(g, [x, 16], [x, Math.max(20, yHit - 2)], ray, 1.5);
          }
          const dx = Math.cos(th), dy = Math.sin(th), half = Math.max(foot * 0.75, bw);
          api.line(g, [cx - dx * half, cy - dy * half], [cx + dx * half, cy + dy * half], mute, 5);
          api.line(g, [cx - dx * foot / 2, cy - dy * foot / 2], [cx + dx * foot / 2, cy + dy * foot / 2], ok, 5);
          api.arrow(g, [cx, cy], [cx + dy * 60, cy - dx * 60], nrm, 2);
          api.text(g, 'n', cx + dy * 70, cy - dx * 70, nrm, 'center', 13, 700);
          api.text(g, 'beam width w', cx, 10, ink, 'center', 12);
          api.text(g, 'footprint w / cos θ', cx, H - 14, ok, 'center', 12);
          const gx0 = lw + 30, gx1 = W - 14, gy0 = 20, gy1 = H - 36;
          if (gx1 - gx0 > 60) {
            api.line(g, [gx0, gy1], [gx1, gy1], line, 1); api.line(g, [gx0, gy0], [gx0, gy1], line, 1);
            g.strokeStyle = ray; g.lineWidth = 2; g.beginPath();
            for (let i = 0; i <= 90; i++) { const x = gx0 + i / 90 * (gx1 - gx0), y = gy1 - Math.cos(i * Math.PI / 180) * (gy1 - gy0); i ? g.lineTo(x, y) : g.moveTo(x, y); }
            g.stroke();
            const mx = gx0 + st.th / 90 * (gx1 - gx0), my = gy1 - Math.cos(th) * (gy1 - gy0);
            api.circle(g, [mx, my], 5, null, ok);
            api.text(g, 'E / E⊥ = cos θ', gx0 + 4, gy0 - 6, mute, 'left', 11);
            api.text(g, '0°', gx0, gy1 + 14, mute, 'center', 11); api.text(g, '90°', gx1, gy1 + 14, mute, 'center', 11);
          }
        }, { height: RAD_FIG_H });
        const c = api.controls(el);
        c.slider({ label: 'Tilt θ (angle between beam and normal)', min: 0, max: 89, step: 1, value: st.th, format: v => v + '°', onInput: v => { st.th = v; upd(); } });
        const ro = api.readout(el);
        function upd() {
          const cs = Math.cos(st.th * Math.PI / 180);
          ro.innerHTML = `cos θ = <b>${cs.toFixed(3)}</b> · footprint = ${(1 / cs).toFixed(2)} × beam width · with sunlight of E⊥ = 1000 W/m² the board receives <b>${(1000 * cs).toFixed(0)} W/m²</b>`;
          f.redraw();
        }
        upd();
      } },
    { type: 'callout', kind: 'history', title: 'Lambert, 1760', html: `<p>Johann Heinrich Lambert, a Swiss polymath who also proved that π is irrational, wrote <i>Photometria</i> (1760), the first systematic book on measuring light. It contains the cosine law, the inverse-square law used quantitatively, and the idea of a perfectly matte surface that looks equally bright from every direction. Every "Lambertian" surface in computer graphics carries his name.</p>` },

    { type: 'h', text: 'Solid angle: how big a direction is' },
    { type: 'text', html: `<p>Irradiance counts light from all directions together. To talk about light from <i>one</i> direction, we need a way to measure "how many directions" a thing occupies. Start in 2D, with the radians of lesson 3: an angle can be measured by the length of arc it cuts out of a circle. Drag the knob, then change the circle's radius.</p>` },
    { type: 'widget', title: 'An angle is a length of arc', caption: 'Drag the knob around the circle. The orange arc is what the angle cuts out of the circle. Change the radius: the arc gets longer, but arc ÷ radius stays the same. That ratio is the angle in radians.', setup(el, api) {
      const st = { a: 60, r: 1 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'circle radius r', min: 0.5, max: 2, step: 0.05, value: st.r, format: v => (+v).toFixed(2) + ' m', onInput: v => { st.r = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const upd = () => {
        const rad = st.a * Math.PI / 180, arc = st.r * rad;
        ro.innerHTML = `angle <b>${st.a.toFixed(0)}°</b> · arc length = <b>${arc.toFixed(3)} m</b> on a circle of radius ${st.r.toFixed(2)} m · arc ÷ r = ${arc.toFixed(3)} / ${st.r.toFixed(2)} = <b>${rad.toFixed(3)} radians</b><br>the whole circle: 2π r ÷ r = 2π = <b>${(2 * Math.PI).toFixed(3)}</b> radians`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), line = api.css('--line');
        g.clearRect(0, 0, W, H);
        const C = [W / 2, H / 2], Rmax = Math.min(W, H) * 0.42, R = Rmax * st.r / 2;
        fig.C = C; fig.R = R;
        api.circle(g, C, R, line, null, 1.5);
        const a = st.a * Math.PI / 180;
        api.line(g, C, [C[0] + R, C[1]], ink, 1.5);
        api.line(g, C, [C[0] + Math.cos(a) * R, C[1] - Math.sin(a) * R], ink, 1.5);
        g.strokeStyle = ray; g.lineWidth = 6; g.beginPath(); g.arc(C[0], C[1], R, -a, 0); g.stroke();
        api.text(g, 'r', C[0] + R / 2, C[1] + 12, mute, 'center', 13, 700);
        api.text(g, 'arc', C[0] + Math.cos(a / 2) * (R + 18), C[1] - Math.sin(a / 2) * (R + 18), ray, 'center', 13, 700);
        api.knob(g, [C[0] + Math.cos(a) * R, C[1] - Math.sin(a) * R], ray);
      }, { height: 260 });
      api.drag(f, () => f.C ? [{ x: f.C[0] + Math.cos(st.a * Math.PI / 180) * f.R, y: f.C[1] - Math.sin(st.a * Math.PI / 180) * f.R, set: (x, y) => {
        let a = Math.atan2(f.C[1] - y, x - f.C[0]) * 180 / Math.PI;
        if (a < 0) a += 360;
        st.a = Math.max(1, Math.min(359, a)); upd();
      } }] : []);
      upd();
    } },
    { type: 'text', html: `<p>So an angle in radians is the arc it cuts out of a circle of radius 1, and a full circle is 2π radians.</p>
<p>In 3D, the same idea is the <b>[[solid angle]]</b>: put a sphere of radius 1 around your eye; the solid angle of an object is the <b>area</b> of the patch it covers on that sphere. The unit is the <b>[[steradian]]</b> (sr). The simplest bundle of directions is a cone, like the beam of a torch. Its width is given by the half-angle α (alpha), from the cone's axis to its edge. Widen and narrow it below and read the area of the patch it cuts out.</p>` },
    { type: 'widget', title: 'A cone of directions and its patch on the unit sphere', caption: 'Change the half-angle α. The orange cap is the patch the cone cuts out of the unit sphere; its area is the solid angle. Use the buttons for real-world examples. Note how tiny the Sun is.',
      setup(el, api) {
        const st = { a: 30 };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
          const cx = W * 0.3, cy = H * 0.52, R = Math.min(W * 0.24, H * 0.4);
          const a = st.a * Math.PI / 180;
          api.circle(g, [cx, cy], R, mute, null, 1.5);
          g.save(); g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, cy, R, R * 0.22, 0, 0, Math.PI * 2); g.stroke(); g.restore();
          g.save(); g.globalAlpha = 0.22; g.fillStyle = ray; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 + a); g.closePath(); g.fill(); g.restore();
          g.strokeStyle = ray; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 + a); g.stroke();
          const capY = cy - R * Math.cos(a), capR = R * Math.sin(a);
          g.save(); g.strokeStyle = ray; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.ellipse(cx, capY, Math.max(0.5, capR), Math.max(0.5, capR * 0.22), 0, 0, Math.PI * 2); g.stroke(); g.restore();
          api.line(g, [cx, cy], [cx + R * 1.15 * Math.sin(a), cy - R * 1.15 * Math.cos(a)], ink, 1.5);
          api.line(g, [cx, cy], [cx - R * 1.15 * Math.sin(a), cy - R * 1.15 * Math.cos(a)], ink, 1.5);
          api.line(g, [cx, cy], [cx, cy - R * 1.2], mute, 1, [4, 4]);
          if (a > 0.08) { g.strokeStyle = nrm; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R * 0.25, -Math.PI / 2, -Math.PI / 2 + Math.min(a, Math.PI)); g.stroke(); api.text(g, 'α', cx + R * 0.32 * Math.sin(Math.min(a, 3) / 2), cy - R * 0.32 * Math.cos(Math.min(a, 3) / 2), nrm, 'center', 14, 700); }
          api.circle(g, [cx, cy], 4, null, ink);
          api.text(g, 'eye', cx + 8, cy + 12, ink, 'left', 12);
          api.text(g, 'unit sphere (r = 1)', cx, cy + R + 16, mute, 'center', 12);
          const bx = W * 0.6, bw = W * 0.36, by = H * 0.18, bh = 24;
          if (bw > 120) {
            const frac = (1 - Math.cos(a)) / 2;
            g.fillStyle = line; g.fillRect(bx, by, bw, bh);
            g.fillStyle = ray; g.fillRect(bx, by, Math.max(1, bw * frac), bh);
            api.text(g, 'share of all directions (4π sr)', bx, by - 10, mute, 'left', 11);
            api.text(g, (100 * frac).toPrecision(3) + '%', bx + bw, by + bh + 14, ink, 'right', 12, 700);
            const lgx = bx, lgy = H * 0.5, lgw = bw, lgh = H * 0.32;
            api.text(g, 'Ω (sr), log scale', lgx, lgy - 10, mute, 'left', 11);
            api.line(g, [lgx, lgy + lgh], [lgx + lgw, lgy + lgh], line, 1);
            const ticks = [[6.8e-5, 'Sun'], [2.4e-2, 'fist'], [2 * Math.PI, 'hemi'], [4 * Math.PI, 'all']];
            const LX = v => lgx + (Math.log10(v) + 6) / (Math.log10(4 * Math.PI) + 6) * lgw;
            ticks.forEach(([v, t]) => { api.line(g, [LX(v), lgy + lgh - 6], [LX(v), lgy + lgh + 6], mute, 1); api.text(g, t, LX(v), lgy + lgh + 16, mute, 'center', 11); });
            const om = 2 * Math.PI * (1 - Math.cos(a));
            api.circle(g, [LX(Math.max(1e-6, om)), lgy + lgh], 6, null, ray);
          }
        }, { height: RAD_FIG_H });
        const c = api.controls(el);
        const sl = c.slider({ label: 'Half-angle α', min: 0.1, max: 180, step: 0.1, value: st.a, format: v => +(+v).toFixed(4) + '°', onInput: v => { st.a = v; upd(); } });
        const preset = (label, deg) => c.button({ label, onClick: () => { st.a = deg; sl.set(deg); upd(); } });
        preset('Sun (0.2665°)', 0.2665); preset('Fist at arm\'s length (~5°)', 5); preset('Hemisphere (90°)', 90); preset('Everything (180°)', 180);
        const ro = api.readout(el);
        function upd() {
          const a = st.a * Math.PI / 180, om = 2 * Math.PI * (1 - Math.cos(a));
          ro.innerHTML = `α = ${+st.a.toFixed(4)}° = ${a.toFixed(5)} rad · Ω = 2π(1 − cos α) = <b>${om < 0.01 ? om.toExponential(3) : om.toFixed(4)} sr</b> · small-angle π α² = ${(Math.PI * a * a) < 0.01 ? (Math.PI * a * a).toExponential(3) : (Math.PI * a * a).toFixed(4)} · ${(om * (180 / Math.PI) ** 2).toFixed(om < 0.01 ? 3 : 0)} square degrees`;
          f.redraw();
        }
        upd();
      } },
    { type: 'text', html: `<p>The buttons give the landmarks. "Everything" is the whole unit sphere, whose area is 4π, so all directions together are 4π ≈ 12.57 sr. The [[hemisphere]] above a surface is half of that, 2π ≈ 6.28 sr. The readout used Archimedes' formula for the area of the cap a cone cuts out:</p>` },
    { type: 'math', formula: `<span class="hl">Ω</span> = 2π · (1 − cos α)  ≈  π α²   (small α)`, legend: [
      ['Ω', 'the Greek capital omega: solid angle of a circular cone (a "spot" of directions), in steradians'],
      ['α', 'alpha: half-angle of the cone, in radians, from its axis to its edge'],
      ['2π(1 − cos α)', 'the area of the cap the cone cuts out of the unit sphere (Archimedes: a cap of height h on a unit sphere has area 2πh, here h = 1 − cos α)'],
      ['π α²', 'for small cones the cap is nearly a flat disc of radius α'],
    ], caption: 'The solid angle of a cone. Check it on the buttons: α = 90° gives 2π(1 − 0) = 2π, α = 180° gives 2π(1 + 1) = 4π.' },
    { type: 'text', html: `<figure class="tfig" data-fig="small-patch"><svg viewBox="4 48 202 104" role="img" aria-label="A slice through the unit sphere around the eye: a small tilted plate far away is seen through a narrow cone, which cuts a short orange arc out of the unit circle.">
<path class="grid" d="M29.4 57.7A45 45 0 0 1 29.4 142.3"/>
<line x1="14" y1="100" x2="39.8" y2="63.1" stroke="var(--mute)" stroke-width="1"/>
<line x1="14" y1="100" x2="174" y2="100" stroke="var(--mute)" stroke-width="1" stroke-dasharray="4 4"/>
<path d="M14 100L194.6 75.5M14 100L153.4 124.5" fill="none" stroke="var(--mute)" stroke-width="1.25"/>
<path d="M58.6 94A45 45 0 0 1 58.3 107.8" fill="none" stroke="var(--ray)" stroke-width="3"/>
<line x1="153.4" y1="124.5" x2="194.6" y2="75.5" stroke="var(--ink)" stroke-width="1.75"/>
<line x1="174" y1="100" x2="144.2" y2="74.9" stroke="var(--nrm)" stroke-width="2"/>
<path d="M138.8 70.4L146.4 72.2L141.9 77.6Z" fill="var(--nrm)"/>
<path d="M158 100A16 16 0 0 1 161.7 89.7" fill="none" stroke="var(--vio)" stroke-width="1.25"/>
<circle cx="14" cy="100" r="3" fill="var(--ink)"/>
<text x="33" y="80">1</text>
<text class="halo" x="120" y="96" text-anchor="middle">r</text>
<text class="halo" x="153.3" y="92.5" text-anchor="middle" dominant-baseline="central">θ</text>
<text x="184" y="110" text-anchor="middle">A</text>
<text class="halo strong" x="63" y="100" dominant-baseline="central">Ω</text>
</svg><figcaption>A slice through the sphere of radius 1 around the eye. A small plate of area A at distance r, turned by θ away from facing the eye, fills a narrow cone that cuts the orange patch out of the sphere: about A cos θ / r².</figcaption></figure>
<p>For a small object at distance r, the patch is roughly its area divided by r² (and times the cosine if it is tilted): <code>Ω ≈ A cos θ / r²</code> <span class="nw">(see <button type="button" class="figref" data-fig="small-patch">the figure</button>).</span> The Sun has radius 696,000 km and is 149.6 million km away: <code>Ω ≈ π · 696000² / 149600000² ≈ 6.8 · 10⁻⁵ sr</code>. (10⁻⁵ means "divide by 10 five times": 0.000068, written <code>6.8e-5</code> in code.) That is one part in 185,000 of all directions, yet it lights the whole world.</p>` },
    { type: 'quiz', q: 'You stand in the middle of a huge flat field under an overcast sky. What solid angle does the sky cover?', options: [
      { text: '4π sr', why: 'That is the whole sphere of directions, including the ground below you.' },
      '2π sr: the upper hemisphere',
      { text: 'π sr', why: 'π shows up when you weight the hemisphere by cos θ (later in this lesson), but the plain solid angle is 2π.' },
      { text: 'It depends on how far away the clouds are', why: 'Solid angle measures directions, not distances. A near or far dome covers the same directions.' },
    ], answer: 1, explain: 'Half of all directions point up. Solid angle is independent of distance, which is exactly why it is useful: the Sun and the Moon have almost the same solid angle although one is 400 times further away.' },

    { type: 'h', text: 'Radiance: the light in one ray' },
    { type: 'text', html: `<p>Now divide irradiance once more, by solid angle. <b>[[radiance|Radiance]]</b> L is the power flowing through a small area, in a small bundle of directions, divided by both. It is the brightness of one ray: what you see when you look at one spot in one direction.</p>
<p>A number first. On a clear day the Sun puts about 1000 W/m² on a surface that faces it, and all of that light comes out of a cone of only 0.000068 sr. Divide: 1000 / 0.000068 ≈ 14,700,000 W/(m²·sr). That is the radiance of the Sun's disc.</p>
<p>Now go the other way, from radiance back to irradiance: multiply by the solid angle again, and by cos θ if the surface is tilted (the cosine factor). A small bundle of directions delivers <code>L × cos θ × its solid angle</code>. The Sun 30° above the horizon is 60° from the normal of flat ground, so the ground gets 14,700,000 × cos 60° × 0.000068 = 14,700,000 × 0.5 × 0.000068 ≈ 500 W/m².</p>
<p>The Sun is one small bundle. A sky sends light from every direction, so cut it into pieces and add up what each piece delivers. Rings around the normal are handy pieces: the solid angle of a ring is one cone minus a narrower cone. Here are three rings for a sky that has radiance 1 in every direction:</p>` },
    { type: 'table', head: ['Ring (angle from the normal)', 'Its solid angle', 'cos θ in its middle', 'It delivers (1 × cos θ × solid angle)'], rows: [
      ['0° to 30°', '2π (cos 0° − cos 30°) = 0.842 sr', 'cos 15° = 0.966', '0.813'],
      ['30° to 60°', '2π (cos 30° − cos 60°) = 2.300 sr', 'cos 45° = 0.707', '1.626'],
      ['60° to 90°', '2π (cos 60° − cos 90°) = 3.142 sr', 'cos 75° = 0.259', '0.813'],
    ], caption: 'Irradiance ≈ 0.813 + 1.626 + 0.813 = 3.25. The three solid angles add up to 6.28 = 2π, the whole hemisphere. The widget below does the same sum with as many rings as you like.' },
    { type: 'widget', title: 'The sky as rings of patches', caption: 'A slice through the sky above a point on the ground. The sky is cut into rings by angle from the normal (each ring appears twice in the slice, left and right). Every ring has radiance L. It starts with the three rings of the table. Hover or tap a ring to see what it delivers: L × cos θ × its solid angle. Then add rings: the sum gets more accurate; watch it approach π × L.', setup(el, api) {
      const st = { N: 3, L: 1, sel: 1 };
      const ctl = api.controls(el);
      ctl.slider({ label: 'number of rings', min: 2, max: 60, step: 1, value: st.N, format: v => String(Math.round(v)), onInput: v => { st.N = Math.round(v); st.sel = Math.min(st.sel, st.N - 1); f.redraw(); upd(); } });
      ctl.slider({ label: 'sky radiance L', min: 0.5, max: 5, step: 0.1, value: st.L, format: v => (+v).toFixed(1), onInput: v => { st.L = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const ring = i => {
        const d = Math.PI / 2 / st.N, a = i * d, b = (i + 1) * d, m = (a + b) / 2;
        const dw = 2 * Math.PI * (Math.cos(a) - Math.cos(b));
        return { a, b, m, dw, term: st.L * Math.cos(m) * dw };
      };
      const deg = r => (r * 180 / Math.PI).toFixed(1) + '°';
      const upd = () => {
        const r = ring(st.sel);
        let sum = 0, sumW = 0;
        for (let i = 0; i < st.N; i++) { const q = ring(i); sum += q.term; sumW += q.dw; }
        ro.innerHTML = `ring ${st.sel + 1} of ${st.N}: from ${deg(r.a)} to ${deg(r.b)} · solid angle 2π(cos ${deg(r.a)} − cos ${deg(r.b)}) = <b>${r.dw.toFixed(4)} sr</b> · cos θ in its middle = <b>${Math.cos(r.m).toFixed(3)}</b><br>` +
          `it delivers L · cos θ · solid angle = ${st.L.toFixed(1)} × ${Math.cos(r.m).toFixed(3)} × ${r.dw.toFixed(4)} = <b>${r.term.toFixed(4)}</b><br>` +
          `all rings: solid angles add up to ${sumW.toFixed(4)} sr (2π = ${(2 * Math.PI).toFixed(4)}) · irradiance E = sum of all deliveries = <b>${sum.toFixed(4)}</b> · π × L = ${(Math.PI * st.L).toFixed(4)}`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm'), line = api.css('--line');
        g.clearRect(0, 0, W, H);
        const C = [W / 2, H - 24], R = Math.min(W * 0.44, H - 40);
        fig.C = C; fig.R = R;
        let mx = 0;
        for (let i = 0; i < st.N; i++) mx = Math.max(mx, ring(i).term);
        for (let i = 0; i < st.N; i++) {
          const q = ring(i);
          [1, -1].forEach(sgn => {
            g.beginPath(); g.moveTo(C[0], C[1]);
            const s0 = -Math.PI / 2 + sgn * q.a, s1 = -Math.PI / 2 + sgn * q.b;
            g.arc(C[0], C[1], R, Math.min(s0, s1), Math.max(s0, s1)); g.closePath();
            g.fillStyle = ray; g.globalAlpha = 0.12 + 0.6 * q.term / mx; g.fill(); g.globalAlpha = 1;
            g.strokeStyle = i === st.sel ? ink : line; g.lineWidth = i === st.sel ? 2.5 : 1; g.stroke();
          });
        }
        api.line(g, [C[0] - R * 1.05, C[1]], [C[0] + R * 1.05, C[1]], mute, 3);
        api.arrow(g, C, [C[0], C[1] - R * 0.35], nrm, 2.5);
        api.text(g, 'n', C[0] + 10, C[1] - R * 0.35, nrm, 'left', 13, 700);
        api.circle(g, C, 4, null, ink);
        api.text(g, 'brighter = delivers more', 8, 14, mute, 'left', 11);
      }, { height: 280 });
      const pick = e => {
        if (!f.C) return;
        const r = f.canvas.getBoundingClientRect(), x = e.clientX - r.left - f.C[0], y = f.C[1] - (e.clientY - r.top);
        if (y < 0 || Math.hypot(x, y) > f.R * 1.1) return;
        const th = Math.atan2(Math.abs(x), y), i = Math.min(st.N - 1, Math.floor(th / (Math.PI / 2) * st.N));
        if (i !== st.sel) { st.sel = i; f.redraw(); upd(); }
      };
      f.canvas.addEventListener('pointermove', pick);
      f.canvas.addEventListener('pointerdown', pick);
      upd();
    } },
    { type: 'text', html: `<p>For a sky of radiance 1, three rings give 3.25, six give 3.17 and sixty give 3.1419. The thinner the rings, the closer the sum gets to one fixed number: π = 3.14159… (times L for a sky of radiance L). Notice the rings near the horizon: they have the biggest solid angle but deliver little, because their light arrives at a slant (small cos θ).</p>
<p>"Cut into thinner and thinner pieces, multiply, add up" is called an <b>integral</b> and has its own sign: <b>∫</b>, a stretched S for "sum". It is the Σ of lesson 7 for very many, very thin pieces, and the number the sums settle on is its value. Next to it, a <b>d</b> in front of a letter means "a tiny piece of": <code>dω</code> is the solid angle of one very thin piece of the sky. So <code>E = ∫ L cos θ dω</code> reads: for every tiny bundle of directions above the surface, take radiance × cosine × the bundle's tiny solid angle, and add them all up. Nothing more is hidden in the sign, and a computer evaluates it exactly as you just did: with many small pieces.</p>
<p>The definition of radiance is the same sentence read backwards. Take the tiny power that flows through a tiny patch of area <code>dA</code> inside a tiny cone of directions <code>dω</code>, and divide it by both: by the area of the patch as seen from the ray's direction (<code>dA · cos θ</code>), and by the solid angle of the cone.</p>` },
    { type: 'math', formula: `L = d²Φ / ( dA · <span class="hb">cos θ</span> · <span class="hl">dω</span> )          [W / (m² · sr)]

E = ∫Ω L(ω) · cos θ dω       uniform L over the hemisphere:  E = π L`, legend: [
      ['L', '[[radiance]]: power per projected area per solid angle. A capital L: the lowercase l of lesson 7 was the direction to the light, and from here on directions are called ω.'],
      ['d…', '"a tiny piece of": dA is a tiny patch of area, dω the tiny [[solid angle]] of a thin bundle of directions'],
      ['d²Φ', 'the tiny power flowing through the tiny area dA within the tiny cone dω. The ² is not a square: it says the power is tiny twice over, once because the patch is small and once because the cone is narrow.'],
      ['dA · cos θ', 'the area as seen from the direction of the flow ("projected area"). A patch seen edge-on has none.'],
      ['ω, L(ω)', 'a direction (lowercase omega), and the radiance arriving from that direction'],
      ['∫Ω … dω', 'add up over all thin bundles of directions in the hemisphere above the surface. Under the ∫, the capital Ω names that whole set of directions.'],
      ['E = ∫ L cos θ dω', 'irradiance is the sum of the radiance from every direction above the surface, each weighted by the [[cosine factor]]'],
      ['π L', 'the ring sum in the widget above approached π · L: summing cos θ over the hemisphere gives π (you compute it yourself at the end of this lesson)'],
    ], caption: 'Radiance and how to get irradiance back from it. The area in the definition is measured facing the ray (that is the cos θ), so radiance belongs to the ray itself, not to the surface it happens to cross.' },
    { type: 'text', html: `<p>Radiance has one property that makes it <i>the</i> quantity of rendering: <b>in empty space it does not change along a ray</b>. Walk away from a white wall and it does not get darker. Each pixel of your eye sees a patch of wall that gets bigger with distance (area grows like r²), but each point of that patch sends a smaller share of its light into your pupil (solid angle shrinks like 1/r²). The two effects cancel exactly.</p>
<p>So a ray tracer can return "the radiance arriving along this ray" and never worry about how long the ray was. And a camera pixel, which collects light from a small fixed cone of directions over a small fixed lens area, measures radiance directly.</p>` },
    { type: 'widget', title: 'Walk away from a wall', caption: 'Drag the distance. One pixel of the eye sees the orange patch of wall: its area grows like r². Each point of the patch sends light into the pupil within a solid angle that shrinks like 1/r². The power reaching the pixel is the product, and stays constant. Switch to a small lamp: once the lamp is smaller than the patch, it no longer fills the pixel and its brightness falls like 1/r².',
      setup(el, api) {
        const st = { r: 3, lamp: false };
        const f = api.fig(el, (g, W, H) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
          const eye = [W * 0.08, H * 0.5];
          const scale = (W * 0.8) / 10;
          const wx = eye[0] + st.r * scale;
          const pixHalf = 0.06;
          const patchHalf = st.r * pixHalf;
          const lampHalf = 0.12;
          if (!st.lamp) {
            api.line(g, [wx, 10], [wx, H - 10], mute, 6);
            api.text(g, 'wall (radiance L)', wx - 8, 16, ink, 'right', 12);
          } else {
            api.line(g, [wx, H / 2 - lampHalf * scale], [wx, H / 2 + lampHalf * scale], '#f5b301', 8);
            api.text(g, 'small lamp', wx - 8, H / 2 - lampHalf * scale - 12, ink, 'right', 12);
          }
          const seenHalf = st.lamp ? Math.min(patchHalf, lampHalf) : patchHalf;
          g.save(); g.globalAlpha = 0.18; g.fillStyle = ray; g.beginPath(); g.moveTo(eye[0], eye[1]); g.lineTo(wx, H / 2 - patchHalf * scale); g.lineTo(wx, H / 2 + patchHalf * scale); g.closePath(); g.fill(); g.restore();
          api.line(g, eye, [wx, H / 2 - patchHalf * scale], ray, 1.5);
          api.line(g, eye, [wx, H / 2 + patchHalf * scale], ray, 1.5);
          api.line(g, [wx - 3, H / 2 - seenHalf * scale], [wx - 3, H / 2 + seenHalf * scale], ray, 6);
          const pupil = 0.35;
          api.line(g, [eye[0], eye[1] - pupil * scale * 0.5], [eye[0], eye[1] + pupil * scale * 0.5], nrm, 4);
          api.line(g, [wx, H / 2], [eye[0], eye[1] - pupil * scale * 0.5], nrm, 1, [3, 3]);
          api.line(g, [wx, H / 2], [eye[0], eye[1] + pupil * scale * 0.5], nrm, 1, [3, 3]);
          api.text(g, 'pupil', eye[0] + 6, eye[1] + pupil * scale * 0.5 + 14, nrm, 'left', 12);
          const q = vals();
          const v = Math.pow(Math.min(1, q.P / q.P0), 1 / 2.2);
          const sw = Math.min(70, H * 0.25);
          g.fillStyle = `rgb(${Math.round(250 * v)},${Math.round(240 * v)},${Math.round(225 * v)})`;
          g.fillRect(W - sw - 12, H - sw - 26, sw, sw);
          g.strokeStyle = mute; g.lineWidth = 1; g.strokeRect(W - sw - 12, H - sw - 26, sw, sw);
          api.text(g, 'pixel', W - sw / 2 - 12, H - 12, mute, 'center', 11);
        }, { height: 260 });
        function vals() {
          const pixHalf = 0.06, lampHalf = 0.12, patchHalf = st.r * pixHalf;
          const seenHalf = st.lamp ? Math.min(patchHalf, lampHalf) : patchHalf;
          const area = (2 * seenHalf) ** 2, omegaP = 0.05 / (st.r * st.r);
          return { area, omegaP, P: area * omegaP, P0: (2 * pixHalf) ** 2 * 0.05 };
        }
        const c = api.controls(el);
        c.slider({ label: 'Distance r', min: 0.5, max: 9.5, step: 0.05, value: st.r, format: v => (+v).toFixed(2) + ' m', onInput: v => { st.r = v; upd(); } });
        c.check({ label: 'small lamp instead of a wall', value: false, onChange: v => { st.lamp = v; upd(); } });
        const ro = api.readout(el);
        function upd() {
          f.redraw();
          const q = vals();
          ro.innerHTML = `seen area A (grows like r²) = <b>${q.area.toFixed(4)}</b> m² · solid angle Ω of the pupil seen from the patch (shrinks like 1/r²) = <b>${q.omegaP.toFixed(5)}</b> sr<br>power into the pixel = L · A · Ω = <b>${(q.P / q.P0).toFixed(3)}</b> × what it was at 1 m` + (st.lamp ? ' · the lamp is a point source when it is smaller than the patch: it gets dimmer.' : ' · constant: radiance does not depend on distance.');
        }
        upd();
      } },
    { type: 'callout', kind: 'nerd', title: 'Why does a star get dimmer then?', html: `<p>A distant star is far smaller than what one pixel (or one cell of your retina) covers. The pixel's measurement is then not the star's radiance but the star's radiance averaged over the pixel's cone, most of which is black sky. Its total light (irradiance at your eye) falls like 1/r². The surface brightness of a resolved object (the Sun's disc, the Moon, a galaxy's arms) does not fall with distance. Astronomers call this the conservation of surface brightness. It holds in empty space only: fog and haze absorb and scatter, which is why distant mountains do fade into blue haze.</p>` },
    { type: 'code', id: 'sun-irradiance', title: 'Sunlight on a tilted roof', canvas: [320, 180],
      task: `<p>Compute how much sunlight lands on surfaces, from the Sun's radiance and solid angle.</p>
<ol><li><code>coneSolidAngle(alpha)</code>: solid angle of a cone with half-angle <code>alpha</code> (radians): <code>2π(1 − cos α)</code>.</li>
<li><code>sunIrradiance(n, sunDir, L, omega)</code>: irradiance on a surface with unit normal <code>n</code> from a small source of radiance <code>L</code> and solid angle <code>omega</code> in direction <code>sunDir</code>. The source is so small that every ray from it has practically the same angle θ to the normal, so the sum <code>∫ L cos θ dω</code> has a single piece: <code>L · cos θ · Ω</code> (the 500 W/m² computation above). A surface facing away gets 0.</li></ol>
<p>The program then shades a sphere with it (each point's normal is a different roof tilt) and logs the irradiance on roofs of several slopes. The Sun's radiance at the ground on a clear day is the 14,700,000 W/(m²·sr) from above (<code>1.47e7</code> in code) and its angular radius, the half-angle of its cone, is 0.2665°.</p>`,
      prelude: `var SUN_L = 1.47e7;              // W / (m² · sr), clear day at sea level
var SUN_ALPHA = 0.2665 * PI / 180; // angular radius in radians`,
      starter: `function coneSolidAngle(alpha) {
  // TODO
  return 0;
}

function sunIrradiance(n, sunDir, L, omega) {
  // TODO: L * cos(theta) * omega, and never negative
  return 0;
}

const omega = coneSolidAngle(SUN_ALPHA);
log('Sun solid angle: ' + omega.toExponential(3) + ' sr');
const sun = normalize([0.6, 0.7, 0.4]);
log('Facing the sun: ' + sunIrradiance(sun, sun, SUN_L, omega).toFixed(0) + ' W/m²');
for (const slope of [0, 15, 30, 45, 60, 90]) {
  const a = slope * PI / 180;
  const roof = [Math.sin(a), Math.cos(a), 0];  // tilted toward +x
  log('Roof slope ' + slope + '°: ' + sunIrradiance(roof, sun, SUN_L, omega).toFixed(0) + ' W/m²');
}

// Shade a sphere: each pixel's normal is a different tilt. Outgoing radiance of a
// matte surface = albedo / π · E (end of this lesson); here we just show E / 1000.
render((x, y) => {
  const u = (x - width / 2) / (height * 0.42), v = (height / 2 - y) / (height * 0.42);
  const r2 = u * u + v * v;
  if (r2 > 1) return [0.02, 0.03, 0.06];
  const n = [u, v, Math.sqrt(1 - r2)];
  const E = sunIrradiance(n, normalize([0.6, 0.5, 0.6]), SUN_L, omega);
  return mul([1, 0.9, 0.75], E / 1000 + 0.03);
}, { gamma: true });`,
      solution: `function coneSolidAngle(alpha) {
  return 2 * PI * (1 - Math.cos(alpha));
}

function sunIrradiance(n, sunDir, L, omega) {
  const cos = dot(n, sunDir);
  return cos > 0 ? L * cos * omega : 0;
}

const omega = coneSolidAngle(SUN_ALPHA);
log('Sun solid angle: ' + omega.toExponential(3) + ' sr');
const sun = normalize([0.6, 0.7, 0.4]);
log('Facing the sun: ' + sunIrradiance(sun, sun, SUN_L, omega).toFixed(0) + ' W/m²');
for (const slope of [0, 15, 30, 45, 60, 90]) {
  const a = slope * PI / 180;
  const roof = [Math.sin(a), Math.cos(a), 0];  // tilted toward +x
  log('Roof slope ' + slope + '°: ' + sunIrradiance(roof, sun, SUN_L, omega).toFixed(0) + ' W/m²');
}

// Shade a sphere: each pixel's normal is a different tilt. Outgoing radiance of a
// matte surface = albedo / π · E (end of this lesson); here we just show E / 1000.
render((x, y) => {
  const u = (x - width / 2) / (height * 0.42), v = (height / 2 - y) / (height * 0.42);
  const r2 = u * u + v * v;
  if (r2 > 1) return [0.02, 0.03, 0.06];
  const n = [u, v, Math.sqrt(1 - r2)];
  const E = sunIrradiance(n, normalize([0.6, 0.5, 0.6]), SUN_L, omega);
  return mul([1, 0.9, 0.75], E / 1000 + 0.03);
}, { gamma: true });`,
      hints: [
        '<code>Math.cos</code> works in radians, and <code>alpha</code> is already in radians.',
        'The cosine between two unit vectors is their dot product: <code>const cos = dot(n, sunDir);</code>',
        'Return <code>cos &gt; 0 ? L * cos * omega : 0</code>.',
      ],
      slots: [
        { find: `  // TODO
  return 0;`, options: ['return 2 * PI * (1 - Math.cos(alpha));', 'return PI * (1 - Math.cos(alpha));', 'return 2 * PI * (1 - Math.sin(alpha));', 'return PI * alpha * alpha;'] },
        { find: `  // TODO: L * cos(theta) * omega, and never negative
  return 0;`, options: [
          'const cos = dot(n, sunDir);\nreturn cos > 0 ? L * cos * omega : 0;',
          'const cos = dot(n, sunDir);\nreturn Math.abs(L * cos * omega);',
          'const cos = dot(n, sunDir);\nreturn cos > 0 ? L * cos / omega : 0;',
          'const cos = dot(n, sunDir);\nreturn cos > 0 ? L * omega : 0;',
        ] },
      ],
      check: `const om = coneSolidAngle(SUN_ALPHA);
expect(near(om, 6.80e-5, 0.02e-5), 'The Sun covers about 6.80e-5 sr (you got ' + om.toExponential(3) + ')');
expect(near(coneSolidAngle(PI / 2), 2 * PI, 1e-9), 'A cone with half-angle 90° is the whole hemisphere: 2π sr');
expect(near(coneSolidAngle(PI), 4 * PI, 1e-9), 'Half-angle 180° is every direction: 4π sr');
const up = [0, 1, 0], sun30 = [Math.cos(PI / 6), Math.sin(PI / 6), 0];
expect(near(sunIrradiance(up, up, SUN_L, om), SUN_L * om, 1e-6), 'Sun straight overhead on flat ground: E = L · Ω ≈ ' + (SUN_L * om).toFixed(0) + ' W/m²');
expect(near(sunIrradiance(up, sun30, SUN_L, om), 0.5 * SUN_L * om, 1e-6), 'Sun 30° above the horizon: cos 60° = 0.5, so half the irradiance');
expect(sunIrradiance([0, -1, 0], up, SUN_L, om) === 0, 'A surface facing away from the sun receives 0, never a negative amount');`,
    },

    { type: 'h', text: 'The BRDF: how a surface redirects light' },
    { type: 'text', html: `<p>Light arrives at a surface from many directions (irradiance) and leaves in many directions (radiance). A material is a rule connecting the two. That rule is the <b>[[brdf|BRDF]]</b>, the Bidirectional Reflectance Distribution Function. Directions get the letter ω (lowercase omega): <code>ωi</code> points toward the light (i for incoming) and <code>ωo</code> toward the eye (o for outgoing). For light arriving from <code>ωi</code>, the BRDF says how much radiance leaves toward <code>ωo</code>, per unit of irradiance that arrived.</p>
<p>Try it with one light and one eye. The light lands on the surface; the material decides how bright the spot looks from where your eye is.</p>` },
    { type: 'widget', title: 'One light in, one eye', caption: 'Drag the yellow light and the blue eye around a point of the surface. The light is a small sun of strength 1 (head-on). The violet curve shows, for the chosen material, how strongly each viewing direction is served. The swatch is the brightness your eye sees.', setup(el, api) {
      const st = { aL: -40, aV: 30, kind: 'matte', alb: 0.8 };
      const mats = {
        matte: ['matte paint', (wi, wo) => st.alb / Math.PI],
        glossy: ['glossy plastic', (wi, wo) => { const c = Math.max(0, -wi[0] * wo[0] + wi[2] * wo[2]); return st.alb * 22 / (2 * Math.PI) * Math.pow(c, 20); }],
        mirror: ['almost a mirror', (wi, wo) => { const c = Math.max(0, -wi[0] * wo[0] + wi[2] * wo[2]); return st.alb * 402 / (2 * Math.PI) * Math.pow(c, 400); }],
      };
      const ctl = api.controls(el);
      ctl.select({ label: 'material', options: Object.keys(mats).map(k => [k, mats[k][0]]), value: st.kind, onChange: v => { st.kind = v; f.redraw(); upd(); } });
      ctl.slider({ label: 'albedo ρ', min: 0, max: 1, step: 0.01, value: st.alb, onInput: v => { st.alb = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const dir = a => [Math.sin(a * Math.PI / 180), 0, Math.cos(a * Math.PI / 180)];
      const calc = () => {
        const wi = dir(st.aL), wo = dir(st.aV), fv = mats[st.kind][1](wi, wo), E = Math.max(0, wi[2]);
        return { wi, wo, fv, E, Lo: fv * E };
      };
      const upd = () => {
        const c = calc();
        ro.innerHTML = `light ${Math.abs(st.aL).toFixed(0)}° from the normal: irradiance E = 1 × cos ${Math.abs(st.aL).toFixed(0)}° = <b>${c.E.toFixed(3)}</b><br>` +
          `eye ${Math.abs(st.aV).toFixed(0)}° from the normal: the material's number for this pair of directions f = <b>${c.fv.toFixed(3)}</b> per sr<br>` +
          `radiance seen by the eye = f × E = ${c.fv.toFixed(3)} × ${c.E.toFixed(3)} = <b>${c.Lo.toFixed(3)}</b>`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const ink = api.css('--ink'), mute = api.css('--mute'), nrm = api.css('--nrm'), vio = api.css('--vio');
        g.clearRect(0, 0, W, H);
        const lw = W * 0.72, C = [lw / 2, H - 30], R = Math.min(lw * 0.44, H - 50);
        fig.C = C; fig.R = R;
        const c = calc(), F = mats[st.kind][1];
        const P = (a, s) => [C[0] + Math.sin(a * Math.PI / 180) * R * s, C[1] - Math.cos(a * Math.PI / 180) * R * s];
        let mx = 0; const pts = [];
        for (let i = 0; i <= 180; i++) { const a = i - 90, v = F(c.wi, dir(a)); pts.push([a, v]); mx = Math.max(mx, v); }
        const sc = 0.85 / Math.max(mx, 0.3);
        g.beginPath(); pts.forEach(([a, v], i) => { const p = P(a, v * sc); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); });
        g.fillStyle = vio; g.globalAlpha = 0.18; g.fill(); g.globalAlpha = 1; g.strokeStyle = vio; g.lineWidth = 2; g.stroke();
        api.line(g, [C[0] - R * 1.05, C[1]], [C[0] + R * 1.05, C[1]], mute, 3);
        api.arrow(g, P(st.aL, 1), C, '#f5b301', 2.5);
        api.arrow(g, C, P(st.aV, 1), nrm, 2);
        api.knob(g, P(st.aL, 1), '#f5b301');
        api.text(g, 'light', P(st.aL, 1)[0], P(st.aL, 1)[1] - 16, ink, 'center', 12);
        api.knob(g, P(st.aV, 1), nrm);
        api.text(g, 'eye', P(st.aV, 1)[0], P(st.aV, 1)[1] - 16, ink, 'center', 12);
        const sw = Math.min(W - lw - 24, 80);
        if (sw > 24) {
          const v = Math.round(255 * api.v.toSRGB(Math.min(1, c.Lo * 2.5)));
          g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(lw + 12, H / 2 - sw / 2, sw, sw);
          g.strokeStyle = mute; g.lineWidth = 1; g.strokeRect(lw + 12, H / 2 - sw / 2, sw, sw);
          api.text(g, 'eye sees', lw + 12 + sw / 2, H / 2 + sw / 2 + 14, mute, 'center', 11);
        }
      }, { height: 280 });
      const setA = key => (x, y) => { const a = Math.atan2(x - f.C[0], f.C[1] - y) * 180 / Math.PI; st[key] = Math.max(-88, Math.min(88, a)); upd(); };
      api.drag(f, () => f.C ? [
        { x: f.C[0] + Math.sin(st.aL * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.aL * Math.PI / 180) * f.R, set: setA('aL') },
        { x: f.C[0] + Math.sin(st.aV * Math.PI / 180) * f.R, y: f.C[1] - Math.cos(st.aV * Math.PI / 180) * f.R, set: setA('aV') },
      ] : []);
      upd();
    } },
    { type: 'text', html: `<p>That number f, which depends on the pair of directions, is the BRDF. For matte paint it is the same for every pair, so the spot looks equally bright from everywhere. For an almost-mirror it is zero except near the mirror direction of the light, where it is huge. Brushed metal, skin, velvet, car paint: each is a different function of two directions. Lesson 14 builds realistic ones; today we need the simplest, and the rules every BRDF must obey.</p>
<p>The widget computed <code>radiance = f × E</code>. Turn that around and you have the definition: f is the bit of radiance that leaves toward the eye, divided by the bit of irradiance that arrived from the light's direction.</p>` },
    { type: 'math', formula: `<span class="hv">f(ωi, ωo)</span> = dLo(ωo) / dE(ωi) = dLo(ωo) / ( Li(ωi) · cos θi · dωi )       [1/sr]

reciprocity:            f(ωi, ωo) = f(ωo, ωi)
<span class="hl">energy conservation</span>:   ∫Ω f(ωi, ωo) · cos θo dωo  ≤  1   for every ωi`, legend: [
      ['f(ωi, ωo)', 'the [[brdf|BRDF]]: outgoing radiance toward ωo per unit of irradiance arriving from ωi. Unit 1/sr (radiance divided by irradiance).'],
      ['ωi, ωo', 'the incoming direction (toward the light) and the outgoing direction (toward the eye)'],
      ['Li, Lo', 'the radiance arriving from ωi and the radiance leaving toward ωo'],
      ['θi, θo', 'the angles between the surface normal and ωi, ωo'],
      ['dE(ωi)', 'the small irradiance contributed by the thin bundle of directions dωi around ωi: Li · cos θi · dωi, as in the ring sum'],
      ['dLo(ωo)', 'the small radiance that this bit of light adds toward ωo'],
      ['reciprocity', 'swap the light and the eye and nothing changes (Helmholtz). This is what makes tracing rays backwards from the camera legal.'],
      ['∫Ω f cos θo dωo', 'the sum over all outgoing directions of the hemisphere: the fraction of the incoming light that leaves in any direction, called the directional albedo. It must not exceed 1, or the surface creates energy.'],
    ], caption: 'The definition of the BRDF and the two laws every physically based BRDF must obey.' },
    { type: 'text', html: `<p>The next widget checks the energy law for four BRDFs. Two are matte: the correct one, which divides the albedo by π (the next section derives why), and one with the classic bug of leaving that π out. The other two are <b>Phong</b> lobes: a bump around the mirror direction, raised to a power n like the Blinn–Phong highlight in lesson 7, once as-is and once multiplied by a correction factor. On the right, a sphere of each material sits in a <b>[[white furnace test|white furnace]]</b>: a world that glows white equally in every direction. A white surface that reflects exactly what it receives looks just as bright as the world around it, so it disappears. If you can see the sphere, the BRDF gains or loses energy.</p>` },
    { type: 'widget', title: 'BRDF lobes and the white furnace', caption: 'Left: a side view of a BRDF (a slice through the light direction and the normal), for light from the direction you drag (orange). The blue lobe\'s radius is f(ωi, ωo) · cos θo: how much light leaves toward each direction. Right: a sphere of this material inside a uniformly white world. If the material conserves energy and has albedo 1, the sphere vanishes. A buggy BRDF glows; a lossy one shows dark edges. The number is the directional albedo, computed numerically.',
      setup(el, api) {
        const st = { kind: 'lambert', alb: 1, n: 20, thIn: 35 };
        const brdfs = {
          lambert: { name: 'Lambert, albedo / π', f: (wi, wo) => st.alb / Math.PI },
          nopi: { name: 'Lambert, forgot the / π', f: (wi, wo) => st.alb },
          phong: { name: 'Phong, unnormalized', f: (wi, wo) => { const r = [-wi[0], -wi[1], wi[2]]; const c = Math.max(0, r[0] * wo[0] + r[1] * wo[1] + r[2] * wo[2]); return st.alb * Math.pow(c, st.n); } },
          phongN: { name: 'Phong, normalized (n+2)/2π', f: (wi, wo) => { const r = [-wi[0], -wi[1], wi[2]]; const c = Math.max(0, r[0] * wo[0] + r[1] * wo[1] + r[2] * wo[2]); return st.alb * (st.n + 2) / (2 * Math.PI) * Math.pow(c, st.n); } },
        };
        const dirAlb = (th) => {
          const wi = [Math.sin(th), 0, Math.cos(th)], F = brdfs[st.kind].f;
          const NT = 48, NP = 96; let s = 0;
          for (let i = 0; i < NT; i++) { const t = (i + 0.5) / NT * Math.PI / 2, st2 = Math.sin(t), ct = Math.cos(t);
            for (let j = 0; j < NP; j++) { const p = (j + 0.5) / NP * 2 * Math.PI; const wo = [st2 * Math.cos(p), st2 * Math.sin(p), ct]; s += F(wi, wo) * ct * st2; } }
          return s * (Math.PI / 2 / NT) * (2 * Math.PI / NP);
        };
        let table = [];
        const rebuild = () => { table = []; for (let k = 0; k <= 24; k++) table.push(dirAlb(k / 24 * Math.PI / 2 * 0.999)); };
        const albAt = th => { const x = th / (Math.PI / 2) * 24, i = Math.min(23, Math.floor(x)), t = x - i; return table[i] * (1 - t) + table[i + 1] * t; };
        const off = document.createElement('canvas'); const S = 120; off.width = S; off.height = S;
        const octx = off.getContext('2d'); const img = octx.createImageData(S, S);
        const disp = v => Math.round(255 * api.v.toSRGB(Math.min(1, v * 0.62)));
        const renderSphere = () => {
          for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r2 = u * u + v * v;
            let L = 1;
            if (r2 < 0.8 * 0.8) { const nz = Math.sqrt(1 - r2 / 0.64); L = albAt(Math.acos(Math.min(1, nz))); }
            const i = (y * S + x) * 4, d = disp(L); img.data[i] = d; img.data[i + 1] = d; img.data[i + 2] = d; img.data[i + 3] = 255;
          }
          octx.putImageData(img, 0, 0);
        };
        const f = api.fig(el, (g, W, H, fig) => {
          g.clearRect(0, 0, W, H);
          const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), nrm = api.css('--nrm');
          const side = Math.min(H - 20, W * 0.36);
          const lw = W - side - 30;
          const cx = lw / 2, cy = H - 34, R = Math.min(lw * 0.42, H * 0.7);
          fig.geo = { cx, cy, R };
          api.line(g, [cx - R * 1.1, cy], [cx + R * 1.1, cy], mute, 2);
          const th = st.thIn * Math.PI / 180;
          const wi = [-Math.sin(th), 0, Math.cos(th)];
          const lp =[cx - Math.sin(th) * R, cy - Math.cos(th) * R];
          api.arrow(g, lp, [cx, cy], ray, 2.5);
          api.knob(g, lp, ray);
          const F = brdfs[st.kind].f;
          let mx = 0; const pts = [];
          for (let k = 0; k <= 180; k++) { const a = -Math.PI / 2 + k / 180 * Math.PI; const wo = [Math.sin(a), 0, Math.cos(a)]; const v = F(wi, wo) * Math.cos(a); pts.push([a, v]); mx = Math.max(mx, v); }
          const scale = R * 0.85 / Math.max(mx, 0.35);
          g.save(); g.globalAlpha = 0.25; g.fillStyle = nrm; g.beginPath();
          pts.forEach(([a, v], k) => { const x = cx + Math.sin(a) * v * scale, y = cy - Math.cos(a) * v * scale; k ? g.lineTo(x, y) : g.moveTo(x, y); });
          g.closePath(); g.fill(); g.restore();
          g.strokeStyle = nrm; g.lineWidth = 2; g.beginPath();
          pts.forEach(([a, v], k) => { const x = cx + Math.sin(a) * v * scale, y = cy - Math.cos(a) * v * scale; k ? g.lineTo(x, y) : g.moveTo(x, y); });
          g.stroke();
          api.text(g, 'light in', lp[0] - 10, lp[1] - 14, ray, 'center', 12);
          const sx = W - side - 10, sy = (H - side) / 2;
          g.imageSmoothingEnabled = true;
          g.drawImage(off, sx, sy, side, side);
          api.text(g, 'white furnace', sx + side / 2, sy + 12, '#555', 'center', 11);
        }, { height: RAD_FIG_H });
        api.drag(f, () => { const q = f.geo; if (!q) return []; const th = st.thIn * Math.PI / 180; return [{ x: q.cx - Math.sin(th) * q.R, y: q.cy - Math.cos(th) * q.R, set(x, y) { const a = Math.atan2(q.cx - x, q.cy - y); st.thIn = Math.max(-89, Math.min(89, a * 180 / Math.PI)); upd(false); } }]; });
        const c = api.controls(el);
        c.select({ label: 'BRDF', options: Object.keys(brdfs).map(k => [k, brdfs[k].name]), value: st.kind, onChange: v => { st.kind = v; upd(true); } });
        c.slider({ label: 'Albedo ρ', min: 0, max: 1, step: 0.01, value: st.alb, onInput: v => { st.alb = v; upd(true); } });
        c.slider({ label: 'Phong exponent n', min: 1, max: 100, step: 1, value: st.n, format: v => String(v), onInput: v => { st.n = v; upd(true); } });
        const ro = api.readout(el);
        function upd(full) {
          if (full) { rebuild(); renderSphere(); }
          const th = Math.abs(st.thIn) * Math.PI / 180;
          const a = dirAlb(th), a0 = table[0];
          ro.innerHTML = `light arriving at θi = ${Math.abs(st.thIn).toFixed(0)}° · directional albedo ∫ f cos θo dωo = <b>${a.toFixed(3)}</b> ` + (a > 1.005 ? '<b style="color:var(--bad)">&gt; 1: this surface creates energy</b>' : '(≤ 1: fine)') + ` · at normal incidence: ${a0.toFixed(3)}`;
          f.redraw();
        }
        upd(true);
      } },

    { type: 'h', text: 'Deriving the Lambert BRDF: albedo / π' },
    { type: 'text', html: `<p>A <b>[[lambertian]]</b> surface (chalk, matte paint, paper) looks equally bright from every direction. In BRDF language: <code>f</code> is a constant. Which constant? It must reflect exactly the fraction ρ (the Greek letter rho, used for the [[albedo]]) of the light it receives. The answer hides in one sum over the hemisphere, the most important one in rendering: <code>∫ cos θ dω</code>, the cosine-weighted size of the hemisphere. You met it in the ring widget, where it came out close to π. Now you will compute it yourself.</p>
<p>The rings were enough for a sky that is the same all around. A general sum over directions also has to split each ring into pieces around the normal, like a map of latitude and longitude: θ is the angle down from the top (the normal), φ (phi) the angle around it. Explore those cells below.</p>` },
    { type: 'widget', title: 'Cells on the hemisphere', caption: 'The dome of directions seen from straight above: the centre is straight up (the normal), the rim is the horizon. It is cut into cells: n steps in θ (down from the top) and 2n steps in φ (around). Hover or tap a cell. The first choice counts each cell by its true area on the dome; the second counts the area of its shadow on the floor, which is the area × cos θ.', setup(el, api) {
      const st = { n: 6, mode: 'area', sel: [2, 1] };
      const ctl = api.controls(el);
      ctl.slider({ label: 'n (θ steps)', min: 2, max: 24, step: 1, value: st.n, format: v => String(Math.round(v)), onInput: v => { st.n = Math.round(v); st.sel = [Math.min(st.sel[0], st.n - 1), Math.min(st.sel[1], 2 * st.n - 1)]; f.redraw(); upd(); } });
      ctl.select({ label: 'count each cell by', options: [['area', 'its area on the dome'], ['shadow', 'its shadow on the floor']], value: st.mode, onChange: v => { st.mode = v; f.redraw(); upd(); } });
      const ro = api.readout(el);
      const cell = (i, j) => {
        const dT = Math.PI / 2 / st.n, dP = 2 * Math.PI / (2 * st.n), t = (i + 0.5) * dT;
        const area = Math.sin(t) * dT * dP;
        return { dT, dP, t, a: i * dT, b: (i + 1) * dT, p0: j * dP, p1: (j + 1) * dP, area, exact: dP * (Math.cos(i * dT) - Math.cos((i + 1) * dT)), shadow: Math.cos(t) * area };
      };
      const deg = r => (r * 180 / Math.PI).toFixed(1) + '°';
      const upd = () => {
        const c = cell(st.sel[0], st.sel[1]);
        let sA = 0, sS = 0;
        for (let i = 0; i < st.n; i++) { const q = cell(i, 0); sA += q.area * 2 * st.n; sS += q.shadow * 2 * st.n; }
        ro.innerHTML = `cell: θ from ${deg(c.a)} to ${deg(c.b)}, φ from ${deg(c.p0)} to ${deg(c.p1)} · dθ = ${c.dT.toFixed(4)}, dφ = ${c.dP.toFixed(4)} (radians)<br>` +
          `area ≈ sin θ · dθ · dφ = ${Math.sin(c.t).toFixed(3)} × ${c.dT.toFixed(4)} × ${c.dP.toFixed(4)} = <b>${c.area.toFixed(5)}</b> sr (exact ${c.exact.toFixed(5)}) · its shadow ≈ cos θ × area = ${Math.cos(c.t).toFixed(3)} × ${c.area.toFixed(5)} = <b>${c.shadow.toFixed(5)}</b><br>` +
          `all ${2 * st.n * st.n} cells: areas add up to <b>${sA.toFixed(4)}</b> (2π = ${(2 * Math.PI).toFixed(4)}) · shadows add up to <b>${sS.toFixed(4)}</b> (π = ${Math.PI.toFixed(4)}, the area of the unit disc)`;
      };
      const f = api.fig(el, (g, W, H, fig) => {
        const ink = api.css('--ink'), mute = api.css('--mute'), ray = api.css('--ray'), line = api.css('--line');
        g.clearRect(0, 0, W, H);
        const C = [W / 2, H / 2], R = Math.min(W, H) * 0.45;
        fig.C = C; fig.R = R;
        let mx = 0;
        for (let i = 0; i < st.n; i++) mx = Math.max(mx, st.mode === 'area' ? cell(i, 0).area : cell(i, 0).shadow);
        for (let i = 0; i < st.n; i++) for (let j = 0; j < 2 * st.n; j++) {
          const c = cell(i, j), v = st.mode === 'area' ? c.area : c.shadow;
          const r0 = Math.sin(c.a) * R, r1 = Math.sin(c.b) * R;
          g.beginPath(); g.arc(C[0], C[1], r1, -c.p1, -c.p0); g.arc(C[0], C[1], r0, -c.p0, -c.p1, true); g.closePath();
          g.fillStyle = ray; g.globalAlpha = 0.1 + 0.7 * v / mx; g.fill(); g.globalAlpha = 1;
          const on = i === st.sel[0] && j === st.sel[1];
          g.strokeStyle = on ? ink : line; g.lineWidth = on ? 2.5 : 1; g.stroke();
        }
        api.circle(g, C, R, mute, null, 1.5);
        api.text(g, 'normal (top)', C[0], C[1] - 4, ink, 'center', 11, 700);
        api.text(g, 'horizon', C[0] + R * 0.72, C[1] + R * 0.78, mute, 'left', 11);
      }, { height: 300 });
      const pick = e => {
        if (!f.C) return;
        const r = f.canvas.getBoundingClientRect(), x = e.clientX - r.left - f.C[0], y = f.C[1] - (e.clientY - r.top), d = Math.hypot(x, y) / f.R;
        if (d >= 1) return;
        const t = Math.asin(d);
        let p = Math.atan2(y, x); if (p < 0) p += 2 * Math.PI;
        const i = Math.min(st.n - 1, Math.floor(t / (Math.PI / 2) * st.n)), j = Math.min(2 * st.n - 1, Math.floor(p / (2 * Math.PI) * 2 * st.n));
        if (i !== st.sel[0] || j !== st.sel[1]) { st.sel = [i, j]; f.redraw(); upd(); }
      };
      f.canvas.addEventListener('pointermove', pick);
      f.canvas.addEventListener('pointerdown', pick);
      upd();
    } },
    { type: 'text', html: `<p>Cells near the top are tiny: the circles of latitude shrink toward the pole, so a step in φ there covers almost nothing. That is the sin θ factor. Cells near the horizon have a big area but a thin shadow: that is the cos θ factor. Seen from above, the shadows of all cells tile the unit disc exactly, so they must add up to its area, π.</p>` },
    { type: 'math', formula: `<span class="hb">dω</span> = sin θ · dθ · dφ`, legend: [
      ['dω', 'the solid angle of one tiny cell of directions'],
      ['θ, φ', 'polar angle (down from the normal, 0 to π/2 for a hemisphere) and azimuth (around the normal, 0 to 2π)'],
      ['dθ, dφ', 'the size of one step in each angle, in radians'],
      ['sin θ', 'circles of latitude shrink toward the pole: at polar angle θ, a step dφ is only sin θ · dφ long'],
    ], caption: 'The area of a small cell on the unit sphere. Summing f · sin θ · dθ · dφ over all cells is how you integrate any function over directions.' },
    { type: 'code', id: 'cos-integral', title: 'Integrate over the hemisphere with a Riemann sum', canvas: [320, 180],
      task: `<p>Check the π with your own hands. Write <code>integrateHemisphere(f, n)</code> which computes <code>∫Ω f(θ, φ) dω</code> the way the widget did, as a sum over cells:</p>
<ul><li>Split θ, from 0 to π/2, into <code>n</code> equal steps and φ, from 0 to 2π, into <code>2n</code> equal steps.</li>
<li>Evaluate <code>f</code> at the <b>middle</b> of each cell: <code>θ = (i + 0.5) · dθ</code>, <code>φ = (j + 0.5) · dφ</code>.</li>
<li>Add up <code>f(θ, φ) · sin θ · dθ · dφ</code> (the sin θ is the shrinking of the cells toward the pole).</li></ul>
<p>A sum like this, "value in the middle of each piece × size of the piece", is called a <b>Riemann sum</b>: an integral the way a computer does it. The code below then checks a few integrals and charts how the error shrinks as <code>n</code> grows (on a log-log plot: each step along either axis multiplies the value).</p>`,
      starter: `function integrateHemisphere(f, n) {
  const dTheta = (PI / 2) / n, dPhi = (2 * PI) / (2 * n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 2 * n; j++) {
      // TODO: theta, phi at the cell centre; add f * sin(theta) * dTheta * dPhi
    }
  }
  return sum;
}

log('solid angle of the hemisphere: ' + integrateHemisphere((t, p) => 1, 100) + '  (2π = ' + 2 * PI + ')');
log('∫ cos θ dω: ' + integrateHemisphere((t, p) => Math.cos(t), 100) + '  (π = ' + PI + ')');

const pts = [];
for (const n of [2, 4, 8, 16, 32, 64, 128]) pts.push([n, Math.abs(integrateHemisphere((t, p) => Math.cos(t), n) - PI) + 1e-16]);
chart({ lines: [{ points: pts, label: '|error|' }], logx: true, logy: true, xlabel: 'n (θ steps)', ylabel: 'error of ∫ cos θ dω' });`,
      solution: `function integrateHemisphere(f, n) {
  const dTheta = (PI / 2) / n, dPhi = (2 * PI) / (2 * n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const theta = (i + 0.5) * dTheta;
    for (let j = 0; j < 2 * n; j++) {
      const phi = (j + 0.5) * dPhi;
      sum += f(theta, phi) * Math.sin(theta) * dTheta * dPhi;
    }
  }
  return sum;
}

log('solid angle of the hemisphere: ' + integrateHemisphere((t, p) => 1, 100) + '  (2π = ' + 2 * PI + ')');
log('∫ cos θ dω: ' + integrateHemisphere((t, p) => Math.cos(t), 100) + '  (π = ' + PI + ')');

const pts = [];
for (const n of [2, 4, 8, 16, 32, 64, 128]) pts.push([n, Math.abs(integrateHemisphere((t, p) => Math.cos(t), n) - PI) + 1e-16]);
chart({ lines: [{ points: pts, label: '|error|' }], logx: true, logy: true, xlabel: 'n (θ steps)', ylabel: 'error of ∫ cos θ dω' });`,
      hints: [
        'Inside the outer loop: <code>const theta = (i + 0.5) * dTheta;</code> Inside the inner loop: <code>const phi = (j + 0.5) * dPhi;</code>',
        'Then <code>sum += f(theta, phi) * Math.sin(theta) * dTheta * dPhi;</code>',
      ],
      slots: [
        { find: `      // TODO: theta, phi at the cell centre; add f * sin(theta) * dTheta * dPhi`, options: [
          'const theta = (i + 0.5) * dTheta;\nconst phi = (j + 0.5) * dPhi;\nsum += f(theta, phi) * Math.sin(theta) * dTheta * dPhi;',
          'const theta = (i + 0.5) * dTheta;\nconst phi = (j + 0.5) * dPhi;\nsum += f(theta, phi) * theta * dTheta * dPhi;',
          'const theta = i * dTheta;\nconst phi = j * dPhi;\nsum += f(theta, phi) * Math.sin(theta) * dTheta * dPhi;',
          'const theta = (i + 0.5) * dTheta;\nconst phi = (j + 0.5) * dTheta;\nsum += f(theta, phi) * Math.sin(theta) * dTheta * dPhi;',
        ] },
      ],
      check: `expect(near(integrateHemisphere((t, p) => 1, 100), 2 * PI, 1e-3), 'Integrating 1 gives the solid angle of the hemisphere, 2π ≈ 6.2832');
expect(near(integrateHemisphere((t, p) => Math.cos(t), 100), PI, 1e-3), '∫ cos θ dω = π ≈ 3.1416: the number behind albedo / π');
expect(near(integrateHemisphere((t, p) => Math.cos(t) ** 2, 100), 2 * PI / 3, 1e-3), '∫ cos² θ dω = 2π/3 ≈ 2.0944');
expect(near(integrateHemisphere((t, p) => (p < PI ? 1 : 0), 100), PI, 1e-3), 'Half of the hemisphere (φ < π) is π sr: φ must run all the way around, 0 to 2π');
expect(near(integrateHemisphere((t, p) => 0.8 / PI * Math.cos(t), 100), 0.8, 1e-3), 'A Lambert BRDF of albedo 0.8 reflects exactly 0.8 of the light: ∫ (0.8/π) cos θ dω = 0.8');`,
    },
    { type: 'steps', title: 'From "equally bright everywhere" to ρ / π', items: [
      { title: 'Constant BRDF', html: `<p>Say <code>f(ωi, ωo) = k</code> for all directions. The outgoing radiance is <code>k</code> times the irradiance: <code>Lo = k · E</code>. The same in every direction, as promised.</p>` },
      { title: 'How much power leaves?', html: `<p>The power leaving each square metre is the outgoing radiance summed over the hemisphere, each direction weighted by its cosine, exactly like the ring sum for incoming light:</p><pre>power out = ∫ Lo · cos θ dω = k · E · ∫ cos θ dω = k · E · π</pre><p>The π is the number your Riemann sum just produced.</p>` },
      { title: 'Energy balance', html: `<p>The surface reflects the fraction ρ of what it receives, so the power out must be <code>ρ · E</code>. Therefore <code>k · E · π = ρ · E</code>, and <code>k = ρ / π</code>.</p>` },
      { title: 'Check with numbers', html: `<p>A white Lambertian surface (ρ = 1) has BRDF 1/π ≈ 0.318 per steradian. Under a uniform sky of radiance 2, the irradiance is π · 2 ≈ 6.28, and the outgoing radiance is 0.318 × 6.28 = 2: it looks exactly as bright as the sky.</p><p>This is the 1/π that lesson 7 left out: there a "white" sun of <code>[1, 1, 1]</code> stood for an irradiance of π, so that <code>albedo / π · E</code> came out as plain <code>albedo</code>.</p>` },
    ] },
    { type: 'math', formula: `∫ cos θ dω = <span class="hl">π</span>          f_Lambert = <span class="hv">ρ / π</span>`, legend: [
      ['∫ cos θ dω', 'the cosine-weighted size of the hemisphere: the area of its shadow on the floor, a unit disc'],
      ['ρ', '[[albedo]], between 0 and 1 for each colour channel'],
      ['ρ / π', 'the BRDF of a perfect matte surface, in 1/sr'],
    ], caption: 'The two constants behind every diffuse surface in this course.' },
    { type: 'callout', kind: 'nerd', title: 'The same π with pencil and paper', html: `<p>For readers who remember calculus from school; nothing later depends on it. With <code>dω = sin θ dθ dφ</code> the integral splits into two. Nothing depends on φ, so going around gives a factor 2π. For the θ part, <code>cos θ sin θ</code> is the derivative (the rate of change) of <code>sin²θ / 2</code>, so the sum from θ = 0 to θ = π/2 is the difference of that function at the two ends:</p><pre>∫₀^π/2 cos θ sin θ dθ = [sin²θ / 2]₀^π/2 = 1/2 − 0 = 1/2
∫ cos θ dω = 2π · 1/2 = π</pre><p>The picture with the shadows on the floor, where the whole dome projects onto a unit disc of area π, is called Nusselt's analog.</p>` },
    { type: 'callout', kind: 'nerd', title: 'Look at the slope of that chart', html: `<p>On the log-log plot the error of your sum (the "midpoint rule": one value from the middle of each cell) falls along a straight line of slope −2: double <code>n</code>, four times less error. Excellent, for a smooth 2D integral. Now imagine the sum behind a real pixel: light arriving at a point that arrived at another point, that arrived... Each bounce adds two dimensions, and a grid with 100 steps per dimension over 10 bounces would need 100²⁰ cells. Grids die in high dimensions. Lesson 11 introduces Monte Carlo integration, whose error falls more slowly (1/√N) but does not care about the number of dimensions at all.</p>` },
    { type: 'quiz', q: 'A path tracer computes a white floor (albedo 1, Lambertian) under a uniform sky of radiance 2. What radiance must the floor have?', options: [
      { text: '4π ≈ 12.57: radiance 2 times the 2π steradians of the sky', why: 'That forgets the cosine: light arriving at a slant delivers less, so the irradiance is π · 2, not 2π · 2. And an irradiance is still not the radiance of the floor.' },
      { text: '2π ≈ 6.28: the irradiance on the floor', why: 'The irradiance is right, but irradiance (W/m²) and radiance (W/(m²·sr)) are different quantities; the BRDF (1/π) converts one into the other.' },
      '2: irradiance π · 2, times the BRDF 1/π',
      { text: '2 / π ≈ 0.64', why: 'You applied the 1/π but forgot that the irradiance is π times the sky radiance.' },
    ], answer: 2, explain: 'E = ∫ L cos θ dω = π L = 2π, and Lo = f · E = (1/π) · 2π = 2. A perfectly white matte object under a uniform sky is exactly as bright as the sky. That is the white furnace test.' },

    { type: 'h', text: 'Energy conservation, checked by a computer' },
    { type: 'text', html: `<p>The <b>[[white furnace test]]</b> turns this into a renderer debugging tool. Place a white, energy-conserving object inside a uniformly white environment and render. Every point receives radiance 1 from everywhere, reflects all of it, and sends out radiance 1: the object disappears. If you can see it, your BRDF or your sampling code creates or loses energy. Production renderers (Cycles, Arnold, RenderMan) run furnace tests in their test suites, and you will use the same idea in the checks of lessons 12 and 13.</p>
<p>Let's apply it to BRDFs directly. The directional albedo <code>R(ωo) = ∫ f(ωi, ωo) cos θi dωi</code> must be at most 1 for every direction. (By reciprocity, integrating over the incoming or the outgoing direction gives the same number.)</p>` },
    { type: 'code', id: 'energy', title: 'Catch a BRDF that creates energy', canvas: [320, 180],
      task: `<p>The prelude defines four BRDFs as functions <code>brdf(wi, wo)</code> in a local frame where the normal is <code>[0, 0, 1]</code>, plus <code>dirFromAngles(theta, phi)</code>.</p>
<ol><li>Write <code>directionalAlbedo(brdf, wo, n)</code>: a midpoint Riemann sum over the hemisphere (θ: n steps, φ: 2n steps) of <code>brdf(wi, wo) · cos θ · sin θ · dθ · dφ</code>, with <code>wi = dirFromAngles(θ, φ)</code>.</li>
<li>Write <code>conservesEnergy(brdf)</code>: true when the directional albedo is at most 1.001 for every <code>wo</code> at θ = 0°, 10°, …, 80° (φ = 0), with <code>n = 60</code>.</li></ol>
<p>The program then charts the directional albedo against the viewing angle for each BRDF.</p>`,
      prelude: `function dirFromAngles(theta, phi) {
  return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
}
function mirrorOf(w) { return [-w[0], -w[1], w[2]]; }
// matte: constant albedo / π
function lambert(albedo) { return function (wi, wo) { return albedo / PI; }; }
// a classic bug: no division by π
function lambertNoPi(albedo) { return function (wi, wo) { return albedo; }; }
// shiny lobe around the mirror direction, as in many old renderers
function phong(ks, e) { return function (wi, wo) { return ks * Math.pow(Math.max(0, dot(mirrorOf(wi), wo)), e); }; }
// the same lobe with the normalization factor (e + 2) / (2π)
function phongNormalized(ks, e) { return function (wi, wo) { return ks * (e + 2) / (2 * PI) * Math.pow(Math.max(0, dot(mirrorOf(wi), wo)), e); }; }`,
      starter: `function directionalAlbedo(brdf, wo, n) {
  // TODO: Riemann sum of brdf(wi, wo) * cos(theta) * sin(theta) * dTheta * dPhi
  return 0;
}

function conservesEnergy(brdf) {
  // TODO: check every viewing angle 0°, 10°, ..., 80°
  return true;
}

const tests = [['lambert 0.9', lambert(0.9)], ['lambert, no /π', lambertNoPi(0.9)], ['phong e=1', phong(1, 1)], ['phong normalized e=10', phongNormalized(1, 10)]];
const lines = [];
for (const [name, b] of tests) {
  const pts = [];
  for (let deg = 0; deg <= 85; deg += 5) pts.push([deg, directionalAlbedo(b, dirFromAngles(deg * PI / 180, 0), 40)]);
  lines.push({ points: pts, label: name });
  log(name + ': albedo at normal view ' + pts[0][1].toFixed(3) + ', conserves energy: ' + conservesEnergy(b));
}
lines.push({ points: [[0, 1], [85, 1]], color: '#888', dash: true });
chart({ lines, xlabel: 'viewing angle θo (degrees)', ylabel: 'directional albedo', ymin: 0 });`,
      solution: `function directionalAlbedo(brdf, wo, n) {
  const dTheta = (PI / 2) / n, dPhi = (2 * PI) / (2 * n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const theta = (i + 0.5) * dTheta;
    for (let j = 0; j < 2 * n; j++) {
      const wi = dirFromAngles(theta, (j + 0.5) * dPhi);
      sum += brdf(wi, wo) * Math.cos(theta) * Math.sin(theta) * dTheta * dPhi;
    }
  }
  return sum;
}

function conservesEnergy(brdf) {
  for (let deg = 0; deg <= 80; deg += 10) {
    if (directionalAlbedo(brdf, dirFromAngles(deg * PI / 180, 0), 60) > 1.001) return false;
  }
  return true;
}

const tests = [['lambert 0.9', lambert(0.9)], ['lambert, no /π', lambertNoPi(0.9)], ['phong e=1', phong(1, 1)], ['phong normalized e=10', phongNormalized(1, 10)]];
const lines = [];
for (const [name, b] of tests) {
  const pts = [];
  for (let deg = 0; deg <= 85; deg += 5) pts.push([deg, directionalAlbedo(b, dirFromAngles(deg * PI / 180, 0), 40)]);
  lines.push({ points: pts, label: name });
  log(name + ': albedo at normal view ' + pts[0][1].toFixed(3) + ', conserves energy: ' + conservesEnergy(b));
}
lines.push({ points: [[0, 1], [85, 1]], color: '#888', dash: true });
chart({ lines, xlabel: 'viewing angle θo (degrees)', ylabel: 'directional albedo', ymin: 0 });`,
      hints: [
        'It is the integral from the previous exercise with an extra factor: inside the double loop, <code>const wi = dirFromAngles(theta, phi);</code> and <code>sum += brdf(wi, wo) * Math.cos(theta) * Math.sin(theta) * dTheta * dPhi;</code>',
        '<code>conservesEnergy</code>: loop <code>for (let deg = 0; deg &lt;= 80; deg += 10)</code>, build <code>wo = dirFromAngles(deg * PI / 180, 0)</code>, and return false as soon as an albedo exceeds 1.001.',
      ],
      slots: [
        { find: `  // TODO: Riemann sum of brdf(wi, wo) * cos(theta) * sin(theta) * dTheta * dPhi
  return 0;`, options: [
          'const dTheta = (PI / 2) / n, dPhi = 2 * PI / (2 * n);\nlet sum = 0;\nfor (let i = 0; i < n; i++) {\n  const theta = (i + 0.5) * dTheta;\n  for (let j = 0; j < 2 * n; j++) {\n    const wi = dirFromAngles(theta, (j + 0.5) * dPhi);\n    const f = brdf(wi, wo);\n    sum += f * Math.cos(theta) * Math.sin(theta) * dTheta * dPhi;\n  }\n}\nreturn sum;',
          'const dTheta = (PI / 2) / n, dPhi = 2 * PI / (2 * n);\nlet sum = 0;\nfor (let i = 0; i < n; i++) {\n  const theta = (i + 0.5) * dTheta;\n  for (let j = 0; j < 2 * n; j++) {\n    const wi = dirFromAngles(theta, (j + 0.5) * dPhi);\n    const f = brdf(wi, wo);\n    sum += f * Math.sin(theta) * Math.sin(theta) * dTheta * dPhi;\n  }\n}\nreturn sum;',
          'const dTheta = (PI / 2) / n, dPhi = 2 * PI / (2 * n);\nlet sum = 0;\nfor (let i = 0; i < n; i++) {\n  const theta = (i + 0.5) * dTheta;\n  for (let j = 0; j < 2 * n; j++) {\n    const wi = dirFromAngles(theta, (j + 0.5) * dPhi);\n    const f = brdf(wi, wo);\n    sum += f * Math.cos(theta) * Math.cos(theta) * dTheta * dPhi;\n  }\n}\nreturn sum;',
          'const dTheta = (PI / 2) / n, dPhi = PI / (2 * n);\nlet sum = 0;\nfor (let i = 0; i < n; i++) {\n  const theta = (i + 0.5) * dTheta;\n  for (let j = 0; j < 2 * n; j++) {\n    const wi = dirFromAngles(theta, (j + 0.5) * dPhi);\n    const f = brdf(wi, wo);\n    sum += f * Math.cos(theta) * Math.sin(theta) * dTheta * dPhi;\n  }\n}\nreturn sum;',
        ] },
        { find: `  // TODO: check every viewing angle 0°, 10°, ..., 80°
  return true;`, options: [
          'for (let deg = 0; deg <= 80; deg += 10) {\n  const wo = dirFromAngles(deg * PI / 180, 0);\n  if (directionalAlbedo(brdf, wo, 60) > 1.001) return false;\n}\nreturn true;',
          'for (let deg = 0; deg <= 80; deg += 10) {\n  const wo = dirFromAngles(deg * PI / 180, 0);\n  if (directionalAlbedo(brdf, wo, 60) < 1.001) return false;\n}\nreturn true;',
          'for (let deg = 0; deg <= 80; deg += 10) {\n  const wo = dirFromAngles(deg * PI / 180, 0);\n  if (directionalAlbedo(brdf, wo, 60) <= 1.001) return true;\n}\nreturn false;',
          'for (let deg = 0; deg <= 80; deg += 10) {\n  const wo = dirFromAngles(deg * PI / 180, 0);\n  if (directionalAlbedo(brdf, wo, 60) > 1.001) return true;\n}\nreturn false;',
        ] },
      ],
      check: `const up = [0, 0, 1];
expect(near(directionalAlbedo(lambert(0.8), up, 60), 0.8, 2e-3), 'Lambert with albedo 0.8 reflects 0.8 of the light');
expect(near(directionalAlbedo(lambertNoPi(0.8), up, 60), 0.8 * PI, 5e-3), 'Without the /π it reflects 0.8 · π ≈ 2.51: it creates energy');
expect(near(directionalAlbedo(phong(1, 1), up, 60), 2 * PI / 3, 5e-3), 'Unnormalized Phong with exponent 1 at normal incidence: ∫ cos² θ dω = 2π/3 ≈ 2.09');
expect(near(directionalAlbedo(phongNormalized(1, 20), up, 60), 1, 0.01), 'Normalized Phong at normal incidence reflects exactly ks = 1: that is what (e + 2)/(2π) is for');
expect(conservesEnergy(lambert(0.95)) === true && conservesEnergy(phongNormalized(0.9, 30)) === true, 'Lambert (albedo ≤ 1) and normalized Phong pass');
expect(conservesEnergy(lambertNoPi(0.5)) === false && conservesEnergy(phong(1, 2)) === false, 'Lambert without /π and unnormalized Phong with a wide lobe (exponent 2: albedo 2π/4 ≈ 1.57) fail: they reflect more than they receive');`,
    },
    { type: 'callout', kind: 'warn', title: 'Energy loss is legal, energy gain is not', html: `<p>In the chart, normalized Phong drops below 1 at grazing angles: part of its lobe points below the horizon and is cut off. That surface loses some energy, which is allowed (it just looks a little darker at the edges, as you saw in the furnace). Energy <i>gain</i> is never allowed: in a path tracer, a BRDF with albedo above 1 makes light grow with every bounce, and a closed room would get brighter forever. Real metals and rough materials need careful compensation for that energy loss; lesson 14 comes back to it.</p>` },

    { type: 'recap', items: [
      '[[radiant flux|Power]] Φ (W) → [[irradiance]] E = dΦ/dA (W/m²) → [[radiance]] L = d²Φ / (dA cos θ dω) (W/(m²·sr)).',
      '[[solid angle|Solid angle]] is area on the unit sphere: the sphere is 4π sr, a hemisphere 2π sr, a cone 2π(1 − cos α), the Sun 6.8·10⁻⁵ sr.',
      'From a small lamp, E = Φ/(4πr²) · cos θ: the [[inverse-square law]] and the [[cosine factor]].',
      'Radiance is constant along a ray in empty space, and a camera pixel measures it. That is why rays carry radiance.',
      'E = ∫ L cos θ dω. Under a uniform sky, E = π L, because ∫ cos θ dω over the hemisphere is π.',
      'The [[brdf|BRDF]] f(ωi, ωo) maps incoming irradiance to outgoing radiance; it must be reciprocal and conserve energy, ∫ f cos θ dω ≤ 1.',
      'A [[lambertian]] surface has f = ρ / π. The [[white furnace test]] makes a correct white object vanish.',
    ] },
    { type: 'text', html: `<p><b>Next:</b> you now know what a path tracer has to compute: integrals of radiance times BRDF times cosine over the hemisphere, nested bounce after bounce. Grids cannot do nested integrals in many dimensions. In lesson 11 you will learn probability from zero and the trick that can: Monte Carlo integration, estimating any integral by averaging random samples.</p>` },
  ],
});
}
