const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
await page.setViewportSize({ width: 1400, height: 900 });
await page.unrouteAll();
await page.route('http://lbh.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: HTML }));
await page.goto('http://lbh.test/index.html', { waitUntil: 'load' });
await page.waitForTimeout(800);
const ONLY = (typeof ONLY_LESSONS !== 'undefined') ? ONLY_LESSONS : null;
const hrefs = await page.$$eval('.side a.li', as => as.map(a => a.getAttribute('href')).filter(h => h.startsWith('?lesson=')));
const report = [];
for (const href of hrefs) {
  const id = href.slice('?lesson='.length);
  if (ONLY && !ONLY.includes(id)) continue;
  await page.evaluate(h => document.querySelector(`.side a.li[href="${h}"]`).click(), href);
  await page.waitForTimeout(700);
  const lessonErrs = errs.splice(0);
  const widgetFails = await page.$$eval('.b-widget .cl.bad', es => es.map(e => e.textContent));
  const blocks = await page.$$('.b-code');
  const codeRes = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const title = await b.$eval('.cb-title', e => e.textContent);
    const isGL = await b.$eval('.cb-lang', e => e.textContent.includes('GLSL'));
    const sol = await b.$('.cb-bar .btn:has-text("Show solution")');
    if (sol) await sol.click();
    await b.$eval('.cb-bar .btn.pri', e => e.click());
    const t0 = Date.now();
    let res = null;
    while (Date.now() - t0 < (isGL ? 6000 : 150000)) {
      await page.waitForTimeout(isGL ? 1500 : 400);
      res = await b.evaluate(el => ({
        busy: !!el.querySelector('.btn.busy'),
        passed: el.classList.contains('passed'),
        state: el.querySelector('.cb-state').textContent,
        console: [...el.querySelectorAll('.cb-console .cl')].map(c => c.className.replace('cl ', '') + ': ' + c.textContent).slice(0, 12),
        status: el.querySelector('.cb-status').textContent,
      }));
      if (isGL) break;
      if (!res.busy) break;
    }
    const stopBtn = await b.$('.cb-bar .btn:has-text("Stop")');
    if (stopBtn) await stopBtn.click();
    codeRes.push({ title, isGL, ...res });
  }
  const quizzes = await page.$$('.b-quiz');
  report.push({ id, lessonErrs, widgetFails, code: codeRes, quizzes: quizzes.length, pageErrs: errs.splice(0) });
}
return JSON.stringify(report.map(r => ({
  id: r.id,
  errors: [...r.lessonErrs, ...r.pageErrs],
  widgetFails: r.widgetFails,
  code: r.code.map(c => `${c.passed || c.state === 'ran' || c.state === 'optional' ? 'OK ' : 'FAIL'} [${c.isGL ? 'glsl' : 'js'}] ${c.title} | ${c.state} | ${c.status}${c.passed ? '' : ' | ' + c.console.join(' / ')}`),
})), null, 1);
