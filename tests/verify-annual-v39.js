/* 04 工商年报申报板块（v3.9）验收：
 * 首页与顶栏点亮、非吸顶选择框、按期/补报×个体/公司四组合、1-5步快捷链接与省份联动、
 * 本地官方 Word 原件可下载、内置 A4 打印与正常打印互不干扰、存储投毒健壮性、刷新状态保持、
 * 03 带主体跳转衔接、非申报期智能提示、4x 高清灯箱原图放大不拉伸、多端无溢出。
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
function loadPlaywright() {
  try { return require('playwright'); } catch (e) {
    return require(process.env.PLAYWRIGHT_PATH || 'C:/Users/Administrator/AppData/Local/Temp/pw/node_modules/playwright');
  }
}
const { chromium } = loadPlaywright();

const FILE_URL = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const URL = FILE_URL + '#annual-report';
const pass = m => console.log('PASS ' + m);

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  await page.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#annualReportView:not([hidden])');
  await page.waitForSelector('#annualReportView #anStepsList .tr-step');

  // 1. 首页卡片与顶栏
  await page.evaluate(() => window.QingshisuanModules.switchModule('home'));
  await page.waitForTimeout(100);
  const homeCard = await page.evaluate(() => {
    const b = document.querySelector('[data-home-module="annual-report"]');
    return b ? { ready: b.classList.contains('is-ready'), text: b.textContent } : null;
  });
  assert(homeCard && homeCard.ready && homeCard.text.includes('可直接使用'), '04 首页卡未点亮');
  await page.click('[data-home-module="annual-report"]');
  await page.waitForSelector('#annualReportView:not([hidden])');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '进入 04 后占位页仍可见');
  const tabOk = await page.evaluate(() => {
    const t = document.querySelector('[data-module-tab="annual-report"]');
    return t && t.classList.contains('active') && t.classList.contains('is-filled');
  });
  assert(tabOk, '顶栏 04 页签未激活或未标已填充');
  pass('1 首页卡片与顶栏 04 点亮可直接使用');

  // 2. 范围与非吸顶
  const scopeTxt = await page.textContent('#annualReportView');
  assert(scopeTxt.includes('只做国内生意的小规模个体户和小规模有限公司') && scopeTxt.includes('做出口、外贸业务的企业不适用本页'), '04 范围说明缺失');
  assert(!scopeTxt.includes('海关事项') && !scopeTxt.includes('跨境贸易'), '04 仍含出口/海关填报内容');
  const beforeTop = await page.evaluate(() => document.getElementById('an-select-box').getBoundingClientRect().top);
  await page.evaluate(() => window.scrollTo(0, 1800));
  await page.waitForTimeout(100);
  const afterPos = await page.evaluate(() => ({ top: document.getElementById('an-select-box').getBoundingClientRect().top, pos: getComputedStyle(document.querySelector('#annualReportView .tr-switch-row')).position }));
  assert(afterPos.pos === 'static' && afterPos.top < -300, '04 选择框仍在吸顶: ' + JSON.stringify(afterPos));
  await page.evaluate(() => window.scrollTo(0, 0));
  pass('2 范围限定国内小规模、选择框不吸顶');

  // 3. 4 组合流程切换与主体词隔离
  await page.click('#annualReportView [data-mode="normal"]');
  await page.click('#annualReportView [data-an-board="individual"]');
  await page.evaluate(() => { document.getElementById('an-s3').open = true; });
  let s3Txt = await page.textContent('#an-s3');
  assert(s3Txt.includes('联系电话会向社会公开') && !s3Txt.includes('股东出资'), '个体第3步内容异常');
  await page.click('#annualReportView [data-an-board="company"]');
  s3Txt = await page.textContent('#an-s3');
  assert(s3Txt.includes('每年都要重新填') && s3Txt.includes('不公示身份证号'), '公司第3步缺股东口径');
  await page.click('#annualReportView [data-mode="back"]');
  await page.evaluate(() => { document.getElementById('an-s5').open = true; });
  const s5Txt = await page.textContent('#an-s5');
  assert(s5Txt.includes('信用修复申请表') && s5Txt.includes('守信承诺书') && s5Txt.includes('5个工作日'), '补报第5步信用修复内容不全');
  const modeBtnSub = await page.textContent('#annualReportView [data-mode="normal"]');
  assert(modeBtnSub.includes('填去年的数据'), '按期按钮缺“填去年的数据”提示');
  pass('3 按期/补报与个体/公司四套内容切换正确、互不串词');

  // 4. 20 组快捷链接完整性
  let totalQuick = 0, badHref = 0;
  for (const mode of ['normal', 'back']) {
    for (const board of ['individual', 'company']) {
      await page.click(`#annualReportView [data-mode="${mode}"]`);
      await page.click(`#annualReportView [data-an-board="${board}"]`);
      const links = await page.evaluate(() => {
        const out = [];
        for (let s = 1; s <= 5; s++) {
          const d = document.getElementById('an-s' + s);
          const q = [...d.querySelectorAll('.an-linkbar .an-ext-link')];
          const allA = [...d.querySelectorAll('a[href]')];
          out.push({ s, qCount: q.length, bad: allA.filter(a => {
            const href = a.getAttribute('href');
            if (a.hasAttribute('download')) return !href.startsWith('assets/annual/forms/');
            return !href.startsWith('https://') || a.target !== '_blank' || !(a.rel || '').includes('noopener');
          }).length });
        }
        return out;
      });
      links.forEach(l => { totalQuick += l.qCount; if (l.qCount < 1) badHref++; badHref += l.bad; });
    }
  }
  assert(totalQuick > 0 && badHref === 0, '存在无快捷链接的步骤或非法链接: ' + badHref);
  pass('4 全部 20 组（4组合×5步）均带快捷官网链接，链接格式 100% 合规');

  // 5. 省份联动与本地 Word 原件
  await page.selectOption('#provSelect', '广东');
  await page.waitForTimeout(100);
  const gdOk = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('#annualReportView [data-prov-link="credit"]')].map(a => a.href);
    const ts = [...document.querySelectorAll('#annualReportView [data-prov-link="tax"]')].map(a => a.href);
    return cs.length > 0 && cs.every(h => h === 'https://shiming.gsxt.gov.cn/subPubSys-440000.html') && ts.length > 0 && ts.every(h => h === 'https://etax.guangdong.chinatax.gov.cn/');
  });
  assert(gdOk, '广东省份联动失败');
  await page.reload();
  await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step', { state: 'attached' });
  assert.strictEqual(await page.evaluate(() => document.getElementById('provSelect').value), '广东', '刷新后省份未记忆');
  const f1 = path.resolve(__dirname, '..', 'assets/annual/forms/repair-form.doc');
  const f2 = path.resolve(__dirname, '..', 'assets/annual/forms/promise-letter.doc');
  assert(fs.existsSync(f1) && fs.existsSync(f2), '两份本地 Word 原件文件不存在');
  const b1 = fs.readFileSync(f1), b2 = fs.readFileSync(f2);
  assert(b1.length > 10000 && b2.length > 5000 && b1[0] === 0xd0 && b1[1] === 0xcf && b2[0] === 0xd0, 'Word 原件内容非有效 .doc');
  const linkHrefs = await page.evaluate(() => [...document.querySelectorAll('#annualReportView a.an-doc-dl')].map(a => a.getAttribute('href')));
  assert(linkHrefs.length === 2 && linkHrefs.every(h => fs.existsSync(path.resolve(__dirname, '..', h))), '页面下载链接未指向本地存在的 Word 原件');
  await page.selectOption('#provSelect', '');
  pass('5 省份链接联动+记忆正常；两份官方 Word 原件本地托管有效');

  // 6. 内置 A4 打印与正常打印互不干扰
  await page.click('#annualReportView [data-mode="back"]');
  await page.evaluate(() => { document.getElementById('an-s5').open = true; document.querySelector('[data-open-print]').scrollIntoView({ block: 'center' }); });
  await page.click('[data-open-print]');
  assert(await page.evaluate(() => !document.getElementById('anPrintModal').hidden), '打印弹层未打开');
  await page.evaluate(() => { window.__pc = 0; window.print = () => { window.__pc++; }; });
  await page.click('#anDoPrintBtn');
  assert.strictEqual(await page.evaluate(() => window.__pc), 1, '打印按钮未触发 window.print');
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ format: 'A4' });
  const pdfCnt = (pdf.toString('latin1').match(/\/Count\s+(\d+)/) || [])[1];
  await page.emulateMedia({ media: 'screen' });
  assert.strictEqual(pdfCnt, '2', 'A4 打印输出应为 2 页，实测=' + pdfCnt);
  await page.click('#anClosePrintBtn');
  assert(await page.evaluate(() => document.getElementById('anPrintModal').hidden && !document.body.classList.contains('an-printing-active')), '关闭打印预览后状态未复位');
  pass('6 内置两份 A4 空白表预览/打印（2页纯净输出）正常，关闭后复位');

  // 7. 存储投毒 8 组
  const keyD = 'qingshisuan-annual-done-v1';
  const poisons = ['{{{bad', 'null', '12345', '"abc"', '{"normal:individual":"str"}', '{"normal:individual":999}', '{"normal:individual":{"999":true}}', '[]'];
  for (const pv of poisons) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [keyD, pv]);
    const errBefore = errs.length;
    await page.reload();
    await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step', { state: 'attached' });
    const stepsN = await page.locator('#annualReportView #anStepsList .tr-step').count();
    assert.strictEqual(stepsN, 5, '投毒后步骤数异常');
    const tick = await page.evaluate(() => {
      const b = document.querySelector('#annualReportView .an-done-btn[data-step="1"]');
      const t0 = b.textContent; b.click();
      const changed = b.textContent !== t0;
      b.click();
      return changed;
    });
    assert(tick && errs.length === errBefore, '投毒后完成按钮失灵或报错: ' + pv);
  }
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step', { state: 'attached' });
  pass('7 8 组存储投毒全部安全降级，无报错且勾选功能正常');

  // 8. 刷新状态记忆
  await page.click('#annualReportView [data-mode="back"]');
  await page.click('#annualReportView [data-an-board="company"]');
  await page.evaluate(() => { document.querySelector('#annualReportView .an-done-btn[data-step="1"]').click(); document.getElementById('an-s3').open = true; });
  await page.waitForTimeout(80);
  await page.reload();
  await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step', { state: 'attached' });
  const stMem = await page.evaluate(() => ({
    mode: document.querySelector('#annualReportView [data-mode].active').dataset.mode,
    board: document.querySelector('#annualReportView [data-an-board].active').dataset.anBoard,
    prog: document.getElementById('anProg').textContent,
    s3open: document.getElementById('an-s3').open
  }));
  assert(stMem.mode === 'back' && stMem.board === 'company' && stMem.s3open && stMem.prog.includes('1 / 5'), '刷新状态未恢复: ' + JSON.stringify(stMem));
  pass('8 刷新后模式、主体、展开步骤与进度全部保持');

  // 9. 03 带主体衔接
  await page.evaluate(() => { document.getElementById('an-s5').open = true; document.querySelector('[data-an-go03]').scrollIntoView({ block: 'center' }); });
  await page.click('[data-an-go03]');
  await page.waitForSelector('#taxFilingView:not([hidden])');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getTfBoard()), 'company', '跳 03 未带公司主体');
  assert.strictEqual(await page.evaluate(() => location.hash), '#tax-filing', '跳 03 后 hash 不是 #tax-filing');
  pass('9 04 → 03 带主体直达按钮正常（公司→公司）');

  // 10. 非窗口期时钟模拟
  for (const [iso, expMode] of [['2027-07-12T10:00:00+08:00', 'back'], ['2027-03-15T10:00:00+08:00', 'normal']]) {
    const c = await browser.newContext({ viewport: { width: 1280, height: 850 } });
    await c.addInitScript(ts => {
      const RealDate = Date;
      class MockDate extends RealDate { constructor(...a) { if (a.length === 0) super(ts); else super(...a); } static now() { return ts; } }
      window.Date = MockDate;
    }, new Date(iso).getTime());
    const pp = await c.newPage();
    await pp.goto(URL);
    await pp.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step');
    const st = await pp.evaluate(() => ({ m: document.querySelector('#annualReportView [data-mode].active').dataset.mode, w: !document.getElementById('anDateWarn').hidden }));
    assert.strictEqual(st.m, expMode, iso + ' 默认模式错误');
    assert.strictEqual(st.w, expMode === 'back', iso + ' 非窗口期提示错误');
    await c.close();
  }
  pass('10 非申报期（7–12月）自动切补报并提示、申报期（1–6月）默认按期');

  // 11. 灯箱 4x 高清与放大不拉虚
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step', { state: 'attached' });
  await page.click('#annualReportView [data-an-board="company"]');
  await page.evaluate(() => { document.getElementById('an-s3').open = true; document.querySelector('#an-s3 figure.tr-shot img').scrollIntoView({ block: 'center' }); });
  await page.click('#an-s3 figure.tr-shot img');
  await page.waitForSelector('#trLightbox:not([hidden])');
  await page.waitForFunction(() => document.getElementById('trLbHd').textContent === '高清原图', null, { timeout: 10000 });
  for (let i = 0; i < 20; i++) {
    const atMax = await page.evaluate(() => document.getElementById('trZoomIn').classList.contains('is-max'));
    if (atMax) break;
    await page.evaluate(() => document.getElementById('trZoomIn').click());
  }
  const lbCheck = await page.evaluate(() => {
    const im = document.getElementById('trLightboxImg');
    const r = im.getBoundingClientRect();
    return { nw: im.naturalWidth, needPx: r.width * window.devicePixelRatio, src: im.getAttribute('src'), badge: document.getElementById('trLbHd').textContent };
  });
  assert(lbCheck.src.includes('/hd/annual/') && lbCheck.nw > 4000, '04 灯箱未加载 4x 高清图: ' + lbCheck.src + ' nw=' + lbCheck.nw);
  assert(lbCheck.needPx <= lbCheck.nw * 1.05, '04 放大后拉伸原图: need=' + lbCheck.needPx + ' nw=' + lbCheck.nw);
  await page.keyboard.press('Escape');
  pass('11 灯箱加载 4x 高清图（nw=' + lbCheck.nw + '），放大到顶不拉伸');

  // 12. 多档宽度无溢出
  for (const w of [1920, 1440, 390, 320]) {
    await page.setViewportSize({ width: w, height: 850 });
    await page.waitForTimeout(80);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(ov === 0, w + 'px 横向溢出 ' + ov);
  }
  assert.strictEqual(errs.length, 0, '页面 JS 报错: ' + errs.join(' ; '));
  pass('12 1920/1440/390/320 四档宽度无横向溢出，全程 JS 0 报错');

  await browser.close();
  console.log('ALL ANNUAL V39 TESTS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
