/* 八字排盘 - 页面逻辑与渲染 */
(function () {
  'use strict';
  var C = window.BaiCore;
  var ec = C.ec, eb = C.eb;
  var state = { chart: null };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }

  // 地支十神（本气藏干对应的十神）
  function branchGod(item) {
    if (item.branchTenGod) return item.branchTenGod;
    var hs = item.hiddenStems || [];
    for (var i = 0; i < hs.length; i++) { if (hs[i].qiType === '本气') return hs[i].tenGod; }
    return hs.length ? hs[0].tenGod : '';
  }

  /* ================= 排盘记录（localStorage） ================= */
  var REC_KEY = 'bazi_records_v1';

  function loadRecords() {
    try {
      var arr = JSON.parse(localStorage.getItem(REC_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveRecords(arr) {
    try { localStorage.setItem(REC_KEY, JSON.stringify(arr.slice(0, 200))); } catch (e) {}
  }
  function pillarsStr(chart) {
    var fp = chart.bz.fourPillars;
    return ['year', 'month', 'day', 'hour'].map(function (k) { return fp[k].stem + fp[k].branch; }).join(' ');
  }
  function makeRecord(name, payload, chart) {
    var meta = chart.meta || {};
    var birthText = '';
    if (payload.mode === 'birth') {
      var b = payload.birth;
      birthText = (b.calendarType === 'lunar' ? '农历 ' : '公历 ') +
        b.year + '-' + pad(b.month) + '-' + pad(b.day) + ' ' + pad(b.hour) + ':' + pad(b.minute || 0);
    } else if (meta.candidate && meta.candidate.solarText) {
      birthText = '四柱反推 ' + meta.candidate.solarText;
    }
    return {
      id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: (name || '').trim() || '未命名',
      savedAt: Date.now(),
      mode: payload.mode,
      gender: chart.gender,
      pillars: pillarsStr(chart),
      dayMaster: chart.dayMaster,
      birthText: birthText,
      payload: payload
    };
  }
  function upsertRecord(rec) {
    var arr = loadRecords().filter(function (r) {
      return !(r.name === rec.name && r.gender === rec.gender && r.pillars === rec.pillars);
    });
    arr.unshift(rec);
    saveRecords(arr);
  }
  function fmtTime(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function pillarColors(str) {
    return String(str || '').split(' ').map(function (gz) {
      if (gz.length < 2) return esc(gz);
      return '<span style="color:' + ec(gz[0]) + '">' + esc(gz[0]) + '</span><span style="color:' + ec(gz[1]) + '">' + esc(gz[1]) + '</span>';
    }).join(' ');
  }
  function renderRecords() {
    var list = $('#rec-list'), cnt = $('#rec-count');
    if (!list) return;
    var arr = loadRecords();
    if (cnt) cnt.textContent = arr.length ? '共 ' + arr.length + ' 条' : '';
    if (!arr.length) {
      list.innerHTML = '<div class="rec-empty">暂无记录。填好姓名并「排盘」后会自动保存在这里，下次点一条即可重新调出回看。</div>';
      return;
    }
    list.innerHTML = arr.map(function (r) {
      return '<div class="rec-item" data-id="' + esc(r.id) + '">' +
        '<div class="rec-main">' +
        '<div class="rec-top"><span class="rec-name">' + esc(r.name) + '</span>' +
        '<span class="rec-tag">' + (r.gender === 'male' ? '男' : '女') + '</span>' +
        '<span class="rec-tag">' + (r.mode === 'pillars' ? '按八字直排' : '按出生时间') + '</span></div>' +
        '<div class="rec-pillars">' + pillarColors(r.pillars) + '</div>' +
        '<div class="rec-sub">' + esc(r.birthText || '') + ' · 日主 ' + esc(r.dayMaster || '') + ' · 保存于 ' + fmtTime(r.savedAt) + '</div>' +
        '</div>' +
        '<button type="button" class="rec-del" data-act="del" title="删除这条记录">🗑 删除</button>' +
        '</div>';
    }).join('');
  }
  function openRecord(rec) {
    if (rec.mode === 'birth') {
      try {
        showResult(C.chartFromBirthTime(rec.payload.birth));
      } catch (e) {
        showErr('读取记录失败: ' + (e && e.message ? e.message : e));
      }
    } else if (rec.mode === 'pillars') {
      setBusy(true);
      C.resolveFromPillars({
        pillars: rec.payload.pillars,
        gender: rec.payload.gender,
        yearHint: rec.payload.yearHint || null
      }).then(function (res) {
        setBusy(false);
        showResult(res.chart);
      }).catch(function (e) {
        setBusy(false);
        showErr('读取记录失败: ' + (e && e.message ? e.message : String(e)));
      });
    }
  }

  var KIND_COLOR = {
    he: '#3fb950', '三合': '#3fb950', '半合': '#3fb950', '会': '#3fb950',
    chong: '#f85149', xing: '#bc8cff', hai: '#e3b341', po: '#58a6ff', other: '#8b949e'
  };

  function shortWheres(ws) {
    return (ws || []).map(function (w) {
      return String(w).replace(/^与/, '').replace(/柱/g, '');
    }).join('·');
  }

  function relChip(r, compact) {
    var c = KIND_COLOR[r.kind] || '#8b949e';
    var wh = r.wheres || [];
    var full = r.text + (wh.length ? '（' + wh.join('、') + '）' : '');
    var inner = esc(r.text) + (wh.length ? '<small>' + esc(compact ? shortWheres(wh) : wh.join('、')) + '</small>' : '');
    return '<span class="rchip" style="color:' + c + ';border-color:' + c + '55" title="' + esc(full) + '">' + inner + '</span>';
  }

  /* ================= 结果页渲染 ================= */

  function renderNatalCombos(natal) {
    var cats = [
      ['he', '合', '#3fb950'],
      ['chong', '冲', '#f85149'],
      ['xing', '刑', '#bc8cff'],
      ['hai', '害', '#e3b341'],
      ['po', '破', '#58a6ff'],
      ['other', '伏吟', '#8b949e']
    ];
    var total = cats.reduce(function (a, c) { return a + natal[c[0]].length; }, 0);
    if (!total) {
      return '<div class="cd"><h2>⚡ 冲合刑害破 · 组合提示</h2><div class="empty">此八字四柱之间未见明显的冲合刑害破组合</div></div>';
    }
    var sum = cats.filter(function (c) { return natal[c[0]].length; }).map(function (c) {
      return '<span style="color:' + c[2] + ';border-color:' + c[2] + '55">' + c[1] + ' ' + natal[c[0]].length + '</span>';
    }).join('');
    var groups = cats.filter(function (c) { return natal[c[0]].length; }).map(function (c) {
      var chips = natal[c[0]].map(function (it) {
        return '<div class="chip" style="border-color:' + c[2] + '44"><b style="color:' + c[2] + '">' + esc(it.text) + '</b><small>' + esc(it.where) + '</small></div>';
      }).join('');
      return '<div class="cgrp"><div class="cgl" style="color:' + c[2] + ';border:1px solid ' + c[2] + '55;background:' + c[2] + '14">' + c[1] + '</div><div class="cchips">' + chips + '</div></div>';
    }).join('');
    return '<div class="cd"><h2>⚡ 冲合刑害破 · 组合提示</h2>' +
      '<div class="csum">' + sum + '</div>' + groups +
      '<div class="hint" style="margin-top:10px">以上为四柱（年柱·月柱·日柱·时柱）内部形成的天干五合/相冲、地支六合/六冲/三合/半合/三会/三刑/自刑/六害/六破及伏吟组合。点选下方“大运·流年”时，会同时提示大运、流年与原局形成的关系。</div>' +
      '</div>';
  }

  function renderDayunDetail(chart, i) {
    var d = chart.dayun[i];
    if (!d) return '';
    var curYear = new Date().getFullYear();
    var hs = (d.hiddenStems || []).map(function (h) {
      return '<span style="color:' + ec(h.stem) + ';font-weight:bold">' + esc(h.stem) + '</span>' +
        '<span style="color:#7d8590;font-size:0.85em">' + esc(h.tenGod) + (h.qiType ? '·' + esc(h.qiType) : '') + '</span>';
    }).join('　');
    var relChips = (d.relations || []).map(function (r) { return relChip(r, false); }).join('');
    var sst = (d.shenSha || []).map(function (s) { return '<span class="ss-tag">' + esc(s) + '</span>'; }).join('');

    var lnCards = d.liunianList.map(function (ln) {
      var isNow = ln.year === curYear;
      var rels = (ln.relations || []).map(function (r) { return relChip(r, true); }).join('');
      var ts = (ln.taiSui || []).map(function (t) { return '<span class="ts">' + esc(t) + '</span>'; }).join('');
      var ssln = (ln.shenSha || []).slice(0, 5).map(function (s) { return '<span class="ss-tag">' + esc(s) + '</span>'; }).join('');
      var hsln = (ln.hiddenStems || []).map(function (h) {
        return '<span style="color:' + ec(h.stem) + '">' + esc(h.stem) + '</span>' + esc(h.tenGod.slice(0, 1));
      }).join(' ');
      return '<div class="lnc' + (isNow ? ' now' : '') + '">' +
        '<div class="y"><span>' + ln.year + ' 年</span><span>' + ln.age + '岁' + (isNow ? ' <span class="now-tag">今年</span>' : '') + '</span></div>' +
        '<div class="ln-gz">' +
        '<div class="tg-s" style="color:' + ec(ln.gan) + '">' + esc(ln.tenGod || '') + '</div>' +
        '<div class="gz"><span style="color:' + ec(ln.gan) + '">' + esc(ln.gan) + '</span><span style="color:' + ec(ln.zhi) + '">' + esc(ln.zhi) + '</span></div>' +
        '<div class="tg-b" style="color:' + ec(ln.zhi) + '">' + esc(branchGod(ln)) + '</div>' +
        '</div>' +
        '<div class="lnsub">藏 ' + hsln + ' · ' + esc(ln.diShi || '') + '</div>' +
        '<div class="rel">' + rels + ts + '</div>' +
        (ssln ? '<div class="ss">' + ssln + '</div>' : '') +
        '</div>';
    }).join('');

    return '<div class="dd">' +
      '<div class="dd-h"><span class="dd-gz-stack">' +
      '<span class="tg-s" style="color:' + ec(d.stem) + '">' + esc(d.tenGod || '') + '</span>' +
      '<span class="dd-gz"><span style="color:' + ec(d.stem) + '">' + esc(d.stem) + '</span><span style="color:' + ec(d.branch) + '">' + esc(d.branch) + '</span></span>' +
      '<span class="tg-b" style="color:' + ec(d.branch) + '">' + esc(branchGod(d)) + '</span>' +
      '</span>' +
      '<span class="dd-meta">大运 · ' + d.startYear + '–' + d.endYear + ' 年 · ' + d.startAge + '–' + d.endAge + ' 岁' + (d.naYin ? ' · ' + esc(d.naYin) : '') + (d.diShi ? ' · ' + esc(d.diShi) : '') + '</span></div>' +
      '<div class="dd-line">藏干：' + hs + '</div>' +
      '<div class="chip-row">' + (relChips || '<span class="empty">此大运与原局无冲合刑害破</span>') + '</div>' +
      (sst ? '<div class="dd-line">神煞：' + sst + '</div>' : '') +
      '<div class="ln-title">📅 本步大运十年流年（' + d.startYear + '–' + d.endYear + '）</div>' +
      '<div class="ln-grid">' + lnCards + '</div>' +
      '</div>';
  }

  function renderDayunSection(chart) {
    var dayun = chart.dayun, info = chart.dayunInfo;
    var curYear = new Date().getFullYear();
    var curIdx = -1;
    for (var i = 0; i < dayun.length; i++) {
      if (curYear >= dayun[i].startYear && curYear <= dayun[i].endYear) { curIdx = i; break; }
    }
    var sel = curIdx >= 0 ? curIdx : 0;
    var btns = dayun.map(function (d, i) {
      return '<button type="button" class="dyb' + (i === sel ? ' on' : '') + '" data-i="' + i + '">' +
        '<div class="age">' + d.startAge + '–' + d.endAge + '岁' + (i === curIdx ? '<span class="cur">今</span>' : '') + '</div>' +
        '<div class="tg tg-s" style="color:' + ec(d.stem) + '">' + esc(d.tenGod || '') + '</div>' +
        '<div class="gz"><span style="color:' + ec(d.stem) + '">' + esc(d.stem) + '</span><span style="color:' + ec(d.branch) + '">' + esc(d.branch) + '</span></div>' +
        '<div class="tg tg-b" style="color:' + ec(d.branch) + '">' + esc(branchGod(d)) + '</div>' +
        '<div class="yr">' + d.startYear + '–' + d.endYear + '</div>' +
        '</button>';
    }).join('');

    return '<div class="cd"><h2>🧭 大运 · 流年</h2>' +
      '<div class="sbx"><span><span class="k">起运年龄</span> <span class="bg">' + info.startAge + '岁</span></span>' +
      '<span style="color:#6e7681;font-size:0.82em">' + esc(info.startAgeDetail || '') + (info.startSolar ? ' · 起运公历 ' + esc(String(info.startSolar).slice(0, 10)) : '') + '</span>' +
      '<span style="color:#6e7681;font-size:0.82em">' + (info.direction === 'forward' ? '顺排' : '逆排') + '</span>' +
      '<span style="color:#6e7681;font-size:0.78em">点下方任一大运 → 查看该运十年流年</span></div>' +
      '<div class="dy-row" id="dy-row">' + btns + '</div>' +
      '<div id="dy-detail">' + renderDayunDetail(chart, sel) + '</div>' +
      '</div>';
  }

  function renderResult(chart) {
    var bz = chart.bz, fp = bz.fourPillars, dm = chart.dayMaster;
    var meta = chart.meta || {}, input = chart.input, five = chart.five;
    var pn = C.POS, pk = ['year', 'month', 'day', 'hour'];

    /* 基本信息 */
    var items = [];
    if (meta.mode === 'pillars') {
      items.push({ k: '四柱', v: '<span style="color:#e88830;font-weight:bold;letter-spacing:1px">' + esc(meta.pillars.join(' ')) + '</span>' });
      if (meta.candidate) {
        var candV = esc(meta.candidate.solarText);
        var tw = meta.candidate.timeWindow;
        if (tw && tw.start && tw.end) {
          candV += '<span style="color:#7d8590;font-size:0.85em">（' + esc(String(tw.start).slice(11)) + '–' + esc(String(tw.end).slice(11)) + '）</span>';
        }
        items.push({
          k: '参考出生（四柱反推）',
          v: candV + (meta.candidate.lunarText ? '<br><span style="color:#7d8590;font-size:0.85em">' + esc(meta.candidate.lunarText) + '</span>' : '')
        });
      }
      items.push({ k: '性别', v: chart.gender === 'male' ? '男♂' : '女♀' });
      items.push({ k: '排盘方式', v: '按八字直排' });
    } else {
      var bs = input.birthYear + '年' + pad(input.birthMonth) + '月' + pad(input.birthDay) + '日 ' + pad(input.birthHour) + ':' + pad(input.birthMinute || 0);
      items.push({ k: '出生', v: bs });
      items.push({ k: '性别', v: chart.gender === 'male' ? '男♂' : '女♀' });
      items.push({ k: '历法', v: input.calendarType === 'lunar' ? '农历' : '公历' });
    }
    items.push({ k: '日主', v: '<span style="color:' + ec(dm) + ';font-weight:bold">' + esc(dm) + '</span>' });
    if (bz.taiYuan) items.push({ k: '胎元', v: '<span style="color:#bc8cff">' + esc(bz.taiYuan) + '</span>' });
    if (bz.mingGong) items.push({ k: '命宫', v: '<span style="color:#3fb950">' + esc(bz.mingGong) + '</span>' });
    if (bz.kongWang) items.push({ k: '空亡', v: '<span style="color:#6e7681">' + esc(bz.kongWang.xun) + ' · ' + esc((bz.kongWang.kongZhi || []).join('')) + '</span>' });
    if (bz.trueSolarTimeInfo && bz.trueSolarTimeInfo.hasAdjustment) {
      items.push({ k: '真太阳时', v: esc(bz.trueSolarTimeInfo.adjustedHour) + ':' + esc(pad(bz.trueSolarTimeInfo.adjustedMinute || 0)) });
    }
    var basicHtml = items.map(function (it) {
      return '<div class="it"><span class="k">' + esc(it.k) + '</span><br>' + it.v + '</div>';
    }).join('');

    /* 四柱 */
    var pgHtml = pk.map(function (k, i) {
      var p = fp[k], hs = p.hiddenStems || [], isDay = i === 2;
      return '<div class="pc">' +
        '<div class="pl" style="background:' + eb(p.stem) + ';color:' + ec(p.stem) + '">' + pn[i] + (isDay ? ' · 日主' : '') + '</div>' +
        '<div class="sr"><div class="sc" style="color:' + ec(p.stem) + '">' + esc(p.stem) + '</div><div class="sl">' + (isDay ? '日主' : esc(p.tenGod || '')) + '</div></div>' +
        '<div class="sd"></div>' +
        '<div class="sr"><div class="sc" style="color:' + ec(p.branch) + '">' + esc(p.branch) + '</div><div class="sl">' + esc(p.diShi || '') + '</div></div>' +
        '<div class="hg">' + hs.map(function (h) {
          return '<div class="ht"><span style="color:' + ec(h.stem) + ';font-size:1.1em;font-weight:bold">' + esc(h.stem) + '</span><br><span style="color:#7d8590">' + esc(h.qiType) + '</span><br><span style="color:#888">' + esc(h.tenGod) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="pe"><span>' + esc(p.naYin || '') + '</span>' + (p.kongWang && p.kongWang.isKong ? '<span style="color:#f85149">空亡</span>' : '') + '</div>' +
        '</div>';
    }).join('');

    /* 神煞 */
    var pss = pk.map(function (k) { return (fp[k].shenSha || []); });
    var ssHtml = '';
    if (pss.some(function (a) { return a && a.length; })) {
      ssHtml = '<div class="cd"><h2>✨ 神煞</h2><div class="pg">' + pss.map(function (ss, i) {
        return '<div class="ss-col">' + (ss.length ? ss.map(function (s) {
          return '<div class="ss-tag" style="color:' + ec(fp[pk[i]].stem) + '">' + esc(s) + '</div>';
        }).join('') : '<div class="ss-tag" style="opacity:0.3">—</div>') + '</div>';
      }).join('') + '</div></div>';
    }

    /* 五行力量 */
    var wxMax = Math.max.apply(null, ['金', '木', '水', '火', '土'].map(function (el) { return five[el] || 0; }).concat([1]));
    var wxHtml = '<div class="cd"><h2>☯️ 五行力量</h2>' + ['金', '木', '水', '火', '土'].map(function (el) {
      var val = five[el] || 0;
      return '<div class="el-row"><span class="ew">' + el + '</span><div class="eb"><div class="ef" style="width:' + ((val / wxMax * 100) | 0) + '%;background:' + C.ELE_COLORS[el] + '"></div></div><span class="ev">' + val + '</span></div>';
    }).join('') + '</div>';

    var html =
      '<h1><b>🔭 ' + esc(dm) + '命 · 八字排盘</b></h1>' +
      '<p class="sb">引擎 taibu-core v3.6 · hhszzzz/taibu</p>' +
      '<button type="button" class="bk" id="btn-back">← 返回重新输入</button>' +
      '<div class="cd"><h2>📮 基本信息</h2><div class="ir">' + basicHtml + '</div></div>' +
      '<div class="cd" id="natal-card"><h2>🌔 四柱八字</h2>' +
      '<div class="lg">' + pn.map(function (n, i) {
        return '<div class="ld"><span class="ldot" style="background:' + ec(fp[pk[i]].stem) + '"></span>' + n + (i === 2 ? '(日主)' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="pg">' + pgHtml + '</div></div>' +
      ssHtml + wxHtml +
      renderNatalCombos(chart.natal) +
      renderDayunSection(chart) +
      '<div class="ft"><div>排盘引擎 <a href="https://github.com/hhszzzz/taibu" target="_blank">hhszzzz/taibu</a> (MIT开源) · 八字·紫微·六爻·奇门·大六壬·梅花·小六壬·太乙·塔罗·占星——15种术数</div></div>';

    return html;
  }

  /* ================= 表单 & 视图切换 ================= */

  function currentTab() {
    var t = $('.tab.on');
    return t ? t.getAttribute('data-tab') : 'birth';
  }
  function switchTab(name) {
    $all('.tab').forEach(function (t) {
      t.classList.toggle('on', t.getAttribute('data-tab') === name);
    });
    $('#form-birth').classList.toggle('on', name === 'birth');
    $('#form-pillars').classList.toggle('on', name === 'pillars');
    showErr('');
  }
  function showErr(msg) {
    var el = $('#form-err');
    if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
    el.textContent = msg;
    el.style.display = 'block';
  }
  function setBusy(b) {
    $all('button[type=submit]').forEach(function (x) { x.disabled = !!b; });
  }

  function fillPillarSelects() {
    var gOpts = '<option value="">干</option>' + C.GANS.split('').map(function (g) { return '<option value="' + g + '">' + g + '</option>'; }).join('');
    var zOpts = '<option value="">支</option>' + C.ZHIS.split('').map(function (z) { return '<option value="' + z + '">' + z + '</option>'; }).join('');
    $all('#form-pillars .sel-g').forEach(function (s) { s.innerHTML = gOpts; });
    $all('#form-pillars .sel-z').forEach(function (s) { s.innerHTML = zOpts; });
  }

  function collectForm() {
    var o = { tab: currentTab(), birth: {}, pillars: {} };
    $all('#form-birth input, #form-birth select').forEach(function (el) { o.birth[el.name] = el.value; });
    $all('#form-pillars input, #form-pillars select').forEach(function (el) { o.pillars[el.name] = el.value; });
    var nm = $('#rec-name');
    o.name = nm ? nm.value : '';
    return o;
  }
  function saveForm() {
    try { localStorage.setItem('bazi_form_v2', JSON.stringify(collectForm())); } catch (e) {}
  }
  function applySavedForm() {
    var raw = null;
    try { raw = localStorage.getItem('bazi_form_v2'); } catch (e) {}
    if (!raw) return;
    try {
      var o = JSON.parse(raw);
      if (o.birth) {
        $all('#form-birth input, #form-birth select').forEach(function (el) {
          if (o.birth[el.name] !== undefined && o.birth[el.name] !== '') el.value = o.birth[el.name];
        });
      }
      if (o.name && $('#rec-name')) $('#rec-name').value = o.name;
      if (o.pillars) {
        $all('#form-pillars input, #form-pillars select').forEach(function (el) {
          if (o.pillars[el.name] !== undefined && o.pillars[el.name] !== '') el.value = o.pillars[el.name];
        });
      }
      if (o.tab) switchTab(o.tab);
    } catch (e) {}
  }

  function showResult(chart) {
    state.chart = chart;
    var r = $('#view-result');
    r.innerHTML = renderResult(chart);
    $('#view-form').style.display = 'none';
    r.style.display = 'block';
    bindResult();
    window.scrollTo(0, 0);
  }

  function bindResult() {
    var back = $('#btn-back');
    if (back) back.addEventListener('click', function () {
      $('#view-result').style.display = 'none';
      $('#view-form').style.display = 'block';
      renderRecords();
      window.scrollTo(0, 0);
    });
    var row = $('#dy-row');
    if (row) row.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.dyb') : null;
      if (!btn) return;
      var i = parseInt(btn.getAttribute('data-i'), 10);
      if (isNaN(i) || !state.chart) return;
      $all('.dyb', row).forEach(function (b) { b.classList.toggle('on', b === btn); });
      var det = $('#dy-detail');
      if (det) det.innerHTML = renderDayunDetail(state.chart, i);
    });
  }

  function init() {
    fillPillarSelects();
    applySavedForm();
    renderRecords();

    var recList = $('#rec-list');
    if (recList) recList.addEventListener('click', function (ev) {
      var del = ev.target.closest ? ev.target.closest('.rec-del') : null;
      var item = ev.target.closest ? ev.target.closest('.rec-item') : null;
      if (!item) return;
      var id = item.getAttribute('data-id');
      var arr = loadRecords();
      var rec = null;
      for (var i = 0; i < arr.length; i++) { if (arr[i].id === id) { rec = arr[i]; break; } }
      if (!rec) return;
      if (del) {
        if (!window.confirm('删除「' + rec.name + '」的这条排盘记录？')) return;
        saveRecords(arr.filter(function (r) { return r.id !== id; }));
        renderRecords();
        return;
      }
      openRecord(rec);
    });

    $all('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.getAttribute('data-tab')); });
    });

    $('#form-birth').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      var y = parseInt(f.y.value, 10), m = parseInt(f.m.value, 10), d = parseInt(f.d.value, 10), h = parseInt(f.h.value, 10);
      var mi = parseInt(f.min.value, 10);
      if (isNaN(mi)) mi = 0;
      if (!y || !m || !d || isNaN(h)) { showErr('请完整填写出生年月日时'); return; }
      try {
        showErr('');
        var birth = { year: y, month: m, day: d, hour: h, minute: mi, gender: f.sex.value, calendarType: f.cal.value };
        var chart = C.chartFromBirthTime(birth);
        var nmEl = $('#rec-name');
        upsertRecord(makeRecord(nmEl ? nmEl.value : '', { mode: 'birth', birth: birth }, chart));
        saveForm();
        showResult(chart);
      } catch (e) {
        showErr('计算错误: ' + (e && e.message ? e.message : e));
      }
    });

    $('#form-pillars').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = ev.target;
      var ps = [f.yg.value + f.yz.value, f.mg.value + f.mz.value, f.dg.value + f.dz.value, f.hg.value + f.hz.value];
      for (var i = 0; i < 4; i++) {
        if (ps[i].length !== 2) { showErr('请完整选择四柱的天干与地支'); return; }
      }
      var sex = f.sex.value;
      var yh = f.yhint.value ? parseInt(f.yhint.value, 10) : null;
      showErr('');
      setBusy(true);
      C.resolveFromPillars({ pillars: ps, gender: sex, yearHint: yh }).then(function (res) {
        setBusy(false);
        var yhUsed = yh;
        if (yhUsed == null) {
          var cand = res.chart.meta && res.chart.meta.candidate;
          if (cand && cand.solarText) yhUsed = parseInt(String(cand.solarText).slice(0, 4), 10) || null;
        }
        var nmEl = $('#rec-name');
        upsertRecord(makeRecord(nmEl ? nmEl.value : '', { mode: 'pillars', pillars: ps, gender: sex, yearHint: yhUsed }, res.chart));
        saveForm();
        showResult(res.chart);
      }).catch(function (e) {
        setBusy(false);
        showErr(e && e.message ? e.message : String(e));
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
