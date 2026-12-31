/* 02 税务登记板块（v3.2）验收：默认个体户、21 处操作截图、主体切换、折叠、放大、页内导航、打印、手机端 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');
function loadPlaywright() {
  try { return require('playwright'); } catch (e) {
    return require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/AppData/Local/Temp/pw/node_modules/playwright');
  }
}
const { chromium } = loadPlaywright();

const FILE_URL = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const OUT_DIR = process.env.QA_OUT_DIR || path.join(os.tmpdir(), 'qingshisuan-qa', 'v32-taxreg');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];
const pass = (m) => { report.push(m); console.log('PASS ' + m); };

async function waitImgs(page) {
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('#taxRegView figure.tr-shot img')];
    return imgs.length === 21 && imgs.every(i => i.complete);
  }, { timeout: 15000 });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

  await page.goto(FILE_URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#homeView:not([hidden])');
  await page.waitForTimeout(250);

  // 1. 主菜单：02 卡变为可直接使用，点击进入
  assert.strictEqual(await page.locator('.home-card.is-ready').count(), 3, '01/02/08 三张卡可直接使用');
  const desc02 = await page.textContent('.home-card[data-home-module="tax-reg"]');
  assert(desc02.includes('可直接使用') && desc02.includes('信息确认'));
  await page.click('.home-card[data-home-module="tax-reg"]');
  await page.waitForSelector('#taxRegView:not([hidden])');
  await waitImgs(page);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'tax-reg');
  assert.strictEqual(await page.evaluate(() => location.hash), '#tax-reg');
  assert(await page.isHidden('#homeView') && await page.isHidden('#placeholderView') && await page.isHidden('#regView') && await page.isHidden('#taxCalcView'));
  assert(await page.isVisible('#taxRegTopnav'));
  assert.strictEqual(await page.getAttribute('.module-tab.active', 'data-module-tab'), 'tax-reg');
  pass('1. 主菜单 02 卡显示“可直接使用”，点击进入 #tax-reg，其余视图隐藏，02 页内导航显示');

  // 2. 默认个体户板块 + 截图全部加载 + 折叠默认收起
  const init = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('#taxRegView figure.tr-shot img')];
    const folds = [...document.querySelectorAll('#taxRegView details')].filter(d => !d.classList.contains('tr-step'));
    return {
      total: imgs.length,
      broken: imgs.filter(i => !i.naturalWidth).map(i => i.getAttribute('src')),
      indHidden: document.getElementById('tr-board-individual').hidden,
      coHidden: document.getElementById('tr-board-company').hidden,
      seg: document.querySelector('#trSubjectSeg .seg-btn.active').getAttribute('data-tr-board'),
      foldsClosed: folds.every(d => !d.open),
      foldCount: folds.length,
      indSteps: document.querySelectorAll('#tr-board-individual details.tr-step').length,
      coSteps: document.querySelectorAll('#tr-board-company details.tr-step').length,
      indOpen: document.querySelectorAll('#tr-board-individual details.tr-step[open]').length,
      indShots: document.querySelectorAll('#tr-board-individual figure.tr-shot').length,
      coShots: document.querySelectorAll('#tr-board-company figure.tr-shot').length,
      overflowX: document.documentElement.scrollWidth - window.innerWidth
    };
  });
  assert.strictEqual(init.total, 21, '21 处操作截图');
  assert.deepStrictEqual(init.broken, [], '无破图');
  assert(init.indHidden === false && init.coHidden === true, '默认显示个体户板块');
  assert.strictEqual(init.seg, 'individual');
  assert.strictEqual(init.foldCount, 5, '区别 + 对公户 + 扣缴 + 卡住 + 政策 共 5 个折叠');
  assert(init.foldsClosed, '5 个折叠默认全部收起');
  assert.strictEqual(init.indSteps, 5);
  assert.strictEqual(init.coSteps, 5);
  assert.strictEqual(init.indOpen, 5);
  assert.strictEqual(init.indShots, 9);
  assert.strictEqual(init.coShots, 10);
  assert.strictEqual(init.overflowX, 0);
  await page.screenshot({ path: path.join(OUT_DIR, 'v32-desktop-ind-top.png') });
  pass('2. 默认个体户板块（9 图 / 5 步）；公司板块隐藏（10 图 / 5 步）；21 处截图全部加载；5 个折叠默认收起；无横向溢出');

  // 3. 主流程不出现对公户内容（只在折叠里）
  const mainText = (await page.textContent('#tr-board-individual')) + (await page.textContent('#tr-board-company'));
  assert(!/对公户|对公账户|公户|三方协议/.test(mainText), '主流程个体户/公司正文不出现对公户/三方协议');
  const foldText = await page.textContent('#trSpecialFold');
  assert(foldText.includes('不用先开对公户') && foldText.includes('存款账户账号报告'));
  pass('3. 主流程两个板块正文不出现“对公户/公户”，相关内容仅在底部折叠「特殊情况」内');

  // 4. 全部展开 / 收起
  await page.click('#tr-board-individual [data-tr-act="collapse"]');
  assert.strictEqual(await page.locator('#tr-board-individual details.tr-step[open]').count(), 0);
  await page.click('#tr-board-individual [data-tr-act="expand"]');
  assert.strictEqual(await page.locator('#tr-board-individual details.tr-step[open]').count(), 5);
  pass('4. 5 步“全部收起 / 全部展开”生效');

  // 5. 点图放大 + Esc 关闭 + 点遮罩关闭
  const shot = page.locator('#tr-board-individual figure.tr-shot img').nth(6);
  await shot.scrollIntoViewIfNeeded();
  await shot.click();
  await page.waitForSelector('#trLightbox:not([hidden])');
  assert((await page.getAttribute('#trLightbox img', 'src')).includes('assets/tax-reg/form-ind.jpg'));
  await page.screenshot({ path: path.join(OUT_DIR, 'v32-desktop-lightbox.png') });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  assert(await page.isHidden('#trLightbox'), 'Esc 关闭大图');
  await shot.click();
  await page.waitForSelector('#trLightbox:not([hidden])');
  await page.mouse.click(30, 30);
  await page.waitForTimeout(120);
  assert(await page.isHidden('#trLightbox'), '点遮罩关闭大图');
  pass('5. 点截图放大（显示对应原图）、Esc 与点遮罩均可关闭');

  // 6. 切公司 + 刷新记忆 + 切回个体户
  await page.click('#trSubjectSeg .seg-btn[data-tr-board="company"]');
  await page.waitForTimeout(200);
  assert(await page.isHidden('#tr-board-individual') && await page.isVisible('#tr-board-company'));
  assert.strictEqual(await page.getAttribute('#trSubjectSeg .seg-btn[data-tr-board="company"]', 'aria-pressed'), 'true');
  assert((await page.textContent('#tr-board-company')).includes('一照一码户信息确认'));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(OUT_DIR, 'v32-desktop-company-top.png') });
  await page.reload();
  await page.waitForSelector('#taxRegView:not([hidden])');
  await waitImgs(page);
  assert(await page.isVisible('#tr-board-company'), '刷新后保持上次主体（公司）');
  await page.click('#trSubjectSeg .seg-btn[data-tr-board="individual"]');
  await page.waitForTimeout(200);
  assert(await page.isVisible('#tr-board-individual'));
  pass('6. 切换公司板块正常、刷新保持上次主体、可切回个体户');

  // 7. 页内导航：特殊情况自动展开、政策依据自动展开
  await page.click('#taxRegTopnav a[data-tr-target="special"]');
  await page.waitForTimeout(600);
  assert.strictEqual(await page.evaluate(() => document.getElementById('trSpecialFold').open), true);
  assert(await page.isVisible('#trSpecialFold figure.tr-shot img >> nth=0'));
  await page.screenshot({ path: path.join(OUT_DIR, 'v32-desktop-special.png') });
  await page.click('#taxRegTopnav a[data-tr-target="policy"]');
  await page.waitForTimeout(600);
  assert.strictEqual(await page.evaluate(() => document.getElementById('trPolicyDetails').open), true);
  assert.strictEqual(await page.locator('#trPolicyDetails .tr-policy-list li').count(), 12, '政策引用 12 条');
  // 5 步流程跳到当前板块步骤卡
  await page.click('#taxRegTopnav a[data-tr-target="steps"]');
  await page.waitForTimeout(600);
  const stepsNear = await page.evaluate(() => {
    const el = document.querySelector('.tr-panel:not([hidden]) .tr-steps-card');
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.top < 220;
  });
  assert(stepsNear, '点击“5 步流程”定位到当前板块步骤卡');
  pass('7. 页内导航：特殊情况/政策依据自动展开并定位，政策引用 12 条；5 步流程定位当前板块步骤卡');

  // 8. 打印：beforeprint 展开并改标题，afterprint 恢复
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.waitForTimeout(150);
  assert((await page.title()).includes('轻税算-税务登记指南-个体工商户'), await page.title());
  assert.strictEqual(await page.locator('#tr-board-individual details.tr-step[open]').count(), 5);
  await page.emulateMedia({ media: 'print' });
  const pdfPath = path.join(OUT_DIR, '轻税算-税务登记指南-个体户-v32.pdf');
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true });
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.waitForTimeout(150);
  assert(fs.existsSync(pdfPath) && fs.statSync(pdfPath).size > 50000, 'PDF 已导出');
  assert((await page.title()).startsWith('轻税算 · '), 'afterprint 恢复标题');
  pass('8. 打印：beforeprint 标题改为“轻税算-税务登记指南-个体工商户”并展开，PDF 已导出，afterprint 恢复');

  // 9. 深链 #tax-reg 与后退
  await page.goto(FILE_URL + '#tax-reg');
  await page.waitForSelector('#taxRegView:not([hidden])');
  await waitImgs(page);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'tax-reg');
  await page.click('#brandHomeLink');
  await page.waitForTimeout(300);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home');
  await page.goBack();
  await page.waitForTimeout(400);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'tax-reg', '后退回到 02 板块');
  pass('9. 深链 #tax-reg 直达；Logo 回主菜单；后退回到 02 板块');

  // 10. 移动端 390：无溢出、两列图变一列
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mctx.route('https://**', r => r.abort());
  const mp = await mctx.newPage();
  mp.on('pageerror', e => errs.push('mobile: ' + String(e)));
  await mp.goto(FILE_URL + '#tax-reg');
  await mp.waitForSelector('#taxRegView:not([hidden])');
  await waitImgs(mp);
  const mo = await mp.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - window.innerWidth,
    cols: getComputedStyle(document.querySelector('#tr-board-individual .tr-shots')).gridTemplateColumns.split(' ').length,
    broken: [...document.querySelectorAll('#taxRegView figure.tr-shot img')].filter(i => !i.naturalWidth).length
  }));
  assert.strictEqual(mo.overflowX, 0, 'mobile overflow');
  assert.strictEqual(mo.cols, 1, '手机端双列图变单列');
  assert.strictEqual(mo.broken, 0);
  await mp.screenshot({ path: path.join(OUT_DIR, 'v32-mobile-top.png') });
  await mp.locator('#tr-board-individual details.tr-step').nth(0).scrollIntoViewIfNeeded();
  await mp.waitForTimeout(200);
  await mp.screenshot({ path: path.join(OUT_DIR, 'v32-mobile-step1.png') });
  pass('10. 手机 390px：无横向溢出、两列截图自动单列、图片全部加载');

  assert.deepStrictEqual(errs, [], 'JS errors: ' + JSON.stringify(errs));
  pass('11. 全流程 0 JS 报错');

  fs.writeFileSync(path.join(OUT_DIR, 'verify-taxreg-v32-log.txt'), report.join('\n') + '\n', 'utf8');
  await browser.close();
  console.log('ALL V3.2 TAX-REG TESTS PASSED');
})().catch(e => { console.error('V3.2 TAX-REG VERIFY FAILED:', e); process.exit(1); });
