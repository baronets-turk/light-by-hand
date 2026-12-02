await page.unrouteAll();
await page.route('http://lbh.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
const errs = [];
page.on('pageerror', e => errs.push(e.message));
const out = [];
for (const scheme of ['light', 'dark']) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('http://lbh.test/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const ids = await page.$$eval('.side a.li', as => as.map(a => a.getAttribute('href')).filter(h => h.startsWith('?lesson=')).map(h => h.slice(8)));
  for (const id of ids) {
    if (ONLY && !ONLY.includes(id)) continue;
    await page.goto('http://lbh.test/index.html?lesson=' + id, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const figs = await page.$$('figure.tfig');
    for (const f of figs) {
      const info = await f.evaluate(el => {
        const p = el.closest('.b-text');
        const refs = [...document.querySelectorAll(`.figref[data-fig="${el.dataset.fig}"]`)].map(r => r.textContent);
        return { fig: el.dataset.fig, cap: el.querySelector('figcaption').textContent.slice(0, 60), refs };
      });
      await f.scrollIntoViewIfNeeded();
      const block = await f.evaluateHandle(el => el.closest('.b-text') || el);
      await block.asElement().screenshot({ path: `${DIR}/${id}-${info.fig}-${scheme}.png` });
      if (scheme === 'light') out.push({ id, ...info });
    }
  }
}
await page.setViewportSize({ width: 390, height: 844 });
await page.emulateMedia({ colorScheme: 'light' });
for (const o of out) {
  await page.goto('http://lbh.test/index.html?lesson=' + o.id, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const f = await page.$(`figure.tfig[data-fig="${o.fig}"]`);
  await f.scrollIntoViewIfNeeded();
  await f.screenshot({ path: `${DIR}/${o.id}-${o.fig}-phone.png` });
}
return JSON.stringify({ errs, figs: out });
