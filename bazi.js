// 鍏瓧鎺掔洏瀹屾暣鐗?v4 - taibu-core (hhszzzz/taibu)
const { calculateBazi, calculateBaziDayun, calculateBaziFiveElementsStats, calculateBaziLiuYueData, toBaziDayunJson } = require('taibu-core');
const http = require('http');
const { exec } = require('child_process');
const PORT = process.env.PORT || 8888;

const STEM_ELE={'鐢?:'鏈?,'涔?:'鏈?,'涓?:'鐏?,'涓?:'鐏?,'鎴?:'鍦?,'宸?:'鍦?,'搴?:'閲?,'杈?:'閲?,'澹?:'姘?,'鐧?:'姘?};
const BRANCH_ELE={'瀛?:'姘?,'涓?:'鍦?,'瀵?:'鏈?,'鍗?:'鏈?,'杈?:'鍦?,'宸?:'鐏?,'鍗?:'鐏?,'鏈?:'鍦?,'鐢?:'閲?,'閰?:'閲?,'鎴?:'鍦?,'浜?:'姘?};
const ELE_COLORS={'閲?:'#f0c040','鏈?:'#3fb950','姘?:'#58a6ff','鐏?:'#f85149','鍦?:'#e88830'};
const BRANCH_HIDDEN={
  '瀛?:[{s:'鐧?,q:'鏈皵'}],
  '涓?:[{s:'宸?,q:'鏈皵'},{s:'鐧?,q:'涓皵'},{s:'杈?,q:'浣欐皵'}],
  '瀵?:[{s:'鐢?,q:'鏈皵'},{s:'涓?,q:'涓皵'},{s:'鎴?,q:'浣欐皵'}],
  '鍗?:[{s:'涔?,q:'鏈皵'}],
  '杈?:[{s:'鎴?,q:'鏈皵'},{s:'涔?,q:'涓皵'},{s:'鐧?,q:'浣欐皵'}],
  '宸?:[{s:'涓?,q:'鏈皵'},{s:'搴?,q:'涓皵'},{s:'鎴?,q:'浣欐皵'}],
  '鍗?:[{s:'涓?,q:'鏈皵'},{s:'宸?,q:'涓皵'}],
  '鏈?:[{s:'宸?,q:'鏈皵'},{s:'涓?,q:'涓皵'},{s:'涔?,q:'浣欐皵'}],
  '鐢?:[{s:'搴?,q:'鏈皵'},{s:'澹?,q:'涓皵'},{s:'鎴?,q:'浣欐皵'}],
  '閰?:[{s:'杈?,q:'鏈皵'}],
  '鎴?:[{s:'鎴?,q:'鏈皵'},{s:'杈?,q:'涓皵'},{s:'涓?,q:'浣欐皵'}],
  '浜?:[{s:'澹?,q:'鏈皵'},{s:'鐢?,q:'涓皵'}],
};
function ec(c){return ELE_COLORS[STEM_ELE[c]||BRANCH_ELE[c]]||'#888';}
function eb(c){return ec(c)+'22';}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

function getTenGod(dm, st) {
  const T = '鐢蹭箼涓欎竵鎴婂繁搴氳緵澹櫢';
  const d = T.indexOf(dm), s = T.indexOf(st);
  if (d === s) return '姣旇偐';
  const dg = d >> 1, sg = s >> 1;
  const same = (d & 1) === (s & 1);
  const rel = (sg - dg + 5) % 5;
  if (rel === 0) return '鍔储';
  if (rel === 1) return same ? '椋熺' : '浼ゅ畼';
  if (rel === 2) return same ? '鍋忚储' : '姝ｈ储';
  if (rel === 3) return same ? '涓冩潃' : '姝ｅ畼';
  return same ? '鍋忓嵃' : '姝ｅ嵃';
}
function getYearPillar(year) {
  const TG = '鐢蹭箼涓欎竵鎴婂繁搴氳緵澹櫢', DZ = '瀛愪笐瀵呭嵂杈板烦鍗堟湭鐢抽厜鎴屼亥';
  return { stem: TG[((year - 4) % 10 + 10) % 10], branch: DZ[((year - 4) % 12 + 12) % 12] };
}

function calc(input) {
  const bz = calculateBazi(input);
  const dy = calculateBaziDayun(input);
  const dayun = toBaziDayunJson(dy);
  const dm = bz.dayMaster;

  // 20骞存祦骞达細褰撳墠澶ц繍10骞?+ 涓嬩釜澶ц繍10骞?  const liuNian20 = [];
  const now = new Date();
  const curYear = now.getFullYear();
  const dyList = dayun.澶ц繍鍒楄〃 || [];
  let curIdx = -1;
  for (let i = 0; i < dyList.length; i++) {
    if (curYear >= dyList[i].璧疯繍骞翠唤 && curYear <= dyList[i].璧疯繍骞翠唤 + 9) { curIdx = i; break; }
  }
  const targets = [];
  if (curIdx >= 0) {
    targets.push(dyList[curIdx]);
    if (curIdx + 1 < dyList.length) targets.push(dyList[curIdx + 1]);
  }
  for (const dyStep of targets) {
    for (let y = dyStep.璧疯繍骞翠唤; y <= dyStep.璧疯繍骞翠唤 + 9; y++) {
      const yp = getYearPillar(y);
      const tg = getTenGod(dm, yp.stem);
      const bh = BRANCH_HIDDEN[yp.branch] || [];
      const hs = bh.map(b => ({ stem: b.s, qiType: b.q, tenGod: getTenGod(dm, b.s) }));
      liuNian20.push({ year: y, dayunGZ: dyStep.骞叉敮, yearGZ: yp.stem + yp.branch, stem: yp.stem, branch: yp.branch, tenGod: tg, hiddenStems: hs });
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
    dayun,
    liuNian20,
  };
}

const FORM_HTML = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>鍏瓧鎺掔洏</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Microsoft YaHei',sans-serif;background:linear-gradient(170deg,#0a0e14,#131920);min-height:100vh;color:#c9d1d9;display:flex;align-items:center;justify-content:center;padding:20px}.w{max-width:460px;width:100%}h1{text-align:center;font-size:2.2em;margin-bottom:4px;background:linear-gradient(135deg,#e88830,#f0a040,#e88830);-webkit-background-clip:text;-webkit-text-fill-color:transparent}.sub{text-align:center;color:#555;margin-bottom:28px;font-size:0.82em;line-height:1.5}.card{background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:28px}label{display:block;color:#7d8590;font-size:0.8em;margin-bottom:4px;margin-top:12px}label:first-of-type{margin-top:0}input,select{width:100%;padding:11px 14px;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.12);border-radius:10px;color:#fff;font-size:1em;outline:none}input:focus,select:focus{border-color:#e88830}.row{display:flex;gap:10px}.row>div{flex:1}button{width:100%;margin-top:20px;padding:14px;background:linear-gradient(135deg,#e88830,#f0a040);border:none;border-radius:10px;color:#0a0e14;font-size:1.1em;font-weight:bold;cursor:pointer}button:hover{transform:translateY(-1px);box-shadow:0 6px 24px rgba(232,136,48,0.3)}.ft{text-align:center;color:#2a3040;font-size:0.72em;margin-top:20px}</style></head><body><div class="w"><h1>馃敭 鍏瓧鎺掔洏</h1><p class="sub">寮曟搸 <b style="color:#e88830">taibu-core v3.5.0</b><br>hhszzzz/taibu 猸?22 路 15绉嶆湳鏁板叏濂?/p><div class="card"><form method="POST" action="/"><div class="row"><div><label>鍑虹敓骞?/label><input name="y" type="number" placeholder="1990" min="1900" max="2100" required value="1990"></div><div><label>鏈?/label><input name="m" type="number" placeholder="5" min="1" max="12" required value="5"></div><div><label>鏃?/label><input name="d" type="number" placeholder="15" min="1" max="31" required value="15"></div></div><div class="row"><div><label>鏃?0-23)</label><input name="h" type="number" placeholder="8" min="0" max="23" required value="8"></div><div><label>鍒?/label><input name="min" type="number" placeholder="30" min="0" max="59" value="30"></div></div><div class="row"><div><label>鎬у埆</label><select name="sex"><option value="male">鐢?/option><option value="female">濂?/option></select></div><div><label>鍘嗘硶</label><select name="cal"><option value="solar">鍏巻</option><option value="lunar">鍐滃巻</option></select></div></div><button type="submit">馃攳 鎺掔洏</button></form></div><div class="ft">寮曟搸 <a href="https://github.com/hhszzzz/taibu" style="color:#e88830;text-decoration:none" target="_blank">hhszzzz/taibu</a> MIT</div></div></body></html>`;

function resultPage(data, error) {
  if (error) return FORM_HTML.replace('</form>',`</form><div style="background:rgba(255,50,50,0.08);border:1px solid rgba(255,50,50,0.25);color:#f87171;padding:10px 14px;border-radius:10px;margin:14px 0;font-size:0.88em">鉂?${esc(error)}</div>`);
  const { input, dayMaster, gender, taiYuan, mingGong, trueSolar, kongWang, fourPillars, relations, tianGanWuHe, tianGanChongKe, diZhiBanHe, diZhiSanHui, fiveElements, dayun, liuNian20 } = data;
  const pn = ['骞存煴','鏈堟煴','鏃ユ煴','鏃舵煴'], pk = ['year','month','day','hour'];
  const pss = pk.map(k=>fourPillars[k].shenSha||[]);
  const wxMax = Math.max(...Object.values(fiveElements), 1);
  let ra = []; relations.forEach(r=>{ra.push(r.description||`${r.type}:${(r.pillars||[]).join(',')}`)});
  tianGanWuHe.forEach(r=>ra.push(`澶╁共浜斿悎: ${r.stemA}${r.stemB}鍖?{r.resultElement} (${(r.positions||[]).join(',')})`));
  tianGanChongKe.forEach(r=>ra.push(`澶╁共鍐插厠: ${r.stemA}鈫?{r.stemB} (${(r.positions||[]).join(',')})`));
  diZhiBanHe.forEach(r=>ra.push(`鍦版敮鍗婂悎: ${(r.branches||[]).join('')}鍖?{r.resultElement}路缂?{r.missingBranch} (${(r.positions||[]).join(',')})`));
  diZhiSanHui.forEach(r=>ra.push(`鍦版敮涓変細: ${(r.branches||[]).join('')}浼?{r.element}鏂瑰眬 (${(r.positions||[]).join(',')})`));
  const bs = `${input.birthYear}骞?{String(input.birthMonth).padStart(2,'0')}鏈?{String(input.birthDay).padStart(2,'0')}鏃?${String(input.birthHour).padStart(2,'0')}:${String(input.birthMinute||0).padStart(2,'0')}`;
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>鍏瓧-${input.birthYear}${input.birthMonth}${input.birthDay}</title><style>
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
/* 澶ц繍鍨傜洿鍗＄墖 */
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
/* 娴佸勾20骞村崱鐗?*/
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
<h1><b>馃敭 ${esc(dayMaster)}鍛?路 鍏瓧鎺掔洏</b></h1>
<p class="sb">寮曟搸 taibu-core 路 hhszzzz/taibu 猸?22</p>
<a href="/" class="bk">鈫?杩斿洖閲嶆柊杈撳叆</a>

<div class="cd"><h2>馃搮 鍩烘湰淇℃伅</h2><div class="ir">
<div class="it"><span class="k">鍑虹敓</span><br>${bs}</div>
<div class="it"><span class="k">鎬у埆</span><br>${gender==='male'?'鐢封檪':'濂斥檧'}</div>
<div class="it"><span class="k">鏃ヤ富</span><br><span style="color:${ec(dayMaster)};font-weight:bold">${esc(dayMaster)}</span></div>
<div class="it"><span class="k">鍘嗘硶</span><br>${input.calendarType==='lunar'?'鍐滃巻':'鍏巻'}</div>
${taiYuan?`<div class="it"><span class="k">鑳庡厓</span><br><span style="color:#bc8cff">${esc(taiYuan)}</span></div>`:''}
${mingGong?`<div class="it"><span class="k">鍛藉</span><br><span style="color:#3fb950">${esc(mingGong)}</span></div>`:''}
${kongWang?`<div class="it"><span class="k">绌轰骸</span><br><span style="color:#6e7681">${esc(kongWang.xun)} 路 ${esc((kongWang.kongZhi||[]).join(''))}</span></div>`:''}
${trueSolar&&trueSolar.hasAdjustment?`<div class="it"><span class="k">鐪熷お闃虫椂</span><br>${esc(trueSolar.adjustedHour)}:${esc(String(trueSolar.adjustedMinute||0).padStart(2,'0'))}</div>`:''}
</div></div>

<div class="cd"><h2>馃彌锔?鍥涙煴鍏瓧</h2>
<div class="lg">${pn.map((n,i)=>`<div class="ld"><span class="ldot" style="background:${ec(fourPillars[pk[i]].stem)}"></span>${n}${i===2?'(鏃ヤ富)':''}</div>`).join('')}</div>
<div class="pg">
${pk.map((k,i)=>{
  const p=fourPillars[k], hs=p.hiddenStems||[], isDay=i===2;
  return `<div class="pc">
    <div class="pl" style="background:${eb(p.stem)};color:${ec(p.stem)}">${pn[i]}${isDay?' 路 鏃ヤ富':''}</div>
    <div class="sr"><div class="sc" style="color:${ec(p.stem)}">${esc(p.stem)}</div><div class="sl">${isDay?'鏃ヤ富':esc(p.tenGod)}</div></div>
    <div class="sd"></div>
    <div class="sr"><div class="sc" style="color:${ec(p.branch)}">${esc(p.branch)}</div><div class="sl">${p.diShi||''}</div></div>
    <div class="hg">${hs.map(h=>`<div class="ht"><span style="color:${ec(h.stem)};font-size:1.1em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="pe"><span>${esc(p.naYin)}</span>${p.kongWang&&p.kongWang.isKong?'<span style="color:#f85149">绌轰骸</span>':''}</div>
  </div>`;
}).join('')}
</div></div>

${pss.some(a=>a.length)?`<div class="cd"><h2>猸?绁炵厼</h2><div class="pg">${pss.map((ss,i)=>`<div class="ss-col">${ss.length?ss.map(s=>`<div class="ss-tag" style="color:${ec(fourPillars[pk[i]].stem)}">${esc(s)}</div>`).join(''):'<div class="ss-tag" style="opacity:0.3">鈥?/div>'}</div>`).join('')}</div></div>`:''}

<div class="cd"><h2>鈿栵笍 浜旇鍔涢噺</h2>
${['閲?,'鏈?,'姘?,'鐏?,'鍦?].map(el=>`<div class="el-row"><span class="ew">${el}</span><div class="eb"><div class="ef" style="width:${(fiveElements[el]/wxMax*100)|0}%;background:${ELE_COLORS[el]}"></div></div><span class="ev">${fiveElements[el]}</span></div>`).join('')}
</div>

<div class="cd"><h2>馃敆 骞叉敮鍏崇郴</h2>
<div class="rl">${ra.length?ra.map(r=>`<div>鈻?${esc(r)}</div>`).join(''):'<span class="empty">姝ゅ叓瀛楁棤鐗规畩鍒戝啿鍚堝</span>'}</div>
</div>

${dayun?`<div class="cd"><h2>馃搱 澶ц繍</h2>
<div class="sbx"><span><span style="color:#7d8590">璧疯繍骞撮緞</span> <span class="bg">${dayun.璧疯繍淇℃伅.璧疯繍骞撮緞}宀?/span></span><span style="color:#6e7681;font-size:0.82em">${dayun.璧疯繍淇℃伅.璧疯繍璇︽儏}</span></div>
<div class="dy-grid">${(dayun.澶ц繍鍒楄〃||[]).map(d=>{
  const hc=d.钘忓共||[];
  const gz=d.骞叉敮||'';
  const stem=gz[0]||'?';
  const branch=gz[1]||'?';
  // 鍚堝苟锛欱RANCH_HIDDEN 鎻愪緵骞叉敮+姘旂被锛岃棌骞叉彁渚涘崄绁?  const bh=BRANCH_HIDDEN[branch]||[];
  const tgMap={}; hc.forEach(h=>{tgMap[h.澶╁共]=h.鍗佺;});
  const hs=bh.map(b=>({stem:b.s,qiType:b.q,tenGod:tgMap[b.s]||'鈥?}));
  return `<div class="dyc">
    <div class="dy-hd" style="background:${eb(stem)};color:${ec(stem)}">${d.璧疯繍骞撮緞}-${parseInt(d.璧疯繍骞撮緞)+9}宀?/div>
    <div class="dy-sr"><div class="dy-sc" style="color:${ec(stem)}">${esc(stem)}</div><div class="dy-sl">${esc(d.鍗佺||'')}</div></div>
    <div class="dy-sd"></div>
    <div class="dy-sr"><div class="dy-sc" style="color:${ec(branch)}">${esc(branch)}</div><div class="dy-sl">&nbsp;</div></div>
    <div class="dy-hg">${hs.map(h=>`<div class="dy-ht"><span style="color:${ec(h.stem)};font-size:1.05em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888;font-size:0.78em">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="dy-pe">${d.璧疯繍骞翠唤}骞磋捣</div>
  </div>`;
}).join('')}</div></div>`:''}

${liuNian20&&liuNian20.length?`<div class="cd"><h2>馃搮 娴佸勾涓€瑙?(20骞?</h2>
<div class="ln-grid">${liuNian20.map((ln,i)=>{
  const isNext = i >= 10;
  return `<div class="lnc${isNext?' lnc-next':''}">
    <div class="ln-hd" style="background:${eb(ln.stem)};color:${ec(ln.stem)}">${ln.year}${isNext?'<br><span style="font-size:0.75em;opacity:0.7">'+esc(ln.dayunGZ)+'杩?/span>':''}</div>
    <div class="ln-sr"><div class="ln-sc" style="color:${ec(ln.stem)}">${esc(ln.stem)}</div><div class="ln-sl">${esc(ln.tenGod)}</div></div>
    <div class="ln-sd"></div>
    <div class="ln-sr"><div class="ln-sc" style="color:${ec(ln.branch)}">${esc(ln.branch)}</div><div class="ln-sl">&nbsp;</div></div>
    <div class="ln-hg">${ln.hiddenStems.map(h=>`<div class="ln-ht"><span style="color:${ec(h.stem)};font-size:1em;font-weight:bold">${esc(h.stem)}</span><br><span style="color:#7d8590">${esc(h.qiType)}</span><br><span style="color:#888;font-size:0.75em">${esc(h.tenGod)}</span></div>`).join('')}</div>
    <div class="ln-pe">${esc(ln.dayunGZ)}杩?/div>
  </div>`;
}).join('')}</div></div>`:''}

<div class="ft"><div>鎺掔洏寮曟搸 <a href="https://github.com/hhszzzz/taibu" target="_blank">hhszzzz/taibu</a> (MIT寮€婧? 路 鍏瓧路绱井路鍏埢路濂囬棬路澶у叚澹锋鑺甭峰皬鍏，路澶箼路濉旂綏路鍗犳槦鈥斺€?5绉嶆湳鏁?/div></div>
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
        if (!y || !m || !d || isNaN(h)) { res.end(resultPage(null, '璇峰畬鏁村～鍐欏嚭鐢熷勾鏈堟棩鏃?)); return; }
        res.end(resultPage(calc({ birthYear: y, birthMonth: m, birthDay: d, birthHour: h, birthMinute: parseInt(p.get('min')) || 0, gender: p.get('sex') || 'male', calendarType: p.get('cal') || 'solar' })));
      } catch(e) { res.end(resultPage(null, '璁＄畻閿欒: ' + e.message)); }
    });
    return;
  }
  res.end(FORM_HTML);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.log('绔彛 8888 宸茶鍗犵敤锛岃璁块棶 http://localhost:8888'); }
  else { console.error('閿欒:', e.message); }
  process.exit(1);
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n鍏瓧鎺掔洏宸插惎鍔? ${url}\n寮曟搸: taibu-core v3.5.0\n`);
  if (!process.env.PORT) {
    exec(process.platform==='win32'?`start "" "${url}"`:`open "${url}"`, (err) => { if(err) console.log(`璇锋墜鍔ㄦ墦寮€: ${url}`); });
  }
});
process.stdin.resume();