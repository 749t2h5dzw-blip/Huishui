function loadPlaywright() {
  try { return require('playwright'); } catch (e) {
    return require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/AppData/Local/Temp/pw/node_modules/playwright');
  }
}
const { chromium } = loadPlaywright();
const assert = require('assert');
(async () => {
  const url = 'https://749t2h5dzw-blip.github.io/Huishui/';
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [], bad = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('HTTP', resp.status());
  assert.strictEqual(resp.status(), 200);
  await page.waitForSelector('#homeView:not([hidden])', { timeout: 25000 });
  assert.strictEqual(await page.locator('.home-card').count(), 8);
  const names = await page.$$eval('.home-card-name', els => els.map(e => e.textContent.trim()));
  assert.deepStrictEqual(names, ['注册执照', '税务登记', '税务申报', '工商年报申报', '开票业务', '执照信息变更业务', '注销执照业务', '税务计算']);
  const footer = (await page.textContent('.footer-meta')).trim();
  assert(footer.includes('v4.2'), footer);
  // 注册
  await page.click('.home-card[data-home-module="reg"]');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(300);
  assert.strictEqual(await page.locator('.step-item.open').count(), 1);
  assert.strictEqual(await page.locator('.license-card').count(), 2);
  await page.click('[data-step-toggle="2"]');
  await page.waitForTimeout(200);
  assert.strictEqual(await page.locator('.wiz-row').count(), 1);
  assert.strictEqual(await page.locator('.wiz-chip.active').count(), 0, 'Pages：向导默认不选中');
  assert.strictEqual(await page.locator('.step-mat').count(), 0);
  assert((await page.textContent('.step-mat-sum')).includes('先在上面选'));
  // 税务登记 02
  await page.click('[data-module-tab="tax-reg"]');
  await page.waitForSelector('#taxRegView:not([hidden])');
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('#taxRegView figure.tr-shot img')];
    return imgs.length === 21 && imgs.every(i => i.complete && i.naturalWidth > 0);
  }, null, { timeout: 120000 });
  const tr = await page.evaluate(() => ({
    total: document.querySelectorAll('#taxRegView figure.tr-shot img').length,
    broken: [...document.querySelectorAll('#taxRegView figure.tr-shot img')].filter(i => !i.naturalWidth).length
  }));
  assert.strictEqual(tr.total, 21);
  assert.strictEqual(tr.broken, 0, '02 板块截图全部加载');
  await page.click('#trSubjectSeg .seg-btn[data-tr-board="company"]');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#tr-board-company'));
  assert(await page.isHidden('#tr-board-individual'));
  // 税务计算
  await page.click('[data-module-tab="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount', { timeout: 15000 });
  await page.waitForTimeout(400);
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  // 换成按月 12 月
  await page.fill('#specialRate', '0');
  await page.waitForTimeout(150);
  await page.click('#caliberTrigger');
  await page.waitForTimeout(150);
  await page.selectOption('#filingSelect', 'month');
  await page.waitForTimeout(300);
  assert(await page.isVisible('#monthGrid'));
  await page.evaluate(() => {
    [200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000].forEach((v, i) => {
      const el = document.getElementById('m' + (i + 1));
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await page.waitForTimeout(400);
  assert((await page.textContent('#billCard')).includes('¥7,920.80'), 'monthly VAT 7920.80');
  console.log('desktop OK; JS errors:', JSON.stringify(errs), 'bad responses:', JSON.stringify(bad));
  assert.deepStrictEqual(errs, []);
  assert.deepStrictEqual(bad, []);

  // 手机端
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mctx.newPage();
  const merrs = [];
  mp.on('pageerror', e => merrs.push(String(e)));
  await mp.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await mp.waitForSelector('#homeView:not([hidden])', { timeout: 25000 });
  assert.strictEqual(await mp.locator('.home-card').count(), 8);
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  await mp.click('.home-card[data-home-module="tax-calc"]');
  await mp.waitForSelector('#taxCalcView:not([hidden]) .summary-amount', { timeout: 15000 });
  await mp.waitForTimeout(500);
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  assert.deepStrictEqual(merrs, []);
  console.log('mobile OK; JS errors empty');
  await browser.close();
  console.log('GITHUB PAGES SMOKE PASSED');
})().catch(e => { console.error('GH PAGES SMOKE FAILED', e); process.exit(1); });
