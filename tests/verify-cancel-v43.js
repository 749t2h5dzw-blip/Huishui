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
const OUT_DIR = process.env.QA_OUT_DIR || path.join(os.tmpdir(), 'qingshisuan-qa', 'cancel-v43');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];
const pass = (m) => { report.push(m); console.log('PASS ' + m); };

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(FILE_URL + '#biz-cancel');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#cancelView:not([hidden])');

  pass('深链 #biz-cancel 进入 07 板块且视图显示');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getActiveModule()), 'biz-cancel');
  pass('getActiveModule = biz-cancel');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#cancelView figure.tr-shot img').length), 7);
  pass('7 张界面示意图全部就位');
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#cancelView [data-board-only="company"][hidden]').length > 0), true);
  pass('默认个体户：公司专属内容隐藏');
  assert((await page.textContent('#zxProg')).includes('个体户进度'));
  pass('进度条显示个体户口径');

  // 判定：勾 1 项「没开张」→ 简易
  await page.click('#cancelView [data-item-btn="noclose"]');
  assert((await page.textContent('#zxPickSummary')).includes('简易注销'));
  pass('勾「没开张」→ 判定简易注销（免公示）');
  // 多选 3 项 → 合并要点（个体户无承诺书行、有免清税）
  await page.click('#cancelView [data-item-btn="noinv"]');
  await page.click('#cancelView [data-item-btn="notax"]');
  const headTxt = await page.textContent('#zxMultiHead');
  assert(headTxt.includes('简易注销'));
  const matsTxt = await page.textContent('#zxMultiMats');
  assert(matsTxt.includes('免办清税证明') || matsTxt.includes('免予单独办清税证明'));
  assert(!matsTxt.includes('全体投资人承诺书'));
  pass('个体户多选合并：免清税说明 + 无承诺书行');
  // 切公司 → 公示 20 天 + 承诺书 + 面板隔离
  await page.click('#cancelView [data-board="company"]');
  assert((await page.textContent('#zxMultiHead')).includes('公示 20 天'));
  assert((await page.textContent('#zxMultiMats')).includes('全体投资人承诺书'));
  assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#cancelView [data-board-only="individual"]')].every(el => el.hidden)), true);
  pass('切公司：判定公示 20 天 + 承诺书 + 个体户内容全隐藏');
  // debt 判定：取消 noclose + nodebt
  await page.evaluate(() => { window.QingshisuanModules.setCancelBoard('company', true); });
  await page.click('#cancelView [data-item-btn="noclose"]');
  const debtHead = await page.textContent('#zxMultiHead');
  assert(debtHead.includes('债务'), debtHead.slice(0, 80));
  assert((await page.textContent('#zxMultiMats')).includes('45 日'));
  pass('debt 判定：一般注销三件套（45 日公告）');
  // 恢复干净组合
  await page.click('#cancelView [data-item-btn="noclose"]');
  assert((await page.textContent('#zxPickSummary')).includes('简易注销'));
  pass('恢复干净组合回到简易判定');

  // 下一步按钮：清空勾选 → 隐藏；勾 1 项 → 显示
  await page.evaluate(() => {
    const act = [...document.querySelectorAll('#cancelView [data-item-btn].active')];
    act.forEach(b => b.click());
  });
  assert.strictEqual(await page.evaluate(() => document.getElementById('zxS1Next').hidden), true);
  await page.click('#cancelView [data-item-btn="noclose"]');
  assert.strictEqual(await page.evaluate(() => document.getElementById('zxS1Next').hidden), false);
  pass('未勾时下一步隐藏、勾选后显示');
  await page.click('#cancelView [data-item-btn="noclose"]');

  // 灯箱（data-hd webp）
  await page.evaluate(() => { document.querySelector('#cancelView figure.tr-shot img').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(200);
  await page.click('#cancelView figure.tr-shot img');
  await page.waitForSelector('#trLightbox:not([hidden])');
  const lbSrc = await page.getAttribute('#trLightbox img', 'src');
  assert(lbSrc && lbSrc.length > 0);
  pass('点击截图进站内高清灯箱');
  await page.keyboard.press('Escape');

  // 完成打卡 + 进度
  await page.evaluate(() => { document.querySelectorAll('#cancelView details').forEach(d => { if (d.id && d.id.startsWith('zx-s')) d.open = true; }); });
  await page.click('#cancelView .zx-done-btn[data-step="1"]');
  assert((await page.textContent('#zxProg')).includes('已办 1'));
  pass('07 完成打卡计入进度 1/5');

  // 刷新持久化（勾选 + 主体 + 打卡）
  await page.evaluate(() => { window.QingshisuanModules.setCancelBoard('company', true); });
  await page.click('#cancelView [data-item-btn="noclose"]');
  await page.reload();
  await page.waitForSelector('#cancelView:not([hidden])');
  assert((await page.textContent('#zxPickSummary')).includes('已勾'));
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getCancelState().board), 'company');
  assert((await page.textContent('#zxProg')).includes('已办 1'));
  pass('刷新后勾选、主体、打卡全部持久化');

  // 省份下拉联动
  await page.selectOption('#zxProvSelect', '北京');
  const href = await page.getAttribute('#cancelView [data-prov-link="tax"]', 'href');
  assert(href.includes('beijing'), href);
  pass('省份切换后电子税务局链接跟随');

  // 06 → 07 按钮
  await page.goto(FILE_URL + '#biz-change');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#changeView:not([hidden])');
  await page.evaluate(() => { document.querySelectorAll('#changeView details').forEach(d => { d.open = true; }); });
  await page.waitForTimeout(150);
  const go07 = await page.$('#changeView [data-ch-go07]');
  assert(go07, '06 缺少去 07 按钮');
  await page.evaluate(() => { document.querySelector('#changeView [data-ch-go07]').scrollIntoView({ block: 'center' }); });
  await page.click('#changeView [data-ch-go07]');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getActiveModule()), 'biz-cancel');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getCancelState().board), await page.evaluate(() => window.QingshisuanModules.getChangeState().board));
  pass('06 的「去 07 注销」按钮跳转且主体同步');

  // 02 指路文案
  await page.goto(FILE_URL + '#tax-reg');
  await page.reload();
  const trTxt = await page.textContent('#taxRegView');
  assert(trTxt.includes('完整指引见 07 注销执照板块'));
  pass('02 板块清税指引指向 07');

  // 首页卡片与脚注
  await page.goto(FILE_URL + '#home');
  await page.reload();
  const card7 = await page.evaluate(() => {
    const c = document.querySelector('.home-card[data-home-module="biz-cancel"]');
    return c ? { ready: c.classList.contains('is-ready'), name: c.querySelector('.home-card-name').textContent } : null;
  });
  assert(card7 && card7.ready && card7.name.includes('注销'));
  pass('首页 07 卡片点亮（可直接使用）');
  assert((await page.textContent('.home-foot')).includes('执照注销与税务计算全部可直接使用'));
  pass('首页脚注更新为全部板块可用');

  // 手机 390 无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(FILE_URL + '#biz-cancel');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#cancelView:not([hidden])');
  await page.waitForTimeout(300);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(ov <= 0, 'ov=' + ov);
  pass('手机 390px 无横向溢出');

  assert.strictEqual(errs.length, 0, '页面报错: ' + errs.join(' | ').slice(0, 300));
  pass('全程无页面 JS 报错');

  console.log('\nALL CANCEL V4.3 TESTS PASSED (' + report.length + ')');
  await browser.close();
})().catch(e => { console.error('CANCEL V4.3 VERIFY FAILED', e.message); process.exit(1); });
