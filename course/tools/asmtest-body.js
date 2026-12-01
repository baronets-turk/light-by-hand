const ctx = await page.context().browser().newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.route('http://lbh.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
await p.goto('http://lbh.test/index.html', { waitUntil: 'load' });
await p.waitForTimeout(600);
const ids = await p.$$eval('.side a.li', as => as.map(a => a.getAttribute('href')).filter(h => h.startsWith('?lesson=')).map(h => h.slice(8)));
const report = [];
const runOnce = async (b, isGL) => {
  await b.$eval('.cb-bar .btn.pri', e => e.click());
  const t0 = Date.now();
  let r;
  while (Date.now() - t0 < (isGL ? 8000 : 150000)) {
    await p.waitForTimeout(isGL ? 400 : 300);
    r = await b.evaluate(el => ({ busy: !!el.querySelector('.btn.busy'), bad: el.querySelectorAll('.cb-console .cl.bad').length, ok: el.querySelectorAll('.cb-console .cl.ok').length, text: [...el.querySelectorAll('.cb-console .cl')].map(c => c.textContent).slice(0, 6).join(' / ') }));
    if (r.bad) break;
    if (!isGL && !r.busy && (r.ok || r.bad)) break;
    if (isGL && r.ok > 1) break;
  }
  await b.evaluate(el => { const s = [...el.querySelectorAll('.cb-bar .btn')].find(x => x.textContent.includes('Stop')); if (s) s.click(); });
  return r;
};
const pick = async (b, k, j) => {
  await b.$eval(`.asm-slot[data-k="${k}"]`, e => e.click());
  await b.$eval(`.asm-menu .asm-opt[data-i="${j}"]`, e => e.click());
  await b.evaluate(el => { const o = el.querySelector('.asm-slot.open'); if (o) o.click(); });
};
for (const id of ids) {
  if (ONLY && !ONLY.includes(id)) continue;
  await p.goto('http://lbh.test/index.html?lesson=' + id, { waitUntil: 'load' });
  await p.waitForTimeout(700);
  const blocks = await p.$$('.b-code');
  for (const b of blocks) {
    if (!(await b.$('.cb-mode'))) continue;
    const title = await b.$eval('.cb-title', e => e.textContent);
    const isGL = await b.$eval('.cb-lang', e => e.textContent.includes('GLSL'));
    const defaultAsm = await b.evaluate(el => el.classList.contains('asm-on'));
    if (!defaultAsm) await b.$eval('.cb-mode button[data-m="1"]', e => e.click());
    const ks = await b.$$eval('.asm-slot', es => es.map(e => +e.dataset.k));
    const n = ks.length;
    const opts = {};
    for (const k of ks) {
      await b.$eval(`.asm-slot[data-k="${k}"]`, e => e.click());
      opts[k] = await b.$$eval('.asm-menu .asm-opt', es => es.length);
      await b.evaluate(el => { const o = el.querySelector('.asm-slot.open'); if (o) o.click(); });
    }
    for (const k of ks) await pick(b, k, 0);
    const good = await runOnce(b, isGL);
    const line = { id, title, isGL, defaultAsm, slots: n, good: good.bad ? 'FAIL ' + good.text : 'ok', leaks: [] };
    if (isGL || (typeof JS_WRONG !== 'undefined' && JS_WRONG)) {
      for (const k of ks) for (let j = 1; j < opts[k]; j++) {
        await pick(b, k, j);
        const r = await runOnce(b, isGL);
        if (!r.bad) line.leaks.push(`slot ${k + 1} option ${j + 1} passes`);
        await pick(b, k, 0);
      }
    }
    report.push(line);
  }
}
if (typeof SHOT !== 'undefined' && SHOT) {
  await p.goto('http://lbh.test/index.html?lesson=' + (ONLY ? ONLY[0] : 'vectors'), { waitUntil: 'load' });
  await p.waitForTimeout(700);
  const b = (await p.$$('.b-code.asm-on'))[0];
  if (b) {
    await b.scrollIntoViewIfNeeded();
    await b.$eval('.asm-slot[data-k="0"]', e => e.click());
    await p.waitForTimeout(200);
    await b.screenshot({ path: SHOT });
  }
}
await ctx.close();
return JSON.stringify({ errs, report }, null, 1);
