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
  var STORAGE_DONE_V2 = 'qingshisuan-reg-done-v2';
  var STORAGE_TR_TOUCHED = 'qingshisuan-taxreg-touched-v1';
  var STORAGE_TF_SUBJECT = 'qingshisuan-taxfiling-subject-v1';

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
    { key: 'tax-filing', no: '03', name: '税务申报', filled: true },
    { key: 'annual-report', no: '04', name: '工商年报申报', filled: true },
    { key: 'invoicing', no: '05', name: '开票业务', filled: true },
    { key: 'biz-change', no: '06', name: '执照信息变更业务', filled: true },
    { key: 'biz-cancel', no: '07', name: '注销执照业务', filled: true },
    { key: 'tax-calc', no: '08', name: '税务计算', filled: true }
  ];
  var LICENSE_NAMES = { company: '有限公司', individual: '个体工商户' };
  var LICENSE_FULL_NAMES = { company: '有限责任公司', individual: '个体工商户' };
  var REG_SECTION_IDS = ['reg-type', 'reg-steps', 'reg-policy'];

  /* 主菜单卡片一句话说明（仅主菜单使用，不改动 8 个页签与 6 个占位页） */
  var HOME_DESC = {
    reg: '选有限公司还是个体户，照着 6 步把执照办下来。',
    'tax-reg': '领照后 30 日内做一次“信息确认”：个体户、公司分开看，每步配操作截图。',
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
        ['注册资本', '认缴制：股东按认缴出资额，自公司成立之日起 5 年内缴足（货币或非货币财产均可）'],
        ['适合', '几个人合伙；招投标、接大企业订单；要融资做大']
      ],
      tag: '公户上的钱不能随意转到老板个人卡；分红要依法代扣 20% 个税。个体户想入股公司，以经营者本人作为股东。',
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
      tag: '个体户不是法人，不能以“个体户”名义持股；要入股公司，以经营者本人作为股东。',
      advice: '自己或夫妻开小店、做餐饮、开网店，做散客生意 → 选个体户最省事。'
    }
  };

  /* ---------- 第 2 步向导：个体户只问经营场地（只影响材料清单；本站为自助办理，不设代办/中介选项） ---------- */
  var WIZ_QUESTIONS = [
    {
      key: 'venue', label: '经营场地', for: ['individual'],
      options: [{ v: 'physical', t: '有实体店/仓库' }, { v: 'online', t: '纯网店（没有实体场地）' }]
    }
  ];
  var WIZ_HINTS = {
    venue: { online: '纯网店：用平台出具的“网络经营场所证明”，向经营者住所所在地登记；登记后经营范围会标注“（仅通过网络开展经营活动）”，属正常。一般<b>一张执照可以在多个平台开店</b>（登记时经营场所填主平台网址即可，各平台入驻规则以平台审核为准），不用每家平台办一张。' }
  };

  /* ---------- 第 2 步：材料清单（按主体 + 向导答案动态筛选） ---------- */
  var MATERIALS = {
    company: [
      { id: 'c-1', title: '全体股东身份证照片', tip: '手机拍正反面；法人股东交营业执照照片' },
      { id: 'c-2', title: '注册地址证明：房产证 + 租赁合同', tip: '自有房只交房产证；园区/挂靠地址由园区提供证明；住宅需有利害关系业主同意；多地可用“住所（经营场所）申报承诺书”替代房产证，以当地登记系统为准' },
      { id: 'c-3', title: '法代、监事、财务负责人、联络员人选及身份证、实名手机号', tip: '股东可兼任；但董事、高级管理人员（经理、财务负责人等）不能兼任监事；规模较小或股东人数较少的公司，经全体股东一致同意可以不设监事' },
      { id: 'c-4', title: '公司章程', tip: '系统自动生成模板，全体股东电子签，不用自己写' }
    ],
    individual: [
      { id: 'i-1', title: '经营者身份证正反面照片 + 本人实名手机号', tip: '拍清楚，四角都在画面内' },
      { id: 'i-2', title: '经营场所证明：房产证 + 租赁合同', tip: '住宅开店需有利害关系业主同意；餐饮要有实际场地；多地可用“住所（经营场所）申报承诺书”替代房产证，以当地登记系统为准', when: function (p) { return p.venue === 'physical'; } },
      { id: 'i-3', title: '平台出具的“网络经营场所证明”', tip: '纯网店才要：找平台客服或商家后台开；向经营者住所所在地登记。没有平台（微商、私域等拿不出这张证明）的：按经营者住所（如自家）登记，具体以当地窗口口径为准', when: function (p) { return p.venue === 'online'; } }
    ]
  };

  /* 领照后再办：注册时不交，不计入材料进度（仅个体工商户展示，公司不显示） */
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
    { for: ['company', 'individual'], k: '名称', v: '公司：城市 + 字号 + 行业 + 有限公司（例：杭州晨光商贸有限公司）；个体户：城市 + 字号 + 行业 +（个体工商户），也可以不起名字。行政区划写到县/区级，用市辖区名称要冠上所属设区市名（例：杭州市西湖区…）。先在系统里做名称自主申报，被占用就换备选字号。' },
    { for: ['company', 'individual'], k: '住所 / 经营场所', v: '写到门牌号（如“XX 区 XX 路 88 号 3 楼 305”），和房产证或租赁合同完全一致；住宅改经营要经有利害关系业主一致同意。个体户“经营者住所”和“经营场所”是两栏，别填成一个。' },
    { for: ['company', 'individual'], k: '经营范围', v: '在系统里搜关键词勾选标准条目，例如“商贸服务”“食品销售”“餐饮服务”；按实际主营选，别乱勾许可项目（许可项目要拿照后再办证）。' },
    { for: ['company'], k: '注册资本与出资期限', v: '填认缴总额（写 10 万不丢人，认缴额就是责任上限）。股东按认缴出资额，自公司成立之日起 5 年内缴足（货币或实物、知识产权等非货币财产均可）；出资期限写“自公司成立之日起 X 年”或起止日期，起始日不能晚于登记日。' },
    { for: ['individual'], k: '经营场所面积 / 从业人数', v: '按实际填（如 60 平方米 / 2 人）。个体户没有注册资本栏，不用填也不用实缴。' },
    { for: ['individual'], k: '联络员', v: '1–3 名，第 1 名必填；填实名手机号；可以就填经营者本人。' },
    { for: ['company'], k: '联络员', v: '1–3 名，第 1 名必填；填实名手机号，并在系统里指定 1 人代表公司登录公示系统。' }
  ];

  /* ---------- 01 注册执照配图：真实政务系统界面 + 红框标注（姓名/证件号/手机号已打码，名称/金额仅作演示） ---------- */
  function regShot(file, alt, cap) {
    var hd = file.replace(/\.jpg$/, '.webp');
    return '<figure class="tr-shot"><img src="assets/reg/' + file + '" data-hd="assets/hd/reg/' + hd + '" decoding="async" alt="' + escapeHtml(alt) + '"><figcaption>' + cap + '</figcaption></figure>';
  }
  function regShots(list, cls) {
    return '<div class="tr-shots' + (cls ? ' ' + cls : '') + '">' + list.map(function (it) { return regShot(it[0], it[1], it[2]); }).join('') + '</div>';
  }
  var REG_VERIFY_PHONE = [
    ['verify-todo.jpg', '支付宝“登记注册身份验证”小程序首页：显示“已验证”，红框标出“查看待办事项”按钮', '<b>手机端实名认证：</b>支付宝搜「登记注册身份验证」小程序（或直接扫平台弹出的码）→ 填姓名、身份证号 →【查看待办事项】→ 找到你这笔业务点【业务确认】。'],
    ['verify-sign.jpg', '“登记注册身份验证”小程序核验信息页：显示申请时间，页面下方“请签字以完成核验”签名框，红框标出“确认”按钮', '<b>刷脸后手写签名：</b>人脸识别通过 → 在签名框手写本人姓名 →【确认】，页面显示「核验完成」即可。']
  ];
  var REG_ELICENSE_PHONE = [
    ['elicense-face.jpg', '电子营业执照小程序“申请使用”页：人脸识别验证身份信息，绿色“下一步”按钮', '<b>① 人脸识别：</b>微信 / 支付宝搜「电子营业执照」小程序 →【下载执照】→ 填姓名、身份证号 → 人脸识别。'],
    ['elicense-place.jpg', '电子营业执照小程序“公司列表”：选择企业登记地（各省份按钮）', '<b>② 选登记地：</b>点你执照的登记省份。'],
    ['elicense-done.jpg', '电子营业执照小程序“下载成功”提示：初始密码 123456，提示及时修改密码', '<b>③ 下载成功：</b>选中你的企业 → 阅读声明 →【下载】。初始密码 <b>123456</b>（只用于“电子营业执照”小程序，和电子税务局登录密码无关），进去先改密码。']
  ];
  function regEntryShots() {
    return regShots([
      ['entry-national.jpg', '全国经营主体登记注册服务网首页：“经营主体登记服务”下的“我要开办”按钮被红框标出', '<b>电脑打开全国入口：</b>搜索“全国经营主体登记注册服务网”（dj.samr.gov.cn）→ 点红框【我要开办】。也可以直接在本省政务服务网 / 省市场监管局官网搜“企业开办一网通办”。'],
      ['entry-province.jpg', '全国平台“我要开办”省份选择页：顶部是注册登记、公章刻制、社保登记、公积金、银行预约开户、申领发票六个图标，下方按华北、东北、华东等列出各省份按钮', '<b>选你所在省份：</b>点省份名会自动跳到本省企业开办平台。顶部「一窗申请、一次领取」＝ 领照时能一起勾办的 6 件事：注册登记、公章刻制、社保登记、公积金、银行预约开户、申领发票。']
    ], 'one');
  }

  /* ---------- 6 步实操流程（每步随主体切换，每步都配真实界面截图） ---------- */
  var STEPS = [
    {
      id: 1, title: '定主体、想好名字', time: '10 分钟',
      goal: '知道选公司还是个体户，准备 2–3 个备选名字',
      body: function (lic) {
        if (lic === 'company') {
          return '<p>公司名称固定四段：<b>城市 + 字号 + 行业 + 有限公司</b>（例：杭州晨光商贸有限公司）。准备 2–3 个备选字号（如“晨光”“晨晖”），提前定好：几个股东、各自认缴出资多少和占比、谁当法代/监事/财务负责人。</p>' +
            '<div class="step-tip">名字被占用就换下一个备选字号；行业写主营业务（贸易、科技、餐饮等）；行政区划写到县/区级，用市辖区名称要冠上所属设区市名（例：杭州市西湖区…）。</div>' +
            regShots([
              ['name-co.jpg', '公司名称自主申报页：行政区划、字号、行业、组织形式四栏；红字标出“填入行政区划”“填入字号、行业、组织形式”“点击检查是否可用”', '<b>① 名称四段式：</b>行政区划（选到市 / 区）→ 字号（2 个字以上，如“晨光”）→ 行业（如“商贸”“餐饮”）→ 组织形式（如“有限公司”）；点【检查是否可用】，通过后【保存并下一步】。'],
              ['type-co.jpg', '名称申报中点“下一步”后弹出企业类型与组织形式选择框，红框标出“有限责任公司”等选项并附红字说明', '<b>② 选企业类型：</b>几个自然人合伙 →「有限责任公司（自然人投资或控股）」；一个人独资 →「一人有限责任公司」；法人股东控股 →「其他有限责任公司」。']
            ]);
        }
        return '<p>个体户名称格式：<b>城市 + 字号 + 行业 + （个体工商户）</b>，也可以不起名字。准备 2–3 个备选字号；个体户按“个人经营”登记，经营者本人办理即可。</p>' +
          '<div class="step-tip">名字被占用就换下一个备选字号；个体户名字结尾要有“（个体工商户）”五个字；行政区划写到县/区级，用市辖区名称要冠上所属设区市名。</div>' +
          regShots([
            ['name-ind.jpg', '个体工商户名称申报页：名称行政区划“定西市 / 安定区 / 福台路街道”、名称字号、行业表述、组织形式四栏和下方“请选择名称”、登记机关均用红框标出', '<b>名称自主申报（个体户）：</b>先选「名称行政区划」（选到区 / 县）→ 填「名称字号」（你的店名，2 个字以上）→ 选「行业表述」→ 选「组织形式」；在下方「请选择名称」里点系统拼好的完整名称（如“定西安定区XX餐饮店（个体工商户）”）→【下一步】。']
          ], 'one');
      }
    },
    {
      id: 2, title: '按清单备齐材料', time: '半天', mats: true,
      goal: '回答问题后照着清单拍照收集，只准备你真正要交的',
      shots: function (lic) {
        if (lic === 'company') {
          return regShots([
            ['mat-co.jpg', '公司设立“上传材料”页：材料清单列出公司登记（备案）申请书、公司章程、股东身份证明、住所使用证明等，每项右侧有“在线生成 / 上传”按钮', '<b>材料在「上传材料」页逐项传：</b>带 * 的必须传——身份证正反面、住所使用证明（房产证 + 租赁合同）、公司章程（系统自动生成后电子签名）等；传完状态会变成「已上传」。']
          ]);
        }
        return regShots([
          ['mat-ind-id.jpg', '添加人员弹窗：顶部红框“复用人员信息”，下方“上传身份证人像面 / 国徽面”，再填姓名、证件类型、证件号码、手机号', '<b>身份证这样传：</b>点「上传身份证人像面 / 国徽面」拍照；再填姓名、证件号、手机号。之前填过的人，点顶部【复用人员信息】可直接带入。地址证明（房产证 + 租赁合同，或纯网店的网络经营场所证明）同样先拍照备好。']
        ]);
      }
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
        var stepsHtml, shotsHtml;
        if (lic === 'company') {
          stepsHtml = '<ol>' +
            '<li>从上面的官方入口进入你所在省份的“政务服务网 / 企业开办一网通办”，用本人实名账号登录。</li>' +
            '<li>点“企业设立登记”→ 先做名称自主申报，输入备选字号。</li>' +
            '<li>填地址（写到门牌号，和房产证/租赁合同一致）；经营范围搜关键词勾选（如“商贸服务”“食品销售”）。</li>' +
            '<li>填股东及认缴出资额、注册资本、法代、监事、联络员（经全体股东一致同意，也可以不设监事）。</li>' +
            '<li>上传身份证、地址证明照片 → 纸质执照选“邮寄”或“自取”，同时申领电子执照 → 提交。</li>' +
            '</ol>' +
            '<div class="step-tip">注册资本要和各股东认缴能力匹配（写 10 万不丢人，别随手写 1000 万，认缴额度就是责任上限，且 5 年内要缴足）；经营范围按实际主营选，别乱勾许可项目。</div>';
          shotsHtml = regShots([
            ['entry-co.jpg', '河南省企业登记全程电子化服务平台首页：红框标出“个人登录”，红字提示新用户先下载掌上登记 APP 注册并实名认证', '<b>① 登录本省平台：</b>以河南省企业登记全程电子化服务平台为例 → 点【个人登录】，用手机 APP 扫码登录；新用户先【新用户注册】并完成实名认证。'],
            ['basic-co.jpg', '公司设立“基本信息”页：企业住所地、注册资本、经营范围、登记机关等必填项，右侧红字提示“填写企业住所、注册资本信息”“点击添加经营范围”“根据行业类型和主营范围选择登记机关”', '<b>② 基本信息：</b>填企业住所地（写到门牌号，和房产证/租赁合同一致）、注册资本、登记机关；经营范围点「添加」去搜关键词勾选；填完【下一步】。'],
            ['scope-co.jpg', '“添加经营范围规范表述”弹窗：左侧按行业列出可勾选的标准经营项目，右侧自动形成经营范围表述，红字提示“在左侧选择经营范围，右侧经营范围自动形成（经营范围首项与主营行业一致）”', '<b>③ 经营范围：</b>在左侧搜关键词（如“餐饮服务”“食品销售”）勾选标准条目，右侧自动生成规范表述；第一条要和主营行业一致；许可项目拿照后再去办证。'],
            ['staff-co.jpg', '公司设立“人员信息”页：股东、董事 / 执行董事、监事、经理、联络员、财务负责人各栏，红框标出“新增”按钮并附红字说明', '<b>④ 人员信息：</b>按红框逐块点【新增】：股东（投资人）、董事 / 执行董事、监事、经理、联络员、财务负责人。股东可兼任；但董事、高级管理人员（经理、财务负责人等）不能兼任监事；规模较小或股东人数较少的公司，经全体股东一致同意可以不设监事。'],
            ['charter-co.jpg', '公司设立“公司章程”页：红框标出“自动合成”选项，下方是系统生成的章程预览，红字提示“填写完毕后点击‘自动合成’，会自动生成并展示公司章程”', '<b>⑤ 公司章程：</b>选「自动合成」→ 点【自动合成】，系统按你填的信息生成章程；不用自己写，全体股东电子签名即可。']
          ]);
        } else {
          stepsHtml = '<ol>' +
            '<li>从上面的官方入口进入你所在省份的“政务服务网 / 企业开办一网通办”，用本人实名账号登录。</li>' +
            '<li>点“个体工商户设立登记”→ 先做名称自主申报，输入备选字号（也可以不要名称）。</li>' +
            '<li>填经营场所地址（写到门牌号，和房产证/租赁合同一致）、经营场所面积、从业人数；经营范围搜关键词勾选（如“餐饮服务”“食品销售”）。</li>' +
            '<li>填经营者、联络员信息；个体户<b>没有注册资本栏，不用填</b>。</li>' +
            '<li>上传身份证、地址证明照片 → 纸质执照选“邮寄”或“自取”，同时申领电子执照 → 提交。</li>' +
            '</ol>' +
            '<div class="step-tip">“经营者住所”和“经营场所”是两栏，别填成一个；纯网店向经营者住所所在地登记，登记后经营范围会标注“（仅通过网络开展经营活动）”，属正常；经营范围按实际主营选。</div>';
          shotsHtml = regShots([
            ['entry-ind.jpg', '甘肃政务服务网“特色服务”区：蓝色“高效办成一件事”横幅下方，红框标出“市场监管服务一网通办”入口', '<b>① 从本省政务服务网进（以甘肃为例）：</b>登录本省政务服务网 → 在「特色服务 / 高效办成一件事」里找【市场监管服务一网通办】→ 进【市场主体登记注册办理】→【企业开办一网通办】。'],
            ['type-ind.jpg', '“业务办理选择”弹窗：红框标出“个体工商户”图标，旁边还有企业、农民专业合作社等选项', '<b>② 选主体类型：</b>弹窗里点【个体工商户】（红框）；公司就点【企业】。'],
            ['basic-ind.jpg', '“个体工商户基本信息”表单：住所行政区划、申请机关、营业执照副本数、从业人数、组成形式（已选“个人经营”）、经营场所面积、经营方式等，红框标出“个人经营”“实体经营场所开展经营活动”等选项', '<b>③ 基本信息：</b>住所行政区划选到街道；组成形式选「个人经营」（红框）；经营方式按实际选（纯网店选“仅通过网络开展经营活动”）；经营场所面积、从业人数按实际填，再添加实体经营场所地址。<b>注意：个体户执照只能写一名经营者</b>（家庭经营可备案参与经营的家庭成员，但不等于股东）；两人以上合伙出资、共担分红，建议注册有限公司，或先签书面合伙协议把出资和分配写清楚，免得以后扯皮。<b>年龄要求：</b>经营者要<b>年满 18 周岁</b>（完全民事行为能力人）；16–18 岁已能以自己的劳动收入为主要生活来源的，视为完全民事行为能力人也可以办；更小的未成年人不能自己登记。<b>一个地址办两张执照（一址多照）：</b>多数地区允许同一地址注册多户，但每户都要真实经营、地址证明各自齐全，部分城市对同一地址的执照数量有限制或需房东同意，登记前先问当地窗口口径。'],
            ['staff-ind.jpg', '“经营者”和“登记联络员信息”两个列表页，红框标出右侧“增加”“添加联络员”按钮', '<b>④ 经营者 / 联络员：</b>点红框【增加】/【添加联络员】，填经营者（本人）和联络员；联络员可以就是经营者本人。'],
            ['mode-ind.jpg', '“后续办理方式”页：红框标出“全程网办（网上申报信息 + 网上提交材料 + 网上电子签名）”“不需要材料辅导”“到各登记机关领取纸质营业执照”等选项', '<b>⑤ 后续办理方式：</b>选「全程网办」＋「不需要材料辅导」；纸质执照选「到登记机关领取」或邮寄（个体户也可只领电子执照）→【下一步】。'],
            ['mats-ind.jpg', '“材料预览”页：列出《个体工商户登记（备案）申请书》、经营者身份证明、经营场所使用文件等，红框标出“上传”按钮和“经营者住所相关文件”“经营场所使用文件”', '<b>⑥ 材料预览与提交：</b>系统自动生成申请书等；带 * 的「经营者住所相关文件」「经营场所使用文件」点【上传】（房产证、租赁合同拍照或 PDF）；核对无误点【提交】。']
          ]);
        }
        var cardRows = FIELD_CARD.filter(function (f) { return f.for.indexOf(lic) >= 0; }).map(function (f) {
          return '<tr><th>' + escapeHtml(f.k) + '</th><td>' + escapeHtml(f.v) + '</td></tr>';
        }).join('');
        var card = '<details class="reg-field-card no-print"><summary>填表照抄卡（最容易填错的 ' + FIELD_CARD.filter(function (f) { return f.for.indexOf(lic) >= 0; }).length + ' 项，点开看）</summary>' +
          '<table class="field-card-table"><tbody>' + cardRows + '</tbody></table></details>';
        return box + regEntryShots() + stepsHtml + shotsHtml + card;
      }
    },
    {
      id: 4, title: '实名刷脸 + 电子签名', time: '10 分钟',
      goal: '所有涉及人员在各自手机上扫脸、签名，然后提交',
      body: function (lic) {
        var who = lic === 'company'
          ? '全体股东 + 法代 + 监事（不设监事则无）+ 联络员 + 经办人'
          : '经营者 + 联络员';
        var tip = lic === 'company'
          ? '<div class="step-tip">必须本人签，不要替签；不设监事的公司没有监事签名；股东有老人或外地人员的，提前教好手机操作。</div>'
          : '<div class="step-tip">必须本人签，不要替签；联络员可以就是经营者本人；不熟悉手机刷脸的，先对着流程演练一次再签。</div>';
        var base = '<p>提交后系统会发短信或二维码，需签名人员：<b>' + who + '</b>。</p>' +
          '<ul><li>把链接/二维码转给对应的人，各自用本人手机扫码刷脸、电子签名。</li>' +
          '<li>全部签完后回到申请页面点提交，等待审核。</li></ul>' + tip;
        if (lic === 'company') {
          return base +
            regShots([
              ['sign-co.jpg', '公司设立材料预览页：页面下方弹窗，红字提示“点击‘立刻签名’和‘实名认证’，用微信扫码签字”，二维码入口用红框标出', '<b>① 发起签名：</b>材料预览页点【签名】→ 弹出「签名 / 实名认证」二维码（红框）；把二维码发给需要签字的每个人。'],
              ['submit-co.jpg', '签名列表页：每名人员显示“已签名 / 已认证”，下方红框标出变红的“提交”按钮', '<b>② 全部签完再提交：</b>名单里所有人都显示「已签名 / 已认证」后，点红框【提交】（按钮变红），申请才真正送审。']
            ]) +
            regShots(REG_VERIFY_PHONE, 'phone two');
        }
        return base +
          regShots([
            ['sign-entry-ind.jpg', '甘肃省市场监管局登记注册服务平台首页底部“我的服务”：红框标出“实名认证”“电子签名”两个入口', '<b>从平台首页进（以甘肃平台为例）：</b>下拉到「我的服务」，点红框【实名认证】用支付宝扫码核验身份；点【电子签名】找到你刚提交的业务。']
          ], 'one') +
          regShots(REG_VERIFY_PHONE, 'phone two') +
          regShots([
            ['sign-qr-ind.jpg', '电子签名弹窗示意（按原页面重绘）：页面中间显示签名二维码，红字提示“签名过程中请不要关闭二维码”，业务列表里的“签名”按钮用红框标出', '<b>微信扫码签名：</b>业务列表里点【签名】→ 弹出二维码（下图为界面示意）→ 用微信扫码 → 手机上勾选协议、预览文件、手绘签名 → 人脸认证，签名完成。']
          ], 'one');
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
          '<li><b>纸质执照遗失了？</b>不用慌：在国家企业信用信息公示系统（gsxt.gov.cn）做执照作废声明（或按当地登记系统要求发遗失公告），再申请补领；期间办事可用电子营业执照。</li>' +
          '</ul>' +
          regShots(REG_ELICENSE_PHONE, 'phone');
      }
    },
    {
      id: 6, title: '领照后 30 日内必办这几件事', time: '按顺序办',
      goal: '刻章、税务信息确认、开户、后置许可，别领完照就不管',
      body: function (lic) {
        if (lic === 'company') {
          return '<ol>' +
            '<li><b>刻章（1 天，按需）：</b>公章、财务章、法代章；多地对新设企业首套印章免费，办之前先问当地政策。</li>' +
            '<li><b>开对公账户（建议办）：</b>带执照、公章、法代身份证去银行开户；各股东按认缴出资额把投资款从个人卡汇入公户，备注“投资款”。暂时不开户，也可以先办下一步。</li>' +
            '<li><b>税务信息确认（领照 30 日内，法定）：</b>登录电子税务局 →「一照一码户信息确认」→ 核对并补全信息 → 按需勾新办纳税人套餐；带执照、法代/财务负责人身份证、银行卡。之后没收入也要按期零申报。领照超过 30 日才来办的：尽快补办即可，一般不处罚；该报不报才有罚款 / 信用风险，拿不准打 12366。</li>' +
            '<li><b>存款账户账号报告（开户后 15 日内）：</b>在电子税务局做「存款账户账号报告」→ 再签三方扣税协议，验证通过即可；没签三方也能申报，申报后可选其他方式缴税。</li>' +
            '<li><b>办后置许可（要经营才办）：</b>餐饮办《食品经营许可证》（需现场核查）；卖烟办烟草证；只卖预包装食品做备案；招人办社保登记。</li>' +
            '<li><b>明年 1–6 月报年报：</b>登录国家企业信用信息公示系统报送（刚领照当年不用报）。</li>' +
            '<li><b>涉及跨境电商 / 进出口、境外贸易，或特殊行业许可（宠物医疗、道路运输、民宿、办学、娱乐场所等）的：</b>本站不涉及这些业务；特殊行业办证各地流程差异大，建议直接找<b>会计公司 / 代办机构</b>办理，别自己硬跑。</li>' +
            '</ol>' + goTaxRegBtn('company') + goTaxRegBtn('company', true) +
            regShots([
              ['after-chop-co.jpg', '公司设立“刻章信息”页：红框标出“政府免费刻章”等选项，下方是选择刻章公司、选择章型与红字说明', '<b>刻章：</b>设立登记表里能勾「政府免费刻章」就勾上，选刻章店和章型（公章、财务章、法代章）；不能勾或想自己刻，领照后按当地指引刻即可。'],
              ['after-bank-co.jpg', '公司设立“银行开户信息”页：红框标出“预约银行开户”等选项，下方填写开户银行、网点等信息', '<b>银行预约开户：</b>不少省份设立时可顺手勾「预约银行开户」→ 选银行网点；执照下来后银行会联系你带材料去开户。没勾也不影响，领照后再去银行开。'],
              ['after-tax-co.jpg', '公司设立“办税信息”页：红框标出“预约税务开票 / 暂不预约税务开票”等选项，下方是办税人、会计制度、发票申领等填写项', '<b>税务信息：</b>设立时可顺手勾「预约税务开票」并填办税人；没勾也没关系，领照后按「02 税务登记」板块做「一照一码户信息确认」。']
            ]) +
            '<div class="step-warn"><b>公司特别注意：公户上的钱不能随意转到老板个人卡。</b>对公账户的钱属于公司，不是老板个人的。只有“有合理理由”才能转私户，例如：① 发工资（有工资表、签劳动合同、按个税申报）；② 报销费用（有真实发票：差旅、采购、办公用品）；③ 还借款（须有当初的借款协议和转账记录，写清“借款”）；④ 支付合法的服务费/货款给对方个人，有合同有发票；⑤ 给股东分红——要依法代扣代缴 <b>20% 股息红利个税</b>。没有真实理由把钱转给自己，税务上会被当作“分红”，照样补 20% 个税，还可能被认定抽逃出资或公私财产混同。</div>' + goCalcLink();
        }
        return '<ol>' +
          '<li><b>刻章（按需）：</b>要签合同、开对公户时再刻公章、财务章；<b>数电票不用发票专用章</b>（票面自带电子签名，不用盖章，见 05 板块），确需开纸质发票等特殊情况再按需刻；很多地区对新设个体户首套印章免费，先问当地政策。</li>' +
          '<li><b>税务信息确认（领照 30 日内，法定）：</b>登录电子税务局 →「个体工商户信息确认」→ 核对并补全信息 → 按需勾新办纳税人套餐；带执照、经营者身份证、银行卡。之后没收入也要按期零申报。领照超过 30 日才来办的：尽快补办即可，一般不处罚；该报不报才有罚款 / 信用风险，拿不准打 12366。</li>' +
          '<li><b>开对公账户（可选）：</b>个体户可以用经营者个人银行卡收付；要开就带执照、公章、经营者身份证去银行。开了公户或想用银行卡自动扣税：开户后 15 日内做「存款账户账号报告」，再签三方协议。</li>' +
          '<li><b>办后置许可（要经营才办）：</b>餐饮办《食品经营许可证》（需现场核查）；卖烟办烟草证；只卖预包装食品做备案；招人办社保登记。</li>' +
          '<li><b>明年 1–6 月报年报：</b>登录国家企业信用信息公示系统报送（刚领照当年不用报）。</li>' +
          '<li><b>涉及跨境电商 / 进出口、境外贸易，或特殊行业许可（宠物医疗、道路运输、民宿、办学、娱乐场所等）的：</b>本站不涉及这些业务；特殊行业办证各地流程差异大，建议直接找<b>会计公司 / 代办机构</b>办理，别自己硬跑。</li>' +
          '</ol>' + goTaxRegBtn('individual') + goTaxRegBtn('individual', true) +
          regShots([
            ['after-chop-ind.jpg', '个体户设立“刻章信息”页：红框标出“自费刻章，自行前往刻章点办理”等选项和“下一步”按钮', '<b>刻章：</b>个体户按需刻章；一网通办里选「自费刻章，自行前往刻章点办理」或「设立时暂不刻章」，领照后再刻也行。'],
            ['after-bank-ind.jpg', '个体户设立“银行开户信息”页：红框标出“本次同步办理预约银行开户”授权书勾选项和“下一步”按钮', '<b>银行开户：</b>个体户可用经营者个人卡收付；要开对公户就在这一步勾「预约银行开户」，读并同意《授权书》；不开也可以。']
          ]) + goCalcLink();
      }
    }
  ];

  function goTaxRegBtn(lic, special) {
    if (special) {
      return '<div class="step-next-actions no-print"><button type="button" class="btn-text" data-go-taxreg="' + lic + '" data-open-special="1">已开对公户 / 想自动扣税？去 02 看「特殊情况」→</button></div>';
    }
    return '<div class="step-next-actions no-print"><button type="button" class="btn-solid-sm" data-go-taxreg="' + lic + '">下一步：去 02 税务登记，跟着' + (lic === 'company' ? '公司' : '个体户') + ' 5 步办 →</button></div>';
  }

  function goTaxRegFromReg(lic, openSpecial) {
    setTrSubject(lic);
    switchModule('tax-reg', { history: 'push' });
    var target;
    if (openSpecial) {
      target = document.getElementById('trSpecialFold');
      if (target) target.open = true;
    } else {
      target = document.querySelector('.tr-panel:not([hidden]) .tr-steps-card') || document.getElementById('tr-steps') || document.getElementById('tr-start');
    }
    if (target && target.scrollIntoView) {
      try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { /* 忽略 */ }
    }
    toast(openSpecial ? '已切到 02 税务登记 · 「特殊情况」' : '已切到 02 税务登记 · 跟着' + (lic === 'company' ? '公司' : '个体户') + ' 5 步办');
  }

  function goRegFromTax(lic, step) {
    setRegLicense(lic);
    switchModule('reg', { history: 'push' });
    state.openSteps[step] = true;
    saveOpenSteps();
    renderSteps();
    var el = document.getElementById('reg-step-' + step);
    if (el && el.scrollIntoView) {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { /* 忽略 */ }
    }
    toast('已切到 01 注册执照 · 第 ' + step + ' 步');
  }

  function goCalcLink() {
    return '<p class="step-go-calc no-print"><button type="button" class="btn-text reg-go-calc" data-go-calc="1">带着当前主体算算以后要交多少税 →</button></p>';
  }

  /* ---------- 政策依据（仅作引用，7 条） ---------- */
  var REFS = [
    { doc: '国市监注发〔2026〕5号', note: '《登记文书规范 / 提交材料规范（2026年版）》· 2026-05-01 施行 → 材料与表格', url: 'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/djzcj/art/2026/art_3321d681741f48cfa3a8e6ef4b15cccd.html' },
    { doc: '《公司法》第 47 条、第 23 条', note: '2024-07-01 施行 → 认缴出资 5 年内缴足；一人公司财产混同承担连带责任', url: 'https://www.gov.cn/yaowen/liebiao/202312/content_6923390.htm' },
    { doc: '总局令第 103 号', note: '《个体工商户登记管理规定》· 2025-07-15 施行 → 个体户名称、住所、经营场所', url: 'https://www.gov.cn/gongbao/2025/issue_12206/202508/content_7035427.html' },
    { doc: '国务院令 784 号 / 总局令 95 号', note: '注册资本登记管理实施办法 → 住所证明、存量过渡', url: 'https://www.gov.cn/zhengce/content/202407/content_6960376.htm' },
    { doc: '总局令第 82 号', note: '《企业名称登记管理规定实施办法》→ 名称四段式与后缀规范', url: 'https://www.gov.cn/gongbao/2023/issue_10806/202311/content_6913825.html' },
    { doc: '《税收征管法》第 15 条', note: '领照 30 日内办理税务登记（现为信息确认：个体户《个体工商户信息确认》/ 公司《一照一码户信息确认》）', url: 'https://fgk.chinatax.gov.cn/zcfgk/c100009/c5195081/content.html' },
    { doc: '总局令第 78 号', note: '《食品经营许可和备案管理办法》→ 食品许可与预包装备案', url: 'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_91a91c26ae464a2f898952d5b84f62c6.html' }
  ];

  /* ---------- 应用内部状态 ---------- */
  var state = {
    module: 'home',
    lastVisited: '',
    license: 'individual',
    openSteps: { 1: true },
    done: { individual: {}, company: {} },
    trTouched: false,
    checked: { company: [], individual: [] },
    profile: { venue: '' },
    province: '',
    trSubject: 'individual',
    tfBoard: 'individual'
  };

  var printBackup = null;
  var trPrintBackup = null;
  var tfPrintBackup = null;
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
      var savedDone2 = JSON.parse(safeGet(STORAGE_DONE_V2) || 'null');
      if (savedDone2 && typeof savedDone2 === 'object') {
        ['individual', 'company'].forEach(function (lic) {
          var m = savedDone2[lic];
          if (m && typeof m === 'object') {
            STEPS.forEach(function (st) { if (m[st.id]) state.done[lic][st.id] = true; });
          }
        });
      }
    } catch (e) { /* 忽略：旧 v1 扁平进度不继承，避免主体间串进度 */ }

    try {
      var prof = JSON.parse(safeGet(STORAGE_PROFILE) || 'null');
      if (prof && typeof prof === 'object') {
        if (prof.venue === 'online' || prof.venue === 'physical') state.profile.venue = prof.venue;
      }
    } catch (e) { /* 忽略 */ }

    var prov = safeGet(STORAGE_PROVINCE);
    if (prov && PROVINCES.indexOf(prov) >= 0) state.province = prov;

    var trs = safeGet(STORAGE_TR_SUBJECT);
    if (trs === 'company' || trs === 'individual') state.trSubject = trs;
    if (safeGet(STORAGE_TR_TOUCHED)) state.trTouched = true;

    var tfb = safeGet(STORAGE_TF_SUBJECT);
    if (tfb === 'company' || tfb === 'individual') state.tfBoard = tfb;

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
    safeSet(STORAGE_DONE_V2, JSON.stringify(state.done));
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
      return { venue: 'physical' };
    }
    return {
      venue: state.profile.venue === 'online' ? 'online' : (state.profile.venue === 'physical' ? 'physical' : '')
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
    if ($('taxFilingView')) $('taxFilingView').hidden = key !== 'tax-filing';
    if ($('annualReportView')) $('annualReportView').hidden = key !== 'annual-report';
    if ($('openingView')) $('openingView').hidden = key !== 'invoicing';
    if ($('changeView')) $('changeView').hidden = key !== 'biz-change';
    if ($('cancelView')) $('cancelView').hidden = key !== 'biz-cancel';
    var isPlaceholder = key !== 'tax-calc' && key !== 'reg' && key !== 'tax-reg' && key !== 'tax-filing' && key !== 'annual-report' && key !== 'invoicing' && key !== 'biz-change' && key !== 'biz-cancel' && key !== 'home';
    $('placeholderView').hidden = !isPlaceholder;
    if ($('moduleBar')) $('moduleBar').hidden = key === 'home';

    if ($('taxCalcTopnav')) $('taxCalcTopnav').hidden = key !== 'tax-calc';
    if ($('regTopnav')) $('regTopnav').hidden = key !== 'reg';
    if (key !== 'tax-reg' && key !== 'reg' && key !== 'annual-report' && key !== 'invoicing' && key !== 'biz-change' && key !== 'biz-cancel') closeTrLightbox();

    var skip = document.querySelector('.skip-link');
    if (skip) {
      if (key === 'tax-calc') { skip.setAttribute('href', '#calculator'); skip.textContent = '跳到测算区域'; }
      else if (key === 'reg') { skip.setAttribute('href', '#reg-type'); skip.textContent = '跳到注册执照内容'; }
      else if (key === 'tax-reg') { skip.setAttribute('href', '#tr-start'); skip.textContent = '跳到税务登记内容'; }
      else if (key === 'tax-filing') { skip.setAttribute('href', '#tf-start'); skip.textContent = '跳到税务申报内容'; }
      else if (key === 'annual-report') { skip.setAttribute('href', '#an-start'); skip.textContent = '跳到工商年报内容'; }
      else if (key === 'invoicing') { skip.setAttribute('href', '#op-start'); skip.textContent = '跳到开票业务内容'; }
      else if (key === 'biz-change') { skip.setAttribute('href', '#ch-start'); skip.textContent = '跳到执照信息变更内容'; }
      else if (key === 'biz-cancel') { skip.setAttribute('href', '#zx-select'); skip.textContent = '跳到执照注销内容'; }
      else if (key === 'home') { skip.setAttribute('href', '#homeGrid'); skip.textContent = '跳到板块入口'; }
      else { skip.setAttribute('href', '#placeholderView'); skip.textContent = '跳到当前板块内容'; }
    }

    if (key === 'tax-filing') updateTfStepNav();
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
    var railEl = $('regRail');
    var extra = railEl ? Math.round(railEl.getBoundingClientRect().height) + 14 : 14;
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
    // 01 选的主体同步到 02（用户在 02 手动切换过则尊重其选择，不再覆盖）
    if (!state.trTouched && !safeGet(STORAGE_TR_TOUCHED) && state.trSubject !== lic) {
      setTrSubject(lic);
    }
    if (typeof anState !== 'undefined' && anState.initialized && !anState.touchedBoard && anState.board !== lic) { anSetBoard(lic, false); }
    if (typeof opState !== 'undefined' && opState.initialized && !opState.touchedBoard && opState.board !== lic) { opSetBoard(lic, false); }
    if (typeof chState !== 'undefined' && chState.initialized && !chState.touchedBoard && chState.board !== lic) { chSetBoard(lic, false); }
  }

  function setProfile(key, val) {
    if (key === 'venue' && (val === 'physical' || val === 'online')) state.profile.venue = val;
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
    qa('#taxRegView [data-tr-only]').forEach(function (el) {
      el.hidden = el.getAttribute('data-tr-only') !== key;
    });
    qa('#trSubjectSeg .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-tr-board') === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  /* ---------- 03 税务申报：主体切换 / 吸顶步骤条 / 页内导航 ---------- */
  function setTfBoard(key) {
    if (key !== 'company') key = 'individual';
    state.tfBoard = key;
    safeSet(STORAGE_TF_SUBJECT, key);
    qa('#tfSubjectSeg .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-tf-board') === key;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('.tr-panel', $('taxFilingView')).forEach(function (p) {
      p.hidden = p.id !== ('tf-board-' + key);
    });
    closeTrLightbox();
    updateTfStepNav();
  }

  function scrollToTfEl(el) {
    if (!el) return;
    var topbar = document.querySelector('.topbar');
    var sw = $('tf-start');
    var offset = (topbar ? topbar.offsetHeight : 52) + (sw ? sw.offsetHeight : 0) + 12;
    var y = window.scrollY + el.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }

  function updateTfStepNav() {
    var view = $('taxFilingView');
    if (!view || view.hidden) return;
    var panel = qa('.tr-panel:not([hidden])', view)[0];
    var links = qa('#tfStepNav a');
    if (!panel || !links.length) return;
    var steps = qa('details.tr-step', panel);
    var sw = $('tf-start');
    var off = (sw ? sw.getBoundingClientRect().bottom : 80) + 36;
    var cur = 0;
    steps.forEach(function (d, i) { if (d.getBoundingClientRect().top <= off) cur = i; });
    links.forEach(function (a, i) {
      var on = i === cur;
      a.classList.toggle('is-cur', on);
      if (on) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
  }

  function gotoTfStep(i) {
    var view = $('taxFilingView');
    if (!view || view.hidden) return;
    var panel = qa('.tr-panel:not([hidden])', view)[0];
    if (!panel) return;
    var step = qa('details.tr-step', panel)[i];
    if (!step) return;
    step.open = true;
    scrollToTfEl(step);
    setTimeout(updateTfStepNav, 480);
  }

  var tfSpyTicking = false;
  function setupTfNav() {
    qa('#taxFilingTopnav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (state.module !== 'tax-filing') switchModule('tax-filing', { history: 'push', keepScroll: true });
        var target = a.getAttribute('data-tf-target');
        var view = $('taxFilingView');
        var panel = view ? qa('.tr-panel:not([hidden])', view)[0] : null;
        if (target === 'steps') {
          scrollToTfEl(panel ? panel.querySelector('.tr-steps-card') : null);
        } else if (target === 'special') {
          var sp = $('tf-special');
          if (sp && sp.querySelector('details')) sp.querySelector('details').open = true;
          scrollToTfEl(sp);
        } else if (target === 'policy') {
          var po = $('tf-policy');
          if (po && po.querySelector('details')) po.querySelector('details').open = true;
          scrollToTfEl(po);
        }
      });
    });
    qa('#tfStepNav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        gotoTfStep(parseInt(a.getAttribute('data-tf-step'), 10) || 0);
      });
    });
    window.addEventListener('scroll', function () {
      if (state.module !== 'tax-filing' || tfSpyTicking) return;
      tfSpyTicking = true;
      requestAnimationFrame(function () { tfSpyTicking = false; updateTfStepNav(); });
    }, { passive: true });
    window.addEventListener('resize', updateTfStepNav);
  }


  /* 截图放大镜：内联 2x 图先显示，灯箱自动加载 4x 超分高清原图；最大倍率限制在“原图像素极限”内，放大后文字依旧清晰 */
  var lbState = { z: 1, min: 1, max: 5, step: 0.25, tx: 0, ty: 0, dragged: false,
    baseNW: 0, baseNH: 0, hdSrc: '', hdReady: false, hdFailed: false, token: 0, pendingZoom: 0 };
  function lbDpr() { return window.devicePixelRatio || 1; }
  /* 100% 时图片的显示宽度（与 CSS max-width/max-height 的适应屏幕结果一致） */
  function lbFitWidth() {
    var stage = $('trLightboxStage');
    if (!stage || !lbState.baseNW || !lbState.baseNH) return 0;
    var cs = window.getComputedStyle(stage);
    var aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    return Math.min(aw, ah * lbState.baseNW / lbState.baseNH);
  }
  /* 最大缩放：渲染所需像素 ≤ 可用原图像素 × 1.04。
     高清原图（4x，为内联 2x 图的 2 倍）加载完成前，只按内联位图计算上限，保证任何时刻放大都不拉虚 */
  function lbCap() {
    var fitW = lbFitWidth();
    if (!fitW) return 1;
    var factor = lbState.hdReady ? 2 : 1;
    var avail = (lbState.baseNW * factor * 1.04) / (fitW * lbDpr());
    return Math.max(1, Math.min(lbState.max, Math.floor(avail * 4 + 1e-6) / 4));
  }
  function lbApply() {
    var img = $('trLightboxImg'), stage = $('trLightboxStage'), pct = $('trZoomPct');
    if (!img) return;
    var cap = lbCap();
    if (lbState.z > cap) lbState.z = cap;
    img.style.transform = 'translate(' + lbState.tx + 'px, ' + lbState.ty + 'px) scale(' + lbState.z + ')';
    if (pct) pct.textContent = Math.round(lbState.z * 100) + '%';
    if (stage) stage.classList.toggle('is-zoomed', lbState.z > 1.001);
    var zin = $('trZoomIn');
    if (zin) {
      var loadingHd = !!(lbState.hdSrc && !lbState.hdReady && !lbState.hdFailed);
      var atMax = lbState.z >= cap - 0.001;
      zin.classList.toggle('is-max', atMax);
      zin.setAttribute('aria-disabled', atMax ? 'true' : 'false');
      zin.title = atMax ? (loadingHd ? '高清原图加载中…' : ('已到原图极限（' + Math.round(cap * 100) + '%）')) : '放大（+）';
    }
    var hd = $('trLbHd');
    if (hd) {
      var showHd = !!(lbState.hdSrc && !lbState.hdFailed);
      hd.hidden = !showHd;
      hd.classList.toggle('is-loading', showHd && !lbState.hdReady);
      hd.textContent = lbState.hdReady ? '高清原图' : '高清加载中…';
    }
  }
  /* 放大后拖动时，图片不能整张被拖出视野（保持中心区域始终可见） */
  function lbClampPan() {
    var stage = $('trLightboxStage');
    var fitW = lbFitWidth();
    if (!stage || !fitW) { lbState.tx = 0; lbState.ty = 0; return; }
    var cs = window.getComputedStyle(stage);
    var aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var fitH = fitW * lbState.baseNH / lbState.baseNW;
    var maxX = Math.max(0, (fitW * lbState.z - aw) / 2);
    var maxY = Math.max(0, (fitH * lbState.z - ah) / 2);
    lbState.tx = Math.max(-maxX, Math.min(maxX, lbState.tx));
    lbState.ty = Math.max(-maxY, Math.min(maxY, lbState.ty));
  }
  function lbReset() {
    lbState.z = 1; lbState.tx = 0; lbState.ty = 0;
    lbApply();
  }
  function lbSetZoom(z, clientX, clientY) {
    var stage = $('trLightboxStage');
    var cap = lbCap();
    z = Math.round(z * 100) / 100;
    // 高清原图还在加载、当前上限不够：记下这一下，等高清加载完成后自动放大到位（不丢点击）
    if (lbState.hdSrc && !lbState.hdReady && !lbState.hdFailed && z > cap + 0.001) {
      lbState.pendingZoom = Math.min(lbState.max, Math.max(lbState.pendingZoom || 0, z));
      return;
    }
    z = Math.max(lbState.min, Math.min(cap, z));
    if (z === lbState.z) { lbApply(); return; }
    if (stage && typeof clientX === 'number') {
      var r = stage.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var ratio = z / lbState.z;
      var px = clientX - cx, py = clientY - cy;
      lbState.tx = px - ratio * (px - lbState.tx);
      lbState.ty = py - ratio * (py - lbState.ty);
    }
    lbState.z = z;
    lbClampPan();
    lbApply();
  }
  /* 悬停 / 触摸时提前把高清原图缓存进浏览器，点开时几乎即时替换 */
  var lbHdCache = {};
  function prefetchTrHd(hd) {
    if (!hd || lbHdCache[hd]) return;
    var im = new Image();
    lbHdCache[hd] = im;
    im.src = hd;
  }
  function openTrLightbox(src, alt, hdSrc, baseNW, baseNH) {
    var lb = $('trLightbox');
    if (!lb || !src) return;
    var img = $('trLightboxImg') || lb.querySelector('img');
    var token = ++lbState.token;
    lbState.baseNW = baseNW || 0;
    lbState.baseNH = baseNH || 0;
    lbState.hdSrc = hdSrc || '';
    lbState.hdReady = false;
    lbState.hdFailed = false;
    lbState.pendingZoom = 0;
    img.src = src;
    img.alt = alt || '操作截图';
    lb.hidden = false;
    document.body.classList.add('tr-lb-open');
    lbState.z = 1; lbState.tx = 0; lbState.ty = 0;
    if ((!lbState.baseNW || !lbState.baseNH) && img.naturalWidth) {
      lbState.baseNW = img.naturalWidth; lbState.baseNH = img.naturalHeight;
    }
    lbApply();
    if (lbState.hdSrc) {
      var pre = lbHdCache[lbState.hdSrc] || new Image();
      lbHdCache[lbState.hdSrc] = pre;
      var doSwap = function () {
        if (token !== lbState.token || lb.hidden || !pre.naturalWidth) return;
        var im = $('trLightboxImg');
        if (im) im.src = lbState.hdSrc;
        lbState.hdReady = true;
        lbApply();
        if (lbState.pendingZoom) {
          var pz = lbState.pendingZoom;
          lbState.pendingZoom = 0;
          lbSetZoom(pz);
        }
      };
      var ready = function () {
        if (pre.decode) pre.decode().then(doSwap, doSwap); else doSwap();
      };
      pre.onload = ready;
      pre.onerror = function () {
        if (token === lbState.token) { lbState.hdFailed = true; lbApply(); }
      };
      if (pre.complete && pre.naturalWidth) { ready(); }
      else { pre.src = lbState.hdSrc; }
    }
    var closeBtn = $('trLightboxClose');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeTrLightbox() {
    var lb = $('trLightbox');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    lbState.token++;
    var img = $('trLightboxImg') || lb.querySelector('img');
    if (img) img.removeAttribute('src');
    document.body.classList.remove('tr-lb-open');
    lbState.z = 1; lbState.tx = 0; lbState.ty = 0;
    lbState.hdReady = false; lbState.hdFailed = false; lbState.pendingZoom = 0;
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
    var qs = WIZ_QUESTIONS.filter(function (q) { return q.for.indexOf(lic) >= 0; });
    if (!qs.length) {
      return lic === 'company' ? '<div class="reg-wizard no-print"><p class="wiz-hint" style="padding-left:0;margin:0">公司必须有注册地址（不能用平台网络场所）。</p></div>' : '';
    }
    var html = '<div class="reg-wizard no-print">' +
      '<p class="reg-wizard-title">先点选下面的问题，材料清单只列出你真正要交的</p>';
    qs.forEach(function (q) {
      var opts = q.options.map(function (o) {
        var on = p[q.key] === o.v;
        return '<button type="button" class="chip wiz-chip' + (on ? ' active' : '') + '" data-wiz-key="' + q.key + '" data-wiz-val="' + o.v + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + escapeHtml(o.t) + '</button>';
      }).join('');
      html += '<div class="wiz-row"><span class="wiz-label">' + escapeHtml(q.label) + '</span><div class="wiz-opts" role="group" aria-label="' + escapeHtml(q.label) + '">' + opts + '</div></div>';
      var hint = WIZ_HINTS[q.key] && WIZ_HINTS[q.key][p[q.key]];
      if (hint) html += '<p class="wiz-hint">' + escapeHtml(hint) + '</p>';
    });
    html += '</div>';
    return html;
  }

  function renderMaterialList(lic) {
    var prof = effectiveProfile(lic);
    if (lic === 'individual' && !prof.venue) {
      return '<p class="step-mat-sum">当前主体：' + LICENSE_NAMES[lic] + ' · <b>先在上面选一下「经营场地」</b>，材料清单马上按你的情况生成</p>' +
        '<p class="mat-hint">实体店 / 仓库 → 要<b>「房产证 + 租赁合同」</b>（住宅开店需有利害关系业主同意；多地可用“住所（经营场所）申报承诺书”替代房产证）；纯网店 → 要<b>平台开具的「网络经营场所证明」</b>；没有平台的（微商、私域等）→ 按经营者住所（如自家）登记，以当地窗口口径为准。两种情况都要备：身份证正反面照片。</p>' +
        '<div class="step-tip">照片要求：身份证拍全四角、不反光；线上一般直接传照片，数据能核验的免交纸质件。</div>' +
        '<div class="step-later"><h5>领照后再办（注册时不交，不计入上面的进度）</h5><ul>' +
        LATER_MATERIALS.map(function (x) { return '<li><b>' + escapeHtml(x.title) + '</b>：' + escapeHtml(x.tip) + '</li>'; }).join('') +
        '</ul></div>' +
        '<div class="step-mat-actions no-print"><button type="button" class="btn-text" id="regCopyMaterials">复制材料清单</button><button type="button" class="btn-text" id="regResetMatChecks">清空勾选</button></div>';
    }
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
      '<div class="step-tip">照片要求：身份证拍全四角、不反光；线上一般直接传照片，数据能核验的免交纸质件。</div>' +
      (lic === 'individual' ? '<div class="step-later"><h5>领照后再办（注册时不交，不计入上面的进度）</h5><ul>' +
        LATER_MATERIALS.map(function (x) { return '<li><b>' + escapeHtml(x.title) + '</b>：' + escapeHtml(x.tip) + '</li>'; }).join('') +
      '</ul></div>' : '') +
      '<div class="step-mat-actions no-print"><button type="button" class="btn-text" id="regCopyMaterials">复制材料清单</button><button type="button" class="btn-text" id="regResetMatChecks">清空勾选</button></div>';
  }

  function stepDoneBar(st, lic) {
    var done = !!(lic && state.done[lic][st.id]);
    var last = st.id === STEPS.length;
    var label = done ? '已完成 · 点击撤销标记' : (last ? '这一步办完了，标记为已完成' : '这一步办完了，下一步 →');
    return '<div class="step-done no-print"><button type="button" class="step-done-btn' + (done ? ' is-done' : '') + '" data-step-done="' + st.id + '">' + label + '</button></div>';
  }

  function renderSteps() {
    var lic = state.license;
    var doneCount = STEPS.filter(function (st) { return !!state.done[lic][st.id]; }).length;
    var html = '<p class="reg-progress" id="regStepProgress">已办完 <b>' + doneCount + '</b> / ' + STEPS.length + ' 步' +
      (doneCount === 0 ? '　从第 1 步开始，每步最多 20 分钟。' : (doneCount === STEPS.length ? '　6 步全部完成。' : '　按顺序往下做即可。')) + '</p>';

    html += STEPS.map(function (st) {
      var open = !!state.openSteps[st.id];
      var done = !!state.done[lic][st.id];
      var bodyHtml = '';
      if (open) {
        if (st.mats) {
          bodyHtml = '<div class="step-body">' + renderWizard(lic) + renderMaterialList(lic) + (st.shots ? st.shots(lic) : '') + stepDoneBar(st, lic) + '</div>';
        } else {
          bodyHtml = '<div class="step-body">' + st.body(lic) + stepDoneBar(st, lic) + '</div>';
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
    var prof = effectiveProfile(lic);
    var mats = applicableMaterials(lic);
    var done = state.checked[lic];
    var lines = [];
    lines.push('【轻税算 · 注册执照材料清单】主体：' + LICENSE_FULL_NAMES[lic]);
    lines.push('依据：国市监注发〔2026〕5号《经营主体登记提交材料规范（2026年版）》（2026-05-01 起施行）');
    lines.push('');
    if (lic === 'individual' && !prof.venue) {
      lines.push('一、现在要准备的注册材料（先回网站第 2 步选「经营场地」，清单按选择生成）');
      lines.push('1. 经营者身份证正反面照片 + 本人实名手机号 —— 拍清楚，四角都在画面内');
      lines.push('2. 场所证明（二选一）：实体店/仓库 → 房产证 + 租赁合同；纯网店 → 平台出具的“网络经营场所证明”');
    } else {
    lines.push('一、现在要准备的注册材料（' + mats.length + ' 项）');
    mats.forEach(function (m, i) {
      var mark = done.indexOf(m.id) >= 0 ? '[已备妥]' : '[未备妥]';
      lines.push((i + 1) + '. ' + mark + ' ' + m.title + ' —— ' + m.tip);
    });
    }
    if (lic === 'individual') {
      lines.push('', '二、领照后再办（注册时不交，不计入材料进度）');
      LATER_MATERIALS.forEach(function (x, i) { lines.push((i + 1) + '. ' + x.title + ' —— ' + x.tip); });
    }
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
      if (document.body.classList.contains('an-printing-active')) return;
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
      } else if (state.module === 'tax-filing') {
        tfPrintBackup = qa('#taxFilingView details').map(function (d) { return { d: d, open: d.open }; });
        tfPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-税务申报指南-' + (state.tfBoard === 'company' ? '有限公司' : '个体工商户');
      } else if (state.module === 'annual-report') {
        anPrintBackup = qa('#annualReportView details').map(function (d) { return { d: d, open: d.open }; });
        anPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-工商年报办理指南-' + (anState.board === 'company' ? '有限公司' : '个体工商户');
      } else if (state.module === 'invoicing') {
        opPrintBackup = qa('#openingView details').map(function (d) { return { d: d, open: d.open }; });
        opPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-开票业务办理指南-' + (opState.board === 'company' ? '有限公司' : '个体工商户');
      } else if (state.module === 'biz-change') {
        chPrintBackup = qa('#changeView details').map(function (d) { return { d: d, open: d.open }; });
        chPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-执照信息变更办理指南-' + (chState.board === 'company' ? '有限公司' : '个体工商户');
      } else if (state.module === 'biz-cancel') {
        zxPrintBackup = qa('#cancelView details').map(function (d) { return { d: d, open: d.open }; });
        zxPrintBackup.forEach(function (x) { x.d.open = true; });
        document.title = '轻税算-执照注销办理指南-' + (zxState.board === 'company' ? '有限公司' : '个体工商户');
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
      if (tfPrintBackup) {
        tfPrintBackup.forEach(function (x) { x.d.open = x.open; });
        tfPrintBackup = null;
      }
      if (anPrintBackup) {
        anPrintBackup.forEach(function (x) { x.d.open = x.open; });
        anPrintBackup = null;
      }
      if (opPrintBackup) {
        opPrintBackup.forEach(function (x) { x.d.open = x.open; });
        opPrintBackup = null;
      }
      if (chPrintBackup) {
        chPrintBackup.forEach(function (x) { x.d.open = x.open; });
        chPrintBackup = null;
      }
      if (zxPrintBackup) {
        zxPrintBackup.forEach(function (x) { x.d.open = x.open; });
        zxPrintBackup = null;
      }
    });
  }

  /* ==================== 04 工商年报申报板块（v3.9 正式版） ==================== */
  var AN_KEY_DONE = 'qingshisuan-annual-done-v1';
  var AN_KEY_PREFS = 'qingshisuan-annual-prefs-v1';
  var AN_PROVS = [{"name":"北京","code":"110000","taxUrl":"https://etax.beijing.chinatax.gov.cn/"},{"name":"天津","code":"120000","taxUrl":"https://etax.tianjin.chinatax.gov.cn/"},{"name":"河北","code":"130000","taxUrl":"https://etax.hebei.chinatax.gov.cn/"},{"name":"山西","code":"140000","taxUrl":"https://etax.shanxi.chinatax.gov.cn/"},{"name":"内蒙古","code":"150000","taxUrl":"https://etax.neimenggu.chinatax.gov.cn/"},{"name":"辽宁","code":"210000","taxUrl":"https://etax.liaoning.chinatax.gov.cn/"},{"name":"吉林","code":"220000","taxUrl":"https://www.chinatax.gov.cn/"},{"name":"黑龙江","code":"230000","taxUrl":"https://etax.heilongjiang.chinatax.gov.cn/"},{"name":"上海","code":"310000","taxUrl":"https://etax.shanghai.chinatax.gov.cn/"},{"name":"江苏","code":"320000","taxUrl":"https://etax.jiangsu.chinatax.gov.cn/"},{"name":"浙江","code":"330000","taxUrl":"https://etax.zhejiang.chinatax.gov.cn/"},{"name":"安徽","code":"340000","taxUrl":"https://etax.anhui.chinatax.gov.cn/"},{"name":"福建","code":"350000","taxUrl":"https://etax.fujian.chinatax.gov.cn/"},{"name":"江西","code":"360000","taxUrl":"https://etax.jiangxi.chinatax.gov.cn/"},{"name":"山东","code":"370000","taxUrl":"https://etax.shandong.chinatax.gov.cn/"},{"name":"河南","code":"410000","taxUrl":"https://etax.henan.chinatax.gov.cn/"},{"name":"湖北","code":"420000","taxUrl":"https://etax.hubei.chinatax.gov.cn/"},{"name":"湖南","code":"430000","taxUrl":"https://etax.hunan.chinatax.gov.cn/"},{"name":"广东","code":"440000","taxUrl":"https://etax.guangdong.chinatax.gov.cn/"},{"name":"广西","code":"450000","taxUrl":"https://etax.guangxi.chinatax.gov.cn/"},{"name":"海南","code":"460000","taxUrl":"https://etax.hainan.chinatax.gov.cn/"},{"name":"重庆","code":"500000","taxUrl":"https://etax.chongqing.chinatax.gov.cn/"},{"name":"四川","code":"510000","taxUrl":"https://etax.sichuan.chinatax.gov.cn/"},{"name":"贵州","code":"520000","taxUrl":"https://etax.guizhou.chinatax.gov.cn/"},{"name":"云南","code":"530000","taxUrl":"https://etax.yunnan.chinatax.gov.cn/"},{"name":"西藏","code":"540000","taxUrl":"https://www.chinatax.gov.cn/"},{"name":"陕西","code":"610000","taxUrl":"https://etax.shaanxi.chinatax.gov.cn/"},{"name":"甘肃","code":"620000","taxUrl":"https://etax.gansu.chinatax.gov.cn/"},{"name":"青海","code":"630000","taxUrl":"https://etax.qinghai.chinatax.gov.cn/"},{"name":"宁夏","code":"640000","taxUrl":"https://www.chinatax.gov.cn/"},{"name":"新疆","code":"650000","taxUrl":"https://www.chinatax.gov.cn/"}];
  var anState = { mode: 'normal', board: 'individual', prov: '', done: {}, open: { 1: true }, touchedBoard: false, initialized: false };
  var anPrintBackup = null;

  function anIsPlainObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function anProvObj() {
    for (var i = 0; i < AN_PROVS.length; i++) if (AN_PROVS[i].name === anState.prov) return AN_PROVS[i];
    return null;
  }
  function anGsxtCreditUrl() {
    var p = anProvObj();
    return p ? ('https://shiming.gsxt.gov.cn/subPubSys-' + p.code + '.html') : 'https://www.gsxt.gov.cn/index.html';
  }
  function anGsxtTaxUrl() {
    var p = anProvObj();
    return p ? p.taxUrl : 'https://www.chinatax.gov.cn/';
  }
  function anShot(name, alt, cap) {
    return '<figure class="tr-shot"><img src="assets/annual/' + name + '.jpg" data-hd="assets/hd/annual/' + name + '.webp" decoding="async" alt="' + alt + '"><figcaption>' + cap + '</figcaption></figure>';
  }
  function anLinkBar(items) {
    var s = items.map(function (it) {
      var attr = it.provKind ? (' data-prov-link="' + it.provKind + '"' + (it.dyn ? ' data-dyn-text="1"' : '')) : '';
      return '<a class="an-ext-link" href="' + it.href + '" target="_blank" rel="noopener noreferrer"' + attr + '>' + it.text + ' ↗</a>';
    }).join('');
    return '<div class="an-linkbar"><span class="an-linkbar-lb">快捷直达：</span>' + s + '</div>';
  }
  function anUpdateProvLinks() {
    var view = $('annualReportView');
    if (!view) return;
    var p = anProvObj(), label = p ? p.name : '';
    qa('[data-prov-link]', view).forEach(function (a) {
      var kind = a.getAttribute('data-prov-link');
      if (kind === 'credit') {
        a.href = anGsxtCreditUrl();
        if (a.hasAttribute('data-dyn-text')) a.textContent = (p ? (label + '·信用修复直达') : '本省直达（先选省）') + ' ↗';
      } else if (kind === 'tax') {
        a.href = anGsxtTaxUrl();
        if (a.hasAttribute('data-dyn-text')) a.textContent = (p ? (label + '电子税务局') : '电子税务局（先选省直达）') + ' ↗';
      }
    });
  }

  function anJumpBox() {
    return '<div class="an-jump-box">' +
      '<a class="an-jump-link" href="https://www.gsxt.gov.cn/index.html" target="_blank" rel="noopener noreferrer">↗ 一键打开国家企业信用信息公示系统（官网）</a>' +
      '<button type="button" class="an-copy-btn" data-an-copy="1">复制官网网址</button>' +
      '<span class="an-jump-tip">点左边蓝色按钮会在<b>新标签页</b>打开官方申报网站，打开后点右上角「导航」选你所在的省份。如果浏览器拦了弹窗，点「复制官网网址」粘到浏览器地址栏打开。官网地址：<b>www.gsxt.gov.cn</b></span></div>';
  }

  function anLoginBody() {
    return '<p><b>准备：</b>执照上的<b>统一社会信用代码</b>、联络员身份证号和手机（收验证码）；或者手机里已下载好的「电子营业执照」。</p>' +
      '<div class="tr-tip"><b>第一次用电子营业执照？</b>微信搜小程序「电子营业执照」→ 点「<b>下载执照</b>」→ 法人/经营者<b>人脸识别</b>实名认证后下载，下载好了再回来扫码登录。</div>' +
      anJumpBox() +
      anLinkBar([
        { text: '国家公示系统官网首页', href: 'https://www.gsxt.gov.cn/index.html' },
        { text: (anProvObj() ? anProvObj().name + '·直达入口' : '本省直达（先选省）'), href: anGsxtCreditUrl(), provKind: 'credit', dyn: true }
      ]) +
      '<ol class="an-list">' +
      '<li>进入官网后：点右上角「<b>导航</b>」选执照所在的省份 → 点「<b>企业信息填报</b>」。</li>' +
      '<li>选「<b>工商联络员登录</b>」：填信用代码和联络员身份证号 → 点「获取验证码」输短信码 → 点「登录」。也可以切「<b>电子营业执照登录</b>」扫码。</li></ol>' +
      (anState.board === 'individual'
        ? '<div class="tr-tip"><b>个体户还能这么登：</b>多数省份支持直接用「<b>经营者身份证号</b>」登录；手机上用微信「<b>电子营业执照</b>」小程序首页点「年度报告」，或在微信/支付宝搜「国家企业信用信息公示系统」小程序选「年度报告」也能报。</div>'
        : '') +
      '<div class="tr-warn"><b>登不进去先看这两处：</b>第一次网上报提示找不到联络员 → 点登录框下方「<b>企业联络员注册</b>」；换手机号收不到码 → 点「<b>企业联络员变更</b>」。</div>' +
      '<div class="tr-shots grid2">' +
      anShot('s1-home', '公示系统首页企业信息填报入口', '<b>第 1 下点这里：</b>首页红框里的「企业信息填报」（右上角「导航」可换省份）。来源：市监局年报指南原图') +
      anShot('s1-login', '工商联络员登录页面', '<b>登录页：</b>填框内信息、收短信验证码点「登录」；也可切上方「电子营业执照登录」。来源：市监局年报指南原图') +
      '</div>';
  }

  function anFieldBlock(board) {
    if (board === 'individual') {
      return '<div class="tr-tip"><b>一句话照抄：</b>地址和电话填<b>现在能联系到你的</b>，经营和资产数字填<b>所报那一年</b>的。每填完一页点「<b>保存</b>」再翻下一页。</div>' +
        '<table class="tr-mini">' +
        '<tr><th style="width:30%">页面栏目</th><td><b>照着这样填</b></td></tr>' +
        '<tr><th>联系电话 / 地址</th><td>填当前真实在用的电话和通信地址。<b>注意：联系电话会向社会公开（国家规定不能隐藏），通信地址也一样！</b>介意私人手机被推销骚扰的，可填店铺座机或工作手机号（要保证市监打电话能打通）。</td></tr>' +
        '<tr><th>从业人数</th><td>上年 12 月末在职、发<b>工资</b>的职工人数（参考<b>劳动合同</b>与工资表口径）；经营者本人未领工资是否计入，以本省页面提示为准</td></tr>' +
        '<tr><th>生产经营 / 资产</th><td>按该年实际营业收入填（含<b>未开票</b>收入：微信/支付宝收的钱没开票也要算）和资产情况；页面有「关联税务数据」授权按钮可勾选带入后核对，没有就照账手填</td></tr>' +
        '<tr><th>网站或网店</th><td>有网店或网站：点「是」填名称、网址；纯线下门店：点「<b>否</b>」</td></tr></table>' +
        '<div class="tr-warn"><b>单位看清是「万元」：</b>一般只填数字（比如 8 万元填 <b>8</b>），不要多加“万”字，更别把元直接填进去。提交前看一眼页面输入框旁标的单位字。</div>' +
        anLinkBar([{ text: (anProvObj() ? anProvObj().name + '电子税务局' : '电子税务局（先选省直达）'), href: anGsxtTaxUrl(), provKind: 'tax', dyn: true }]);
    }
    return '<div class="tr-tip"><b>照抄原则：</b>地址电话填<b>现在</b>的，出资和资产填<b>该年末</b>的。每页点「保存」再翻页。</div>' +
      '<table class="tr-mini">' +
      '<tr><th style="width:25%">重点栏</th><td><b>照抄口径（单位万元）</b></td></tr>' +
      '<tr><th>股东出资</th><td><b>每年都要重新填</b>（不变也重填保存）；<b>每个股东单独一行</b>：认缴按章程、实缴按公户到账累计，时间填最后一笔进账日；未实缴实缴栏按提示<b>留空</b>，到期没缴<b>照实填</b>。只公示出资额，<b>不公示身份证号</b></td></tr>' +
      '<tr><th>金额单位 / 负号</th><td>只填数字（50万填50）。<b>亏损用负号</b>：亏 8 万元填 <b>-8</b>，别填 0</td></tr>' +
      '<tr><th>税务数据带入</th><td><b>部分省份</b>支持授权带入：有「税务共享」按钮就带入核对，<b>没有就照财务报表手填</b>（不影响申报）；收入含<b>未开票</b>（微信收款也算），与税务口径<b>一致</b></td></tr>' +
      '<tr><th>资产勾稽 / 纳税</th><td><b>勾稽</b>：资产=负债+所有者权益；资产/利润/纳税可选「<b>不公示</b>」（电话地址股东出资会公示）；纳税总额一般不含<b>代扣代缴</b>个税</td></tr></table>' +
      '<div class="tr-shots grid2">' +
      anShot('s3-co-base', '公司企业基本信息填写表', '<b>基本信息页：</b>红框「是否有网站或网店」没有点「否」，填完点底部「保存」') +
      anShot('s3-co-invest', '股东及出资信息添加窗口', '<b>股东出资弹窗：</b>每个股东一行，认缴按章程、实缴按公户到账填（金额单位：万元）') +
      '</div>' +
      '<div class="tr-shots one">' + anShot('s3-co-asset', '资产状况信息表可选不公示', '<b>资产状况页：</b>红框里每行都是「万元」单位，右边可自选「公示 / 不公示」') + '</div>' +
      '<details class="an-subfold"><summary>还有四小栏（股权变更、对外投资、社保、担保）怎么填？点开看</summary><div class="an-subfold-in"><table class="tr-mini">' +
      '<tr><th style="width:28%">栏目</th><td><b>怎么填</b></td></tr>' +
      '<tr><th>股权变更信息</th><td>两步走：先在「<b>基本信息</b>」页把「本年度是否发生股东股权转让」选成「是」，再到本栏填转让明细，别一是一否</td></tr>' +
      '<tr><th>对外投资信息</th><td>该年度拿钱投资了别的公司才填；没有点「否」（开分公司不算）</td></tr>' +
      '<tr><th>社保信息</th><td>参保人数填 12 月末人数；单位缴费基数填 <b>1-12月</b> 各月基数加起来的累计总数（不是一个月！）；缴费金额含单位+个人部分（不含补缴欠费和预缴）；没交的填 0。<br><a href="https://si.12333.gov.cn/" target="_blank" rel="noopener noreferrer" style="color:#0a54c2;font-weight:600">去国家社保平台查缴费记录 ↗</a></td></tr>' +
      '<tr><th>对外担保（如有）</th><td>替别人做保证担保才填；<b>担保信息可单条选择是否公示（可不公示）</b>，但内容要如实填</td></tr>' +
      '</table></div></details>' +
      anLinkBar([{ text: (anProvObj() ? anProvObj().name + '电子税务局' : '电子税务局（先选省直达）'), href: anGsxtTaxUrl(), provKind: 'tax', dyn: true }]);
  }

  function anNextBtns() {
    return '<div class="an-nextrow">' +
      '<button type="button" class="btn-blue" data-an-go03="1">去 03 税务申报 · 看报税记录 →</button>' +
      '<button type="button" class="btn-text" data-an-go06="1">执照信息要改？去 06 · 执照信息变更 →</button></div>';
  }

  var AN_STEPS = {
    normal: [
      { no: 1, title: '登录公示系统，选对省份', sub: '可点下方按钮直接打开官网', tags: [['约 2 分钟',''],['必办','must']], body: anLoginBody },
      { no: 2, title: '点「年度报告填写」，选对年份', sub: '选上一年度，勾「已阅」点确认', tags: [['约 1 分钟',''],['必办','must']], body: function () {
        return anLinkBar([{ text: '打开公示系统（选省登录填报）', href: 'https://www.gsxt.gov.cn/index.html' }]) +
          '<ol class="an-list"><li>登录后点「<b>年度报告填写</b>」。</li><li>年份选「<b>上一年度</b>」（例如 2027 年报「<b>2026年度报告</b>」）。</li><li>须知拉到最下勾「<b>已阅</b>」→ 点「<b>确认</b>」。</li></ol>' +
          '<div class="tr-warn"><b>提示有往年漏报？</b>系统会要求先补旧年：直接回页面顶部，把申报类型切到「补之前未申报的」跟着走更顺。</div>' +
          '<div class="tr-shots one">' + anShot('s2-year', '选择年度报告年份并勾选已阅界面示意', '<b>选年份 → 勾「已阅」→ 点「确认」：</b>各省按钮位置略有不同，认准这三个词（界面示意图）') + '</div>';
      } },
      { no: 3, title: '填表：按你的主体照下面口径填', sub: '', tags: [['',''],['必办','must']], body: anFieldBlock },
      { no: 4, title: '提交并公示，查到记录才算完', sub: '只点「保存」不算报完，必须点「提交并公示」', tags: [['约 2 分钟',''],['最关键','must']], body: function () {
        return '<ol class="an-list"><li>所有页填完点「<b>预览并公示</b>」。</li><li>拉到底点「<b>提交并公示</b>」（部分省份叫「保存并公示」）。</li><li>回公示系统首页<b>搜你的店名/公司名</b> → 点进详情页「<b>年度报告信息</b>」，看到刚报的年份 = <b>办完了</b>。</li></ol>' +
          '<div class="tr-warn"><b>最多人栽在这一步：</b>只点每页的「保存」就关网页 = 只存草稿、没报上去！一定要点「提交并公示」并搜到记录。</div>' +
          '<div class="tr-tip"><b>刚提交立刻搜没搜到？</b>可能是系统同步<b>延迟</b>（高峰期常见），先等 10–30 分钟再查；超过半小时还没有，再登录检查是否漏点「提交并公示」。本年度 6月30日前填错可以改完再提交。</div>' +
          '<p style="font-size:12.5px;color:#666">在打印店或别人电脑上登录操作的，查完记得点页面右上角「<b>退出登录</b>」，免得别人误改。</p>' +
          anLinkBar([{ text: '去公示系统首页搜名字查记录', href: 'https://www.gsxt.gov.cn/index.html' }]) +
          '<div class="tr-shots one">' + anShot('s4-submit', '提交并公示按钮特写', '<b>认红框这个按钮：</b>预览页最下方中间的「提交并公示」（市监局指南原图局部）') + '</div>';
      } },
      { no: 5, title: '报完核对一下，明年别忘', sub: '确认「已公示」，明年 1–6 月接着报', tags: [['收尾','']], body: function () {
        return anLinkBar([{ text: '去公示系统查年报记录', href: 'https://www.gsxt.gov.cn/index.html' }]) +
          '<ol class="an-list">' +
          '<li><b>查一次状态：</b>公示系统搜自己名字，确认「年度报告信息」里本年状态为「<b>已公示</b>」。</li>' +
          '<li><b>记住明年时间：</b>明年 1月1日–6月30日接着报下一年的（今年刚领执照的，明年是第一次报）。</li>' +
          '<li><b>别和报税搞混：</b>工商年报一年一次在这里办；增值税等按季报税在电子税务局（看 03 板块）。</li></ol>' + anNextBtns();
      } }
    ],
    back: [
      { no: 1, title: '登录公示系统（补报同样在这里登）', sub: '补报办事不收手续费', tags: [['约 2 分钟',''],['第一步','must']], body: anLoginBody },
      { no: 2, title: '先查清：漏了哪几年？有没有被列异常？', sub: '列表里显示「未报送」的就是欠账年份', tags: [['先查清楚','must']], body: function () {
        return anLinkBar([{ text: '去公示系统查漏报/查异常名录', href: 'https://www.gsxt.gov.cn/index.html' }]) +
          '<ol class="an-list">' +
          '<li>登录后点「<b>年度报告填写</b>」，看年份列表：状态是「<b>未报送</b>」的往年，就是漏掉的。</li>' +
          '<li>想知道有没有被列异常：退回公示系统首页<b>搜自己名字</b>，进详情页看「<b>列入经营异常名录信息</b>」，看原因是不是「未依照规定报送年度报告」（如果是因为地址联系不上被列的，见底部特殊情况）。</li>' +
          '<li>拿手机备忘录把漏掉的年份按<b>从早到晚</b>列出来（例如：先补 2024，再补 2025，最后报 2026）。</li></ol>' +
          '<div class="tr-warn"><b>顺序别乱：</b>先把最早漏掉的年份补完，再补后面的年份，最后报今年的；不然系统会提示“存在未报送的上一年度”。</div>' +
          '<div class="tr-shots one">' + anShot('s-back-list', '年度报告列表漏报年份补报顺序示意', '<b>看列表认「未报送」：</b>从最早漏报的年份点开始「去补报」（界面示意图）') + '</div>';
      } },
      { no: 3, title: '按最早年份开始，一年一年补填', sub: '每年的最后都要点「提交并公示」', tags: [['漏几年补几年','must']], body: function (b) {
        return '<div class="tr-warn" style="background:#fff4e5;border-color:#f3c78b;color:#7a3d00"><b>两件事一定看清：</b><br>① <b>去年的账别填今年的数</b>：补哪一年，经营/资产数字就填那一年 12月31日 的账（地址电话填现在能找到你的）。<br>② <b>补报提交公示后不能再改</b>（跟本年度 6月30日前可改不一样）！点提交前逐字核对数字。</div>' +
          anFieldBlock(b) +
          '<div class="tr-tip"><b>一年一循环：</b>这一年填完 → 点「预览并公示」→ 核对无误点「提交并公示」→ 再回到年度列表，选下一年继续补。</div>';
      } },
      { no: 4, title: '逐个确认：每一年都显示「已公示」', sub: '只补进去不算，必须查到公示记录', tags: [['必查','must']], body: function () {
        return '<ol class="an-list">' +
          '<li>回到国家企业信用信息公示系统首页，在搜索框输入<b>你的店名/公司名</b>。</li>' +
          '<li>点进详情页找「<b>年度报告信息</b>」，核对你补的每一个年份后面是否都显示「<b>已公示</b>」（刚补完若没刷出，等一会儿同步延迟后再查）。</li>' +
          '<li>缺哪一年没显示 → 先检查那一年的「<b>提交并公示</b>」有没有点（只保存不算；提醒：往年补报提交后<b>不能再改</b>，所以当时务必核对准）。</li></ol>' +
          '<div class="tr-tip"><b>顺手留凭证（下一步上传要用）：</b>在预览页点「<b>打印</b>」按钮把补报年报另存为 PDF，或直接截图「年度报告信息」已公示页面存好。</div>' +
          anLinkBar([{ text: '去公示系统查已公示记录', href: 'https://www.gsxt.gov.cn/index.html' }]) +
          '<div class="tr-shots one">' + anShot('s4-submit', '提交并公示按钮特写', '<b>补报的最后一步也是点它：</b>「提交并公示」按钮（市监局指南原图局部）') + '</div>';
      } },
      { no: 5, title: '最后一步：申请移出经营异常（信用修复）', sub: '补报不会自动消异常，这一步一定要做', tags: [['手续免费','must']], body: function () {
        return '<p>补报只是把欠的年报交上去，之前因漏报被列进<b>经营异常名录</b>的记录，要<b>主动申请移出</b>才会消除。</p>' +
          '<div class="an-doc-box">' +
          '<p class="an-doc-h"><b>第一步：拿到两份表格（推荐直接用第一个按钮查看并打印）</b></p>' +
          '<div class="an-doc-btns">' +
          '<button type="button" class="btn-blue" data-open-print="1">查看并直接打印两份空白表（A4）</button>' +
          '<a class="an-doc-dl" href="assets/annual/forms/repair-form.doc" download="信用修复申请表（官方模板）.doc">下载《信用修复申请表》官方 Word 原件 ↓</a>' +
          '<a class="an-doc-dl" href="assets/annual/forms/promise-letter.doc" download="守信承诺书（官方模板）.doc">下载《守信承诺书》官方 Word 原件 ↓</a></div>' +
          '<p class="an-doc-tip">两份官方 Word 已放在本站服务器，点即下载、不怕打不开。若手机上看不了 Word，用第一个按钮直接查看并打印成 A4（打印窗口也可选「另存为 PDF」）。公司由<b>法定代表人签字并盖公章</b>；个体户<b>经营者本人签字即可</b>（官方填表须知：个体户无需公章）。</p>' +
          '<p class="an-doc-tip" style="background:#fff6eb;border-radius:8px;padding:7px 10px"><b>“申请事实和理由”不会写？照抄这句：</b>因未按规定期限报送 ____ 年度年度报告被列入经营异常名录，现已补报 ____ 年度年度报告并公示，履行了年报公示义务，特申请移出经营异常名录。</p></div>' +
          anLinkBar([
            { text: (anProvObj() ? anProvObj().name + '·信用修复直达' : '信用修复直达（先选省）'), href: anGsxtCreditUrl(), provKind: 'credit', dyn: true },
            { text: '国家公示系统首页（点「信用修复」）', href: 'https://www.gsxt.gov.cn/index.html' },
            { text: '全国 12315 平台（查属地电话）', href: 'https://www.12315.cn/' }
          ]) +
          '<ol class="an-list">' +
          '<li><b>方式一（官网首页办，最通用）：</b>回到国家企业信用信息公示系统首页点「<b>信用修复</b>」→ 按提示用微信/支付宝<b>扫二维码</b>（用「电子营业执照」登录）→ 在可修复记录里选经营异常名录那条点「<b>去修复</b>」→ 上传两份 PDF 提交。</li>' +
          '<li><b>方式二（年报后台办）：</b>用原登录方式进入本省年报系统，在菜单找「<b>信用信息修复</b>」（部分省份叫法略有不同）→ 选未报年报记录提交材料。</li>' +
          '<li><b>线下办（同样免费）：</b>带上营业执照、两份表纸质版和补报凭证去登记地市场监管所/县区市监局窗口办（公司带公章，个体户本人到场签字即可）。</li>' +
          '<li><b>多久好、还会留痕吗：</b>材料齐全一般 <b>5个工作日</b>内作移出决定（以当地审核为准）；移出后当前状态恢复正常，但以往「列入—移出」的<b>历史记录会保留</b>并归集公示。办完再搜自己名字确认状态已恢复。</li></ol>' +
          '<div class="tr-tip"><b>少数地方可「免申即享」：</b>部分地区补报公示后系统自动移出异常。补完后先搜一下自己名字，<b>异常已消就不用再交申请了</b>。</div>' +
          '<div class="tr-warn"><b>防骗与处罚说明：</b>信用修复<b>手续免费</b>，没有保证金或加急费（免费指办事不收手续费，<b>不代表免除罚款</b>——逾期是否罚、罚多少由当地市监依法裁量，规定可处 1 万元以下罚款）。说交钱能内部删记录的都是骗子，打 <b>12315</b> 核实。</div>' + anNextBtns();
      } }
    ]
  };

  function anIsPlainBucket(x) { return anIsPlainObj(x); }
  function anBucket() {
    if (!anIsPlainObj(anState.done)) anState.done = {};
    var k = anState.mode + ':' + anState.board;
    if (!anIsPlainBucket(anState.done[k])) anState.done[k] = {};
    return anState.done[k];
  }
  function anSave() { try { safeSet(AN_KEY_DONE, JSON.stringify(anIsPlainObj(anState.done) ? anState.done : {})); } catch (e) {} }
  function anSavePrefs() {
    try {
      var openArr = [];
      for (var i = 1; i <= 5; i++) if (anState.open[i]) openArr.push(i);
      safeSet(AN_KEY_PREFS, JSON.stringify({ mode: anState.mode, board: anState.board, prov: anState.prov, touchedBoard: !!anState.touchedBoard, open: openArr }));
    } catch (e) {}
  }

  function anRenderSteps() {
    var view = $('annualReportView');
    if (!view) return;
    var list = AN_STEPS[anState.mode];
    var b = anBucket();
    var html = list.map(function (st) {
      var tagsHtml = st.tags.map(function (t) {
        var txt = t[0];
        if (st.no === 3 && !txt) txt = anState.board === 'individual' ? '约 5 分钟' : '约 10 分钟';
        return '<span class="tr-tag' + (t[1] ? ' ' + t[1] : '') + '">' + txt + '</span>';
      }).join('');
      var sub = st.no === 3
        ? (anState.board === 'individual' ? '个体户：电话地址会公开提醒、从业人数、网店有没有' : '公司：股东每年重填、万元与负号、亏损不填 0')
        : st.sub;
      return '<details class="tr-step" id="an-s' + st.no + '" data-an-step="' + st.no + '"' + (anState.open[st.no] ? ' open' : '') + '>' +
        '<summary><span class="tr-step-no">' + st.no + '</span><span class="tr-step-t"><strong>' + st.title + '</strong><small>' + sub + '</small></span><span class="tr-step-tags">' + tagsHtml + '</span></summary>' +
        '<div class="tr-step-body">' + st.body(anState.board) +
        '<div class="step-done no-print"><button type="button" class="step-done-btn an-done-btn" data-step="' + st.no + '">标记为已完成</button></div></div></details>';
    }).join('');
    $('anStepsList').innerHTML = html;
    $('anStepsTitle').textContent = (anState.board === 'individual' ? '个体工商户' : '有限公司') + (anState.mode === 'normal' ? ' · 5 步报完今年年报' : ' · 5 步补报往年 + 移出异常');
    var navLabels = anState.mode === 'normal' ? ['1 登录', '2 选年份', '3 填表', '4 提交公示', '5 报完核对'] : ['1 登录', '2 查漏报年份', '3 按年补填', '4 查已公示', '5 移出异常'];
    qa('[data-an-jump]', view).forEach(function (a, idx) { a.textContent = navLabels[idx]; });

    var banner = $('anModeBanner');
    banner.className = 'an-mode-banner ' + anState.mode;
    banner.innerHTML = anState.mode === 'normal'
      ? '<b>按期申报模式：</b>今年 1月1日–6月30日，填你去年的数据（本期报 2026 年度）。当年刚领执照的不用报，明年再报。'
      : '<b>逾期补报模式：</b>漏几年补几年，办事手续免费。顺序：<b>先补旧年 → 最后报今年 → 第 5 步申请移出经营异常</b>。注意：往年补报一旦提交公示一般不能再自行修改！';

    var mNow = new Date().getMonth() + 1;
    var dw = $('anDateWarn');
    if (dw) dw.hidden = (mNow >= 1 && mNow <= 6);

    qa('[data-mode]', view).forEach(function (btn) {
      var on = btn.getAttribute('data-mode') === anState.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-an-board]', view).forEach(function (btn) {
      var on = btn.getAttribute('data-an-board') === anState.board;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('anProg').classList.toggle('back', anState.mode === 'back');
    anSyncDoneUI();
    anUpdateProvLinks();
  }

  function anSyncDoneUI() {
    var b = anBucket(), n = 0;
    for (var j = 1; j <= 5; j++) if (b[j] === true) n++;
    var view = $('annualReportView');
    if (!view) return;
    var prog = $('anProg');
    if (prog) prog.textContent = (anState.mode === 'back' ? '补报·' : '') + (anState.board === 'individual' ? '个体户' : '公司') + '进度：已办 ' + n + ' / 5 步';
    qa('.an-done-btn', view).forEach(function (btn) {
      var st = btn.getAttribute('data-step'), on = b[st] === true;
      btn.classList.toggle('is-done', on);
      btn.textContent = on ? '已办妥 ✓（点击取消）' : '标记为已完成';
    });
  }

  function anSetBoard(key, manual) {
    if (key !== 'company') key = 'individual';
    anState.board = key;
    if (manual) anState.touchedBoard = true;
    anSavePrefs();
    anRenderSteps();
  }

  function anCopyUrl(btn) {
    var txt = 'https://www.gsxt.gov.cn/index.html';
    function ok() { toast('官网网址已复制，去浏览器粘贴即可'); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('复制受限，请手动输入 www.gsxt.gov.cn'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, fallback);
    else fallback();
  }

  function anOpenPrintModal() {
    var pm = $('anPrintModal');
    if (!pm) return;
    pm.hidden = false;
    document.body.classList.add('an-printing-active');
    document.body.style.overflow = 'hidden';
    pm.scrollTop = 0;
  }
  function anClosePrintModal() {
    var pm = $('anPrintModal');
    if (!pm || pm.hidden) return;
    pm.hidden = true;
    document.body.classList.remove('an-printing-active');
    document.body.style.overflow = '';
  }

  function initAnnualModule() {
    var view = $('annualReportView');
    if (!view) return;
    // 读 done（严格类型校验）
    anState.done = {};
    try {
      var rawD = safeGet(AN_KEY_DONE);
      if (rawD) { var pd = JSON.parse(rawD); if (anIsPlainObj(pd)) anState.done = pd; }
    } catch (e) { anState.done = {}; }
    // 读 prefs
    var prefs = null;
    try { var rawP = safeGet(AN_KEY_PREFS); if (rawP) { var p = JSON.parse(rawP); if (anIsPlainObj(p)) prefs = p; } } catch (e) { prefs = null; }
    if (prefs) {
      if (prefs.mode === 'normal' || prefs.mode === 'back') anState.mode = prefs.mode;
      if (prefs.board === 'individual' || prefs.board === 'company') anState.board = prefs.board;
      if (typeof prefs.prov === 'string' && (prefs.prov === '' || AN_PROVS.some(function (x) { return x.name === prefs.prov; }))) anState.prov = prefs.prov;
      anState.touchedBoard = !!prefs.touchedBoard;
      if (Array.isArray(prefs.open)) {
        anState.open = {};
        prefs.open.forEach(function (n) { if (typeof n === 'number' && n >= 1 && n <= 5) anState.open[n] = true; });
      }
    } else {
      // 首次访问：跟随 01 主体；非 1–6 月默认补报提示
      anState.board = state.license === 'company' ? 'company' : 'individual';
      var m0 = new Date().getMonth() + 1;
      anState.mode = (m0 >= 1 && m0 <= 6) ? 'normal' : 'back';
    }
    var sel = $('provSelect');
    if (sel) {
      AN_PROVS.forEach(function (p) {
        var o = document.createElement('option'); o.value = p.name; o.textContent = p.name; sel.appendChild(o);
      });
      sel.value = anState.prov;
      sel.addEventListener('change', function () { anState.prov = sel.value; anSavePrefs(); anRenderSteps(); });
    }
    anState.initialized = true;
    anRenderSteps();

    // 打印弹层按钮绑定（全局元素）
    var pm = $('anPrintModal');
    if (pm) {
      var doBtn = $('anDoPrintBtn'), clBtn = $('anClosePrintBtn');
      if (doBtn) doBtn.addEventListener('click', function () { window.print(); });
      if (clBtn) clBtn.addEventListener('click', anClosePrintModal);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pm && !pm.hidden) anClosePrintModal(); });
    }

    // 步骤 details toggle 记忆展开状态
    var listEl = $('anStepsList');
    if (listEl) {
      listEl.addEventListener('toggle', function (e) {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-an-step')) {
          anState.open[e.target.getAttribute('data-an-step')] = e.target.open;
          anSavePrefs();
        }
      }, true);
    }

    // 页内事件委托
    view.addEventListener('click', function (e) {
      var t = e.target;
      var mBtn = t.closest && t.closest('[data-mode]');
      if (mBtn) { anState.mode = mBtn.getAttribute('data-mode'); anSavePrefs(); anRenderSteps(); return; }
      var bBtn = t.closest && t.closest('[data-an-board]');
      if (bBtn) { anSetBoard(bBtn.getAttribute('data-an-board'), true); return; }
      var actBtn = t.closest && t.closest('[data-an-act]');
      if (actBtn) {
        var isExp = actBtn.getAttribute('data-an-act') === 'expand';
        anState.open = {};
        for (var i = 1; i <= 5; i++) anState.open[i] = isExp;
        anSavePrefs();
        qa('details.tr-step', view).forEach(function (d) { d.open = isExp; });
        return;
      }
      var jump = t.closest && t.closest('[data-an-jump]');
      if (jump) {
        e.preventDefault();
        var no = jump.getAttribute('data-an-jump');
        var d = view.querySelector('[data-an-step="' + no + '"]');
        if (d) {
          anState.open[no] = true; d.open = true; anSavePrefs();
          setTimeout(function () { scrollToId(d.id); }, 30);
        }
        return;
      }
      var backTop = t.closest && t.closest('#anBackTop');
      if (backTop) { e.preventDefault(); scrollToId('an-start'); return; }
      var doneBtn = t.closest && t.closest('.an-done-btn');
      if (doneBtn) {
        var st = doneBtn.getAttribute('data-step'), bk = anBucket();
        bk[st] = bk[st] === true ? false : true;
        anSave(); anSyncDoneUI(); return;
      }
      var copyBtn = t.closest && t.closest('[data-an-copy]');
      if (copyBtn) { anCopyUrl(copyBtn); return; }
      var go03 = t.closest && t.closest('[data-an-go03]');
      if (go03) {
        setTfBoard(anState.board);
        switchModule('tax-filing', { history: 'push' });
        toast('已跳到 03 税务申报（' + (anState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var go06 = t.closest && t.closest('[data-an-go06]');
      if (go06) {
        chSetBoard(anState.board);
        switchModule('biz-change', { history: 'push' });
        toast('已跳到 06 执照信息变更（' + (anState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var op = t.closest && t.closest('[data-open-print]');
      if (op) { anOpenPrintModal(); return; }
      var shot = t.closest && t.closest('figure.tr-shot img');
      if (shot) {
        openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), shot.getAttribute('data-hd'), shot.naturalWidth, shot.naturalHeight);
      }
    });

    // 页内顶部导航平滑滚动
    qa('#annualReportView .an-subnav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var target = $(a.getAttribute('data-an-target'));
        if (!target) return;
        if (target.tagName.toLowerCase() === 'section' && target.querySelector('details') && !target.classList.contains('tr-steps-card')) target.querySelector('details').open = true;
        scrollToId(target.id);
      });
    });
  }

  /* ==================== 05 开票业务板块（v4.0 正式版） ==================== */
  var OP_KEY_DONE = 'qingshisuan-opening-done-v1';
  var OP_KEY_PREFS = 'qingshisuan-opening-prefs-v1';
  var opState = { board: 'individual', prov: '', done: { individual: {}, company: {} }, open: { 1: true, 2: false, 3: false, 4: false, 5: false }, touchedBoard: false, initialized: false };
  var opPrintBackup = null;

  function opIsPlainObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function opBoardLabel() { return opState.board === 'individual' ? '个体户' : '公司'; }
  function opProvObj() {
    for (var i = 0; i < AN_PROVS.length; i++) if (AN_PROVS[i].name === opState.prov) return AN_PROVS[i];
    return null;
  }
  function opTaxUrl() { var p = opProvObj(); return p && p.taxUrl ? p.taxUrl : 'https://www.chinatax.gov.cn/'; }

  function opUpdateProvLinks() {
    var view = $('openingView');
    if (!view) return;
    var p = opProvObj(), label = p ? p.name : '';
    qa('[data-prov-link="tax"]', view).forEach(function (a) {
      a.href = opTaxUrl();
      if (a.hasAttribute('data-dyn-text')) a.textContent = (p ? (label + '电子税务局') : '电子税务局（先选省直达）') + ' ↗';
    });
  }

  function opSyncProvUI() {
    var view = $('openingView');
    if (!view) return;
    var top = $('opProvSelect');
    if (top) top.value = opState.prov;
    qa('.op-quick-prov', view).forEach(function (s) { s.value = opState.prov; });
  }

  function opBucket() {
    if (!opIsPlainObj(opState.done)) opState.done = { individual: {}, company: {} };
    if (!opIsPlainObj(opState.done[opState.board])) opState.done[opState.board] = {};
    return opState.done[opState.board];
  }
  function opSaveDone() {
    var out = { individual: {}, company: {} };
    for (var i = 1; i <= 5; i++) {
      if (opIsPlainObj(opState.done.individual) && opState.done.individual[i] === true) out.individual[i] = true;
      if (opIsPlainObj(opState.done.company) && opState.done.company[i] === true) out.company[i] = true;
    }
    try { safeSet(OP_KEY_DONE, JSON.stringify(out)); } catch (e) { /* 忽略配额/隐私模式 */ }
  }
  function opSavePrefs() {
    try {
      var o = {};
      for (var i = 1; i <= 5; i++) o[i] = opState.open[i] === true;
      safeSet(OP_KEY_PREFS, JSON.stringify({ board: opState.board, prov: opState.prov, touchedBoard: !!opState.touchedBoard, open: o }));
    } catch (e) { /* 忽略 */ }
  }

  function opSyncDoneUI() {
    var view = $('openingView');
    if (!view) return;
    var b = opBucket(), n = 0;
    for (var i = 1; i <= 5; i++) if (b[i] === true) n++;
    var prog = $('opProg');
    if (prog) prog.textContent = opBoardLabel() + '进度：已办 ' + n + ' / 5 步';
    qa('.an-done-btn', view).forEach(function (btn) {
      var st = btn.getAttribute('data-step'), on = b[st] === true;
      btn.classList.toggle('is-done', on);
      btn.textContent = on ? '已办妥 ✓（点击取消）' : '标记为已完成';
    });
  }

  function opApplyBoard() {
    var view = $('openingView');
    if (!view) return;
    qa('[data-op-board]', view).forEach(function (btn) {
      var on = btn.getAttribute('data-op-board') === opState.board;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-op-board-only]', view).forEach(function (el) {
      el.hidden = el.getAttribute('data-op-board-only') !== opState.board;
    });
    opSyncDoneUI();
  }

  function opSetBoard(key, manual) {
    if (key !== 'company') key = 'individual';
    opState.board = key;
    if (manual) opState.touchedBoard = true;
    opSavePrefs();
    opApplyBoard();
  }

  function opSyncOpenToDom() {
    for (var i = 1; i <= 5; i++) {
      var d = $('op-s' + i);
      if (d) d.open = opState.open[i] === true;
    }
  }

  function initOpeningModule() {
    var view = $('openingView');
    if (!view) return;

    // 读取勾选进度（白名单 + 布尔校验，脏数据不崩）
    var rawD = safeGet(OP_KEY_DONE);
    if (rawD) {
      try {
        var pd = JSON.parse(rawD);
        if (opIsPlainObj(pd)) {
          var clean = { individual: {}, company: {} };
          ['individual', 'company'].forEach(function (b) {
            if (opIsPlainObj(pd[b])) { for (var i = 1; i <= 5; i++) if (pd[b][i] === true) clean[b][i] = true; }
          });
          opState.done = clean;
        }
      } catch (e) { /* 忽略脏数据 */ }
    }

    // 读取偏好（主体/省份/展开状态；白名单校验）
    var rawP = safeGet(OP_KEY_PREFS);
    var prefs = null;
    if (rawP) {
      try { var p = JSON.parse(rawP); if (opIsPlainObj(p)) prefs = p; } catch (e) { prefs = null; }
    }
    if (prefs) {
      if (prefs.board === 'individual' || prefs.board === 'company') opState.board = prefs.board;
      if (typeof prefs.prov === 'string' && (prefs.prov === '' || AN_PROVS.some(function (x) { return x.name === prefs.prov; }))) opState.prov = prefs.prov;
      opState.touchedBoard = !!prefs.touchedBoard;
      if (opIsPlainObj(prefs.open)) {
        for (var n = 1; n <= 5; n++) opState.open[n] = prefs.open[n] === true;
        if (!opState.open[1] && !opState.open[2] && !opState.open[3] && !opState.open[4] && !opState.open[5]) opState.open[1] = true;
      }
    } else {
      // 首次访问：跟随 01 注册执照选的主体
      opState.board = state.license === 'company' ? 'company' : 'individual';
    }

    // 省份下拉
    var sel = $('opProvSelect');
    if (sel) {
      AN_PROVS.forEach(function (pr) {
        var o = document.createElement('option');
        o.value = pr.name; o.textContent = pr.name;
        sel.appendChild(o);
      });
      sel.value = opState.prov;
      sel.addEventListener('change', function () {
        opState.prov = sel.value;
        opSavePrefs();
        opSyncProvUI();
        opUpdateProvLinks();
      });
    }

    // 各步骤「快捷直达」条里的换省份下拉（与顶部选省联动，默认显示顶部已选省份）
    qa('.op-quick-prov', view).forEach(function (qs) {
      AN_PROVS.forEach(function (pr) {
        var o = document.createElement('option');
        o.value = pr.name; o.textContent = pr.name;
        qs.appendChild(o);
      });
      qs.value = opState.prov;
      qs.addEventListener('change', function () {
        opState.prov = qs.value;
        opSavePrefs();
        opSyncProvUI();
        opUpdateProvLinks();
      });
    });

    // 步骤展开/收起记忆
    var card = $('op-steps-card');
    if (card) {
      card.addEventListener('toggle', function (e) {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-op-step')) {
          opState.open[e.target.getAttribute('data-op-step')] = e.target.open === true;
          opSavePrefs();
        }
      }, true);
    }

    // 页内事件委托
    view.addEventListener('click', function (e) {
      var t = e.target;
      var bBtn = t.closest && t.closest('[data-op-board]');
      if (bBtn) { opSetBoard(bBtn.getAttribute('data-op-board'), true); return; }
      var actBtn = t.closest && t.closest('[data-op-act]');
      if (actBtn) {
        var isExp = actBtn.getAttribute('data-op-act') === 'expand';
        for (var i = 1; i <= 5; i++) opState.open[i] = isExp;
        opSavePrefs();
        opSyncOpenToDom();
        return;
      }
      var jump = t.closest && t.closest('[data-op-jump]');
      if (jump) {
        e.preventDefault();
        var no = jump.getAttribute('data-op-jump');
        var d = $('op-s' + no);
        if (d) {
          opState.open[no] = true; d.open = true; opSavePrefs();
          setTimeout(function () { scrollToId(d.id); }, 30);
        }
        return;
      }
      var backTop = t.closest && t.closest('#opBackTop');
      if (backTop) { e.preventDefault(); scrollToId('op-start'); return; }
      var doneBtn = t.closest && t.closest('.an-done-btn');
      if (doneBtn) {
        var st = doneBtn.getAttribute('data-step'), bk = opBucket();
        bk[st] = bk[st] === true ? false : true;
        opSaveDone();
        opSyncDoneUI();
        return;
      }
      var go03 = t.closest && t.closest('[data-op-go03]');
      if (go03) {
        setTfBoard(opState.board);
        switchModule('tax-filing', { history: 'push' });
        toast('已跳到 03 税务申报（' + (opState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var go06 = t.closest && t.closest('[data-op-go06]');
      if (go06) {
        chSetBoard(opState.board);
        switchModule('biz-change', { history: 'push' });
        toast('已跳到 06 执照信息变更（' + (opState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var shot = t.closest && t.closest('figure.tr-shot img');
      if (shot) {
        openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), shot.getAttribute('data-hd'), shot.naturalWidth, shot.naturalHeight);
      }
    });

    opState.initialized = true;
    opApplyBoard();
    opUpdateProvLinks();
    opSyncProvUI();
    opSyncOpenToDom();
  }

  /* ==================== 06 执照信息变更板块（v4.1 正式版） ==================== */
  var CH_KEY_DONE = 'qingshisuan-change-done-v1';
  var CH_KEY_PREFS = 'qingshisuan-change-prefs-v1';
  var CH_ORDER = ['name', 'addr', 'scope', 'person', 'shareholder', 'capital'];
  var CH_LABEL = { name: '改名称', addr: '改地址', scope: '改经营范围', person: '换负责人', shareholder: '换股东', capital: '改注册资本' };
  var chState = { board: 'individual', prov: '', items: [], done: { individual: {}, company: {} }, open: { 1: true, 2: false, 3: false, 4: false, 5: false }, touchedBoard: false, initialized: false };
  var chPrintBackup = null;
  var zxPrintBackup = null;

  // 第 1 步：每项的要点（按主体区分，避免混入另一主体的内容）
  var CH_S1_ITEM = {
    name: {
      individual: '先在登记系统做<b>名称自主申报</b>（查重、选字号）→ 备材料 → 网上提交 + 实名签名 → 领新照 → <b>重刻公章</b>，并同步银行、税务、商标、平台。统一社会信用代码和成立日期不变；个体户名称要带「（个体工商户）」字样（也可以不起名称）。',
      company: '先在登记系统做<b>名称自主申报</b>（查重、选字号）→ 股东会决议（2/3 以上表决权）+ 章程修正案 → 网上提交 + 实名签名 → 领新照 → <b>重刻公章</b>，并同步银行、税务、商标、平台。统一社会信用代码和成立日期不变。'
    },
    addr: {
      individual: '同区搬：直接申请经营场所变更（新地址要能登记：房产证＋租赁合同）；<b>跨区 / 跨省搬</b>：直接向<b>迁入地</b>登记机关申请「迁移 + 变更」一次办，不用自己跑迁出地。',
      company: '同区搬：直接申请住所变更（新地址使用证明：房产证＋租赁合同）；<b>跨区 / 跨省搬</b>：直接向<b>迁入地</b>登记机关申请「迁移 + 变更」一次办，不用自己跑迁出地。'
    },
    scope: {
      both: '在系统里搜关键词勾<b>规范条目</b>；新增<b>许可项目</b>（食品、烟草、道路运输等）要先取得许可证或批准文件，再变更执照；只减不加随时能办。'
    },
    person: {
      individual: '个体户可以直接申请<b>变更经营者</b>，不用注销重开：<b>先清税</b> → 新老经营者共签承诺书 → 提交 → 换照；成立日期和统一社会信用代码延续。家庭经营且成员已备案的内部换人，只要申请书＋新经营者身份证。',
      company: '按章程开股东会（代表 2/3 以上表决权）作出<b>任免决议</b> → 新法代身份证明＋任免职文件（申请书由<b>新任</b>法代签）→ 网上提交 → 换照；随后改银行印鉴、电子税务局、电子执照授权。'
    },
    shareholder: {
      company: '2026 新规不再交股权转让协议，改交<b>股东名册</b>＋新股东身份证明；自然人股东转让<b>先申报个税、再变更</b>（先税后证）；转给股东以外的人，要先书面通知其他股东，其他股东有<b>优先购买权</b>。'
    },
    capital: {
      company: '增资：股东会决议＋章程修正案＋股东名册，写清新增出资、5 年内缴足。减资：普通减资要<b>公告满 45 日</b>后才能申请；弥补亏损的简易减资不用等；减资原则上按出资比例同比例，只减一人要全体股东书面一致同意。'
    }
  };

  // 第 2 步：各项特别注意（合并显示时按所选事项逐项给出）
  var CH_MULTI_WARN = {
    name: '<div class="tr-tip"><b>改名称：</b>名称核准后别忘了<b>重刻公章</b>（找有资质的刻章点、公安备案），并改银行、税务、商标、平台（见第 5 步）。</div>',
    addr: '<div class="tr-tip"><b>改地址：</b><b>迁前先做税务预检</b>：迁移不是注销，一般不用清税、也不用单独开清税证明；没有欠税、未申报等未办结事项的，税务随迁移自动迁出迁入。</div>',
    scope: '<div class="tr-tip"><b>改经营范围：</b>没证别硬勾许可项目；只减不加一般项目随时能办。</div>',
    person: {
      individual: '<div class="tr-warn"><b>个体户换经营者还要同时满足 6 个条件：</b>① 已妥善处理债权债务和知识产权等财产权利；② 已结清税款、滞纳金，办完经营所得汇算清缴和清算申报，无未办结涉税事项；③ 已报上一年度年报（成立不满一年除外）；④ 未被列入经营异常名录或严重违法失信名单（或已移出）；⑤ 未被立案调查、行政强制，罚款等行政处罚已执行完毕；⑥ 未被冻结财产、限制登记（或已解除）。</div><div class="tr-tip"><b>换老板前先把账算清：</b>原店欠供应商的货款、顾客充的会员卡余额等债权债务，要在承诺书里写清楚，并由新老经营者书面约定好归谁；没约定清楚日后容易扯皮，拿不准问会计公司或律师。</div>',
      company: '<div class="tr-tip"><b>换法定代表人：</b>换法代后记得改银行印鉴、电子税务局和电子营业执照授权（见第 5 步）。</div>'
    },
    shareholder: '<div class="tr-tip"><b>换股东（先税后证）：</b>自然人转让方先申报个税，取得完税 / 纳税记录后再提交变更；双方还要申报产权转移书据印花税。较复杂，建议找会计公司。</div><div class="tr-warn"><b>转给股东以外的人：</b>先把转让数量、价格、付款方式和期限<b>书面通知其他股东</b>，其他股东在同等条件下有<b>优先购买权</b>（章程另有规定的按章程）；放弃优先购买后再办变更。拿不准先问会计公司或律师。</div>',
    capital: '<div class="tr-tip"><b>减资：</b>普通减资要等<b>公告满 45 日</b>（决议后 10 日内通知债权人、30 日内公告）；只减一个人的出资要全体股东另有约定并书面一致同意，否则窗口过不了。</div>'
  };

  function chIsPlainObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function chBoardLabel() { return chState.board === 'individual' ? '个体户' : '公司'; }
  function chProvObj() {
    for (var i = 0; i < AN_PROVS.length; i++) if (AN_PROVS[i].name === chState.prov) return AN_PROVS[i];
    return null;
  }
  function chTaxUrl() { var p = chProvObj(); return p && p.taxUrl ? p.taxUrl : 'https://www.chinatax.gov.cn/'; }

  function chSanitizeItems(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    CH_ORDER.forEach(function (k) { if (arr.indexOf(k) >= 0) out.push(k); });
    return out;
  }
  function chAllowedItem(k) {
    if (CH_ORDER.indexOf(k) < 0) return false;
    if (chState.board === 'individual' && (k === 'shareholder' || k === 'capital')) return false;
    return true;
  }

  function chUpdateProvLinks() {
    var view = $('changeView');
    if (!view) return;
    var p = chProvObj(), label = p ? p.name : '';
    qa('[data-prov-link="tax"]', view).forEach(function (a) {
      a.href = chTaxUrl();
      if (a.hasAttribute('data-dyn-text')) a.textContent = (p ? (label + '电子税务局') : '电子税务局（先选省直达）') + ' ↗';
    });
  }

  function chBucket() {
    if (!chIsPlainObj(chState.done)) chState.done = { individual: {}, company: {} };
    if (!chIsPlainObj(chState.done[chState.board])) chState.done[chState.board] = {};
    return chState.done[chState.board];
  }
  function chSaveDone() {
    var out = { individual: {}, company: {} };
    for (var i = 1; i <= 5; i++) {
      if (chIsPlainObj(chState.done.individual) && chState.done.individual[i] === true) out.individual[i] = true;
      if (chIsPlainObj(chState.done.company) && chState.done.company[i] === true) out.company[i] = true;
    }
    try { safeSet(CH_KEY_DONE, JSON.stringify(out)); } catch (e) { /* 忽略配额/隐私模式 */ }
  }
  function chSavePrefs() {
    try {
      var o = {};
      for (var i = 1; i <= 5; i++) o[i] = chState.open[i] === true;
      safeSet(CH_KEY_PREFS, JSON.stringify({ board: chState.board, prov: chState.prov, touchedBoard: !!chState.touchedBoard, open: o, items: chState.items }));
    } catch (e) { /* 忽略 */ }
  }

  function chSyncDoneUI() {
    var view = $('changeView');
    if (!view) return;
    var b = chBucket(), n = 0;
    for (var i = 1; i <= 5; i++) if (b[i] === true) n++;
    var prog = $('chProg');
    if (prog) prog.textContent = chBoardLabel() + '进度：已办 ' + n + ' / 5 步';
    qa('.an-done-btn', view).forEach(function (btn) {
      var st = btn.getAttribute('data-step'), on = b[st] === true;
      btn.classList.toggle('is-done', on);
      btn.textContent = on ? '已办妥 ✓（点击取消）' : '标记为已完成';
    });
  }

  // 第 2 步：多选时合并去重的一份材料清单
  function chMultiRows() {
    var isCo = chState.board === 'company';
    var items = chState.items, n = items.length;
    var has = function (k) { return items.indexOf(k) >= 0; };
    var lbl = function (k) { return CH_LABEL[k]; };
    var rows = [];
    rows.push({
      m: '变更登记申请书（一份）',
      h: '系统按所选的 ' + n + ' 项自动生成<b>一份</b>、不用盖章；' + (isCo ? '由法定代表人签署（换法代时由新任法代签）' : '由变更后的经营者签署') + '。多项写在一张申请里，不用每项填一份。',
      c: '全部 ' + n + ' 项'
    });
    if (isCo) {
      rows.push({
        m: '股东会决议 + 章程修正案（各一份）',
        h: '一份决议把所选的 ' + n + ' 项变更<b>一起表决</b>（代表 2/3 以上表决权股东签署）；一份修正案把对应的名称 / 住所 / 经营范围 / 注册资本 / 股东条款一起改（系统可自动生成）。<b>可写在同一份里，一次申请、一套材料</b>，不用每项做一份。',
        c: '公司多项合并'
      });
    }
    if (isCo && (has('shareholder') || has('capital'))) {
      rows.push({
        m: '股东名册（变更后）',
        h: '载明变更后股东、出资额、出资方式、出资期限；增资、减资、换股东三种都要交，<b>一份就够</b>（把人员 / 金额变化一次写清）。',
        c: ['shareholder', 'capital'].filter(has).map(lbl).join(' + ')
      });
    }
    if (has('name')) rows.push({
      m: '新名称（自主申报 / 查重）',
      h: '先在登记系统查重、选字号' + (isCo ? '（公司名称一般由「行政区划 + 字号 + 行业 + 有限公司」组成）' : '（个体户名称要带「（个体工商户）」字样，也可以不起名称）'),
      c: '改名称'
    });
    if (has('addr')) rows.push({
      m: '新地址使用证明',
      h: '房产证＋租赁合同（住宅改经营要经有利害关系业主一致同意；纯网店用网络经营场所证明）；<b>跨区 / 跨省</b>：向迁入地申请「迁移 + 变更」一次办',
      c: '改地址'
    });
    if (has('scope')) rows.push({
      m: '经营范围规范条目 / 许可证',
      h: '系统勾选规范条目；新增许可项目的，先取得许可证或批准文件，变更时上传复印件（能共享的免交）',
      c: '改经营范围'
    });
    if (has('person')) {
      if (isCo) rows.push({
        m: '新法代身份证明 + 任免职材料',
        h: '新任法定代表人身份证复印件；法定代表人任免职文件（股东会决议 / 董事会决议等）',
        c: '换负责人'
      });
      else rows.push({
        m: '清税证明 + 承诺书 + 新经营者身份证',
        h: '清税证明（能共享的免交）＋新老经营者共同签署的承诺书＋新经营者身份证；家庭已备案成员内部换人只要申请书＋新经营者身份证',
        c: '换负责人'
      });
    }
    if (has('shareholder')) rows.push({
      m: '新股东身份证明',
      h: '自然人交身份证复印件；新股东是单位交营业执照复印件等主体资格文件；股权转让协议不再提交（自己留档即可）',
      c: '换股东'
    });
    if (has('capital')) rows.push({
      m: '增资 / 减资材料',
      h: '增资写清新增出资额、出资方式、缴付期限（5 年内缴足）；减资另需资产负债表、财产清单、债务清偿或担保说明、公告（公示系统发的可免交）',
      c: '改注册资本'
    });
    return rows;
  }

  function chItemText(k) {
    var c = CH_S1_ITEM[k];
    if (!c) return '';
    return c[chState.board] || c.both || '';
  }

  function chRenderMulti(n) {
    var head = $('chMultiHead');
    var items = $('chMultiItems');
    var tip = $('chMultiTip');
    var mats = $('chMultiMats');
    var warns = $('chMultiWarns');
    if (n < 2) {
      if (head) head.innerHTML = '';
      if (items) items.innerHTML = '';
      if (tip) tip.innerHTML = '';
      if (mats) mats.innerHTML = '';
      if (warns) warns.innerHTML = '';
      return;
    }
    var names = chState.items.map(function (k) { return CH_LABEL[k]; }).join(' + ');
    if (head) head.innerHTML = '你要同时改 ' + n + ' 项：<b>' + names + '</b>。多项变更可以<b>一并申请：一套材料、一次提交、一次领照</b>，不用一项一项分开跑。';
    if (items) {
      var h = '';
      chState.items.forEach(function (k, i) {
        var d = chItemText(k);
        if (!d) return;
        h += '<div class="an-multi-item"><p class="an-multi-t">' + (i + 1) + '. ' + CH_LABEL[k] + '</p><p>' + d + '</p></div>';
      });
      items.innerHTML = h;
    }
    if (tip) tip.innerHTML = '<b>一次申请、一套材料：</b>你选了 ' + n + ' 项（' + names + '）。申请书系统自动生成一份；下面材料按项准备，<b>重复的（申请书、决议、章程修正案、股东名册等）合并只做一份</b>——把几项变更写在同一个文件里，别拆成几份分开交。';
    if (mats) {
      var rows = chMultiRows();
      var m = '<table class="tr-mini"><tr><th style="width:30%">要准备的材料</th><td><b>怎么来 / 合并说明</b></td></tr>';
      rows.forEach(function (r) {
        m += '<tr><th>' + r.m + '</th><td>' + r.h + '<span class="an-mat-cov">用于：' + r.c + '</span></td></tr>';
      });
      m += '</table>';
      mats.innerHTML = m;
    }
    if (warns) {
      var w = '<p class="an-multi-sub"><b>所选各项的特别注意：</b></p>';
      chState.items.forEach(function (k) {
        var x = CH_MULTI_WARN[k];
        if (!x) return;
        w += typeof x === 'string' ? x : (x[chState.board] || '');
      });
      warns.innerHTML = w;
    }
  }

  // 第 1 步：已选事项后，还想同时加别的
  function chRenderInlineAdd() {
    var box = $('chInlineAdd');
    if (!box) return;
    var n = chState.items.length;
    if (n === 0) { box.hidden = true; box.innerHTML = ''; return; }
    var rest = CH_ORDER.filter(function (k) { return chState.items.indexOf(k) < 0 && chAllowedItem(k); });
    if (!rest.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var html = '<span class="an-inline-lb">' + (n >= 2 ? '还想再加一项？' : '还要同时改别的？') + '点一下加进来（可多选）：</span>';
    rest.forEach(function (k) {
      html += '<button type="button" class="an-chip an-chip-add" data-ch-add-item="' + k + '">' + CH_LABEL[k] + '</button>';
    });
    box.innerHTML = html;
  }

  function chSyncPickUI() {
    var n = chState.items.length;
    var sum = $('chPickSummary');
    var go = $('chPickGo');
    var nx = $('chS1Next');
    if (sum) {
      if (n === 0) {
        sum.textContent = '还没选事项：点上面按钮选你要改的（可多选）';
        sum.className = 'an-pick-sum';
      } else {
        sum.textContent = '已选 ' + n + ' 项：' + chState.items.map(function (k) { return CH_LABEL[k]; }).join(' + ') + ' → 下面只显示这 ' + n + ' 项的内容';
        sum.className = 'an-pick-sum is-on';
      }
    }
    if (go) go.textContent = n === 0 ? '去下面选事项 ↓' : (n === 1 ? '看这项的流程 ↓' : '看这 ' + n + ' 项的流程 ↓');
    if (nx) {
      nx.hidden = n === 0;
      nx.textContent = n === 0 ? '下一步：先看材料说明 ↓' : (n === 1 ? '下一步：看这项的备材料 ↓' : '下一步：看这 ' + n + ' 项的备材料 ↓');
    }
  }

  function chApplyItems() {
    var view = $('changeView');
    if (!view) return;
    // 换主体后剔除不适用的事项（个体户没有股东 / 注册资本）
    chState.items = chSanitizeItems(chState.items.filter(chAllowedItem));
    var n = chState.items.length;

    // 先渲染动态区域，再统一刷按钮 / 内容块的状态
    chRenderMulti(n);
    chRenderInlineAdd();

    qa('[data-ch-item-btn]', view).forEach(function (b) {
      var it = b.getAttribute('data-ch-item-btn');
      var hide = chState.board === 'individual' && (it === 'shareholder' || it === 'capital');
      b.hidden = hide;
      var on = chState.items.indexOf(it) >= 0;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-ch-item]', view).forEach(function (el) {
      var k = el.getAttribute('data-ch-item');
      var show;
      if (k === 'none') show = n === 0;
      else if (k === 'multi') show = n >= 2;
      else show = n === 1 && chState.items[0] === k;
      el.hidden = !show;
    });
    qa('[data-ch-item-tip]', view).forEach(function (el) {
      el.hidden = chState.items.indexOf(el.getAttribute('data-ch-item-tip')) < 0;
    });
    // 未选引导条里，个体户不显示换股东 / 改注册资本
    qa('.an-quickpick [data-ch-add-item]', view).forEach(function (b) {
      b.hidden = !chAllowedItem(b.getAttribute('data-ch-add-item'));
    });
    chSyncPickUI();
  }

  function chApplyBoard() {
    var view = $('changeView');
    if (!view) return;
    qa('[data-ch-board]', view).forEach(function (btn) {
      var on = btn.getAttribute('data-ch-board') === chState.board;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-ch-board-only]', view).forEach(function (el) {
      el.hidden = el.getAttribute('data-ch-board-only') !== chState.board;
    });
    chApplyItems();
    chSyncDoneUI();
  }

  function chSetBoard(key, manual) {
    if (key !== 'company') key = 'individual';
    chState.board = key;
    if (manual) chState.touchedBoard = true;
    chApplyBoard();
    chSavePrefs();
  }

  function chSyncOpenToDom() {
    for (var i = 1; i <= 5; i++) {
      var d = $('ch-s' + i);
      if (d) d.open = chState.open[i] === true;
    }
  }

  function chJumpToStep(no) {
    var d = $('ch-s' + no);
    if (!d) return;
    chState.open[no] = true; d.open = true; chSavePrefs();
    setTimeout(function () { scrollToId(d.id); }, 30);
  }

  function initChangeModule() {
    var view = $('changeView');
    if (!view) return;

    // 读取勾选进度（白名单 + 布尔校验，脏数据不崩）
    var rawD = safeGet(CH_KEY_DONE);
    if (rawD) {
      try {
        var pd = JSON.parse(rawD);
        if (chIsPlainObj(pd)) {
          var clean = { individual: {}, company: {} };
          ['individual', 'company'].forEach(function (b) {
            if (chIsPlainObj(pd[b])) { for (var i = 1; i <= 5; i++) if (pd[b][i] === true) clean[b][i] = true; }
          });
          chState.done = clean;
        }
      } catch (e) { /* 忽略脏数据 */ }
    }

    // 读取偏好（主体/省份/展开状态/所选事项；白名单校验）
    var rawP = safeGet(CH_KEY_PREFS);
    var prefs = null;
    if (rawP) {
      try { var p = JSON.parse(rawP); if (chIsPlainObj(p)) prefs = p; } catch (e) { prefs = null; }
    }
    if (prefs) {
      if (prefs.board === 'individual' || prefs.board === 'company') chState.board = prefs.board;
      if (typeof prefs.prov === 'string' && (prefs.prov === '' || AN_PROVS.some(function (x) { return x.name === prefs.prov; }))) chState.prov = prefs.prov;
      chState.touchedBoard = !!prefs.touchedBoard;
      if (Array.isArray(prefs.items)) chState.items = chSanitizeItems(prefs.items);
      if (chIsPlainObj(prefs.open)) {
        for (var n = 1; n <= 5; n++) chState.open[n] = prefs.open[n] === true;
        if (!chState.open[1] && !chState.open[2] && !chState.open[3] && !chState.open[4] && !chState.open[5]) chState.open[1] = true;
      }
    } else {
      // 首次访问：跟随 01 注册执照选的主体
      chState.board = state.license === 'company' ? 'company' : 'individual';
    }

    // 省份下拉
    var sel = $('chProvSelect');
    if (sel) {
      AN_PROVS.forEach(function (pr) {
        var o = document.createElement('option');
        o.value = pr.name; o.textContent = pr.name;
        sel.appendChild(o);
      });
      sel.value = chState.prov;
      sel.addEventListener('change', function () {
        chState.prov = sel.value;
        chSavePrefs();
        chUpdateProvLinks();
      });
    }

    // 步骤展开/收起记忆
    var card = $('ch-steps-card');
    if (card) {
      card.addEventListener('toggle', function (e) {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-step')) {
          chState.open[e.target.getAttribute('data-step')] = e.target.open === true;
          chSavePrefs();
        }
      }, true);
    }

    // 页内事件委托
    view.addEventListener('click', function (e) {
      var t = e.target;
      var bBtn = t.closest && t.closest('[data-ch-board]');
      if (bBtn) { chSetBoard(bBtn.getAttribute('data-ch-board'), true); return; }
      var actBtn = t.closest && t.closest('[data-ch-act]');
      if (actBtn) {
        var isExp = actBtn.getAttribute('data-ch-act') === 'expand';
        for (var i = 1; i <= 5; i++) chState.open[i] = isExp;
        chSavePrefs();
        chSyncOpenToDom();
        return;
      }
      var jump = t.closest && t.closest('[data-ch-jump]');
      if (jump) {
        e.preventDefault();
        chJumpToStep(jump.getAttribute('data-ch-jump'));
        return;
      }
      var pickGo = t.closest && t.closest('#chPickGo');
      if (pickGo) { e.preventDefault(); chJumpToStep(1); return; }
      var backTop = t.closest && t.closest('#chBackTop');
      if (backTop) { e.preventDefault(); scrollToId('ch-start'); return; }
      // 事项多选开关
      var itemBtn = t.closest && t.closest('[data-ch-item-btn]');
      if (itemBtn) {
        var it = itemBtn.getAttribute('data-ch-item-btn');
        if (CH_ORDER.indexOf(it) >= 0) {
          var idx = chState.items.indexOf(it);
          if (idx >= 0) chState.items.splice(idx, 1);
          else chState.items.push(it);
          chApplyItems();
          chSavePrefs();
        }
        return;
      }
      // 引导条 / 已选下方的「＋ 加一项」
      var addBtn = t.closest && t.closest('[data-ch-add-item]');
      if (addBtn) {
        var ak = addBtn.getAttribute('data-ch-add-item');
        if (CH_ORDER.indexOf(ak) >= 0 && chState.items.indexOf(ak) < 0 && chAllowedItem(ak)) {
          chState.items.push(ak);
          chApplyItems();
          chSavePrefs();
        }
        return;
      }
      var doneBtn = t.closest && t.closest('.an-done-btn');
      if (doneBtn) {
        var st = doneBtn.getAttribute('data-step'), bk = chBucket();
        bk[st] = bk[st] === true ? false : true;
        chSaveDone();
        chSyncDoneUI();
        return;
      }
      var go03 = t.closest && t.closest('[data-ch-go03]');
      if (go03) {
        setTfBoard(chState.board);
        switchModule('tax-filing', { history: 'push' });
        toast('已跳到 03 税务申报（' + (chState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var go07 = t.closest && t.closest('[data-ch-go07]');
      if (go07) {
        zxSetBoard(chState.board);
        switchModule('biz-cancel', { history: 'push' });
        toast('已跳到 07 执照注销（' + (chState.board === 'individual' ? '个体户' : '公司') + '）');
        return;
      }
      var go08 = t.closest && t.closest('[data-ch-go08]');
      if (go08) {
        goToTaxCalc(chState.board);
        return;
      }
      var shot = t.closest && t.closest('figure.tr-shot img');
      if (shot) {
        openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), shot.getAttribute('data-hd'), shot.naturalWidth, shot.naturalHeight);
      }
    });

    chState.initialized = true;
    chApplyBoard();
    chUpdateProvLinks();
    chSyncOpenToDom();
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

    ['regView', 'taxRegView', 'annualReportView', 'openingView', 'changeView', 'cancelView'].forEach(function (vid) {
      var v = $(vid);
      if (!v) return;
      var hover = function (e) {
        var im = e.target && e.target.closest ? e.target.closest('figure.tr-shot img') : null;
        if (im) prefetchTrHd(im.getAttribute('data-hd'));
      };
      v.addEventListener('pointerover', hover);
      v.addEventListener('touchstart', hover, { passive: true });
    });

    if ($('regView')) {
      $('regView').addEventListener('click', function (e) {
        var rshot = e.target.closest('figure.tr-shot img');
        if (rshot) openTrLightbox(rshot.getAttribute('src'), rshot.getAttribute('alt'), rshot.getAttribute('data-hd'), rshot.naturalWidth, rshot.naturalHeight);
      });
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
      var goTr = e.target.closest('[data-go-taxreg]');
      if (goTr) { goTaxRegFromReg(goTr.getAttribute('data-go-taxreg'), goTr.getAttribute('data-open-special') === '1'); return; }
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
      var lic = state.license;
      var nowDone = !state.done[lic][id];
      state.done[lic][id] = nowDone;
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

    if ($('trSubjectSeg')) {
      $('trSubjectSeg').addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) return;
        state.trTouched = true;
        safeSet(STORAGE_TR_TOUCHED, '1');
        setTrSubject(btn.getAttribute('data-tr-board'));
      });
    }
    if ($('tfSubjectSeg')) {
      $('tfSubjectSeg').addEventListener('click', function (e) {
        var btn = e.target.closest('.seg-btn');
        if (!btn) return;
        setTfBoard(btn.getAttribute('data-tf-board'));
      });
    }

    if ($('taxFilingView')) {
      $('taxFilingView').addEventListener('click', function (e) {
        var actBtn = e.target.closest('[data-tf-act]');
        if (actBtn) {
          var boardEl = $('tf-steps-' + actBtn.getAttribute('data-tf-board'));
          if (boardEl) {
            var openAll = actBtn.getAttribute('data-tf-act') === 'expand';
            qa('details.tr-step', boardEl).forEach(function (d) { d.open = openAll; });
          }
          return;
        }
        var openBtn = e.target.closest('[data-tf-open]');
        if (openBtn) {
          var fold = $(openBtn.getAttribute('data-tf-open'));
          if (fold) {
            fold.open = true;
            scrollToTfEl(fold.closest('section') || fold);
          }
          return;
        }
        var shot = e.target.closest('figure.tr-shot img');
        if (shot) { openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), '', shot.naturalWidth, shot.naturalHeight); }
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
        var goRegBtn = e.target.closest('[data-go-reg]');
        if (goRegBtn) { goRegFromTax(goRegBtn.getAttribute('data-go-reg'), Number(goRegBtn.getAttribute('data-step')) || 6); return; }
        var shot = e.target.closest('figure.tr-shot img');
        if (shot) { openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), shot.getAttribute('data-hd'), shot.naturalWidth, shot.naturalHeight); }
      });
    }
    if ($('trLightbox')) {
      var lbEl = $('trLightbox');
      var stageEl = $('trLightboxStage');
      lbEl.addEventListener('click', function (e) {
        if (e.target.closest('#trLightboxClose')) { closeTrLightbox(); return; }
        if (e.target === stageEl && lbState.dragged) { lbState.dragged = false; return; }
        if (e.target === lbEl || e.target === stageEl) closeTrLightbox();
      });
      var zIn = $('trZoomIn'), zOut = $('trZoomOut'), zReset = $('trZoomReset');
      if (zIn) zIn.addEventListener('click', function () { lbSetZoom(lbState.z + lbState.step); });
      if (zOut) zOut.addEventListener('click', function () { lbSetZoom(lbState.z - lbState.step); });
      if (zReset) zReset.addEventListener('click', function () { lbReset(); });
      lbEl.addEventListener('wheel', function (e) {
        if (lbEl.hidden) return;
        e.preventDefault();
        lbSetZoom(lbState.z + (e.deltaY < 0 ? lbState.step : -lbState.step), e.clientX, e.clientY);
      }, { passive: false });

      if (stageEl) {
        var lbPts = {}, lbDrag = null, lbPinch = null;
        stageEl.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          lbPts[e.pointerId] = { x: e.clientX, y: e.clientY };
          var ids = Object.keys(lbPts);
          if (ids.length === 1) {
            lbState.dragged = false;
            if (lbState.z > 1.001) {
              lbDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
              stageEl.classList.add('is-dragging');
              try { stageEl.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
            }
          } else if (ids.length === 2) {
            lbDrag = null;
            var a0 = lbPts[ids[0]], b0 = lbPts[ids[1]];
            lbPinch = { d: Math.hypot(a0.x - b0.x, a0.y - b0.y), z: lbState.z };
            lbState.dragged = true;
          }
        });
        stageEl.addEventListener('pointermove', function (e) {
          if (!lbPts[e.pointerId]) return;
          lbPts[e.pointerId] = { x: e.clientX, y: e.clientY };
          var ids = Object.keys(lbPts);
          if (ids.length === 2 && lbPinch) {
            var a = lbPts[ids[0]], b = lbPts[ids[1]];
            var d = Math.hypot(a.x - b.x, a.y - b.y);
            if (lbPinch.d > 0 && d > 0) lbSetZoom(lbPinch.z * (d / lbPinch.d), (a.x + b.x) / 2, (a.y + b.y) / 2);
            lbState.dragged = true;
            return;
          }
          if (lbDrag && lbDrag.id === e.pointerId) {
            var dx = e.clientX - lbDrag.x, dy = e.clientY - lbDrag.y;
            if (Math.abs(dx) + Math.abs(dy) > 2) lbState.dragged = true;
            lbState.tx += dx; lbState.ty += dy;
            lbDrag.x = e.clientX; lbDrag.y = e.clientY;
            lbClampPan();
            lbApply();
          }
        });
        var lbEndPointer = function (e) {
          delete lbPts[e.pointerId];
          if (lbDrag && lbDrag.id === e.pointerId) { lbDrag = null; stageEl.classList.remove('is-dragging'); }
          if (Object.keys(lbPts).length < 2) lbPinch = null;
        };
        stageEl.addEventListener('pointerup', lbEndPointer);
        stageEl.addEventListener('pointercancel', lbEndPointer);
        stageEl.addEventListener('dblclick', function (e) {
          if (lbState.z > 1.001) lbReset();
          else lbSetZoom(2, e.clientX, e.clientY);
        });
      }
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeTrLightbox(); return; }
      var lb = $('trLightbox');
      if (!lb || lb.hidden) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); lbSetZoom(lbState.z + lbState.step); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); lbSetZoom(lbState.z - lbState.step); }
      else if (e.key === '0') { e.preventDefault(); lbReset(); }
    });

    window.addEventListener('resize', function () {
      var lb = $('trLightbox');
      if (lb && !lb.hidden) { lbState.z = Math.min(lbState.z, lbCap()); lbApply(); }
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
  /* ---------- v4.2 手机端 03 税务申报：把每步的多组截图收进默认折叠，保证单步 ≤2 屏 ---------- */
  function compactTfShotsMobile() {
    var view = $('taxFilingView');
    if (!view || view.getAttribute('data-mshots') === '1') return;
    if (window.innerWidth > 720) return;
    view.setAttribute('data-mshots', '1');
    qa('.tr-step', view).forEach(function (step) {
      var body = step.querySelector('.tr-step-body') || step;
      var kids = [];
      for (var i = 0; i < body.children.length; i++) kids.push(body.children[i]);
      var shots = kids.filter(function (el) { return el.classList && el.classList.contains('tr-shots'); });
      if (shots.length < 2) return;
      var fold = document.createElement('details');
      fold.className = 'tr-mshots';
      var sum = document.createElement('summary');
      sum.innerHTML = '<b>📸 本步截图（' + shots.length + ' 组）</b><span>点开左右滑动查看，点图看高清大图</span>';
      fold.appendChild(sum);
      body.insertBefore(fold, shots[0]);
      shots.forEach(function (s) { fold.appendChild(s); });
    });
  }

/* ---------- 07 执照注销模块（v4.3，从预览版移植；键 qingshisuan-cancel-*） ---------- */
  var ZX_KEY_DONE = 'qingshisuan-cancel-done-v1';
  var ZX_KEY_PREFS = 'qingshisuan-cancel-prefs-v1';
  var ZX_ITEM_ORDER = ['noclose', 'noinv', 'notax', 'nosocial', 'nodebt', 'allhere'];
  var ZX_ITEM_LABEL = {
    noclose: '没开张（没实际经营）',
    noinv: '没领过发票',
    notax: '没欠税没罚款',
    nosocial: '员工社保已结清',
    nodebt: '货款借款都结清了',
    allhere: '执照印章账本都找得到'
  };
  var zxState = {
    board: 'individual',
    prov: '',
    items: [],
    done: { individual: {}, company: {} },
    open: { 1: true, 2: false, 3: false, 4: false, 5: false },
    touchedBoard: false
  };

  function zxIsPlainObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function zxSanitizeItems(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    ZX_ITEM_ORDER.forEach(function (k) { if (arr.indexOf(k) >= 0) out.push(k); });
    return out;
  }
  function zxSaveDone() {
    var out = { individual: {}, company: {} };
    for (var i = 1; i <= 5; i++) {
      if (zxState.done.individual[i] === true) out.individual[i] = true;
      if (zxState.done.company[i] === true) out.company[i] = true;
    }
    safeSet(ZX_KEY_DONE, JSON.stringify(out));
  }
  function zxSavePrefs() {
    var o = {};
    for (var i = 1; i <= 5; i++) o[i] = zxState.open[i] === true;
    safeSet(ZX_KEY_PREFS, JSON.stringify({ board: zxState.board, prov: zxState.prov, open: o, items: zxState.items, touchedBoard: zxState.touchedBoard }));
  }
  function zxBoardLabel() { return zxState.board === 'individual' ? '个体户' : '公司'; }
  function zxProvObj() {
    for (var i = 0; i < AN_PROVS.length; i++) if (AN_PROVS[i].name === zxState.prov) return AN_PROVS[i];
    return null;
  }
  function zxTaxUrl() { var p = zxProvObj(); return p && p.taxUrl ? p.taxUrl : 'https://www.chinatax.gov.cn/'; }
  function zxUpdateProvLinks() {
    var view = $('cancelView');
    if (!view) return;
    var p = zxProvObj();
    qa('[data-prov-link="tax"]', view).forEach(function (a) {
      a.href = zxTaxUrl();
      if (a.hasAttribute('data-dyn-text')) a.textContent = p ? (p.name + '电子税务局 ↗') : '电子税务局（先选省直达） ↗';
    });
  }

  /* 情况解释（按主体隔离） */
  var ZX_SITU_INFO = {
    noclose: '领照后<b>没有实际经营</b>：税务端没报过税、没领过票，基本不用补什么，是注销最快的情况。<span data-board-only="individual">个体户简易注销免公示、免承诺书，推送税务等部门 10 日内无异议直接办。</span><span data-board-only="company" hidden>公司公示 20 日后申请，未办过涉税事宜的<b>免办清税证明</b>。</span>',
    noinv: '<b>没领过发票（含代开）</b>：没有票种核定和发票结存；<span data-board-only="individual">清税很轻；</span><span data-board-only="company" hidden>同时无欠税罚款、无其他未办结涉税事项的，<b>免予到税务部门单独办清税证明</b>，可直接申请简易注销。</span>领过税控盘 / UKey、纸质发票的先缴销。',
    notax: '<b>无欠税（滞纳金）、无罚款、无未办结涉税事项</b>：简易注销的硬条件之一，也是免办清税证明的前提之一。自查：电子税务局【我要查询】看欠税和未申报记录。',
    nosocial: '<b>员工社保已结清</b>：没有欠缴的社保费，员工工资、补偿处理完——这是《市场主体登记管理条例》简易注销的法定条件之一；社保 / 公积金单位账户注销放在第 5 步。',
    nodebt: '<b>债权债务已结清</b>：没有未清偿的货款、借款、租金等——简易注销的核心条件。<span data-board-only="company" hidden>承诺「无债务」不实的，股东对注销前的债务承担<b>连带责任</b>。</span>有纠纷的找会计公司或律师。',
    allhere: '<b>执照、印章、账本都找得到</b>：注销登记要<b>缴回纸质执照正、副本</b>；账簿等涉税资料<b>保存 10 年</b>不能销毁；执照遗失的先在公示系统作废声明再办（见 01 板块）。'
  };

  /* 路径判定：noclose 隐含无票、无税、无社保、无债务；顺序 debt > tax > social > easy */
  function zxVerdict() {
    var has = function (k) { return zxState.items.indexOf(k) >= 0; };
    var closed = has('noclose');
    if (!closed && !has('nodebt')) {
      return {
        key: 'debt', cls: 'bad',
        title: '还没确认「债务都结清了」——先处理债务，再谈注销',
        text: '你没勾「货款借款都结清了」。先把债务还清或与债权人书面达成一致，再办注销；<span data-board-only="company" hidden>如果确实有没结清的债务，公司走<b>一般注销</b>（45 日债权人公告 + 清算报告）；</span>有债务纠纷、正在被起诉或被调查的，直接找会计公司或律师，别硬走简易注销——<span data-board-only="company" hidden>承诺不实股东要承担连带责任。</span>'
      };
    }
    if (!closed && !has('notax')) {
      return {
        key: 'tax', cls: 'warn',
        title: '先把税务的尾巴补干净，再回来',
        text: '有欠税、滞纳金、罚款或没报的税，要先<b>补申报、补缴</b>（怎么补申报看 03 板块），办完清税再注销。补完后你的情况就满足简易条件了，回到第 2 步按流程走。'
      };
    }
    if (!closed && !has('nosocial')) {
      return {
        key: 'social', cls: 'warn',
        title: '先结清员工社保，再办注销',
        text: '有员工社保没结清的，先结清社保费用、处理完员工工资和补偿（这是简易注销的法定条件），社保 / 公积金单位账户的注销放到第 5 步收尾一起办。'
      };
    }
    var v = {
      key: 'easy', cls: 'ok',
      title: zxState.board === 'individual' ? '✅ 可以走简易注销（最快的一条路）' : '✅ 可以走简易注销（公示 20 天）',
      text: zxState.board === 'individual'
        ? (closed ? '没开张 = 没实际经营，税务端没报过税、没领过票 → 个体户简易注销：<b>免公示、免承诺书</b>，直接提交注销登记，登记机关推送税务等部门，<b>10 日内无异议直接办</b>。未办过涉税事宜的，连清税证明都免办。'
                  : '无债权债务、税社保都干净 → 个体户简易注销：<b>免公示、免承诺书</b>，直接提交注销登记，登记机关推送税务等部门，<b>10 日内无异议直接办</b>。未领票且无欠税的，清税证明也免办。')
        : (closed ? '没开张 = 没实际经营，未办过涉税事宜 → 公司简易注销：公示系统公告《简易注销全体投资人承诺书》<b>20 日</b>（全体投资人签字）→ 期满无异议 20 日内申请注销，<b>免办清税证明</b>。公示期别再经营；承诺不实股东担连带责任。'
                  : '无债权债务、税社保都干净 → 公司简易注销：公示系统公告《简易注销全体投资人承诺书》<b>20 日</b>（全体投资人签字）→ 期满无异议 20 日内申请注销。<b>未领票且无欠税罚款的，免办清税证明</b>。公示期别再经营；承诺不实股东担连带责任。')
    };
    if (!has('allhere')) {
      v.text += ' 你没勾「执照印章账本都找得到」：执照遗失的先在公示系统做<b>作废声明</b>再注销（见 01 板块）；账簿等涉税资料<b>保存 10 年</b>。';
    }
    return v;
  }

  /* 判定后按所选情况合并办理要点 */
  function zxMultiRows() {
    var isCo = zxState.board === 'company';
    var v = zxVerdict();
    var has = function (k) { return zxState.items.indexOf(k) >= 0; };
    var rows = [];
    rows.push({
      m: '注销登记申请书（一份）',
      h: '系统自动生成、不用盖章；' + (isCo ? '由法定代表人 / 联络员实名签名' : '由经营者本人实名签名') + '。',
      c: '注销登记'
    });
    if (v.key === 'easy' || v.key === 'tax' || v.key === 'social' || v.key === 'debt') {
      var taxNote;
      if (has('noclose')) taxNote = '没开张、没办过涉税事宜的<b>免办清税证明</b>；办过的按下面一般情形核验。';
      else if (has('noinv') && has('notax')) taxNote = '你「没领过发票 + 没欠税罚款」——<b>免予单独办清税证明</b>，清税信息部门共享自动核验。';
      else taxNote = '电子税务局办「清税申报」后开具；已共享信息的<b>不用交纸质</b>。' + (isCo ? '' : '个体户还要办完经营所得个税的汇算清缴 / 清算申报。');
      rows.push({ m: '清税证明', h: taxNote, c: '清税申报（第 2 步）' });
    }
    if (isCo && v.key === 'easy') {
      rows.push({
        m: '《简易注销全体投资人承诺书》',
        h: '公示系统下载模板 → <b>全体投资人</b>签字 → 上传发布，公告 <b>20 日</b>；期满无异议 20 日内申请注销。官方制式模板，不用自己写。',
        c: '简易注销公告（第 3 步）'
      });
    }
    if (isCo && v.key === 'debt') {
      rows.push({
        m: '解散决议 + 清算报告 + 债权人公告',
        h: '一般注销三件套：解散决议（代表 <b>2/3 以上表决权</b>股东签）、清算报告（股东会确认）、债权人公告（<b>45 日</b>，公示系统发布免报纸）。较复杂，建议找会计公司。',
        c: '一般注销（第 3 步）'
      });
    }
    if (!has('allhere')) {
      rows.push({
        m: '执照作废声明 / 遗失公告',
        h: '纸质执照遗失的：公示系统作废声明（或当地要求公告）后再缴回 / 注销；见 01 板块「纸质执照遗失」。',
        c: '执照没找齐'
      });
    }
    rows.push({
      m: '营业执照正、副本',
      h: '已领纸质执照的<b>缴回</b>；电子执照核准注销后自动失效。',
      c: '注销登记（第 4 步）'
    });
    return rows;
  }

  function zxRenderMulti(n) {
    var view = $('cancelView');
    if (!view) return;
    var head = $('zxMultiHead');
    var items = $('zxMultiItems');
    var mats = $('zxMultiMats');
    if (n < 2) {
      if (head) head.innerHTML = '';
      if (items) items.innerHTML = '';
      if (mats) mats.innerHTML = '';
      zxApplyBoardOnly();
      return;
    }
    var names = zxState.items.map(function (k) { return ZX_ITEM_LABEL[k]; }).join('、');
    var v = zxVerdict();
    if (head) head.innerHTML = '你勾了 ' + n + ' 项情况（' + names + '）→ 判定：<b>' + v.title + '</b> ' + v.text;
    if (items) {
      var h = '';
      zxState.items.forEach(function (k, i) {
        var d = ZX_SITU_INFO[k];
        if (!d) return;
        h += '<div class="an-multi-item"><p class="an-multi-t">' + (i + 1) + '. ' + ZX_ITEM_LABEL[k] + '</p><p>' + d + '</p></div>';
      });
      items.innerHTML = h;
    }
    if (mats) {
      var rows = zxMultiRows();
      var m = '<p class="an-multi-sub"><b>按你的情况合并好的办理要点（重复的只说一次）：</b></p><table class="tr-mini"><tr><th style="width:30%">要办的 / 要备的</th><td><b>怎么来 / 说明</b></td></tr>';
      rows.forEach(function (r) {
        m += '<tr><th>' + r.m + '</th><td>' + r.h + '<span class="an-mat-cov">用于：' + r.c + '</span></td></tr>';
      });
      m += '</table>';
      mats.innerHTML = m;
    }
    zxApplyBoardOnly();
  }

  function zxRenderInlineAdd() {
    var view = $('cancelView');
    if (!view) return;
    var box = $('zxInlineAdd');
    if (!box) return;
    var n = zxState.items.length;
    if (n === 0) { box.hidden = true; box.innerHTML = ''; return; }
    var rest = ZX_ITEM_ORDER.filter(function (k) { return zxState.items.indexOf(k) < 0; });
    if (!rest.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    var html = '<span class="an-inline-lb">还有要补充的情况？点一下加进来：</span>';
    rest.forEach(function (k) {
      html += '<button type="button" class="an-chip an-chip-add" data-add-item="' + k + '">' + ZX_ITEM_LABEL[k] + '</button>';
    });
    box.innerHTML = html;
  }

  function zxSyncPickUI() {
    var n = zxState.items.length;
    var sum = $('zxPickSummary');
    var go = $('zxPickGo');
    var nx = $('zxS1Next');
    if (sum) {
      if (n === 0) {
        sum.textContent = '还没勾情况：点上面按钮逐项确认（符合的都点上）';
        sum.className = 'an-pick-sum';
      } else {
        var v = zxVerdict();
        sum.textContent = '已勾 ' + n + ' 项 → 判定：' + v.title;
        sum.className = 'an-pick-sum is-on';
      }
    }
    if (go) go.textContent = n === 0 ? '去下面看判定 ↓' : (n === 1 ? '看这项判定和要点 ↓' : '看判定和合并要点 ↓');
    if (nx) {
      nx.hidden = n === 0;
      nx.textContent = n === 0 ? '' : '下一步：清税申报（第 2 步）↓';
    }
  }

  function zxApplyBoardOnly() {
    var view = $('cancelView');
    if (!view) return;
    qa('[data-board-only]', view).forEach(function (el) {
      el.hidden = el.getAttribute('data-board-only') !== zxState.board;
    });
  }

  function zxApplyItem() {
    zxState.items = zxSanitizeItems(zxState.items);
    var n = zxState.items.length;
    var view = $('cancelView');
    if (!view) return;
    zxRenderMulti(n);
    zxRenderInlineAdd();
    zxApplyBoardOnly();
    qa('[data-item-btn]', view).forEach(function (b) {
      var it = b.getAttribute('data-item-btn');
      var on = zxState.items.indexOf(it) >= 0;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    qa('[data-item]', view).forEach(function (el) {
      var k = el.getAttribute('data-item');
      var show;
      if (k === 'none') show = n === 0;
      else if (k === 'multi') show = n >= 2;
      else show = n === 1 && zxState.items[0] === k;
      el.hidden = !show;
    });
    zxSyncPickUI();
  }

  function zxApplyBoard() {
    var view = $('cancelView');
    if (!view) return;
    qa('[data-board]', view).forEach(function (b) {
      var on = b.getAttribute('data-board') === zxState.board;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    zxApplyBoardOnly();
    zxApplyItem();
    zxSyncDoneUI();
  }

  function zxSyncDoneUI() {
    var b = zxState.done[zxState.board] || {}, n = 0;
    for (var i = 1; i <= 5; i++) if (b[i] === true) n++;
    var prog = $('zxProg');
    if (prog) prog.textContent = zxBoardLabel() + '进度：已办 ' + n + ' / 5 步';
    var view = $('cancelView');
    if (!view) return;
    qa('.zx-done-btn', view).forEach(function (btn) {
      var st = btn.getAttribute('data-step'), on = b[st] === true;
      btn.classList.toggle('is-done', on);
      btn.textContent = on ? '已办妥 ✓（点击取消）' : '标记为已完成';
    });
  }

  function zxSyncOpen() {
    for (var i = 1; i <= 5; i++) {
      var d = $('zx-s' + i);
      if (d) d.open = zxState.open[i] === true;
    }
  }

  function zxJumpToStep(no) {
    var d = $('zx-s' + no);
    if (!d) return;
    zxState.open[no] = true; zxSavePrefs();
    d.open = true;
    setTimeout(function () { scrollToId(d.id); }, 30);
  }

  function zxSetBoard(key, manual) {
    if (key !== 'company') key = 'individual';
    zxState.board = key;
    if (manual) zxState.touchedBoard = true;
    zxApplyBoard();
    zxSavePrefs();
  }

  function initCancelModule() {
    var view = $('cancelView');
    if (!view) return;

    var rawD = safeGet(ZX_KEY_DONE);
    if (rawD) {
      try {
        var pd = JSON.parse(rawD);
        if (zxIsPlainObj(pd)) {
          var clean = { individual: {}, company: {} };
          ['individual', 'company'].forEach(function (b) {
            if (zxIsPlainObj(pd[b])) { for (var i = 1; i <= 5; i++) if (pd[b][i] === true) clean[b][i] = true; }
          });
          zxState.done = clean;
        }
      } catch (e) { /* 忽略脏数据 */ }
    }

    var rawP = safeGet(ZX_KEY_PREFS);
    var prefs = null;
    if (rawP) {
      try { var p = JSON.parse(rawP); if (zxIsPlainObj(p)) prefs = p; } catch (e) { prefs = null; }
    }
    if (prefs) {
      if (prefs.board === 'individual' || prefs.board === 'company') zxState.board = prefs.board;
      if (typeof prefs.prov === 'string' && (prefs.prov === '' || AN_PROVS.some(function (x) { return x.name === prefs.prov; }))) zxState.prov = prefs.prov;
      zxState.touchedBoard = !!prefs.touchedBoard;
      if (Array.isArray(prefs.items)) zxState.items = zxSanitizeItems(prefs.items);
      if (zxIsPlainObj(prefs.open)) {
        for (var n = 1; n <= 5; n++) zxState.open[n] = prefs.open[n] === true;
        if (!zxState.open[1] && !zxState.open[2] && !zxState.open[3] && !zxState.open[4] && !zxState.open[5]) zxState.open[1] = true;
      }
    } else {
      zxState.board = state.license === 'company' ? 'company' : 'individual';
    }

    // 省份下拉
    var sel = $('zxProvSelect');
    if (sel) {
      AN_PROVS.forEach(function (pr) {
        var o = document.createElement('option');
        o.value = pr.name; o.textContent = pr.name;
        sel.appendChild(o);
      });
      sel.value = zxState.prov;
      sel.addEventListener('change', function () {
        zxState.prov = sel.value;
        zxSavePrefs();
        zxUpdateProvLinks();
      });
    }

    // 步骤展开记忆
    var card = $('zx-steps-card');
    if (card) {
      card.addEventListener('toggle', function (e) {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-step')) {
          zxState.open[e.target.getAttribute('data-step')] = e.target.open === true;
          zxSavePrefs();
        }
      }, true);
    }

    // 全部展开 / 收起
    var exp = $('zxExpand');
    var col = $('zxCollapse');
    if (exp) exp.addEventListener('click', function () {
      for (var i = 1; i <= 5; i++) zxState.open[i] = true;
      zxSavePrefs(); zxSyncOpen();
    });
    if (col) col.addEventListener('click', function () {
      for (var i = 1; i <= 5; i++) zxState.open[i] = false;
      zxSavePrefs(); zxSyncOpen();
    });

    // 步骤小导航 + 选择区按钮
    qa('[data-jump]', view).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        zxJumpToStep(a.getAttribute('data-jump'));
      });
    });
    var pickGo = $('zxPickGo');
    if (pickGo) pickGo.addEventListener('click', function () { zxJumpToStep(1); });

    // 页内事件委托
    view.addEventListener('click', function (e) {
      var t = e.target;
      var bBtn = t.closest && t.closest('[data-board]');
      if (bBtn && view.contains(bBtn)) { zxSetBoard(bBtn.getAttribute('data-board'), true); return; }
      var itemBtn = t.closest && t.closest('[data-item-btn]');
      if (itemBtn) {
        var it = itemBtn.getAttribute('data-item-btn');
        if (ZX_ITEM_ORDER.indexOf(it) >= 0) {
          var idx = zxState.items.indexOf(it);
          if (idx >= 0) zxState.items.splice(idx, 1);
          else zxState.items.push(it);
          zxApplyItem(); zxSavePrefs();
        }
        return;
      }
      var addBtn = t.closest && t.closest('[data-add-item]');
      if (addBtn) {
        var ak = addBtn.getAttribute('data-add-item');
        if (ZX_ITEM_ORDER.indexOf(ak) >= 0 && zxState.items.indexOf(ak) < 0) {
          zxState.items.push(ak);
          zxApplyItem(); zxSavePrefs();
        }
        return;
      }
      var doneBtn = t.closest && t.closest('.zx-done-btn');
      if (doneBtn) {
        var st = doneBtn.getAttribute('data-step');
        if (!zxState.done[zxState.board]) zxState.done[zxState.board] = {};
        if (zxState.done[zxState.board][st] === true) delete zxState.done[zxState.board][st];
        else zxState.done[zxState.board][st] = true;
        zxSaveDone(); zxSyncDoneUI();
        return;
      }
      var crossGo = t.closest && t.closest('[data-zx-go]');
      if (crossGo) {
        var dest = crossGo.getAttribute('data-zx-go');
        if (dest === 'tax-reg') { setTrSubject(zxState.board === 'company' ? 'company' : 'individual'); switchModule('tax-reg', { history: 'push' }); toast('已跳到 02 税务登记（' + zxBoardLabel() + '）'); return; }
        if (dest === 'tax-filing') { setTfBoard(zxState.board === 'company' ? 'company' : 'individual'); switchModule('tax-filing', { history: 'push' }); toast('已跳到 03 税务申报（' + zxBoardLabel() + '）'); return; }
        return;
      }
      var backTop = t.closest && t.closest('#zxBackTop');
      if (backTop) { e.preventDefault(); scrollToId('zx-select'); return; }
      var shot = t.closest && t.closest('figure.tr-shot img');
      if (shot) {
        openTrLightbox(shot.getAttribute('src'), shot.getAttribute('alt'), shot.getAttribute('data-hd'), shot.naturalWidth, shot.naturalHeight);
      }
    });

    zxApplyBoard();
    zxUpdateProvLinks();
    zxSyncOpen();
  }

  /* ---------- v4.4 手机端 08：把方案试算卡与征收方式对比表默认收进折叠，单区 ≤2 屏 ---------- */
  function compactTaxCalcMobile() {
    var view = $('taxCalcView');
    if (!view || window.innerWidth > 720 || view.getAttribute('data-folded') === '1') return;
    view.setAttribute('data-folded', '1');
    [['plannerCard', '税费方案 · 多拿真实成本票能少交多少？', '点开试算'],
     ['modeCard', '征收方式对比：查账 / 核定 / 定额，哪个更合适？', '点开看']].forEach(function (it) {
      var el = $(it[0]);
      if (!el || el.closest('.tax-mfold')) return;
      var d = document.createElement('details');
      d.className = 'tax-mfold';
      var s = document.createElement('summary');
      s.innerHTML = '<b>' + it[1] + '</b><span>' + it[2] + ' ▾</span>';
      d.appendChild(s);
      el.parentNode.insertBefore(d, el);
      d.appendChild(el);
    });
  }

  function init() {
    loadSaved();

    var hashInfo = resolveModuleFromHash(location.hash);
    var initialModule = hashInfo.module || 'home';
    var initialSection = hashInfo.sectionId || null;

    renderPolicyRefs();
    renderHome();
    setRegLicense(state.license);
    setTrSubject(state.trSubject);
    setTfBoard(state.tfBoard);
    initAnnualModule();
    initOpeningModule();
    initChangeModule();
    initCancelModule();
    bindEvents();
    setupRegNav();
    setupTfNav();
    setupPrintForModules();
    compactTfShotsMobile();
    compactTaxCalcMobile();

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
      setTfBoard: setTfBoard,
      getTfBoard: function () { return state.tfBoard; },
      getActiveModule: function () { return state.module; },
      getRegLicense: function () { return state.license; },
      getTrSubject: function () { return state.trSubject; },
      setAnnualBoard: function (k) { anSetBoard(k, true); },
      getAnnualState: function () { return { mode: anState.mode, board: anState.board, prov: anState.prov }; },
      setOpeningBoard: function (k) { opSetBoard(k, true); },
      getOpeningState: function () { return { board: opState.board, prov: opState.prov, done: opState.done }; },
      setChangeBoard: function (k) { chSetBoard(k, true); },
      getChangeState: function () { return { board: chState.board, prov: chState.prov, items: chState.items.slice(), done: chState.done }; },
      setCancelBoard: function (k) { zxSetBoard(k, true); },
      getCancelState: function () { return { board: zxState.board, prov: zxState.prov, items: zxState.items.slice(), done: zxState.done }; },
      getProfile: function () { return effectiveProfile(state.license); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
