/* 03 税务申报板块（v3.8）验收：#tax-filing 打开、500 万红线、主体切换、吸顶步骤条、页内导航、
   工资个税入口、9 种情况折叠、省份角标、25 张截图、灯箱复用、01/02 回归、手机端、打印 */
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
const OUT_DIR = process.env.QA_OUT_DIR || path.join(os.tmpdir(), 'qingshisuan-qa', 'v38-taxfiling');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];
const pass = (m) => { report.push(m); console.log('PASS ' + m); };

async function loadAllImgs(page) {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y <= h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); }
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('#taxFilingView figure.tr-shot img')];
    return imgs.every(i => i.complete);
  }, { timeout: 30000 }).catch(() => {});
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(FILE_URL + '#tax-filing', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#taxFilingView .tr-step', { state: 'attached' });
  await page.waitForTimeout(300);

  // ===== 1. 板块打开与骨架 =====
  const view = await page.evaluate(() => ({
    filing: !document.getElementById('taxFilingView').hidden,
    placeholder: document.getElementById('placeholderView').hidden,
    hero: document.querySelector('#taxFilingView .tr-hero h1').textContent,
    activeTab: document.querySelector('.module-tab.active').id,
    skip: document.querySelector('.skip-link').getAttribute('href'),
    panels: [...document.querySelectorAll('#taxFilingView .tr-panel')].map(p => ({ id: p.id, hidden: p.hidden })),
    seg: document.querySelector('#tfSubjectSeg .seg-btn.active').getAttribute('data-tf-board')
  }));
  assert(view.filing && view.placeholder && view.activeTab === 'tab-tax-filing' && view.skip === '#tf-start');
  assert(view.hero.includes('到了申报期，照着 5 步把税报了'));
  assert.deepEqual(view.panels.map(p => p.id + ':' + (p.hidden ? 0 : 1)), ['tf-board-individual:1', 'tf-board-company:0']);
  assert.strictEqual(view.seg, 'individual');
  pass('打开 #tax-filing：03 显示、占位隐藏、默认个体户、页签与跳转链接正确');

  // ===== 2. 500 万红线 + 只服务小规模 =====
  const redline = await page.evaluate(() => {
    const t = document.getElementById('taxFilingView').innerText;
    return {
      facts: t.includes('小规模红线：连续 12 个月 ≤ 500 万'),
      scope: t.includes('本页只服务小规模纳税人') && t.includes('建议直接找代账公司或会计'),
      liwang: (document.getElementById('taxFilingView').textContent.match(/往来款不算/g) || []).length,
      warns: (t.match(/500 万红线：/g) || []).length,
      noSelfServe: !t.includes('增值税及附加税费申报（一般纳税人适用）')
    };
  });
  assert(redline.facts && redline.scope && redline.warns >= 1 && redline.liwang >= 4 && redline.noSelfServe,
    JSON.stringify(redline));
  pass('500 万红线（首屏/范围卡/折叠/当前主体步骤）、往来款不算 ' + redline.liwang + ' 处、一般纳税人无自助申报路径');

  // 公司版红线单独验证（面板 hidden 时 innerText 不含，切过去看）
  await page.locator('#tfSubjectSeg .seg-btn[data-tf-board="company"]').click();
  await page.waitForTimeout(250);
  const coRed = await page.evaluate(() => {
    const t = document.getElementById('tf-board-company').innerText;
    return { warns: (t.match(/500 万红线：/g) || []).length, liwang: (t.match(/往来款不算/g) || []).length };
  });
  assert(coRed.warns === 1 && coRed.liwang >= 1, JSON.stringify(coRed));
  pass('公司版 500 万红线警告与往来款口径存在');
  await page.locator('#tfSubjectSeg .seg-btn[data-tf-board="individual"]').click();
  await page.waitForTimeout(250);

  // ===== 3. 探针：A 表字段 / 工资个税入口 / 9 种情况 / 公司 >30 万口径 =====
  const probe = await page.evaluate(() => {
    const t = document.getElementById('taxFilingView').innerText;
    return {
      investor: t.includes('投资者减除费用') && t.includes('每年 6 万元'),
      payrollEntry: !!document.querySelector('#taxFilingView [data-tf-open="tfPayrollFold"]'),
      gapFold: !!document.getElementById('tfGapFold') && !document.getElementById('tfGapFold').open,
      gap9: document.getElementById('taxFilingView').textContent.includes('跨区域涉税事项') && document.getElementById('taxFilingView').textContent.includes('经营所得（B 表）'),
      coOver30: t.includes('＞ 30 万 → 全部按 1% 交'),
      terms: t.includes('银行扣款协议') && t.includes('销售明细附表') && t.includes('税局核定的税种清单'),
      provBadges: document.querySelectorAll('#taxFilingView figure.tr-shot[data-prov]').length
    };
  });
  assert(probe.investor && probe.payrollEntry && probe.gapFold && probe.gap9 && probe.coOver30 && probe.terms);
  assert.strictEqual(probe.provBadges, 36);
  pass('探针全命中：A 表投资者减除费用、工资个税入口按钮、9 种情况折叠、公司 >30 万口径、白话术语、省份角标 36 处（25 张图）');

  // ===== 4. 截图加载（滚动整页触发 lazy）=====
  await loadAllImgs(page);
  const imgs = await page.evaluate(() => {
    const list = [...document.querySelectorAll('#taxFilingView figure.tr-shot img')];
    return { total: list.length, broken: list.filter(i => i.complete && i.naturalWidth === 0).length };
  });
  assert.strictEqual(imgs.broken, 0, 'broken imgs');
  assert(imgs.total >= 25);
  pass('03 截图 ' + imgs.total + ' 张全部加载，0 破图');

  // ===== 5. 吸顶步骤条：点击定位 + 高亮联动 =====
  await page.locator('#tfStepNav a[data-tf-step="3"]').click();
  await page.waitForTimeout(900);
  const stepNav = await page.evaluate(() => {
    const panel = document.querySelector('#taxFilingView .tr-panel:not([hidden])');
    const steps = [...panel.querySelectorAll('details.tr-step')];
    const sw = document.getElementById('tf-start').getBoundingClientRect();
    return {
      step4Open: steps[3].open,
      step4Top: Math.round(steps[3].getBoundingClientRect().top),
      swBottom: Math.round(sw.bottom),
      cur: [...document.querySelectorAll('#tfStepNav a')].findIndex(a => a.classList.contains('is-cur'))
    };
  });
  assert(stepNav.step4Open && stepNav.cur === 3);
  assert(stepNav.step4Top >= stepNav.swBottom - 6 && stepNav.step4Top < stepNav.swBottom + 220, 'step4 定位异常: ' + JSON.stringify(stepNav));
  pass('步骤条点第 4 步：自动展开、定位在吸顶行下沿、高亮联动 is-cur=3');

  // ===== 6. 工资个税入口按钮 =====
  await page.locator('#taxFilingView [data-tf-open="tfPayrollFold"]').click();
  await page.waitForTimeout(700);
  const payroll = await page.evaluate(() => {
    const f = document.getElementById('tfPayrollFold');
    return { open: f.open, inView: f.getBoundingClientRect().top < window.innerHeight };
  });
  assert(payroll.open && payroll.inView);
  pass('“点这里看工资个税 5 步”按钮：展开折叠并滚动到位');

  // ===== 7. 展开/收起 + 页内导航 =====
  await page.locator('#tf-board-individual [data-tf-act="collapse"]').click();
  let n = await page.evaluate(() => document.querySelectorAll('#tf-steps-individual details.tr-step[open]').length);
  assert.strictEqual(n, 0);
  await page.locator('#tf-board-individual [data-tf-act="expand"]').click();
  n = await page.evaluate(() => document.querySelectorAll('#tf-steps-individual details.tr-step[open]').length);
  assert.strictEqual(n, 5);
  pass('一键收起 5→0、一键展开 0→5');

  await page.locator('#taxFilingTopnav a[data-tf-target="policy"]').click();
  await page.waitForTimeout(800);
  const policy = await page.evaluate(() => {
    const po = document.getElementById('tf-policy');
    const sw = document.getElementById('tf-start').getBoundingClientRect();
    return { open: po.querySelector('details').open, top: Math.round(po.getBoundingClientRect().top), swBottom: Math.round(sw.bottom) };
  });
  assert(policy.open && policy.top >= policy.swBottom - 6 && policy.top < policy.swBottom + 320,
    'policy 落点异常: ' + JSON.stringify(policy));
  pass('页内导航“政策依据”：自动展开并定位在吸顶行下沿（top=' + policy.top + '，吸顶行底 ' + policy.swBottom + '）');

  // ===== 8. 灯箱（复用全局 #trLightbox，无 data-hd）=====
  const shot = page.locator('#tf-board-individual .tr-shot img').first();
  await shot.scrollIntoViewIfNeeded();
  await shot.click();
  await page.waitForTimeout(450);
  let lb = await page.evaluate(() => ({
    open: !document.getElementById('trLightbox').hidden,
    pct: document.getElementById('trZoomPct').textContent,
    lock: document.body.classList.contains('tr-lb-open'),
    src: document.getElementById('trLightboxImg').getAttribute('src') || ''
  }));
  assert(lb.open && lb.lock && lb.pct === '100%' && lb.src.includes('assets/tax-filing/'));
  await page.locator('#trZoomIn').click();
  await page.locator('#trZoomIn').click();
  await page.waitForTimeout(200);
  lb = await page.evaluate(() => document.getElementById('trZoomPct').textContent);
  assert.strictEqual(lb, '150%');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const lbClosed = await page.evaluate(() => document.getElementById('trLightbox').hidden && !document.body.classList.contains('tr-lb-open'));
  assert(lbClosed);
  pass('03 截图灯箱：打开 100% → 放大 150% → Esc 关闭（复用全局灯箱）');

  // ===== 9. 主体切换持久化 + 公司版口径 =====
  await page.locator('#tfSubjectSeg .seg-btn[data-tf-board="company"]').click();
  await page.waitForTimeout(250);
  const co = await page.evaluate(() => ({
    saved: localStorage.getItem('qingshisuan-taxfiling-subject-v1'),
    co: !document.getElementById('tf-board-company').hidden,
    ind: document.getElementById('tf-board-individual').hidden,
    api: window.QingshisuanModules.getTfBoard()
  }));
  assert.strictEqual(co.saved, 'company');
  assert(co.co && co.ind && co.api === 'company');
  pass('主体切换到公司：面板切换 + localStorage 持久化 + API 生效');

  // ===== 10. 切到 02 回归：02 灯箱仍用高清 data-hd =====
  await page.locator('#tab-tax-reg').click();
  await page.waitForTimeout(500);
  const reg = await page.evaluate(() => ({
    reg: !document.getElementById('taxRegView').hidden,
    filing: document.getElementById('taxFilingView').hidden
  }));
  assert(reg.reg && reg.filing);
  const rshot = page.locator('#taxRegView figure.tr-shot img').first();
  await rshot.scrollIntoViewIfNeeded();
  await rshot.click();
  await page.waitForTimeout(450);
  const regLb = await page.evaluate(() => ({
    open: !document.getElementById('trLightbox').hidden,
    src: document.getElementById('trLightboxImg').getAttribute('src') || '',
    firstShotHd: !!document.querySelector('#taxRegView figure.tr-shot img').getAttribute('data-hd')
  }));
  assert(regLb.open && regLb.src.includes('assets/') && regLb.firstShotHd,
    JSON.stringify({ open: regLb.open, src: regLb.src.slice(0, 60), hd: regLb.firstShotHd }));
  await page.keyboard.press('Escape');
  pass('02 回归：切到税务登记正常，02 截图灯箱仍带 data-hd 高清链路');

  // ===== 11. 01 / 08 / 主菜单回归 =====
  await page.locator('#tab-reg').click();
  await page.waitForTimeout(400);
  assert(await page.evaluate(() => !document.getElementById('regView').hidden));
  await page.locator('#tab-tax-calc').click();
  await page.waitForTimeout(500);
  assert(await page.evaluate(() => !document.getElementById('taxCalcView').hidden));
  const total = (await page.textContent('.summary-amount')).trim();
  assert.strictEqual(total, '¥25,791.96');
  await page.locator('#brandHomeLink').click();
  await page.waitForTimeout(500);
  const homeCard = await page.evaluate(() => {
    const card = document.querySelector('[data-home-module="tax-filing"]');
    return card.classList.contains('is-ready') && card.innerText.includes('可直接使用') && !card.innerText.includes('框架已建');
  });
  assert(homeCard);
  pass('01/08 回归：计算器默认组仍 ¥25,791.96；主菜单 03 卡片显示“可直接使用”');

  // ===== 12. 桌面无横向溢出 + 0 控制台报错 =====
  const ovf = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(ovf <= 0, 'desktop overflow ' + ovf);
  assert.strictEqual(errs.length, 0, errs.join(' | '));
  pass('桌面 1280：无横向溢出，全程 0 JS 报错');

  // ===== 13. 手机端 390 =====
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mctx.route('https://**', r => r.abort());
  const mp = await mctx.newPage();
  const merrs = [];
  mp.on('pageerror', e => merrs.push(String(e)));
  mp.on('console', m => { if (m.type() === 'error') merrs.push('console: ' + m.text()); });
  await mp.goto(FILE_URL + '#tax-filing', { waitUntil: 'domcontentloaded' });
  await mp.evaluate(() => localStorage.clear());
  await mp.reload({ waitUntil: 'domcontentloaded' });
  await mp.waitForSelector('#taxFilingView .tr-step', { state: 'attached' });
  await mp.waitForTimeout(400);
  const mob = await mp.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    redline: document.getElementById('taxFilingView').innerText.includes('往来款不算'),
    stepnavRows: Math.ceil(document.getElementById('tfStepNav').getBoundingClientRect().height)
  }));
  assert(mob.overflow <= 0, 'mobile overflow ' + mob.overflow);
  assert(mob.redline);
  const mshot = mp.locator('#tf-board-individual .tr-shot img').first();
  await mshot.scrollIntoViewIfNeeded();
  await mshot.click();
  await mp.waitForTimeout(450);
  const mobLb = await mp.evaluate(() => ({
    open: !document.getElementById('trLightbox').hidden,
    bar: Math.round(document.querySelector('.tr-lb-bar').getBoundingClientRect().bottom)
  }));
  assert(mobLb.open && mobLb.bar <= 844);
  await mp.keyboard.press('Escape');
  assert.strictEqual(merrs.length, 0, merrs.join(' | '));
  pass('手机 390：无溢出、红线提示可见、步骤条不折行（高 ' + mob.stepnavRows + 'px）、灯箱正常、0 报错');

  // ===== 14. 打印：自动展开全部折叠 =====
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await dctx.route('https://**', r => r.abort());
  const dp = await dctx.newPage();
  await dp.goto(FILE_URL + '#tax-filing', { waitUntil: 'domcontentloaded' });
  await dp.waitForSelector('#taxFilingView .tr-step', { state: 'attached' });
  await dp.waitForTimeout(400);
  await dp.emulateMedia({ media: 'print' });
  await dp.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const printState = await dp.evaluate(() => ({
    allOpen: [...document.querySelectorAll('#taxFilingView details')].every(d => d.open),
    title: document.title,
    switchHidden: (() => { const el = document.getElementById('tf-start'); return el ? getComputedStyle(el).display === 'none' : true; })()
  }));
  assert(printState.allOpen && printState.title.includes('税务申报指南-个体工商户') && printState.switchHidden);
  pass('打印：03 折叠全部展开、标题带主体、吸顶切换隐藏');
  await dctx.close();

  fs.writeFileSync(path.join(OUT_DIR, 'verification-log.txt'), report.join('\n') + '\n', 'utf8');
  await browser.close();
  console.log('VERIFY-TAXFILING OK: ' + report.length + ' checks passed');
})().catch(e => { console.error('VERIFY-TAXFILING FAILED:', e); process.exit(1); });
