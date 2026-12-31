/* ==========================================================================
   轻税算 v3.2 · 主菜单、多业务板块、注册执照指南与税务登记（02）模块
   纯原生 JavaScript（IIFE），不修改 app.js 计算引擎与既有存储结构
   注册执照整理依据：《经营主体登记文书规范（2026年版）》《经营主体登记提交材料规范（2026年版）》
   （国市监注发〔2026〕5号，2026-05-01 起施行）及相关现行法律法规
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_MODULE = 'qingshisuan-active-module-v1';
  var STORAGE_LICENSE = 'qingshisuan-reg-license-v1';
  var STORAGE_MATERIALS = 'qingshisuan-reg-materials-v1';
  var STORAGE_STEPS_OPEN = 'qingshisuan-reg-steps-open-v1';
  var STORAGE_DONE = 'qingshisuan-reg-done-v1';
  var STORAGE_PROFILE = 'qingshisuan-reg-profile-v1';
  var STORAGE_PROVINCE = 'qingshisuan-reg-province-v1';
  var STORAGE_TR_SUBJECT = 'qingshisuan-taxreg-subject-v1';

  function $(id) { return document.getElementById(id); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* 隐私模式或离线受限时静默降级 */ }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function refocus(selector) {
    try {
      var el = document.querySelector(selector);
      if (el && el.focus) el.focus({ preventScroll: true });
    } catch (e) { /* 忽略 */ }
  }

  /* ---------- 8 大业务板块配置 ---------- */
  var MODULES = [
    {
      key: 'reg', no: '01', name: '注册执照', filled: true
    },
    {
      key: 'tax-reg', no: '02', name: '税务登记', filled: true
    },
    {
      key: 'tax-filing', no: '03', name: '税务申报', filled: false,
      summary: '面向老板与财务的日常按期申报板块。本板块框架已就位，后续将按电子税务局最新申报表版本逐项核验填充。',
      plans: [
        { t: '增值税及附加税费申报', d: '拟梳理：小规模纳税人按季/按月申报口径、免税与减按征收开票对应填报栏次（正式填充时核对最新公告税率与期限）。' },
        { t: '企业所得税预缴与汇算', d: '拟梳理：有限公司季度预缴申报与年度汇算清缴时间表、小型微利企业填报要点。' },
        { t: '经营所得个人所得税申报', d: '拟梳理：个体户、个人独资企业经营所得预缴与年度汇算清缴、扣除与减免填报。' },
        { t: '印花税及其他小税种申报', d: '拟梳理：营业账簿印花税按年申报、其他税费按期申报与零申报操作。' },
        { t: '电子税务局实操与更正', d: '拟梳理：电子税务局申报全流程、申报作废与更正申报、税款缴纳与凭证打印。' },
        { t: '零申报误区与逾期后果', d: '拟梳理：长期零申报风险监控口径、逾期申报罚款与纳税信用影响。' }
      ]
    },
    {
      key: 'annual-report', no: '04', name: '工商年报申报', filled: false,
      summary: '聚焦国家企业信用信息公示系统的年度报告与即时信息公示。本板块框架已就位，正式填充内容后续补充。',
      plans: [
        { t: '报送时间与主体范围', d: '拟梳理：每年 1月1日—6月30日窗口、当年新设主体次年首报规则、个体户与企业的报送差异。' },
        { t: '登录方式与联络员验证', d: '拟梳理：公示系统联络员登录、电子营业执照登录、联络员变更与手机号更换处理。' },
        { t: '年报逐项填写说明', d: '拟梳理：基本信息、股东出资、网站网店、资产状况、股权变更、对外担保、社保信息及个体户对应栏目。' },
        { t: '即时信息 20 日公示', d: '拟梳理：认缴/实缴出资、股权变更等即时公示信息与年报的区别、逾期漏报风险。' },
        { t: '更正、异常名录与移出', d: '拟梳理：6月30日前更正规则、经营异常名录列入原因与信用修复移出流程。' },
        { t: '防诈骗与吊销红线', d: '拟梳理：年报免费原则、“年报缴费”钓鱼短信识别、连续未年报与吊销的关系。' }
      ]
    },
    {
      key: 'invoicing', no: '05', name: '开票业务', filled: false,
      summary: '聚焦数电发票开具、额度与日常用票合规。本板块框架已就位，正式填充内容后续补充（具体征收率优惠与额度规则将在正式填充时核对最新财政部、税务总局公告）。',
      plans: [
        { t: '数电发票基础与开票权限', d: '拟梳理：全面数字化电子发票的赋额制、电子发票服务平台登录与开票员实名授权。' },
        { t: '蓝字发票开具全流程', d: '拟梳理：购买方信息录入、商品和服务税收分类编码选择、备注栏要求与交付方式。' },
        { t: '红字发票与冲红处理', d: '拟梳理：开票有误、销货退回、服务中止时的红冲流程与确认单规则。' },
        { t: '税率/征收率与免税开票', d: '拟梳理：免税与应税的分别核算、专票与普票选择、放弃免税的条件与后果（届时核对最新有效政策期限）。' },
        { t: '发票额度申请与调整', d: '拟梳理：总额度不足时的调整申请、税务核查材料与临时大额用票处理。' },
        { t: '受票、勾选与风险合规', d: '拟梳理：收到发票的真伪查验、入账归档要求、虚开发票法律红线。' }
      ]
    },
    {
      key: 'biz-change', no: '06', name: '执照信息变更业务', filled: false,
      summary: '覆盖执照登记事项与备案事项变更。本板块框架已就位，正式填充将以《经营主体登记提交材料规范（2026年版）》变更部分及对应专项法规为准逐项核验。',
      plans: [
        { t: '变更事项总览与表格选择', d: '拟梳理：哪些属于登记事项变更、哪些属于备案事项、2026 版变更申请书对应表号与材料清单。' },
        { t: '名称、住所与经营范围变更', d: '拟梳理：跨区迁移迁出迁入流程（迁入地一次申请）、名称变更许可联动、经营范围增项许可要求。' },
        { t: '注册资本增资与减资', d: '拟梳理：增资决议与章程修改、减资公告与债权人通知保护程序、简易减资适用条件（正式填充核对法条原文）。' },
        { t: '股东、股权与法代变更', d: '拟梳理：2026 新规下变更股东材料简化、转让所得税申报与税务联动、法代变更与监事/董事调整。' },
        { t: '个体户变更与个转企衔接', d: '拟梳理：变更经营者（含家庭内部变更免清税证明情形）、跨区迁入、个转企直接变更条件与 8 项承诺核对。' },
        { t: '变更后联动更新', d: '拟梳理：银行、税务、社保、公积金、各类经营许可证及平台店铺资质的同步更新清单。' }
      ]
    },
    {
      key: 'biz-cancel', no: '07', name: '注销执照业务', filled: false,
      summary: '覆盖执照退出市场的完整流程与注销后义务。本板块框架已就位，正式填充将对普通注销、简易注销、强制注销等最新规则逐项核验。',
      plans: [
        { t: '注销路径选择：普通 / 简易', d: '拟梳理：简易注销适用范围、负面清单与排除情形、普通注销的完整清算流程（正式填充核对公示天数与材料原文）。' },
        { t: '税务清税与清税证明', d: '拟梳理：清税申报、未办结涉税事项处理、税务即办条件与个体户简易注销免交清税证明的情形。' },
        { t: '清算组、公告与注销申请', d: '拟梳理：公司清算义务与清算组公示、债权人公告、2026 版注销申请书材料与签署简化点。' },
        { t: '银行账户、社保、印章收尾', d: '拟梳理：基本户与一般户注销顺序、社保公积金账户注销、印章缴销或自行封存处理。' },
        { t: '吊销≠注销与异常主体退出', d: '拟梳理：被吊销执照后的清算注销义务、经营异常/严重违法失信状态处理、股东失联与代位注销最新政策（届时专项核实）。' },
        { t: '注销后账簿保存与责任追溯', d: '拟梳理：账簿凭证法定保存年限、简易注销承诺不实的法律责任与恢复登记限制。' }
      ]
    },
    { key: 'tax-calc', no: '08', name: '税务计算', filled: true }
  ];
  var LICENSE_NAMES = { company: '有限公司', individual: '个体工商户' };
  var LICENSE_FULL_NAMES = { company: '有限责任公司', individual: '个体工商户' };
  var REG_SECTION_IDS = ['reg-type', 'reg-steps', 'reg-policy'];

  /* 主菜单卡片一句话说明（仅主菜单使用，不改动 8 个页签与 6 个占位页） */
  var HOME_DESC = {
    reg: '选有限公司还是个体户，照着 6 步把执照办下来。',
    'tax-reg': '领照后 30 天内做一次“信息确认”：个体户、公司分开看，每步配操作截图。',
    'tax-filing': '增值税、企业所得税、经营所得个税按季怎么报、填哪张表。',
    'annual-report': '每年 1–6 月工商年报：怎么填、异常名录怎么移出。',
    invoicing: '数电发票怎么开、红冲、额度不够怎么办。',
    'biz-change': '名称、地址、股东、法人变更，以及个转企怎么衔接。',
    'biz-cancel': '普通注销与简易注销，清税、公告与收尾。',
    'tax-calc': '填营业额与成本，算全年要交多少税、哪里可以合规省。'
  };

  /* ---------- 注册主体对比（极简：责任 / 注册资本 / 适合） ---------- */
  var SUBJECTS = {
    company: {
      name: '有限公司',
      badge: '合伙、投标、融资、做大选它',
      rows: [
        ['责任', '按认缴出资比例承担有限责任，最多赔掉认缴的钱'],
        ['注册资本', '认缴制，5 年内按股份占比把投资款汇入公户'],
        ['适合', '几个人合伙；招投标、接大企业订单；要融资做大']
      ],
      tag: '个体户不能直接当公司股东；公户的钱不能随便转老板私卡。',
      advice: '几个人合伙、要投标签大合同、打算融资做大 → 选有限公司。'
    },
    individual: {
      name: '个体工商户',
      badge: '自己开店、做餐饮、开网店选它',
      rows: [
        ['责任', '经营者本人承担无限责任，欠多少还多少'],
        ['注册资本', '不用填，也不用实缴'],
        ['适合', '一个人或夫妻开店、餐饮、网店，做散客生意']
      ],
      tag: '个体户不能作为股东入股公司。',
      advice: '自己或夫妻开小店、做餐饮、开网店，做散客生意 → 选个体户最省事。'
    }
  };

  /* ---------- 第 2 步向导：三个小问题（只影响材料清单，不影响税额） ---------- */
  var WIZ_QUESTIONS = [
    {
      key: 'venue', label: '经营场地', for: ['individual'],
      options: [{ v: 'physical', t: '有实体店/仓库' }, { v: 'online', t: '纯网店（没有实体场地）' }]
    },
    {
      key: 'form', label: '组成形式', for: ['individual'],
      options: [{ v: 'personal', t: '个人经营' }, { v: 'household', t: '家庭经营' }]
    },
    {
      key: 'help', label: '谁来办', for: ['company', 'individual'],
      options: [{ v: 'self', t: '自己办' }, { v: 'agent', t: '找代办/中介' }]
    }
  ];
  var WIZ_HINTS = {
    venue: { online: '纯网店：用平台出具的“网络经营场所证明”，向经营者住所所在地登记。' },
    form: { household: '家庭经营：要填参加经营的家庭成员信息，全体成员都要签名。' },
    help: { agent: '找代办：要签授权委托书，中介须在登记系统备案代理身份。' }
  };

  /* ---------- 第 2 步：材料清单（按主体 + 向导答案动态筛选） ---------- */
  var MATERIALS = {
    company: [
      { id: 'c-1', title: '全体股东身份证照片', tip: '手机拍正反面；法人股东交营业执照照片' },
      { id: 'c-2', title: '注册地址证明：房产证 + 租赁合同', tip: '自有房只交房产证；园区/挂靠地址让园区或代办提供证明；住宅需有利害关系业主同意' },
      { id: 'c-3', title: '法代、监事、财务负责人、联络员人选及身份证、实名手机号', tip: '股东可兼任；但法代/董事/经理不能兼任监事，小公司可全体股东同意不设监事' },
      { id: 'c-4', title: '公司章程', tip: '系统自动生成模板，全体股东电子签，不用自己写' },
      { id: 'c-5', title: '授权委托书（找代办才要）', tip: '自己办不用；找中介要签协议，中介须在登记系统备案代理身份', when: function (p) { return p.help === 'agent'; } }
    ],
    individual: [
      { id: 'i-1', title: '经营者身份证正反面照片 + 本人实名手机号', tip: '拍清楚，四角都在画面内' },
      { id: 'i-2', title: '经营场所证明：房产证 + 租赁合同', tip: '住宅开店需有利害关系业主同意；餐饮要有实际场地', when: function (p) { return p.venue !== 'online'; } },
      { id: 'i-3', title: '平台出具的“网络经营场所证明”', tip: '纯网店才要：找平台客服或商家后台开；向经营者住所所在地登记', when: function (p) { return p.venue === 'online'; } },
      { id: 'i-4', title: '家庭经营：户口簿/结婚证 + 参加经营家人身份证', tip: '家庭经营才要：全体参加成员都要签名', when: function (p) { return p.form === 'household'; } },
      { id: 'i-agent', title: '授权委托书（找代办才要）', tip: '自己办不用；找中介要签协议，中介须在登记系统备案代理身份', when: function (p) { return p.help === 'agent'; } }
    ]
  };

  /* 领照后再办：注册时不交，不计入材料进度 */
  var LATER_MATERIALS = [
    { title: '餐饮 / 现制现售食品', tip: '拿照后办《食品经营许可证》（需现场核查）；只卖预包装食品做备案即可' },
    { title: '卖烟', tip: '拿照后向烟草专卖局申请《烟草专卖零售许可证》' },
    { title: '招员工', tip: '拿照后办社保登记，并按月代扣代缴员工个税' }
  ];

  /* ---------- 第 3 步：省份与官方入口（链接已逐一实测 HTTP 200） ---------- */
  var PROVINCES = ['北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆', '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆'];
  var OFFICIAL = {
    portal: 'https://gjzwfw.www.gov.cn/',
    tax: 'https://www.chinatax.gov.cn/',
    reg: 'https://dj.samr.gov.cn/'
  };

  /* 第 3 步折叠的“填表照抄卡”：只列最容易填错的字段 */
  var FIELD_CARD = [
    { for: ['company', 'individual'], k: '名称', v: '公司：城市 + 字号 + 行业 + 有限公司（例：杭州晨光商贸有限公司）；个体户：城市 + 字号 + 行业 +（个体工商户），也可以不起名字。先在系统里做名称自主申报，被占用就换备选字号。' },
    { for: ['company', 'individual'], k: '住所 / 经营场所', v: '写到门牌号（如“XX 区 XX 路 88 号 3 楼 305”），和房产证或租赁合同完全一致；住宅改经营要经有利害关系业主一致同意。个体户“经营者住所”和“经营场所”是两栏，别填成一个。' },
    { for: ['company', 'individual'], k: '经营范围', v: '在系统里搜关键词勾选标准条目，例如“商贸服务”“食品销售”“餐饮服务”；按实际主营选，别乱勾许可项目（许可项目要拿照后再办证）。' },
    { for: ['company'], k: '注册资本与出资期限', v: '填认缴总额（写 10 万不丢人，认缴额就是责任上限）。各股东按占比 5 年内缴足；出资期限写“自公司成立之日起 X 年”或起止日期，起始日不能晚于登记日。' },
    { for: ['individual'], k: '经营场所面积 / 从业人数', v: '按实际填（如 60 平方米 / 2 人）。个体户没有注册资本栏，不用填也不用实缴。' },
    { for: ['company', 'individual'], k: '联络员', v: '1–3 名，第 1 名必填；填实名手机号，并在系统里指定 1 人代表公司登录公示系统。' }
  ];

  /* ---------- 6 步实操流程（每步随主体切换） ---------- */
  var STEPS = [
    {
      id: 1, title: '定主体、想好名字', time: '10 分钟',
      goal: '知道选公司还是个体户，准备 2–3 个备选名字',
      body: function (lic) {
        if (lic === 'company') {
          return '<p>公司名称固定四段：<b>城市 + 字号 + 行业 + 有限公司</b>（例：杭州晨光商贸有限公司）。准备 2–3 个备选字号（如“晨光”“晨晖”），提前定好：几个股东、各自认缴出资多少和占比、谁当法代/监事/财务负责人。</p>' +
            '<div class="step-tip">名字被占用就换下一个备选字号；行业写主营业务（贸易、科技、餐饮等）。</div>';
        }
        return '<p>个体户名称格式：<b>城市 + 字号 + 行业 + （个体工商户）</b>，也可以不起名字。准备 2–3 个备选字号，想清楚选“个人经营”还是“家庭经营”（家庭经营要填参加经营家人信息并共同签名）。</p>' +
          '<div class="step-tip">名字被占用就换下一个备选字号；个体户名字里要有“（个体工商户）”四个字。</div>';
      }
    },
    {
      id: 2, title: '按清单备齐材料', time: '半天', mats: true,
      goal: '回答问题后照着清单拍照收集，只准备你真正要交的'
    },
    {
      id: 3, title: '网上填报设立申请', time: '20–30 分钟',
      goal: '先选省份，从官方入口进去一次填完，不用跑窗口',
      body: function (lic) {
        var box = '<div class="prov-box">' +
          '<label class="prov-label" for="regProvince">先选你所在省份</label>' +
          '<select id="regProvince" class="no-print"><option value="">请选择…</option>' +
            PROVINCES.map(function (p) { return '<option value="' + p + '"' + (state.province === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select>' +
          '<div class="prov-links">' +
            '<a class="prov-link" href="' + OFFICIAL.portal + '" target="_blank" rel="noopener noreferrer">国家政务服务平台 ↗</a>' +
            '<a class="prov-link" href="' + OFFICIAL.tax + '" target="_blank" rel="noopener noreferrer">国家税务总局官网（选本省电子税务局）↗</a>' +
            '<a class="prov-link" href="' + OFFICIAL.reg + '" target="_blank" rel="noopener noreferrer">全国经营主体登记注册服务网 ↗</a>' +
          '</div>' +
          '<p class="prov-print" id="regProvPrint">' + escapeHtml(provinceSummary()) + '</p>' +
          '<p class="prov-hint">打开政务服务网后，在页面顶部把地区切换到你所在省份，找“企业开办一网通办 / 企业设立登记”；电子税务局可从国家税务总局官网首页选择本省进入。</p>' +
        '</div>';
        var stepsHtml;
        if (lic === 'company') {
          stepsHtml = '<ol>' +
            '<li>从上面的官方入口进入你所在省份的“政务服务网 / 企业开办一网通办”，用本人实名账号登录。</li>' +
            '<li>点“企业设立登记”→ 先做名称自主申报，输入备选字号。</li>' +
            '<li>填地址（写到门牌号，和房产证/租赁合同一致）；经营范围搜关键词勾选（如“商贸服务”“食品销售”）。</li>' +
            '<li>填股东及出资比例、注册资本、法代、监事、联络员（可由全体股东同意不设监事）。</li>' +
            '<li>上传身份证、地址证明照片 → 纸质执照选“邮寄”或“自取”，同时申领电子执照 → 提交。</li>' +
            '</ol>' +
            '<div class="step-tip">注册资本要和各股东认缴能力匹配（写 10 万不丢人，别随手写 1000 万，认缴额度就是责任上限，且 5 年内要实缴到位）；经营范围按实际主营选，别乱勾许可项目。</div>';
        } else {
          stepsHtml = '<ol>' +
            '<li>从上面的官方入口进入你所在省份的“政务服务网 / 企业开办一网通办”，用本人实名账号登录。</li>' +
            '<li>点“个体工商户设立登记”→ 先做名称自主申报，输入备选字号（也可以不要名称）。</li>' +
            '<li>填经营场所地址（写到门牌号，和房产证/租赁合同一致）、经营场所面积、从业人数；经营范围搜关键词勾选（如“餐饮服务”“食品销售”）。</li>' +
            '<li>填经营者、联络员信息；个体户<b>没有注册资本栏，不用填</b>。</li>' +
            '<li>上传身份证、地址证明照片 → 纸质执照选“邮寄”或“自取”，同时申领电子执照 → 提交。</li>' +
            '</ol>' +
            '<div class="step-tip">“经营者住所”和“经营场所”是两栏，别填成一个；纯网店向经营者住所所在地登记；经营范围按实际主营选。</div>';
        }
        var cardRows = FIELD_CARD.filter(function (f) { return f.for.indexOf(lic) >= 0; }).map(function (f) {
          return '<tr><th>' + escapeHtml(f.k) + '</th><td>' + escapeHtml(f.v) + '</td></tr>';
        }).join('');
        var card = '<details class="reg-field-card no-print"><summary>填表照抄卡（最容易填错的 ' + FIELD_CARD.filter(function (f) { return f.for.indexOf(lic) >= 0; }).length + ' 项，点开看）</summary>' +
          '<table class="field-card-table"><tbody>' + cardRows + '</tbody></table></details>';
        return box + stepsHtml + card;
      }
    },
    {
      id: 4, title: '实名刷脸 + 电子签名', time: '10 分钟',
      goal: '所有涉及人员在各自手机上扫脸、签名，然后提交',
      body: function (lic) {
        var who = lic === 'company'
          ? '全体股东 + 法代 + 监事 + 联络员 + 经办人'
          : '经营者 + 联络员（家庭经营全体参加成员）';
        return '<p>提交后系统会发短信或二维码，需签名人员：<b>' + who + '</b>。</p>' +
          '<ul><li>把链接/二维码转给对应的人，各自用本人手机扫码刷脸、电子签名。</li>' +
          '<li>全部签完后回到申请页面点提交，等待审核。</li></ul>' +
          '<div class="step-tip">必须本人签，不要替签；股东有老人或外地人员的，提前教好手机操作。</div>';
      }
    },
    {
      id: 5, title: '等审核、领执照', time: '1–3 个工作日',
      goal: '通过后拿到电子执照和纸质执照',
      body: function (lic) {
        var who = lic === 'individual' ? '经营者' : '法定代表人';
        return '<ul>' +
          '<li><b>时限：</b>材料齐全当场办结，一般 3 个工作日内（复杂最多再延 3 天），设立登记不收费。</li>' +
          '<li><b>领电子执照：</b>' + who + '在微信/支付宝搜“电子营业执照”小程序，本人刷脸下载，立刻可用。</li>' +
          '<li><b>领纸质执照：</b>按提交时选的“邮寄”或到政务大厅自取。</li>' +
          '<li><b>被退回补正：</b>按短信提示改（最常见：地址证明照片糊、经营范围选错、身份证过期），改完重交即可。</li>' +
          '</ul>';
      }
    },
    {
      id: 6, title: '领照后 30 天内必办这几件事', time: '按顺序办',
      goal: '刻章、税务报到、开户、后置许可，别领完照就不管',
      body: function (lic) {
        if (lic === 'company') {
          return '<ol>' +
            '<li><b>刻章（1 天）：</b>公章、财务章、法代章。</li>' +
            '<li><b>税务报到（领照 30 天内）：</b>登录电子税务局 →「一照一码户信息确认」→ 签三方扣税协议；带执照、法代/财务身份证、银行卡。之后没收入也要按期零申报。</li>' +
            '<li><b>开对公账户（建议办）：</b>带执照、公章、法代身份证去银行开户；各股东按占比把认缴投资款从个人卡汇入公户，备注“投资款”。</li>' +
            '<li><b>办后置许可（要经营才办）：</b>餐饮办《食品经营许可证》（需现场核查）；卖烟办烟草证；只卖预包装食品做备案；招人办社保登记。</li>' +
            '<li><b>明年 1–6 月报年报：</b>登录国家企业信用信息公示系统报送（刚领照当年不用报）。</li>' +
            '</ol>' +
            '<div class="step-warn"><b>公司特别注意：公户上的钱不能随意转到老板个人卡。</b>对公账户的钱属于公司，不是老板个人的。只有“有合理理由”才能转私户，例如：① 发工资（有工资表、签劳动合同、按个税申报）；② 报销费用（有真实发票：差旅、采购、办公用品）；③ 还借款（须有当初的借款协议和转账记录，写清“借款”）；④ 支付合法的服务费/货款给对方个人，有合同有发票；⑤ 给股东分红——要依法代扣代缴 <b>20% 股息红利个税</b>。没有真实理由把钱转给自己，税务上会被当作“分红”，照样补 20% 个税，还可能被认定抽逃出资或公私财产混同。</div>' + goCalcLink();
        }
        return '<ol>' +
          '<li><b>刻章（1 天）：</b>个体户至少刻公章；餐饮等需要开票的再刻发票章、财务章。</li>' +
          '<li><b>税务报到（领照 30 天内）：</b>登录电子税务局 →「一照一码户信息确认」→ 签三方扣税协议；带执照、经营者身份证、银行卡。之后没收入也要按期零申报。</li>' +
          '<li><b>开对公账户（可选）：</b>个体户可以用经营者个人银行卡收付；要开就带执照、公章、经营者身份证去银行。</li>' +
          '<li><b>办后置许可（要经营才办）：</b>餐饮办《食品经营许可证》（需现场核查）；卖烟办烟草证；只卖预包装食品做备案；招人办社保登记。</li>' +
          '<li><b>明年 1–6 月报年报：</b>登录国家企业信用信息公示系统报送（刚领照当年不用报）。</li>' +
          '</ol>' + goCalcLink();
      }
    }
  ];

  function goCalcLink() {
    return '<p class="step-go-calc no-print"><button type="button" class="btn-text reg-go-calc" data-go-calc="1">带着当前主体去 08 测算税费 →</button></p>';
  }

  /* ---------- 政策依据（仅作引用，7 条） ---------- */
  var REFS = [
    { doc: '国市监注发〔2026〕5号', note: '《登记文书规范 / 提交材料规范（2026年版）》· 2026-05-01 施行 → 材料与表格', url: 'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/djzcj/art/2026/art_3321d681741f48cfa3a8e6ef4b15cccd.html' },
    { doc: '《公司法》第 47 条、第 23 条', note: '2024-07-01 施行 → 认缴出资 5 年内缴足；一人公司财产混同承担连带责任', url: 'https://www.gov.cn/yaowen/liebiao/202312/content_6923390.htm' },
    { doc: '总局令第 103 号', note: '《个体工商户登记管理规定》· 2025-07-15 施行 → 个体户名称、住所、经营场所', url: 'https://www.gov.cn/gongbao/2025/issue_12206/202508/content_7035427.html' },
    { doc: '国务院令 784 号 / 总局令 95 号', note: '注册资本登记管理实施办法 → 住所证明、存量过渡', url: 'https://www.gov.cn/zhengce/content/202407/content_6960376.htm' },
    { doc: '总局令第 82 号', note: '《企业名称登记管理规定实施办法》→ 名称四段式与后缀规范', url: 'https://www.gov.cn/gongbao/2023/issue_10806/202311/content_6913825.html' },
    { doc: '《税收征管法》第 15 条', note: '领照 30 日内办理税务登记（一照一码户信息确认）', url: 'https://fgk.chinatax.gov.cn/zcfgk/c100009/c5195081/content.html' },
    { doc: '总局令第 78 号', note: '《食品经营许可和备案管理办法》→ 食品许可与预包装备案', url: 'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_91a91c26ae464a2f898952d5b84f62c6.html' }
  ];

  /* ---------- 应用内部状态 ---------- */
  var state = {
    module: 'home',
    lastVisited: '',
    license: 'individual',
    openSteps: { 1: true },
    done: {},
    checked: { company: [], individual: [] },
    profile: { venue: 'physical', form: 'personal', help: 'self' },
    province: '',
    trSubject: 'individual'
  };

  var printBackup = null;
  var trPrintBackup = null;
  var regSpyTicking = false;

  function loadSaved() {
    var lic = safeGet(STORAGE_LICENSE);
    if (lic === 'company' || lic === 'individual') state.license = lic;

    ['company', 'individual'].forEach(function (k) { state.checked[k] = []; });
    try {
      var raw = JSON.parse(safeGet(STORAGE_MATERIALS) || '{}');
      ['company', 'individual'].forEach(function (k) {
        if (raw && Array.isArray(raw[k])) {
          var validIds = MATERIALS[k].map(function (m) { return m.id; });
          state.checked[k] = raw[k].filter(function (id) { return validIds.indexOf(id) >= 0; });
        }
      });
    } catch (e) { /* 忽略损坏缓存 */ }

    try {
      var savedOpen = JSON.parse(safeGet(STORAGE_STEPS_OPEN) || 'null');
      if (savedOpen && typeof savedOpen === 'object') {
        STEPS.forEach(function (st) {
          if (typeof savedOpen[st.id] === 'boolean') state.openSteps[st.id] = savedOpen[st.id];
        });
      }
    } catch (e) { /* 忽略 */ }

    try {
      var savedDone = JSON.parse(safeGet(STORAGE_DONE) || 'null');
      if (savedDone && typeof savedDone === 'object') {
        STEPS.forEach(function (st) { if (savedDone[st.id]) state.done[st.id] = true; });
      }
    } catch (e) { /* 忽略 */ }

    try {
      var prof = JSON.parse(safeGet(STORAGE_PROFILE) || 'null');
      if (prof && typeof prof === 'object') {
        if (prof.venue === 'online' || prof.venue === 'physical') state.profile.venue = prof.venue;
        if (prof.form === 'household' || prof.form === 'personal') state.profile.form = prof.form;
        if (prof.help === 'agent' || prof.help === 'self') state.profile.help = prof.help;
      }
    } catch (e) { /* 忽略 */ }

    var prov = safeGet(STORAGE_PROVINCE);
    if (prov && PROVINCES.indexOf(prov) >= 0) state.province = prov;

    var trs = safeGet(STORAGE_TR_SUBJECT);
    if (trs === 'company' || trs === 'individual') state.trSubject = trs;

    var m = safeGet(STORAGE_MODULE);
    if (m && MODULES.some(function (mod) { return mod.key === m; })) state.lastVisited = m;
  }

  function saveChecked() {
    safeSet(STORAGE_MATERIALS, JSON.stringify({ company: state.checked.company, individual: state.checked.individual }));
  }
  function saveOpenSteps() {
    safeSet(STORAGE_STEPS_OPEN, JSON.stringify(state.openSteps));
  }
  function saveDone() {
    safeSet(STORAGE_DONE, JSON.stringify(state.done));
  }
  function saveProfile() {
    safeSet(STORAGE_PROFILE, JSON.stringify(state.profile));
  }
  function saveProvince() {
    safeSet(STORAGE_PROVINCE, state.province);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------- 注册向导辅助 ---------- */
  function effectiveProfile(lic) {
    if (lic === 'company') {
      return { venue: 'physical', form: 'personal', help: state.profile.help === 'agent' ? 'agent' : 'self' };
    }
    return {
      venue: state.profile.venue === 'online' ? 'online' : 'physical',
      form: state.profile.form === 'household' ? 'household' : 'personal',
      help: state.profile.help === 'agent' ? 'agent' : 'self'
    };
  }
  function applicableMaterials(lic) {
    var p = effectiveProfile(lic);
    return MATERIALS[lic].filter(function (m) { return !m.when || m.when(p); });
  }
  function provinceSummary() {
    var p = state.province;
    if (p) return '当前选择：' + p + '。打开官方入口后，在页面顶部把地区切换到「' + p + '」，或直接搜索「' + p + ' 企业开办一网通办」「' + p + ' 电子税务局」。';
    return '尚未选择省份：打开后请在页面顶部选择你所在省份，或搜索「你所在省 企业开办一网通办」「你所在省 电子税务局」。';
  }

  /* ---------- 板块切换与路由 ---------- */
  function resolveModuleFromHash(hash) {
    var h = (hash || '').replace(/^#/, '');
    if (!h) return { module: null, sectionId: null };
    if (h === 'home') return { module: 'home', sectionId: null };
    if (MODULES.some(function (m) { return m.key === h; })) return { module: h, sectionId: null };
    // 兼容旧注册板块锚点（已合并进 6 步流程）
    var legacy = { 'reg-materials': 'reg-steps', 'reg-fields': 'reg-steps', 'reg-capital': 'reg-steps', 'reg-flow': 'reg-steps', 'reg-pitfalls': 'reg-steps' };
    if (legacy[h]) return { module: 'reg', sectionId: legacy[h] };
    if (REG_SECTION_IDS.indexOf(h) >= 0) return { module: 'reg', sectionId: h };
    // 旧 #top 不再跳到税务计算
    var taxAnchors = ['calculator', 'results', 'sec-business', 'sec-revenue', 'sec-cost', 'sec-tax', 'summaryCard', 'billCard', 'adviceCard', 'filingCard', 'policyCard', 'modeCard', 'plannerCard'];
    if (taxAnchors.indexOf(h) >= 0) return { module: 'tax-calc', sectionId: h };
    return { module: null, sectionId: null };
  }

  function scrollActiveTabIntoView() {
    var bar = document.querySelector('.module-bar-inner');
    var active = bar ? bar.querySelector('.module-tab.active') : null;
    if (!bar || !active) return;
    try {
      var b = bar.getBoundingClientRect();
      var r = active.getBoundingClientRect();
      var target = bar.scrollLeft + (r.left - b.left) - (b.width - r.width) / 2;
      bar.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
    } catch (e) { /* 忽略 */ }
  }

  function switchModule(key, opts) {
    opts = opts || {};
    var valid = key === 'home' || MODULES.some(function (m) { return m.key === key; });
    if (!valid) key = 'home';
    state.module = key;
    document.body.setAttribute('data-active-module', key);
    if (key !== 'home') {
      state.lastVisited = key;
      safeSet(STORAGE_MODULE, key);
    }

    qa('.module-tab').forEach(function (btn) {
      var on = btn.getAttribute('data-module-tab') === key;
      btn.classList.toggle('active', on);
      if (on) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
      var modCfg = MODULES.filter(function (m) { return m.key === btn.getAttribute('data-module-tab'); })[0];
      btn.classList.toggle('is-filled', !!(modCfg && modCfg.filled));
    });

    if ($('homeView')) $('homeView').hidden = key !== 'home';
    $('taxCalcView').hidden = key !== 'tax-calc';
    $('regView').hidden = key !== 'reg';
    if ($('taxRegView')) $('taxRegView').hidden = key !== 'tax-reg';
    var isPlaceholder = key !== 'tax-calc' && key !== 'reg' && key !== 'tax-reg' && key !== 'home';
    $('placeholderView').hidden = !isPlaceholder;
    if ($('moduleBar')) $('moduleBar').hidden = key === 'home';

    if ($('taxCalcTopnav')) $('taxCalcTopnav').hidden = key !== 'tax-calc';
    if ($('regTopnav')) $('regTopnav').hidden = key !== 'reg';
    if ($('taxRegTopnav')) $('taxRegTopnav').hidden = key !== 'tax-reg';
    if (key !== 'tax-reg') closeTrLightbox();

    var skip = document.querySelector('.skip-link');
    if (skip) {
      if (key === 'tax-calc') { skip.setAttribute('href', '#calculator'); skip.textContent = '跳到测算区域'; }
      else if (key === 'reg') { skip.setAttribute('href', '#reg-type'); skip.textContent = '跳到注册执照内容'; }
      else if (key === 'tax-reg') { skip.setAttribute('href', '#tr-start'); skip.textContent = '跳到税务登记内容'; }
      else if (key === 'home') { skip.setAttribute('href', '#homeGrid'); skip.textContent = '跳到板块入口'; }
      else { skip.setAttribute('href', '#placeholderView'); skip.textContent = '跳到当前板块内容'; }
    }

    if (key === 'home') renderHome();
    if (isPlaceholder) renderPlaceholder(key);

    if (opts.history === 'push') {
      try { history.pushState({ module: key }, '', '#' + key); } catch (e) { /* file:// 等受限场景忽略 */ }
    } else if (opts.history !== 'none') {
      try { history.replaceState({ module: key }, '', '#' + key); } catch (e) { /* 忽略 */ }
    }

    if (!opts.keepScroll) {
      window.scrollTo({ top: 0, behavior: opts.instant ? 'auto' : 'smooth' });
    }
    if (key !== 'home') scrollActiveTabIntoView();
  }

  function scrollToId(id) {
    var el = $(id);
    if (!el) return;
    var topbarH = document.querySelector('.topbar') ? document.querySelector('.topbar').offsetHeight : 52;
    var extra = (state.module === 'reg' && window.innerWidth <= 1060) ? 58 : 14;
    var targetTop = Math.max(0, window.scrollY + el.getBoundingClientRect().top - topbarH - extra);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  }

  function setActiveRegNav(id) {
    qa('#regRail .rail-link').forEach(function (a) {
      var on = a.getAttribute('data-reg-section') === id;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    var activeLink = document.querySelector('#regRail .rail-link.active');
    if (activeLink && window.innerWidth <= 1060) {
      var rail = $('regRail');
      var left = activeLink.offsetLeft - rail.clientWidth / 2 + activeLink.offsetWidth / 2;
      rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    }
    qa('#regTopnav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('href') === '#' + id);
    });
  }

  function computeActiveRegSection() {
    var line = window.innerWidth <= 1060 ? 180 : 150;
    var chosen = REG_SECTION_IDS[0];
    REG_SECTION_IDS.forEach(function (id) {
      var el = $(id);
      if (el && el.getBoundingClientRect().top <= line) chosen = id;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 16) {
      chosen = REG_SECTION_IDS[REG_SECTION_IDS.length - 1];
    }
    return chosen;
  }

  function setupRegNav() {
    qa('[data-reg-section]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var id = a.getAttribute('data-reg-section');
        if (id === 'reg-policy' && $('regPolicyDetails')) $('regPolicyDetails').open = true;
        setActiveRegNav(id);
        scrollToId(id);
      });
    });
    qa('#regTopnav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (state.module !== 'reg') switchModule('reg', { history: 'push', keepScroll: true });
        var id = (a.getAttribute('href') || '').replace('#', '');
        if (id === 'reg-policy' && $('regPolicyDetails')) $('regPolicyDetails').open = true;
        setActiveRegNav(id);
        scrollToId(id);
      });
    });
    qa('.reg-jump-btn').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var id = a.getAttribute('data-jump-target');
        setActiveRegNav(id);
        scrollToId(id);
      });
    });

    window.addEventListener('scroll', function () {
      if (state.module !== 'reg' || regSpyTicking) return;
      regSpyTicking = true;
      requestAnimationFrame(function () {
        regSpyTicking = false;
        if (state.module !== 'reg') return;
        setActiveRegNav(computeActiveRegSection());
      });
    }, { passive: true });
  }

  /* ---------- 主体切换与联动渲染 ---------- */
  function setRegLicense(lic) {
    if (!SUBJECTS[lic]) lic = 'company';
    state.license = lic;
    safeSet(STORAGE_LICENSE, lic);

    qa('#regLicenseSeg .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-license') === lic;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    renderLicenseCards();
    renderSteps();
  }

  function setProfile(key, val) {
    if (key === 'venue' && (val === 'physical' || val === 'online')) state.profile.venue = val;
    if (key === 'form' && (val === 'personal' || val === 'household')) state.profile.form = val;
    if (key === 'help' && (val === 'self' || val === 'agent')) state.profile.help = val;
    saveProfile();
  }

  /* ---------- 02 税务登记：主体切换 / 截图放大 / 页内导航 ---------- */
  function setTrSubject(key) {
    if (key !== 'company') key = 'individual';
    state.trSubject = key;
    safeSet(STORAGE_TR_SUBJECT, key);
    var ind = $('tr-board-individual'), co = $('tr-board-company');
    if (ind) ind.hidden = key !== 'individual';
    if (co) co.hidden = key !== 'company';
    qa('#trSubjectSeg .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-tr-board') === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function openTrLightbox(src, alt) {
    var lb = $('trLightbox');
    if (!lb || !src) return;
    var img = lb.querySelector('img');
    img.src = src;
    img.alt = alt || '操作截图';
    lb.hidden = false;
    document.body.classList.add('tr-lb-open');
    var closeBtn = $('trLightboxClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeTrLightbox() {
    var lb = $('trLightbox');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    var img = lb.querySelector('img');
    if (img) img.removeAttribute('src');
    document.body.classList.remove('tr-lb-open');
  }

  function scrollToEl(el) {
    if (!el) return;
    var topbarH = document.querySelector('.topbar') ? document.querySelector('.topbar').offsetHeight : 52;
    var targetTop = Math.max(0, window.scrollY + el.getBoundingClientRect().top - topbarH - 14);
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  }

  function setupTrNav() {
    qa('#taxRegTopnav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var target = a.getAttribute('data-tr-target');
        if (target === 'steps') {
          var board = document.querySelector('.tr-panel:not([hidden]) .tr-steps-card');
          if (board) scrollToEl(board);
        } else if (target === 'special') {
          var d = $('trSpecialFold');
          if (d) { d.open = true; scrollToEl(d.closest('section') || d); }
        } else if (target === 'policy') {
          var p = $('trPolicyDetails');
          if (p) { p.open = true; scrollToEl(p.closest('section') || p); }
        }
      });
    });
  }

  function renderLicenseCards() {
    var keys = ['individual', 'company'];
    $('licenseCards').innerHTML = keys.map(function (k) {
      var s = SUBJECTS[k], on = k === state.license;
      return '<div class="license-card' + (on ? ' on' : '') + '" data-license-card="' + k + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" tabindex="' + (on ? 0 : -1) + '">' +
        '<div class="lc-head"><span class="lc-name">' + escapeHtml(s.name) + '</span>' +
          (on ? '<span class="lc-cur">当前</span>' : '<span class="lc-switch">点击切换</span>') + '</div>' +
        '<div class="lc-badge">' + escapeHtml(s.badge) + '</div>' +
        s.rows.map(function (r) {
          return '<div class="lc-row"><span class="lc-k">' + escapeHtml(r[0]) + '</span><span class="lc-v">' + escapeHtml(r[1]) + '</span></div>';
        }).join('') +
        '<div class="lc-tag">' + escapeHtml(s.tag) + '</div>' +
      '</div>';
    }).join('');
    $('licenseAdvice').textContent = SUBJECTS[state.license].advice;
  }

  function renderWizard(lic) {
    var p = effectiveProfile(lic);
    var html = '<div class="reg-wizard no-print">' +
      '<p class="reg-wizard-title">先点选下面几个问题，材料清单只列出你真正要交的</p>';
    WIZ_QUESTIONS.forEach(function (q) {
      if (q.for.indexOf(lic) < 0) return;
      var opts = q.options.map(function (o) {
        var on = p[q.key] === o.v;
        return '<button type="button" class="chip wiz-chip' + (on ? ' active' : '') + '" data-wiz-key="' + q.key + '" data-wiz-val="' + o.v + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + escapeHtml(o.t) + '</button>';
      }).join('');
      html += '<div class="wiz-row"><span class="wiz-label">' + escapeHtml(q.label) + '</span><div class="wiz-opts" role="group" aria-label="' + escapeHtml(q.label) + '">' + opts + '</div></div>';
      var hint = WIZ_HINTS[q.key] && WIZ_HINTS[q.key][p[q.key]];
      if (hint) html += '<p class="wiz-hint">' + escapeHtml(hint) + '</p>';
    });
    if (lic === 'company') {
      html += '<p class="wiz-hint">公司必须有注册地址（不能用平台网络场所）；个体户才有个人经营 / 家庭经营之分。</p>';
    }
    html += '</div>';
    return html;
  }

  function renderMaterialList(lic) {
    var mats = applicableMaterials(lic);
    var doneList = state.checked[lic];
    var cnt = 0;
    var rows = mats.map(function (m) {
      var on = doneList.indexOf(m.id) >= 0;
      if (on) cnt++;
      return '<label class="step-mat"><input type="checkbox" data-mat-check="' + m.id + '"' + (on ? ' checked' : '') + ' aria-label="标记已备妥：' + escapeHtml(m.title) + '">' +
        '<span><b>' + escapeHtml(m.title) + '</b><small>' + escapeHtml(m.tip) + '</small></span></label>';
    }).join('');
    var allDone = cnt === mats.length && mats.length > 0;
    return '<p class="step-mat-sum">当前主体：' + LICENSE_NAMES[lic] + ' · 按你的答案共需准备 <b>' + mats.length + '</b> 项，已备 <b id="regMatCount">' + cnt + '</b> / <b id="regMatTotal">' + mats.length + '</b> 项（点一下打勾，进度只存本机）</p>' +
      rows +
      (allDone ? '<p class="step-mat-done">材料都齐了，可以进入第 3 步网上填报。</p>' : '') +
      '<div class="step-tip">照片要求：身份证拍全四角、不反光；线上一般直接传照片，数据能核验的免交纸质件；找代办别把身份证原件长期交出去。</div>' +
      '<div class="step-later"><h5>领照后再办（注册时不交，不计入上面的进度）</h5><ul>' +
        LATER_MATERIALS.map(function (x) { return '<li><b>' + escapeHtml(x.title) + '</b>：' + escapeHtml(x.tip) + '</li>'; }).join('') +
      '</ul></div>' +
      '<div class="step-mat-actions no-print"><button type="button" class="btn-text" id="regCopyMaterials">复制材料清单</button><button type="button" class="btn-text" id="regResetMatChecks">清空勾选</button></div>';
  }

  function stepDoneBar(st) {
    var done = !!state.done[st.id];
    var last = st.id === STEPS.length;
    var label = done ? '已完成 · 点击撤销标记' : (last ? '这一步办完了，标记为已完成' : '这一步办完了，下一步 →');
    return '<div class="step-done no-print"><button type="button" class="step-done-btn' + (done ? ' is-done' : '') + '" data-step-done="' + st.id + '">' + label + '</button></div>';
  }

  function renderSteps() {
    var lic = state.license;
    var doneCount = STEPS.filter(function (st) { return !!state.done[st.id]; }).length;
    var html = '<p class="reg-progress" id="regStepProgress">已办完 <b>' + doneCount + '</b> / ' + STEPS.length + ' 步' +
      (doneCount === 0 ? '　从第 1 步开始，每步最多 20 分钟。' : (doneCount === STEPS.length ? '　6 步全部完成。' : '　按顺序往下做即可。')) + '</p>';

    html += STEPS.map(function (st) {
      var open = !!state.openSteps[st.id];
      var done = !!state.done[st.id];
      var bodyHtml = '';
      if (open) {
        if (st.mats) {
          bodyHtml = '<div class="step-body">' + renderWizard(lic) + renderMaterialList(lic) + stepDoneBar(st) + '</div>';
        } else {
          bodyHtml = '<div class="step-body">' + st.body(lic) + stepDoneBar(st) + '</div>';
        }
      }
      var controls = '';
      return '<div class="step-item' + (open ? ' open' : '') + (done ? ' done' : '') + '" id="reg-step-' + st.id + '" data-step-item="' + st.id + '">' +
        '<button type="button" class="step-head" data-step-toggle="' + st.id + '" aria-expanded="' + open + '"' + (open ? ' aria-controls="stepBody' + st.id + '"' : '') + '>' +
          '<span class="step-no"' + (done ? ' aria-label="已完成"' : '') + '>' + (done ? '✓' : st.id) + '</span>' +
          '<span class="step-head-main"><span class="step-title">' + st.title + '</span><span class="step-goal">' + st.goal + '</span></span>' +
          '<span class="step-time">' + st.time + '</span>' +
          '<span class="step-plus" aria-hidden="true">' + (open ? '−' : '+') + '</span>' +
        '</button>' +
        (open ? '<div id="stepBody' + st.id + '">' + bodyHtml + '</div>' : '') +
      '</div>';
    }).join('');

    $('regSteps').innerHTML = html;
  }

  function hostOf(url) {
    return String(url || '').replace(/^https?:\/\//, '').split('/')[0];
  }

  function renderPolicyRefs() {
    $('regPolicyList').innerHTML = REFS.map(function (r) {
      return '<div class="policy-ref-item">' +
        '<strong>' + escapeHtml(r.doc) + '</strong>' +
        '<span>' + escapeHtml(r.note) + '</span>' +
        '<a href="' + r.url + '" target="_blank" rel="noopener noreferrer">官方原文 <span class="policy-domain">（' + escapeHtml(hostOf(r.url)) + '）</span></a>' +
      '</div>';
    }).join('');
  }

  /* ---------- 主菜单 ---------- */
  function renderHome() {
    var grid = $('homeGrid');
    if (!grid) return;
    var last = state.lastVisited;
    grid.innerHTML = MODULES.map(function (m) {
      var ready = !!m.filled;
      return '<button type="button" class="home-card' + (ready ? ' is-ready' : '') + '" data-home-module="' + m.key + '">' +
        '<span class="home-card-top"><span class="home-card-no">' + m.no + '</span><span class="home-card-status">' + (ready ? '可直接使用' : '框架已建 · 内容完善中') + '</span></span>' +
        '<span class="home-card-name">' + escapeHtml(m.name) + '</span>' +
        '<span class="home-card-desc">' + escapeHtml(HOME_DESC[m.key] || '') + '</span>' +
        (last === m.key ? '<span class="home-card-last">上次查看</span>' : '') +
        '<span class="home-card-go">进入 →</span>' +
      '</button>';
    }).join('');
  }

  /* ---------- 占位板块渲染 ---------- */
  function renderPlaceholder(key) {
    var mod = MODULES.filter(function (m) { return m.key === key; })[0];
    if (!mod || mod.filled) return;

    var planHtml = mod.plans.map(function (p, i) {
      return '<li><strong>' + (i + 1) + ' · ' + escapeHtml(p.t) + '</strong><span>' + escapeHtml(p.d) + '</span></li>';
    }).join('');

    $('placeholderView').innerHTML =
      '<div class="placeholder-wrap">' +
        '<article class="card ph-card">' +
          '<div class="ph-head">' +
            '<div><p class="ph-no">业务板块 ' + mod.no + ' / 08</p><h1>' + escapeHtml(mod.name) + '</h1></div>' +
            '<span class="ph-status-pill">框架已就位 · 内容待补充</span>' +
          '</div>' +
          '<p class="ph-desc">' + escapeHtml(mod.summary) + '</p>' +
          '<div class="ph-plan-box">' +
            '<h2>拟定填充内容目录</h2>' +
            '<p class="ph-plan-sub">以下为后续内容填充的规划目录（尚未完成逐项政策原文核验，暂不作为现行办理操作细则；正式填充时将像「注册执照」板块一样标注文号与官方原文链接）。</p>' +
            '<ul class="ph-plan-grid">' + planHtml + '</ul>' +
          '</div>' +
          '<div class="ph-cross-box">' +
            '<p>当前可用的已核验内容：可直接前往「注册执照」按 6 步办理指南查看，或前往「税务计算」测算现有小规模纳税人的全年税费。</p>' +
            '<div class="placeholder-actions">' +
              '<button type="button" class="ph-primary" data-ph-action="tax-calc">前往「税务计算」测算税费</button>' +
              '<button type="button" data-ph-action="reg">返回「注册执照」板块</button>' +
            '</div>' +
          '</div>' +
        '</article>' +
      '</div>';

    qa('[data-ph-action]', $('placeholderView')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-ph-action');
        if (act === 'tax-calc') goToTaxCalc(state.license);
        else switchModule(act, { history: 'push' });
      });
    });
  }

  /* ---------- 跨板块：带着当前主体去测算 ---------- */
  function goToTaxCalc(lic) {
    switchModule('tax-calc', { history: 'push' });
    if (window.QingshisuanTax && window.QingshisuanTax.setLicense) {
      window.QingshisuanTax.setLicense(lic === 'company' ? 'company' : 'individual');
    }
  }

  /* ---------- 材料清单复制 ---------- */
  function copyMaterials() {
    var lic = state.license;
    var mats = applicableMaterials(lic);
    var done = state.checked[lic];
    var lines = [];
    lines.push('【轻税算 · 注册执照材料清单】主体：' + LICENSE_FULL_NAMES[lic]);
    lines.push('依据：国市监注发〔2026〕5号《经营主体登记提交材料规范（2026年版）》（2026-05-01 起施行）');
    lines.push('');
    lines.push('一、现在要准备的注册材料（' + mats.length + ' 项）');
    mats.forEach(function (m, i) {
      var mark = done.indexOf(m.id) >= 0 ? '[已备妥]' : '[未备妥]';
      lines.push((i + 1) + '. ' + mark + ' ' + m.title + ' —— ' + m.tip);
    });
    lines.push('', '二、领照后再办（注册时不交，不计入材料进度）');
    LATER_MATERIALS.forEach(function (x, i) { lines.push((i + 1) + '. ' + x.title + ' —— ' + x.tip); });
    lines.push('', '照片要求：身份证拍全四角、不反光；线上一般传照片，数据能核验的免交纸质件。');
    var text = lines.join('\n');

    function fallbackCopy() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? '材料清单已复制到剪贴板' : '浏览器限制自动复制，请手动复制或打印');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('材料清单已复制到剪贴板'); }, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  /* ---------- 打印：注册指南自动展开全部步骤与政策引用 ---------- */
  function setupPrintForModules() {
    window.addEventListener('beforeprint', function () {
      if (state.module === 'tax-calc' || state.module === 'home') return;
      if (printBackup) return;
      printBackup = {
        title: document.title,
        openSteps: Object.assign({}, state.openSteps),
        policyOpen: $('regPolicyDetails') ? $('regPolicyDetails').open : false
      };
      if (state.module === 'reg') {
        STEPS.forEach(function (st) { state.openSteps[st.id] = true; });
        renderSteps();
        if ($('regPolicyDetails')) $('regPolicyDetails').open = true;
        document.title = '轻税算-注册执照办理指南-' + LICENSE_NAMES[state.license];
      } else if (state.module === 'tax-reg') {
        trPrintBackup = qa('#taxRegView details').map(function (d) { return { d: d, open: d.open }; });
        trPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-税务登记指南-' + (state.trSubject === 'company' ? '有限公司' : '个体工商户');
      } else {
        var cur = MODULES.filter(function (m) { return m.key === state.module; })[0];
        document.title = '轻税算-' + (cur ? cur.name : '');
      }
    });

    window.addEventListener('afterprint', function () {
      if (!printBackup) return;
      var b = printBackup;
      printBackup = null;
      document.title = b.title;
      if (state.module === 'reg') {
        state.openSteps = b.openSteps;
        renderSteps();
        if ($('regPolicyDetails')) $('regPolicyDetails').open = b.policyOpen;
      }
      if (trPrintBackup) {
        trPrintBackup.forEach(function (x) { x.d.open = x.open; });
        trPrintBackup = null;
      }
    });
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    qa('[data-module-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-module-tab');
        switchModule(key, { history: 'push', instant: false });
      });
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var keys = MODULES.map(function (m) { return m.key; });
        var idx = keys.indexOf(btn.getAttribute('data-module-tab'));
        var next = e.key === 'ArrowRight' ? (idx + 1) % keys.length : (idx - 1 + keys.length) % keys.length;
        e.preventDefault();
        switchModule(keys[next], { history: 'push', instant: false });
        var targetBtn = document.querySelector('[data-module-tab="' + keys[next] + '"]');
        if (targetBtn) targetBtn.focus();
      });
    });

    if ($('homeGrid')) {
      $('homeGrid').addEventListener('click', function (e) {
        var card = e.target.closest('[data-home-module]');
        if (!card) return;
        switchModule(card.getAttribute('data-home-module'), { history: 'push', instant: false });
      });
    }

    $('brandHomeLink').addEventListener('click', function (e) {
      e.preventDefault();
      if (state.module === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      switchModule('home', { history: 'push', instant: false });
    });

    qa('#regLicenseSeg .seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setRegLicense(btn.getAttribute('data-license')); });
    });

    $('licenseCards').addEventListener('click', function (e) {
      var card = e.target.closest('[data-license-card]');
      if (!card) return;
      setRegLicense(card.getAttribute('data-license-card'));
    });
    $('licenseCards').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('[data-license-card]');
      if (!card) return;
      e.preventDefault();
      setRegLicense(card.getAttribute('data-license-card'));
    });

    if ($('regGoCalcBtn')) {
      $('regGoCalcBtn').addEventListener('click', function () { goToTaxCalc(state.license); });
    }

    $('regSteps').addEventListener('click', function (e) {
      var wiz = e.target.closest('[data-wiz-key]');
      if (wiz) {
        var wkey = wiz.getAttribute('data-wiz-key');
        var wval = wiz.getAttribute('data-wiz-val');
        setProfile(wkey, wval);
        renderSteps();
        refocus('[data-wiz-key="' + wkey + '"][data-wiz-val="' + wval + '"]');
        return;
      }
      var toggle = e.target.closest('[data-step-toggle]');
      if (toggle) {
        var id = toggle.getAttribute('data-step-toggle');
        state.openSteps[id] = !state.openSteps[id];
        saveOpenSteps();
        renderSteps();
        refocus('[data-step-toggle="' + id + '"]');
        return;
      }
      var doneBtn = e.target.closest('[data-step-done]');
      if (doneBtn) {
        toggleStepDone(Number(doneBtn.getAttribute('data-step-done')));
        return;
      }
      var goCalc = e.target.closest('[data-go-calc]');
      if (goCalc) { goToTaxCalc(state.license); return; }
      if (e.target.closest('#regCopyMaterials')) { copyMaterials(); return; }
      if (e.target.closest('#regResetMatChecks')) {
        state.checked[state.license] = [];
        saveChecked();
        renderSteps();
        refocus('#regResetMatChecks');
        toast('已清空当前主体的材料勾选进度');
      }
    });

    function toggleStepDone(id) {
      if (!id || id < 1 || id > STEPS.length) return;
      var nowDone = !state.done[id];
      state.done[id] = nowDone;
      saveDone();
      if (nowDone) {
        state.openSteps[id] = false;
        if (id < STEPS.length) state.openSteps[id + 1] = true;
      } else {
        state.openSteps[id] = true;
      }
      saveOpenSteps();
      renderSteps();
      var focusSel = nowDone && id < STEPS.length ? '[data-step-toggle="' + (id + 1) + '"]' : '[data-step-toggle="' + id + '"]';
      refocus(focusSel);
      if (nowDone && id < STEPS.length) {
        var nextEl = $('reg-step-' + (id + 1));
        if (nextEl && nextEl.scrollIntoView) {
          try { nextEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (err) { /* 忽略 */ }
        }
      }
      if (nowDone && id === STEPS.length) toast('6 步已全部标记完成，材料清单记得保存好');
    }

    $('regSteps').addEventListener('change', function (e) {
      var cb = e.target.closest('[data-mat-check]');
      if (cb) {
        var id = cb.getAttribute('data-mat-check');
        var arr = state.checked[state.license];
        var pos = arr.indexOf(id);
        if (cb.checked && pos < 0) arr.push(id);
        if (!cb.checked && pos >= 0) arr.splice(pos, 1);
        saveChecked();
        renderSteps();
        refocus('[data-mat-check="' + id + '"]');
        return;
      }
      if (e.target && e.target.id === 'regProvince') {
        state.province = e.target.value || '';
        saveProvince();
        var pr = $('regProvPrint');
        if (pr) pr.textContent = provinceSummary();
      }
    });

    if ($('regExpandAll')) {
      $('regExpandAll').addEventListener('click', function () {
        STEPS.forEach(function (st) { state.openSteps[st.id] = true; });
        saveOpenSteps();
        renderSteps();
        refocus('[data-step-toggle="1"]');
      });
      $('regCollapseAll').addEventListener('click', function () {
        STEPS.forEach(function (st) { state.openSteps[st.id] = false; });
        saveOpenSteps();
        renderSteps();
        refocus('#regExpandAll');
      });
    }

    if ($('regPrintBtnHero')) {
      $('regPrintBtnHero').addEventListener('click', function () { window.print(); });
    }

    if ($('trSubjectSeg')) {
      $('trSubjectSeg').addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) return;
        setTrSubject(btn.getAttribute('data-tr-board'));
      });
    }

    if ($('taxRegView')) {
      $('taxRegView').addEventListener('click', function (e) {
        var actBtn = e.target.closest('[data-tr-act]');
        if (actBtn) {
          var boardKey = actBtn.getAttribute('data-tr-board');
          var boardEl = $('tr-board-' + boardKey);
          if (boardEl) {
            var openAll = actBtn.getAttribute('data-tr-act') === 'expand';
            qa('details.tr-step', boardEl).forEach(function (d) { d.open = openAll; });
          }
          return;
        }
        if (e.target.closest('#trLightboxClose')) { closeTrLightbox(); return; }
        var shot = e.target.closest('figure.tr-shot img');
        if (shot) { openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt')); }
      });
    }
    if ($('trLightbox')) {
      $('trLightbox').addEventListener('click', function (e) {
        if (e.target === this) closeTrLightbox();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeTrLightbox();
    });

    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
  }

  function jumpWithin(key, id) {
    if (!id) return;
    if (key === 'reg') {
      if (id === 'reg-policy' && $('regPolicyDetails')) $('regPolicyDetails').open = true;
      scrollToId(id);
      setActiveRegNav(id);
    } else {
      var el = $(id);
      if (!el) return;
      var mobile = window.innerWidth <= 1060;
      var top = window.scrollY + el.getBoundingClientRect().top - (mobile ? 112 : 72);
      window.scrollTo({ top: Math.max(0, top) });
    }
  }

  function onLocationChange() {
    var info = resolveModuleFromHash(location.hash);
    var key = info.module || 'home';
    if (key !== state.module) {
      switchModule(key, { history: 'none', keepScroll: true, instant: true });
      window.scrollTo(0, 0);
    }
    if (info.sectionId) jumpWithin(key, info.sectionId);
  }

  /* ---------- 初始化 ---------- */
  function init() {
    loadSaved();

    var hashInfo = resolveModuleFromHash(location.hash);
    var initialModule = hashInfo.module || 'home';
    var initialSection = hashInfo.sectionId || null;

    renderPolicyRefs();
    renderHome();
    setRegLicense(state.license);
    setTrSubject(state.trSubject);
    bindEvents();
    setupRegNav();
    setupTrNav();
    setupPrintForModules();

    // 每次打开默认先落主菜单；仅深链（#reg / #tax-calc 等）直接进入对应板块
    switchModule(initialModule, { keepScroll: true, instant: true, history: 'replace' });

    if (initialSection) {
      setTimeout(function () { jumpWithin(initialModule, initialSection); }, 80);
    } else {
      window.scrollTo(0, 0);
    }

    window.QingshisuanModules = {
      switchModule: switchModule,
      setRegLicense: setRegLicense,
      setTrSubject: setTrSubject,
      getActiveModule: function () { return state.module; },
      getRegLicense: function () { return state.license; },
      getTrSubject: function () { return state.trSubject; },
      getProfile: function () { return effectiveProfile(state.license); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
