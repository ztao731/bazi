/* 八字排盘 - 核心计算模块（浏览器/Node 通用）
 * 依赖全局 TAIBU (taibu-core bundle)
 */
(function (global) {
  'use strict';
  var TB = global.TAIBU;
  if (!TB) throw new Error('TAIBU bundle 未加载');

  var GANS = '甲乙丙丁戊己庚辛壬癸';
  var ZHIS = '子丑寅卯辰巳午未申酉戌亥';
  var POS = ['年柱', '月柱', '日柱', '时柱'];
  var KEYS = ['year', 'month', 'day', 'hour'];
  var STEM_ELE = {'甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水'};
  var BRANCH_ELE = {'子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水'};
  var ELE_COLORS = {'金':'#f0c040','木':'#3fb950','水':'#58a6ff','火':'#f85149','土':'#e88830'};

  // 天干五合（甲己合土、乙庚合金、丙辛合水、丁壬合木、戊癸合火）
  var GAN_HE = [['甲','己','土'],['乙','庚','金'],['丙','辛','水'],['丁','壬','木'],['戊','癸','火']];
  // 天干相冲（甲庚、乙辛、丙壬、丁癸）
  var GAN_CHONG = [['甲','庚'],['乙','辛'],['丙','壬'],['丁','癸']];
  // 地支六破（子酉、卯午、辰丑、未戌、寅亥、巳申）
  var ZHI_PO = {'子':'酉','酉':'子','卯':'午','午':'卯','辰':'丑','丑':'辰','未':'戌','戌':'未','寅':'亥','亥':'寅','巳':'申','申':'巳'};
  // 地支三会
  var SAN_HUI = [
    {branches:['寅','卯','辰'], element:'木'},
    {branches:['巳','午','未'], element:'火'},
    {branches:['申','酉','戌'], element:'金'},
    {branches:['亥','子','丑'], element:'水'}
  ];
  // 自刑地支
  var ZIXING = ['辰','午','酉','亥'];

  function ec(c) { return ELE_COLORS[STEM_ELE[c] || BRANCH_ELE[c]] || '#888'; }
  function eb(c) { return (ELE_COLORS[STEM_ELE[c] || BRANCH_ELE[c]] || '#888') + '22'; }

  function isValidGanZhi(gan, zhi) {
    return GANS.indexOf(gan) >= 0 && ZHIS.indexOf(zhi) >= 0 && (GANS.indexOf(gan) % 2 === ZHIS.indexOf(zhi) % 2);
  }

  function findPairs(list, a, b) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)) return p;
    }
    return null;
  }

  function isGanChong(a, b) { return !!findPairs(GAN_CHONG, a, b); }

  // 三刑对判定：返回 {name, full:boolean} 或 null
  function xingPair(a, b) {
    for (var i = 0; i < TB.XIANG_XING.length; i++) {
      var g = TB.XIANG_XING[i];
      if (g.combination.length >= 2 && g.combination.indexOf(a) >= 0 && g.combination.indexOf(b) >= 0) {
        return { name: g.name, combination: g.combination, full: g.combination.length === 3 };
      }
    }
    return null;
  }

  // 太岁标签（流年支 vs 年支）
  function taiSuiTags(zhi, yearBranch) {
    var tags = [];
    if (zhi === yearBranch) tags.push('值太岁');
    if (TB.LIU_CHONG[zhi] === yearBranch) tags.push('冲太岁');
    if (TB.XIANG_HAI[zhi] === yearBranch) tags.push('害太岁');
    if (ZHI_PO[zhi] === yearBranch) tags.push('破太岁');
    if (TB.LIU_HE[zhi] === yearBranch) tags.push('合太岁');
    if (xingPair(zhi, yearBranch)) tags.push('刑太岁');
    for (var i = 0; i < TB.SAN_HE.length; i++) {
      var g = TB.SAN_HE[i];
      if (zhi !== yearBranch && g.branches.indexOf(zhi) >= 0 && g.branches.indexOf(yearBranch) >= 0) {
        tags.push('三合太岁'); break;
      }
    }
    return tags;
  }

  // 一个干支 与 参照柱们 的全部关系（天干五合/相冲 + 地支六合/六冲/三合/半合/三会/三刑/自刑/六害/六破/伏吟）
  // refs: [{label, stem, branch}]
  function relationsToRefs(gan, zhi, refs) {
    var items = [];
    var idx = {};
    function add(kind, text, where) {
      if (Object.prototype.hasOwnProperty.call(idx, text)) {
        var it = items[idx[text]];
        if (it.wheres.indexOf(where) < 0) it.wheres.push(where);
        return;
      }
      idx[text] = items.length;
      items.push({ kind: kind, text: text, wheres: [where] });
    }

    // ---- 天干 ----
    for (var i = 0; i < refs.length; i++) {
      var r = refs[i];
      if (!r.stem || r.stem === gan) continue;
      var he = findPairs(GAN_HE, gan, r.stem);
      if (he) add('he', he[0] + he[1] + '合化' + he[2], r.label + '干');
      else if (isGanChong(gan, r.stem)) add('chong', gan + r.stem + '相冲', r.label + '干');
    }

    // ---- 地支（逐一对照） ----
    var refBranches = refs.map(function (x) { return x.branch; });
    var allSet = {};
    refs.forEach(function (x) { allSet[x.branch] = true; });
    allSet[zhi] = true;

    for (var j = 0; j < refs.length; j++) {
      var q = refs[j];
      var b = q.branch;
      if (!b) continue;
      var where = '与' + q.label;
      if (b === zhi) {
        if (ZIXING.indexOf(zhi) >= 0) add('xing', zhi + zhi + '自刑', where);
        else add('other', zhi + zhi + '伏吟', where);
        continue;
      }
      if (TB.LIU_HE[zhi] === b) add('he', zhi + b + '六合化' + TB.LIU_HE_HUA[zhi], where);
      if (TB.LIU_CHONG[zhi] === b) add('chong', zhi + b + '相冲', where);
      if (TB.XIANG_HAI[zhi] === b) add('hai', zhi + b + '相害', where);
      if (ZHI_PO[zhi] === b) add('po', zhi + b + '相破', where);
      var xp = xingPair(zhi, b);
      if (xp) {
        if (xp.full) {
          // 三刑全（三支同在）时单独在下面按组合给出，此处只给两字刑
          add('xing', xp.combination.filter(function(x){return x===zhi||x===b;}).join('') + '相刑（' + xp.name + '）', where);
        } else {
          add('xing', xp.combination.join('') + '相刑（' + xp.name + '）', where);
        }
      }
    }

    // ---- 三合 / 半合 ----
    for (var k = 0; k < TB.SAN_HE.length; k++) {
      var sh = TB.SAN_HE[k];
      if (sh.branches.indexOf(zhi) < 0) continue;
      var present = sh.branches.filter(function (x) { return allSet[x]; });
      var others = sh.branches.filter(function (x) { return x !== zhi; });
      var otherRefLabels = refs.filter(function (x) { return others.indexOf(x.branch) >= 0; }).map(function (x) { return x.label; });
      var otherPresent = others.filter(function (x) { return refBranches.indexOf(x) >= 0; });
      if (otherPresent.length === 2) {
        add('he', sh.branches.join('') + '三合' + sh.element, '与' + otherRefLabels.join('、'));
      } else if (otherPresent.length === 1) {
        var missing = others.filter(function (x) { return otherPresent.indexOf(x) < 0; })[0];
        add('he', [zhi].concat(otherPresent).join('') + '半合' + sh.element + '（缺' + missing + '）', '与' + otherRefLabels.join('、'));
      }
    }

    // ---- 三会 ----
    for (var m = 0; m < SAN_HUI.length; m++) {
      var hui = SAN_HUI[m];
      if (hui.branches.indexOf(zhi) < 0) continue;
      var o2 = hui.branches.filter(function (x) { return x !== zhi; });
      if (o2.every(function (x) { return refBranches.indexOf(x) >= 0; })) {
        add('he', hui.branches.join('') + '三会' + hui.element + '局', '与' + refs.filter(function (x) { return o2.indexOf(x.branch) >= 0; }).map(function (x) { return x.label; }).join('、'));
      }
    }

    // ---- 三刑全 ----
    for (var n = 0; n < TB.XIANG_XING.length; n++) {
      var gx = TB.XIANG_XING[n];
      if (gx.combination.length !== 3) continue;
      if (gx.combination.indexOf(zhi) < 0) continue;
      if (gx.combination.every(function (x) { return allSet[x]; })) {
        add('xing', gx.combination.join('') + '三刑全（' + gx.name + '）', '三支俱全');
      }
    }

    return items;
  }

  // 原局四柱的冲合刑害破组合分析
  function analyzeNatal(fp) {
    var P = KEYS.map(function (k, i) { return { label: POS[i], stem: fp[k].stem, branch: fp[k].branch }; });
    var out = { he: [], chong: [], xing: [], hai: [], po: [], other: [] };
    var seen = {};
    function add(cat, text, where) {
      var key = cat + '|' + text + '|' + where;
      if (seen[key]) return;
      seen[key] = 1;
      out[cat].push({ text: text, where: where });
    }

    // 天干对
    for (var i = 0; i < 4; i++) {
      for (var j = i + 1; j < 4; j++) {
        var a = P[i].stem, b = P[j].stem;
        if (a === b) continue;
        var he = findPairs(GAN_HE, a, b);
        var w = P[i].label + '干 × ' + P[j].label + '干';
        if (he) add('he', he[0] + he[1] + '合化' + he[2], w);
        else if (isGanChong(a, b)) add('chong', a + b + '相冲', w);
      }
    }

    // 地支
    var bset = {};
    P.forEach(function (p) { bset[p.branch] = true; });
    var fullXing = TB.XIANG_XING.filter(function (g) {
      return g.combination.length === 3 && g.combination.every(function (x) { return bset[x]; });
    });

    for (var m = 0; m < 4; m++) {
      for (var n = m + 1; n < 4; n++) {
        var x = P[m].branch, y = P[n].branch;
        var wb = P[m].label + '支 × ' + P[n].label + '支';
        if (x === y) {
          if (ZIXING.indexOf(x) >= 0) add('xing', x + y + '自刑', wb);
          else add('other', x + y + '伏吟', wb);
          continue;
        }
        if (TB.LIU_HE[x] === y) add('he', TB.LIU_HE_HUA[x] ? (x + y + '六合化' + TB.LIU_HE_HUA[x]) : (x + y + '六合'), wb);
        if (TB.LIU_CHONG[x] === y) add('chong', x + y + '相冲', wb);
        if (TB.XIANG_HAI[x] === y) add('hai', x + y + '相害', wb);
        if (ZHI_PO[x] === y) add('po', x + y + '相破', wb);
        for (var t = 0; t < TB.XIANG_XING.length; t++) {
          var g = TB.XIANG_XING[t];
          if (g.combination.length >= 2 && g.combination.indexOf(x) >= 0 && g.combination.indexOf(y) >= 0) {
            if (g.combination.length === 3 && fullXing.indexOf(g) >= 0) continue; // 由三刑全统一显示
            add('xing', g.combination.filter(function (z) { return z === x || z === y; }).join('') + '相刑（' + g.name + '）', wb);
          }
        }
      }
    }

    // 三刑全
    fullXing.forEach(function (g) {
      var labels = P.filter(function (p) { return g.combination.indexOf(p.branch) >= 0; }).map(function (p) { return p.label + '支'; });
      add('xing', g.combination.join('') + '三刑全（' + g.name + '）', labels.join('、'));
    });

    // 三合 / 半合
    TB.SAN_HE.forEach(function (g) {
      var present = g.branches.filter(function (x) { return bset[x]; });
      if (present.length === 3) {
        var labels = P.filter(function (p) { return g.branches.indexOf(p.branch) >= 0; }).map(function (p) { return p.label + '支'; });
        add('he', g.branches.join('') + '三合' + g.element, labels.join('、'));
      } else if (present.length === 2) {
        var missing = g.branches.filter(function (x) { return present.indexOf(x) < 0; })[0];
        var labels2 = P.filter(function (p) { return present.indexOf(p.branch) >= 0; }).map(function (p) { return p.label + '支'; });
        add('he', present.join('') + '半合' + g.element + '（缺' + missing + '）', labels2.join('、'));
      }
    });

    // 三会
    SAN_HUI.forEach(function (g) {
      if (g.branches.every(function (x) { return bset[x]; })) {
        var labels = P.filter(function (p) { return g.branches.indexOf(p.branch) >= 0; }).map(function (p) { return p.label + '支'; });
        add('he', g.branches.join('') + '三会' + g.element + '局', labels.join('、'));
      }
    });

    return out;
  }

  function hsFor(branch, dayMaster) {
    var list = TB.HIDDEN_STEM_DETAILS[branch] || [];
    return list.map(function (h) {
      return { stem: h.stem, qiType: h.qiType, tenGod: TB.calculateTenGod(dayMaster, h.stem) };
    });
  }

  // 生成 10 个大运（库给 9 个，第 10 个按顺/逆补足），每个大运带 10 个流年
  function buildDayun(dy, dayMaster) {
    var list = (dy.list || []).slice(0, 10).map(function (d, i) {
      return {
        idx: i,
        startYear: d.startYear,
        startAge: d.startAge,
        endYear: d.startYear + 9,
        endAge: d.startAge + 9,
        ganZhi: d.ganZhi,
        stem: d.stem,
        branch: d.branch,
        tenGod: d.tenGod,
        branchTenGod: d.branchTenGod,
        hiddenStems: d.hiddenStems && d.hiddenStems.length ? d.hiddenStems : hsFor(d.branch, dayMaster),
        naYin: d.naYin,
        diShi: d.diShi,
        shenSha: d.shenSha || [],
        liunianList: (d.liunianList || []).map(function (l) {
          return {
            year: l.year, age: l.age, ganZhi: l.ganZhi, gan: l.gan, zhi: l.zhi,
            tenGod: l.tenGod, nayin: l.nayin,
            hiddenStems: l.hiddenStems && l.hiddenStems.length ? l.hiddenStems : hsFor(l.zhi, dayMaster),
            diShi: l.diShi, shenSha: l.shenSha || []
          };
        })
      };
    });

    var dir = dy.direction === 'forward' ? 1 : -1;
    while (list.length < 10) {
      var last = list[list.length - 1];
      var stem = GANS[(GANS.indexOf(last.stem) + dir + 10) % 10];
      var branch = ZHIS[(ZHIS.indexOf(last.branch) + dir + 12) % 12];
      var nd = {
        idx: list.length,
        startYear: last.startYear + 10,
        startAge: last.startAge + 10,
        endYear: last.startYear + 19,
        endAge: last.startAge + 19,
        ganZhi: stem + branch,
        stem: stem,
        branch: branch,
        tenGod: TB.calculateTenGod(dayMaster, stem),
        hiddenStems: hsFor(branch, dayMaster),
        naYin: TB.NA_YIN_TABLE[stem + branch] || '',
        diShi: TB.getDiShi(dayMaster, branch),
        shenSha: [],
        liunianList: []
      };
      for (var k = 0; k < 10; k++) {
        var y = nd.startYear + k;
        var g = GANS[((y - 4) % 10 + 10) % 10];
        var z = ZHIS[((y - 4) % 12 + 12) % 12];
        nd.liunianList.push({
          year: y, age: nd.startAge + k, ganZhi: g + z, gan: g, zhi: z,
          tenGod: TB.calculateTenGod(dayMaster, g),
          nayin: TB.NA_YIN_TABLE[g + z] || '',
          hiddenStems: hsFor(z, dayMaster),
          diShi: TB.getDiShi(dayMaster, z),
          shenSha: []
        });
      }
      list.push(nd);
    }
    return list;
  }

  // 由 input 组装完整命盘数据
  function buildChart(input, meta) {
    var bz = TB.calculateBazi(input);
    var dy = TB.calculateBaziDayun(input);
    var five = TB.calculateBaziFiveElementsStats(bz.fourPillars);
    var fp = bz.fourPillars;
    var dm = bz.dayMaster;
    var refs4 = KEYS.map(function (k, i) {
      return { label: POS[i], stem: fp[k].stem, branch: fp[k].branch };
    });
    var yearBranch = fp.year.branch;

    var dayun = buildDayun(dy, dm);
    dayun.forEach(function (d) {
      d.relations = relationsToRefs(d.stem, d.branch, refs4);
      d.liunianList.forEach(function (ln) {
        var refs = refs4.concat([{ label: '大运', stem: d.stem, branch: d.branch }]);
        ln.relations = relationsToRefs(ln.gan, ln.zhi, refs);
        ln.taiSui = taiSuiTags(ln.zhi, yearBranch);
      });
    });

    return {
      input: input,
      meta: meta || {},
      dayMaster: dm,
      gender: bz.gender,
      bz: bz,
      five: five,
      natal: analyzeNatal(fp),
      dayun: dayun,
      dayunInfo: {
        startAge: dy.startAge,
        startAgeDetail: dy.startAgeDetail,
        direction: dy.direction,
        startSolar: dy.startSolar
      }
    };
  }

  // ---------- 八字输入模式：四柱 -> 参考出生时间 ----------
  function parseDT(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(s || '');
    if (!m) return null;
    return {
      y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5],
      abs: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000
    };
  }

  function dtFromAbs(absMin) {
    var dt = new Date(absMin * 60000);
    return {
      y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate(),
      h: dt.getUTCHours(), mi: dt.getUTCMinutes()
    };
  }

  function pillarsOfInput(input) {
    var b = TB.calculateBazi(input);
    var fp = b.fourPillars;
    return fp.year.stem + fp.year.branch + fp.month.stem + fp.month.branch + fp.day.stem + fp.day.branch + fp.hour.stem + fp.hour.branch;
  }

  function inputFromCandidate(cand, gender) {
    var w = cand.timeWindow || {};
    var s = parseDT(w.start), e = parseDT(w.end);
    if (s && e) {
      var mid = dtFromAbs(Math.round((s.abs + e.abs) / 2));
      return { birthYear: mid.y, birthMonth: mid.mo, birthDay: mid.d, birthHour: mid.h, birthMinute: mid.mi, gender: gender, calendarType: 'solar' };
    }
    if (cand.nextCall && cand.nextCall.arguments) {
      var a = Object.assign({}, cand.nextCall.arguments, { gender: gender });
      return a;
    }
    var sun = parseDT(cand.solarText);
    if (sun) return { birthYear: sun.y, birthMonth: sun.mo, birthDay: sun.d, birthHour: sun.h, birthMinute: sun.mi, gender: gender, calendarType: 'solar' };
    return null;
  }

  // opts: { pillars:[年柱,月柱,日柱,时柱] 各为2字字符串, gender:'male'|'female', yearHint?:number }
  // 返回 Promise<{chart, meta}>
  function resolveFromPillars(opts) {
    var ps = opts.pillars;
    for (var i = 0; i < 4; i++) {
      if (!ps[i] || ps[i].length !== 2 || !isValidGanZhi(ps[i][0], ps[i][1])) {
        return Promise.reject(new Error('「' + (ps[i] || '') + '」不是合法的干支组合（干支阴阳需相配）'));
      }
    }
    var target = ps.join('');
    var nowY = new Date().getFullYear();
    var startYear = 1900, endYear = nowY;
    if (opts.yearHint) {
      var yh = parseInt(opts.yearHint, 10);
      if (yh >= 1850 && yh <= 2100) { startYear = yh - 1; endYear = yh + 1; }
    }
    var req = {
      yearPillar: ps[0], monthPillar: ps[1], dayPillar: ps[2], hourPillar: ps[3],
      startYear: startYear, endYear: endYear
    };
    return Promise.resolve(TB.resolveBaziPillars(req)).then(function (res) {
      if (!res || !res.count) {
        throw new Error('未在 ' + startYear + '–' + endYear + ' 年间找到与这组八字对应的出生时间，请检查四柱是否输入正确' + (opts.yearHint ? '，或核对出生年份' : ''));
      }
      // 取最近的候选（年份最大）
      var cands = res.candidates.slice().sort(function (a, b) {
        var sa = parseDT(a.solarText) ? parseDT(a.solarText).abs : 0;
        var sb = parseDT(b.solarText) ? parseDT(b.solarText).abs : 0;
        return sb - sa;
      });
      var chosen = null, input = null;
      for (var i = 0; i < cands.length; i++) {
        var inp = inputFromCandidate(cands[i], opts.gender);
        if (!inp) continue;
        try {
          if (pillarsOfInput(inp) === target) { chosen = cands[i]; input = inp; break; }
        } catch (e) { /* try next */ }
      }
      if (!input) {
        // 兜底：使用 resolver 给出的 nextCall 参数
        for (var j = 0; j < cands.length; j++) {
          var c = cands[j];
          if (c.nextCall && c.nextCall.arguments) {
            var a = Object.assign({}, c.nextCall.arguments, { gender: opts.gender });
            try { if (pillarsOfInput(a) === target) { chosen = c; input = a; break; } } catch (e2) {}
          }
        }
      }
      if (!input) throw new Error('这组八字无法反推出可靠的出生时间，请检查四柱');
      var meta = {
        mode: 'pillars',
        pillars: ps.slice(),
        candidate: chosen,
        candidateCount: res.count,
        candidates: cands.map(function (c) { return { solarText: c.solarText, lunarText: c.lunarText }; })
      };
      return { chart: buildChart(input, meta), meta: meta };
    });
  }

  // 出生时间模式
  function chartFromBirthTime(opts) {
    var input = {
      birthYear: opts.year, birthMonth: opts.month, birthDay: opts.day,
      birthHour: opts.hour, birthMinute: opts.minute || 0,
      gender: opts.gender || 'male', calendarType: opts.calendarType || 'solar'
    };
    return buildChart(input, { mode: 'birth' });
  }

  global.BaiCore = {
    TB: TB,
    GANS: GANS, ZHIS: ZHIS, POS: POS,
    STEM_ELE: STEM_ELE, BRANCH_ELE: BRANCH_ELE, ELE_COLORS: ELE_COLORS,
    ec: ec, eb: eb,
    isValidGanZhi: isValidGanZhi,
    relationsToRefs: relationsToRefs,
    analyzeNatal: analyzeNatal,
    taiSuiTags: taiSuiTags,
    buildChart: buildChart,
    chartFromBirthTime: chartFromBirthTime,
    resolveFromPillars: resolveFromPillars
  };
})(typeof window !== 'undefined' ? window : globalThis);
