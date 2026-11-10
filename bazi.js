// 八字排盘 V4 - taibu-core (hhszzzz/taibu)
const { calculateBazi, calculateBaziDayun, calculateBaziFiveElementsStats, toBaziDayunJson } = require('taibu-core');
const http = require('http');
const { exec } = require('child_process');
const PORT = process.env.PORT || 8888;

const STEM_ELE = {'甲':'木','乙':'木','丙':'火','丁':'火','戊':'土','己':'土','庚':'金','辛':'金','壬':'水','癸':'水'};
const BRANCH_ELE = {'子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火','午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水'};
const ELE_COLORS = {'金':'#f0c040','木':'#3fb950','水':'#58a6ff','火':'#f85149','土':'#e88830'};
const BRANCH_HIDDEN = {
  '子':[{s:'癸',q:'本气'}],
  '丑':[{s:'己',q:'本气'},{s:'癸',q:'中气'},{s:'辛',q:'余气'}],
  '寅':[{s:'甲',q:'本气'},{s:'丙',q:'中气'},{s:'戊',q:'余气'}],
  '卯':[{s:'乙',q:'本气'}],
  '辰':[{s:'戊',q:'本气'},{s:'乙',q:'中气'},{s:'癸',q:'余气'}],
  '巳':[{s:'丙',q:'本气'},{s:'庚',q:'中气'},{s:'戊',q:'余气'}],
  '午':[{s:'丁',q:'本气'},{s:'己',q:'中气'}],
  '未':[{s:'己',q:'本气'},{s:'丁',q:'中气'},{s:'乙',q:'余气'}],
  '申':[{s:'庚',q:'本气'},{s:'壬',q:'中气'},{s:'戊',q:'余气'}],
  '酉':[{s:'辛',q:'本气'}],
  '戌':[{s:'戊',q:'本气'},{s:'辛',q:'中气'},{s:'丁',q:'余气'}],
  '亥':[{s:'壬',q:'本气'},{s:'甲',q:'中气'}],
};

function ec(c) { return ELE_COLORS[STEM_ELE[c] || BRANCH_ELE[c]] || '#888'; }
function eb(c) { return (ELE_COLORS[STEM_ELE[c] || BRANCH_ELE[c]] || '#888') + '22'; }
function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

function getTenGod(dm, st) {
  const T = '甲乙丙丁戊己庚辛壬癸';
  const d = T.indexOf(dm), s = T.indexOf(st);
  if (d === s) return '比肩';
  const dg = d >> 1, sg = s >> 1;
  const same = (d & 1) === (s & 1);
  const rel = (sg - dg + 5) % 5;
  if (rel === 0) return '劫财';
  if (rel === 1) return same ? '食神' : '伤官';
  if (rel === 2) return same ? '偏财' : '正财';
  if (rel === 3) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}

function getYearPillar(year) {
  const TG = '甲乙丙丁戊己庚辛壬癸', DZ = '子丑寅卯辰巳午未申酉戌亥';
  return { stem: TG[((year - 4) % 10 + 10) % 10], branch: DZ[((year - 4) % 12 + 12) % 12] };
}

function calc(input) {
  const bz = calculateBazi(input);
  const dy = calculateBaziDayun(input);
  const dayun = toBaziDayunJson(dy);
  const dm = bz.dayMaster;
  const liuNian20 = [];
  const now = new Date();
  const curYear = now.getFullYear();
  const dyList = dayun.大运列表 || [];
  let curIdx = -1;
  for (let i = 0; i < dyList.length; i++) {
    if (curYear >= dyList[i].起运年份 && curYear <= dyList[i].起运年份 + 9) { curIdx = i; break; }
  }
  const targets = [];
  if (curIdx >= 0) {
    targets.push(dyList[curIdx]);
    if (curIdx + 1 < dyList.length) targets.push(dyList[curIdx + 1]);
  }
  for (const dyStep of targets) {
    for (let y = dyStep.起运年份; y <= dyStep.起运年份 + 9; y++) {
      const yp = getYearPillar(y);
      const tg = getTenGod(dm, yp.stem);
      const bh = BRANCH_HIDDEN[yp.branch] || [];
      const hs = bh.map(b => ({ stem: b.s, qiType: b.q, tenGod: getTenGod(dm, b.s) }));
      liuNian20.push({ year: y, dayunGZ: dyStep.干支, yearGZ: yp.stem + yp.branch, stem: yp.stem, branch: yp.branch, tenGod: tg, hiddenStems: hs });
    }
  }
  return {
    input, dayMaster: dm, gender: bz.gender,
    taiYuan: bz.taiYuan, mingGong: bz.mingGong,
    trueSolar: bz.trueSolarTimeInfo, kongWang: bz.kongWang,
    fourPillars: { year: bz.fourPillars.year, month: bz.fourPillars.month, day: bz.fourPillars.day, hour: bz.fourPillars.hour },
    relations: bz.relations, tianGanWuHe: bz.tianGanWuHe, tianGanChongKe: bz.tianGanChongKe,
    diZhiBanHe: bz.diZhiBanHe, diZhiSanHui: bz.diZhiSanHui,
    fiveElements: calculateBaziFiveElementsStats(bz.fourPillars),
    dayun, liuNian20,
  };
}

const FORM_HTML = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>八字排盘</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Microsoft YaHei',sans-serif;background:linear-gradient(170deg,#0a0e14,#131920);min-height:100vh;color:#c9d1d9;display:flex;align-items:center;justify-content:center;padding:20px}.w{max-width:460px;width:100%}h1{text-align:center;font-size:2.2em;margin-bottom:4px;background:linear-gradient(135deg,#e88830,#f0a040,#e88830);-webkit-background-clip:text;-webkit-text-fill-color:transparent}.sub{text-align:center;color:#555;margin-bottom:28px;font-size:0.82em;line-height:1.5}.card{background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:28px}label{display:block;color:#7d8590;font-size:0.8em;margin-bottom:4px;margin-top:12px}label:first-of-type{margin-top:0}input,select{width:100%;padding:11px 14px;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.12);border-radius:10px;color:#fff;font-size:1em;outline:none}input:focus,select:focus{border-color:#e88830}.row{display:flex;gap:10px}.row>div{flex:1}button{width:100%;margin-top:20px;padding:14px;background:linear-gradient(135deg,#e88830,#f0a040);border:none;border-radius:10px;color:#0a0e14;font-size:1.1em;font-weight:bold;cursor:pointer}button:hover{transform:translateY(-1px);box-shadow:0 6px 24px rgba(232,136,48,0.3)}.ft{text-align:center;color:#2a3040;font-size:0.72em;margin-top:20px}</style></head><body><div class="w"><h1>🔭 八字排盘</h1><p class="sub">引擎 <b style="color:#e88830">taibu-core v3.5.0</b><br>hhszzzz/taibu ⭐622 · 15种术数全套</p><div class="card"><form method="POST" action="/"><div class="row"><div><label>出生年</label><input name="y" type="number" placeholder="1990" min="1900" max="2100" required value="1990"></div><div><label>月</label><input name="m" type="number" placeholder="5" min="1" max="12" required value="5"></div><div><label>日</label><input name="d" type="number" placeholder="15" min="1" max="31" required value="15"></div></div><div class="row"><div><label>时(0-23)</label><input name="h" type="number" placeholder="8" min="0" max="23" required value="8"></div><div><label>分</label><input name="min" type="number" placeholder="30" min="0" max="59" value="30"></div></div><div class="row"><div><label>性别</label><select name="sex"><option value="male">男</option><option value="female">女</option></select></div><div><label>历法</label><select name="cal"><option value="solar">公历</option><option value="lunar">农历</option></select></div></div><button type="submit">🔳 排盘</button></form></div><div class="ft">引擎 <a href="https://github.com/hhszzzz/taibu" style="color:#e88830;text-decoration:none" target="_blank">hhszzzz/taibu</a> MIT</div></div></body></html>`;

function resultPage(data, error) {
  if (error) return FORM_HTML.replace('</form>',`</form><div style="background:rgba(255,50,50,0.08);border:1px solid rgba(255,50,50,0.25);color:#f87171;padding:10px 14px;border-radius:10px;margin:14px 0;font-size:0.88em">❌ ${esc(error)}</div>`);

  const { input, dayMaster, gender, taiYuan, mingGong, trueSolar, kongWang, fourPillars, relations, tianGanWuHe, tianGanChongKe, diZhiBanHe, diZhiSanHui, fiveElements, dayun, liuNian20 } = data;
  const pn = ['年柱','月柱','日柱','时柱'], pk = ['year','month','day','hour'];
  const pss = pk.map(k => (fourPillars[k].shenSha || []));
  const wxMax = Math.max(...Object.values(fiveElements), 1);

  let ra = [];
  if (relations) relations.forEach(r => { ra.push(r.description || `${r.type}:${(r.pillars||[]).join(',')}`); });
  if (tianGanWuHe) tianGanWuHe.forEach(r => ra.push(`天干五合: ${r.stemA}${r.stemB}化${r.resultElement} (${(r.positions||[]).join(',')})`));
  if (tianGanChongKe) tianGanChongKe.forEach(r => ra.push(`天干冲克: ${r.stemA}→${r.stemB} (${(r.positions||[]).join(',')})`));
  if (diZhiBanHe) diZhiBanHe.forEach(r => ra.push(`地支半合: ${(r.branches||[]).join('')}化${r.resultElement}·缺${r.missingBranch} (${(r.positions||[]).join(',')})`));
  if (diZhiSanHui) diZhiSanHui.forEach(r => ra.push(`地支三会: ${(r.branches||[]).join('')}会${r.element}方局 (${(r.positions||[]).join(',')})`));

  const bs = `${input.birthYear}年${String(input.birthMonth).padStart(2,'0')}月${String(input.birthDay).padStart(2,'0')}日 ${String(input.birthHour).padStart(2,'0')}:${String(input.birthMinute||0).padStart(2,'0')}`;

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>八字-${input.birthYear}${input.birthMonth}${input.birthDay}</title><style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Microsoft YaHei',sans-serif;background:linear-gradient(170deg,#0a0e14,#131920);min-height:100vh;color:#c9d1d9;padding:20px}
.c{max-width:1060px;margin:0 auto}
h1{text-align:center;font-size:1.9em;margin-bottom:4px}
h1 b{background:linear-gradient(135deg,#e88830,#f0a040,#e88830);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.sb{text-align:center;color:#555;margin-bottom:20px;font-size:0.78em}
.cd{background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:20px 24px;margin-bottom:14px}
.cd h2{color:#e88830;font-size:1.05em;margin-bottom:10px;padding-bottom:7px;border-bottom:1px solid rgba(255,255,255,0.06)}
.ir{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px}
.it{background:rgba(255,255,255,0.04);padding:6px 12px;border-radius:8px;border:1px solid rgba(255,255,255,0.06);font-size:0.84em}
.it .k{color:#6e7681;font-size:0.7em}
.pg{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.pc{background:rgba(13,17,23,0.8);border:1px solid rgba(255,255,255,0.08);border-radius:12px;overflow:hidden;text-align:center}
.pc .pl{font-size:0.7em;padding:6px 0;letter-spacing:1px;font-weight:bold;border-bottom:1px solid rgba(255,255,255,0.06)}
.pc .sr{padding:8px 10px 4px}
.pc .sc{font-size:2.2em;font-weight:bold;line-height:1.1}
.pc .sl{color:#7d8590;font-size:0.7em;margin-top:1px;padding-bottom:4px}
.pc .sd{height:1px;background:rgba(255,255,255,0.05);margin:0 10px}
.pc .pe{padding:8px 6px;font-size:0.65em;color:#555;display:flex;justify-content:center;gap:6px;flex-wrap:wrap}
.pc .hg{display:flex;justify-content:center;gap:8px;padding:4px 6px 6px;border-top:1px solid rgba(255,255,255,0.04)}
.pc .ht{font-size:0.6em;text-align:center;line-height:1.5}
.ss-col{display:flex;flex-direction:column;gap:4px;align-items:stretch}
.ss-tag{background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.05);border-radius:6px;padding:4px 6px;font-size:0.65em;text-align:center;line-height:1.3}
.el-row{display:flex;gap:8px;align-items:center;margin-bottom:6px;font-size:0.82em}
.el-row .ew{width:36px;color:#7d8590;text-align:right;flex-shrink:0}
.el-row .eb{flex:1;height:18px;background:rgba(255,255,255,0.04);border-radius:9px;overflow:hidden}
.el-row .ef{height:100%;border-radius:9px}
.el-row .ev{width:40px;text-align:right;color:#c9d1d9;flex-shrink:0;font-weight:bold;font-size:0.9em}
.rl{color:#7d8590;font-size:0.82em;line-height:1.9;background:rgba(255,255,255,0.02);padding:10px 16px;border-radius:10px;border:1px solid rgba(255,255,255,0.05)}
.sbx{background:rgba(232,136,48,0.08);border:1px solid rgba(232,136,48,0.2);border-radius:10px;padding:10px 18px;margin-bottom:10px;font-size:0.88em;display:flex;gap:20px;align-items:center;flex-wrap:wrap}
.sbx .bg{font-size:1.3em;font-weight:bold;color:#e88830}
.dg{display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:7px;margin-top:8px}
.di{background:rgba(13,17,23,0.8);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:10px 6px;text-align:center}
.di .ag{color:#6e7681;font-size:0.65em;margin-bottom:2px}
.di .gz{font-size:1.1em;font-weight:bold;color:#e88830;margin-bottom:2px}
.di .tg{color:#7d8590;font-size:0.68em;margin-bottom:1px}
.di .cg{color:#555;font-size:0.63em;line-height:1.4}
.dy-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px;margin-top:8px}
.dyc{background:rgba(13,17,23,0.8);border:1px solid rgba(255,255,255,0.08);border-radius:10px;overflow:hidden;text-align:center}
.dyc .dy-hd{font-size:0.65em;padding:5px 0;font-weight:bold;border-bottom:1px solid rgba(255,255,255,0.06)}
.dyc .dy-sr{padding:6px 8px 3px}
.dyc .dy-sc{font-size:1.7em;font-weight:bold;line-height:1.1}
.dyc .dy-sl{color:#7d8590;font-size:0.62em;margin-top:1px;padding-bottom:3px}
.dyc .dy-sd{height:1px;background:rgba(255,255,255,0.05);margin:0 8px}
.dyc .dy-pe{padding:6px 4px;font-size:0.58em;color:#555;border-top:1px solid rgba(255,255,255,0.04)}
.dyc .dy-hg{display:flex;justify-content:center;gap:6px;padding:4px 6px 6px;border-top:1px solid rgba(255,255,255,0.04)}
.dyc .dy-ht{font-size:0.6em;text-align:center;line-height:1.5}
.ln-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:6px;margin-top:8px}
.lnc{background:rgba(13,17,23,0.8);border:1px solid rgba(255,255,255,0.08);border-radius:10px;overflow:hidden;text-align:center}
.lnc.lnc-next{border-color:rgba(232,136,48,0.2)}
.lnc .ln-hd{font-size:0.7em;padding:5px 0;font-weight:bold;border-bottom:1px solid rgba(255,255,255,0.06);line-height:1.4}
.lnc .ln-sr{padding:5px 6px 2px}
.lnc .ln-sc{font-size:1.5em;font-weight:bold;line-height:1.1}
.lnc .ln-sl{color:#7d8590;font-size:0.58em;margin-top:1px;padding-bottom:3px}
.lnc .ln-sd{height:1px;background:rgba(255,255,255,0.05);margin:0 6px}
.lnc .ln-hg{display:flex;justify-content:center;gap:4px;padding:3px 4px 5px;border-top:1px solid rgba(255,255,255,0.04)}
.lnc .ln-ht{font-size:0.55em;text-align:center;line-height:1.5}
.lnc .ln-pe{padding:5px 4px;font-size:0.55em;color:#555;border-top:1px solid rgba(255,255,255,0.04)}
.bk{display:inline-block;margin-bottom:14px;padding:7px 16px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:#7d8590;font-size:0.82em;text-decoration:none}
.bk:hover{background:rgba(255,255,255,0.08);color:#c9d1d9}
.ft{text-align:center;color:#2a3040;font-size:0.7em;margin-top:24px}.ft a{color:#e88830;text-decoration:none}
.ld{display:flex;align-items:center;gap:4px;font-size:0.68em;color:#555}.ld .ldot{width:7px;height:7px;border-radius:50%}
.empty{color:#555;font-style:italic;font-size:0.8em}
.lg{display:flex;gap:14px;justify-content:center;margin-bottom:12px;flex-wrap:wrap}
</style></head><body><div class="c">
<h1><b>🔭 ${esc(dayMaster)}命 · 八字排盘</b></h1>
<p class="sb">引擎 taibu-core · hhszzzz/taibu ⭐622</p>
<a href="/" class="bk">← 返回重新输入</a>

<div class="cd"><h2>📮 基本信息</h2><div class="ir">
<div class="it"><span class="k">出生</span><br>${bs}</div>
<div class="it"><span class="k">性别</span><br>${gender==='male'?'男♂':'女♀'}</div>
<div class="it"><span class="k">日主</span><br><span style="color:${ec(dayMaster)};font-weight:bold">${esc(dayMaster)}</span></div>
<div class="it"><span class="k">历法</span><br>${input.calendarType==='lunar'?'农历':'公历'}</div>
${taiYuan?`<div class="it"><span class="k">胎元</span><br><span style="color:#bc8cff">${esc(taiYuan)}</span></div>`:''}
${mingGong?`<div class="it"><span class="k">命宫</span><br><span style="color:#3fb950">${esc(mingGong)}</span></div>`:''}
${kongWang?`<div class="it"><span class="k">空亡</span><br><span style="color:#6e7681">${esc(kongWang.xun)} · ${esc((kongWang.kongZhi||[]).join(''))}</span></div>`:''}
${trueSolar&&trueSolar.hasAdjustment?`<div class="it"><span class="k">真太阳时</span><br>${esc(trueSolar.adjustedHour)}:${esc(String(trueSolar.adjustedMinute||0).padStart(2,'0'))}</div>`:''}
</div></div>

<div class="cd"><h2>🌔 四柱八字</h2>
<div class="lg">${pn.map((n,i)=>`<div class="ld"><span class="ldot" style="background:${ec(fourPillars[pk[i]].stem)}"></span>${n}${i===2?'(日主)':''}</div>`).join('')}</div>
<div class="pg">
${pk.map((k,i)=>{
  const p=fourPillars[k], hs=p.hiddenStems||[], isDay=i===2;
  return `<div class="pc">
    <div class="pl" style="background:${eb(p.stem)};color:${ec(p.stem)}">${pn[i]}${isDay?' · 日主':''}</div>
    <div class="sr"><div class="sc" style="color:${ec(p.stem)}">${esc(p.stem)}</div><div class="sl">${isDay?'日主':esc(p.tenGod)}</div></div>
    <div class="sd"></div>
    <div class="sr"><div class="sc" style="color:${ec(p.branch)}">${esc(p.branch)}</div><div class="sl">${p.diShi||''}</div></div>
    <div class="hg">${hs.map(h=>`<div class="ht"><span style="color:${ec(h.stem)};font-size:1.1em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="pe"><span>${esc(p.naYin)}</span>${p.kongWang&&p.kongWang.isKong?'<span style="color:#f85149">空亡</span>':''}</div>
  </div>`;
}).join('')}
</div></div>

${pss.some(a=>a&&a.length)?`<div class="cd"><h2>✨ 神煞</h2><div class="pg">${pss.map((ss,i)=>`<div class="ss-col">${ss.length?ss.map(s=>`<div class="ss-tag" style="color:${ec(fourPillars[pk[i]].stem)}">${esc(s)}</div>`).join(''):'<div class="ss-tag" style="opacity:0.3">—</div>'}</div>`).join('')}</div></div>`:''}

<div class="cd"><h2>☯️ 五行力量</h2>
${['金','木','水','火','土'].map(el=>`<div class="el-row"><span class="ew">${el}</span><div class="eb"><div class="ef" style="width:${(fiveElements[el]/wxMax*100)|0}%;background:${ELE_COLORS[el]}"></div></div><span class="ev">${fiveElements[el]}</span></div>`).join('')}
</div>

<div class="cd"><h2>🔆 干支关系</h2>
<div class="rl">${ra.length?ra.map(r=>`<div>▸ ${esc(r)}</div>`).join(''):'<span class="empty">此八字无特殊刑冲合害</span>'}</div>
</div>

${dayun?`<div class="cd"><h2>📱 大运</h2>
<div class="sbx"><span><span style="color:#7d8590">起运年龄</span> <span class="bg">${dayun.起运信息.起运年龄}岁</span></span><span style="color:#6e7681;font-size:0.82em">${dayun.起运信息.起运详情}</span></div>
<div class="dy-grid">${(dayun.大运列表||[]).map(d=>{
  const hc=d.藏干||[];
  const gz=d.干支||'';
  const stem=gz[0]||'?';
  const branch=gz[1]||'?';
  const bh=BRANCH_HIDDEN[branch]||[];
  const tgMap={}; hc.forEach(h=>{tgMap[h.天干]=h.十神;});
  const hs=bh.map(b=>({stem:b.s,qiType:b.q,tenGod:tgMap[b.s]||'—'}));
  return `<div class="dyc">
    <div class="dy-hd" style="background:${eb(stem)};color:${ec(stem)}">${d.起运年龄}-${parseInt(d.起运年龄)+9}岁</div>
    <div class="dy-sr"><div class="dy-sc" style="color:${ec(stem)}">${esc(stem)}</div><div class="dy-sl">${esc(d.十神||'')}</div></div>
    <div class="dy-sd"></div>
    <div class="dy-sr"><div class="dy-sc" style="color:${ec(branch)}">${esc(branch)}</div><div class="dy-sl">&nbsp;</div></div>
    <div class="dy-hg">${hs.map(h=>`<div class="dy-ht"><span style="color:${ec(h.stem)};font-size:1.05em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888;font-size:0.78em">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="dy-pe">${d.起运年份}年起</div>
  </div>`;
}).join('')}</div></div>`:''}

${liuNian20&&liuNian20.length?`<div class="cd"><h2>📮 流年一览(20年)</h2>
<div class="ln-grid">${liuNian20.map((ln,i)=>{
  const isNext = i >= 10;
  return `<div class="lnc${isNext?' lnc-next':''}">
    <div class="ln-hd" style="background:${eb(ln.stem)};color:${ec(ln.stem)}">${ln.year}${isNext?'<br><span style="font-size:0.75em;opacity:0.7">'+esc(ln.dayunGZ)+'运</span>':''}</div>
    <div class="ln-sr"><div class="ln-sc" style="color:${ec(ln.stem)}">${esc(ln.stem)}</div><div class="ln-sl">${esc(ln.tenGod)}</div></div>
    <div class="ln-sd"></div>
    <div class="ln-sr"><div class="ln-sc" style="color:${ec(ln.branch)}">${esc(ln.branch)}</div><div class="ln-sl">&nbsp;</div></div>
    <div class="ln-hg">${ln.hiddenStems.map(h=>`<div class="ln-ht"><span style="color:${ec(h.stem)};font-size:1em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888;font-size:0.75em">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="ln-pe">${esc(ln.dayunGZ)}运</div>
  </div>`;
}).join('')}</div></div>`:''}

<div class="ft"><div>排盘引擎 <a href="https://github.com/hhszzzz/taibu" target="_blank">hhszzzz/taibu</a> (MIT开源) · 八字·紫微·六爻·奇门·大六壬·梅花·小六壬·太乙·塔罗·占星——15种术数</div></div>
</div></body></html>`;
}

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (req.method === 'POST' && req.url === '/') {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try {
        const p = new URLSearchParams(body);
        const y = parseInt(p.get('y')), m = parseInt(p.get('m')), d = parseInt(p.get('d')), h = parseInt(p.get('h'));
        if (!y || !m || !d || isNaN(h)) { res.end(resultPage(null, '请完整填写出生年月日时')); return; }
        res.end(resultPage(calc({ birthYear: y, birthMonth: m, birthDay: d, birthHour: h, birthMinute: parseInt(p.get('min')) || 0, gender: p.get('sex') || 'male', calendarType: p.get('cal') || 'solar' })));
      } catch(e) { res.end(resultPage(null, '计算错误: ' + e.message)); }
    });
    return;
  }
  res.end(FORM_HTML);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('端口 ' + PORT + ' 已被占用'); }
  else { console.error('错误:', e.message); }
  process.exit(1);
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n八字排盘已启动: ${url}\n引擎: taibu-core v3.5.0\n`);
  if (!process.env.PORT) {
    exec(process.platform==='win32'?`start "" "${url}"`:`open "${url}"`, (err) => { if(err) console.log(`请手动打开: ${url}`); });
  }
});
process.stdin.resume();