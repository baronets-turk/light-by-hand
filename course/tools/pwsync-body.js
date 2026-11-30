let state = { done: {}, code: {}, codeT: {}, last: null, lastT: 0 };
let apiUp = true, puts = 0;
const merge = b => {
  for (const k in b.done || {}) if (b.done[k] === true) state.done[k] = true;
  for (const k in b.code || {}) { const t = (b.codeT || {})[k] || 0; if (state.code[k] === undefined || t > (state.codeT[k] || 0)) { state.code[k] = b.code[k]; state.codeT[k] = t; } }
  if ((b.lastT || 0) > state.lastT) { state.last = b.last; state.lastT = b.lastT; }
};
await page.unrouteAll();
await page.route('http://lbh.test/**', async route => {
  const req = route.request(), url = new URL(req.url());
  if (url.pathname === '/api/progress') {
    if (!apiUp) return route.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
    if (req.method() === 'PUT') { puts++; merge(JSON.parse(req.postData() || '{}')); }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state) });
  }
  return route.fulfill({ status: 200, contentType: 'text/html', body: HTML });
});
const out = {};
await page.goto('http://lbh.test/');
await page.waitForTimeout(800);
out.syncText1 = await page.textContent('#syncState');
await page.evaluate(() => { location.hash = '#/lesson/welcome'; });
await page.waitForTimeout(800);
await page.click('.b-quiz .opt:nth-child(2)');
await page.waitForTimeout(1500);
out.serverDoneAfterQuiz = Object.keys(state.done);
out.serverLast = state.last;
await page.evaluate(() => localStorage.clear());
await page.goto('http://lbh.test/#/');
await page.waitForTimeout(800);
out.afterClearLocal = await page.textContent('.overall span');
apiUp = false;
await page.evaluate(() => localStorage.clear());
await page.goto('http://lbh.test/?static=1#/');
await page.waitForTimeout(800);
out.syncTextStatic = await page.textContent('#syncState');
out.staticProgress = await page.textContent('.overall span');
out.puts = puts;
return JSON.stringify(out, null, 1);
