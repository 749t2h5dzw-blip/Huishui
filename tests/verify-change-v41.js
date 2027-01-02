/* 06 执照信息变更板块（v4.1）验收：
 * 首页与顶栏点亮、5 步流程与主体切换、未选引导 / 多选合并 / 取消回退、合并去重材料清单、
 * 链接与参考模板合规、省份联动、展开/收起/小导航/回顶部、进度分主体记忆、刷新保持、
 * 存储投毒健壮性、与 04/05 互不串扰、01 主体跟随、06 → 03 带主体跳转、打印自动展开、
 * 4x 高清灯箱放大不拉伸、多端无溢出。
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
const URL = FILE_URL + '#biz-change';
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
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');

  // 1. 首页卡片与顶栏
  await page.evaluate(() => window.QingshisuanModules.switchModule('home'));
  await page.waitForTimeout(100);
  const homeCard = await page.evaluate(() => {
    const b = document.querySelector('[data-home-module="biz-change"]');
    return b ? { ready: b.classList.contains('is-ready'), text: b.textContent } : null;
  });
  assert(homeCard && homeCard.ready && homeCard.text.includes('可直接使用'), '06 首页卡未点亮');
  await page.click('[data-home-module="biz-change"]');
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '进入 06 后占位页仍可见');
  const tabOk = await page.evaluate(() => {
    const t = document.querySelector('[data-module-tab="biz-change"]');
    return t && t.classList.contains('active') && t.classList.contains('is-filled');
  });
  assert(tabOk, '顶栏 06 页签未激活或未标已填充');
  pass('1 首页卡片与顶栏 06 点亮可直接使用');

  // 2. 范围与非吸顶
  const scopeTxt = await page.textContent('#changeView');
  assert(scopeTxt.includes('只做国内生意的小规模个体户和小规模有限公司') && scopeTxt.includes('做出口、外贸业务的企业不适用本页'), '06 范围说明缺失');
  assert(scopeTxt.includes('执照信息变更，5 步改好'), '06 标题缺失');
  assert(!scopeTxt.includes('跨境电商') && !scopeTxt.includes('出口退税'), '06 不应涉及跨境/出口内容');
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.waitForTimeout(120);
  const afterPos = await page.evaluate(() => ({ top: document.getElementById('ch-select').getBoundingClientRect().top, pos: getComputedStyle(document.getElementById('ch-select')).position }));
  assert(afterPos.pos === 'static' && afterPos.top < -300, '06 选择框异常吸顶: ' + JSON.stringify(afterPos));
  await page.evaluate(() => window.scrollTo(0, 0));
  pass('2 范围限定国内小规模、选择框不吸顶');

  // 3. 5 步 + 主体切换 + 未选引导 / 多选合并 / 取消回退 + 进度分主体
  assert.strictEqual(await page.locator('#changeView #ch-steps-card details.tr-step').count(), 5, '06 应为 5 步');
  let st = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    return {
      initOpen: [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open),
      active: [...v.querySelectorAll('[data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
      shown: [...v.querySelectorAll('[data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
      chips: [...v.querySelectorAll('[data-ch-item-btn]')].filter(b => !b.hidden).map(b => b.getAttribute('data-ch-item-btn')),
      noAll: v.querySelectorAll('[data-ch-item-btn="all"]').length === 0 && v.querySelectorAll('[data-ch-item="all"]').length === 0,
      summary: document.getElementById('chPickSummary').textContent,
      nextHidden: document.getElementById('chS1Next').hidden,
      guided: [...v.querySelectorAll('[data-ch-item="none"] [data-ch-add-item]')].filter(b => !b.hidden).map(b => b.getAttribute('data-ch-add-item')),
      indHintText: (v.querySelector('.an-item-hint[data-ch-board-only="individual"]') || { textContent: '' }).textContent,
      indHintHidden: (v.querySelector('.an-item-hint[data-ch-board-only="individual"]') || {}).hidden

    };
  });
  assert.deepStrictEqual(st.initOpen, [true, false, false, false, false], '默认应只展开第 1 步: ' + JSON.stringify(st.initOpen));
  assert(st.noAll, '06 不应再有「全部事项」选项 / 内容块');
  assert.deepStrictEqual(st.chips, ['name', 'addr', 'scope', 'person'], '个体户默认事项按钮不对: ' + JSON.stringify(st.chips));
  assert(st.active.length === 0 && st.shown.join() === 'none,none', '默认应为未选引导态: ' + JSON.stringify(st));
  assert(st.guided.join() === 'name,addr,scope,person', '未选引导按钮不对: ' + JSON.stringify(st.guided));
  assert(st.summary.includes('还没选事项') && st.nextHidden === true, '默认摘要 / 下一步按钮状态不对: ' + JSON.stringify(st));
  assert(st.indHintHidden !== true && st.indHintText.includes('个体户没有股东和注册资本'), '个体户提示未默认显示: ' + JSON.stringify({ h: st.indHintHidden, t: st.indHintText.slice(0, 20) }));

  // 未选引导里点 名称 + 地址 → 多选合并
  await page.evaluate(() => {
    const v = document.getElementById('changeView');
    v.querySelector('[data-ch-item="none"] [data-ch-add-item="name"]').click();
    document.getElementById('chInlineAdd').querySelector('[data-ch-add-item="addr"]').click();
  });
  await page.waitForTimeout(80);
  st = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    document.getElementById('ch-s1').open = true; document.getElementById('ch-s2').open = true;
    return {
      active: [...v.querySelectorAll('[data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
      shown: [...v.querySelectorAll('[data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
      summary: document.getElementById('chPickSummary').textContent,
      go: document.getElementById('chPickGo').textContent,
      next: document.getElementById('chS1Next').textContent,
      inline: [...document.querySelectorAll('#chInlineAdd [data-ch-add-item]')].map(b => b.getAttribute('data-ch-add-item')),
      head: document.getElementById('chMultiHead').textContent,
      items: [...document.querySelectorAll('#chMultiItems .an-multi-item')].length,
      rows: [...document.querySelectorAll('#chMultiMats tr')].map(tr => tr.children[0].innerText.trim()),
      tip: document.getElementById('chMultiTip').textContent,
      warns: document.getElementById('chMultiWarns').textContent,
      tips: [...v.querySelectorAll('[data-ch-item-tip]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item-tip'))
    };
  });
  assert.deepStrictEqual(st.active, ['name', 'addr'], '多选激活态不对: ' + JSON.stringify(st.active));
  assert(st.shown.join() === 'multi,multi', '多项应显示合并块: ' + JSON.stringify(st.shown));
  assert(st.summary.includes('已选 2 项：改名称 + 改地址') && st.go === '看这 2 项的流程 ↓', '摘要 / 主按钮文案不对: ' + JSON.stringify(st));
  assert(st.next === '下一步：看这 2 项的备材料 ↓', '下一步按钮文案不对: ' + st.next);
  assert(st.inline.join() === 'scope,person', '已选后「还想加」候选不对: ' + JSON.stringify(st.inline));
  assert(st.head.includes('你要同时改 2 项：改名称 + 改地址') && st.items === 2, '多选第 1 步要点不对: ' + st.head);
  assert(st.rows.length === 4 && st.rows[1].includes('申请书') && st.rows[2].includes('新名称') && st.rows[3].includes('新地址使用证明'), '个体户两项材料清单不对: ' + JSON.stringify(st.rows));
  assert(st.tip.includes('一次申请、一套材料') && st.warns.includes('改名称') && st.warns.includes('改地址'), '合并提示 / 特别注意缺失');
  assert(st.tips.filter(x => x === 'name').length === 2 && st.tips.filter(x => x === 'addr').length === 2, '第 3/5 步多项提醒不对: ' + JSON.stringify(st.tips));

  // 从「还想再加」加改经营范围 → 3 项；切公司 → 6 个按钮；再加换股东/改注册资本 → 决议章程只出现一次
  await page.evaluate(() => document.querySelector('#chInlineAdd [data-ch-add-item="scope"]').click());
  await page.waitForTimeout(60);
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll('#chMultiItems .an-multi-item').length), 3, '加第 3 项失败');
  await page.click('#changeView [data-ch-board="company"]');
  await page.waitForTimeout(100);
  let co = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    return {
      chips: [...v.querySelectorAll('[data-ch-item-btn]')].filter(b => !b.hidden).map(b => b.getAttribute('data-ch-item-btn')),
      active: [...v.querySelectorAll('[data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
      coHintHidden: (v.querySelector('.an-item-hint[data-ch-board-only="individual"]') || {}).hidden,
      prog: document.getElementById('chProg').textContent
    };
  });
  assert.deepStrictEqual(co.chips, ['name', 'addr', 'scope', 'person', 'shareholder', 'capital'], '公司事项按钮不对: ' + JSON.stringify(co.chips));
  assert.deepStrictEqual(co.active, ['name', 'addr', 'scope'], '切公司后已选项应保留: ' + JSON.stringify(co.active));
  assert(co.coHintHidden === true && co.prog.startsWith('公司进度：已办 0 / 5 步'), '公司内容 / 进度异常: ' + JSON.stringify(co));
  await page.evaluate(() => { document.querySelector('#changeView [data-ch-item-btn="shareholder"]').click(); document.querySelector('#changeView [data-ch-item-btn="capital"]').click(); });
  await page.waitForTimeout(100);
  const rows5 = await page.evaluate(() => [...document.querySelectorAll('#chMultiMats tr')].slice(1).map(tr => ({ m: tr.children[0].innerText.trim(), d: tr.children[1].innerText })));
  assert.strictEqual(rows5.length, 8, '公司 5 项应合并成 8 行材料: ' + JSON.stringify(rows5.map(r => r.m)));
  assert.strictEqual(rows5.filter(r => r.m.includes('股东会决议') ).length, 1, '决议+章程修正案应只出现一次');
  assert.strictEqual(rows5.filter(r => r.m.includes('股东名册')).length, 1, '股东名册应只出现一次');
  assert(rows5[1].m.includes('股东会决议 + 章程修正案') && rows5[1].d.includes('可写在同一份里'), '合并决议说明缺失');
  assert(rows5.some(r => r.m.includes('申请书') && r.d.includes('全部 5 项')), '申请书合并行未覆盖全部 5 项');
  assert(rows5.some(r => r.m.includes('增资 / 减资材料')) && rows5.some(r => r.m.includes('新股东身份证明')) && rows5.some(r => r.m.includes('新名称')), '公司各项材料行缺失');

  // 切回个体户：自动剔除公司专属已选项
  await page.click('#changeView [data-ch-board="individual"]');
  await page.waitForTimeout(100);
  st = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    return {
      active: [...v.querySelectorAll('[data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
      hiddenCo: [...v.querySelectorAll('[data-ch-item-btn]')].filter(b => b.hidden).map(b => b.getAttribute('data-ch-item-btn')),
      shown: [...v.querySelectorAll('[data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
      summary: document.getElementById('chPickSummary').textContent
    };
  });
  assert.deepStrictEqual(st.active, ['name', 'addr', 'scope'], '切回个体户应剔除股东 / 注册资本: ' + JSON.stringify(st.active));
  assert(st.hiddenCo.join() === 'shareholder,capital', '个体户应隐藏公司专属按钮');
  assert(st.shown.join() === 'multi,multi' && st.summary.startsWith('已选 3 项'), '切回个体户后视图异常: ' + JSON.stringify(st));

  // 逐个取消 → 单项 → 未选
  await page.evaluate(() => {
    const v = document.getElementById('changeView');
    v.querySelector('[data-ch-item-btn="name"]').click();
    v.querySelector('[data-ch-item-btn="addr"]').click();
  });
  await page.waitForTimeout(80);
  st = await page.evaluate(() => ({
    active: [...document.querySelectorAll('#changeView [data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
    shown: [...document.querySelectorAll('#changeView [data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
    shownId: [...document.querySelectorAll('#changeView [data-ch-item-ch-item], #changeView [data-ch-item]')].filter(e => !e.hidden).length,
    next: document.getElementById('chS1Next').textContent,
    head: document.getElementById('chMultiHead').textContent
  }));
  assert(st.active.join() === 'scope' && st.shown.join() === 'scope,scope', '取消到单项失败: ' + JSON.stringify(st));
  assert(st.next === '下一步：看这项的备材料 ↓' && st.head === '', '单项按钮 / 合并块未复位: ' + JSON.stringify(st));
  await page.evaluate(() => document.querySelector('#changeView [data-ch-item-btn="scope"]').click());
  await page.waitForTimeout(80);
  st = await page.evaluate(() => ({
    active: [...document.querySelectorAll('#changeView [data-ch-item-btn].active')].length,
    shown: [...document.querySelectorAll('#changeView [data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
    nextHidden: document.getElementById('chS1Next').hidden,
    summary: document.getElementById('chPickSummary').textContent
  }));
  assert(st.active === 0 && st.shown.join() === 'none,none' && st.nextHidden && st.summary.includes('还没选事项'), '取消全部应回未选引导: ' + JSON.stringify(st));

  // 进度按主体分桶
  await page.evaluate(() => document.querySelector('#ch-s1 .an-done-btn').click());
  assert.strictEqual(await page.textContent('#chProg'), '个体户进度：已办 1 / 5 步');
  await page.click('#changeView [data-ch-board="company"]');
  await page.waitForTimeout(80);
  assert.strictEqual(await page.textContent('#chProg'), '公司进度：已办 0 / 5 步', '公司进度被个体勾选污染');
  await page.click('#changeView [data-ch-board="individual"]');
  await page.waitForTimeout(80);
  await page.evaluate(() => document.querySelector('#ch-s1 .an-done-btn').click());
  assert.strictEqual(await page.textContent('#chProg'), '个体户进度：已办 0 / 5 步', '取消勾选未恢复');
  pass('3 5 步流程、未选引导 / 多选合并 / 取消回退、合并去重材料清单、进度分主体记忆均正常');

  // 4. 链接合规
  const linkCheck = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    const all = [...v.querySelectorAll('a[href]')];
    const forms = all.filter(a => a.classList.contains('an-form-dl'));
    const bad = all.filter(a => {
      const h = a.getAttribute('href');
      if (a.classList.contains('an-form-dl')) return !a.hasAttribute('download') || !h.startsWith('assets/change/forms/') || !h.endsWith('.docx');
      if (h.startsWith('#')) return !document.getElementById(h.slice(1));
      return !h.startsWith('https://') || a.target !== '_blank' || !(a.rel || '').includes('noopener');
    }).map(a => a.getAttribute('href'));
    const policy = [...v.querySelectorAll('#ch-policy a[href]')].map(a => a.href);
    const jumps = [...v.querySelectorAll('[data-ch-jump]')].map(a => a.getAttribute('data-ch-jump'));
    return { total: all.length, bad, forms: forms.length, policy, jumps, hasDataExt: !!v.querySelector('[data-ext]'), placeholder: v.innerHTML.includes('__') };
  });
  assert(linkCheck.bad.length === 0, '06 存在非法链接: ' + JSON.stringify(linkCheck.bad));
  assert.strictEqual(linkCheck.forms, 3, '06 应有 3 份参考模板下载');
  assert(linkCheck.policy.length >= 4 && linkCheck.policy.some(h => h.includes('gov.cn')), '06 政策依据外链不足: ' + JSON.stringify(linkCheck.policy));
  assert(linkCheck.jumps.length === 6 && !linkCheck.hasDataExt && !linkCheck.placeholder, '06 跳转锚点 / 预览属性异常: ' + JSON.stringify(linkCheck));
  pass('4 全部 ' + linkCheck.total + ' 条链接合规（外链 https/新窗口/noopener、3 份模板 docx、' + linkCheck.policy.length + ' 条政策原文）');

  // 5. 省份联动 + 刷新记忆 + 不影响 04/05
  await page.selectOption('#chProvSelect', '广东');
  await page.waitForTimeout(100);
  const gd = await page.evaluate(() => {
    const v = document.getElementById('changeView');
    const ts = [...v.querySelectorAll('[data-prov-link="tax"]')];
    return {
      n: ts.length,
      ok: ts.every(a => a.href === 'https://etax.guangdong.chinatax.gov.cn/'),
      txt: ts.filter(a => a.hasAttribute('data-dyn-text')).every(a => a.textContent === '广东电子税务局 ↗'),
      other04: [...document.querySelectorAll('#annualReportView [data-prov-link="tax"]')].map(a => a.href),
      other05: [...document.querySelectorAll('#openingView [data-prov-link="tax"]')].map(a => a.href)
    };
  });
  assert(gd.n === 3 && gd.ok && gd.txt, '广东联动失败: ' + JSON.stringify(gd));
  assert(gd.other04.every(h => h === 'https://www.chinatax.gov.cn/'), '06 选省影响了 04 链接: ' + JSON.stringify(gd.other04));
  assert(gd.other05.every(h => h === 'https://www.chinatax.gov.cn/'), '06 选省影响了 05 链接: ' + JSON.stringify(gd.other05));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  assert.strictEqual(await page.evaluate(() => document.getElementById('chProvSelect').value), '广东', '刷新后 06 省份未记忆');
  assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#changeView [data-prov-link="tax"]')].every(a => a.href === 'https://etax.guangdong.chinatax.gov.cn/')), true, '刷新后 06 省份链接未恢复');
  pass('5 省份联动+刷新记忆正常，且与 04 / 05 省份互不串扰');

  // 6. 展开/收起、小导航、回顶部
  await page.click('#chExpand');
  let opens = await page.evaluate(() => [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open));
  assert(opens.every(Boolean), '全部展开失败: ' + JSON.stringify(opens));
  await page.click('#chCollapse');
  opens = await page.evaluate(() => [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open));
  assert(opens.every(x => !x), '全部收起失败: ' + JSON.stringify(opens));
  await page.click('#changeView [data-ch-jump="3"]');
  await page.waitForFunction(() => {
    const d = document.getElementById('ch-s3');
    const t = d.getBoundingClientRect().top;
    return d.open && t > -5 && t < 260;
  }, null, { timeout: 15000 }).catch(() => {});
  const j = await page.evaluate(() => ({ open3: document.getElementById('ch-s3').open, top: document.getElementById('ch-s3').getBoundingClientRect().top }));
  assert(j.open3 && j.top > -5 && j.top < 260, '小导航未展开并滚到第 3 步: ' + JSON.stringify(j));
  await page.evaluate(() => document.getElementById('chBackTop').scrollIntoView({ block: 'center' }));
  await page.click('#chBackTop');
  await page.waitForFunction(() => {
    const t = document.getElementById('ch-select').getBoundingClientRect().top;
    return t > -10 && t < 400;
  }, null, { timeout: 8000 }).catch(() => {});
  const bk = await page.evaluate(() => document.getElementById('ch-select').getBoundingClientRect().top);
  assert(bk > -10 && bk < 400, '回顶部未回到选择区: top=' + bk);
  pass('6 全部展开/收起、小导航定位、回顶部正常');

  // 7. 04 / 05 不受影响（回归）
  const other = await page.evaluate(() => ({
    aSteps: document.querySelectorAll('#annualReportView #anStepsList .tr-step').length,
    aProv: document.getElementById('provSelect').value,
    aProg: document.getElementById('anProg').textContent,
    oSteps: document.querySelectorAll('#openingView #op-steps-card details.tr-step').length,
    oProv: document.getElementById('opProvSelect').value,
    oProg: document.getElementById('opProg').textContent
  }));
  assert(other.aSteps === 5 && other.aProv === '' && other.aProg.includes('个体户进度'), '04 板块被 06 影响: ' + JSON.stringify(other));
  assert(other.oSteps === 5 && other.oProv === '' && other.oProg.includes('个体户进度'), '05 板块被 06 影响: ' + JSON.stringify(other));
  pass('7 04 工商年报与 05 开票业务的步骤/省份/进度未被 06 串扰');

  // 8. 存储投毒
  const keyD = 'qingshisuan-change-done-v1', keyP = 'qingshisuan-change-prefs-v1';
  for (const pv of ['{{{bad', 'null', '12345', '"abc"', '{"individual":"str"}', '{"individual":999}', '{"individual":{"9":true,"1":"yes"}}', '[]']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [keyD, pv]);
    const errBefore = errs.length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
    assert.strictEqual(await page.locator('#changeView #ch-steps-card details.tr-step').count(), 5, '投毒后步骤数异常');
    const tick = await page.evaluate(() => {
      const b = document.querySelector('#ch-s1 .an-done-btn');
      const t0 = b.textContent; b.click();
      const changed = b.textContent !== t0;
      b.click();
      return changed;
    });
    assert(tick && errs.length === errBefore, 'done 投毒后勾选失灵或报错: ' + pv);
  }
  for (const pv of ['{{{bad', 'null', '[]', '{"board":"admin","prov":"火星","open":"x","items":"name"}', '{"board":123,"prov":{},"open":{"1":"yes"},"items":{"x":1}}', '{"board":"individual","items":["shareholder","capital"]}', '{"board":"company","items":["name","nope","name","capital"]}']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [keyP, pv]);
    const errBefore = errs.length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
    const ok = await page.evaluate(() => {
      const v = document.getElementById('changeView');
      const txt = v.innerText;
      return {
        steps: document.querySelectorAll('#changeView #ch-steps-card details.tr-step').length === 5,
        boardOk: !!v.querySelector('[data-ch-board].active'),
        s1: document.getElementById('ch-s1').open === true,
        badTxt: txt.includes('NaN') || txt.includes('undefined') || txt.includes('[object Object]'),
        active: [...v.querySelectorAll('[data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
        shown: [...v.querySelectorAll('[data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item'))
      };
    });
    assert(ok.steps && ok.boardOk && ok.s1 && !ok.badTxt && errs.length === errBefore, 'prefs 投毒后页面异常: ' + pv + ' => ' + JSON.stringify(ok));
    if (pv.includes('"shareholder","capital"')) {
      assert(ok.active.length === 0 && ok.shown.join() === 'none,none', '个体户非法已选项未剔除: ' + JSON.stringify(ok));
    }
    if (pv.includes('"nope"')) {
      assert(ok.active.join() === 'name,capital' && ok.shown.join() === 'multi,multi', '公司事项白名单/去重失效: ' + JSON.stringify(ok));
    }
  }
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  pass('8 15 组存储投毒（含非法事项数组）全部安全降级，白名单 / 去重 / 主体过滤生效');

  // 9. 刷新状态保持
  await page.selectOption('#chProvSelect', '浙江');
  await page.click('#changeView [data-ch-board="company"]');
  await page.evaluate(() => {
    ['name', 'addr', 'shareholder'].forEach(k => document.querySelector('#changeView [data-ch-item-btn="' + k + '"]').click());
    document.getElementById('ch-s2').open = true;
    document.querySelector('#ch-s2 .an-done-btn').click();
  });
  await page.waitForTimeout(120);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  const mem = await page.evaluate(() => ({
    board: document.querySelector('#changeView [data-ch-board].active').getAttribute('data-ch-board'),
    prov: document.getElementById('chProvSelect').value,
    prog: document.getElementById('chProg').textContent,
    active: [...document.querySelectorAll('#changeView [data-ch-item-btn].active')].map(b => b.getAttribute('data-ch-item-btn')),
    shown: [...document.querySelectorAll('#changeView [data-ch-item]')].filter(e => !e.hidden).map(e => e.getAttribute('data-ch-item')),
    s1: document.getElementById('ch-s1').open, s2: document.getElementById('ch-s2').open,
    btn2: document.querySelector('#ch-s2 .an-done-btn').textContent,
    coVisible: !document.querySelector('#changeView [data-ch-board-only="company"]').hidden
  }));
  assert(mem.board === 'company' && mem.prov === '浙江' && mem.prog.includes('公司进度：已办 1 / 5 步') && mem.s2 && mem.btn2.includes('已办妥') && mem.coVisible, '刷新状态未恢复: ' + JSON.stringify(mem));
  assert(mem.active.join() === 'name,addr,shareholder' && mem.shown.join() === 'multi,multi', '刷新后所选事项 / 多选视图未恢复: ' + JSON.stringify(mem));
  await page.evaluate(() => localStorage.clear());
  pass('9 刷新后主体、省份、所选事项（多选）、展开步骤、勾选进度全部保持');

  // 10. 01 主体跟随与手动后不覆盖
  const c2 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await c2.route('https://**', r => r.abort());
  const p2 = await c2.newPage();
  p2.on('pageerror', e => errs.push('ctx2: ' + e.message));
  await p2.goto(FILE_URL, { waitUntil: 'domcontentloaded' });
  await p2.evaluate(() => localStorage.clear());
  await p2.goto(FILE_URL + '#biz-change', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#changeView [data-ch-board].active').getAttribute('data-ch-board')), 'individual', '首次访问默认应跟随 01 个体户');
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('company'));
  await p2.waitForTimeout(100);
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#changeView [data-ch-board].active').getAttribute('data-ch-board')), 'company', '01 切公司后 06 未跟随');
  await p2.click('#changeView [data-ch-board="individual"]');
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('individual'));
  await p2.evaluate(() => window.QingshisuanModules.setRegLicense('company'));
  await p2.waitForTimeout(100);
  assert.strictEqual(await p2.evaluate(() => document.querySelector('#changeView [data-ch-board].active').getAttribute('data-ch-board')), 'individual', '06 手动切换后仍被 01 覆盖');
  await c2.close();
  pass('10 首次跟随 01 主体，手动切换后不再被 01 覆盖');

  // 11. 06 → 03 带主体
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  await page.click('#changeView [data-ch-board="company"]');
  await page.evaluate(() => { document.getElementById('ch-s5').open = true; document.querySelector('[data-ch-go03]').scrollIntoView({ block: 'center' }); });
  await page.click('#changeView [data-ch-go03]');
  await page.waitForSelector('#taxFilingView:not([hidden])');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getTfBoard()), 'company', '跳 03 未带公司主体');
  assert.strictEqual(await page.evaluate(() => location.hash), '#tax-filing', '跳 03 后 hash 不对');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '跳 03 后出现占位页');
  pass('11 06 → 03 带主体直达正常');

  // 12. 打印：自动展开全部步骤、标题带主体、打印后恢复
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#changeView:not([hidden]) #ch-steps-card .tr-step');
  await page.click('#changeView [data-ch-board="company"]');
  const before = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open) }));
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  const during = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open) }));
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const after = await page.evaluate(() => ({ t: document.title, open: [1, 2, 3, 4, 5].map(i => document.getElementById('ch-s' + i).open) }));
  assert(during.open.every(Boolean) && during.t.includes('轻税算-执照信息变更办理指南-有限公司'), '打印未展开/标题异常: ' + JSON.stringify(during));
  assert(after.t === before.t && JSON.stringify(after.open) === JSON.stringify(before.open), '打印后未恢复: ' + JSON.stringify(after));
  pass('12 打印自动展开全部步骤并恢复原状态');

  // 13. 灯箱 4x 高清放大不拉伸
  await page.evaluate(() => { document.getElementById('ch-s2').open = true; document.querySelector('#ch-s2 figure.tr-shot img').scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(120);
  await page.click('#ch-s2 figure.tr-shot img');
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
  assert(lb.src.includes('/hd/change/') && lb.nw >= 4000, '06 灯箱未加载 4x 高清图: ' + lb.src + ' nw=' + lb.nw);
  assert(lb.needPx <= lb.nw * 1.05, '06 放大后拉伸原图: need=' + lb.needPx + ' nw=' + lb.nw);
  await page.keyboard.press('Escape');
  pass('13 灯箱加载 4x 高清图（nw=' + lb.nw + '），放大到顶不拉伸');

  // 14. 图片与参考模板资源
  await page.evaluate(() => document.querySelector('#changeView [data-ch-board="company"]').click());
  const imgInfo = await page.evaluate(() => [...document.querySelectorAll('#changeView figure.tr-shot img')].map(i => ({ src: i.getAttribute('src'), hd: i.getAttribute('data-hd'), nw: i.naturalWidth })));
  assert.strictEqual(imgInfo.length, 5, '06 应有 5 张界面示意图');
  for (const im of imgInfo) {
    assert(im.nw >= 2000, '内联图未加载或分辨率不足: ' + im.src + ' nw=' + im.nw);
    assert(im.hd === im.src.replace('assets/change/', 'assets/hd/change/').replace('.jpg', '.webp'), '高清图路径不匹配: ' + im.hd);
    assert(fs.existsSync(path.resolve(__dirname, '..', im.src)) && fs.existsSync(path.resolve(__dirname, '..', im.hd)), '图片文件缺失: ' + im.src);
  }
  const forms = await page.evaluate(() => [...document.querySelectorAll('#changeView .an-form-dl')].map(a => a.getAttribute('href')));
  for (const f of forms) {
    const fp = path.resolve(__dirname, '..', f);
    assert(fs.existsSync(fp), '参考模板文件缺失: ' + f);
    const buf = fs.readFileSync(fp);
    assert(buf[0] === 0x50 && buf[1] === 0x4b && buf.length > 1200, '参考模板不是有效 docx: ' + f + ' size=' + buf.length);
  }
  pass('14 5 张示意图均为站内 2x/4x 资源且加载正常，3 份参考模板 docx 存在且有效');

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
  console.log('ALL CHANGE V41 TESTS PASSED');
})().catch(e => { console.error(e); process.exit(1); });
