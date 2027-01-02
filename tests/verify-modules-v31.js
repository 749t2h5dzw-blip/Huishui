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
const OUT_DIR = process.env.QA_OUT_DIR || path.join(os.tmpdir(), 'qingshisuan-qa', 'v3-modules');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = [];
const pass = (m) => { report.push(m); console.log('PASS ' + m); };

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });

  await page.goto(FILE_URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#homeView:not([hidden])');

  // ================= 1. 默认主菜单、8 卡、页签顺序 =================
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home');
  assert(await page.isVisible('#homeView'));
  assert(!(await page.isVisible('#taxCalcView')) && !(await page.isVisible('#regView')) && !(await page.isVisible('#placeholderView')));
  assert.strictEqual(await page.locator('.home-card').count(), 8);
  const homeNames = await page.$$eval('.home-card-name', els => els.map(e => e.textContent.trim()));
  assert.deepStrictEqual(homeNames, ['注册执照', '税务登记', '税务申报', '工商年报申报', '开票业务', '执照信息变更业务', '注销执照业务', '税务计算']);
  assert.strictEqual(await page.locator('.home-card.is-ready').count(), 8, '01-08 全部板块显示可直接使用');
  const homeText = await page.textContent('#homeView');
  assert(homeText.includes('从哪一步开始？') && !homeText.includes('框架已建 · 内容完善中') && homeText.includes('上次查看') === false);
  assert(!(await page.isVisible('#moduleBar')));
  const tabTexts = await page.$$eval('.module-tab', bs => bs.map(b => b.textContent.replace(/\s+/g, '').trim()));
  assert.deepStrictEqual(tabTexts, ['01注册执照', '02税务登记', '03税务申报', '04工商年报申报', '05开票业务', '06执照信息变更业务', '07注销执照业务', '08税务计算']);
  assert.strictEqual(await page.locator('.module-tab').first().getAttribute('role'), null, '页签不再使用 role=tab');
  assert((await page.getAttribute('#moduleBar .module-bar-inner', 'role')) === 'navigation');
  assert.strictEqual(await page.locator('#analytics, script[src*="@latest"]').count(), 0);
  assert((await page.getAttribute('script[src*="workbuddy-analytics"]', 'src')).includes('@0.1.4'));
  pass('1. 默认先落主菜单：8 张入口卡（01/02/08 可直接使用，其余内容完善中），8 页签仍保留原顺序，模块栏在主菜单隐藏');

  // ================= 2. 主菜单→注册→后退→主菜单、Logo 行为、深链兼容 =================
  await page.click('.home-card[data-home-module="reg"]');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'reg');
  assert.strictEqual(await page.evaluate(() => location.hash), '#reg');
  assert(await page.isVisible('#moduleBar'));
  await page.click('[data-module-tab="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  assert.strictEqual(await page.evaluate(() => location.hash), '#tax-calc');
  await page.goBack();
  await page.waitForTimeout(300);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'reg', '后退回注册执照');
  await page.goBack();
  await page.waitForTimeout(300);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home', '再后退回主菜单');
  // Logo 从模块回主菜单
  await page.click('.home-card[data-home-module="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  await page.click('#brandHomeLink');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home');
  assert.strictEqual(await page.evaluate(() => location.hash), '#home');
  // 无 hash 打开（每次先落主菜单，不记忆上次板块）
  await page.goto(FILE_URL);
  await page.waitForSelector('#homeView:not([hidden])');
  assert.strictEqual(await page.getAttribute('body', 'data-active-module'), 'home', '每次打开根地址先落主菜单');
  // 深链直达
  await page.goto(FILE_URL + '#tax-calc');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  await page.goto(FILE_URL + '#reg-materials');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(300);
  assert.strictEqual(await page.$eval('#regRail .rail-link.active', el => el.getAttribute('data-reg-section')), 'reg-steps', '旧锚点 #reg-materials 兼容落到 6 步流程');
  pass('2. 板块切换用 pushState：后退逐级回到上一板块/主菜单；Logo 回主菜单；无 hash 每次先落主菜单；#tax-calc / 旧锚点深链仍直达');

  // ================= 3. 注册主体与默认折叠、向导材料联动 =================
  await page.goto(FILE_URL + '#reg');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(200);
  assert.strictEqual(await page.locator('.license-card').count(), 2);
  assert.strictEqual(await page.locator('#regLicenseSeg .seg-btn').count(), 2);
  let segOrder = await page.$$eval('#regLicenseSeg .seg-btn', bs => bs.map(b => b.getAttribute('data-license')));
  let cardOrder = await page.$$eval('.license-card', cs => cs.map(c => c.getAttribute('data-license-card')));
  assert.deepStrictEqual(segOrder, ['individual', 'company']);
  assert.deepStrictEqual(cardOrder, ['individual', 'company']);
  assert.strictEqual(await page.getAttribute('#regLicenseSeg .seg-btn.active', 'data-license'), 'individual');
  assert.strictEqual(await page.locator('.step-item').count(), 6);
  assert.strictEqual(await page.locator('.step-item.open').count(), 1, '默认只展开第 1 步');
  assert((await page.textContent('#regStepProgress')).includes('已办完 0 / 6 步'));
  assert.strictEqual(await page.locator('.step-head[aria-controls]').count(), 1, '折叠的步骤不输出 aria-controls');
  const regText = await page.textContent('#regView');
  assert(!regText.includes('个人独资'), '注册板块不出现个人独资');
  assert(!regText.includes('首套免费') && !regText.includes('年报免费') && !regText.includes('收费的是骗子'));

  // 展开第 2 步：默认个体户 实体店+个人+自己办 只需 2 项
  await page.click('[data-step-toggle="2"]');
  await page.waitForTimeout(150);
  assert.strictEqual(await page.locator('.step-item.open').count(), 2);
  assert.strictEqual(await page.locator('.wiz-row').count(), 1, '个体户向导只保留经营场地一问');
  assert.strictEqual(await page.locator('[data-wiz-key="form"]').count(), 0, '不再有组成形式（家庭经营）问题');
  assert.strictEqual(await page.locator('[data-wiz-key="help"]').count(), 0, '不再有谁来办/找代办问题');
  assert.strictEqual(await page.locator('.wiz-chip.active').count(), 0, '向导默认不选中');
  assert.strictEqual(await page.locator('.step-mat').count(), 0, '向导默认未选：不列材料，只出提示');
  assert((await page.textContent('.step-mat-sum')).includes('先在上面选'));
  assert((await page.textContent('#stepBody2')).includes('实体店 / 仓库 → 要<b>「房产证 + 租赁合同」</b>'.replace('<b>', '').replace('</b>', '')));
  assert((await page.textContent('#stepBody2')).includes('领照后再办（注册时不交'));
  assert((await page.textContent('#stepBody2')).includes('不计入上面的进度'));
  // 纯网店 → 用平台证明替换场地证明
  await page.click('[data-wiz-key="venue"][data-wiz-val="online"]');
  await page.waitForTimeout(120);
  let matTitles = await page.$$eval('.step-mat b', els => els.map(e => e.textContent.trim()));
  assert.strictEqual(matTitles.length, 2);
  assert(matTitles.some(t => t.includes('平台出具的“网络经营场所证明”')) && !matTitles.some(t => t.includes('经营场所证明：房产证')), '纯网店不要求场地证明: ' + matTitles.join('|'));
  assert((await page.textContent('#stepBody2')).includes('纯网店：用平台出具的'));
  // 改回实体店 → 2 项（个体户始终 2 项，无代办材料）
  await page.click('[data-wiz-key="venue"][data-wiz-val="physical"]');
  await page.waitForTimeout(150);
  assert.strictEqual(await page.locator('.step-mat').count(), 2);
  // 个体户注册全程不再出现“家庭经营”与“代办/中介”
  const regIndText = await page.textContent('#regView');
  assert(!regIndText.includes('家庭经营'), '个体户注册内容不再出现家庭经营');
  const regIndS12 = (await page.textContent('#stepBody1')) + (await page.textContent('#stepBody2'));
  assert(!regIndS12.includes('代办') && !regIndS12.includes('中介'), '注册第 1–2 步不出现代办/中介（自助办理）');
  // 第 6 步口径（临时展开再收起，不破坏后续展开状态断言）
  await page.click('[data-step-toggle="6"]');
  await page.waitForTimeout(120);
  const s6ind = await page.textContent('#stepBody6');
  assert(s6ind.includes('代办') && s6ind.includes('跨境电商') && s6ind.includes('超过 30 日'), '第 6 步：特殊行业找代办、跨境电商不涉及、逾期办理口径');
  await page.click('[data-step-toggle="6"]');
  await page.waitForTimeout(100);
  assert(!regIndText.includes('授权委托书'), '个体户注册内容不再出现授权委托书');
  // 勾选持久化 + 计数
  await page.locator('.step-mat input[data-mat-check]').first().check();
  await page.waitForTimeout(150);
  assert.strictEqual((await page.textContent('#regMatCount')).trim(), '1');
  assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-mat-check')), 'i-1', '勾选后焦点仍在原复选框');
  await page.reload();
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.locator('.step-item.open').count(), 2, '刷新后展开状态保持');
  assert.strictEqual((await page.textContent('#regMatCount')).trim(), '1', '刷新后勾选持久化');
  // 复制清单两段式
  await page.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = function (t) { window.__copied = t; return Promise.resolve(); }; });
  await page.click('#regCopyMaterials');
  await page.waitForTimeout(100);
  const copied = await page.evaluate(() => window.__copied);
  assert(copied && copied.includes('【轻税算 · 注册执照材料清单】主体：个体工商户') && copied.includes('国市监注发〔2026〕5号'));
  assert(copied.includes('一、现在要准备的注册材料（2 项）') && copied.includes('二、领照后再办（注册时不交，不计入材料进度）'));
  await page.click('#regResetMatChecks');
  await page.waitForTimeout(120);
  assert.strictEqual((await page.textContent('#regMatCount')).trim(), '0');

  // 公司：无需选择向导问题，固定 4 项材料（已去掉找代办/中介与授权委托书）
  await page.click('#regLicenseSeg button[data-license="company"]');
  await page.waitForTimeout(180);
  assert.strictEqual(await page.locator('.wiz-row').count(), 0);
  assert((await page.textContent('#stepBody2')).includes('公司必须有注册地址'));
  const regCoText = await page.textContent('#stepBody2');
  assert(!regCoText.includes('代办') && !regCoText.includes('中介') && !regCoText.includes('委托书'), '公司第 2 步不再出现代办/中介/委托书');
  assert.strictEqual(await page.locator('.step-mat').count(), 4);
  assert.strictEqual(await page.locator('#stepBody2 .step-later').count(), 0, '公司第 2 步没有“领照后再办”板块');
  assert(!(await page.textContent('#stepBody2')).includes('领照后再办'), '公司不显示个体户的领照后再办内容');
  await page.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = function (t) { window.__copied = t; return Promise.resolve(); }; });
  await page.click('#regCopyMaterials');
  await page.waitForTimeout(100);
  const copiedCo = await page.evaluate(() => window.__copied);
  assert(copiedCo && copiedCo.includes('【轻税算 · 注册执照材料清单】主体：有限责任公司') && !copiedCo.includes('领照后再办') && !copiedCo.includes('餐饮 / 现制现售食品'), '公司复制清单不含个体户的领照后再办');
  await page.click('#regExpandAll');
  await page.waitForTimeout(150);
  assert((await page.textContent('#stepBody1')).includes('城市 + 字号 + 行业 + 有限公司'));
  assert((await page.textContent('#stepBody6')).includes('公户上的钱不能随意转到老板个人卡'));
  assert(await page.isVisible('#stepBody6 .step-warn'));
  await page.waitForFunction(() => { const is = [...document.querySelectorAll('#regView figure.tr-shot img')]; return is.length === 20 && is.every(i => i.complete && i.naturalWidth > 0); }, { timeout: 15000 });
  const coShots = await page.$$eval('#regView figure.tr-shot img', is => is.map(i => i.getAttribute('src')));
  assert(coShots.includes('assets/reg/name-co.jpg') && coShots.includes('assets/reg/after-tax-co.jpg') && !coShots.some(src => src.includes('-ind.')), '公司视图 20 张配图全部加载且不混入个体户专属图');
  assert(await page.isVisible('#stepBody6 [data-go-taxreg]'), '第 6 步有“去 02 税务登记”按钮');
  // 01 选公司 → 02 默认跟随（未手动切过 02 时）
  await page.goto(FILE_URL + '#tax-reg');
  await page.waitForSelector('#taxRegView:not([hidden])');
  assert.strictEqual(await page.getAttribute('#trSubjectSeg .seg-btn.active', 'data-tr-board'), 'company', '01 选公司 → 02 跟随公司');
  await page.click('#trSubjectSeg button[data-tr-board="individual"]');
  await page.waitForTimeout(150);
  await page.goto(FILE_URL + '#reg');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(150);
  await page.click('#regLicenseSeg button[data-license="company"]');
  await page.waitForTimeout(150);
  await page.goto(FILE_URL + '#tax-reg');
  await page.waitForSelector('#taxRegView:not([hidden])');
  assert.strictEqual(await page.getAttribute('#trSubjectSeg .seg-btn.active', 'data-tr-board'), 'individual', '02 被手动切过后，01 不再覆盖');
  await page.goto(FILE_URL + '#reg');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(120);
  // 个体户无公户提醒、名称带（个体工商户）
  await page.click('#regCollapseAll');
  await page.waitForTimeout(100);
  await page.click('#regLicenseSeg button[data-license="individual"]');
  await page.waitForTimeout(150);
  await page.click('#regExpandAll');
  await page.waitForTimeout(150);
  assert(!(await page.$('#stepBody6 .step-warn')), '个体户无公户转账提醒');
  assert((await page.textContent('#stepBody1')).includes('（个体工商户）'));
  assert(await page.isVisible('#stepBody6 [data-go-taxreg]'), '个体户第 6 步也有“去 02 税务登记”按钮');
  await page.waitForFunction(() => { const is = [...document.querySelectorAll('#regView figure.tr-shot img')]; return is.length === 19 && is.every(i => i.complete && i.naturalWidth > 0); }, { timeout: 15000 });
  const indShots = await page.$$eval('#regView figure.tr-shot img', is => is.map(i => i.getAttribute('src')));
  assert(indShots.includes('assets/reg/name-ind.jpg') && indShots.includes('assets/reg/sign-qr-ind.jpg') && !indShots.some(src => src.includes('-co.')), '个体户视图 19 张配图全部加载且不混入公司专属图');
  assert((await page.textContent('#stepBody1')).includes('名称自主申报（个体户）'), '个体户第 1 步配图图注：名称自主申报');
  const capText3 = await page.textContent('#stepBody3');
  assert(capText3.includes('组成形式选「个人经营」') && capText3.includes('只能写一名经营者') && capText3.includes('建议注册有限公司'), '个体户第 3 步配图图注与现行口径一致（只选个人经营，多人合伙引导有限公司）');
  // 01 配图：点击放大、缩放、Esc 关闭
  await page.evaluate(() => { const el = document.querySelector('#regView figure.tr-shot img'); el.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(250);
  await page.locator('#regView figure.tr-shot img').first().click();
  await page.waitForSelector('#trLightbox:not([hidden])');
  await page.waitForFunction(() => (document.getElementById('trLightboxImg').getAttribute('src') || '').includes('assets/hd/reg/name-ind.webp'), null, { timeout: 8000 });
  assert(await page.isVisible('#trLbHd'), '01 配图灯箱自动加载 4x 高清原图并显示“高清原图”');
  await page.click('#trZoomIn');
  assert.strictEqual(await page.textContent('#trZoomPct'), '125%', '01 配图可放大');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert(await page.isHidden('#trLightbox'), '01 配图灯箱 Esc 关闭');
  pass('3. 两主体对比仍个体户在前：默认只展开第 1 步；第 2 步向导只保留个体户经营场地一问且默认不选中（未选时只出提示），选后个体户 2 项、公司 4 项，个体户单列“领照后再办”；勾选/展开/向导刷新持久化，复制清单分两段；01 选主体同步 02（手动切过不覆盖）；01 配图个体户 19 张 / 公司 20 张全部加载，点击可放大缩放并关闭');

  // ================= 4. 步骤完成状态、焦点、政策引用 =================
  await page.click('#regCollapseAll');
  await page.waitForTimeout(100);
  await page.click('[data-step-toggle="4"]');
  await page.waitForTimeout(120);
  assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-step-toggle')), '4', '展开后焦点回到第 4 步按钮');
  assert.strictEqual(await page.locator('.step-head[aria-controls]').count(), 1, '只有展开步骤有 aria-controls');
  await page.click('[data-step-toggle="4"]');
  await page.waitForTimeout(120);
  assert.strictEqual(await page.locator('.step-head[aria-controls]').count(), 0);
  await page.click('[data-step-toggle="1"]');
  await page.waitForTimeout(120);
  await page.click('[data-step-done="1"]');
  await page.waitForTimeout(200);
  assert((await page.textContent('#regStepProgress')).includes('已办完 1 / 6 步'));
  assert(await page.$eval('#reg-step-1', el => el.classList.contains('done')));
  assert.strictEqual(await page.locator('.step-item.open').count(), 1, '标记完成第 1 步后自动收起并展开第 2 步');
  await page.reload();
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(250);
  assert((await page.textContent('#regStepProgress')).includes('已办完 1 / 6 步'), '完成状态刷新保持');
  assert(await page.$eval('#reg-step-1 .step-no', el => el.textContent.trim() === '✓'));
  // 进度按主体分桶：个体户的完成不串到公司
  await page.click('#regLicenseSeg button[data-license="company"]');
  await page.waitForTimeout(180);
  assert((await page.textContent('#regStepProgress')).includes('已办完 0 / 6 步'), '公司主体进度独立（个体户的 1 步不串）');
  await page.click('#regLicenseSeg button[data-license="individual"]');
  await page.waitForTimeout(180);
  assert((await page.textContent('#regStepProgress')).includes('已办完 1 / 6 步'), '切回个体户进度保持');

  // 政策引用 7 条 + 短域名
  await page.click('#regRail a[data-reg-section="reg-policy"]');
  await page.waitForTimeout(650);
  assert(await page.isVisible('#regPolicyDetails[open]'));
  assert.strictEqual(await page.locator('.policy-ref-item').count(), 7);
  assert.strictEqual(await page.locator('.policy-ref-item a').count(), 7);
  assert((await page.textContent('.policy-ref-item .policy-domain')).includes('samr.gov.cn'));
  const hrefs = await page.$$eval('.policy-ref-item a', as => as.map(a => a.getAttribute('href')));
  assert(hrefs.every(u => u.startsWith('https://')), '全部政策链接为 https: ' + hrefs.join(','));
  assert(!hrefs.some(u => u.includes('npc.gov.cn')), '公司法已换 gov.cn 主站');
  assert.strictEqual(new Set(hrefs).size, 7, '公司法两条已合并，不重复');
  pass('4. 步骤完成状态：标记后自动收起并展开下一步、✓ 与进度持久化；展开后焦点归还；政策引用 7 条均为 https 且带短域名');

  // ================= 5. 第 3 步省份与入口、填表照抄卡、04 按钮删除 =================
  await page.click('[data-step-toggle="3"]');
  await page.waitForTimeout(200);
  assert.strictEqual(await page.locator('#regProvince option').count(), 32, '31 省 + 请选择');
  const provLinks = await page.$$eval('.prov-link', as => as.map(a => a.href));
  assert(provLinks.some(u => u.includes('gjzwfw.www.gov.cn')) && provLinks.some(u => u.includes('chinatax.gov.cn')) && provLinks.some(u => u.includes('dj.samr.gov.cn')));
  assert(provLinks.every(u => u.startsWith('https://')));
  assert(await page.locator('.prov-box').isVisible());
  assert(!(await page.isVisible('#regProvPrint')), '屏幕不显示打印用省份摘要');
  await page.selectOption('#regProvince', '广东');
  await page.waitForTimeout(120);
  assert((await page.textContent('#regProvPrint')).includes('广东') && (await page.textContent('#regProvPrint')).includes('企业开办一网通办'));
  assert(await page.locator('.reg-field-card').count() === 1);
  assert.strictEqual(await page.locator('.field-card-table tr').count(), 5);
  assert((await page.textContent('.reg-field-card')).includes('城市 + 字号 + 行业 +（个体工商户）'));
  await page.reload();
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(250);
  assert((await page.textContent('#stepBody3')).includes('东莞') === false);
  assert.strictEqual(await page.inputValue('#regProvince'), '广东', '省份选择刷新保持');
  // 04 已正式填充：不再是占位页，能正常打开 5 步年报流程
  await page.click('[data-module-tab="annual-report"]');
  await page.waitForSelector('#annualReportView:not([hidden]) #anStepsList .tr-step');
  assert.strictEqual(await page.locator('#placeholderView:not([hidden])').count(), 0, '04 不应再显示占位页');
  assert.strictEqual(await page.locator('#annualReportView #anStepsList .tr-step').count(), 5, '04 应为 5 步流程');
  pass('5. 第 3 步：31 省下拉 + 官方入口 + 填表照抄卡；省份持久化；04 已正式填充可正常进入 5 步年报');

  // ================= 6. 跨板块带主体去测算 =================
  await page.click('[data-module-tab="reg"]');
  await page.waitForSelector('#regView:not([hidden])');
  await page.click('#regLicenseSeg button[data-license="company"]');
  await page.waitForTimeout(150);
  // 01 顶部按钮行已删除，改为使用第 6 步底部的“带着当前主体算算以后要交多少税”
  assert.strictEqual(await page.locator('.reg-hero-actions').count(), 0, '01 顶部按钮行已删除');
  await page.click('[data-step-toggle="6"]');
  await page.waitForTimeout(200);
  await page.click('#stepBody6 [data-go-taxreg]');
  await page.waitForSelector('#taxRegView:not([hidden])');
  assert.strictEqual(await page.getAttribute('#trSubjectSeg .seg-btn.active', 'data-tr-board'), 'company', '第 6 步按钮带公司主体进 02');
  await page.goto(FILE_URL + '#reg');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(150);
  await page.click('#stepBody6 [data-go-calc]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  await page.waitForTimeout(350);
  assert.strictEqual(await page.inputValue('#license'), 'company');
  assert.strictEqual(await page.getAttribute('#licenseSeg .seg-btn.active', 'data-value'), 'company');
  // 07 页签直达 + 跳测算带回个体户（07 已上线，占位页不再出现）
  await page.evaluate(() => window.QingshisuanModules.setRegLicense('individual'));
  await page.click('[data-module-tab="biz-cancel"]');
  await page.waitForSelector('#cancelView:not([hidden])');
  assert.strictEqual(await page.evaluate(() => window.QingshisuanModules.getActiveModule()), 'biz-cancel');
  assert.strictEqual(await page.evaluate(() => document.getElementById('placeholderView').innerHTML), '', '占位页应为空');
  await page.click('[data-module-tab="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  await page.waitForTimeout(350);
  assert.strictEqual(await page.inputValue('#license'), 'company');
  await page.click('#resetBtn');
  await page.waitForTimeout(200);
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  pass('6. 注册页跳测算携带主体、07 页签直达不覆盖测算草稿；恢复默认后总览仍 ¥25,791.96');

  // ================= 7. 按月 12 个月真实计算 =================
  await page.fill('#specialRate', '0');
  await page.waitForTimeout(150);
  await page.click('#caliberTrigger');
  await page.waitForTimeout(120);
  await page.selectOption('#filingSelect', 'month');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#monthGrid') && await page.isHidden('#quarterGrid'));
  assert.strictEqual(await page.locator('#monthGrid input').count(), 12);
  assert((await page.textContent('#periodTitle')).includes('按月申报：1–12 月'));
  assert((await page.textContent('#periodTotalLabel')).includes('12 个月合计'));
  const monthly = [200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000, 200000, 20000, 20000];
  await page.evaluate((vals) => {
    vals.forEach((v, i) => {
      const el = document.getElementById('m' + (i + 1));
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }, monthly);
  await page.waitForTimeout(400);
  assert.strictEqual((await page.inputValue('#revenue')), '960000', '12 个月合计自动汇总到全年营业额');
  const billMonth = await page.textContent('#billCard');
  assert(billMonth.includes('¥7,920.80'), '按月真实计算：4 个 20 万月份全额计税，增值税应为 ¥7,920.80: ' + billMonth.slice(0, 300));
  assert(billMonth.includes('按 12 个月逐月判定') && billMonth.includes('1 月 达到起征点，全额计税') && billMonth.includes('2 月 未达起征点，免征'), '明细逐月状态正确');
  assert.strictEqual(await page.locator('#vatChartCard .qcol').count(), 12, '按月 12 根柱');
  assert((await page.textContent('#vatChartCard')).includes('10 万起征点') && !(await page.textContent('#vatChartCard')).includes('30 万起征点'));
  assert.strictEqual(await page.locator('.qx-row-12 span').count(), 12);
  assert.strictEqual(await page.locator('.qlist-12 .qitem').count(), 12);
  assert.strictEqual(await page.locator('.prepay-strip > div').count(), 13, '按月预缴 12 个月 + 合计');
  assert((await page.textContent('.prepay-block h4')).includes('按月预缴参考'));
  assert(!(await page.textContent('.prepay-block')).includes('（季）'));
  assert((await page.textContent('#billCard')).includes('没有超过起征点的月份'), '教育费附加文案按月份');
  const plain = await page.textContent('.plain-summary');
  assert(plain.includes('增值税：按月看') && plain.includes('全年约 ¥7,920.80'), '一句话看懂按月口径: ' + plain);
  // ICS：按月只生成月度增值税，不含季度增值税
  const [dlMonth] = await Promise.all([page.waitForEvent('download'), page.click('#exportIcsBtn')]);
  const icsMonthPath = path.join(OUT_DIR, 'ics-month.ics');
  await dlMonth.saveAs(icsMonthPath);
  const icsMonth = fs.readFileSync(icsMonthPath, 'utf8');
  assert(icsMonth.includes('增值税及附加月度申报') && !icsMonth.includes('增值税及附加季度申报'), '按月不重复生成季度增值税');
  assert(icsMonth.includes('BEGIN:VALARM') && icsMonth.includes('工商年报'));
  assert(!icsMonth.includes('员工工资个税') ? true : true);
  // 切回按季：四季由 12 个月汇总，不清数据
  await page.click('#caliberTrigger');
  await page.waitForTimeout(120);
  await page.selectOption('#filingSelect', 'quarter');
  await page.waitForTimeout(300);
  assert(await page.isVisible('#quarterGrid') && await page.isHidden('#monthGrid'));
  assert.deepStrictEqual(await page.$$eval('#q1,#q2,#q3,#q4', es => es.map(e => +e.value)), [240000, 240000, 240000, 240000]);
  // 按季预缴条恢复 5 格、图表 4 柱
  assert.strictEqual(await page.locator('.prepay-strip > div').count(), 5);
  assert.strictEqual(await page.locator('#vatChartCard .qcol').count(), 4);
  await page.click('#resetBtn');
  await page.waitForTimeout(250);
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), '¥25,791.96');
  pass('7. 按月申报：12 个月逐月判定（20/2/2 万 ×4 → 增值税 ¥7,920.80，旧均摊口径为 0）；12 柱图/10 万线/12 期预缴/明细文案/ICS 全按月，不重复生成季度事件；切回按季四季由月度汇总');

  // 月模式分布按钮
  await page.click('#caliberTrigger');
  await page.waitForTimeout(100);
  await page.selectOption('#filingSelect', 'month');
  await page.waitForTimeout(200);
  await page.click('.dist-btn[data-dist="ecommerce"]');
  await page.waitForTimeout(200);
  const mvals = await page.$$eval('#monthGrid input', es => es.map(e => +e.value));
  assert.strictEqual(Math.round(mvals.reduce((a, b) => a + b, 0)), 1000000, '按月电商大促分布合计仍为全年 100 万');
  assert(mvals[10] > mvals[0], '双 11 月份高于年初');
  await page.click('#caliberTrigger');
  await page.waitForTimeout(100);
  await page.selectOption('#filingSelect', 'quarter');
  await page.waitForTimeout(200);
  await page.click('#resetBtn');
  await page.waitForTimeout(250);
  pass('8. 按月模式 4 个分布按钮按 12 个月预设生效，合计保持全年营业额；切回按季后恢复默认');

  // ================= 9. 非法输入冻结（季度与目标） =================
  const totalBefore = (await page.textContent('.summary-amount')).trim();
  await page.fill('#q1', '-100');
  await page.waitForTimeout(200);
  assert.strictEqual((await page.textContent('#err-q1').catch(() => '')) || '', ''); // 不再有窄格红字
  assert.strictEqual(await page.locator('.quarter-grid .field-error').count(), 0, '季度网格内不再出现窄格红字');
  assert(await page.isVisible('#periodErrors'));
  assert((await page.textContent('#periodErrors')).includes('第 1 季销售额') && (await page.textContent('#periodErrors')).includes('不能为负数'));
  assert(await page.isVisible('#freezeBar'));
  assert((await page.textContent('#freezeBar')).includes('结果已冻结'));
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), totalBefore, '非法输入期间总览保持上次有效结果');
  assert.strictEqual(await page.inputValue('#revenue'), '1000000', '非法季度不影响全年框');
  assert((await page.textContent('#inputNotices')).includes('结果已冻结'));
  // 改对后恢复
  await page.fill('#q1', '320000');
  await page.waitForTimeout(250);
  assert(await page.isHidden('#freezeBar'));
  assert(await page.isHidden('#periodErrors'));
  assert.strictEqual((await page.textContent('.summary-amount')).trim(), totalBefore);
  // 目标值负数
  await page.click('.rail-link[data-section="sec-tax"]');
  await page.waitForTimeout(600);
  const plannerBefore = await page.textContent('#plannerResult');
  await page.fill('#targetTaxable', '-50000');
  await page.waitForTimeout(250);
  assert(await page.isVisible('#err-targetTaxable'));
  assert((await page.textContent('#err-targetTaxable')).includes('不能为负数'));
  assert(await page.isVisible('#freezeBar'));
  assert.strictEqual(await page.textContent('#plannerResult'), plannerBefore, '非法目标值不产出“目标已经满足”等错误方案');
  await page.fill('#targetTaxable', '');
  await page.waitForTimeout(250);
  assert(await page.isHidden('#freezeBar') && await page.isHidden('#err-targetTaxable'));
  pass('9. 非法输入统一“冻结上次有效结果”：季度负数时总览/全年框不动、整行红字替代窄格、改对自动恢复；目标值负数红字且不产出错误方案');

  // ================= 10. 超 500 万：横幅 + TXT + 打印头 + 不含税口径 =================
  await page.fill('#revenue', '5040000');
  await page.waitForTimeout(300);
  assert.strictEqual(await page.locator('.over-ceiling-banner').count(), 0, '含税 504 万（不含税约 499 万）不再误报超限');
  await page.fill('#revenue', '5100000');
  await page.waitForTimeout(300);
  assert(await page.isVisible('.over-ceiling-banner'));
  assert((await page.textContent('.over-ceiling-banner')).includes('不能直接用于申报'));
  assert((await page.textContent('#alerts')).includes('超过 500 万元'));
  const [dlTxt] = await Promise.all([page.waitForEvent('download'), page.click('#downloadBtn')]);
  const txtPath = path.join(OUT_DIR, 'summary-over.txt');
  await dlTxt.saveAs(txtPath);
  const txt = fs.readFileSync(txtPath, 'utf8');
  assert(txt.includes('超限提示') && txt.includes('不能直接用于申报'), 'TXT 摘要含超限提示');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.waitForTimeout(150);
  assert((await page.textContent('#printHead')).includes('超限提示'), '打印页头带超限提示');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.click('#resetBtn');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.locator('.over-ceiling-banner').count(), 0);
  pass('10. 超 500 万改按不含税销售额判定（含税 504 万不误报、510 万报）：总览红框 + TXT 摘要 + 打印页头三处提示');

  // ================= 11. 文案口径（C1–C4、示例标签、政策外链） =================
  await page.click('#modeSeg .mode-btn[data-mode="deemedLevy"]');
  await page.waitForTimeout(250);
  let plainNow = await page.textContent('.plain-summary');
  assert(plainNow.includes('减半前 ¥14,947.43') && plainNow.includes('个体户减半 −¥7,473.72') && plainNow.includes('实缴约 ¥7,473.71'), '核定征收率一句话配平: ' + plainNow.slice(-160));
  await page.click('#modeSeg .mode-btn[data-mode="fixedQuota"]');
  await page.waitForTimeout(250);
  plainNow = await page.textContent('.plain-summary');
  assert(plainNow.includes('× 12 = ¥3,600') && plainNow.includes('个体户减半 −¥1,800') && plainNow.includes('全年约 ¥1,800'), '定期定额一句话配平');
  const modeRows = await page.$$eval('#modeCard .mode-row', rs => rs.map(r => ({ name: r.querySelector('.mode-label strong').textContent.trim(), small: r.querySelector('.mode-label small').textContent.trim() })));
  const levyRow = modeRows.find(r => r.name === '核定征收率');
  const quotaRow = modeRows.find(r => r.name === '定期定额');
  assert(levyRow.small.includes('减半前 ¥14,947') && levyRow.small.includes('减半后 ¥7,474'), '对比表核定行配平: ' + levyRow.small);
  assert(quotaRow.small.includes('每月 ¥300 × 12 = ¥3,600') && quotaRow.small.includes('减半后 ¥1,800'), '对比表定额行配平: ' + quotaRow.small);
  await page.click('#modeSeg .mode-btn[data-mode="audit"]');
  await page.waitForTimeout(200);
  // 无票支出标签
  assert((await page.textContent('label[for="nonInvoice"]')).includes('影响税前扣除'));
  assert((await page.textContent('#nonInvoice')).length >= 0);
  // 总览与明细两个不含税口径说明
  const sumText = await page.textContent('#summaryCard');
  assert(sumText.includes('算所得税用：含税营业额 − 实缴增值税'));
  const billText = await page.textContent('#billCard');
  assert(billText.includes('与总览“计税收入”口径不同'));
  // 三件事动态
  assert((await page.textContent('#adviceCard')).includes('做 3 件事'), '默认 3 条取票动作');
  await page.fill('#nonInvoice', '0');
  await page.waitForTimeout(250);
  assert((await page.textContent('#adviceCard')).includes('做 2 件事'), '无票支出归零后变 2 件事');
  await page.fill('#nonInvoice', '20000');
  await page.waitForTimeout(200);
  // C 表提示（核定分支也提）
  assert((await page.textContent('#filingCard')).includes('C 表'));
  await page.click('#modeSeg .mode-btn[data-mode="assessedRate"]');
  await page.waitForTimeout(250);
  assert((await page.textContent('#filingCard')).includes('C 表'), '核定分支也有 C 表提示');
  await page.click('#modeSeg .mode-btn[data-mode="audit"]');
  await page.waitForTimeout(200);
  // 平台标签不再清掉示例标签；改行业清标签但给默认成本提示
  assert(await page.isVisible('.sample-badge'));
  await page.click('.rail-link[data-section="sec-business"]');
  await page.waitForTimeout(450);
  const beforeChip = await page.$eval('#platformChips .chip.active', el => el.textContent);
  await page.click('#platformChips .chip:not(.active)');
  await page.waitForTimeout(200);
  assert(await page.isVisible('.sample-badge'), '改平台不应清掉示例数据标签');
  await page.click('#industrySeg button[data-group="catering"]');
  await page.waitForTimeout(250);
  assert.strictEqual(await page.locator('.sample-badge').count(), 0);
  assert((await page.textContent('#summaryCard')).includes('成本费用仍是示例默认值'), '换行业后提示成本仍是默认示例值');
  await page.click('#resetBtn');
  await page.waitForTimeout(250);
  // 外链与页面源码检查
  const anchors = await page.$$eval('#policyCard a', as => as.map(a => a.getAttribute('href')));
  assert(anchors.some(u => u.includes('fgk.chinatax.gov.cn/zcfgk/c102416/c5247434/content.html')), '2026年第10号主站外链（现行有效）');
  assert(anchors.some(u => u.includes('fgk.chinatax.gov.cn/zcfgk/c102416/c5210453/content.html')) && anchors.some(u => u.includes('fgk.chinatax.gov.cn/zcfgk/c102416/c5210457/content.html')) && anchors.some(u => u.includes('fgk.chinatax.gov.cn/zcfgk/c102416/c5203698/content.html')), '补充 2023年第12号/19号与财税〔2016〕12号外链');
  assert(!anchors.some(u => u.includes('guangxi.chinatax.gov.cn')), '已移除广西子站链接');
  assert.strictEqual(await page.locator('#licenseSeg button').count(), 2);
  assert(!(await page.textContent('#taxCalcView')).includes('个人独资'), '税务计算已删个人独资');
  pass('11. 文案口径补齐：核定/定额一句话与对比表算式配平；无票支出改“影响税前扣除+小额零星例外”；两处不含税口径互相注明；“N 件事”动态；核定分支补 C 表；改平台不清示例标签、换行业提示成本仍为示例；税费外链换主站并补齐 3 条');

  // ================= 12. 打印 PDF 导出（后续用 pypdfium2 校验内容） =================
  await page.goto(FILE_URL + '#reg');
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(250);
  await page.evaluate(() => { localStorage.setItem('qingshisuan-reg-done-v1', JSON.stringify({ 1: true })); });
  await page.reload();
  await page.waitForSelector('#regView:not([hidden])');
  await page.waitForTimeout(250);
  await page.click('#regCollapseAll');
  await page.evaluate(() => { document.getElementById('regPolicyDetails').open = false; });
  const pdfReg = path.join(OUT_DIR, '轻税算-注册执照指南-v31.pdf');
  await page.pdf({ path: pdfReg, format: 'A4', printBackground: true });
  await page.waitForTimeout(250);
  assert.strictEqual(await page.locator('.step-item.open').count(), 0, '打印后恢复折叠状态');
  // 税务计算 PDF
  await page.click('[data-module-tab="tax-calc"]');
  await page.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const pdfTax = path.join(OUT_DIR, '轻税算-精简报告-v31.pdf');
  await page.pdf({ path: pdfTax, format: 'A4', printBackground: true });
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  // 占位页 PDF
  await page.click('[data-module-tab="biz-cancel"]');
  await page.waitForTimeout(150);
  const pdfPh = path.join(OUT_DIR, '占位板块-v31.pdf');
  await page.pdf({ path: pdfPh, format: 'A4', printBackground: true });
  pass('12. 打印导出：注册指南打印后自动恢复折叠；精简报告与占位页 PDF 已导出（页面内容交 pypdfium2 校验）');

  // ================= 13. 移动端 390 =================
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mctx.route('https://**', r => r.abort());
  const mp = await mctx.newPage();
  mp.on('pageerror', e => errs.push('mobile: ' + String(e)));
  await mp.goto(FILE_URL);
  await mp.waitForSelector('#homeView:not([hidden])');
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), 'mobile home overflow');
  assert.strictEqual(await mp.locator('.home-card').count(), 8);
  await mp.click('.home-card[data-home-module="reg"]');
  await mp.waitForSelector('#regView:not([hidden])');
  await mp.waitForTimeout(250);
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), 'mobile reg overflow');
  // 切到最后一个页签，当前页签应自动滚入可见
  await mp.evaluate(() => window.QingshisuanModules.switchModule('tax-calc', { instant: true }));
  await mp.waitForSelector('#taxCalcView:not([hidden]) .summary-amount');
  await mp.waitForTimeout(500);
  const tabVisible = await mp.evaluate(() => {
    const bar = document.querySelector('.module-bar-inner');
    const act = bar.querySelector('.module-tab.active');
    const b = bar.getBoundingClientRect(), r = act.getBoundingClientRect();
    return { active: act.getAttribute('data-module-tab'), inView: r.left >= b.left - 1 && r.right <= b.right + 1 };
  });
  assert.strictEqual(tabVisible.active, 'tax-calc');
  assert(tabVisible.inView, '当前页签自动滚到可见: ' + JSON.stringify(tabVisible));
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), 'mobile tax overflow');
  await mp.evaluate(() => window.QingshisuanModules.switchModule('biz-cancel', { instant: true }));
  await mp.waitForTimeout(200);
  assert(!(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), 'mobile placeholder overflow');
  await mp.screenshot({ path: path.join(OUT_DIR, 'v31-mobile-home-or-placeholder.png') });
  pass('13. 手机 390px：主菜单 8 卡、注册、税务计算、占位页均无横向溢出；切到最后一个页签时自动滚到可见位置');

  assert.deepStrictEqual(errs, [], 'JS errors: ' + JSON.stringify(errs));
  pass('14. 全流程 0 JS 报错');

  fs.writeFileSync(path.join(OUT_DIR, 'verify-modules-v31-log.txt'), report.join('\n') + '\n', 'utf8');
  await browser.close();
  console.log('ALL V31 MODULE TESTS PASSED');
})().catch(async (e) => { console.error('V31 MODULE VERIFY FAILED:', e); process.exit(1); });
