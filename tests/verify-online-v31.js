function loadPlaywright() {
  try { return require('playwright'); } catch (e) {
    return require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/AppData/Local/Temp/pw/node_modules/playwright');
  }
}
const { chromium } = loadPlaywright();
const assert = require('assert');
(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  const url = 'https://qingshisuan-tax.app.workbuddy.host/?sharecode=F67HAUS7ZU';
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('HTTP', resp.status());
  await page.waitForSelector('#homeView:not([hidden])', { timeout: 25000 });
  assert.strictEqual(resp.status(), 200);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home');
  assert.strictEqual(await page.locator('.home-card').count(), 8);
  const names = await page.$$eval('.home-card-name', els => els.map(e => e.textContent.trim()));
  assert.deepStrictEqual(names, ['注册执照', '税务登记', '税务申报', '工商年报申报', '开票业务', '执照信息变更业务', '注销执照业务', '税务计算']);
  const footer = (await page.textContent('.footer-meta')).trim();
  assert(footer.includes('v3.8'), footer);
  const analyticsSrc = await page.getAttribute('script[src*="workbuddy-analytics"]', 'src');
  assert(analyticsSrc.includes('@0.1.4') && !analyticsSrc.includes('@latest'), analyticsSrc);
  console.log('home OK; footer:', footer);

  // 注册板块：默认只展开第 1 步 + 向导 2 项材料
  await page.click('.home-card[data-home-module="reg"]');
  await page.waitForSelector('#regView:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(300);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'reg');
  assert.strictEqual(await page.locator('.step-item.open').count(), 1);
  assert.strictEqual(await page.locator('.license-card').count(), 2);
  assert(!(await page.textContent('#regView')).includes('个人独资'));
  await page.click('[data-step-toggle="2"]');
  await page.waitForTimeout(200);
  assert.strictEqual(await page.locator('.wiz-row').count(), 1);
  assert.strictEqual(await page.locator('.wiz-chip.active').count(), 0, '线上：向导默认不选中');
  assert.strictEqual(await page.locator('.step-mat').count(), 0);
  assert((await page.textContent('.step-mat-sum')).includes('先在上面选'));
  await page.click('[data-wiz-key="venue"][data-wiz-val="online"]');
  await page.waitForTimeout(200);
  assert.strictEqual(await page.locator('.step-mat').count(), 2);
  assert((await page.textContent('#stepBody2')).includes('平台出具的“网络经营场所证明”'));
  assert.strictEqual(await page.locator('.policy-ref-item').count(), 7);

  // 02 税务登记：默认个体户板块、21 处操作截图全部加载、可切公司
  await page.click('[data-module-tab="tax-reg"]');
  await page.waitForSelector('#taxRegView:not([hidden])', { timeout: 15000 });
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('#taxRegView figure.tr-shot img')];
    return imgs.length === 21 && imgs.every(i => i.complete);
  }, { timeout: 20000 });
  const trInfo = await page.evaluate(() => ({
    total: document.querySelectorAll('#taxRegView figure.tr-shot img').length,
    broken: [...document.querySelectorAll('#taxRegView figure.tr-shot img')].filter(i => !i.naturalWidth).length,
    diffOpen: document.getElementById('trDiffFold').open,
    indHidden: document.getElementById('tr-board-individual').hidden,
    coHidden: document.getElementById('tr-board-company').hidden
  }));
  assert.strictEqual(trInfo.total, 21);
  assert.strictEqual(trInfo.broken, 0, '02 板块截图全部加载');
  assert.strictEqual(trInfo.diffOpen, false);
  assert(trInfo.indHidden === false && trInfo.coHidden === true, '默认个体户板块');
  await page.click('#trSubjectSeg .seg-btn[data-tr-board="company"]');
  await page.waitForTimeout(200);
  assert(await page.isHidden('#tr-board-individual') && await page.isVisible('#tr-board-company'));
  await page.click('#trSubjectSeg .seg-btn[data-tr-board="individual"]');
  await page.waitForTimeout(200);
  console.log('tax-reg 02 OK; images:', trInfo.total);

  // 04 占位页误跳按钮已删
  await page.click('[data-module-tab="annual-report"]');
  await page.waitForSelector('#placeholderView:not([hidden])');
  await page.waitForTimeout(150);
  assert.strictEqual(await page.locator('#placeholderView .placeholder-actions button').count(), 2);

  // 税务计算：默认金额 + 按月 12 格 + 冻结
  await page.click('[data-module-tab="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount', { timeout: 15000 });
  await page.waitForTimeout(300);
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  await page.fill('#specialRate', '0');
  await page.waitForTimeout(200);
  await page.click('#caliberTrigger');
  await page.waitForTimeout(150);
  await page.selectOption('#filingSelect', 'month');
  await page.waitForTimeout(300);
  assert(await page.isVisible('#monthGrid') && await page.isHidden('#quarterGrid'));
  await page.evaluate(() => {
    [200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000].forEach((v, i) => {
      const el = document.getElementById('m' + (i + 1));
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });
  await page.waitForTimeout(400);
  assert((await page.textContent('#billCard')).includes('¥7,920.80'), 'monthly VAT 7920.80');
  assert.strictEqual(await page.locator('#vatChartCard .qcol').count(), 12);
  assert.strictEqual(await page.locator('.prepay-strip > div').count(), 13);
  // 冻结
  await page.fill('#m1', '-100');
  await page.waitForTimeout(300);
  assert(await page.isVisible('#freezeBar'));
  assert((await page.textContent('#freezeBar')).includes('结果已冻结'));
  await page.fill('#m1', '200000');
  await page.waitForTimeout(300);
  assert(await page.isHidden('#freezeBar'));
  await page.click('#resetBtn');
  await page.waitForTimeout(300);
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  console.log('tax calc monthly + freeze OK');

  // 后退回主菜单 / Logo 回主菜单
  await page.click('#brandHomeLink');
  await page.waitForTimeout(300);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home');
  console.log('JS errors:', JSON.stringify(errs));
  assert.deepStrictEqual(errs, []);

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
  await mp.waitForTimeout(600);
  const tabInfo = await mp.evaluate(() => {
    const bar = document.querySelector('.module-bar-inner');
    const act = bar.querySelector('.module-tab.active');
    const b = bar.getBoundingClientRect(), r = act.getBoundingClientRect();
    return { active: act.getAttribute('data-module-tab'), inView: r.left >= b.left - 1 && r.right <= b.right + 1 };
  });
  assert.strictEqual(tabInfo.active, 'tax-calc');
  assert(tabInfo.inView, 'mobile active tab visible: ' + JSON.stringify(tabInfo));
  assert.deepStrictEqual(merrs, []);
  console.log('mobile OK; JS errors empty');
  await browser.close();
  console.log('ONLINE V3.2 SMOKE PASSED');
})().catch(e => { console.error('ONLINE V3.2 SMOKE FAILED', e); process.exit(1); });
