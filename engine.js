/*
 * 轻税算 · 中国小规模纳税人税费测算引擎
 * 适用：个体工商户、有限责任公司
 * 行业：国内电商、餐饮店、建材店
 * 政策口径：2026-01-01 至 2027-12-31（增值税法 + 财政部 税务总局公告2026年第10号等）
 *
 * 说明：本引擎为经营测算与节税推演工具，不替代电子税务局申报表、代理记账或税务师意见。
 */
(function (root) {
  'use strict';

  var RULES = {
    vatRate: 0.01,
    thresholds: { quarter: 300000, month: 100000 },
    vatSmallScaleCeiling: 5000000,
    vatNearCeiling: 4200000,
    vatRiskCeiling: 4500000,
    surcharge: { education: 0.03, localEducation: 0.02, reduction: 0.5 },
    enterpriseIncomeTax: {
      standardRate: 0.25,
      smallTaxableRate: 0.25,
      smallRate: 0.20,
      smallThreshold: 3000000
    },
    businessIncomeTax: {
      brackets: [
        { upper: 30000, rate: 0.05, quick: 0 },
        { upper: 90000, rate: 0.10, quick: 1500 },
        { upper: 300000, rate: 0.20, quick: 10500 },
        { upper: 500000, rate: 0.30, quick: 40500 },
        { upper: Infinity, rate: 0.35, quick: 65500 }
      ],
      individualHalvingLimit: 2000000,
      individualHalvingRate: 0.5
    },
    limits: {
      entertainmentRate: 0.6,
      entertainmentRevenueCap: 0.005,
      advertisingRevenueCap: 0.15
    },
    ownerBaseDeduction: 60000,
    stamp: { contractRate: 0.0003, reduction: 0.5 }
  };

  function toNumber(value, fallback) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : (fallback || 0);
    if (value === null || value === undefined || value === '') return fallback || 0;
    var n = parseFloat(String(value).replace(/[,，\s￥¥]/g, ''));
    return Number.isFinite(n) ? n : (fallback || 0);
  }

  function nonNeg(value, fallback) {
    return Math.max(0, toNumber(value, fallback === undefined ? 0 : fallback));
  }

  function round2(value) {
    if (!Number.isFinite(value)) return 0;
    var n = Math.round((value + (value >= 0 ? 1 : -1) * 1e-9) * 100) / 100;
    return Object.is(n, -0) ? 0 : n;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function pick(value, allowed, fallback) {
    return allowed.indexOf(value) >= 0 ? value : fallback;
  }

  function sum(list, getter) {
    var total = 0;
    for (var i = 0; i < list.length; i++) total += getter ? getter(list[i]) : list[i];
    return total;
  }

  /* ---------- 经营所得个人所得税（5%–35%） ---------- */

  function rawBusinessTax(taxable) {
    var t = Math.max(0, taxable);
    if (t <= 0) return { tax: 0, rate: 0, quick: 0, bracket: '无' };
    var brackets = RULES.businessIncomeTax.brackets;
    for (var i = 0; i < brackets.length; i++) {
      var b = brackets[i];
      if (t <= b.upper) {
        var lowerText = i > 0 ? (brackets[i - 1].upper / 10000 + ' 万元') : '';
        return {
          tax: Math.max(0, t * b.rate - b.quick),
          rate: b.rate,
          quick: b.quick,
          bracket: i === 0 ? '不超过 3 万元' : (b.upper === Infinity ? ('超过 ' + lowerText) : ('超过 ' + lowerText + '至 ' + (b.upper / 10000) + ' 万元'))
        };
      }
    }
    return { tax: 0, rate: 0.35, quick: 65500, bracket: '超过 50 万元' };
  }

  function progressiveBusinessTax(taxable, license) {
    var t = Math.max(0, taxable);
    if (t <= 0) {
      return { incomeTax: 0, baseTax: 0, reduction: 0, marginalRate: 0, bracket: '无', halvingApplied: false };
    }
    var raw = rawBusinessTax(t);
    var baseTax = round2(raw.tax);
    var reduction = 0;
    if (license === 'individual') {
      var capped = Math.min(t, RULES.businessIncomeTax.individualHalvingLimit);
      reduction = round2(rawBusinessTax(capped).tax * RULES.businessIncomeTax.individualHalvingRate);
    }
    return {
      incomeTax: round2(Math.max(0, baseTax - reduction)),
      baseTax: baseTax,
      reduction: reduction,
      marginalRate: raw.rate,
      bracket: raw.bracket,
      halvingApplied: license === 'individual'
    };
  }

  /* ---------- 企业所得税（小型微利 5% / 标准 25%） ---------- */

  function companyIncomeTax(taxable, smallLowProfit) {
    var t = Math.max(0, taxable);
    if (t <= 0) {
      return { incomeTax: 0, baseTax: 0, reduction: 0, smallApplied: false, rate: 0, cliff: false, threshold: RULES.enterpriseIncomeTax.smallThreshold };
    }
    var threshold = RULES.enterpriseIncomeTax.smallThreshold;
    var smallApplied = !!smallLowProfit && t <= threshold;
    var tax = smallApplied
      ? t * RULES.enterpriseIncomeTax.smallTaxableRate * RULES.enterpriseIncomeTax.smallRate
      : t * RULES.enterpriseIncomeTax.standardRate;
    return {
      incomeTax: round2(tax),
      baseTax: round2(tax),
      reduction: 0,
      smallApplied: smallApplied,
      rate: smallApplied ? 0.05 : 0.25,
      cliff: !!smallLowProfit && t > threshold,
      threshold: threshold
    };
  }

  /* ---------- 单个计税期（月 / 季）增值税与附加 ---------- */

  function vatUnit(revenueIncl, specialRate, threshold, cityRate, rate) {
    var rev = round2(Math.max(0, revenueIncl));
    var r = rate === undefined ? RULES.vatRate : rate;
    var vatExclTotal = round2(rev / (1 + r));
    var specialIncl = round2(rev * specialRate);
    var specialExcl = round2(specialIncl / (1 + r));
    var reached = vatExclTotal >= threshold;
    var status, taxableExcl, exemptExcl, vat;

    if (reached) {
      status = 'full'; // 达到起征点：全额计税
      taxableExcl = vatExclTotal;
      exemptExcl = 0;
      vat = round2(vatExclTotal * r);
    } else if (specialExcl > 0) {
      status = 'special'; // 未达起征点，但专票部分不免税
      taxableExcl = specialExcl;
      exemptExcl = round2(vatExclTotal - specialExcl);
      vat = round2(specialExcl * r);
    } else {
      status = 'exempt';
      taxableExcl = 0;
      exemptExcl = vatExclTotal;
      vat = 0;
    }

    // 财税〔2016〕12号：月/季销售额“不超过”起征点的，免征教育费附加、地方教育附加
    var eduExempt = vatExclTotal <= threshold;
    var city = round2(vat * cityRate * RULES.surcharge.reduction);
    var edu = eduExempt ? 0 : round2(vat * RULES.surcharge.education * RULES.surcharge.reduction);
    var localEdu = eduExempt ? 0 : round2(vat * RULES.surcharge.localEducation * RULES.surcharge.reduction);
    var surcharge = round2(city + edu + localEdu);

    return {
      revenueIncl: rev,
      vatExclTotal: vatExclTotal,
      specialIncl: specialIncl,
      specialExcl: specialExcl,
      taxableExcl: round2(taxableExcl),
      exemptExcl: round2(exemptExcl),
      vat: vat,
      city: city,
      edu: edu,
      localEdu: localEdu,
      surcharge: surcharge,
      eduExempt: eduExempt,
      status: status,
      threshold: threshold,
      gap: round2(threshold - vatExclTotal),
      reached: reached
    };
  }

  function aggregateMonthsToQuarter(months, index) {
    var statuses = months.map(function (m) { return m.status; });
    var allSame = statuses.every(function (s) { return s === statuses[0]; });
    return {
      key: 'Q' + (index + 1),
      label: '第' + (index + 1) + '季度',
      revenueIncl: round2(sum(months, function (m) { return m.revenueIncl; })),
      vatExclTotal: round2(sum(months, function (m) { return m.vatExclTotal; })),
      specialIncl: round2(sum(months, function (m) { return m.specialIncl; })),
      specialExcl: round2(sum(months, function (m) { return m.specialExcl; })),
      taxableExcl: round2(sum(months, function (m) { return m.taxableExcl; })),
      exemptExcl: round2(sum(months, function (m) { return m.exemptExcl; })),
      vat: round2(sum(months, function (m) { return m.vat; })),
      city: round2(sum(months, function (m) { return m.city; })),
      edu: round2(sum(months, function (m) { return m.edu; })),
      localEdu: round2(sum(months, function (m) { return m.localEdu; })),
      surcharge: round2(sum(months, function (m) { return m.surcharge; })),
      eduExempt: months.every(function (m) { return m.eduExempt; }),
      status: allSame ? statuses[0] : 'mixed',
      monthStatuses: statuses,
      threshold: RULES.thresholds.quarter,
      gap: null,
      reached: null,
      months: months,
      filing: 'month',
      statusLabel: '按月判定'
    };
  }

  function quarterUnit(revenue, index, specialRate, cityRate) {
    var u = vatUnit(revenue, specialRate, RULES.thresholds.quarter, cityRate);
    u.key = 'Q' + (index + 1);
    u.label = '第' + (index + 1) + '季度';
    u.months = null;
    u.monthStatuses = null;
    u.filing = 'quarter';
    return u;
  }

  /* ---------- 状态标准化 ---------- */

  function normalizeState(raw) {
    var s = raw || {};
    var license = pick(s.license, ['individual', 'company'], 'individual');
    var industry = pick(s.industry, ['ecommerce', 'catering', 'building', 'entertainment', 'offline'], 'ecommerce');
    var filing = pick(s.filing, ['quarter', 'month'], 'quarter');
    var cityRate = toNumber(s.cityRate, 0.07);
    if ([0.07, 0.05, 0.01].indexOf(cityRate) < 0) cityRate = 0.07;

    var hasMonths = Array.isArray(s.months) && s.months.length === 12;
    var hasQuarters = Array.isArray(s.quarters) && s.quarters.length === 4;
    var revenueIncl = round2(nonNeg(s.revenue, 0));
    var quarters = [];
    var months = [];
    if (filing === 'month' && hasMonths) {
      months = s.months.map(function (m) { return round2(nonNeg(m, 0)); });
      var mSum = round2(sum(months));
      if (mSum > 0 || revenueIncl === 0) revenueIncl = mSum;
      else months = split12(revenueIncl);
      quarters = quartersFromMonths(months);
    } else if (hasQuarters) {
      quarters = s.quarters.map(function (q) { return round2(nonNeg(q, 0)); });
      var qSum = round2(sum(quarters));
      if (qSum > 0 || revenueIncl === 0) revenueIncl = qSum;
      else quarters = splitEqual(revenueIncl);
      months = expandQuartersToMonths(quarters);
    } else if (hasMonths) {
      months = s.months.map(function (m) { return round2(nonNeg(m, 0)); });
      var mSum2 = round2(sum(months));
      if (mSum2 > 0 || revenueIncl === 0) revenueIncl = mSum2;
      else months = split12(revenueIncl);
      quarters = quartersFromMonths(months);
    } else {
      quarters = splitEqual(revenueIncl);
      months = expandQuartersToMonths(quarters);
    }

    var specialRate = nonNeg(s.specialRate, 0);
    if (specialRate > 1) specialRate = specialRate / 100;
    specialRate = clamp(specialRate, 0, 1);

    var collectionMode = s.collectionMode || 'audit';
    if (license === 'company') collectionMode = 'audit';
    collectionMode = pick(collectionMode, ['audit', 'assessedRate', 'deemedLevy', 'fixedQuota'], 'audit');

    var assessedRate = s.assessedRate === undefined ? 10 : nonNeg(s.assessedRate, 10);
    if (assessedRate >= 1) assessedRate = assessedRate / 100;
    assessedRate = clamp(assessedRate, 0, 0.5);

    var deemedLevyRate = s.deemedLevyRate === undefined ? 1.5 : nonNeg(s.deemedLevyRate, 1.5);
    if (deemedLevyRate >= 1) deemedLevyRate = deemedLevyRate / 100;
    deemedLevyRate = clamp(deemedLevyRate, 0, 0.2);

    return {
      license: license,
      industry: industry,
      filing: filing,
      cityRate: cityRate,
      revenue: revenueIncl,
      quarters: quarters,
      months: months,
      specialRate: specialRate,
      purchase: round2(nonNeg(s.purchase, 0)),
      opex: round2(nonNeg(s.opex, 0)),
      advertising: round2(nonNeg(s.advertising, 0)),
      entertainment: round2(nonNeg(s.entertainment, 0)),
      wages: round2(nonNeg(s.wages, 0)),
      nonInvoice: round2(nonNeg(s.nonInvoice, 0)),
      priorLoss: round2(nonNeg(s.priorLoss, 0)),
      collectionMode: collectionMode,
      assessedRate: assessedRate,
      deemedLevyRate: deemedLevyRate,
      fixedMonthlySales: round2(nonNeg(s.fixedMonthlySales, 100000)),
      fixedMonthlyIIT: round2(nonNeg(s.fixedMonthlyIIT, 300)),
      smallLowProfit: s.smallLowProfit !== false,
      ownerNoOtherIncome: s.ownerNoOtherIncome !== false,
      ownerSocial: round2(nonNeg(s.ownerSocial, 0)),
      ownerSpecial: round2(nonNeg(s.ownerSpecial, 0)),
      // 核定征收率 / 定期定额是否按个体户减半口径计算（默认 true，由前端开关控制）
      halveLevyModes: s.halveLevyModes !== false
    };
  }

  function splitEqual(total) {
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

  function expandQuartersToMonths(qs) {
    var out = [];
    for (var i = 0; i < qs.length; i++) {
      var base = round2(qs[i] / 3);
      out.push(base, base, round2(qs[i] - base * 2));
    }
    return out;
  }

  function quartersFromMonths(ms) {
    var out = [];
    for (var i = 0; i < 4; i++) {
      out.push(round2(ms[i * 3] + ms[i * 3 + 1] + ms[i * 3 + 2]));
    }
    return out;
  }

  /* ---------- 核心计算 ---------- */

  function compute(rawState) {
    var s = normalizeState(rawState);
    var rate = RULES.vatRate;

    /* 1. 增值税与附加税费：按季汇总口径，或按月逐月判定（10 万元/月） */
    var quarters, monthUnits = null;
    if (s.filing === 'month') {
      monthUnits = s.months.map(function (m, i) {
        var u = vatUnit(m, s.specialRate, RULES.thresholds.month, s.cityRate);
        u.key = 'M' + (i + 1);
        u.label = (i + 1) + ' 月';
        u.monthIndex = i;
        u.filing = 'month';
        return u;
      });
      quarters = [0, 1, 2, 3].map(function (qi) {
        return aggregateMonthsToQuarter(monthUnits.slice(qi * 3, qi * 3 + 3), qi);
      });
    } else {
      quarters = s.quarters.map(function (q, i) {
        return quarterUnit(q, i, s.specialRate, s.cityRate);
      });
    }

    var vatTotal = round2(sum(quarters, function (q) { return q.vat; }));
    var cityTotal = round2(sum(quarters, function (q) { return q.city; }));
    var eduTotal = round2(sum(quarters, function (q) { return q.edu; }));
    var localEduTotal = round2(sum(quarters, function (q) { return q.localEdu; }));
    var surchargeTotal = round2(sum(quarters, function (q) { return q.surcharge; }));
    var vatExclTotal = round2(sum(quarters, function (q) { return q.vatExclTotal; }));
    var exemptExclTotal = round2(sum(quarters, function (q) { return q.exemptExcl; }));
    var taxableExclTotal = round2(sum(quarters, function (q) { return q.taxableExcl; }));
    var revenueIncl = round2(sum(quarters, function (q) { return q.revenueIncl; }));

    /* 2. 印花税（估算）：买卖合同时 0.3‰，小规模/个体户减半；餐饮服务收入本身不属买卖合同 */
    var noSalesStamp = s.industry === 'catering' || s.industry === 'entertainment';
    var stampBase = round2(s.purchase + (noSalesStamp ? 0 : (revenueIncl - vatTotal)));
    var stampDuty = round2(stampBase * RULES.stamp.contractRate * RULES.stamp.reduction);

    /* 3. 所得税共同口径：不含增值税收入 */
    var revenueForTax = round2(revenueIncl - vatTotal);
    var ordinaryDeductible = round2(s.purchase + s.opex);
    var entertainmentCap = round2(revenueForTax * RULES.limits.entertainmentRevenueCap);
    var entertainmentDeductible = round2(Math.min(s.entertainment * RULES.limits.entertainmentRate, entertainmentCap));
    var entertainmentDisallowed = round2(s.entertainment - entertainmentDeductible);
    var advertisingCap = round2(revenueForTax * RULES.limits.advertisingRevenueCap);
    var advertisingDeductible = round2(Math.min(s.advertising, advertisingCap));
    var advertisingCarryforward = round2(s.advertising - advertisingDeductible);

    var totalDeductible = round2(ordinaryDeductible + s.wages + entertainmentDeductible + advertisingDeductible + surchargeTotal + stampDuty);
    var profitBeforeLoss = round2(revenueForTax - totalDeductible);
    var usedLoss = round2(Math.min(s.priorLoss, Math.max(0, profitBeforeLoss)));
    var remainingLossCarry = round2(Math.max(0, s.priorLoss - usedLoss));
    var beforeOwner = Math.max(0, round2(profitBeforeLoss - usedLoss));

    var isBusiness = s.license !== 'company';
    // 投资者减除费用 6 万元、专项扣除等只在查账征收下扣除；
    // 核定应税所得率按“收入总额 × 应税所得率”计算应纳税所得额，不再减除上述费用。
    // 注意：这里按主体计算、不看当前选中的征收方式，保证“查账对照”基准不随所选方式漂移；
    // 是否计入由各征收方式自己的计算分支决定（仅查账使用）。
    var ownerDeductionInput = 0;
    if (isBusiness) {
      ownerDeductionInput = round2((s.ownerNoOtherIncome ? RULES.ownerBaseDeduction : 0) + s.ownerSocial + s.ownerSpecial);
    }

    /* 4. 查账征收视图 */
    var auditView;
    if (!isBusiness) {
      var cit = companyIncomeTax(beforeOwner, s.smallLowProfit);
      auditView = {
        taxableIncome: beforeOwner,
        taxableBeforeOwner: beforeOwner,
        ownerDeductionUsed: 0,
        baseTax: cit.baseTax,
        reduction: 0,
        incomeTax: cit.incomeTax,
        smallApplied: cit.smallApplied,
        rate: cit.rate,
        cliff: cit.cliff,
        bracket: cit.smallApplied ? '小型微利企业 · 实际税负 5%' : '企业所得税法定税率 25%'
      };
    } else {
      var ownerUsedAudit = round2(Math.min(ownerDeductionInput, beforeOwner));
      var taxableAudit = Math.max(0, round2(beforeOwner - ownerDeductionInput));
      var bizAudit = progressiveBusinessTax(taxableAudit, s.license);
      auditView = {
        taxableIncome: taxableAudit,
        taxableBeforeOwner: beforeOwner,
        ownerDeductionUsed: ownerUsedAudit,
        baseTax: bizAudit.baseTax,
        reduction: bizAudit.reduction,
        incomeTax: bizAudit.incomeTax,
        smallApplied: false,
        rate: bizAudit.marginalRate,
        cliff: false,
        bracket: bizAudit.bracket,
        halvingApplied: s.license === 'individual',
        halvingEligible: s.license === 'individual'
      };
    }

    /* 5. 选中征收方式下的所得税 */
    function calcBusinessForMode(mode) {
      if (mode === 'audit') {
        return {
          taxableIncome: auditView.taxableIncome,
          ownerDeductionUsed: auditView.ownerDeductionUsed,
          baseTax: auditView.baseTax,
          reduction: auditView.reduction,
          incomeTax: auditView.incomeTax,
          rate: auditView.rate,
          bracket: auditView.bracket,
          smallApplied: false,
          cliff: false,
          halvingApplied: auditView.halvingApplied,
          halvingEligible: auditView.halvingEligible
        };
      }
      if (mode === 'assessedRate') {
        // 核定应税所得率：应纳税所得额 = 不含税收入 × 应税所得率（不再扣除投资者减除费用）
        var deemedTaxable = Math.max(0, round2(revenueForTax * s.assessedRate));
        var biz = progressiveBusinessTax(deemedTaxable, s.license);
        return {
          taxableIncome: deemedTaxable,
          deemedTaxableRaw: deemedTaxable,
          ownerDeductionUsed: 0,
          baseTax: biz.baseTax,
          reduction: biz.reduction,
          incomeTax: biz.incomeTax,
          rate: biz.marginalRate,
          bracket: biz.bracket,
          smallApplied: false,
          cliff: false,
          halvingApplied: s.license === 'individual',
          halvingEligible: s.license === 'individual'
        };
      }
      if (mode === 'deemedLevy') {
        var levyBase = round2(revenueForTax * s.deemedLevyRate);
        var levyEligible = s.license === 'individual';
        var levyReduction = levyEligible && s.halveLevyModes ? round2(levyBase * RULES.businessIncomeTax.individualHalvingRate) : 0;
        return {
          taxableIncome: null,
          ownerDeductionUsed: 0,
          baseTax: levyBase,
          reduction: levyReduction,
          incomeTax: round2(Math.max(0, levyBase - levyReduction)),
          rate: s.deemedLevyRate,
          bracket: '按核定征收率',
          smallApplied: false,
          cliff: false,
          halvingApplied: levyEligible && s.halveLevyModes,
          halvingEligible: levyEligible
        };
      }
      // fixedQuota
      var fixedBase = round2(s.fixedMonthlyIIT * 12);
      var fixedEligible = s.license === 'individual';
      var fixedReduction = fixedEligible && s.halveLevyModes ? round2(fixedBase * RULES.businessIncomeTax.individualHalvingRate) : 0;
      return {
        taxableIncome: null,
        ownerDeductionUsed: 0,
        baseTax: fixedBase,
        reduction: fixedReduction,
        incomeTax: round2(Math.max(0, fixedBase - fixedReduction)),
        rate: 0,
        bracket: '定期定额 · 按核定税额',
        smallApplied: false,
        cliff: false,
        halvingApplied: fixedEligible && s.halveLevyModes,
        halvingEligible: fixedEligible
      };
    }

    var selected;
    if (!isBusiness) {
      selected = {
        taxableIncome: auditView.taxableIncome,
        ownerDeductionUsed: 0,
        baseTax: auditView.baseTax,
        reduction: 0,
        incomeTax: auditView.incomeTax,
        rate: auditView.rate,
        bracket: auditView.bracket,
        smallApplied: auditView.smallApplied,
        cliff: auditView.cliff
      };
    } else {
      selected = calcBusinessForMode(s.collectionMode);
    }

    /* 6. 征收方式对比（个体户 / 个独） */
    var modeCompare = [];
    if (isBusiness) {
      var modes = ['audit', 'assessedRate', 'deemedLevy'].concat(s.license === 'individual' ? ['fixedQuota'] : []);
      var labels = { audit: '查账征收', assessedRate: '核定应税所得率', deemedLevy: '核定征收率', fixedQuota: '定期定额' };
      modeCompare = modes.map(function (mode) {
        var view = calcBusinessForMode(mode);
        return {
          mode: mode,
          label: labels[mode],
          incomeTax: view.incomeTax,
          baseTax: view.baseTax,
          reduction: view.reduction,
          halvingApplied: !!view.halvingApplied,
          halvingEligible: !!view.halvingEligible,
          totalTax: round2(vatTotal + surchargeTotal + stampDuty + view.incomeTax),
          isCurrent: mode === s.collectionMode,
          quotaRisk: mode === 'fixedQuota' ? revenueIncl > s.fixedMonthlySales * 12 : false,
          quotaAnnual: round2(s.fixedMonthlySales * 12)
        };
      });
    }

    /* 7. 汇总 */
    var incomeTax = round2(selected.incomeTax);
    var totalTax = round2(vatTotal + surchargeTotal + stampDuty + incomeTax);
    var actualExpenses = round2(s.purchase + s.opex + s.advertising + s.entertainment + s.wages + s.nonInvoice);
    var surplus = round2(revenueIncl - actualExpenses - totalTax);
    var burdenRate = revenueIncl > 0 ? (totalTax / revenueIncl) * 100 : 0;

    var flags = {
      // 500 万上限按不含税应征增值税销售额判定（连续 12 个月口径的年度估算）
      overCeiling: vatExclTotal > RULES.vatSmallScaleCeiling,
      nearCeiling: vatExclTotal >= RULES.vatNearCeiling && vatExclTotal <= RULES.vatSmallScaleCeiling,
      riskCeiling: vatExclTotal >= RULES.vatRiskCeiling && vatExclTotal <= RULES.vatSmallScaleCeiling,
      hasFullQuarter: quarters.some(function (q) { return q.status === 'full' || (q.monthStatuses && q.monthStatuses.indexOf('full') >= 0); }),
      hasSpecialOnly: quarters.some(function (q) { return q.status === 'special' || (q.monthStatuses && q.monthStatuses.indexOf('special') >= 0); }),
      hasExemptQuarter: quarters.some(function (q) { return q.status === 'exempt' || (q.monthStatuses && q.monthStatuses.indexOf('exempt') >= 0); }),
      entertainmentOver: entertainmentDisallowed > 0.009,
      advertisingOver: advertisingCarryforward > 0.009,
      nonInvoice: s.nonInvoice > 0,
      citCliff: !isBusiness && selected.cliff,
      canAuditAdvice: !isBusiness || s.collectionMode === 'audit'
    };

    return {
      inputs: s,
      rules: RULES,
      vat: {
        quarters: quarters,
        monthUnits: monthUnits,
        rate: rate,
        thresholdQuarter: RULES.thresholds.quarter,
        thresholdMonth: RULES.thresholds.month,
        vatExclTotal: vatExclTotal,
        exemptExclTotal: exemptExclTotal,
        taxableExclTotal: taxableExclTotal,
        vatTotal: vatTotal,
        cityTotal: cityTotal,
        eduTotal: eduTotal,
        localEduTotal: localEduTotal,
        surchargeTotal: surchargeTotal,
        specialShare: s.specialRate,
        filing: s.filing
      },
      stamp: {
        base: stampBase,
        rate: RULES.stamp.contractRate,
        reduction: RULES.stamp.reduction,
        amount: stampDuty
      },
      income: {
        type: isBusiness ? 'business' : 'cit',
        collectionMode: s.collectionMode,
        revenueForTax: revenueForTax,
        ordinaryDeductible: ordinaryDeductible,
        wages: s.wages,
        entertainmentActual: s.entertainment,
        entertainmentCap: entertainmentCap,
        entertainmentDeductible: entertainmentDeductible,
        entertainmentDisallowed: entertainmentDisallowed,
        advertisingActual: s.advertising,
        advertisingCap: advertisingCap,
        advertisingDeductible: advertisingDeductible,
        advertisingCarryforward: advertisingCarryforward,
        surchargeTotal: surchargeTotal,
        stampDuty: stampDuty,
        totalDeductible: totalDeductible,
        profitBeforeLoss: profitBeforeLoss,
        priorLoss: s.priorLoss,
        usedLoss: usedLoss,
        remainingLossCarry: remainingLossCarry,
        ownerDeductionInput: ownerDeductionInput,
        ownerDeductionUsed: selected.ownerDeductionUsed,
        deemedTaxableRaw: selected.deemedTaxableRaw,
        taxableBeforeOwner: auditView.taxableBeforeOwner,
        taxableIncome: selected.taxableIncome,
        baseTax: selected.baseTax,
        reduction: selected.reduction,
        incomeTax: incomeTax,
        rate: selected.rate,
        bracket: selected.bracket,
        smallApplied: selected.smallApplied,
        cliff: selected.cliff,
        audit: auditView,
        selected: selected,
        modeCompare: modeCompare
      },
      totals: {
        revenueIncl: revenueIncl,
        revenueExVat: revenueForTax,
        vat: vatTotal,
        surcharge: surchargeTotal,
        stamp: stampDuty,
        incomeTax: incomeTax,
        totalTax: totalTax,
        actualExpenses: actualExpenses,
        surplus: surplus,
        burdenRate: burdenRate,
        monthlyTax: round2(totalTax / 12)
      },
      flags: flags
    };
  }

  /* ---------- 节税试算：新增普通合规成本票后的所得税 ---------- */

  function taxWithExtraCost(rawState, extraCost) {
    var res = compute(rawState);
    var s = res.inputs;
    var isBusiness = s.license !== 'company';
    if (isBusiness && s.collectionMode !== 'audit') return null;

    var x = round2(nonNeg(extraCost, 0));
    var base = res.income.audit;
    var newBeforeOwner = Math.max(0, round2(base.taxableBeforeOwner - x));
    var ownerDed = res.income.ownerDeductionInput;
    var ownerUsed = round2(Math.min(ownerDed, newBeforeOwner));
    var newTaxable = Math.max(0, round2(newBeforeOwner - ownerDed));

    var view;
    if (!isBusiness) {
      var cit = companyIncomeTax(newTaxable, s.smallLowProfit);
      view = { incomeTax: cit.incomeTax, baseTax: cit.baseTax, reduction: 0, rate: cit.rate, bracket: cit.smallApplied ? '小型微利企业 · 实际税负 5%' : '企业所得税法定税率 25%', smallApplied: cit.smallApplied, cliff: cit.cliff };
    } else {
      var biz = progressiveBusinessTax(newTaxable, s.license);
      view = { incomeTax: biz.incomeTax, baseTax: biz.baseTax, reduction: biz.reduction, rate: biz.marginalRate, bracket: biz.bracket, smallApplied: false, cliff: false };
    }

    return {
      extraCost: x,
      taxableBeforeOwner: newBeforeOwner,
      ownerDeductionUsed: ownerUsed,
      taxableIncome: newTaxable,
      incomeTax: view.incomeTax,
      baseTax: view.baseTax,
      reduction: view.reduction,
      rate: view.rate,
      bracket: view.bracket,
      smallApplied: view.smallApplied,
      cliff: view.cliff,
      saved: round2(res.income.incomeTax - view.incomeTax),
      totalTax: round2(res.totals.vat + res.totals.surcharge + res.totals.stamp + view.incomeTax)
    };
  }

  function marginalSaving(rawState, extraCost) {
    var res = compute(rawState);
    var add = extraCost === undefined ? 10000 : nonNeg(extraCost, 10000);
    var next = taxWithExtraCost(rawState, add);
    if (!next) return null;
    return {
      extraCost: round2(add),
      saved: round2(res.totals.incomeTax - next.incomeTax),
      newIncomeTax: next.incomeTax,
      newTaxableIncome: next.taxableIncome,
      marginalRate: add > 0 ? ((res.totals.incomeTax - next.incomeTax) / add) * 100 : 0,
      view: next
    };
  }

  function requiredInvoiceForTarget(rawState, targetTaxable) {
    var res = compute(rawState);
    var isBusiness = res.inputs.license !== 'company';
    if (isBusiness && res.inputs.collectionMode !== 'audit') return null;
    var current = res.totals.incomeTax;
    var currentTaxable = res.income.taxableIncome;
    var target = Math.max(0, round2(nonNeg(targetTaxable, 0)));
    var required = Math.max(0, round2(currentTaxable - target));
    var next = taxWithExtraCost(rawState, required);
    return {
      targetTaxable: target,
      requiredInvoice: required,
      currentTaxable: currentTaxable,
      newTaxableIncome: next.taxableIncome,
      currentIncomeTax: current,
      newIncomeTax: next.incomeTax,
      saving: round2(current - next.incomeTax),
      alreadyReached: target >= currentTaxable,
      view: next
    };
  }

  /* ---------- 导出 ---------- */

  var api = {
    RULES: RULES,
    compute: compute,
    normalizeState: normalizeState,
    taxWithExtraCost: taxWithExtraCost,
    marginalSaving: marginalSaving,
    requiredInvoiceForTarget: requiredInvoiceForTarget,
    progressiveBusinessTax: progressiveBusinessTax,
    companyIncomeTax: companyIncomeTax,
    round2: round2
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.TaxEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
