/* 轻税算 · 前端交互与结果渲染 */
(function () {
  'use strict';

  var E = window.TaxEngine;
  if (!E) return;

  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var STORAGE_KEY = 'qingshisuan-tax-v3';
  var HISTORY_KEY = 'qingshisuan-history-v1';
  var HISTORY_LIMIT = 10;
  var CITY_LABELS = { '0.07': '市区', '0.05': '县城、镇', '0.01': '其他地区' };
  var CITY_SHORT = { '0.07': '市区7%', '0.05': '县城/镇5%', '0.01': '其他1%' };

  var LICENSE_LABEL = { individual: '个体工商户', company: '有限责任公司' };
  var SUBTYPE_LABEL = {
    ecommerce_pure: '纯电商', ecommerce_omni: '线上线下结合', entertainment: '其他娱乐网络业',
    dinein: '堂食', dinein_delivery: '堂食 + 外卖', offline: '其他纯线下行业'
  };
  var MODE_LABEL = { audit: '查账征收', assessedRate: '核定应税所得率', deemedLevy: '核定征收率', fixedQuota: '定期定额' };
  var DEFAULT_CITY_RATE = 0.07;
  var DEFAULT_FILING = 'quarter';

  var GROUP_DEFS = {
    network: {
      label: '网络行业',
      subgroups: [
        { label: '电商', options: [{ value: 'ecommerce_pure', label: '纯电商' }, { value: 'ecommerce_omni', label: '线上线下结合' }] },
        { label: '网络服务', options: [{ value: 'entertainment', label: '其他娱乐网络业' }] }
      ],
      subtypes: ['ecommerce_pure', 'ecommerce_omni', 'entertainment']
    },
    catering: {
      label: '餐饮店',
      subgroups: [
        { label: '经营方式', options: [{ value: 'dinein', label: '堂食' }, { value: 'dinein_delivery', label: '堂食 + 外卖' }] }
      ],
      subtypes: ['dinein', 'dinein_delivery']
    },
    offline: { label: '其他行业', subgroups: [], subtypes: ['offline'] }
  };

  var PLATFORMS = {
    ecommerce_pure: {
      title: '用到哪些电商平台',
      hint: '平台佣金、技术服务费、推广费是成本，要向平台要发票；结算单和退款记录按月对账。',
      list: ['淘宝/天猫', '京东', '拼多多', '抖音电商', '快手电商', '视频号小店', '小红书', '1688', '其他']
    },
    ecommerce_omni: {
      title: '用到哪些电商平台',
      hint: '线上线下结合：线上平台和线下门店的收入分开核对，线下收款也要入账申报；平台佣金和推广费要拿发票。',
      list: ['淘宝/天猫', '京东', '拼多多', '抖音电商', '快手电商', '视频号小店', '小红书', '1688', '其他']
    },
    entertainment: {
      title: '用到哪些平台',
      hint: '打赏、广告分成、会员订阅按全额确认收入；平台抽成和主播/创作者分成要取得合规凭证，支付给个人的劳务报酬要代扣个税。',
      list: ['抖音', '快手', '视频号', '小红书', '哔哩哔哩', '虎牙', '斗鱼', '其他']
    },
    dinein: {
      title: '用到哪些团购 / 点评平台',
      hint: '团购核销按实际消费时确认收入；平台佣金和达人探店费要拿发票。',
      list: ['美团团购/大众点评', '抖音团购', '快手团购', '视频号团购', '小红书团购', '小程序自营']
    },
    dinein_delivery: {
      title: '用到哪些外卖 / 团购平台',
      hint: '外卖佣金、配送费、满减补贴按平台结算单核对；堂食和外卖收入分开记账。',
      list: ['美团外卖', '饿了么', '美团团购/大众点评', '抖音团购', '快手团购', '视频号团购', '小红书团购', '小程序自营']
    }
  };

  var INDUSTRY_HINTS = {
    ecommerce_pure: '纯电商：只在线上卖货，平台佣金、推广费是主要成本，结算单和退款记录要按月对账。',
    ecommerce_omni: '线上线下结合：线上平台和线下门店的收入分开核对，线下收款也要入账申报。',
    entertainment: '其他娱乐网络业：直播、内容、游戏、音视频等网络服务，打赏、广告分成、会员收入都要确认收入。',
    dinein: '堂食为主：团购和点评核销按归属期确认收入，食材采购尽量拿票。',
    dinein_delivery: '堂食 + 外卖：外卖平台佣金、配送费、满减补贴按结算单核对，堂食和外卖收入分开记账。',
    offline: '其他纯线下行业：建材、零售、批发、生活服务等，不涉及平台；成本票重点是采购、房租和工资。'
  };

  var DEFAULT_STATE = {
    license: 'individual', industryGroup: 'network', subType: 'ecommerce_pure', platforms: ['淘宝/天猫', '抖音电商'],
    revenue: 1000000, quarters: [320000, 280000, 180000, 220000], months: [106666.67, 106666.67, 106666.66, 93333.33, 93333.33, 93333.34, 60000, 60000, 60000, 73333.33, 73333.33, 73333.34], specialRate: 0.05,
    purchase: 380000, opex: 110000, advertising: 90000, entertainment: 8000, wages: 80000,
    nonInvoice: 20000, priorLoss: 0, collectionMode: 'audit',
    assessedRate: 0.10, deemedLevyRate: 0.015, fixedMonthlySales: 100000, fixedMonthlyIIT: 300,
    smallLowProfit: true, ownerNoOtherIncome: true, ownerSocial: 0, ownerSpecial: 0,
    cityRate: DEFAULT_CITY_RATE, filing: DEFAULT_FILING, halveLevyModes: true
  };

  var ui = { extraCost: 100000, targetTaxable: '', platforms: DEFAULT_STATE.platforms.slice() };
  var current = null;
  var quarterRatios = [0.32, 0.28, 0.18, 0.22];
  var monthRatios = [0.10666667, 0.10666667, 0.10666666, 0.09333333, 0.09333333, 0.09333334, 0.06, 0.06, 0.06, 0.07333333, 0.07333333, 0.07333334];
  var lastRevenue = DEFAULT_STATE.revenue;
  var pendingDeleteId = null;

  /* ---------- 行业分类辅助 ---------- */
  function defaultSubtype(group) {
    if (group === 'network') return 'ecommerce_pure';
    if (group === 'catering') return 'dinein';
    return 'offline';
  }
  function validSubtype(group, sub) {
    return !!GROUP_DEFS[group] && GROUP_DEFS[group].subtypes.indexOf(sub) >= 0;
  }
  function engineIndustryFor(group, sub) {
    if (group === 'network') return sub === 'entertainment' ? 'entertainment' : 'ecommerce';
    if (group === 'catering') return 'catering';
    return 'offline';
  }
  function platformDef(group, sub) {
    if (group === 'network') {
      if (sub === 'entertainment') return PLATFORMS.entertainment;
      return sub === 'ecommerce_omni' ? PLATFORMS.ecommerce_omni : PLATFORMS.ecommerce_pure;
    }
    if (group === 'catering') return sub === 'dinein_delivery' ? PLATFORMS.dinein_delivery : PLATFORMS.dinein;
    return null;
  }
  function normalizePlatforms(list, group, sub) {
    var def = platformDef(group, sub);
    if (!def || !Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (p) {
      if (def.list.indexOf(p) >= 0 && out.indexOf(p) < 0) out.push(p);
    });
    return out;
  }
  function industryShortLabel(state) {
    var group = state.industryGroup;
    var sub = state.subType;
    if (group === 'network') return '网络行业 · ' + (SUBTYPE_LABEL[sub] || '电商');
    if (group === 'catering') return '餐饮店 · ' + (SUBTYPE_LABEL[sub] || '堂食');
    return '其他行业 · 纯线下';
  }
  function industryFullLabel(state) {
    var group = state.industryGroup;
    var sub = state.subType;
    if (group === 'network') {
      if (sub === 'entertainment') return '网络行业 · 其他娱乐网络业';
      return '网络行业 · 电商 · ' + (SUBTYPE_LABEL[sub] || '纯电商');
    }
    if (group === 'catering') return '餐饮店 · ' + (SUBTYPE_LABEL[sub] || '堂食');
    return '其他行业（纯线下）';
  }
  function platformsText(state) {
    var list = normalizePlatforms(state.platforms || [], state.industryGroup, state.subType);
    return list.length ? list.join('、') : '未填写';
  }

  var ICONS = {
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.3l3.2 3.1L13 4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    alert: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.4 14 13H2L8 2.4Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 6.2v3.1M8 11.4v.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 7.3v3.4M8 5.1v.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  var TONE_ICON = { good: 'check', info: 'info', warn: 'alert', danger: 'alert' };
  var TONE_KICKER = { good: '可以保持', info: '建议了解', warn: '需要注意', danger: '重点注意' };

  /* ---------- 基础工具 ---------- */
  function toNum(v, fallback) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : (fallback || 0);
    var n = parseFloat(String(v === null || v === undefined ? '' : v).replace(/[,，\s¥￥]/g, ''));
    return Number.isFinite(n) ? n : (fallback || 0);
  }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function round2(n) { return Math.round((Number(n) + 1e-9) * 100) / 100; }
  function fmtMoney(n, digits) {
    digits = digits === undefined ? 2 : digits;
    var value = Number(n) || 0;
    var neg = value < -0.004;
    var s = Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return (neg ? '-' : '') + s;
  }
  function cny(n, digits) {
    digits = digits === undefined ? 2 : digits;
    var value = Number(n) || 0;
    return (value < -0.004 ? '-¥' : '¥') + fmtMoney(Math.abs(value), digits);
  }
  function smartCny(n) {
    var value = Number(n) || 0;
    return cny(value, Math.abs(value - Math.round(value)) < 0.005 ? 0 : 2);
  }
  function pct(n, digits) { return (Number(n) || 0).toFixed(digits === undefined ? 2 : digits) + '%'; }
  function wan(n) {
    var value = Number(n) || 0;
    if (Math.abs(value) >= 10000) return (value < 0 ? '-' : '') + (Math.abs(value) / 10000).toFixed(2).replace(/\.?0+$/, '') + ' 万';
    return cny(value, 0);
  }
  function wanShort(n) {
    var value = Math.abs(Number(n) || 0);
    if (value >= 10000) return (value / 10000).toFixed(2).replace(/\.?0+$/, '') + '万';
    return Math.round(value) + '元';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function inputNum(n) { return String(round2(Number(n) || 0)); }
  function clampPct(n) { return Math.round(clamp(Number(n) || 0, 0, 100)); }
  function rateToPct(v, fallbackPct) {
    if (v === undefined || v === null || v === '') return fallbackPct;
    var n = toNum(v, fallbackPct / 100);
    return clamp(n <= 1 ? n * 100 : n, 0, 100);
  }
  function split4(total) {
    var base = round2(total / 4);
    return [base, base, base, round2(total - base * 3)];
  }
  function split12(total) {
    var base = round2(total / 12);
    var out = [];
    for (var i = 0; i < 11; i++) out.push(base);
    out.push(round2(total - base * 11));
    return out;
  }
  function expandQuarters4(qs) {
    var out = [];
    for (var i = 0; i < qs.length; i++) {
      var base = round2(qs[i] / 3);
      out.push(base, base, round2(qs[i] - base * 2));
    }
    return out;
  }
  function quartersFrom12(ms) {
    var out = [];
    for (var i = 0; i < 4; i++) out.push(round2(ms[i * 3] + ms[i * 3 + 1] + ms[i * 3 + 2]));
    return out;
  }
  function normalizeCityRate(v) {
    var n = toNum(v, DEFAULT_CITY_RATE);
    if (n > 1) n = n / 100;
    var allowed = [0.07, 0.05, 0.01];
    for (var i = 0; i < allowed.length; i++) if (Math.abs(allowed[i] - n) < 0.00001) return allowed[i];
    return DEFAULT_CITY_RATE;
  }
  function normalizeFiling(v) { return v === 'month' ? 'month' : 'quarter'; }
  function filingLabel(v) { return normalizeFiling(v) === 'month' ? '按月申报' : '按季申报'; }
  function cityKey(v) { return String(normalizeCityRate(v)); }
  function cityLabel(v) { return CITY_LABELS[cityKey(v)] || '市区'; }
  function cityShortLabel(v) { return CITY_SHORT[cityKey(v)] || '市区7%'; }
  function isDefaultCaliber(cr, f) { return normalizeCityRate(cr) === DEFAULT_CITY_RATE && normalizeFiling(f) === DEFAULT_FILING; }
  function wanCaption(v) {
    v = Math.max(0, Number(v) || 0);
    if (v >= 10000) return '≈ ' + (v / 10000).toFixed(2).replace(/\.?0+$/, '') + ' 万元';
    return '≈ ' + fmtMoney(v, Math.abs(v - Math.round(v)) > 0.004 ? 2 : 0) + ' 元';
  }
  function setVal(id, value) { var el = $(id); if (el) el.value = value; }
  function sum(list, fn) { return list.reduce(function (a, b) { return a + (fn ? fn(b) : b); }, 0); }

  var toastTimer = null;
  function showToast(message) {
    var el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1700);
  }

  /* ---------- 输入校验：不做静默钳制，错误与“实际按什么算”都显式反馈 ---------- */
  var FIELD_RULES = {
    revenue: { label: '一年含税营业额', kind: 'amount', softMax: 100000000, keepLast: true },
    q1: { label: '第 1 季销售额', kind: 'amount', softMax: 100000000 },
    q2: { label: '第 2 季销售额', kind: 'amount', softMax: 100000000 },
    q3: { label: '第 3 季销售额', kind: 'amount', softMax: 100000000 },
    q4: { label: '第 4 季销售额', kind: 'amount', softMax: 100000000 },
    purchase: { label: '采购成本', kind: 'amount', softMax: 100000000 },
    opex: { label: '日常经营费用', kind: 'amount', softMax: 100000000 },
    advertising: { label: '广告推广费', kind: 'amount', softMax: 100000000 },
    entertainment: { label: '业务招待费', kind: 'amount', softMax: 100000000 },
    wages: { label: '员工工资', kind: 'amount', softMax: 100000000 },
    nonInvoice: { label: '没有发票的支出', kind: 'amount', softMax: 100000000 },
    priorLoss: { label: '以前年度可弥补亏损', kind: 'amount', softMax: 100000000 },
    ownerSocial: { label: '老板个人社保公积金', kind: 'amount', softMax: 100000000 },
    ownerSpecial: { label: '专项附加扣除', kind: 'amount', softMax: 100000000 },
    fixedMonthlySales: { label: '每月核定销售额', kind: 'amount', softMax: 100000000 },
    fixedMonthlyIIT: { label: '每月核定个税', kind: 'amount', softMax: 100000000 },
    specialRate: { label: '客户要开专票的比例', kind: 'percent', max: 100, unit: '%' },
    assessedRate: { label: '税务局核定的应税所得率', kind: 'percent', max: 50, unit: '%' },
    deemedLevyRate: { label: '税务局核定的征收率', kind: 'percent', max: 20, unit: '%' }
  };
  var AMOUNT_SOFT_MAX_LABEL = '1 亿元';
  for (var _mi = 1; _mi <= 12; _mi++) {
    FIELD_RULES['m' + _mi] = { label: _mi + ' 月销售额', kind: 'amount', softMax: 100000000 };
  }
  var QUARTER_IDS = ['q1', 'q2', 'q3', 'q4'];
  var MONTH_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12'];
  function isPeriodField(id) { return /^q[1-4]$/.test(id) || /^m(1[0-2]|[1-9])$/.test(id); }
  function isMonthField(id) { return /^m(1[0-2]|[1-9])$/.test(id); }
  function filingMode() { return normalizeFiling($('filingSelect') ? $('filingSelect').value : DEFAULT_FILING); }
  function currentPeriodIds() { return filingMode() === 'month' ? MONTH_IDS : QUARTER_IDS; }

  function fieldStatus(id) {
    var rule = FIELD_RULES[id];
    var el = $(id);
    if (!rule || !el) return { valid: true, level: null, message: '', used: 0 };
    var raw = String(el.value === null || el.value === undefined ? '' : el.value).trim();
    var badInput = !!(el.validity && el.validity.badInput);
    var fallback = rule.keepLast ? Math.max(0, lastRevenue) : 0;
    var fallbackText = rule.keepLast ? '上次有效金额 ' + cny(fallback, 0) : '0';

    if (badInput) {
      return { valid: false, level: 'error', used: fallback, message: '「' + rule.label + '」不是有效数字，结果已冻结，请修正。' };
    }
    if (raw === '') {
      return { valid: false, level: 'error', used: fallback, message: '「' + rule.label + '」为空，结果已冻结，请填写。' };
    }
    var n = parseFloat(raw.replace(/[,，\s¥￥]/g, ''));
    if (!Number.isFinite(n)) {
      return { valid: false, level: 'error', used: fallback, message: '「' + rule.label + '」不是有效数字，结果已冻结，请修正。' };
    }
    if (n < 0) {
      return { valid: false, level: 'error', used: fallback, message: '「' + rule.label + '」不能为负数，结果已冻结，请修正。' };
    }
    if (rule.kind === 'percent' && n > rule.max) {
      return { valid: false, level: 'error', used: rule.max, message: '「' + rule.label + '」填 ' + raw + rule.unit + '，超出 0–' + rule.max + rule.unit + '，结果已冻结，请改到范围内。' };
    }
    if (rule.kind === 'amount' && rule.softMax && n > rule.softMax) {
      return { valid: true, level: 'warn', used: n, message: '「' + rule.label + '」超过 ' + AMOUNT_SOFT_MAX_LABEL + '，请确认单位是“元”；本次仍按所填金额计算。' };
    }
    return { valid: true, level: null, used: n, message: '' };
  }

  function effNum(id) {
    var st = fieldStatus(id);
    return st.valid ? st.used : (FIELD_RULES[id] && FIELD_RULES[id].keepLast ? Math.max(0, lastRevenue) : st.used);
  }

  function allQuartersValid() {
    return QUARTER_IDS.every(function (id) { return fieldStatus(id).valid; });
  }
  function allPeriodsValid() {
    return currentPeriodIds().every(function (id) { return fieldStatus(id).valid; });
  }
  function findInvalidFields() {
    var mode = filingMode();
    var ids = Object.keys(FIELD_RULES).filter(function (id) {
      if (/^q[1-4]$/.test(id)) return mode !== 'month';
      if (/^m(1[0-2]|[1-9])$/.test(id)) return mode === 'month';
      return true;
    });
    return ids.filter(function (id) { return fieldStatus(id).level === 'error'; });
  }
  function targetStatus() {
    var el = $('targetTaxable');
    if (!el) return { valid: true, message: '', value: null };
    var raw = String(el.value === null || el.value === undefined ? '' : el.value).trim();
    if (raw === '') return { valid: true, message: '', value: null };
    var n = parseFloat(raw.replace(/[,，\s¥￥]/g, ''));
    if (!Number.isFinite(n)) return { valid: false, message: '「想把应纳税所得额控制在」不是有效数字，目标试算暂停。' };
    if (n < 0) return { valid: false, message: '「想把应纳税所得额控制在」不能为负数，目标试算暂停。' };
    return { valid: true, message: '', value: n };
  }

  function setupFieldErrors() {
    Object.keys(FIELD_RULES).forEach(function (id) {
      if (isPeriodField(id)) return; // 周期字段错误统一汇总到 #periodErrors，不塞进四列/六列窄格
      var el = $(id);
      if (!el || $('err-' + id)) return;
      var host = el.closest('.input-money, .suffix-input') || el.closest('label') || el;
      var p = document.createElement('p');
      p.className = 'field-error';
      p.id = 'err-' + id;
      p.hidden = true;
      p.setAttribute('role', 'status');
      if (host.parentNode) host.parentNode.insertBefore(p, host.nextSibling);
    });
    var target = $('targetTaxable');
    if (target && !$('err-targetTaxable')) {
      var tHost = target.closest('.input-money') || target.parentNode;
      var tp = document.createElement('p');
      tp.className = 'field-error';
      tp.id = 'err-targetTaxable';
      tp.hidden = true;
      tp.setAttribute('role', 'status');
      if (tHost && tHost.parentNode) tHost.parentNode.insertBefore(tp, tHost.nextSibling);
    }
  }

  function renderFieldErrors() {
    var notices = [];
    var periodLines = [];
    var mode = filingMode();
    Object.keys(FIELD_RULES).forEach(function (id) {
      var el = $(id);
      var st = fieldStatus(id);
      if (isPeriodField(id)) {
        var active = (/^q/.test(id) && mode !== 'month') || (/^m/.test(id) && mode === 'month');
        if (el) {
          if (st.level === 'error' && active) el.setAttribute('aria-invalid', 'true');
          else el.removeAttribute('aria-invalid');
        }
        if (active && st.level === 'error') periodLines.push(st.message);
        if (active && st.level) notices.push(st.message);
        return;
      }
      var box = $('err-' + id);
      if (!el || !box) return;
      if (st.level) {
        box.hidden = false;
        box.className = 'field-error ' + st.level;
        box.textContent = st.message;
        if (st.level === 'error') el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
        notices.push(st.message);
      } else {
        box.hidden = true;
        box.textContent = '';
        el.removeAttribute('aria-invalid');
      }
    });
    var tSt = targetStatus();
    var tBox = $('err-targetTaxable');
    if (tBox) {
      if (!tSt.valid) { tBox.hidden = false; tBox.className = 'field-error'; tBox.textContent = tSt.message; notices.push(tSt.message); }
      else { tBox.hidden = true; tBox.textContent = ''; }
    }
    var pBox = $('periodErrors');
    if (pBox) {
      if (!periodLines.length) { pBox.hidden = true; pBox.innerHTML = ''; }
      else {
        pBox.hidden = false;
        pBox.innerHTML = periodLines.map(function (m) { return '<p class="grid-error-line">' + esc(m) + '</p>'; }).join('');
      }
    }
    var list = $('inputNotices');
    if (list) {
      if (!notices.length) { list.innerHTML = ''; }
      else {
        list.innerHTML = '<div class="card input-notices"><p class="eyebrow">输入校验提示</p>' +
          notices.slice(0, 8).map(function (m) { return '<p class="notice-line">' + esc(m) + '</p>'; }).join('') + '</div>';
      }
    }
  }

  function noteQuarterAutoChange() {
    var el = $('quarterNote');
    if (el) {
      var pcts = quarterRatios.map(function (r) { return Math.round(r * 100); });
      el.textContent = '四季已按原比例（' + pcts.join('% / ') + '%）自动同步为新的全年金额。';
      el.hidden = false;
    }
    ['q1', 'q2', 'q3', 'q4'].forEach(function (id) {
      var i = $(id);
      if (!i) return;
      i.classList.remove('q-flash');
      void i.offsetWidth;
      i.classList.add('q-flash');
      setTimeout(function () { i.classList.remove('q-flash'); }, 1300);
    });
  }

  function noteQuarterKept() {
    var el = $('quarterNote');
    if (!el) return;
    el.textContent = '全年营业额无效，四季保持上次分布不变；填入有效金额后按原比例同步。';
    el.hidden = false;
  }

  /* ---------- 表单读写 ---------- */
  function fillForm(data) {
    var d = Object.assign({}, DEFAULT_STATE, data || {});
    var license = d.license === 'company' ? 'company' : 'individual';
    var group = GROUP_DEFS[d.industryGroup] ? d.industryGroup : 'network';
    var sub = validSubtype(group, d.subType) ? d.subType : defaultSubtype(group);
    if (group === 'offline') sub = 'offline';
    var mode = MODE_LABEL[d.collectionMode] ? d.collectionMode : 'audit';
    if (license === 'company') mode = 'audit';

    setVal('license', license);
    setVal('industryGroup', group);
    setVal('subType', sub);
    ui.platforms = normalizePlatforms(d.platforms, group, sub);

    var qs = Array.isArray(d.quarters) && d.quarters.length === 4 ? d.quarters.map(function (q) { return Math.max(0, toNum(q, 0)); }) : null;
    var ms = Array.isArray(d.months) && d.months.length === 12 ? d.months.map(function (m) { return Math.max(0, toNum(m, 0)); }) : null;
    var revenue = Math.max(0, toNum(d.revenue, 0));
    if (!qs) qs = ms ? quartersFrom12(ms) : split4(revenue);
    if (!ms) ms = expandQuarters4(qs);
    var qSum = round2(sum(qs));
    setVal('revenue', inputNum(qSum));
    QUARTER_IDS.forEach(function (id, i) { setVal(id, inputNum(qs[i])); });
    MONTH_IDS.forEach(function (id, i) { setVal(id, inputNum(ms[i])); });
    lastRevenue = qSum;
    rememberQuarterRatios();
    rememberMonthRatios();
    setVal('cityRateSelect', String(normalizeCityRate(d.cityRate)));
    setVal('filingSelect', normalizeFiling(d.filing));
    syncPeriodUI();

    var specialPct = rateToPct(d.specialRate, 5);
    setVal('specialRate', inputNum(specialPct));
    setVal('specialRange', clampPct(specialPct));

    ['purchase', 'opex', 'advertising', 'entertainment', 'wages', 'nonInvoice', 'priorLoss', 'ownerSocial', 'ownerSpecial'].forEach(function (id) {
      if (d[id] !== undefined) setVal(id, inputNum(Math.max(0, toNum(d[id], 0))));
    });
    setVal('assessedRate', inputNum(rateToPct(d.assessedRate, 10)));
    setVal('deemedLevyRate', inputNum(rateToPct(d.deemedLevyRate, 1.5)));
    setVal('fixedMonthlySales', inputNum(Math.max(0, toNum(d.fixedMonthlySales === undefined ? 100000 : d.fixedMonthlySales, 100000))));
    setVal('fixedMonthlyIIT', inputNum(Math.max(0, toNum(d.fixedMonthlyIIT === undefined ? 300 : d.fixedMonthlyIIT, 300))));
    setVal('collectionMode', mode);

    $('smallLowProfit').checked = d.smallLowProfit !== false;
    $('ownerNoOtherIncome').checked = d.ownerNoOtherIncome !== false;
    if ($('halveLevyModes')) $('halveLevyModes').checked = d.halveLevyModes !== false;

    $('extraCostInput').value = inputNum(Math.max(0, ui.extraCost));
    $('extraCostRange').value = inputNum(Math.max(0, ui.extraCost));
    $('targetTaxable').value = ui.targetTaxable === null || ui.targetTaxable === undefined ? '' : ui.targetTaxable;
  }

  function readState() {
    var n = function (id) { return Math.max(0, effNum(id)); };
    var group = GROUP_DEFS[$('industryGroup').value] ? $('industryGroup').value : 'network';
    var sub = validSubtype(group, $('subType').value) ? $('subType').value : defaultSubtype(group);
    if (group === 'offline') sub = 'offline';
    return {
      license: $('license').value === 'company' ? 'company' : 'individual',
      industryGroup: group,
      subType: sub,
      platforms: normalizePlatforms(ui.platforms, group, sub),
      industry: engineIndustryFor(group, sub),
      cityRate: normalizeCityRate($('cityRateSelect').value),
      filing: normalizeFiling($('filingSelect').value),
      revenue: n('revenue'),
      quarters: QUARTER_IDS.map(n),
      months: MONTH_IDS.map(n),
      specialRate: clamp(effNum('specialRate'), 0, 100) / 100,
      purchase: n('purchase'),
      opex: n('opex'),
      advertising: n('advertising'),
      entertainment: n('entertainment'),
      wages: n('wages'),
      nonInvoice: n('nonInvoice'),
      priorLoss: n('priorLoss'),
      collectionMode: $('collectionMode').value,
      assessedRate: Math.max(0, effNum('assessedRate')) / 100,
      deemedLevyRate: Math.max(0, effNum('deemedLevyRate')) / 100,
      fixedMonthlySales: n('fixedMonthlySales'),
      fixedMonthlyIIT: n('fixedMonthlyIIT'),
      smallLowProfit: $('smallLowProfit').checked,
      ownerNoOtherIncome: $('ownerNoOtherIncome').checked,
      ownerSocial: n('ownerSocial'),
      ownerSpecial: n('ownerSpecial'),
      halveLevyModes: $('halveLevyModes') ? $('halveLevyModes').checked : true
    };
  }

  function updateSpecialOutput() {
    $('specialOut').textContent = clampPct(effNum('specialRate')) + '%';
  }
  function getQuarterValues() {
    return QUARTER_IDS.map(function (id) { return Math.max(0, effNum(id)); });
  }
  function getMonthValues() {
    return MONTH_IDS.map(function (id) { return Math.max(0, effNum(id)); });
  }
  function getPeriodValues() {
    return currentPeriodIds().map(function (id) { return Math.max(0, effNum(id)); });
  }
  function rememberQuarterRatios() {
    var qs = getQuarterValues();
    var total = sum(qs);
    if (total > 0.004) quarterRatios = qs.map(function (q) { return q / total; });
  }
  function rememberMonthRatios() {
    var ms = getMonthValues();
    var total = sum(ms);
    if (total > 0.004) monthRatios = ms.map(function (m) { return m / total; });
  }
  function rememberPeriodRatios() { rememberQuarterRatios(); rememberMonthRatios(); }
  function setQuarterInputs(qs) {
    QUARTER_IDS.forEach(function (id, i) { setVal(id, inputNum(qs[i])); });
    var ms = expandQuarters4(qs);
    MONTH_IDS.forEach(function (id, i) { setVal(id, inputNum(ms[i])); });
  }
  function setMonthInputs(ms) {
    MONTH_IDS.forEach(function (id, i) { setVal(id, inputNum(ms[i])); });
    var qs = quartersFrom12(ms);
    QUARTER_IDS.forEach(function (id, i) { setVal(id, inputNum(qs[i])); });
  }
  function scaleQuarters(rev) {
    var rSum = sum(quarterRatios);
    var qs;
    if (rSum > 0) {
      qs = quarterRatios.map(function (r) { return round2(rev * (r / rSum)); });
      qs[3] = Math.max(0, round2(rev - qs[0] - qs[1] - qs[2]));
    } else {
      qs = split4(rev);
    }
    setQuarterInputs(qs);
  }
  function scaleMonths(rev) {
    var rSum = sum(monthRatios);
    var ms;
    if (rSum > 0) {
      ms = monthRatios.map(function (r) { return round2(rev * (r / rSum)); });
      ms[11] = Math.max(0, round2(rev - sum(ms.slice(0, 11))));
    } else {
      ms = split12(rev);
    }
    setMonthInputs(ms);
  }
  function scalePeriods(rev) {
    if (filingMode() === 'month') scaleMonths(rev); else scaleQuarters(rev);
  }
  function updateQuarterTotal() {
    var total = round2(sum(getPeriodValues()));
    $('quarterTotal').textContent = cny(total, 0);
  }
  function syncPeriodUI() {
    var month = filingMode() === 'month';
    if ($('quarterGrid')) $('quarterGrid').hidden = month;
    if ($('monthGrid')) $('monthGrid').hidden = !month;
    if ($('periodTitle')) $('periodTitle').textContent = month ? '按月申报：1–12 月分别卖了多少' : '四个季度分别卖了多少';
    if ($('periodTotalLabel')) $('periodTotalLabel').textContent = month ? '12 个月合计' : '四季合计';
    if ($('periodHelp')) $('periodHelp').textContent = month
      ? '按月申报按每月 10 万元判断起征点：修改全年营业额时，12 个月按当前比例同步缩放；手动改任一月份时，全年营业额自动汇总。'
      : '修改全年营业额时，四季按当前比例同步缩放，保留你的旺淡季分布；需要平分可点“均分”。手动改任一季度时，全年营业额自动汇总。';
  }
  function updateWanHints() {
    qa('[data-wan-for]').forEach(function (el) {
      var id = el.getAttribute('data-wan-for');
      if ($(id)) el.textContent = wanCaption(effNum(id));
    });
  }
  function updateCaliberUI() {
    var cr = normalizeCityRate($('cityRateSelect').value);
    var f = normalizeFiling($('filingSelect').value);
    setVal('cityRateSelect', String(cr));
    setVal('filingSelect', f);
    var btn = $('caliberTrigger');
    if (btn) {
      btn.textContent = '口径：' + filingLabel(f) + ' · ' + cityShortLabel(cr) + ' ▾';
      btn.classList.toggle('is-custom', !isDefaultCaliber(cr, f));
      btn.setAttribute('aria-label', '当前口径：' + filingLabel(f) + '，城市维护建设税' + cityLabel(cr) + '，点击修改');
    }
    syncPeriodUI();
  }
  function updateMeter() {
    var rev = Math.max(0, effNum('revenue'));
    var p = (rev / 5000000) * 100;
    var bar = $('ceilingBar');
    var track = bar.parentElement;
    bar.style.width = clamp(p, 0, 100) + '%';
    track.classList.toggle('warn', rev >= 4200000 && rev <= 5000000);
    track.classList.toggle('danger', rev > 5000000);
    var text = '占 500 万上限 ' + p.toFixed(1) + '%';
    if (rev > 5000000) text += ' · 已超限，应登记一般纳税人';
    else if (rev >= 4500000) text += ' · 临近上限，建议滚动监控';
    else if (rev >= 4200000) text += ' · 请留意 500 万上限';
    $('ceilingText').textContent = text;
  }

  function updateHalvingUI() {
    var block = $('halvingBlock');
    if (!block) return;
    block.hidden = $('license').value !== 'individual';
    var halveOn = $('halveLevyModes') && $('halveLevyModes').checked;
    if ($('halvingHint')) {
      $('halvingHint').textContent = halveOn
        ? '当前口径：核定征收率、定期定额也已按减半计算，与查账、核定应税所得率同一口径。'
        : '当前口径：核定征收率、定期定额按“未含减半优惠”计算，对比表中已标注，横向比较时请注意口径差异。';
    }
  }

  function setSegmentActive(containerId, attr, value) {
    qa('#' + containerId + ' button').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute(attr) === value);
    });
  }

  function syncConditionalUI() {
    var license = $('license').value;
    var mode = $('collectionMode').value;
    if (license === 'company') { mode = 'audit'; $('collectionMode').value = 'audit'; }

    var group = GROUP_DEFS[$('industryGroup').value] ? $('industryGroup').value : 'network';
    setVal('industryGroup', group);
    var sub = validSubtype(group, $('subType').value) ? $('subType').value : defaultSubtype(group);
    if (group === 'offline') sub = 'offline';
    setVal('subType', sub);

    setSegmentActive('licenseSeg', 'data-value', license);
    qa('#modeSeg .mode-btn').forEach(function (btn) {
      if (btn.dataset.mode === 'fixedQuota') btn.hidden = license !== 'individual';
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    $('companyBlock').hidden = license !== 'company';
    $('businessBlock').hidden = license === 'company';
    $('fieldAssessedRate').hidden = !(license !== 'company' && mode === 'assessedRate');
    $('fieldDeemedLevy').hidden = !(license !== 'company' && mode === 'deemedLevy');
    $('fieldFixedQuota').hidden = !(license !== 'company' && mode === 'fixedQuota');
    $('ownerBlock').hidden = !(license !== 'company' && mode === 'audit');
    updateHalvingUI();
    if ($('wagesTag') && $('wagesHelp')) {
      if (license === 'company') {
        $('wagesTag').textContent = '含法人/股东工资';
        $('wagesTag').className = 'tag';
        $('wagesHelp').textContent = '公司法人、股东在公司任职取得的工资薪金，符合真实任职、工资表与个税代扣等条件时可税前扣除；股东分红不属于工资，不能作为成本。';
      } else {
        $('wagesTag').textContent = '不含老板';
        $('wagesTag').className = 'tag tag-plain';
        $('wagesHelp').textContent = '个体户业主本人的工资不能作为成本扣除，请只填员工工资。';
      }
    }
    if ($('sec-tax')) $('sec-tax').classList.toggle('is-company', license === 'company');
    if ($('modePanelNote')) {
      var extraNote = '成本假设当年全部卖出，未计存货、折旧、单位社保、残保金等；员工工资个税由员工承担。';
      if (license === 'company') {
        $('modePanelNote').textContent = '公司按企业所得税口径测算，增值税仍按小规模规则；符合小型微利条件按 5% 实际税负，应纳税所得额超 300 万元则全额按 25%。' + extraNote;
      } else if (mode === 'audit') {
        $('modePanelNote').textContent = '查账征收按真实利润计税，成本票与下方老板个人扣除均可计入，个体户减半优惠已自动计算。' + extraNote;
      } else {
        $('modePanelNote').textContent = '核定、定期定额由主管税务机关确定，不能自行选择；个体户减半是否适用已在各方式中按规则处理。' + extraNote;
      }
    }

    $('licenseHint').textContent = license === 'company'
      ? '公司交企业所得税；符合小型微利条件时实际税负 5%，超过 300 万元则全额按 25%。'
      : '个体户按“经营所得”交个税，不交企业所得税；年应纳税所得额不超过 200 万元的部分可减半。';

    renderIndustryControls();

    var hints = {
      ecommerce_pure: '进货、包装耗材等',
      ecommerce_omni: '进货、包装耗材、门店耗材等',
      entertainment: '直播设备、内容制作、分成等',
      dinein: '食材、酒水、耗材等',
      dinein_delivery: '食材、酒水、包装耗材等',
      offline: '进货、建材、耗材等'
    };
    $('purchaseHint').textContent = hints[sub] || hints.ecommerce_pure;
  }

  function renderIndustryControls() {
    var license = $('license').value;
    var group = GROUP_DEFS[$('industryGroup').value] ? $('industryGroup').value : 'network';
    var def = GROUP_DEFS[group];
    var sub = validSubtype(group, $('subType').value) ? $('subType').value : defaultSubtype(group);
    if (group === 'offline') sub = 'offline';
    setVal('subType', sub);

    qa('#industrySeg button').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.group === group);
    });

    if (def.subgroups.length) {
      $('subTypeBlock').hidden = false;
      $('subTypeSeg').innerHTML = def.subgroups.map(function (sg) {
        return '<div class="subgroup"><span class="subgroup-label">' + sg.label + '</span><div class="subgroup-options">' + sg.options.map(function (o) {
          return '<button type="button" class="sub-btn' + (o.value === sub ? ' active' : '') + '" data-subtype="' + o.value + '">' + o.label + '</button>';
        }).join('') + '</div></div>';
      }).join('');
    } else {
      $('subTypeBlock').hidden = true;
      $('subTypeSeg').innerHTML = '';
    }

    var pdef = platformDef(group, sub);
    ui.platforms = normalizePlatforms(ui.platforms, group, sub);
    if (pdef) {
      $('platformBlock').hidden = false;
      $('platformLabel').innerHTML = esc(pdef.title) + ' <span class="label-hint">选填 · 可多选</span>';
      $('platformChips').innerHTML = pdef.list.map(function (p) {
        return '<button type="button" class="chip platform-chip' + (ui.platforms.indexOf(p) >= 0 ? ' active' : '') + '" data-platform="' + esc(p) + '">' + esc(p) + '</button>';
      }).join('');
      $('platformHint').textContent = pdef.hint;
    } else {
      $('platformBlock').hidden = true;
      $('platformChips').innerHTML = '';
      $('platformHint').textContent = '';
    }

    $('industryHint').textContent = INDUSTRY_HINTS[sub] || '';
  }

  /* ---------- 交互 ---------- */
  function onFormInput(e) {
    var t = e.target;
    if (!t || !t.id) return;
    var invalidNow = findInvalidFields();
    if (!invalidNow.length) {
      if (t.id === 'revenue') {
        var st = fieldStatus('revenue');
        if (st.valid) {
          lastRevenue = st.used;
          scalePeriods(st.used);
          noteQuarterAutoChange();
        }
      } else if (/^q[1-4]$/.test(t.id)) {
        if (allQuartersValid()) {
          setQuarterInputs(getQuarterValues());
          var qTotal = round2(sum(getQuarterValues()));
          setVal('revenue', inputNum(qTotal));
          lastRevenue = qTotal;
        }
        rememberPeriodRatios();
      } else if (isMonthField(t.id)) {
        if (MONTH_IDS.every(function (id) { return fieldStatus(id).valid; })) {
          setMonthInputs(getMonthValues());
          var mTotal = round2(sum(getMonthValues()));
          setVal('revenue', inputNum(mTotal));
          lastRevenue = mTotal;
        }
        rememberPeriodRatios();
      } else if (t.id === 'specialRange') {
        setVal('specialRate', clampPct(t.value));
      } else if (t.id === 'specialRate') {
        // 不再静默改写用户输入：保留原值，只同步滑块并在字段下方提示“实际按 X% 计算”
        setVal('specialRange', clampPct(effNum('specialRate')));
      }
      updateSpecialOutput();
      updateQuarterTotal();
      updateMeter();
      updateWanHints();
    }
    refresh();
  }

  function applyDistribution(type) {
    var rev = Math.max(0, effNum('revenue'));
    var quarterPresets = {
      even: [0.25, 0.25, 0.25, 0.25],
      ecommerce: [0.22, 0.28, 0.22, 0.28],
      catering: [0.28, 0.24, 0.25, 0.23],
      building: [0.20, 0.27, 0.30, 0.23]
    };
    var monthPresets = {
      even: [1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12, 1 / 12],
      ecommerce: [0.06, 0.05, 0.06, 0.06, 0.07, 0.14, 0.06, 0.05, 0.07, 0.10, 0.21, 0.07],
      catering: [0.10, 0.09, 0.07, 0.08, 0.09, 0.07, 0.07, 0.07, 0.08, 0.11, 0.08, 0.09],
      building: [0.05, 0.06, 0.10, 0.12, 0.11, 0.09, 0.07, 0.07, 0.10, 0.11, 0.07, 0.05]
    };
    if (filingMode() === 'month') {
      var mp = monthPresets[type] || monthPresets.even;
      var ms = mp.map(function (p) { return Math.round(rev * p * 100) / 100; });
      ms[11] = Math.max(0, round2(rev - sum(ms.slice(0, 11))));
      setMonthInputs(ms);
    } else {
      var ps = quarterPresets[type] || quarterPresets.even;
      var qs = ps.map(function (p) { return Math.round(rev * p * 100) / 100; });
      qs[3] = Math.max(0, round2(rev - qs[0] - qs[1] - qs[2]));
      setQuarterInputs(qs);
    }
    lastRevenue = rev;
    rememberPeriodRatios();
    updateQuarterTotal();
    updateWanHints();
    refresh();
  }

  function loadDefault() {
    ui.extraCost = 100000;
    ui.targetTaxable = '';
    ui.platforms = DEFAULT_STATE.platforms.slice();
    if ($('targetTaxable')) $('targetTaxable').value = '';
    fillForm(DEFAULT_STATE);
    syncConditionalUI();
    updateSpecialOutput();
    updateQuarterTotal();
    updateMeter();
    updateWanHints();
    updateCaliberUI();
    refresh();
  }

  /* ---------- A3：轻量口径弹层 ---------- */
  function positionCaliberPopover() {
    var pop = $('caliberPopover');
    var btn = $('caliberTrigger');
    if (!pop || pop.hidden || !btn) return;
    pop.style.left = '0px';
    pop.style.top = '0px';
    var r = btn.getBoundingClientRect();
    var pw = pop.offsetWidth || 318;
    var ph = pop.offsetHeight || 260;
    var left = r.right - pw;
    if (left < 12) left = r.left;
    left = Math.max(10, Math.min(left, window.innerWidth - pw - 10));
    var top = r.bottom + 8;
    if (top + ph > window.innerHeight - 10 && r.top - ph - 8 > 10) top = r.top - ph - 8;
    pop.style.left = left + 'px';
    pop.style.top = Math.max(8, top) + 'px';
  }

  function closeCaliber() {
    var pop = $('caliberPopover');
    if (pop) pop.hidden = true;
    if ($('caliberTrigger')) $('caliberTrigger').setAttribute('aria-expanded', 'false');
  }

  function setupCaliber() {
    var pop = $('caliberPopover');
    var btn = $('caliberTrigger');
    if (!pop || !btn) return;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (pop.hidden) {
        updateCaliberUI();
        pop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        positionCaliberPopover();
      } else {
        closeCaliber();
      }
    });
    pop.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (!pop.hidden) closeCaliber(); });
    $('caliberClose').addEventListener('click', closeCaliber);
    $('caliberDone').addEventListener('click', closeCaliber);
    $('caliberReset').addEventListener('click', function () {
      setVal('cityRateSelect', String(DEFAULT_CITY_RATE));
      setVal('filingSelect', DEFAULT_FILING);
      updateCaliberUI();
      refresh();
      positionCaliberPopover();
    });
    $('cityRateSelect').addEventListener('change', function () { updateCaliberUI(); refresh(); });
    $('filingSelect').addEventListener('change', function () { updateCaliberUI(); refresh(); });
    window.addEventListener('resize', positionCaliberPopover);
    window.addEventListener('scroll', function () { if (!pop.hidden) positionCaliberPopover(); }, true);
  }

  /* ---------- 左侧板块直达导航（滚动位置同步高亮，兼容桌面面板内滚动与手机端 04 位置变化） ---------- */
  var FORM_SECTION_IDS = ['sec-business', 'sec-revenue', 'sec-cost'];
  var RESULT_NAV_IDS = ['summaryCard', 'sec-tax', 'billCard', 'adviceCard', 'filingCard', 'policyCard'];

  function syncTopNav(chosen) {
    var map = {
      'sec-business': '#calculator', 'sec-revenue': '#calculator', 'sec-cost': '#calculator',
      'sec-tax': '#results', 'summaryCard': '#results', 'billCard': '#results', 'adviceCard': '#results',
      'filingCard': '#filingCard', 'policyCard': '#policyCard'
    };
    var target = map[chosen] || '#calculator';
    qa('#taxCalcTopnav a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === target); });
  }

  function setActiveRail(id) {
    var rail = $('sectionRail');
    if (!rail) return;
    var activeLink = null;
    qa('.rail-link', rail).forEach(function (link) {
      var on = link.getAttribute('data-section') === id;
      link.classList.toggle('active', on);
      if (on) { link.setAttribute('aria-current', 'true'); activeLink = link; }
      else link.removeAttribute('aria-current');
    });
    if (activeLink && window.innerWidth <= 1060) {
      var targetLeft = activeLink.offsetLeft - rail.clientWidth / 2 + activeLink.offsetWidth / 2;
      rail.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
    syncTopNav(id);
  }

  var railLock = null;
  function jumpToSection(id) {
    var el = $(id);
    if (!el) return;
    if (id === 'policyCard') $('policyCard').open = true;
    setActiveRail(id);
    railLock = { id: id, until: Date.now() + 900 };
    var mobile = window.innerWidth <= 1060;
    // 页面只保留一条滚动轴：桌面端也直接滚动窗口
    var top = window.scrollY + el.getBoundingClientRect().top - (mobile ? 112 : 72);
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    el.classList.remove('jump-flash');
    void el.offsetWidth;
    el.classList.add('jump-flash');
    setTimeout(function () { el.classList.remove('jump-flash'); }, 1500);
  }

  function computeActiveSection() {
    var mobile = window.innerWidth <= 1060;
    var line = mobile ? 175 : 160;
    var docHeight = document.documentElement.scrollHeight;
    var atBottom = window.innerHeight + window.scrollY >= docHeight - 12;

    if (!mobile) {
      // 左侧表单区：某个表单板块正好跨过视口上部基准线时高亮它；滚出表单后再交给结果区
      for (var fi = FORM_SECTION_IDS.length - 1; fi >= 0; fi--) {
        var fEl = $(FORM_SECTION_IDS[fi]);
        var fRect = fEl.getBoundingClientRect();
        if (fRect.top <= line && fRect.bottom > line) return FORM_SECTION_IDS[fi];
      }
      var resIds = RESULT_NAV_IDS.slice().sort(function (a, b) {
        return $(a).compareDocumentPosition($(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      if (atBottom) return resIds[resIds.length - 1];
      var resChosen = resIds[0];
      resIds.forEach(function (id) {
        if ($(id).getBoundingClientRect().top <= line) resChosen = id;
      });
      return resChosen;
    }

    var allIds = FORM_SECTION_IDS.concat(['sec-tax']).concat(['summaryCard', 'billCard', 'adviceCard', 'filingCard', 'policyCard']);
    allIds = allIds.sort(function (a, b) {
      return $(a).compareDocumentPosition($(b)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    if (atBottom) return allIds[allIds.length - 1];
    var chosen = allIds[0];
    allIds.forEach(function (id) {
      if ($(id).getBoundingClientRect().top <= line) chosen = id;
    });
    return chosen;
  }

  function setupSectionRail() {
    var rail = $('sectionRail');
    if (!rail) return;
    qa('.rail-link', rail).forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        jumpToSection(link.getAttribute('data-section'));
      });
    });
    var ticking = false;
    function onScroll() {
      if (document.body.getAttribute('data-active-module') && document.body.getAttribute('data-active-module') !== 'tax-calc') return;
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        ticking = false;
        if (document.body.getAttribute('data-active-module') && document.body.getAttribute('data-active-module') !== 'tax-calc') return;
        if (railLock && Date.now() < railLock.until) return;
        var chosen = computeActiveSection();
        var currentActive = rail.querySelector('.rail-link.active');
        if (!currentActive || currentActive.getAttribute('data-section') !== chosen) setActiveRail(chosen);
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    document.querySelector('.input-panel').addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
  }

  function setupSegments() {
    $('licenseSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-value]');
      if (!btn) return;
      var lic = btn.dataset.value;
      setVal('license', lic);
      if (lic === 'company') setVal('collectionMode', 'audit');
      syncConditionalUI();
      refresh();
    });
    $('industrySeg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-group]');
      if (!btn || btn.hidden) return;
      var group = btn.dataset.group;
      if (group !== $('industryGroup').value) {
        setVal('industryGroup', group);
        setVal('subType', defaultSubtype(group));
        ui.platforms = [];
      }
      syncConditionalUI();
      refresh();
    });
    $('subTypeSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-subtype]');
      if (!btn) return;
      var sub = btn.dataset.subtype;
      if (sub === $('subType').value) return;
      setVal('subType', sub);
      var pdef = platformDef($('industryGroup').value, sub);
      ui.platforms = pdef ? ui.platforms.filter(function (p) { return pdef.list.indexOf(p) >= 0; }) : [];
      syncConditionalUI();
      refresh();
    });
    $('platformChips').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-platform]');
      if (!btn) return;
      var p = btn.dataset.platform;
      var idx = ui.platforms.indexOf(p);
      if (idx >= 0) ui.platforms.splice(idx, 1);
      else ui.platforms.push(p);
      btn.classList.toggle('active', idx < 0);
      refresh();
    });
    $('modeSeg').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-mode]');
      if (!btn || btn.hidden) return;
      setVal('collectionMode', btn.dataset.mode);
      syncConditionalUI();
      refresh();
    });
  }

  function setupPlanner() {
    var range = $('extraCostRange');
    var input = $('extraCostInput');
    range.addEventListener('input', function () {
      ui.extraCost = Math.max(0, toNum(range.value, 0));
      input.value = inputNum(ui.extraCost);
      refresh();
    });
    input.addEventListener('input', function () {
      ui.extraCost = Math.max(0, toNum(input.value, 0));
      var max = Math.max(100000, toNum(range.max, 300000));
      if (document.activeElement !== range) range.value = Math.min(ui.extraCost, max);
      refresh();
    });
    input.addEventListener('blur', function () {
      if (input.value === '' || toNum(input.value, 0) < 0) {
        ui.extraCost = 0;
        input.value = '0';
        refresh();
      }
    });
    qa('.extra-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var val = Math.max(0, toNum(btn.dataset.extra, 0));
        ui.extraCost = val;
        input.value = inputNum(val);
        range.value = Math.min(val, Math.max(100000, toNum(range.max, 300000)));
        refresh();
      });
    });
    $('targetTaxable').addEventListener('input', function () {
      ui.targetTaxable = $('targetTaxable').value;
      refresh();
    });
    $('targetChips').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-target]');
      if (!btn) return;
      ui.targetTaxable = btn.dataset.target;
      $('targetTaxable').value = btn.dataset.target;
      refresh();
    });
  }

  /* ---------- 结果文案辅助 ---------- */
  function statusVisual(q) {
    if (q.filing === 'month' && q.monthStatuses) {
      if (q.monthStatuses.indexOf('full') >= 0) return 'full';
      if (q.monthStatuses.indexOf('special') >= 0) return 'special';
      return 'exempt';
    }
    return q.status;
  }

  function quarterStatusText(q) {
    if (q.filing === 'month' && q.monthStatuses) {
      var f = q.monthStatuses.filter(function (s) { return s === 'full'; }).length;
      var s = q.monthStatuses.filter(function (x) { return x === 'special'; }).length;
      var e = q.monthStatuses.filter(function (x) { return x === 'exempt'; }).length;
      if (f === 3) return '3 个月均全额计税';
      if (s === 3) return '只有专票部分缴税';
      if (e === 3) return '3 个月均未达起征点';
      var parts = [];
      if (f) parts.push('全额 ' + f + ' 个月');
      if (s) parts.push('专票 ' + s + ' 个月');
      if (e) parts.push('免税 ' + e + ' 个月');
      return '按月看：' + parts.join(' / ');
    }
    return q.status === 'exempt' ? '未达起征点，免征' : q.status === 'special' ? '只有专票部分缴税' : '达到起征点，全额计税';
  }

  function monthStatusText(status) {
    return status === 'exempt' ? '未达起征点，免征' : status === 'special' ? '只有专票部分缴税' : '达到起征点，全额计税';
  }

  function vatStatusSummary(res) {
    if (res.vat.filing === 'month' && Array.isArray(res.vat.monthUnits) && res.vat.monthUnits.length === 12) {
      return res.vat.monthUnits.map(function (u, i) {
        return (i + 1) + ' 月 ' + monthStatusText(u.status);
      }).join('；');
    }
    return res.vat.quarters.map(function (q) {
      return q.key + ' ' + quarterStatusText(q);
    }).join('；');
  }

  function incomeTaxNote(res) {
    var inc = res.income;
    var s = res.inputs;
    if (inc.type === 'cit') {
      if (inc.taxableIncome <= 0) return '应纳税所得额为 0';
      if (inc.smallApplied) return '小型微利，实际税负 5%';
      return '企业所得税 25%' + (inc.cliff ? '（已超 300 万）' : '');
    }
    if (inc.collectionMode === 'audit') {
      if (inc.taxableIncome <= 0) return '查账征收，无应纳税所得额';
      return '查账征收' + (inc.reduction > 0 ? '，已算个体户减半' : '');
    }
    if (inc.collectionMode === 'assessedRate') return '收入 × ' + pct(s.assessedRate * 100, 1) + (inc.reduction > 0 ? '，已减半' : '');
    if (inc.collectionMode === 'deemedLevy') {
      return '按核定征收率 ' + pct(s.deemedLevyRate * 100, 2)
        + (inc.selected && inc.selected.halvingEligible ? (inc.selected.halvingApplied ? '，已含减半' : '，未含减半优惠') : '');
    }
    return '定期定额，每月 ' + cny(s.fixedMonthlyIIT, 0)
      + (inc.selected && inc.selected.halvingEligible ? (inc.selected.halvingApplied ? '，已含减半' : '，未含减半优惠') : '');
  }

  /* ---------- 一句话看懂 ---------- */
  function buildPlainSummary(state, res) {
    var s = res.inputs;
    var v = res.vat;
    var inc = res.income;
    var vatText;

    if (v.vatTotal <= 0.004) {
      vatText = '增值税：各期都没到起征点，也没有开专票，全年增值税为 0';
    } else if (s.filing === 'month') {
      var fullM = 0, specialM = 0;
      v.quarters.forEach(function (q) {
        (q.months || []).forEach(function (m) {
          if (m.status === 'full') fullM += 1;
          else if (m.status === 'special') specialM += 1;
        });
      });
      if (fullM > 0) {
        vatText = '增值税：按月看，有 ' + fullM + ' 个月到了起征点，这些月份全额计税' + (specialM > 0 ? '，其他月份只有专票部分缴税' : '') + '，全年约 ' + cny(v.vatTotal);
      } else {
        vatText = '增值税：各月都没到起征点，普票部分免税，只有专票部分缴了约 ' + cny(v.vatTotal);
      }
    } else {
      var fullQs = v.quarters.filter(function (q) { return statusVisual(q) === 'full'; });
      if (fullQs.length) {
        var fullText = fullQs.map(function (q) { return q.key.replace('Q', ''); }).join('、');
        vatText = '增值税：第 ' + fullText + ' 季度到了 30 万元起征点，' + (fullQs.length > 1 ? '这些季度全额计税' : '该季度全额计税') + (res.flags.hasSpecialOnly ? '；其余季度没到起征点，只有专票部分缴税' : '') + '，全年约 ' + cny(v.vatTotal);
      } else {
        vatText = '增值税：各季度都没到 30 万元起征点，普票部分免税，只有专票部分缴了约 ' + cny(v.vatTotal);
      }
    }

    var incomeText;
    if (inc.type === 'cit') {
      if (inc.taxableIncome <= 0) incomeText = '公司今年测算没有应纳税所得额，企业所得税为 0';
      else if (inc.smallApplied) incomeText = '公司符合小型微利条件，企业所得税按 5% 实际税负，约 ' + cny(inc.incomeTax);
      else if (inc.cliff) incomeText = '公司利润超过 300 万元，不再适用小型微利 5%，全额按 25% 计税，约 ' + cny(inc.incomeTax);
      else incomeText = '公司不适用小型微利优惠，企业所得税按 25% 计算，约 ' + cny(inc.incomeTax);
    } else if (s.collectionMode === 'audit') {
      incomeText = '个体户按经营所得交个税，查账征收下约 ' + cny(inc.incomeTax) + (inc.reduction > 0 ? '，已经算上个体户减半' : '');
    } else if (s.collectionMode === 'assessedRate') {
      incomeText = '按核定应税所得率 ' + pct(s.assessedRate * 100, 1) + ' 算出应纳税所得额，再按 5%–35% 累进，个税约 ' + cny(inc.incomeTax) + (inc.reduction > 0 ? '（已算个体户减半）' : '');
    } else if (s.collectionMode === 'deemedLevy') {
      incomeText = '按核定征收率 ' + pct(s.deemedLevyRate * 100, 2) + ' × 计税收入 ' + cny(inc.revenueForTax) + ' = 减半前 ' + cny(inc.baseTax)
        + (inc.reduction > 0 ? '；个体户减半 −' + cny(inc.reduction) + '，实缴约 ' + cny(inc.incomeTax)
          : (s.license === 'individual' ? '；减半开关已关闭，实缴约 ' + cny(inc.incomeTax) : ''));
    } else {
      incomeText = '按定期定额估算，每月核定个税 ' + cny(s.fixedMonthlyIIT, 0) + ' × 12 = ' + cny(inc.baseTax)
        + (inc.reduction > 0 ? '；个体户减半 −' + cny(inc.reduction) + '，全年约 ' + cny(inc.incomeTax)
          : (s.license === 'individual' ? '；减半开关已关闭，全年约 ' + cny(inc.incomeTax) : ''));
    }

    return vatText + '。' + incomeText + '。';
  }

  /* ---------- 示例数据判定（默认参数完全一致时在结果区标注） ---------- */
  function isSampleState(state) {
    if (!state) return false;
    var d = DEFAULT_STATE;
    var numKeys = ['revenue', 'purchase', 'opex', 'advertising', 'entertainment', 'wages', 'nonInvoice', 'priorLoss',
      'assessedRate', 'deemedLevyRate', 'fixedMonthlySales', 'fixedMonthlyIIT', 'ownerSocial', 'ownerSpecial', 'specialRate', 'cityRate'];
    for (var i = 0; i < numKeys.length; i++) {
      if (Math.abs(toNum(state[numKeys[i]], 0) - toNum(d[numKeys[i]], 0)) > 0.000001) return false;
    }
    var strKeys = ['license', 'industryGroup', 'subType', 'collectionMode', 'filing'];
    for (var j = 0; j < strKeys.length; j++) {
      if (state[strKeys[j]] !== d[strKeys[j]]) return false;
    }
    if (state.smallLowProfit !== d.smallLowProfit || state.ownerNoOtherIncome !== d.ownerNoOtherIncome) return false;
    if ((state.halveLevyModes !== false) !== (d.halveLevyModes !== false)) return false;
    var qa2 = (state.quarters || []).map(function (q) { return round2(toNum(q, 0)); });
    if (qa2.length !== 4 || qa2.some(function (q, k) { return Math.abs(q - d.quarters[k]) > 0.005; })) return false;
    // 平台选择不改变任何税额，不再用它决定“示例数据”标签
    return true;
  }

  function isDefaultCosts(state) {
    if (!state) return false;
    var d = DEFAULT_STATE;
    var keys = ['purchase', 'opex', 'advertising', 'entertainment', 'wages', 'nonInvoice', 'priorLoss', 'assessedRate', 'deemedLevyRate', 'fixedMonthlySales', 'fixedMonthlyIIT', 'ownerSocial', 'ownerSpecial', 'specialRate'];
    for (var i = 0; i < keys.length; i++) {
      if (Math.abs(toNum(state[keys[i]], 0) - toNum(d[keys[i]], 0)) > 0.000001) return false;
    }
    return true;
  }

  /* ---------- 渲染：总览 ---------- */
  function renderSummary(state, res) {
    var t = res.totals;
    var s = res.inputs;
    var whole = Math.floor(t.totalTax + 1e-9);
    var cents = Math.round((t.totalTax - whole) * 100);
    if (cents === 100) { whole += 1; cents = 0; }

    var mix = [
      { label: '增值税', value: t.vat, color: '#1d1d1f' },
      { label: '附加税费', value: t.surcharge, color: '#6e6e73' },
      { label: '印花税', value: t.stamp, color: '#b0b0b5' },
      { label: '所得税', value: t.incomeTax, color: '#0071e3' }
    ];
    var mixTotal = t.totalTax;
    var segs = mix.map(function (m) {
      if (mixTotal <= 0 || m.value <= 0) return '';
      return '<span class="tax-mix-seg" style="width:' + ((m.value / mixTotal) * 100).toFixed(2) + '%;background:' + m.color + '"></span>';
    }).join('');
    var legend = mix.map(function (m) {
      return '<span><i style="background:' + m.color + '"></i>' + m.label + ' <b>' + cny(m.value) + '</b></span>';
    }).join('');

    var stats = [
      { label: '税后经营结余', value: smartCny(t.surplus), note: '按所填支出和税费估算' },
      { label: incLabel(res), value: smartCny(t.incomeTax), note: incomeTaxNote(res) },
      { label: '计税收入（不含增值税）', value: smartCny(res.income.revenueForTax), note: '算所得税用：含税营业额 − 实缴增值税 ' + cny(t.vat, 0) }
    ].map(function (st) {
      return '<div><span>' + st.label + '</span><strong title="' + esc(st.value) + '">' + st.value + '</strong><small>' + esc(st.note) + '</small></div>';
    }).join('');

    var sample = isSampleState(state);
    var costsDefault = !sample && isDefaultCosts(state);
    var overBanner = res.flags.overCeiling
      ? '<div class="over-ceiling-banner" role="alert"><strong>年应征增值税销售额已超过 500 万元：</strong>当前不含税销售额约 ' + cny(res.vat.vatExclTotal, 0) + '（含税营业额 ' + cny(t.revenueIncl, 0) + '），已不符合小规模纳税人标准；以下金额仅按小规模口径估算，<b>不能直接用于申报</b>，请办理一般纳税人登记后按一般计税申报。</div>'
      : '';
    $('summaryCard').innerHTML =
      '<div class="card summary-card">' +
        overBanner +
        '<div class="summary-head">' +
          '<div>' +
            '<p class="eyebrow">全年税费合计（估算）' + (sample ? ' <span class="sample-badge">示例数据</span>' : '') + '</p>' +
            '<div class="summary-amount"><span class="cny">¥</span>' + fmtMoney(whole, 0) + '<span class="cents">.' + String(cents).padStart(2, '0') + '</span></div>' +
            '<p class="summary-sub">平均每月约 ' + cny(t.monthlyTax) + ' · 综合税负率 ' + pct(t.burdenRate) + ' · ' + industryShortLabel(state) + '</p>' +
            (sample ? '<p class="sample-note">以上为默认示例参数的结果，填入你自己的经营数据后本标签自动消失。</p>'
              : (costsDefault ? '<p class="sample-note">成本费用仍是示例默认值（采购 38 万、日常费用 11 万等），记得按你的实际数据修改。</p>' : '')) +
          '</div>' +
          '<div class="summary-pills"><span class="pill-soft">' + LICENSE_LABEL[s.license] + ' · ' + MODE_LABEL[s.collectionMode] + '</span>' +
            '<span class="summary-caliber">' + filingLabel(s.filing) + ' · 城建税' + cityLabel(s.cityRate) + ' ' + pct(s.cityRate * 100, 0) + (isDefaultCaliber(s.cityRate, s.filing) ? '（默认）' : '（已自定义）') + '</span></div>' +
        '</div>' +
        '<div class="summary-stats">' + stats + '</div>' +
        '<div class="tax-mix">' +
          '<div class="tax-mix-head"><span>税费构成</span><span>' + (mixTotal > 0 ? '合计 ' + cny(mixTotal) : '无需缴税') + '</span></div>' +
          '<div class="tax-mix-bar">' + segs + '</div>' +
          '<div class="tax-mix-legend">' + legend + '</div>' +
        '</div>' +
        '<p class="plain-summary">' + buildPlainSummary(state, res) + '</p>' +
      '</div>';
  }

  function incLabel(res) {
    return res.income.type === 'cit' ? '企业所得税' : '经营所得个税';
  }

  /* ---------- 渲染：注意事项 ---------- */
  function buildAlerts(state, res) {
    var list = [];
    var s = res.inputs;
    var t = res.totals;
    var inc = res.income;
    var v = res.vat;
    var add = function (tone, title, text) { list.push({ tone: tone, title: title, text: text }); };

    // “需要注意”只讲风险条件与触发后果；税额结果在总览，处理办法在合规提醒。
    if (res.flags.overCeiling) {
      add('danger', '年应征增值税销售额超过 500 万元，不再符合小规模纳税人标准',
        '当前不含税销售额约 ' + cny(res.vat.vatExclTotal, 0) + '（含税营业额 ' + cny(t.revenueIncl, 0) + '），已超过 500 万元。连续 12 个月应征增值税销售额超过 500 万元应登记一般纳税人；此处结果仍按小规模口径计算，不能直接用于申报。');
    } else if (res.flags.nearCeiling) {
      add('warn', res.flags.riskCeiling ? '接近 500 万上限，触发一般纳税人登记风险' : '进入 500 万上限关注区',
        '当前不含税销售额约 ' + cny(res.vat.vatExclTotal, 0) + '（含税营业额 ' + cny(t.revenueIncl, 0) + '），占 500 万上限 ' + pct(res.vat.vatExclTotal / 5000000 * 100, 1) + '。未开票收入、平台销售同样计入应征增值税销售额，且按连续 12 个月滚动计算。');
    }

    if (inc.type === 'cit' && s.smallLowProfit) {
      if (inc.cliff) {
        var excess = round2(inc.taxableIncome - 3000000);
        add('danger', '应纳税所得额超过 300 万元小型微利上限',
          '当前应纳税所得额 ' + cny(inc.taxableIncome, 0) + '，超出 ' + cny(excess, 0) + '；企业不再适用 5% 优惠，全部利润按 25% 计税（当前企业所得税 ' + cny(inc.incomeTax, 0) + '）。');
      } else if (inc.taxableIncome >= 2700000) {
        add('warn', '接近 300 万元小型微利临界点',
          '应纳税所得额距 300 万元上限只差 ' + cny(3000000 - inc.taxableIncome, 0) + '，一旦超过即全额改按 25% 计税。');
      }
    }

    if (inc.type === 'business' && s.license === 'individual' && inc.collectionMode === 'audit' && inc.taxableIncome > 2000000) {
      add('info', '经营所得超过 200 万元，超出部分不再减半',
        '个体户减半优惠只覆盖年应纳税所得额 200 万元以内部分；当前超出部分按适用税率计税，优惠力度边际递减。');
    }

    if (res.flags.entertainmentOver || res.flags.advertisingOver) {
      var bits = [];
      if (res.flags.entertainmentOver) bits.push('业务招待费有 ' + cny(inc.entertainmentDisallowed) + ' 超限不得税前扣除');
      if (res.flags.advertisingOver) bits.push('广告推广费有 ' + cny(inc.advertisingCarryforward) + ' 超出收入 15% 限额');
      add('warn', '触发费用税前扣除限额', bits.join('；') + '，汇算清缴时需做纳税调增。');
    }

    if (s.nonInvoice > 0) {
      var extraTax = 0;
      if (res.flags.canAuditAdvice) {
        var nextCost = E.taxWithExtraCost(state, s.nonInvoice);
        if (nextCost) extraTax = nextCost.saved;
      }
      add('warn', '无票支出 ' + cny(s.nonInvoice, 0) + ' 一般不得税前扣除',
        (extraTax > 0 ? '在查账口径下约多交所得税 ' + cny(extraTax, 0) + '。' : '') + '这部分钱真实花出，但不能用来冲减计税利润（每次 ≤500 元、对方为未办证自然人的小额零星支出，可凭写清姓名、身份证号、金额的收款凭证扣除）。');
    }

    if (t.surplus < 0) {
      add('warn', '税后经营结余为负',
        '当前测算结余 ' + cny(t.surplus, 0) + '。常见原因：采购含未售出存货、费用重复填写，或漏填了部分流水收入。');
    }

    var order = { danger: 0, warn: 1, info: 2, good: 3 };
    list.sort(function (a, b) { return order[a.tone] - order[b.tone]; });
    return list.slice(0, 6);
  }

  function renderAlerts(state, res) {
    var list = buildAlerts(state, res);
    var el = $('alerts');
    if (!list.length) { el.innerHTML = ''; return; }
    var item = function (a) {
      return '<div class="note-item"><span class="note-dot ' + a.tone + '"></span><div><strong>' + esc(a.title) + '</strong><p>' + a.text + '</p></div></div>';
    };
    var top = list.slice(0, 2);
    var rest = list.slice(2);
    el.innerHTML =
      '<div class="card notes-card">' +
        '<p class="eyebrow">需要注意</p>' +
        '<div class="note-list">' + top.map(item).join('') + '</div>' +
        (rest.length ? '<details class="more-notes"><summary>还有 ' + rest.length + ' 条提示</summary><div class="note-list">' + rest.map(item).join('') + '</div></details>' : '') +
      '</div>';
  }

  /* ---------- 起征点临界悬崖预警（结果区长期可见，不折叠） ---------- */
  function buildCliffItems(state, res) {
    var items = [];
    var v = res.vat, s = res.inputs;
    var rate = v.rate;
    var units = [];
    v.quarters.forEach(function (q) {
      if (q.filing === 'month' && q.months) q.months.forEach(function (m) { units.push(m); });
      else units.push(q);
    });
    units.forEach(function (u) {
      var threshold = u.threshold;
      var band = Math.max(10000, round2(threshold * 0.1));
      var excl = round2(u.vatExclTotal);
      var gap = round2(threshold - excl);
      if (gap === 0 && u.status !== 'full') gap = 0;
      var currentTax = round2(u.vat + u.surcharge);
      var fullVat = round2(excl * rate);
      var eduExempt = excl <= threshold;
      var fullSurcharge = round2(fullVat * s.cityRate * 0.5
        + (eduExempt ? 0 : round2(fullVat * 0.03 * 0.5) + round2(fullVat * 0.02 * 0.5)));
      var fullTax = round2(fullVat + fullSurcharge);
      // “假如未达起征点”的对照情形：仅专票部分缴增值税，教育附加免征
      var specialExcl = round2(u.specialExcl === undefined ? 0 : u.specialExcl);
      var exemptVat = round2(specialExcl * rate);
      var exemptTax = round2(exemptVat + round2(exemptVat * s.cityRate * 0.5));
      var deltaBelow = round2(fullTax - currentTax);
      var deltaAbove = round2(fullTax - exemptTax);
      var periodWord = u.label.indexOf('月') >= 0 ? '本月' : '本季';
      if (gap === 0) {
        items.push({
          tone: 'info', label: u.label,
          text: periodWord + '不含税销售额 ' + cny(excl, 2) + ' 恰好等于起征点 ' + cny(threshold, 0) + '，已按全额计税；相比“未达起征点、仅专票部分缴税”的情形多交约 ' + cny(Math.max(0, deltaAbove), 2) + '（增值税 + 附加）。'
        });
      } else if (gap > 0 && gap <= band) {
        items.push({
          tone: 'warn', label: u.label,
          text: periodWord + '不含税销售额 ' + cny(excl, 2) + '，还差 ' + cny(gap, 2) + ' 达到 ' + cny(threshold, 0) + ' 起征点；达到后全额计税，预计多交约 ' + cny(Math.max(0, deltaBelow), 2) + '（增值税 + 附加）。'
        });
      } else if (gap < 0 && -gap <= band) {
        items.push({
          tone: 'info', label: u.label,
          text: periodWord + '不含税销售额 ' + cny(excl, 2) + '，刚超过起征点 ' + cny(-gap, 2) + '；已按全额计税，相比“未达起征点、仅专票部分缴税”的情形多交约 ' + cny(Math.max(0, deltaAbove), 2) + '（增值税 + 附加）。'
        });
      }
    });
    return items;
  }

  function renderCliffAlert(state, res) {
    var box = $('cliffAlert');
    if (!box) return;
    var items = buildCliffItems(state, res);
    if (!items.length) { box.innerHTML = ''; return; }
    box.innerHTML =
      '<div class="card cliff-card">' +
        '<p class="eyebrow">起征点临界预警</p>' +
        '<p class="cliff-sub">接近起征点时税负会从“免征”直接跳到“全额计税”，以下提示长期显示，便于提前安排。</p>' +
        items.slice(0, 4).map(function (it) {
          return '<div class="note-item"><span class="note-dot ' + it.tone + '"></span><div><strong>' + esc(it.label) + '</strong><p>' + esc(it.text) + '</p></div></div>';
        }).join('') +
      '</div>';
  }

  /* ---------- 渲染：税费账单 ---------- */
  function renderBill(res) {
    var s = res.inputs;
    var v = res.vat;
    var inc = res.income;
    var t = res.totals;
    var rows = [];

    var periodWord = s.filing === 'month' ? '月份' : '季度';
    var periodNote = s.filing === 'month' ? '按 12 个月逐月判定，每月起征点 10 万元' : '按 4 个季度判定，每季起征点 30 万元';
    rows.push({ name: '增值税', amount: v.vatTotal, note: '起征点判定销售额 ' + cny(v.vatExclTotal) + '（含税收入 ÷ 1.01 换算的不含税口径，用于判定是否达起征点；与总览“计税收入”口径不同，后者 = 含税营业额 − 实缴增值税）；' + periodNote + '；' + vatStatusSummary(res) + '；征收率 1%。增值税按“未达到”判断（低于起征点免征、达到即全额计税），教育费附加按“不超过”判断（等于起征点仍免征），所以恰好等于起征点时会出现增值税照征、教育附加免征。' });
    rows.push({ name: '城市维护建设税', amount: v.cityTotal, note: '增值税 ' + cny(v.vatTotal) + ' × ' + pct(s.cityRate * 100, 0) + ' × 50%（六税两费减半）' });
    rows.push({
      name: '教育费附加',
      amount: v.eduTotal,
      note: v.eduTotal <= 0.004
        ? (v.vatTotal <= 0.004 ? '没有增值税，教育费附加为 0' : '没有超过起征点的' + periodWord + '，免征（财税〔2016〕12号）')
        : '实际缴纳的增值税 × 3% × 50%；没有超过起征点的' + periodWord + '免征'
    });
    rows.push({
      name: '地方教育附加',
      amount: v.localEduTotal,
      note: v.localEduTotal <= 0.004
        ? (v.vatTotal <= 0.004 ? '没有增值税，地方教育附加为 0' : '没有超过起征点的' + periodWord + '，免征（财税〔2016〕12号）')
        : '实际缴纳的增值税 × 2% × 50%；没有超过起征点的' + periodWord + '免征'
    });
    var stampLabel;
    if (s.industry === 'catering') stampLabel = '餐饮服务收入不交印花税，只按采购合同估算：';
    else if (s.industry === 'entertainment') stampLabel = '娱乐网络服务收入不交买卖合同印花税，只按采购合同估算：';
    else if (s.industry === 'offline') stampLabel = '按采购和销售合同估算（如属生活服务，请按实际税目调整）：';
    else stampLabel = '按采购和销售合同估算：';
    rows.push({ name: '印花税（估算）', amount: res.stamp.amount, note: stampLabel + cny(res.stamp.base) + ' × 0.3‰ × 50%。销售合同基数用不含税收入（增值税是价外税，从含税销售额中剔除实缴增值税）；采购合同按含税采购价估算（简化口径，未拆分进项税额）。实际以合同金额和税目认定为准。' });

    var incomeName = inc.type === 'cit' ? '企业所得税' : '经营所得个人所得税';
    var incomeNote;
    if (inc.type === 'cit') {
      if (inc.taxableIncome <= 0) incomeNote = '应纳税所得额为 0，企业所得税为 0';
      else if (inc.smallApplied) incomeNote = '应纳税所得额 ' + cny(inc.taxableIncome) + ' × 25% × 20%（小型微利，实际税负 5%）';
      else incomeNote = '应纳税所得额 ' + cny(inc.taxableIncome) + ' × 25%' + (inc.cliff ? '；超过 300 万元，不再适用小型微利' : '');
    } else if (inc.collectionMode === 'audit') {
      incomeNote = '应纳税所得额 ' + cny(inc.taxableIncome) + '；按 5%–35% 累进，应纳税额 ' + cny(inc.baseTax)
        + (inc.reduction > 0 ? '；个体户减半减免 ' + cny(inc.reduction) : '');
    } else if (inc.collectionMode === 'assessedRate') {
      incomeNote = '计税收入 × 应税所得率 ' + pct(s.assessedRate * 100, 1) + ' = 应纳税所得额 ' + cny(inc.taxableIncome) + '；再按 5%–35% 累进'
        + (inc.reduction > 0 ? '，个体户减半减免 ' + cny(inc.reduction) : '');
    } else if (inc.collectionMode === 'deemedLevy') {
      var levyHalving = inc.selected && inc.selected.halvingEligible
        ? (inc.selected.halvingApplied ? '；已按税额减半 ' + cny(inc.selected.reduction) : '；未含减半优惠（开关已关闭）')
        : '';
      incomeNote = '计税收入 ' + cny(inc.revenueForTax) + ' × 核定征收率 ' + pct(s.deemedLevyRate * 100, 2) + ' = ' + cny(inc.selected ? inc.selected.baseTax : inc.incomeTax, 2) + levyHalving;
    } else {
      var quotaHalving = inc.selected && inc.selected.halvingEligible
        ? (inc.selected.halvingApplied ? '；已按税额减半 ' + cny(inc.selected.reduction) : '；未含减半优惠（开关已关闭）')
        : '';
      incomeNote = '每月核定个税 ' + cny(s.fixedMonthlyIIT) + ' × 12 个月 = ' + cny(inc.selected ? inc.selected.baseTax : inc.incomeTax, 2) + quotaHalving + '；实际销售超过核定额时要据实申报';
    }
    rows.push({ name: incomeName, amount: inc.incomeTax, note: incomeNote });

    var rowsHtml = rows.map(function (r) {
      return '<div class="bill-row"><div class="bill-line"><span class="bill-name">' + esc(r.name) + '</span><span class="bill-amount">' + cny(r.amount) + '</span></div><p class="bill-note">' + r.note + '</p></div>';
    }).join('');
    rowsHtml += '<div class="bill-row total"><div class="bill-line"><span class="bill-name">全年合计</span><span class="bill-amount">' + cny(t.totalTax) + '</span></div><p class="bill-note">不含员工工资个税（由员工承担、公司代扣代缴）</p></div>';

    var benefits = [];
    if (inc.reduction > 0) benefits.push('个体户减半 <b>' + cny(inc.reduction) + '</b>');
    if (inc.type === 'cit' && inc.smallApplied) benefits.push('小型微利优惠 <b>' + cny(round2(inc.taxableIncome * 0.20)) + '</b>');
    if (v.vatTotal <= 0.004) benefits.push('普票收入没到起征点，增值税 <b>¥0</b>');
    benefits.push('附加税和印花税已按“六税两费”减半');

    $('billCard').innerHTML =
      '<div class="card-head"><div><p class="eyebrow">税费明细</p><h3>税是怎么算出来的</h3><p class="card-sub">每一项都写明计算口径，方便和申报表核对。</p></div></div>' +
      '<div class="bill-list">' + rowsHtml + '</div>' +
      '<p class="bill-savings">已经享受：' + benefits.join(' · ') + '</p>' +
      '<p class="bill-foot">依据：《增值税法》、财政部 税务总局公告 2026 年第 10 号、2023 年第 12 号等；详细口径见页面底部“政策依据”。</p>';
  }

  /* ---------- 渲染：季度增值税 ---------- */
  function renderVatChart(res) {
    var v = res.vat;
    var s = res.inputs;
    if (v.filing === 'month' && Array.isArray(v.monthUnits) && v.monthUnits.length === 12) {
      var mUnits = v.monthUnits;
      var mThreshold = v.thresholdMonth;
      var mMaxVal = mUnits.reduce(function (m, u) { return Math.max(m, u.vatExclTotal); }, mThreshold * 1.15);
      var mMaxBar = Math.max(mMaxVal * 1.08, mThreshold * 1.15);
      var mThresholdPct = clamp((mThreshold / mMaxBar) * 100, 4, 92);
      var mCols = mUnits.map(function (u) {
        var visual = statusVisual(u);
        var h = clamp((u.vatExclTotal / mMaxBar) * 100, 1.5, 100);
        return '<div class="qcol"><div class="qbar st-' + visual + '" style="height:' + h.toFixed(2) + '%"><span class="qval">' + wanShort(u.vatExclTotal) + '</span></div></div>';
      }).join('');
      var mItems = mUnits.map(function (u) {
        var visual = statusVisual(u);
        var color = visual === 'exempt' ? '#d2d2d7' : visual === 'special' ? '#1d1d1f' : '#0071e3';
        return '<div class="qitem"><span class="qname"><i style="background:' + color + '"></i>' + (u.monthIndex + 1) + ' 月 · ' + esc(monthStatusText(u.status)) + '</span><b>增值税 ' + cny(u.vat) + '</b></div>';
      }).join('');
      $('vatChartCard').innerHTML =
        '<div class="card-head"><div><p class="eyebrow">增值税 · 按月视图</p><h3>按月看增值税起征点</h3><p class="card-sub">按每月 10 万元起征点逐月判断：当月不含税销售额没到 10 万元，普票收入免税；到了 10 万元，当月全额计税。</p></div></div>' +
        '<div class="qchart qchart-12">' +
          '<div class="qchart-plot">' +
            '<div class="qthreshold" style="bottom:' + mThresholdPct.toFixed(2) + '%"><span>10 万起征点</span></div>' + mCols +
          '</div>' +
          '<div class="qx-row qx-row-12">' + mUnits.map(function (u) { return '<span>' + (u.monthIndex + 1) + '月</span>'; }).join('') + '</div>' +
        '</div>' +
        '<div class="qlegend"><span><i style="background:#0071e3"></i>达到起征点，全额计税</span><span><i style="background:#1d1d1f"></i>只有专票部分缴税</span><span><i style="background:#d2d2d7"></i>未达起征点，免税</span></div>' +
        '<div class="qlist qlist-12">' + mItems + '</div>' +
        '<p class="qchart-note">按月申报时，全年增值税 = 12 个月各自算出的增值税之和；开了专票的部分当月不能免税。</p>';
      return;
    }
    var threshold = v.thresholdQuarter;
    var quarters = v.quarters;
    var maxVal = quarters.reduce(function (m, q) { return Math.max(m, q.vatExclTotal); }, threshold * 1.15);
    var maxBar = Math.max(maxVal * 1.08, threshold * 1.15);
    var thresholdPct = clamp((threshold / maxBar) * 100, 4, 92);

    var cols = quarters.map(function (q) {
      var visual = statusVisual(q);
      var h = clamp((q.vatExclTotal / maxBar) * 100, 1.5, 100);
      return '<div class="qcol"><div class="qbar st-' + visual + '" style="height:' + h.toFixed(2) + '%"><span class="qval">' + wanShort(q.vatExclTotal) + '</span></div></div>';
    }).join('');
    var items = quarters.map(function (q) {
      var visual = statusVisual(q);
      var color = visual === 'exempt' ? '#d2d2d7' : visual === 'special' ? '#1d1d1f' : '#0071e3';
      return '<div class="qitem"><span class="qname"><i style="background:' + color + '"></i>' + q.key + ' · ' + esc(quarterStatusText(q)) + '</span><b>增值税 ' + cny(q.vat) + '</b></div>';
    }).join('');

    $('vatChartCard').innerHTML =
      '<div class="card-head"><div><p class="eyebrow">增值税 · 期间视图</p><h3>按季度看增值税起征点</h3><p class="card-sub">按季申报：季度不含税销售额没到 30 万元，普票收入免税；到了 30 万元，整个季度全额计税。</p></div></div>' +
      '<div class="qchart">' +
        '<div class="qchart-plot">' +
          '<div class="qthreshold" style="bottom:' + thresholdPct.toFixed(2) + '%"><span>30 万起征点</span></div>' + cols +
        '</div>' +
        '<div class="qx-row"><span>第 1 季</span><span>第 2 季</span><span>第 3 季</span><span>第 4 季</span></div>' +
      '</div>' +
      '<div class="qlegend"><span><i style="background:#0071e3"></i>达到起征点，全额计税</span><span><i style="background:#1d1d1f"></i>只有专票部分缴税</span><span><i style="background:#d2d2d7"></i>未达起征点，免税</span></div>' +
      '<div class="qlist">' + items + '</div>' +
      '<p class="qchart-note">开了专票的部分不能免税，即使季度没到 30 万元也要按 1% 交增值税。</p>';
  }

  /* ---------- 渲染：省税推演 ---------- */
  function renderPlanner(state, res) {
    var can = res.flags.canAuditAdvice;
    var inc = res.income;
    var s = res.inputs;
    var mode = s.collectionMode;

    $('plannerBadge').textContent = can ? '查账征收 · 可试算' : (MODE_LABEL[mode] + ' · 不按成本票算');
    $('plannerControls').hidden = !can;
    $('plannerTitle').textContent = inc.type === 'cit'
      ? '税费方案 · 所得税测算与利润目标试算'
      : can ? '税费方案 · 成本票与所得税试算' : '税费方案 · 核定与定额口径测算';
    $('targetTaxable').placeholder = inc.type === 'cit' ? '例如 3000000（小型微利上限）' : '例如 2000000（减半上限）';

    var metrics = [];
    if (can) {
      var deductTotal = round2(inc.totalDeductible + inc.ownerDeductionUsed);
      metrics = [
        { label: '计税收入（不含增值税）', value: cny(inc.revenueForTax), note: '营业额 − 实缴增值税' },
        { label: inc.ownerDeductionUsed > 0 ? '可扣除合计（含老板扣除）' : '可扣除成本费用', value: cny(deductTotal), note: '有票成本 + 工资 + 限额内费用 + 税金' + (inc.ownerDeductionUsed > 0 ? ' + 6 万/其他扣除' : '') },
        { label: '应纳税所得额', value: cny(inc.taxableIncome), note: inc.taxableIncome > 0 ? inc.bracket : '已没有应纳税所得额' },
        { label: inc.type === 'cit' ? '企业所得税' : '经营所得个税', value: cny(inc.incomeTax), note: incomeTaxNote(res) }
      ];
    } else {
      metrics = [
        { label: '计税收入（不含增值税）', value: cny(inc.revenueForTax), note: '营业额 − 实缴增值税' },
        mode === 'fixedQuota'
          ? { label: '每月核定个税', value: cny(s.fixedMonthlyIIT, 0), note: '全年核定 ' + cny(s.fixedMonthlyIIT * 12, 0) }
          : mode === 'deemedLevy'
            ? { label: '核定征收率', value: pct(s.deemedLevyRate * 100, 2), note: '按计税收入 ' + cny(inc.revenueForTax, 0) + ' 计征' }
            : { label: '核定应纳税所得额', value: cny(inc.taxableIncome), note: '收入 × 应税所得率 ' + pct(s.assessedRate * 100, 1) },
        { label: '查账征收对照', value: cny(inc.audit.incomeTax), note: '查账应纳税所得额 ' + cny(inc.audit.taxableIncome) },
        { label: '当前所得税', value: cny(inc.incomeTax), note: incomeTaxNote(res) }
      ];
    }

    var extraHtml = '';
    if (can && (res.flags.entertainmentOver || res.flags.advertisingOver)) {
      var extraBits = [];
      if (res.flags.entertainmentOver) extraBits.push('业务招待费超限，需调增 <b>' + cny(inc.entertainmentDisallowed) + '</b>');
      if (res.flags.advertisingOver) extraBits.push('广告推广费结转以后年度 <b>' + cny(inc.advertisingCarryforward) + '</b>');
      extraHtml += '<p class="planner-note" style="margin-top:10px">限额提醒：' + extraBits.join('；') + '。</p>';
    }
    if (inc.type === 'cit' && s.smallLowProfit && inc.taxableIncome > 3000000) {
      var reqCliff = E.requiredInvoiceForTarget(state, 3000000);
      extraHtml += '<div class="cliff-callout"><strong>小型微利临界点：</strong>应纳税所得额 ' + cny(inc.taxableIncome, 0) + ' 已超过 300 万上限，全额按 25% 计税。多拿到真实合规成本票约 <strong>' + cny(reqCliff.requiredInvoice, 0) + '</strong> 压回 300 万，企业所得税可从 ' + cny(inc.incomeTax, 0) + ' 降到约 ' + cny(reqCliff.newIncomeTax, 0) + '，少交约 <strong>' + cny(reqCliff.saving, 0) + '</strong>。</div>';
    } else if (inc.type === 'cit' && s.smallLowProfit && inc.taxableIncome >= 2700000) {
      extraHtml += '<div class="cliff-callout"><strong>临界点提醒：</strong>距离 300 万上限只差 ' + cny(3000000 - inc.taxableIncome, 0) + '。一旦超过，就不再按 5% 实际税负，而是全额按 25% 计税。请提前规划真实成本费用。</div>';
    } else if (inc.type === 'business' && s.license === 'individual' && mode === 'audit' && inc.taxableIncome > 2000000) {
      var req2 = E.requiredInvoiceForTarget(state, 2000000);
      extraHtml += '<div class="cliff-callout"><strong>200 万减半上限：</strong>超过 200 万元的部分不再减半，按 35% 计税。多拿到真实合规成本票约 <strong>' + cny(req2.requiredInvoice, 0) + '</strong> 压回 200 万，可少交约 <strong>' + cny(req2.saving, 0) + '</strong>。</div>';
    }

    $('plannerSummary').innerHTML = '<div class="metric-grid">' + metrics.map(function (m) {
      return '<div class="metric"><span>' + esc(m.label) + '</span><strong>' + m.value + '</strong><small>' + esc(m.note) + '</small></div>';
    }).join('') + '</div>' + extraHtml;

    if (!can) {
      $('plannerResult').innerHTML =
        '<div class="plan-outcome neutral"><div class="outcome-main"><span class="om-label">' + MODE_LABEL[mode] + ' · 不按成本票算个税</span><p>你选的是' + MODE_LABEL[mode] + '，个税按收入或核定额计算，多拿成本票不会直接少交个税。成本票仍然要留好，平台核查、银行流水和以后转查账都用得上；可以看下面的“查账、核定、定额”对比。</p></div></div>';
      $('plannerNote').textContent = '征收方式由主管税务机关确定，不能自己挑；实际销售超过核定额时，要据实申报，税务局可能调整。';
      return;
    }

    var currentTaxable = Math.max(0, inc.taxableIncome);
    var range = $('extraCostRange');
    var maxExtra = Math.max(100000, Math.min(2000000, Math.ceil(Math.max(currentTaxable, 0) / 10000) * 10000 || 100000));
    range.max = String(maxExtra);
    range.disabled = currentTaxable <= 0;
    if (currentTaxable <= 0) range.value = '0';
    else if (document.activeElement !== range) range.value = String(Math.min(Math.max(0, toNum(ui.extraCost, 0)), maxExtra));

    var requested = Math.max(0, toNum(ui.extraCost, 0));
    var effective = Math.min(requested, currentTaxable);
    var next = E.taxWithExtraCost(state, effective);
    var out = '';

    if (currentTaxable <= 0) {
      out += '<div class="plan-outcome neutral"><div class="outcome-main"><span class="om-label">应纳税所得额为 0，当前不用再补票</span><p>所得税已经是 0。等以后盈利回升，再提前用真实成本费用做安排。</p></div></div>';
    } else if (effective <= 0 || !next) {
      out += '<div class="plan-outcome neutral"><div class="outcome-main"><span class="om-label">还没有新增成本票</span><p>拖动滑块或输入金额，看看多拿成本票后所得税能少多少。</p></div><div class="outcome-steps"><div class="outcome-step"><small>应纳税所得额</small><span>' + cny(currentTaxable) + '</span></div><div class="outcome-step"><small>所得税</small><span>' + cny(inc.incomeTax) + '</span></div></div></div>';
    } else {
      var saved = next.saved;
      var overAsk = requested > currentTaxable;
      out += '<div class="plan-outcome"><div class="outcome-main"><span class="om-label">多拿 ' + cny(effective, 0) + ' 真实成本票</span><div class="om-big"><strong>+' + cny(saved, Math.abs(saved - Math.round(saved)) < 0.005 ? 0 : 2) + '</strong><span>预计少交所得税</span></div><p>' + (overAsk ? '输入金额超过当前应纳税所得额，按最多降到 0 测算。' : '前提：票据对应真实业务、和经营相关，并且可以全额税前扣除。') + '</p></div><div class="outcome-steps">' +
        '<div class="outcome-step"><small>应纳税所得额</small><span>' + cny(currentTaxable) + '<i>→</i><b>' + cny(next.taxableIncome) + '</b></span></div>' +
        '<div class="outcome-step"><small>所得税</small><span>' + cny(inc.incomeTax) + '<i>→</i><b>' + cny(next.incomeTax) + '</b></span></div>' +
        '</div></div>';
    }

    var targetRaw = ui.targetTaxable === null || ui.targetTaxable === undefined ? '' : String(ui.targetTaxable).trim();
    if (targetRaw !== '') {
      var target = Math.max(0, toNum(targetRaw, 0));
      var reqTarget = E.requiredInvoiceForTarget(state, target);
      if (reqTarget) {
        if (reqTarget.alreadyReached) {
          out += '<div class="plan-outcome neutral"><div class="outcome-main"><span class="om-label">目标已经满足</span><div class="om-big"><strong>不用补票</strong><span>当前应纳税所得额 ' + cny(currentTaxable) + '，不高于目标 ' + cny(target, 0) + '</span></div></div></div>';
        } else {
          out += '<div class="plan-outcome"><div class="outcome-main"><span class="om-label">想把应纳税所得额控制在 ' + cny(target, 0) + '</span><div class="om-big"><strong>' + cny(reqTarget.requiredInvoice, 0) + '</strong><span>还需要真实成本票</span></div><p>前提：这些成本票对应真实业务，并且属于可以全额扣除的普通成本费用。</p></div><div class="outcome-steps">' +
            '<div class="outcome-step"><small>应纳税所得额</small><span>' + cny(currentTaxable, 0) + '<i>→</i><b>' + cny(reqTarget.newTaxableIncome, 0) + '</b></span></div>' +
            '<div class="outcome-step"><small>所得税</small><span>' + cny(inc.incomeTax, 0) + '<i>→</i><b>' + cny(reqTarget.newIncomeTax, 0) + '</b>，少交 ' + cny(reqTarget.saving, 0) + '</span></div>' +
            '</div></div>';
        }
      }
    }

    $('plannerResult').innerHTML = '<p class="sim-caption">假设试算：以下结果仅作测算参考，不会改变上方“当前全年税费合计”</p>' + out;
    $('plannerNote').textContent = '说明：新增成本票按普通经营成本费用测算，可以全额税前扣除，不含招待费、广告费等限额项目。小规模纳税人的成本票不能少交增值税。补票必须以真实业务为基础，不能买发票或虚开发票。';

    var chips = [];
    if (currentTaxable > 0) {
      chips.push({ value: Math.max(0, round2(currentTaxable - 100000)), label: '降 10 万' });
      if (inc.type === 'cit' && currentTaxable >= 2700000) chips.push({ value: 3000000, label: '控制在 300 万' });
      if (inc.type === 'business' && s.license === 'individual' && currentTaxable >= 1800000) chips.push({ value: 2000000, label: '控制在 200 万' });
    }
    $('targetChips').innerHTML = chips.map(function (c) {
      var active = targetRaw !== '' && Math.abs(toNum(targetRaw, -1) - c.value) < 1;
      return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-target="' + c.value + '">' + c.label + '</button>';
    }).join('');
  }

  /* ---------- 渲染：征收方式对比 ---------- */
  function renderModeCompare(res) {
    var list = res.income.modeCompare;
    var card = $('modeCard');
    var navLink = document.querySelector('.result-nav a[href="#modeCard"]');
    if (!list || !list.length) {
      card.hidden = true;
      card.innerHTML = '';
      if (navLink) navLink.hidden = true;
      return;
    }
    card.hidden = false;
    if (navLink) navLink.hidden = false;
    var s = res.inputs;
    var maxTax = list.reduce(function (m, x) { return Math.max(m, x.incomeTax); }, 0);
    var minTax = list.filter(function (x) { return !x.quotaRisk; }).reduce(function (m, x) { return Math.min(m, x.incomeTax); }, Infinity);
    var notes = {
      audit: '按真实利润算',
      assessedRate: '收入 × ' + pct(s.assessedRate * 100, 1),
      deemedLevy: '',
      fixedQuota: ''
    };
    var rows = list.map(function (m) {
      var width = maxTax > 0 ? (m.incomeTax / maxTax) * 100 : 0;
      var isLowest = !m.quotaRisk && Math.abs(m.incomeTax - minTax) < 0.005;
      var note = notes[m.mode];
      if (m.mode === 'deemedLevy') {
        note = '计税收入 × ' + pct(s.deemedLevyRate * 100, 2) + ' = 减半前 ' + cny(m.baseTax, 0)
          + (m.halvingApplied ? '，减半后 ' + cny(m.incomeTax, 0) : '（减半开关已关）');
      } else if (m.mode === 'fixedQuota') {
        note = (m.quotaRisk ? '已超核定年额 ' + wan(m.quotaAnnual) : '核定年销售额 ' + wan(m.quotaAnnual))
          + '；每月 ' + cny(s.fixedMonthlyIIT, 0) + ' × 12 = ' + cny(m.baseTax, 0)
          + (m.halvingApplied ? '，减半后 ' + cny(m.incomeTax, 0) : '（减半开关已关）');
      }
      var halvingTag = '';
      if (m.halvingEligible) {
        halvingTag = m.halvingApplied
          ? '<span class="mode-tag halving-on">已含减半</span>'
          : '<span class="mode-tag halving-off">未含减半优惠</span>';
      } else {
        halvingTag = '<span class="mode-tag halving-na">不适用减半</span>';
      }
      var tag = '';
      if (m.isCurrent) tag = '<span class="mode-tag current">' + (isLowest ? '当前最低' : '当前') + '</span>';
      else if (m.quotaRisk) tag = '<span class="mode-tag warn">超定额</span>';
      else if (isLowest) tag = '<span class="mode-tag lowest">测算最低</span>';
      return '<div class="mode-row' + (m.isCurrent ? ' current' : '') + '">' +
        '<div class="mode-label"><strong>' + m.label + '</strong><small>' + esc(note) + '</small></div>' +
        '<div class="mode-track"><div class="mode-fill" style="width:' + width.toFixed(1) + '%"></div></div>' +
        '<div class="mode-amount">' + cny(m.incomeTax, 0) + '</div>' +
        '<div class="mode-tags">' + halvingTag + tag + '</div>' +
      '</div>';
    }).join('');

    var mixedNote = '';
    if (s.halveLevyModes === false) {
      mixedNote = '<strong>口径提醒：</strong>你已关闭“核定/定额适用减半”，上表查账、核定应税所得率已含减半，核定征收率、定期定额为<strong>未含减半优惠</strong>的金额，横向比较时请注意口径不同。';
    } else {
      mixedNote = '<strong>口径一致：</strong>四种方式均按个体户减半口径计算（减半开关已开启），可以直接横向比较。';
    }

    card.innerHTML =
      '<div class="card-head"><div><p class="eyebrow">征收方式对比</p><h3>查账、核定、定额，哪个更合适？</h3><p class="card-sub">同样收入成本下，只比较经营所得个税（增值税等相同）。四种方式使用同一套输入数据，基准不随你当前选中的方式变化；征收方式由税务局确定，不能自己挑。</p></div><span class="pill-soft">' + LICENSE_LABEL[s.license] + '</span></div>' +
      '<div class="mode-list">' + rows + '</div>' +
      '<p class="mode-compare-note">' + mixedNote + '</p>' +
      '<p class="mode-compare-note">注意：征收方式由主管税务机关确定，不能自己挑。核定、定额户通常不用做经营所得年度汇算，但实际销售超过核定额时，要据实申报，税务局可能调整定额；上表“测算最低”只是数字对比，不代表可以自行选择。核定征收率与定期定额的减半按“税额 × 50%”估算，若《核定通知书》税额已是减半后金额，请在 04 板块关闭“适用减半”开关避免重复减半。</p>';
  }

  /* ---------- 渲染：合规提醒（只给行动建议，不复述风险条件与通用规则） ---------- */
  function buildAdvice(state, res) {
    var list = [];
    var s = res.inputs;
    var inc = res.income;
    var v = res.vat;
    var add = function (tone, kicker, title, text) { list.push({ tone: tone, kicker: kicker, title: title, text: text }); };

    // 1. 申报动作（按行业生成文案，不套用平台模板）
    var grp = state.industryGroup;
    var isOffline = grp === 'offline';
    var isCatering = grp === 'catering';
    var periodWord2 = s.filing === 'month' ? '月' : '季';
    if (v.vatTotal <= 0.004) {
      var keepDocs = isOffline
        ? '把收银、微信/支付宝和银行流水、专票开具记录与未开票收入台账一起归档。'
        : isCatering
          ? '把 POS 日结、团购核销与外卖结算单、收款流水、专票开具记录与未开票收入台账一起归档。'
          : '把平台账单、收款流水、专票开具记录和未开票收入台账一起归档。';
      add('good', '申报动作', '按期做免税申报，留好未开票收入凭证',
        '免税不等于不用申报。按' + periodWord2 + '在电子税务局填报小规模纳税人申报表，' + keepDocs);
    } else if (!res.flags.hasFullQuarter) {
      add('info', '开票安排', '不强制要专票的客户，优先开普票',
        '下单或签合同前先确认对方要普票还是专票；已开专票的订单保存合同、交付和回款记录。申报时把免税普票收入与应税专票收入分开填列。');
    } else if (isOffline) {
      add('info', '申报核对', '申报前把退货、红冲和收款流水逐笔对上',
        '把门店退货、红字发票与对应计税期销售额逐笔勾对，收银、微信/支付宝和银行流水按月汇总核对；发生退货或开票有误时按实际时间规范红冲并留存凭证，不人为跨期压票或递延收入。');
    } else if (isCatering) {
      add('info', '申报核对', '申报前把团购与外卖退款、门店退货逐笔对上',
        '把团购核销退款、外卖退款、门店退货和红字发票与对应计税期销售额逐笔勾对；POS 日结与平台结算单按月核对，发生退款或开票有误时按实际时间处理并留存凭证。');
    } else {
      add('info', '申报核对', '申报前把退款、红冲和归属期逐笔对上',
        '把平台退款、线下退货和红字发票与对应计税期销售额逐笔勾对；发生退货或开票有误时按实际时间规范红冲并留存凭证，不人为跨期压票或递延收入。');
    }

    // 2. 成本票动作
    if (!res.flags.canAuditAdvice) {
      add('info', '凭证管理', '按月装订成本凭证，为平台核查和转查账做准备',
        '把采购发票、合同、付款回单和物流单据按月归档，并与银行流水、平台结算单核对。以后若申请转为查账征收，完整的账簿凭证是必备依据。');
    } else {
      var acts = [];
      if (s.nonInvoice > 0) acts.push('梳理无票采购清单，找供应商补开对应真实业务的发票');
      if (res.flags.entertainmentOver) acts.push('把招待费与办公、差旅分开记明细账，附菜单或业务说明，不要改开名目');
      if (res.flags.advertisingOver) acts.push('归档广告投放合同、后台消耗截图与发票，对超限部分建结转台账');
      if (acts.length) {
        var msAction = E.marginalSaving(state, 10000);
        if (inc.taxableIncome > 0 && msAction && msAction.saved > 0) acts.push('每多取得 1 万元可全额扣除的真实成本票，当前约少交所得税 ' + cny(msAction.saved, 0));
        add('warn', '取票与记账', '针对当前费用结构做 ' + acts.length + ' 件事', acts.join('；') + '。');
      } else if (inc.taxableIncome <= 0) {
        add('good', '取票与记账', '正常收票入账即可，不必为抵税额外找票',
          '保持采购、费用正常索票和报销流程，不收与业务无关的发票冲成本。');
      } else {
        add('info', '取票与记账', '把月度索票变成固定流程',
          '每月结账前核对供应商未开票清单和平台佣金、推广费发票；大额采购在合同里写明含税价、开票类型与开票时限。');
      }
    }

    // 3. 征收方式动作
    if (inc.type === 'business') {
      if (s.collectionMode === 'audit') {
        var lower = inc.modeCompare.filter(function (m) { return m.mode !== 'audit' && m.mode !== 'fixedQuota' && !m.quotaRisk; }).sort(function (a, b) { return a.incomeTax - b.incomeTax; })[0];
        if (lower && inc.audit.incomeTax > lower.incomeTax + 50) {
          add('info', '税务沟通', '带着成本台账咨询主管税务机关征收方式',
            '上方“征收方式对比”显示核定口径测算更低。可带上近 12 个月账簿、成本票与流水，向主管税务机关了解核定适用条件；同时评估若改核定后供应商开票不足的影响。');
        } else {
          add('good', '账簿维护', '按查账口径把季度账做扎实',
            '每季度末核对收入、成本票和银行流水是否一致，年度汇算前提前整理招待费、广告费调整底稿和可弥补亏损明细。');
        }
      } else {
        var nextSteps = ['保管好《核定通知书》，每季度末核对实际销售额与核定额度，超额时按要求据实申报'];
        if (inc.incomeTax > inc.audit.incomeTax + 0.004) nextSteps.push('当前成本票较齐，可向主管税务机关咨询转查账征收所需账簿与申请流程');
        nextSteps.push('保存平台流水与申报表的差异说明，避免后续核查时无法解释');
        add('info', '定额管理', '按核定户要求留档并定期核对', nextSteps.join('；') + '。');
      }
    }

    // 4. 行业专属动作
    var group = state.industryGroup;
    var sub = state.subType;
    var plats = normalizePlatforms(state.platforms || [], group, sub);
    var platText = plats.length ? '针对你选的 ' + plats.join('、') + '：' : '';
    if (sub === 'ecommerce_pure') {
      add('info', '平台对账', '每月导出结算单，把佣金和推广费发票下载齐',
        platText + '用平台订单总额对账，不用提现净额入账；佣金、技术服务费、推广费在商家后台申请发票，退款单独留存退货和红冲记录，未开票订单收入也要入账。');
    } else if (sub === 'ecommerce_omni') {
      add('info', '双线对账', '线上、线下分渠道记账，月底合并核对',
        platText + '平台渠道保存结算单并下载佣金、推广费发票；门店、自提的现金与微信/支付宝收款也登记入账。库存和退款按渠道分开核对，避免只报平台流水。');
    } else if (sub === 'entertainment') {
      add('info', '分成合规', '留存平台结算与提现记录，规范处理个人分成',
        platText + '保存打赏、广告分成、会员订阅的后台明细；支付给主播或创作者的个人劳务报酬按规定代扣个税并留存付款凭证，不用私人转账替代合规结算。');
    } else if (sub === 'dinein') {
      add('info', '门店台账', '把 POS 日结、团购核销和食材票按月装订',
        platText + '每日留存 POS 日结单，团购核销按消费归属期入账；食材采购索取发票，房租合同与付款记录对应，团购佣金和探店推广费向平台或机构要发票。');
    } else if (sub === 'dinein_delivery') {
      add('info', '双渠道台账', '堂食与外卖分开建账，按月核对平台扣费',
        platText + '外卖结算单核对佣金、配送费和满减补贴并下载发票；POS 堂食流水单独成册，食材采购、包装耗材票与房租合同按月归档。');
    } else {
      add('info', '门店台账', '建一本进货、库存和赊销台账',
        platText || '线下经营也建议把流水和凭证按月装订：' + '保存收银与微信/支付宝收款记录；重点留存采购发票、房租合同、运费单据和送货单，客户要求高开票税率时先测算成本。');
    }

    return list.slice(0, 4);
  }

  function renderAdvice(state, res) {
    var list = buildAdvice(state, res);
    $('adviceCard').innerHTML =
      '<div class="card-head"><div><p class="eyebrow">合规提醒</p><h3>接下来具体怎么做</h3><p class="card-sub">只列可执行的动作与留档要求；税额看总览，触发条件看上方“需要注意”。</p></div></div>' +
      '<div class="advice-list">' + list.map(function (a) {
        return '<div class="advice-item ' + a.tone + '"><span class="advice-icon">' + ICONS[TONE_ICON[a.tone]] + '</span><div class="advice-body"><span class="advice-kicker">' + (a.kicker || TONE_KICKER[a.tone]) + '</span><strong>' + esc(a.title) + '</strong><p>' + a.text + '</p></div></div>';
      }).join('') + '</div>' +
      '<p class="advice-foot"><strong>底线提醒：</strong>不购买发票、不虚开、不隐瞒或拆分收入。所有安排以真实业务和合法票据为前提，重大决策请咨询税务师或主管税务机关。</p>';
  }

  /* ---------- 渲染：申报清单 ---------- */
  function renderFiling(state, res) {
    var s = res.inputs;
    var timeline = [];
    timeline.push({
      title: '增值税及附加',
      due: s.filing === 'quarter' ? '季度结束后 15 日内' : '次月 15 日内',
      text: '在电子税务局填报小规模纳税人申报表。免税或零收入也要按期申报；开了专票的部分要单独反映。'
    });
    if (s.license === 'company') {
      timeline.push({ title: '企业所得税预缴', due: '季度结束后 15 日内', text: '按实际利润预缴；即使亏损，也建议按规定办理申报。' });
      timeline.push({ title: '企业所得税汇算清缴', due: '次年 5 月 31 日前', text: '结清全年税款；享受小型微利 5% 的，要留好员工人数、资产总额的计算底稿。' });
    } else {
      timeline.push({ title: '经营所得个税预缴', due: '季度结束后 15 日内', text: '查账征收填 A 表；核定、定额按当地要求申报。' });
      timeline.push({
        title: '经营所得年度汇算',
        due: '次年 3 月 31 日前',
        text: s.collectionMode === 'audit'
          ? '查账征收填 B 表；有多处经营所得的要合并申报（C 表），6 万元和专项附加不能重复扣。'
          : '核定、定额户通常不用做 B 表汇算（以当地口径为准）；有多处经营所得的，年度终了同样要汇总申报（C 表）；实际销售超过核定额时，要及时报告并调整。'
      });
    }
    timeline.push({ title: '员工工资个税', due: '次月 15 日内', text: s.wages > 0 ? '按累计预扣法为员工代扣代缴个税，工资表、考勤、银行代发和社保记录要能对上。' : '现在没有填员工工资；以后雇人了，要按月办理扣缴申报。' });
    timeline.push({ title: '印花税', due: '按税种认定', text: '按季或按次申报，以电子税务局的税种认定和申报日历为准；买卖合同、租赁合同等税目不要漏报。' });

    var checks = [
      '<strong>收入要完整：</strong>平台账单、POS 日结、银行流水、开票数据和申报收入交叉核对；未开票收入也要申报。',
      '<strong>发票要合规：</strong>数电票、合同、付款、物流或服务记录归档；退货退款要有红冲或退货凭证。',
      '<strong>成本要真实：</strong>每张发票对应真实业务；招待费、广告费单独记账，避免超限额或把招待费改开成其他名目。',
      '<strong>工资要匹配：</strong>工资表、考勤、银行代发、社保记录一致，依法代扣代缴员工个税。',
      '<strong>盯住 500 万：</strong>按连续 12 个月滚动监控增值税应税销售额；不要通过拆分收入来规避一般纳税人登记。'
    ];
    if (s.collectionMode === 'fixedQuota' || s.collectionMode === 'assessedRate' || s.collectionMode === 'deemedLevy') {
      checks.push('<strong>核定资料：</strong>保留《核定通知书》或定额核定资料；实际销售超过核定额时，及时申报调整，不能把核定当成固定税负。');
    } else {
      checks.push('<strong>账簿凭证：</strong>查账征收下保存好账簿、记账凭证、银行回单和合同；年度汇算前核对纳税调整项和可弥补亏损。');
    }
    var sub = state.subType;
    var plats = normalizePlatforms(state.platforms || [], state.industryGroup, sub);
    var platText = plats.length ? plats.join('、') : '各平台';
    if (sub === 'ecommerce_pure') {
      checks.push('<strong>平台对账：</strong>' + platText + '的结算单、佣金和推广费发票、退款记录分别保存，按含税销售额全额确认收入。');
    } else if (sub === 'ecommerce_omni') {
      checks.push('<strong>线上 + 线下对账：</strong>' + platText + '的平台结算单按月保存；线下门店、自提的收银、微信、支付宝和银行流水也要入账，不能只报平台收入。');
    } else if (sub === 'entertainment') {
      checks.push('<strong>平台与分成：</strong>保存' + platText + '的结算单、提现记录和分成协议；支付给主播、创作者的劳务报酬要代扣个税并留存凭证。');
    } else if (sub === 'dinein') {
      checks.push('<strong>门店对账：</strong>POS 日结、' + platText + '的团购核销单和食材采购票按月装订，房租合同与付款记录保持一致。');
    } else if (sub === 'dinein_delivery') {
      checks.push('<strong>堂食 + 外卖对账：</strong>POS 日结、' + platText + '的结算单、佣金和配送费发票、团购核销单和食材采购票按月装订。');
    } else {
      checks.push('<strong>门店对账：</strong>收银、微信/支付宝、银行流水与申报收入交叉核对；建材等还要建立进货、库存、送货单和赊销台账。');
    }

    var checkState = loadCheckState();
    var checkHtml = checks.map(function (c) {
      var m = String(c).match(/<strong>([^<]+)<\/strong>/);
      var key = m ? m[1] : String(c).slice(0, 12);
      var checked = !!checkState[key];
      return '<li class="has-check"><label class="check-row"><input type="checkbox" data-check-key="' + esc(key) + '"' + (checked ? ' checked' : '') + '><span>' + c + '</span></label></li>';
    }).join('');

    $('filingCard').innerHTML =
      '<div class="card-head"><div><p class="eyebrow">申报清单</p><h3>接下来怎么报税</h3><p class="card-sub">按你的主体和征收方式整理，具体日期以电子税务局为准，遇到节假日顺延。</p>' +
        '<p class="card-sub"><button type="button" class="btn-text" id="filingGo03Btn">这些税怎么一步步报？去 03 税务申报板块看算例 →</button></p></div>' +
        '<button type="button" class="btn-outline btn-ics" id="exportIcsBtn">导出日历提醒 (.ics)</button></div>' +
      '<div class="filing-grid">' +
        '<div class="filing-col"><h4>重要时间</h4><ol class="timeline">' + timeline.map(function (it, i) {
          return '<li><span class="tl-dot">' + (i + 1) + '</span><div><strong>' + it.title + '</strong><span class="deadline">' + it.due + '</span>：' + it.text + '</div></li>';
        }).join('') + '</ol></div>' +
        '<div class="filing-col"><h4>要留好的资料（可勾选）</h4><ul class="check-list">' + checkHtml + '</ul></div>' +
      '</div>' +
      buildPrepayBlock(state, res);
  }

  /* ---------- 第 14 项：清单勾选持久化、日历导出、季度预缴参考 ---------- */
  var CHECK_STORE_KEY = 'qingshisuan-filing-checks-v1';
  function loadCheckState() {
    try {
      var raw = localStorage.getItem(CHECK_STORE_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (err) { return {}; }
  }
  function saveCheckState(obj) {
    try { localStorage.setItem(CHECK_STORE_KEY, JSON.stringify(obj)); } catch (err) { /* ignore */ }
  }

  function buildPrepayBlock(state, res) {
    var v = res.vat;
    var monthMode = state.filing === 'month' && Array.isArray(v.monthUnits) && v.monthUnits.length === 12;
    var items;
    if (monthMode) {
      items = v.monthUnits.map(function (u) {
        var tax = round2(u.vat + u.surcharge);
        return '<div><span>' + (u.monthIndex + 1) + ' 月</span><b>' + cny(tax, 0) + '</b></div>';
      }).join('');
    } else {
      items = v.quarters.map(function (q) {
        var tax = round2(q.vat + q.surcharge);
        return '<div><span>' + q.label.replace('第', '') + '</span><b>' + cny(tax, 0) + '</b></div>';
      }).join('');
    }
    var vatTotal = round2(v.vatTotal + v.surchargeTotal);
    var iitTotal = round2(res.totals.incomeTax);
    var perQ = round2(iitTotal / 4);
    var prepaid = round2(perQ * 4);
    var settleRaw = round2(iitTotal - prepaid);
    var settle = Math.abs(settleRaw) < 0.05 ? 0 : settleRaw;
    return '<div class="prepay-block"><h4>' + (monthMode ? '按月预缴参考（估算）' : '季度预缴参考（估算）') + '</h4>' +
      '<div class="prepay-strip' + (monthMode ? ' prepay-strip-12' : '') + '">' + items + '<div class="prepay-total"><span>全年增值税及附加</span><b>' + cny(vatTotal, 0) + '</b></div></div>' +
      '<p class="prepay-note">所得税预缴参考：全年 ' + cny(iitTotal, 2) + '，按四季均分每季约预缴 ' + cny(perQ, 2) + '（合计约 ' + cny(prepaid, 2) + '），年度汇算补退参考 ' + cny(settle, 2) + '。</p>' +
      '<p class="prepay-note">说明：增值税及附加按各期实际税额（' + (monthMode ? '按月申报，逐月计算' : '按季申报，逐季计算') + '）；所得税实际预缴按主管税务机关核定方式，此处均分仅为估算参考，汇算以年度申报为准。</p></div>';
  }

  function pad2s(n) { return String(n).padStart(2, '0'); }
  function ymdCompact(d) { return String(d.getFullYear()) + pad2s(d.getMonth() + 1) + pad2s(d.getDate()); }

  function buildIcsContent(state) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var horizon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 366);
    var raw = [];
    function push(date, title, desc) {
      if (date < today || date > horizon) return;
      raw.push({ date: date, title: title, desc: desc });
    }
    function addQuarterSeries(prefix, extra) {
      var y = today.getFullYear();
      var list = [];
      for (var yy = y; yy <= y + 2; yy++) {
        list.push({ due: new Date(yy, 3, 15), qYear: yy, qNo: 1 });
        list.push({ due: new Date(yy, 6, 15), qYear: yy, qNo: 2 });
        list.push({ due: new Date(yy, 9, 15), qYear: yy, qNo: 3 });
        list.push({ due: new Date(yy + 1, 0, 15), qYear: yy, qNo: 4 });
      }
      list.sort(function (a, b) { return a.due - b.due; });
      var added = 0;
      list.forEach(function (it) {
        if (added >= 4) return;
        if (it.due < today || it.due > horizon) return;
        push(it.due, prefix + '（' + it.qYear + ' 年第 ' + it.qNo + ' 季度）', extra + '；季度终了后 15 日内申报（遇法定节假日顺延），具体以电子税务局为准。');
        added++;
      });
    }

    // 增值税：按月申报只生成月度提醒；按季申报只生成季度提醒，避免重复
    if (state.filing === 'month') {
      var y0 = today.getFullYear(), m0 = today.getMonth();
      for (var k = 1; k <= 12; k++) {
        var dueM = new Date(y0, m0 + k, 15);
        var periodM = new Date(y0, m0 + k - 1, 1);
        push(dueM, '增值税及附加月度申报（' + (periodM.getMonth() + 1) + ' 月）', '按月申报：申报缴纳 ' + periodM.getFullYear() + ' 年 ' + (periodM.getMonth() + 1) + ' 月所属期的增值税及附加；遇法定节假日顺延，具体以电子税务局为准。');
      }
    } else {
      addQuarterSeries('增值税及附加季度申报', '按季申报：季度终了后 15 日内申报缴纳增值税及附加');
    }

    // 所得税预缴：企业所得税 / 经营所得个税均按季
    addQuarterSeries(state.license === 'company' ? '企业所得税季度预缴' : '经营所得个税季度预缴', state.license === 'company' ? '按实际利润预缴企业所得税' : '按季预缴经营所得个人所得税（查账征收填 A 表）');

    // 员工工资个税：有工资时按月提醒未来 12 个月
    if (state.wages > 0) {
      var wy = today.getFullYear(), wm = today.getMonth();
      for (var wk = 1; wk <= 12; wk++) {
        var dueW = new Date(wy, wm + wk, 15);
        var periodW = new Date(wy, wm + wk - 1, 1);
        push(dueW, '员工工资个税代扣代缴申报（' + (periodW.getMonth() + 1) + ' 月）', '按月为员工代扣代缴工资薪金个税；遇法定节假日顺延，以电子税务局为准。');
      }
    }

    // 汇算清缴
    [today.getFullYear(), today.getFullYear() + 1].forEach(function (yy) {
      if (state.license === 'company') {
        push(new Date(yy, 4, 31), (yy - 1) + ' 年度企业所得税汇算清缴', '次年 5 月 31 日前完成汇算清缴（遇法定节假日顺延）；具体以电子税务局为准。');
      } else {
        push(new Date(yy, 2, 31), (yy - 1) + ' 年度经营所得个人所得税汇算', '次年 3 月 31 日前办理（核定/定额是否需汇算以当地口径为准）；多处经营所得要合并申报（C 表）。');
      }
    });

    // 工商年报（每年 1 月 1 日—6 月 30 日）
    [today.getFullYear(), today.getFullYear() + 1].forEach(function (yy) {
      push(new Date(yy, 3, 1), (yy - 1) + ' 年度工商年报（4 月提醒）', '每年 1 月 1 日至 6 月 30 日在国家企业信用信息公示系统报送上一年度年报（免费）；当年新设主体次年首报，具体以公示系统为准。');
    });

    raw.sort(function (a, b) { return a.date - b.date; });
    var events = raw.map(function (ev, i) {
      return [
        'BEGIN:VEVENT',
        'UID:qingshisuan-' + ymdCompact(ev.date) + '-' + i + '@qingshisuan',
        'DTSTAMP:' + ymdCompact(now) + 'T' + pad2s(now.getHours()) + pad2s(now.getMinutes()) + '00',
        'DTSTART;VALUE=DATE:' + ymdCompact(ev.date),
        'SUMMARY:' + ev.title,
        'DESCRIPTION:' + String(ev.desc).replace(/\n/g, '\\n'),
        'BEGIN:VALARM',
        'TRIGGER:-P1D',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + ev.title,
        'END:VALARM',
        'END:VEVENT'
      ].join('\r\n');
    }).join('\r\n');
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//QingShuiSuan//Filing Reminder//CN\r\nCALSCALE:GREGORIAN\r\n' + events + '\r\nEND:VCALENDAR';
  }

  function downloadIcs() {
    if (!current) refresh();
    var content = buildIcsContent(current.state);
    var blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '轻税算-申报提醒.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    showToast('已导出日历提醒文件');
  }

  function setupFilingExtras() {
    var card = $('filingCard');
    if (!card) return;
    card.addEventListener('change', function (e) {
      var input = e.target;
      if (!input || !input.getAttribute('data-check-key')) return;
      var st = loadCheckState();
      st[input.getAttribute('data-check-key')] = !!input.checked;
      saveCheckState(st);
    });
    card.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#exportIcsBtn')) downloadIcs();
      if (e.target && e.target.closest && e.target.closest('#filingGo03Btn')) {
        var lic = (current && current.state && current.state.license) || readState().license;
        if (window.QingshisuanModules && window.QingshisuanModules.switchModule) {
          window.QingshisuanModules.setTfBoard(lic === 'company' ? 'company' : 'individual');
          window.QingshisuanModules.switchModule('tax-filing', { history: 'push' });
        } else {
          location.hash = '#tax-filing';
        }
      }
    });
  }

  /* ---------- 减半口径说明（结果区、政策区、打印精简政策共用） ---------- */
  function halvingScopeText(state) {
    if (!state) return '';
    if (state.license === 'company') return '不适用（公司为企业所得税口径）';
    return state.halveLevyModes === false
      ? '已关闭：查账与核定应税所得率按减半；核定征收率、定期定额为未含减半优惠'
      : '已开启：查账、核定应税所得率、核定征收率、定期定额均按减半计算';
  }

  function renderPolicyNotes(state) {
    var el = $('policyHalvingNote');
    if (!el) return;
    el.innerHTML = '<strong>本次测算的减半口径：</strong>' + esc(halvingScopeText(state)) + '。';
  }

  /* ---------- 渲染：参数摘要 ---------- */
  function renderAssumptions(state, res) {
    var qs = state.quarters.map(function (q) { return cny(q, 0); }).join(' / ');
    var msText = (state.months || []).map(function (m, i) { return (i + 1) + ' 月 ' + cny(m, 0); }).join(' / ');
    var modeText = MODE_LABEL[state.collectionMode];
    if (state.license === 'company') modeText = '查账征收（企业所得税）';
    var modeExtra = state.collectionMode === 'assessedRate' ? '，应税所得率 ' + rateToPct(state.assessedRate, 0) + '%'
      : state.collectionMode === 'deemedLevy' ? '，征收率 ' + rateToPct(state.deemedLevyRate, 0) + '%'
        : state.collectionMode === 'fixedQuota' ? '，每月核定 ' + cny(state.fixedMonthlySales, 0) + ' / 核定个税 ' + cny(state.fixedMonthlyIIT, 0) : '';
    var items = [
      ['主体 / 行业', LICENSE_LABEL[state.license] + ' · ' + industryFullLabel(state)],
      ['使用平台', platformsText(state)],
      ['申报周期 / 所在地', filingLabel(state.filing) + ' · ' + cityLabel(state.cityRate) + '（城建税 ' + pct(state.cityRate * 100, 0) + (isDefaultCaliber(state.cityRate, state.filing) ? '，默认）' : '，已自定义）')],
      ['年含税营业额', cny(state.revenue, 0) + '（专票比例 ' + rateToPct(state.specialRate, 0) + '%）'],
      [state.filing === 'month' ? '12 个月营业额' : '四个季度营业额', state.filing === 'month' ? msText : qs],
      ['征收方式', modeText + modeExtra],
      ['有票成本费用', '采购 ' + cny(state.purchase, 0) + ' / 日常费用 ' + cny(state.opex, 0) + ' / 广告 ' + cny(state.advertising, 0) + ' / 招待 ' + cny(state.entertainment, 0)],
      ['工资与其他', '员工工资 ' + cny(state.wages, 0) + ' / 无票支出 ' + cny(state.nonInvoice, 0) + ' / 以前亏损 ' + cny(state.priorLoss, 0)],
      ['所得税优惠口径', res.income.type === 'cit'
        ? (state.smallLowProfit ? '预计符合小型微利企业条件' : '不适用小型微利优惠')
        : (state.collectionMode === 'audit' ? '个体工商户减半（200 万以内部分）' : '按核定口径估算，详见征收方式对比')],
      ['减半开关口径', halvingScopeText(state)]
    ];
    $('assumptionsContent').innerHTML = items.map(function (it) {
      return '<div class="sum-item"><span>' + it[0] + '</span><strong>' + esc(it[1]) + '</strong></div>';
    }).join('');
  }

  /* ---------- A1 实时结论条 ---------- */
  var lastLiveTotal = null;
  var liveFlashTimer = null;
  function renderLiveTaxBar(state, res) {
    var el = $('ltbTotal');
    if (!el) return;
    var t = res.totals;
    if (lastLiveTotal !== null && Math.abs(lastLiveTotal - t.totalTax) > 0.004) {
      el.classList.add('changed');
      clearTimeout(liveFlashTimer);
      liveFlashTimer = setTimeout(function () { el.classList.remove('changed'); }, 700);
    }
    lastLiveTotal = t.totalTax;
    el.textContent = cny(t.totalTax, 2);
    $('ltbVatSur').textContent = cny(t.vat + t.surcharge, 0);
    $('ltbIncome').textContent = cny(t.incomeTax, 0);
    $('ltbMonth').textContent = cny(t.monthlyTax, 0);
    $('ltbMode').textContent = MODE_LABEL[state.collectionMode];
  }

  /* ---------- A2-a 移动端 04 顺序 & C1/C2 双模式打印 ---------- */
  var secTaxAnchor = null;
  var printPrevOpen = null;

  function syncTaxPlacement(forceDesktop) {
    var secTax = $('sec-tax');
    if (!secTax || !secTaxAnchor) return;
    var mobile = !forceDesktop && window.innerWidth <= 1060;
    if (mobile) {
      var panel = document.querySelector('.input-panel');
      if (secTax.parentNode !== panel.parentNode || secTax.previousElementSibling !== panel) {
        panel.insertAdjacentElement('afterend', secTax);
      }
    } else if (secTax.parentNode !== secTaxAnchor.parentNode || secTaxAnchor.nextSibling !== secTax) {
      secTaxAnchor.parentNode.insertBefore(secTax, secTaxAnchor.nextSibling);
    }
  }

  function setupTaxPlacement() {
    var secTax = $('sec-tax');
    if (!secTax || secTaxAnchor) return;
    secTaxAnchor = document.createComment('sec-tax-home');
    secTax.parentNode.insertBefore(secTaxAnchor, secTax);
    syncTaxPlacement();
    var mq = window.matchMedia('(max-width: 1060px)');
    var onChange = function () { syncTaxPlacement(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  function formatDateTime(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function updatePrintHead() {
    if (!current || !$('printHead')) return;
    var full = document.body.classList.contains('print-full');
    var st = current.state, r = current.res;
    var s = r.inputs;
    $('printHead').innerHTML =
      '<h1>' + (full ? '轻税算 · 税费测算报告（完整版）' : '轻税算 · 税费测算报告（精简版）') + '</h1>' +
      '<p><strong>方案标识：</strong>' + esc(LICENSE_LABEL[st.license] + ' · ' + industryFullLabel(st) + ' · ' + MODE_LABEL[s.collectionMode] + ' ｜ 年含税营业额 ' + cny(r.totals.revenueIncl, 0)) + '</p>' +
      '<p><strong>测算时间：</strong>' + formatDateTime(new Date()) + ' ｜ <strong>申报与城建税口径：</strong>' + esc(filingLabel(s.filing) + ' · ' + cityLabel(s.cityRate) + '（' + pct(s.cityRate * 100, 0) + '）') + '</p>' +
      (r.flags && r.flags.overCeiling
        ? '<p class="print-warn-line"><strong>超限提示：</strong>不含税销售额约 ' + cny(r.vat.vatExclTotal, 0) + '（含税营业额 ' + cny(r.totals.revenueIncl, 0) + '）已超过 500 万元，不再符合小规模纳税人标准；本报告金额仅按小规模口径估算，不能直接用于申报。</p>'
        : '');
  }

  function renderBriefPolicy(state, res) {
    var box = $('briefPolicyPrint');
    if (!box || !res) return;
    var s = res.inputs;
    var periodWord = s.filing === 'month' ? '月' : '季';
    var thresholdWord = s.filing === 'month' ? '10' : '30';
    var items = [];
    items.push('<strong>增值税：</strong>小规模纳税人年应征销售额不超过 500 万元；' + (s.filing === 'month' ? '按月申报，月' : '按季申报，季') + '不含税销售额未达到 ' + thresholdWord + ' 万元免征，达到则该' + periodWord + '全额计税；3% 项目减按 1% 至 2027-12-31，专票部分不免税。');
    items.push('<strong>附加税费：</strong>城建税 ' + pct(s.cityRate * 100, 0) + '（' + esc(cityLabel(s.cityRate)) + '）、教育费附加 3%、地方教育附加 2%，以实缴增值税为基数；享“六税两费”减半至 2027 年底，销售额不超过起征点时免征两项教育附加。');

    var inc = res.income;
    if (inc.type === 'cit') {
      items.push('<strong>企业所得税：</strong>' + (s.smallLowProfit ? '本次勾选小型微利（应纳税所得额 ≤ 300 万、员工 ≤ 300 人、资产 ≤ 5000 万、非限制行业），实际税负 5%，超 300 万元全额按 25%；' : '本次未勾选小型微利优惠，按 25% 税率测算；') + '按季预缴、次年 5 月 31 日前汇算清缴。');
    } else if (s.collectionMode === 'audit') {
      items.push('<strong>经营所得个税（查账）：</strong>按应纳税所得额适用 5%–35% 五级累进' + (s.license === 'individual' ? '，个体户 ≤ 200 万元部分减半' : '') + '；老板 6 万元扣除以无其他工资收入为前提。');
    } else if (s.collectionMode === 'assessedRate') {
      items.push('<strong>经营所得个税（核定应税所得率）：</strong>应纳税所得额 = 计税收入 × ' + pct(s.assessedRate * 100, 1) + '，不扣投资者 6 万元和专项附加；按 5%–35% 累进' + (s.license === 'individual' ? '，个体户已按规则减半' : '（个独不减半）') + '。');
    } else if (s.collectionMode === 'deemedLevy') {
      items.push('<strong>经营所得个税（核定征收率）：</strong>按计税收入 × 核定征收率 ' + pct(s.deemedLevyRate * 100, 2) + ' 估算'
        + (s.license === 'individual' ? (s.halveLevyModes === false ? '，<strong>未含减半优惠</strong>（开关已关闭）' : '，已按税额减半（开关开启）') : '')
        + '；实际以核定通知书为准。');
    } else {
      items.push('<strong>经营所得个税（定期定额）：</strong>按每月核定个税 ' + cny(s.fixedMonthlyIIT, 0) + ' × 12 估算'
        + (s.license === 'individual' ? (s.halveLevyModes === false ? '，<strong>未含减半优惠</strong>（开关已关闭）' : '，已按税额减半（开关开启）') : '')
        + '；实际销售超过核定销售额时须据实申报，税务局可能调整定额。');
    }

    if (inc.type === 'cit' || s.collectionMode === 'audit') {
      items.push('<strong>扣除与成本票：</strong>业务招待费按 60% 且不超收入 5‰ 扣除；广告推广费不超收入 15%（超额结转）。小规模纳税人成本票不抵增值税，只减少所得税税基；真实业务、合法票据为前提。');
    } else {
      items.push('<strong>征收方式与凭证：</strong>' + esc(MODE_LABEL[s.collectionMode]) + '由主管税务机关核定，不能自行选择；多拿成本票不直接减少核定/定额个税，但仍须完整留档备查。');
    }

    var noSalesStamp = s.industry === 'catering' || s.industry === 'entertainment';
    items.push('<strong>印花税（估算）：</strong>买卖合同按 0.3‰ 减半（0.15‰）估算；' + (noSalesStamp ? '本行业服务收入不属买卖合同，仅按采购金额估算。' : '按销售与采购金额估算，若属生活服务等非买卖税目请按实际调整。'));

    box.innerHTML =
      '<h3>与本方案相关的政策依据（2026–2027）</h3><ul>' + items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<p class="bp-foot"><strong>假设与边界：</strong>采购成本假设当年全部结转，未计存货增减、固定资产折旧、单位社保、残保金等；补票试算仅为假设场景，不改变报告“全年税费合计”。依据：《增值税法》（2026-01-01 施行）、财政部 税务总局公告 2026 年第 10 号、2023 年第 12 号等；实际申报以电子税务局与主管税务机关口径为准。完整法规条文可另选“打印完整版”。</p>';
  }

  function prepareDetailsForPrint() {
    // 只做展开状态准备；打印顺序完全由 CSS order 控制，不改动任何 DOM 结构
    var full = document.body.classList.contains('print-full');
    $('assumptionsCard').open = true;
    $('policyCard').open = full;
    qa('.more-notes').forEach(function (d) { d.open = full; });
  }

  function startPrint(full) {
    closeCaliber();
    if ($('historyDrawer') && !$('historyDrawer').hidden) closeHistoryDrawer();
    document.body.classList.remove('print-full');
    if (full) document.body.classList.add('print-full');
    updatePrintHead();
    window.print();
  }

  function setupPrint() {
    $('downloadBtn').addEventListener('click', downloadSummary);
    $('printBtn').addEventListener('click', function () { startPrint(false); });
    $('printFullBtn').addEventListener('click', function () { startPrint(true); });
    $('nextStepBtn').addEventListener('click', function () { jumpToSection('sec-tax'); });

    // 点击“政策依据”时自动展开
    qa('a[href="#policyCard"]').forEach(function (a) {
      a.addEventListener('click', function () { $('policyCard').open = true; });
    });

    window.addEventListener('beforeprint', function () {
      var activeModule = document.body.getAttribute('data-active-module');
      if (activeModule && activeModule !== 'tax-calc') return;
      if (!printPrevOpen) printPrevOpen = qa('details').map(function (d) { return d.open; });
      syncTaxPlacement(true);
      prepareDetailsForPrint();
      updatePrintHead();
      if (current) renderBriefPolicy(current.state, current.res);
    });
    window.addEventListener('afterprint', function () {
      var activeModule = document.body.getAttribute('data-active-module');
      if (activeModule && activeModule !== 'tax-calc') return;
      if (printPrevOpen) {
        qa('details').forEach(function (d, i) { d.open = !!printPrevOpen[i]; });
        printPrevOpen = null;
      }
      document.body.classList.remove('print-full');
      // 若打印触发的 afterprint 发生在快照前，必须确保仍处于桌面 DOM 位置供打印使用
      if (window.matchMedia('print').matches) syncTaxPlacement(true);
      else syncTaxPlacement(false);
    });
  }

  /* ---------- 刷新与存储 ---------- */
  var lastValidAt = null;
  var wasFrozen = false;
  function updateFreezeBar(invalid) {
    var bar = $('freezeBar');
    if (!bar) return;
    var labels = invalid.map(function (id) { return FIELD_RULES[id] ? FIELD_RULES[id].label : id; });
    if (!targetStatus().valid) labels.push('目标应纳税所得额');
    bar.hidden = false;
    bar.innerHTML = '<strong>有 ' + labels.length + ' 项输入待修正：</strong>' + esc(labels.join('、')) +
      '。结果已冻结，保持在 ' + esc(lastValidAt || '上一次有效计算') + ' 的结果；改对后自动恢复。';
    wasFrozen = true;
  }
  function hideFreezeBar() {
    var bar = $('freezeBar');
    if (bar) { bar.hidden = true; bar.innerHTML = ''; }
    if (wasFrozen) {
      wasFrozen = false;
      showToast('输入已修正，结果已更新');
    }
  }
  function refresh() {
    var invalid = findInvalidFields();
    var tSt = targetStatus();
    if (invalid.length || !tSt.valid) {
      renderFieldErrors();
      updateFreezeBar(invalid);
      return;
    }
    hideFreezeBar();
    var state = readState();
    var res = E.compute(state);
    current = { state: state, res: res };
    lastValidAt = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    renderSummary(state, res);
    renderAlerts(state, res);
    renderCliffAlert(state, res);
    renderFieldErrors();
    updateHalvingUI();
    renderLiveTaxBar(state, res);
    renderBill(res);
    renderVatChart(res);
    renderPlanner(state, res);
    renderModeCompare(res);
    renderAdvice(state, res);
    renderFiling(state, res);
    renderAssumptions(state, res);
    renderBriefPolicy(state, res);
    renderPolicyNotes(state);
    updatePrintHead();
    save();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        form: readState(),
        ui: { extraCost: ui.extraCost, targetTaxable: ui.targetTaxable }
      }));
    } catch (err) { /* 本地存储不可用时忽略 */ }
  }

  function loadSaved() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.form) return null;
      return data;
    } catch (err) { return null; }
  }

  /* ---------- B8：本机历史方案抽屉 ---------- */
  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return x && x.id && x.form && typeof x.name === 'string'; }).slice(0, HISTORY_LIMIT);
    } catch (err) { return []; }
  }

  function writeHistory(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
      return true;
    } catch (err) {
      showToast('浏览器本地存储不可用，方案未能保存');
      return false;
    }
  }

  function formatSavedTime(ts) {
    var d = new Date(ts || Date.now());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function renderHistoryUI() {
    var list = loadHistory();
    if ($('historyCount')) $('historyCount').textContent = String(list.length);
    if (!current && $('currentSchemeHint')) {
      $('currentSchemeHint').textContent = '先填好参数，再保存当前方案。';
    } else if ($('currentSchemeHint')) {
      var st = current.state;
      var r = current.res;
      $('currentSchemeHint').innerHTML = '当前方案：税费合计 <strong>' + cny(r.totals.totalTax, 0) + '</strong> · ' + LICENSE_LABEL[st.license] + ' · ' + esc(SUBTYPE_LABEL[st.subType] || '') + ' · ' + MODE_LABEL[st.collectionMode];
    }

    var box = $('historyList');
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<div class="history-empty">还没有保存的方案。<br>填好一组数据后点上方“保存当前方案”，下次可直接载入对比。</div>';
      return;
    }
    box.innerHTML = list.map(function (it) {
      var s = it.summary || {};
      var actions;
      if (it.id === pendingDeleteId) {
        actions = '<span class="history-confirm">确定删除这条？</span><button type="button" class="history-btn" data-cancel-del="1">取消</button><button type="button" class="history-btn danger" data-confirm-del="' + esc(it.id) + '">确认删除</button>';
      } else {
        actions = '<button type="button" class="history-btn" data-load="' + esc(it.id) + '">载入</button><button type="button" class="history-btn danger" data-del="' + esc(it.id) + '">删除</button>';
      }
      var taxText = typeof s.totalTax === 'number' ? cny(s.totalTax, 0) : '—';
      return '<div class="history-item">' +
        '<div class="history-item-top"><span class="history-item-name">' + esc(it.name) + '</span><span class="history-item-time">' + formatSavedTime(it.savedAt) + '</span></div>' +
        '<p class="history-item-meta">' + esc(s.licenseLabel || '') + (s.industryLabel ? ' · ' + esc(s.industryLabel) : '') + (s.modeLabel ? ' · ' + esc(s.modeLabel) : '') + '</p>' +
        '<div class="history-item-tax"><span>全年税费合计</span><strong>' + taxText + '</strong></div>' +
        '<div class="history-item-actions">' + actions + '</div>' +
      '</div>';
    }).join('');
  }

  function openHistoryDrawer(focusInput) {
    closeCaliber();
    pendingDeleteId = null;
    renderHistoryUI();
    $('historyBackdrop').hidden = false;
    $('historyDrawer').hidden = false;
    document.body.style.overflow = 'hidden';
    if (focusInput) {
      setTimeout(function () {
        var inp = $('schemeNameInput');
        inp.focus();
        inp.select();
      }, 40);
    }
  }

  function closeHistoryDrawer() {
    $('historyBackdrop').hidden = true;
    $('historyDrawer').hidden = true;
    document.body.style.overflow = '';
  }

  function saveCurrentScheme() {
    var list = loadHistory();
    if (list.length >= HISTORY_LIMIT) {
      showToast('最多保存 10 个方案，请先删除不需要的方案');
      var firstDel = $('historyList').querySelector('[data-del]');
      if (firstDel) firstDel.focus();
      return;
    }
    if (!current) refresh();
    var input = $('schemeNameInput');
    var name = (input.value || '').trim().slice(0, 40);
    var st = current.state;
    if (!name) name = (SUBTYPE_LABEL[st.subType] || LICENSE_LABEL[st.license]) + '·' + MODE_LABEL[st.collectionMode] + '·' + formatSavedTime(Date.now());
    var entry = {
      id: 'sc' + Date.now() + String(Math.floor(Math.random() * 1000)),
      name: name,
      savedAt: Date.now(),
      form: st,
      ui: { extraCost: ui.extraCost, targetTaxable: ui.targetTaxable },
      summary: {
        totalTax: current.res.totals.totalTax,
        vat: current.res.totals.vat,
        incomeTax: current.res.totals.incomeTax,
        surplus: current.res.totals.surplus,
        licenseLabel: LICENSE_LABEL[st.license],
        industryLabel: industryShortLabel(st),
        modeLabel: MODE_LABEL[st.collectionMode]
      }
    };
    list.unshift(entry);
    if (writeHistory(list)) {
      input.value = '';
      pendingDeleteId = null;
      renderHistoryUI();
      showToast('已保存方案“' + name + '”');
    }
  }

  function loadSchemeById(id) {
    var list = loadHistory();
    var found = list.filter(function (x) { return x.id === id; })[0];
    if (!found) return;
    if (found.ui) {
      if (found.ui.extraCost !== undefined && found.ui.extraCost !== null && found.ui.extraCost !== '') ui.extraCost = Math.max(0, toNum(found.ui.extraCost, 100000));
      ui.targetTaxable = found.ui.targetTaxable === undefined || found.ui.targetTaxable === null ? '' : String(found.ui.targetTaxable);
    }
    fillForm(found.form);
    syncConditionalUI();
    updateSpecialOutput();
    updateQuarterTotal();
    updateMeter();
    updateWanHints();
    updateCaliberUI();
    refresh();
    closeHistoryDrawer();
    showToast('已载入方案：' + found.name);
    if (window.innerWidth <= 1060) {
      var targetTop = window.scrollY + $('calculator').getBoundingClientRect().top - 108;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }

  function setupHistory() {
    renderHistoryUI();
    $('saveSchemeBtn').addEventListener('click', function () {
      openHistoryDrawer(true);
      var inp = $('schemeNameInput');
      if (!inp.value && current) {
        inp.value = (SUBTYPE_LABEL[current.state.subType] || '') + '-' + MODE_LABEL[current.state.collectionMode];
      }
    });
    $('openHistoryBtn').addEventListener('click', function () { openHistoryDrawer(false); });
    $('historyClose').addEventListener('click', closeHistoryDrawer);
    $('historyBackdrop').addEventListener('click', closeHistoryDrawer);
    $('confirmSaveScheme').addEventListener('click', saveCurrentScheme);
    $('schemeNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); saveCurrentScheme(); }
    });
    $('historyList').addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      if (btn.hasAttribute('data-load')) {
        pendingDeleteId = null;
        loadSchemeById(btn.getAttribute('data-load'));
      } else if (btn.hasAttribute('data-del')) {
        pendingDeleteId = btn.getAttribute('data-del');
        renderHistoryUI();
      } else if (btn.hasAttribute('data-cancel-del')) {
        pendingDeleteId = null;
        renderHistoryUI();
      } else if (btn.hasAttribute('data-confirm-del')) {
        var delId = btn.getAttribute('data-confirm-del');
        var next = loadHistory().filter(function (x) { return x.id !== delId; });
        pendingDeleteId = null;
        if (writeHistory(next)) {
          renderHistoryUI();
          showToast('已删除该历史方案');
        }
      }
    });
  }

  /* ---------- 下载摘要 ---------- */
  function buildSummaryText() {
    if (!current) return '';
    var state = current.state;
    var res = current.res;
    var t = res.totals;
    var lines = [];
    lines.push('轻税算 · 小规模纳税人税费测算摘要');
    lines.push('生成时间：' + new Date().toLocaleString('zh-CN'));
    lines.push('政策口径：2026-01-01 至 2027-12-31（增值税法 + 财政部 税务总局公告2026年第10号等）');
    if (res.flags && res.flags.overCeiling) {
      lines.push('超限提示：不含税销售额约 ' + cny(res.vat.vatExclTotal, 0) + '（含税营业额 ' + cny(t.revenueIncl, 0) + '）已超过 500 万元，不再符合小规模纳税人标准；本摘要金额仅按小规模口径估算，不能直接用于申报。');
    }
    lines.push('');
    lines.push('【一句话看懂】');
    lines.push(buildPlainSummary(state, res));
    lines.push('全年税费合计 ' + cny(t.totalTax) + '，综合税负率 ' + pct(t.burdenRate) + '，税后经营结余 ' + cny(t.surplus) + '。');
    lines.push('');
    lines.push('【经营数据】');
    lines.push('主体：' + LICENSE_LABEL[state.license] + '；行业：' + industryFullLabel(state) + '；使用平台：' + platformsText(state));
    lines.push('所在地：' + cityLabel(state.cityRate) + '（城建税 ' + pct(state.cityRate * 100, 0) + '）；申报周期：' + filingLabel(state.filing) + (isDefaultCaliber(state.cityRate, state.filing) ? '（默认口径）' : '（自定义口径）'));
    lines.push('年含税营业额：' + cny(state.revenue) + '；专票比例：' + rateToPct(state.specialRate, 0) + '%');
    if (state.filing === 'month') {
      lines.push('12 个月：' + state.months.map(function (m, i) { return (i + 1) + ' 月 ' + cny(m); }).join('；'));
    } else {
      lines.push('四个季度：' + state.quarters.map(function (q, i) { return 'Q' + (i + 1) + ' ' + cny(q); }).join('；'));
    }
    lines.push('有票成本：采购 ' + cny(state.purchase) + '；日常费用 ' + cny(state.opex) + '；广告 ' + cny(state.advertising) + '；招待 ' + cny(state.entertainment));
    lines.push('员工工资：' + cny(state.wages) + '；无票支出：' + cny(state.nonInvoice) + '；以前年度亏损：' + cny(state.priorLoss));
    lines.push('征收方式：' + MODE_LABEL[state.collectionMode] + (state.collectionMode === 'assessedRate' ? '（应税所得率 ' + rateToPct(state.assessedRate, 0) + '%）' : state.collectionMode === 'deemedLevy' ? '（征收率 ' + rateToPct(state.deemedLevyRate, 0) + '%）' : state.collectionMode === 'fixedQuota' ? '（每月核定销售额 ' + cny(state.fixedMonthlySales) + '，每月核定个税 ' + cny(state.fixedMonthlyIIT) + '）' : ''));
    lines.push('');
    lines.push('【税费明细】');
    lines.push('增值税：' + cny(t.vat) + '（起征点判定销售额 ' + cny(res.vat.vatExclTotal) + '；' + vatStatusSummary(res) + '）');
    lines.push('城市维护建设税：' + cny(res.vat.cityTotal) + '；教育费附加：' + cny(res.vat.eduTotal) + '；地方教育附加：' + cny(res.vat.localEduTotal));
    lines.push('印花税（估算）：' + cny(t.stamp));
    lines.push((res.income.type === 'cit' ? '企业所得税：' : '经营所得个人所得税：') + cny(t.incomeTax) + '（' + incomeTaxNote(res) + '）');
    lines.push('应纳税所得额：' + (res.income.taxableIncome === null ? '按核定口径（见征收方式）' : cny(res.income.taxableIncome)));
    lines.push('');
    lines.push('【省税推演】');
    if (res.flags.canAuditAdvice && res.income.taxableIncome > 0) {
      var ms = E.marginalSaving(state, 10000);
      if (ms) lines.push('每多拿到 10,000 元真实合规成本票，预计少交所得税 ' + cny(ms.saved) + '（边际税负约 ' + pct(ms.marginalRate, 1) + '）。');
      var targetRaw = ui.targetTaxable === null || ui.targetTaxable === undefined ? '' : String(ui.targetTaxable).trim();
      if (targetStatus().valid && targetRaw !== '') {
        var req = E.requiredInvoiceForTarget(state, toNum(targetRaw, 0));
        if (req) lines.push('想把应纳税所得额控制在 ' + cny(req.targetTaxable, 0) + '：' + (req.alreadyReached ? '当前已经满足，不用补票。' : '还需要真实合规成本票约 ' + cny(req.requiredInvoice) + '，所得税可从 ' + cny(req.currentIncomeTax) + ' 降到 ' + cny(req.newIncomeTax) + '，少交 ' + cny(req.saving) + '。'));
      }
    } else {
      lines.push('当前征收方式下，多拿成本票不会直接减少经营所得个税；详见征收方式对比。');
    }
    lines.push('');
    lines.push('【重要提示】');
    lines.push('1. 本摘要仅供经营预算和申报准备参考，不是纳税申报表，不构成税务鉴证或法律意见；实际申报以主管税务机关口径为准。');
    lines.push('2. 所有补票、节税安排必须基于真实业务和合法票据，不得虚开发票、买卖发票、隐瞒收入或拆分收入。');
    lines.push('3. 测算没有考虑存货变动、折旧摊销、研发加计、单位社保、残保金、房产税、城镇土地使用税等；多项优惠政策执行至 2027-12-31。');
    return lines.join('\r\n');
  }

  function downloadSummary() {
    var text = buildSummaryText();
    var blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    a.href = url;
    a.download = '轻税算-测算摘要-' + stamp + '.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    showToast('测算摘要已生成并开始下载');
  }

  /* ---------- 初始化 ---------- */
  function init() {
    var saved = loadSaved();
    var migratedSoleprop = false;
    if (saved && saved.form && saved.form.license === 'soleprop') {
      saved.form.license = 'individual';
      migratedSoleprop = true;
    }
    if (saved && saved.form) {
      ui.extraCost = saved.ui && Number.isFinite(Number(saved.ui.extraCost)) ? Math.max(0, Number(saved.ui.extraCost)) : 100000;
      ui.targetTaxable = saved.ui && saved.ui.targetTaxable !== undefined && saved.ui.targetTaxable !== null ? String(saved.ui.targetTaxable) : '';
      fillForm(saved.form);
    } else {
      fillForm(DEFAULT_STATE);
    }
    syncConditionalUI();
    updateSpecialOutput();
    updateQuarterTotal();
    updateMeter();
    updateWanHints();
    updateCaliberUI();

    $('taxForm').addEventListener('input', onFormInput);
    $('taxForm').addEventListener('submit', function (e) { e.preventDefault(); });

    // 04 税费计算板块独立于 #taxForm 外（且在手机上会移动 DOM 节点），单独监听其参数输入
    var secTaxEl = $('sec-tax');
    var onTaxParamInput = function (e) {
      var t = e.target;
      if (!t || !t.matches) return;
      if (t.id === 'extraCostInput' || t.id === 'targetTaxable' || t.id === 'extraCostRange') return;
      if (t.matches('input[type="number"], input[type="checkbox"]')) refresh();
    };
    secTaxEl.addEventListener('input', onTaxParamInput);

    setupFieldErrors();
    setupSegments();
    setupPlanner();
    setupCaliber();
    setupSectionRail();
    setupHistory();
    setupFilingExtras();
    setupTaxPlacement();
    setupPrint();

    qa('.dist-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { applyDistribution(btn.dataset.dist); });
    });
    $('resetBtn').addEventListener('click', function () {
      loadDefault();
      if ($('assumptionsCard')) $('assumptionsCard').open = false;
      if ($('policyCard')) $('policyCard').open = false;
      qa('.more-notes').forEach(function (d) { d.open = false; });
      var qn = $('quarterNote');
      if (qn) qn.hidden = true;
      showToast('已恢复默认数据');
    });

    // 数字输入框失焦时清理空值（营业额留空则恢复上次有效值，不清空季度比例）
    // 数字输入框失焦时不再静默改写用户输入：保留原值，由字段下方红字与结果区“输入校验提示”说明实际按什么计算
    $('taxForm').addEventListener('focusout', function () { renderFieldErrors(); });

    // Esc 关闭弹层 / 抽屉
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('historyDrawer').hidden) closeHistoryDrawer();
      else if (!$('caliberPopover').hidden) closeCaliber();
    });

    // 顶部提示条可点击关闭
    if ($('toast')) {
      $('toast').addEventListener('click', function () { this.classList.remove('show'); });
    }

    refresh();
    if (migratedSoleprop) showToast('已移除“个人独资企业”选项，原方案改按个体工商户计算');
  }

  // 跨板块受控接口：供主菜单 / 注册执照板块带当前主体进入测算（不改计算逻辑）
  window.QingshisuanTax = {
    setLicense: function (lic) {
      lic = lic === 'company' ? 'company' : 'individual';
      setVal('license', lic);
      if (lic === 'company') setVal('collectionMode', 'audit');
      syncConditionalUI();
      refresh();
    },
    getState: function () { return current ? current.state : null; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
