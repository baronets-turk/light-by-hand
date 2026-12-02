const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.unrouteAll();
await page.route('http://lbh.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
await page.setViewportSize({ width: 1300, height: 900 });
await page.goto('http://lbh.test/index.html', { waitUntil: 'load' });
await page.waitForTimeout(500);
const ids = await page.$$eval('.side a.li', as => as.map(a => a.getAttribute('href')).filter(h => h.startsWith('?lesson=')).map(h => h.slice(8)));
const out = [];
for (const id of ids) {
  await page.goto('http://lbh.test/index.html?lesson=' + id, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const n = await page.$$eval('.b-widget', ws => ws.length);
  const res = await page.evaluate(async () => {
    const bad = [];
    const ws = [...document.querySelectorAll('.b-widget')];
    for (const [i, w] of ws.entries()) {
      const r = w.querySelector('input[type=range]');
      let before = null;
      if (r) { before = r.value; r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); }
      w.querySelector('.w-reset').click();
      await new Promise(res => setTimeout(res, 120));
      const body = w.querySelector('.w-body');
      if (!body.children.length) bad.push(i + ': empty after reset');
      if (body.querySelector('.cl.bad')) bad.push(i + ': ' + body.querySelector('.cl.bad').textContent);
      const r2 = w.querySelector('input[type=range]');
      if (r && r2 && r2.value !== before) bad.push(i + ': slider not reset ' + r2.value + ' vs ' + before);
      if (w.querySelectorAll('.w-body > *').length > 12) bad.push(i + ': suspicious duplicate content');
    }
    return bad;
  });
  out.push({ id, widgets: n, bad: res, errs: errs.splice(0) });
}
return JSON.stringify(out.filter(o => o.bad.length || o.errs.length).concat([{ total: out.reduce((s, o) => s + o.widgets, 0) }]));
