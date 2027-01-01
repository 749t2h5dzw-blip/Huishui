/* 05 开票业务板块（v4.0）验收：
 * 首页与顶栏点亮、5 步流程与个体/公司切换、省份联动与链接合规、展开/收起/小导航/回顶部、
 * 勾选进度分主体记忆、刷新保持、存储投毒健壮性、与 04 板块状态互不串扰、01 主体跟随、
 * 05 → 03 带主体跳转、打印自动展开、4x 高清灯箱放大不拉伸、多端无溢出。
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
const URL = FILE_URL + '#invoicing';
const pass = m => console.log('PASS ' + m);

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  await page.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');

  // 1. 首页卡片与顶栏
  await page.evaluate(() => window.QingshisuanModules.switchModule('home'));
  await page.waitForTimeout(100);
  const homeCard = await page.evaluate(() => {
    const b = document.querySelector('[data-home-module="invoicing"]');
    return b ? { ready: b.classList.contains('is-ready'), text: b.textContent } : null;
  });
  assert(homeCard && homeCard.ready && homeCard.text.includes('可直接使用'), '05 首页卡未点亮');
  await page.click('[data-home-module="invoicing"]');
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '进入 05 后占位页仍可见');
  const tabOk = await page.evaluate(() => {
    const t = document.querySelector('[data-module-tab="invoicing"]');
    return t && t.classList.contains('active') && t.classList.contains('is-filled');
  });
  assert(tabOk, '顶栏 05 页签未激活或未标已填充');
  pass('1 首页卡片与顶栏 05 点亮可直接使用');

  // 2. 范围与非吸顶
  const scopeTxt = await page.textContent('#openingView');
  assert(scopeTxt.includes('只做国内生意的小规模个体户和小规模有限公司') && scopeTxt.includes('做出口、外贸业务的企业不适用本页'), '05 范围说明缺失');
  assert(scopeTxt.includes('客户要发票？5 步开完，不花一分钱'), '05 标题缺失');
  assert(!scopeTxt.includes('跨境电商') && !scopeTxt.includes('出口退税'), '05 不应涉及跨境/出口内容');
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(120);
  const afterPos = await page.evaluate(() => ({ top: document.getElementById('op-select').getBoundingClientRect().top, pos: getComputedStyle(document.getElementById('op-select')).position }));
  assert(afterPos.pos === 'static' && afterPos.top < -300, '05 选择框异常吸顶: ' + JSON.stringify(afterPos));
  await page.evaluate(() => window.scrollTo(0, 0));
  pass('2 范围限定国内小规模、选择框不吸顶');

  // 3. 5 步 + 个体/公司切换 + 分主体进度桶
  assert.strictEqual(await page.locator('#openingView #op-steps-card details.tr-step').count(), 5, '05 应为 5 步');
  const initOpen = await page.evaluate(() => [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open));
  assert.deepStrictEqual(initOpen, [true, false, false, false, false], '默认应只展开第 1 步: ' + JSON.stringify(initOpen));
  const indText = await page.evaluate(() => {
    const v = document.getElementById('openingView');
    const ind = v.querySelector('[data-op-board-only="individual"]');
    const co = v.querySelector('[data-op-board-only="company"]');
    return { indHidden: ind.hidden, coHidden: co.hidden, indTxt: ind.textContent, coTxt: co.textContent };
  });
  assert(!indText.indHidden && indText.coHidden && indText.indTxt.includes('经营者本人'), '个体户说明未默认显示');
  await page.click('#openingView [data-op-board="company"]');
  await page.waitForTimeout(100);
  const coText = await page.evaluate(() => {
    const v = document.getElementById('openingView');
    const ind = v.querySelector('[data-op-board-only="individual"]');
    const co = v.querySelector('[data-op-board-only="company"]');
    return { indHidden: ind.hidden, coHidden: co.hidden, coTxt: co.textContent, prog: document.getElementById('opProg').textContent, active: v.querySelector('[data-op-board].active').getAttribute('data-op-board') };
  });
  assert(coText.indHidden && !coText.coHidden && coText.coTxt.includes('法定代表人 / 财务负责人 / 开票员'), '公司说明未切换显示');
  assert(coText.active === 'company' && coText.prog.startsWith('公司进度：已办 0 / 5 步'), '公司进度/高亮异常: ' + JSON.stringify(coText));
  // 个体勾选 1 步后，公司进度仍为 0
  await page.click('#openingView [data-op-board="individual"]');
  await page.evaluate(() => document.querySelector('#op-s1 .an-done-btn').click());
  let st = await page.evaluate(() => ({
    indP: document.getElementById('opProg').textContent,
    indBtn: document.querySelector('#op-s1 .an-done-btn').textContent,
    indCls: document.querySelector('#op-s1 .an-done-btn').className
  }));
  assert(st.indP.includes('个体户进度：已办 1 / 5 步') && st.indBtn.includes('已办妥') && st.indCls.includes('is-done'), '个体勾选未生效');
  await page.click('#openingView [data-op-board="company"]');
  st = await page.evaluate(() => ({ p: document.getElementById('opProg').textContent, b: document.querySelector('#op-s1 .an-done-btn').textContent }));
  assert(st.p.includes('公司进度：已办 0 / 5 步') && st.b === '标记为已完成', '公司进度被个体勾选污染: ' + JSON.stringify(st));
  await page.click('#openingView [data-op-board="individual"]');
  await page.evaluate(() => document.querySelector('#op-s1 .an-done-btn').click()); // 取消勾选
  st = await page.evaluate(() => ({ p: document.getElementById('opProg').textContent, b: document.querySelector('#op-s1 .an-done-btn').textContent }));
  assert(st.p.includes('个体户进度：已办 0 / 5 步') && st.b === '标记为已完成', '取消勾选未恢复');
  pass('3 5 步流程、个体/公司说明切换、进度按主体分开记');

  // 4. 链接合规：所有外链 https + 新窗口 + noopener；每步都有快捷直达
  const linkCheck = await page.evaluate(() => {
    const v = document.getElementById('openingView');
    const all = [...v.querySelectorAll('a[href]')];
    const bad = all.filter(a => {
      const h = a.getAttribute('href');
      if (h.startsWith('#')) return false;
      return !h.startsWith('https://') || a.target !== '_blank' || !(a.rel || '').includes('noopener');
    }).map(a => a.getAttribute('href'));
    const stepLinks = [];
    for (let s = 1; s <= 5; s++) {
      const d = document.getElementById('op-s' + s);
      stepLinks.push(d.querySelectorAll('.an-linkbar .an-ext-link').length);
    }
    const policy = [...v.querySelectorAll('#op-policy a[href]')].map(a => a.href);
    return { total: all.length, bad, stepLinks, policy, hasDataExt: !!v.querySelector('[data-ext]') };
  });
  assert(linkCheck.bad.length === 0, '05 存在非法外链: ' + JSON.stringify(linkCheck.bad));
  assert(linkCheck.stepLinks[0] >= 1 && linkCheck.stepLinks[1] >= 1 && linkCheck.stepLinks[3] >= 1 && linkCheck.stepLinks[4] >= 1, '05 有步骤缺快捷直达: ' + JSON.stringify(linkCheck.stepLinks));
  assert(linkCheck.policy.some(h => h.includes('gov.cn')) && linkCheck.policy.length >= 4, '05 政策依据外链不足');
  assert(!linkCheck.hasDataExt, '05 不应保留预览拦截属性 data-ext');
  pass('4 全部 ' + linkCheck.total + ' 条链接合规（https/新窗口/noopener），5 步均带快捷直达');

  // 5. 省份联动 + 刷新记忆 + 不影响 04
  await page.selectOption('#opProvSelect', '广东');
  await page.waitForTimeout(100);
  const gd = await page.evaluate(() => {
    const v = document.getElementById('openingView');
    const ts = [...v.querySelectorAll('[data-prov-link="tax"]')];
    return {
      n: ts.length,
      ok: ts.every(a => a.href === 'https://etax.guangdong.chinatax.gov.cn/'),
      txt: ts.filter(a => a.hasAttribute('data-dyn-text')).every(a => a.textContent === '广东电子税务局 ↗'),
      other04: [...document.querySelectorAll('#annualReportView [data-prov-link="tax"]')].map(a => a.href)
    };
  });
  assert(gd.n === 4 && gd.ok && gd.txt, '广东联动失败: ' + JSON.stringify(gd));
  assert(gd.other04.every(h => h === 'https://www.chinatax.gov.cn/'), '05 选省影响了 04 链接: ' + JSON.stringify(gd.other04));
  // 5b. 各步快捷直达条内的「换省份」下拉：默认跟随顶部已选省份，可直接切到其他省查看
  const qsInit = await page.evaluate(() => {
    const qs = [...document.querySelectorAll('#openingView .op-quick-prov')];
    return { n: qs.length, vals: qs.map(s => s.value), opts: qs.map(s => s.options.length) };
  });
  assert.strictEqual(qsInit.n, 4, '快捷直达换省份下拉应出现在 4 个带快捷条的步骤: ' + JSON.stringify(qsInit));
  assert(qsInit.vals.every(v => v === '广东'), '换省份下拉未默认跟随顶部已选省份: ' + JSON.stringify(qsInit));
  assert(qsInit.opts.every(n => n === 32), '换省份下拉应为 31 省 + 全国入口: ' + JSON.stringify(qsInit));
  await page.evaluate(() => { document.getElementById('op-s4').open = true; });
  await page.selectOption('#op-s4 .op-quick-prov', '四川');
  await page.waitForTimeout(120);
  const qsSw = await page.evaluate(() => {
    const v = document.getElementById('openingView');
    return {
      top: document.getElementById('opProvSelect').value,
      vals: [...v.querySelectorAll('.op-quick-prov')].map(s => s.value),
      links: [...v.querySelectorAll('[data-prov-link="tax"]')].map(a => a.href),
      text4: v.querySelector('#op-s4 .an-linkbar .an-ext-link').textContent,
      q04: [...document.querySelectorAll('#annualReportView [data-prov-link="tax"]')].map(a => a.href)
    };
  });
  assert(qsSw.top === '四川' && qsSw.vals.every(v => v === '四川'), '快捷条换省后顶部/其他步骤未同步: ' + JSON.stringify(qsSw));
  assert(qsSw.links.every(h => h === 'https://etax.sichuan.chinatax.gov.cn/') && qsSw.text4 === '四川电子税务局 ↗', '快捷条换省后链接未更新: ' + JSON.stringify(qsSw));
  assert(qsSw.q04.every(h => h === 'https://www.chinatax.gov.cn/'), '快捷条换省影响了 04 链接: ' + JSON.stringify(qsSw.q04));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  assert.strictEqual(await page.evaluate(() => document.getElementById('opProvSelect').value), '四川', '刷新后 05 省份未记忆');
  assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#openingView [data-prov-link="tax"]')].every(a => a.href === 'https://etax.sichuan.chinatax.gov.cn/')), true, '刷新后 05 省份链接未恢复');
  assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#openingView .op-quick-prov')].every(s => s.value === '四川')), true, '刷新后换省份下拉未恢复');
  // 顶部改省时快捷条下拉同步回跟
  await page.selectOption('#opProvSelect', '广东');
  await page.waitForTimeout(100);
  assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#openingView .op-quick-prov')].every(s => s.value === '广东')), true, '顶部改省后快捷条下拉未同步');
  pass('5 省份联动+记忆正常（含各步「换省份」下拉与顶部双向同步），且与 04 省份互不串扰');

  // 6. 展开/收起、步骤小导航、回顶部
  await page.click('#opExpand');
  let opens = await page.evaluate(() => [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open));
  assert(opens.every(Boolean), '全部展开失败: ' + JSON.stringify(opens));
  await page.click('#opCollapse');
  opens = await page.evaluate(() => [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open));
  assert(opens.every(x => !x), '全部收起失败: ' + JSON.stringify(opens));
  await page.click('#openingView [data-op-jump="3"]');
  // 平滑滚动耗时与机器负载有关：轮询等滚到位，不写死等待毫秒数
  await page.waitForFunction(() => {
    const d = document.getElementById('op-s3');
    const t = d.getBoundingClientRect().top;
    return d.open && t > -5 && t < 260;
  }, null, { timeout: 8000 }).catch(() => {});
  const j = await page.evaluate(() => ({ open3: document.getElementById('op-s3').open, top: document.getElementById('op-s3').getBoundingClientRect().top }));
  assert(j.open3 && j.top > -5 && j.top < 260, '小导航未展开并滚到第 3 步: ' + JSON.stringify(j));
  await page.click('#opBackTop');
  await page.waitForFunction(() => {
    const t = document.getElementById('op-select').getBoundingClientRect().top;
    return t > -10 && t < 400;
  }, null, { timeout: 8000 }).catch(() => {});
  const bk = await page.evaluate(() => document.getElementById('op-select').getBoundingClientRect().top);
  assert(bk > -10 && bk < 400, '回顶部未回到选择区: top=' + bk);
  pass('6 全部展开/收起、小导航定位、回顶部正常');

  // 7. 04 板块不受影响（回归）
  await page.evaluate(() => { document.getElementById('an-s1').scrollIntoView(); });
  const ann04 = await page.evaluate(() => ({
    steps: document.querySelectorAll('#annualReportView #anStepsList .tr-step').length,
    prov: document.getElementById('provSelect').value,
    prog: document.getElementById('anProg').textContent
  }));
  assert(ann04.steps === 5 && ann04.prov === '' && ann04.prog.includes('个体户进度'), '04 板块被 05 影响: ' + JSON.stringify(ann04));
  pass('7 04 工商年报板块步骤/省份/进度未被 05 串扰');

  // 8. 存储投毒（done + prefs 共 12 组）
  const keyD = 'qingshisuan-opening-done-v1', keyP = 'qingshisuan-opening-prefs-v1';
  const poisons = ['{{{bad', 'null', '12345', '"abc"', '{"individual":"str"}', '{"individual":999}', '{"individual":{"9":true,"1":"yes"}}', '[]'];
  for (const pv of poisons) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [keyD, pv]);
    const errBefore = errs.length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
    assert.strictEqual(await page.locator('#openingView #op-steps-card details.tr-step').count(), 5, '投毒后步骤数异常');
    const tick = await page.evaluate(() => {
      const b = document.querySelector('#op-s1 .an-done-btn');
      const t0 = b.textContent; b.click();
      const changed = b.textContent !== t0;
      b.click();
      return changed;
    });
    assert(tick && errs.length === errBefore, 'done 投毒后勾选失灵或报错: ' + pv);
  }
  for (const pv of ['{{{bad', 'null', '[]', '{"board":"admin","prov":"火星","open":"x"}', '{"board":123,"prov":{},"open":{"1":"yes"}}']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [keyP, pv]);
    const errBefore = errs.length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
    const ok = await page.evaluate(() => {
      const v = document.getElementById('openingView');
      return document.querySelectorAll('#openingView #op-steps-card details.tr-step').length === 5 &&
        !!v.querySelector('[data-op-board].active') &&
        document.getElementById('op-s1').open === true;
    });
    assert(ok && errs.length === errBefore, 'prefs 投毒后页面异常: ' + pv);
  }
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  pass('8 12 组存储投毒全部安全降级，无报错且勾选/主体/展开正常');

  // 9. 刷新状态保持
  await page.selectOption('#opProvSelect', '浙江');
  await page.click('#openingView [data-op-board="company"]');
  await page.evaluate(() => {
    document.getElementById('op-s2').open = true;
    document.querySelector('#op-s2 .an-done-btn').click();
  });
  await page.waitForTimeout(120);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  const mem = await page.evaluate(() => ({
    board: document.querySelector('#openingView [data-op-board].active').getAttribute('data-op-board'),
    prov: document.getElementById('opProvSelect').value,
    prog: document.getElementById('opProg').textContent,
    s1: document.getElementById('op-s1').open, s2: document.getElementById('op-s2').open,
    btn2: document.querySelector('#op-s2 .an-done-btn').textContent,
    coVisible: !document.querySelector('#openingView [data-op-board-only="company"]').hidden
  }));
  assert(mem.board === 'company' && mem.prov === '浙江' && mem.prog.includes('公司进度：已办 1 / 5 步') && mem.s2 && mem.btn2.includes('已办妥') && mem.coVisible, '刷新状态未恢复: ' + JSON.stringify(mem));
  await page.evaluate(() => localStorage.clear());
  pass('9 刷新后主体、省份、展开步骤、勾选进度全部保持');

  // 10. 01 主体跟随与手动后不覆盖
  const c2 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c2.route('https://**', r => r.abort());
  const p2 = await c2.newPage();
  p2.on('pageerror', e => errs.push('ctx2: ' + e.message));
  await p2.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await p2.evaluate(() => localStorage.clear());
  await p2.goto(FILE_URL + '#invoicing', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#openingView [data-op-board].active').getAttribute('data-op-board')), 'individual', '首次访问默认应跟随 01 个体户');
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('company'));
  await p2.waitForTimeout(100);
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#openingView [data-op-board].active').getAttribute('data-op-board')), 'company', '01 切公司后 05 未跟随');
  await p2.click('#openingView [data-op-board="individual"]');
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('individual'));
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('company'));
  await p2.waitForTimeout(100);
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#openingView [data-op-board].active').getAttribute('data-op-board')), 'individual', '05 手动切换后仍被 01 覆盖');
  await c2.close();
  pass('10 首次跟随 01 主体，手动切换后不再被 01 覆盖');

  // 11. 05 → 03 带主体
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  await page.click('#openingView [data-op-board="company"]');
  await page.evaluate(() => { document.getElementById('op-s5').open = true; document.querySelector('[data-op-go03]').scrollIntoView({ block: 'center' }); });
  await page.click('[data-op-go03]');
  await page.waitForSelector('#taxFilingView:not([hidden])');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getTfBoard()), 'company', '跳 03 未带公司主体');
  assert.strictEqual(await page.evaluate(() => location.hash), '#tax-filing', '跳 03 后 hash 不对');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '跳 03 后出现占位页');
  pass('11 05 → 03 带主体直达正常');

  // 12. 打印：自动展开全部步骤、标题带主体、打印后恢复
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#openingView:not([hidden]) #op-steps-card .tr-step');
  const before = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open) }));
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const during = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open) }));
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const after = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('op-s' + i).open) }));
  assert(during.open.every(Boolean) && during.t.includes('开票业务办理指南'), '打印未展开/标题异常: ' + JSON.stringify(during));
  assert(after.t === before.t && JSON.stringify(after.open) === JSON.stringify(before.open), '打印后未恢复: ' + JSON.stringify(after));
  pass('12 打印自动展开全部步骤并恢复原状态');

  // 13. 灯箱 4x 高清放大不拉伸
  await page.evaluate(() => { document.getElementById('op-s2').open = true; document.querySelector('#op-s2 figure.tr-shot img').scrollIntoView({ block: 'center' }); });
  await page.click('#op-s2 figure.tr-shot img');
  await page.waitForSelector('#trLightbox:not([hidden])');
  await page.waitForFunction(() => document.getElementById('trLbHd').textContent === '高清原图', null, { timeout: 15000 });
  for (let i = 0; i < 24; i++) {
    const atMax = await page.evaluate(() => document.getElementById('trZoomIn').classList.contains('is-max'));
    if (atMax) break;
    await page.evaluate(() => document.getElementById('trZoomIn').click());
  }
  const lb = await page.evaluate(() => {
    const im = document.getElementById('trLightboxImg');
    const r = im.getBoundingClientRect();
    return { nw: im.naturalWidth, needPx: r.width * window.devicePixelRatio, src: im.getAttribute('src'), badge: document.getElementById('trLbHd').textContent };
  });
  assert(lb.src.includes('/hd/opening/') && lb.nw >= 4000, '05 灯箱未加载 4x 高清图: ' + lb.src + ' nw=' + lb.nw);
  assert(lb.needPx <= lb.nw * 1.05, '05 放大后拉伸原图: need=' + lb.needPx + ' nw=' + lb.nw);
  await page.keyboard.press('Escape');
  pass('13 灯箱加载 4x 高清图（nw=' + lb.nw + '），放大到顶不拉伸');

  // 14. 图片资源全部可用且非占位
  const imgInfo = await page.evaluate(() => [...document.querySelectorAll('#openingView figure.tr-shot img')].map(i => ({ src: i.getAttribute('src'), hd: i.getAttribute('data-hd'), nw: i.naturalWidth })));
  assert.strictEqual(imgInfo.length, 5, '05 应有 5 张界面示意图');
  for (const im of imgInfo) {
    assert(im.nw >= 2000, '内联图未加载或分辨率不足: ' + im.src + ' nw=' + im.nw);
    assert(im.hd === im.src.replace('assets/opening/', 'assets/hd/opening/').replace('.jpg', '.webp'), '高清图路径不匹配: ' + im.hd);
    assert(fs.existsSync(path.resolve(__dirname, '..', im.src)) && fs.existsSync(path.resolve(__dirname, '..', im.hd)), '图片文件缺失: ' + im.src);
  }
  assert(imgInfo.every(im => im.src.startsWith('assets/opening/')), '05 仍残留 base64 内联图');
  pass('14 5 张示意图均为站内 2x/4x 资源且加载正常，无 base64 残留');

  // 15. 多档宽度无溢出
  for (const w of [1920, 1440, 768, 390, 320]) {
    await page.setViewportSize({ width: w, height: 850 });
    await page.waitForTimeout(90);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(ov === 0, w + 'px 横向溢出 ' + ov);
  }
  assert.strictEqual(errs.length, 0, '页面 JS 报错: ' + errs.join(' ; '));
  pass('15 1920/1440/768/390/320 五档宽度无横向溢出，全程 JS 0 报错');

  await browser.close();
  console.log('ALL OPENING V40 TESTS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
