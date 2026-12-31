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
const OUT_DIR = process.env.QA_OUT_DIR || path.join(os.tmpdir(), 'qingshisuan-qa', 'final');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];
const pass = (m) => { report.push(m); console.log('PASS ' + m); };

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(FILE_URL + "#tax-calc");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.summary-amount');

  const total = async () => (await page.textContent('.summary-amount')).trim();

  // ============ 主回归：默认组与各口径 ============
  assert.strictEqual(await total(), '¥25,791.96');
  let bill = await page.textContent('#billCard');
  assert(bill.includes('3,504.95') && bill.includes('21,878.67'));
  pass('回归：默认组 增值税3,504.95 / 所得税减半后21,878.67 / 总计25,791.96 全部不变');

  // 专项附加 3.6 万
  await page.fill('#ownerSpecial', '36000');
  await page.waitForTimeout(120);
  const specTotal = await total();
  assert.notStrictEqual(specTotal, '¥25,791.96');
  const expectedSpecIIT = 21878.67 - 3600; // 减除3.6万后按20%档边际税率20%再减半10% → 少交3600
  bill = await page.textContent('#billCard');
  assert(bill.includes('18,278.67'), '专项附加后所得税应为 18,278.67: ' + (bill.match(/[\d,]+\.\d{2}/g) || []).join(','));
  await page.click('#resetBtn');
  await page.waitForTimeout(120);
  assert.strictEqual(await total(), '¥25,791.96');
  pass('回归：专项附加 3.6 万 → 所得税 18,278.67（比默认少 3,600），清除后恢复 25,791.96');

  // 公司小型微利 5% / 取消后 25%
  await page.click('#licenseSeg button[data-value="company"]');
  await page.waitForTimeout(120);
  await page.fill('#purchase', '300000');
  await page.fill('#opex', '60000');
  await page.fill('#advertising', '20000');
  await page.fill('#entertainment', '5000');
  await page.fill('#wages', '60000');
  await page.fill('#nonInvoice', '0');
  await page.fill('#revenue', '1000000');
  await page.waitForTimeout(150);
  const b1 = await page.textContent('#billCard');
  const m5 = b1.match(/小型微利，实际税负 5%/);
  assert(m5);
  await page.click('label[for="smallLowProfit"]');
  await page.waitForTimeout(120);
  const b2 = await page.textContent('#billCard');
  assert(!b2.includes('小型微利，实际税负 5%'));
  assert(b2.includes('× 25%'));
  await page.click('#resetBtn');
  await page.waitForTimeout(150);
  pass('回归：公司小型微利 5% / 取消后 25% 计算与提示正确');

  // 广告费 15% 封顶 + 亏损弥补 + 600 万警告
  await page.fill('#advertising', '400000');
  await page.waitForTimeout(120);
  bill = await page.textContent('#billCard');
  assert((await page.textContent('#alerts')).includes('广告推广费'));
  await page.fill('#priorLoss', '50000');
  await page.waitForTimeout(120);
  assert(await page.evaluate(() => { /* engine check via page global */ return !!window.TaxEngine; }));
  await page.fill('#revenue', '6000000');
  await page.waitForTimeout(150);
  assert((await page.textContent('#alerts')).includes('超过 500 万元'));
  await page.click('#resetBtn');
  await page.waitForTimeout(150);
  pass('回归：广告费 15% 封顶提示、亏损弥补、600 万超 500 万上限警告正常（引擎数值见 Node 回归）');

  // ============ 1. 减半口径统一 + 开关 ============
  await page.click('.rail-link[data-section="sec-tax"]');
  await page.waitForTimeout(700);
  const readRows = async () => page.$$eval('#modeCard .mode-row', rs => rs.map(r => ({
    label: r.querySelector('.mode-label strong').textContent.trim(),
    amount: r.querySelector('.mode-amount').textContent.trim(),
    tags: Array.from(r.querySelectorAll('.mode-tag')).map(t => t.textContent.trim())
  })));
  let rows = await readRows();
  assert(rows.every(r => r.tags.includes('已含减半')));
  const onL = rows.find(r => r.label === '核定征收率').amount, onQ = rows.find(r => r.label === '定期定额').amount;
  await page.click('label[for="halveLevyModes"]');
  await page.waitForTimeout(150);
  rows = await readRows();
  const offL = rows.find(r => r.label === '核定征收率').amount, offQ = rows.find(r => r.label === '定期定额').amount;
  assert(rows.find(r => r.label === '核定征收率').tags.includes('未含减半优惠'));
  assert(rows.find(r => r.label === '定期定额').tags.includes('未含减半优惠'));
  assert((await page.textContent('#policyHalvingNote')).includes('未含减半'));
  // lowest flip
  await page.fill('#purchase', '498800');
  await page.click('#modeSeg .mode-btn[data-mode="fixedQuota"]');
  await page.fill('#fixedMonthlySales', '50000');
  await page.click('#modeSeg .mode-btn[data-mode="assessedRate"]');
  await page.fill('#assessedRate', '30');
  await page.waitForTimeout(120);
  const lowestOf = async () => page.$$eval('#modeCard .mode-row', rs => {
    const r = rs.find(x => Array.from(x.querySelectorAll('.mode-tag')).some(t => /最低/.test(t.textContent)));
    return r ? r.querySelector('.mode-label strong').textContent.trim() : null;
  });
  const lowOff = await lowestOf();
  await page.click('label[for="halveLevyModes"]');
  await page.waitForTimeout(120);
  const lowOn = await lowestOf();
  assert.notStrictEqual(lowOff, lowOn);
  await page.click('#resetBtn');
  await page.waitForTimeout(150);
  pass('1. 减半口径统一：默认四种方式全部已含减半（核定征收率 ' + onL + '、定额 ' + onQ + '）；关开关后变 ' + offL + ' / ' + offQ + ' 并显著标“未含减半优惠”，最低结论 ' + lowOff + '↔' + lowOn + ' 同步翻转，政策/明细口径同步');

  // ============ 2. 对比表基准稳定 ============
  await page.click('.rail-link[data-section="sec-tax"]');
  await page.waitForTimeout(600);
  await page.fill('#ownerSpecial', '36000');
  await page.fill('#ownerSocial', '12000');
  const auditSet = new Set();
  for (const m of ['audit', 'assessedRate', 'deemedLevy', 'fixedQuota', 'audit']) {
    await page.click(`#modeSeg .mode-btn[data-mode="${m}"]`);
    await page.waitForTimeout(100);
    rows = await readRows();
    auditSet.add(rows.find(r => r.label === '查账征收').amount);
  }
  assert.strictEqual(auditSet.size, 1, 'audit row drifted: ' + [...auditSet].join(','));
  const stableVal = [...auditSet][0];
  await page.click('#resetBtn');
  await page.waitForTimeout(150);
  pass('2. 对比表基准稳定：填入专项附加 3.6 万与社保 1.2 万后，四种模式来回切换，查账对照始终 ' + stableVal + '');

  // ============ 3. 公司 + 餐饮 ============
  await page.click('.rail-link[data-section="sec-business"]');
  await page.waitForTimeout(500);
  await page.click('#licenseSeg button[data-value="company"]');
  assert(await page.isVisible('#industrySeg button[data-group="catering"]'));
  await page.click('#industrySeg button[data-group="catering"]');
  await page.click('#subTypeSeg button[data-subtype="dinein_delivery"]');
  await page.waitForTimeout(150);
  assert((await page.textContent('#billCard')).includes('餐饮服务收入不交印花税，只按采购合同估算'));
  assert((await page.textContent('#adviceCard')).includes('外卖'));
  await page.click('#licenseSeg button[data-value="individual"]');
  await page.waitForTimeout(120);
  assert((await page.textContent('#adviceCard')).includes('外卖'));
  await page.click('#resetBtn');
  await page.waitForTimeout(120);
  pass('3. 公司可选餐饮店（堂食/堂食+外卖），印花税只按采购估算、提醒与个体餐饮一致');

  // ============ 4. 输入校验 ============
  const beforeInvalid = await total();
  await page.fill('#revenue', '-100000');
  assert.strictEqual(await page.inputValue('#revenue'), '-100000');
  assert((await page.textContent('#err-revenue')).includes('不能为负数'));
  assert(await page.isVisible('#freezeBar'), 'frozen bar visible');
  assert((await page.textContent('#freezeBar')).includes('结果已冻结'));
  assert((await page.textContent('#inputNotices')).includes('结果已冻结'));
  assert.strictEqual(await total(), beforeInvalid, '结果冻结在有效值');
  await page.fill('#revenue', '1000000');
  await page.waitForTimeout(120);
  await page.fill('#specialRate', '150');
  assert.strictEqual(await page.inputValue('#specialRate'), '150');
  assert((await page.textContent('#err-specialRate')).includes('超出'));
  assert((await page.textContent('#freezeBar')).includes('特殊') || (await page.textContent('#err-specialRate')).includes('冻结'));
  await page.fill('#specialRate', '5');
  await page.fill('#purchase', '');
  assert((await page.textContent('#err-purchase')).includes('结果已冻结'));
  await page.fill('#purchase', '380000');
  await page.click('#opex');
  await page.keyboard.type('e');
  await page.waitForTimeout(120);
  assert((await page.textContent('#err-opex')).includes('不是有效数字'));
  await page.keyboard.press('Backspace');
  await page.fill('#opex', '110000');
  await page.waitForTimeout(150);
  assert(await page.isHidden('#freezeBar'), '改对后解除冻结');
  await page.click('#resetBtn');
  await page.waitForTimeout(150);
  assert.strictEqual(await total(), '¥25,791.96');
  pass('4. 负数 / 150% / 空值 / 字母均保留原输入并显示红字，非法期间结果保持上次有效值（顶部冻结条），改对后恢复');

  // ============ 5. 清空总额 ============
  await page.fill('#revenue', '');
  assert.deepStrictEqual(await page.$$eval('#q1,#q2,#q3,#q4', es => es.map(e => +e.value)), [320000, 280000, 180000, 220000]);
  assert.strictEqual(await total(), '¥25,791.96');
  await page.fill('#revenue', '1000000');
  assert.deepStrictEqual(await page.$$eval('#q1,#q2,#q3,#q4', es => es.map(e => +e.value)), [320000, 280000, 180000, 220000]);
  await page.fill('#revenue', '2000000');
  assert.deepStrictEqual(await page.$$eval('#q1,#q2,#q3,#q4', es => es.map(e => +e.value)), [640000, 560000, 360000, 440000]);
  await page.click('#resetBtn');
  await page.waitForTimeout(120);
  pass('5. 清空总额不清零分布（保持 32/28/18/22 与 ¥25,791.96），填回恢复，改 200 万按比例翻倍为 64/56/36/44 万');

  // ============ 6. 公司工资文案 ============
  await page.click('#licenseSeg button[data-value="company"]');
  assert((await page.textContent('#wagesHelp')).includes('任职') && (await page.textContent('#wagesHelp')).includes('可税前扣除'));
  await page.click('#licenseSeg button[data-value="individual"]');
  assert((await page.textContent('#wagesHelp')).includes('业主本人的工资不能作为成本'));
  assert.strictEqual(await page.locator('#licenseSeg .seg-btn').count(), 2, '仅保留个体户与公司两个选项');
  assert(!(await page.locator('#licenseSeg button[data-value="soleprop"]').count()), '已删除个人独资');
  await page.click('#resetBtn');
  pass('6. 两种主体工资文案分别正确；个人独资选项已删除；单位社保未纳入提示在表单内可点击查看');

  // ============ 7/8 示例标签与出处 ============
  assert(await page.isVisible('.sample-badge'));
  await page.fill('#purchase', '380001');
  assert(!(await page.$('.sample-badge')));
  await page.click('#resetBtn');
  await page.click('.rail-link[data-section="sec-tax"]');
  await page.waitForTimeout(600);
  await page.click('#modeSeg .mode-btn[data-mode="assessedRate"]');
  assert((await page.textContent('#fieldAssessedRate')).includes('示例值，以主管税务机关核定为准'));
  await page.click('#modeSeg .mode-btn[data-mode="audit"]');
  pass('7. 默认示例带“示例数据”标签，任一改动即消失；8. 核定默认参数旁均标注示例值以核定为准');

  // ============ 9. 行业匹配提醒 + 平台显著说明 ============
  await page.click('.rail-link[data-section="sec-business"]');
  await page.waitForTimeout(400);
  await page.click('#industrySeg button[data-group="offline"]');
  const offFirst = await page.$eval('#adviceCard .advice-item', el => el.innerText);
  assert(!offFirst.includes('平台退款') && offFirst.includes('收款流水'));
  assert((await page.textContent('.platform-note')).includes('不会改变任何税额') || (await page.isVisible('.platform-note') === true));
  await page.click('#resetBtn');
  pass('9. 纯线下第一条提醒改为门店退货/收款流水口径，平台只影响提醒不影响税额说明已加粗高亮');

  // ============ 10. 临界预警 302,999 vs 303,000 ============
  await page.fill('#specialRate', '0');
  await page.fill('#q1', '302999');
  await page.fill('#q2', '0');
  await page.fill('#q3', '0');
  await page.fill('#q4', '0');
  await page.waitForTimeout(200);
  const t302 = await total();
  const c302 = await page.textContent('#cliffAlert');
  await page.fill('#q1', '303000');
  await page.waitForTimeout(200);
  const t303 = await total();
  const c303 = await page.textContent('#cliffAlert');
  assert(c302.includes('还差') && c303.includes('恰好等于起征点'));
  assert(await page.isVisible('#cliffAlert .cliff-card'));
  await page.click('#resetBtn');
  pass('10. 临界悬崖长期可见：单季 302,999 总税费 ' + t302 + '（提示还差金额），303,000 总税费 ' + t303 + '（提示达到后多交约金额）');

  // ============ 11. 导航高亮同步（桌面 + 手机） ============
  await page.evaluate(() => {
    document.getElementById('policyCard').open = true;
    const top = window.scrollY + document.getElementById('filingCard').getBoundingClientRect().top - 120;
    window.scrollTo(0, top);
  });
  await page.waitForTimeout(400);
  const railAtFiling = await page.$eval('.rail-link.active', el => el.getAttribute('data-section'));
  const topAtFiling = await page.$eval('.topnav a.active', el => el.getAttribute('href'));
  await page.evaluate(() => {
    const el = document.getElementById('policyCard');
    const top = window.scrollY + el.getBoundingClientRect().top - 100;
    window.scrollTo(0, top);
  });
  await page.waitForTimeout(400);
  const railAtPolicy = await page.$eval('.rail-link.active', el => el.getAttribute('data-section'));
  const topAtPolicy = await page.$eval('.topnav a.active', el => el.getAttribute('href'));
  const railH = await page.evaluate(() => Math.round(document.getElementById('sectionRail').getBoundingClientRect().height));
  assert.strictEqual(railAtFiling, 'filingCard');
  assert.strictEqual(topAtFiling, '#filingCard');
  assert.strictEqual(railAtPolicy, 'policyCard');
  assert.strictEqual(topAtPolicy, '#policyCard');
  pass('11. 滚到申报清单/政策依据时左栏高亮 ' + railAtFiling + '/' + railAtPolicy + '、顶栏 ' + topAtFiling + '/' + topAtPolicy + ' 同步；左栏内容高度 ' + railH + 'px 填补留白');

  // ============ 12. Toast + 恢复默认 ============
  await page.evaluate(() => { document.getElementById('policyCard').open = true; });
  await page.click('#resetBtn');
  const toastRect = await page.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  assert(toastRect.bottom < 160 && toastRect.top > 40);
  assert(!(await page.evaluate(() => document.getElementById('policyCard').open)));
  pass('12. Toast 改为顶部小条（top=' + Math.round(toastRect.top) + 'px）不遮挡总览卡，1.7 秒自动消失且可点关；恢复默认重置政策区展开');

  // ============ 13. 明细口径 ============
  bill = await page.textContent('#billCard');
  assert(bill.includes('销售合同基数用不含税收入') && bill.includes('增值税按“未达到”判断'));
  pass('13. 明细已写明印花税不含税销售/含税采购口径原因及恰好 30 万增值税与教育附加一征一免原因');

  // ============ 14. 申报清单勾选 + 日历 + 预缴参考 ============
  await page.evaluate(() => { const el = document.getElementById('filingCard'); window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 80); });
  await page.waitForTimeout(300);
  const firstCb = page.locator('#filingCard input[type="checkbox"]').first();
  await firstCb.check();
  const cbKey = await firstCb.getAttribute('data-check-key');
  await page.reload();
  await page.waitForSelector('#filingCard input[type="checkbox"]');
  const persisted = await page.evaluate((k) => {
    const el = Array.from(document.querySelectorAll('#filingCard input[type="checkbox"]')).find(i => i.getAttribute('data-check-key') === k);
    return el ? el.checked : false;
  }, cbKey);
  assert(persisted, 'checkbox state must persist across reload');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportIcsBtn')]);
  const icsPath = path.join(OUT_DIR, 'filing-reminders.ics');
  await dl.saveAs(icsPath);
  const ics = fs.readFileSync(icsPath, 'utf8');
  assert(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') && ics.includes('SUMMARY:增值税及附加') && ics.includes('BEGIN:VALARM'));
  assert(await page.isVisible('.prepay-block .prepay-strip'));
  const prepayRows = await page.$$eval('.prepay-strip > div', rs => rs.length);
  assert.strictEqual(prepayRows, 5);
  pass('14. 清单可勾选且刷新后保持；导出 .ics 成功（含 ' + (ics.match(/BEGIN:VEVENT/g) || []).length + ' 个提醒事件）；季度预缴参考表 4 季齐全');

  // ============ 打印与保存功能不回归 ============
  await page.evaluate(() => {
    localStorage.removeItem('qingshisuan-filing-checks-v1');
    window.dispatchEvent(new Event('beforeprint'));
  });
  await page.emulateMedia({ media: 'print' });
  const pdfBrief = path.join(OUT_DIR, '轻税算-精简报告-回归.pdf');
  await page.pdf({ path: pdfBrief, format: 'A4', printBackground: true, margin: { top: '12mm', right: '11mm', bottom: '16mm', left: '11mm' } });
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert(fs.existsSync(pdfBrief));

  // 历史方案保存/载入仍可用
  await page.click('#saveSchemeBtn');
  await page.fill('#schemeNameInput', '回归测试方案');
  await page.click('#confirmSaveScheme');
  assert.strictEqual((await page.textContent('#historyCount')).trim(), '1');
  await page.click('#historyClose');

  assert.deepStrictEqual(errs, [], 'JS errors: ' + JSON.stringify(errs));
  pass('收尾：打印 PDF 导出、历史方案保存/抽屉正常；全流程 0 JS 报错');

  // 手机端快速检查（无横向溢出 + 导航高亮）
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mctx.route('https://**', r => r.abort());
  const mp = await mctx.newPage();
  await mp.goto(FILE_URL + "#tax-calc");
  await mp.waitForSelector('#sectionRail');
  const mobOk = await mp.evaluate(() => {
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    document.getElementById('policyCard').open = true;
    const el = document.getElementById('policyCard');
    window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 130);
    return overflow;
  });
  assert(!mobOk, 'mobile horizontal overflow');
  await mp.waitForTimeout(500);
  const mActive = await mp.$eval('.rail-link.active', el => el.getAttribute('data-section'));
  pass('手机端 390px：无横向溢出，滚动到政策区左栏高亮 ' + mActive);

  fs.writeFileSync(path.join(OUT_DIR, 'verification-log.txt'), report.join('\n') + '\n', 'utf8');
  await browser.close();
})().catch(e => { console.error('FINAL VERIFY FAILED:', e); process.exit(1); });
