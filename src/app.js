(function(){
'use strict';
// 主要資料開頁就讀；小時級明細（rows／rows85）等打開「趨勢探索」才解析，首頁不必等
const readJSON = id => JSON.parse(document.getElementById(id).textContent);
const D = readJSON('data-core');
const DOWN = ['一','二','三','四','五','六','日'];
const CLN = ['A','B','C','D'];
const CLNAME = {A:'A 一般', B:'B 一般', C:'C 愛心', D:'D 號'};
const CLCOL = {A:'var(--s1)', B:'var(--s2)', C:'var(--s3)', D:'var(--s4)'};
const YCOL = {2024:'var(--y1)', 2025:'var(--y2)', 2026:'var(--y3)'};
const DOWCOL = ['var(--s1)','var(--s2)','var(--s4)','var(--s5)','var(--s6)','var(--s3)'];
const LV = [['輕','lv0'],['一般','lv1'],['忙','lv2'],['尖峰','lv3']];
const $ = (s, el) => (el||document).querySelector(s);
const el = (tag, attrs, html) => { const e = document.createElement(tag); if(attrs) for(const k in attrs){ if(k==='class') e.className=attrs[k]; else if(k==='style') e.style.cssText=attrs[k]; else e.setAttribute(k, attrs[k]); } if(html!=null) e.innerHTML = html; return e; };
const fmt = (v, d=1) => { if(v==null || isNaN(v)) return '–'; v = Number(v); if(Math.abs(v) < Math.pow(10, -d)/2) v = 0; return v.toLocaleString('zh-TW', {minimumFractionDigits:d, maximumFractionDigits:d}); };
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt0 = v => fmt(v, 0);
const pct = (a, b) => (b ? ((a-b)/b*100) : null);
const tip = $('#tip');
function showTip(html, x, y){ tip.innerHTML = html; tip.style.display='block'; const w = tip.offsetWidth, h = tip.offsetHeight; let L = x+14, T = y+14; if(L+w > innerWidth-8) L = x-w-14; if(T+h > innerHeight-8) T = y-h-14; tip.style.left = L+'px'; tip.style.top = T+'px'; }
function hideTip(){ tip.style.display='none'; }

// ---------- 日期前處理
const DT = D.dates.map(x => { const [y,m,d] = x.d.split('-').map(Number); const dt = new Date(y, m-1, d); const iso = isoWeek(dt); return Object.assign({}, x, {y, m, dd:d, iw:iso[1], iy:iso[0], wom: Math.ceil(d/7), ts: dt.getTime()}); });
function isoWeek(dt){ const d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate())); const day = d.getUTCDay()||7; d.setUTCDate(d.getUTCDate()+4-day); const y = d.getUTCFullYear(); const ys = new Date(Date.UTC(y,0,1)); return [y, Math.ceil((((d-ys)/86400000)+1)/7)]; }
const pad2 = n => String(n).padStart(2,'0');
$('#subtitle').textContent = `實際資料到 ${D.meta.last_date}｜忙碌預測到 ${D.forecast.horizon_end}`;

// ---------- 聚合核心
const DIMS = {
  year:{ date:true, key:x=>String(x.y), label:k=>k+' 年', color:k=>YCOL[k]||'var(--s5)', order:(a,b)=>a.localeCompare(b) },
  month:{ date:true, key:x=>pad2(x.m), label:k=>Number(k)+' 月', order:(a,b)=>a.localeCompare(b) },
  ym:{ date:true, key:x=>x.y+'-'+pad2(x.m), label:k=>k, order:(a,b)=>a.localeCompare(b) },
  yw:{ date:true, key:x=>x.iy+'-W'+pad2(x.iw), label:k=>k, order:(a,b)=>a.localeCompare(b) },
  week:{ date:true, key:x=>'W'+pad2(x.iw), label:k=>'第'+Number(k.slice(1))+'週', order:(a,b)=>a.localeCompare(b) },
  ymd:{ date:true, key:x=>x.d, label:k=>k, order:(a,b)=>a.localeCompare(b) },
  md:{ date:true, key:x=>pad2(x.m)+'-'+pad2(x.dd), label:k=>Number(k.slice(0,2))+'/'+Number(k.slice(3)), order:(a,b)=>a.localeCompare(b) },
  dow:{ date:true, key:x=>String(x.w), label:k=>'星期'+DOWN[+k], color:k=>DOWCOL[+k], order:(a,b)=>a-b },
  wom:{ date:true, key:x=>String(x.wom), label:k=>'第'+k+'週', order:(a,b)=>a-b },
  hour:{ date:false, key:(x,r)=>pad2(r[1]), label:k=>Number(k)+'時', order:(a,b)=>a.localeCompare(b) },
  cls:{ date:false, key:(x,r)=>CLN[r[2]], label:k=>CLNAME[k], color:k=>CLCOL[k], order:(a,b)=>a.localeCompare(b) },
  none:{ date:true, key:()=>'全部', label:k=>'全部', color:()=>'var(--s1)', order:()=>0 },
};
// 明細以欄位陣列儲存：i 為日期索引的差分、tds／tws 為分鐘×10 的整數
const rowCache = {};
function loadRows(age){
  if(rowCache[age]) return rowCache[age];
  const c = readJSON(age==='85' ? 'data-rows85' : 'data-rows'); const i = Int32Array.from(c.i); for(let k=1;k<i.length;k++) i[k] += i[k-1];
  return rowCache[age] = {len:i.length, i, h:Uint8Array.from(c.h), c:Uint8Array.from(c.c), n:Int32Array.from(c.n), b:Int32Array.from(c.b), nd:Int32Array.from(c.nd), td:Float64Array.from(c.td), nw:Int32Array.from(c.nw), tw:Float64Array.from(c.tw)};
}
// 日期維度的鍵只算一次，之後用整數代碼加總
const dimCache = {};
function dimCodes(name){
  if(dimCache[name]) return dimCache[name];
  const dim = DIMS[name]; let keys, code;
  if(dim.date){ const ks = DT.map(x=>dim.key(x)); keys = [...new Set(ks)].sort(dim.order); const m = new Map(keys.map((k,i)=>[k,i])); code = Int32Array.from(ks, k=>m.get(k)); }
  else if(name==='hour'){ keys = Array.from({length:24}, (_,h)=>pad2(h)); }
  else { keys = CLN.slice(); }
  return dimCache[name] = {keys, code, date:dim.date, hour:name==='hour'};
}
function filterDateIdx(f){ const s = new Set(); DT.forEach((x,i)=>{ if(!f.years.has(x.y)) return; if(!f.dows.has(x.w)) return; if(f.normalOnly && !x.nrm) return; if(f.age==='85' && x.d>D.meta.last85) return; s.add(i); }); return s; }
// 回傳 {xs:[keys], xlabels, series:[{key,name,color,vals:[...],days:[...]}]}
function aggregate(f, xDim, sDim){
  const T = loadRows(f.age), ds = filterDateIdx(f), X = dimCodes(xDim), S = dimCodes(sDim);
  const nx = X.keys.length, ns = S.keys.length, N = nx*ns;
  const dateOn = new Uint8Array(DT.length), hourOn = new Uint8Array(24), clsOn = new Uint8Array(CLN.length);
  const dcX = X.date ? nx : 1, dcS = S.date ? ns : 1, days = new Int32Array(dcX*dcS);
  ds.forEach(i => { dateOn[i] = 1; days[(X.date?X.code[i]:0)*dcS + (S.date?S.code[i]:0)]++; });
  f.hours.forEach(h => { hourOn[h] = 1; }); CLN.forEach((k,j) => { if(f.classes.has(k)) clsOn[j] = 1; });
  const seen = new Uint8Array(N), n = new Float64Array(N), b = new Float64Array(N), nd = new Float64Array(N), td = new Float64Array(N), nw = new Float64Array(N), tw = new Float64Array(N);
  for(let r=0; r<T.len; r++){
    const i = T.i[r], h = T.h[r], c = T.c[r]; if(!dateOn[i] || !hourOn[h] || !clsOn[c]) continue;
    const k = (X.date ? X.code[i] : X.hour ? h : c)*ns + (S.date ? S.code[i] : S.hour ? h : c);
    seen[k] = 1; n[k] += T.n[r]; b[k] += T.b[r]; nd[k] += T.nd[r]; td[k] += T.td[r]; nw[k] += T.nw[r]; tw[k] += T.tw[r];
  }
  const xi = [], si = [];
  for(let x=0;x<nx;x++) for(let s=0;s<ns;s++) if(seen[x*ns+s]){ xi.push(x); break; }
  for(let s=0;s<ns;s++) for(let x=0;x<nx;x++) if(seen[x*ns+s]){ si.push(s); break; }
  const dayOf = (x,s) => days[(X.date?x:0)*dcS + (S.date?s:0)];
  const val = (x,s) => { const k = x*ns+s; if(!seen[k]) return null; const dy = dayOf(x,s);
    switch(f.metric){ case 'wait': return nw[k]>=5 ? tw[k]/10/nw[k] : null; case 'disp': return nd[k]>=5 ? td[k]/10/nd[k] : null; case 'n': return dy ? n[k]/dy : null; case 'bags': return dy ? b[k]/dy : null; case 'bpp': return n[k]>=5 ? b[k]/n[k] : null; } };
  const xs = xi.map(x=>X.keys[x]), SD = DIMS[sDim];
  return {xs, xlabels: xs.map(DIMS[xDim].label), series: si.map((s,j) => ({ key:S.keys[s], name:SD.label(S.keys[s]), color: SD.color ? SD.color(S.keys[s]) : `var(--s${(j%8)+1})`, vals: xi.map(x=>val(x,s)), days: xi.map(x=>dayOf(x,s)) }))};
}
const METRIC_NAME = {wait:'候藥時間（分）', disp:'調劑時間（分）', n:'領藥單數（張／日）', bags:'藥袋筆數（筆／日）', bpp:'每張藥袋筆數'};
const METRIC_D = {wait:1, disp:1, n:0, bags:0, bpp:2};

// ---------- 圖表基礎
// 圖依容器實際寬度繪製，手機與放大畫面時字級維持 12px；列印時改用固定寬度
let printWidth = 0;
const chartW = c => printWidth || Math.max(260, Math.round(c.clientWidth || 760));
const textW = s => { let w = 0; for(const ch of String(s)) w += ch.charCodeAt(0)>255 ? 12.5 : 7; return w; };
const DASH = ['', '8 4', '2 4', '10 3 2 3', '14 5', '5 2'];
function niceMax(v){ if(!(v>0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const f = v/p; const n = f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10; return n*p; }
// 刻度間距與上限一起決定：約 4–6 格，上限貼近資料最大值
const tickStep = v => niceMax(v/5.5);
function ticks(max){ const step = tickStep(max); const out=[]; for(let v=0; v<=max+step*1e-6; v+=step) out.push(+v.toFixed(6)); return out; }
function axisMax(v){ if(!(v>0)) return 1; const step = tickStep(v); return +(Math.ceil(v/step - 1e-9)*step).toFixed(6); }
function legend(container, series, line){ if(!container) return; container.innerHTML = series.map((s,j)=>`<span>${line ? `<svg width="26" height="10" aria-hidden="true"><line x1="1" x2="25" y1="5" y2="5" style="stroke:${s.color};stroke-width:2.6;stroke-dasharray:${DASH[j%DASH.length]||'none'}"/></svg>` : `<i style="background:${s.color}"></i>`}<b>${s.name}</b></span>`).join(''); }
function emptyChart(container, msg){ container.innerHTML = `<div class="empty">${msg||'這個條件下的資料太少，畫不出圖。請放寬上方的篩選條件。'}</div>`; }
// 游標、觸控、鍵盤（左右鍵）共用同一套讀值方式
function bindCursor(sv, n, xAt, htmlAt, onPick){
  const xh = sv.querySelector('.xh'); let cur = -1;
  const place = (i, x, y) => { cur = i; if(xh){ xh.setAttribute('x1', xAt(i)); xh.setAttribute('x2', xAt(i)); xh.style.display = 'block'; } showTip(htmlAt(i), x, y); };
  const off = () => { if(xh) xh.style.display = 'none'; hideTip(); };
  const at = ev => { const r = sv.getBoundingClientRect(); const px = (ev.clientX-r.left)*(sv.viewBox.baseVal.width/r.width); let best = 0, bd = 1e9; for(let i=0;i<n;i++){ const d = Math.abs(xAt(i)-px); if(d<bd){ bd = d; best = i; } } place(best, ev.clientX, ev.clientY); };
  sv.addEventListener('pointermove', ev => { if(ev.pointerType!=='touch') at(ev); });
  sv.addEventListener('click', at);
  sv.addEventListener('pointerleave', ev => { if(ev.pointerType!=='touch') off(); });
  sv.addEventListener('blur', off);
  sv.addEventListener('keydown', ev => { if(ev.key==='Escape'){ off(); return; } const step = {ArrowRight:1, ArrowLeft:-1}[ev.key]; if(!step) return; ev.preventDefault(); const i = Math.min(n-1, Math.max(0, cur<0 ? (step>0?0:n-1) : cur+step)); const r = sv.getBoundingClientRect(); place(i, r.left + xAt(i)*r.width/sv.viewBox.baseVal.width, r.top+20); $('#live').textContent = tip.innerText.replace(/\n+/g, '，'); });
}
const svgOpen = (W, H, o) => `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(o.aria||'圖表')}（可用左右方向鍵逐點讀數值）">`;
// 折線圖（多序列、同一 y 軸）
function lineChart(container, o){
  const series = o.series.filter(s => s.vals.some(v => v!=null)); if(!series.length){ emptyChart(container); return; }
  const W = chartW(container), H = o.height||230, ML = 44, MT = 14, MB = 26; const xs = o.xlabels, n = xs.length;
  const ends = o.labelEnds && series.length<=6; const named = ends && series.length>1 && W>=520;
  const endTxt = s => { for(let i=n-1;i>=0;i--) if(s.vals[i]!=null) return {i, t: (named ? s.name+' ' : '')+fmt(s.vals[i], o.yd??1)}; };
  const MR = ends ? 14 + Math.max(...series.map(s => textW(endTxt(s).t))) : 16;
  let max = 0; series.forEach(s => s.vals.forEach(v => { if(v!=null && v>max) max=v; }));
  const ymax = o.ymax || axisMax(max*1.05); const tk = ticks(ymax); const yv = v => MT + (H-MT-MB) * (1 - v/ymax); const xv = i => n<=1 ? (ML+W-MR)/2 : ML + (W-ML-MR) * (i/(n-1));
  let svg = svgOpen(W, H, o);
  tk.forEach(t => { svg += `<line class="gl" x1="${ML}" x2="${W-MR}" y1="${yv(t)}" y2="${yv(t)}"/><text class="tick" x="${ML-6}" y="${yv(t)+4}" text-anchor="end">${fmt(t, Number.isInteger(tk[1]) ? 0 : (o.yd ?? 1))}</text>`; });
  svg += `<line class="ax" x1="${ML}" x2="${W-MR}" y1="${yv(0)}" y2="${yv(0)}"/>`;
  const lw = Math.max(...xs.map(textW))+12, every = Math.max(1, Math.ceil(n*lw/(W-ML-MR)));
  xs.forEach((l,i) => { if(i%every===0) svg += `<text class="tick" x="${xv(i)}" y="${H-MB+17}" text-anchor="middle">${l}</text>`; });
  series.forEach((s,j) => { let d=''; let pen=false; s.vals.forEach((v,i)=>{ if(v==null){ pen=false; return; } d += (pen?'L':'M') + xv(i).toFixed(1)+' '+yv(v).toFixed(1)+' '; pen=true; }); svg += `<path class="ln" d="${d}" fill="none" style="stroke:${s.color};stroke-width:2.4;stroke-linejoin:round;stroke-dasharray:${DASH[j%DASH.length]||'none'}"/>`; if(n<=40) s.vals.forEach((v,i)=>{ if(v!=null) svg += `<circle cx="${xv(i).toFixed(1)}" cy="${yv(v).toFixed(1)}" r="3" style="fill:${s.color};stroke:var(--surface);stroke-width:1.5"/>`; }); });
  if(ends){ const L = series.map(s => { const e = endTxt(s); return {x: xv(e.i)+8, y: yv(s.vals[e.i])+4, t: e.t}; }).sort((a,b)=>a.y-b.y);
    for(let i=1;i<L.length;i++) if(L[i].y-L[i-1].y<14) L[i].y = L[i-1].y+14;
    const over = L[L.length-1].y-(H-MB+2); if(over>0) for(let i=L.length-1, lim=H-MB+2; i>=0; i--, lim-=14) L[i].y = Math.min(L[i].y, lim);
    L.forEach(l => { svg += `<text class="lbl" x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}">${l.t}</text>`; }); }
  if(o.marks) o.marks.forEach(m => { const i = xs.indexOf(m.x); if(i<0) return; const right = xv(i) > (W-MR) - 90; svg += `<line x1="${xv(i)}" x2="${xv(i)}" y1="${MT}" y2="${yv(0)}" style="stroke:var(--crit);stroke-dasharray:3 3"/><text class="tick" x="${right ? xv(i)-4 : xv(i)+4}" y="${H-MB-8}" text-anchor="${right ? 'end' : 'start'}" style="fill:var(--crit)">${m.label}</text>`; });
  svg += `<line class="xh" x1="0" x2="0" y1="${MT}" y2="${yv(0)}" style="stroke:var(--ink-2);display:none"/><rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
  container.innerHTML = svg;
  bindCursor(container.firstChild, n, xv, i => `<div class="t">${o.tipTitle ? o.tipTitle(i) : xs[i]}</div>` + series.map(s => `<div><i style="background:${s.color}"></i>${s.name}：<b>${fmt(s.vals[i], o.yd??1)}</b>${s.days && o.showDays ? ` <span class="small">(${s.days[i]} 天)</span>`:''}</div>`).join(''));
}
// 長條圖（分組或單序列；可依值上色；topText 在柱上加文字，不只靠顏色）
function barChart(container, o){
  const series = o.series; if(!series.some(s=>s.vals.some(v=>v!=null))){ emptyChart(container); return; }
  const W = chartW(container), H = o.height||230, ML = 44, MR = 10, MT = 20, MB = 26; const xs = o.xlabels, n = xs.length;
  let max=0, min=0; series.forEach(s=>s.vals.forEach(v=>{ if(v!=null&&v>max) max=v; if(v!=null&&v<min) min=v; }));
  const ymax = o.ymax || axisMax(Math.max(max*1.05, o.hline||0)); const ymin = (o.ymin!=null) ? o.ymin : (min<0 ? -niceMax(-min*1.1) : 0); const tkPos = ticks(ymax); const stepT = tkPos.length>1 ? tkPos[1]-tkPos[0] : ymax; const tkNeg = []; if(ymin<0){ for(let t=-stepT; t>=ymin-1e-9; t-=stepT) tkNeg.push(+t.toFixed(6)); } const tk = tkPos.concat(tkNeg); const yv = v => MT + (H-MT-MB)*(1-(v-ymin)/(ymax-ymin)); const gw = (W-ML-MR)/n; const bw = Math.max(2, gw*0.78/series.length); const cx = i => ML+gw*(i+.5);
  let svg = svgOpen(W, H, o);
  tk.forEach(t => { svg += `<line class="gl" x1="${ML}" x2="${W-MR}" y1="${yv(t)}" y2="${yv(t)}"/><text class="tick" x="${ML-6}" y="${yv(t)+4}" text-anchor="end">${fmt(t, Number.isInteger(+stepT.toFixed(6)) ? 0 : (o.yd??1))}</text>`; });
  const lw = Math.max(...xs.map(textW))+8, every = Math.max(1, Math.ceil(lw/gw));
  xs.forEach((l,i)=>{ if(i%every===0) svg += `<text class="tick" x="${cx(i)}" y="${H-MB+17}" text-anchor="middle">${l}</text>`; });
  const lblFits = o.labels && Math.max(...series.map(s=>Math.max(...s.vals.map(v=>v==null?0:textW(fmt(v, o.yd??0)))))) <= (series.length===1 ? gw : bw)-1;
  series.forEach((s,j)=> s.vals.forEach((v,i)=>{ if(v==null) return; const x = ML + gw*i + gw*0.11 + j*bw; const col = s.colorAt ? s.colorAt(i) : s.color; svg += `<rect x="${x.toFixed(1)}" y="${Math.min(yv(v), yv(0)).toFixed(1)}" width="${Math.max(1, bw-1).toFixed(1)}" height="${Math.abs(yv(0)-yv(v)).toFixed(1)}" rx="3" style="fill:${col}"/>`; const top = o.topText ? o.topText(i) : (lblFits ? fmt(v, o.yd??0) : ''); if(top) svg += `<text class="lbl" x="${(x+bw/2).toFixed(1)}" y="${(v>=0 ? yv(v)-5 : yv(v)+13).toFixed(1)}" text-anchor="middle">${top}</text>`; }));
  if(o.hline!=null) svg += `<line x1="${ML}" x2="${W-MR}" y1="${yv(o.hline)}" y2="${yv(o.hline)}" style="stroke:var(--crit);stroke-width:1.6;stroke-dasharray:5 3"/>`;
  svg += `<line class="ax" x1="${ML}" x2="${W-MR}" y1="${yv(0)}" y2="${yv(0)}"/><line class="xh" x1="0" x2="0" y1="${MT}" y2="${H-MB}" style="stroke:var(--ink-2);stroke-dasharray:2 3;display:none"/><rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
  container.innerHTML = svg;
  bindCursor(container.firstChild, n, cx, i => `<div class="t">${o.tipTitle ? o.tipTitle(i) : xs[i]}</div>` + series.map(s => s.vals[i]==null ? '' : `<div><i style="background:${s.colorAt?s.colorAt(i):s.color}"></i>${s.name}：<b>${fmt(s.vals[i], o.yd??1)}</b></div>`).join('') + (o.extra ? o.extra(i) : ''));
}
// 熱圖：rows×cols 數值表；字色依格子底色挑對比較高的一個
const lum = c => { const f = c.map(v => { v /= 255; return v<=.03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); }); return .2126*f[0]+.7152*f[1]+.0722*f[2]; };
function heatmap(container, o){
  const vals = o.values; let mn = Infinity, mx = -Infinity; vals.forEach(r=>r.forEach(v=>{ if(v!=null){ if(v<mn) mn=v; if(v>mx) mx=v; } })); if(mx===-Infinity){ emptyChart(container); return; } if(o.min!=null) mn = o.min; if(!(mx>mn)) mx = mn+1;
  const A = hex2rgb(cssVar('--heat0')), B = hex2rgb(cssVar('--heat1'));
  let h = `<div class="tbx"><table class="heat"><caption class="vh">${esc(o.aria||'星期與小時對照表')}</caption><tr><td></td>${o.cols.map(c=>`<th scope="col">${c}</th>`).join('')}</tr>`;
  vals.forEach((r,i)=>{ h += `<tr><th scope="row">${o.rows[i]}</th>`; r.forEach((v,j)=>{ if(v==null){ h += '<td></td>'; return; } const t = Math.max(0, (v-mn)/(mx-mn)); const c = A.map((a,k)=>Math.round(a+(B[k]-a)*t)); h += `<td style="background:rgb(${c.join(',')});color:${lum(c)>0.179?'#000':'#fff'}" title="${o.rows[i]} ${o.cols[j]}：${fmt(v, o.d??1)}">${fmt(v, o.d??1)}</td>`; }); h += '</tr>'; });
  container.innerHTML = h + `</table></div><div class="scale"><span>小 ${fmt(mn, o.d??1)}</span><i style="background:linear-gradient(90deg,${cssVar('--heat0')},${cssVar('--heat1')})"></i><span>大 ${fmt(mx, o.d??1)}</span></div>`;
}
function cssVar(name){ const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || '#888888'; }
function hex2rgb(h){ h = h.replace('#',''); return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)]; }
function tableHTML(cols, rows, opts={}){ const t = `<table class="tb">${opts.caption?`<caption class="vh">${opts.caption}</caption>`:''}<thead><tr>${cols.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r,i)=>`<tr${opts.rowAttr?opts.rowAttr(r,i):''}>${r.map((c,j)=> j===0 ? `<th scope="row">${c}</th>` : `<td${opts.cellClass?` class="${opts.cellClass(c,i,j)}"`:''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; return opts.bare ? t : `<div class="tbx">${t}</div>`; }
function kpi(label, value, unit, delta){ return `<div class="kpi"><div class="l">${label}</div><div class="v">${value}<small>${unit||''}</small></div>${delta?`<div class="d ${delta.cls||''}">${delta.text}</div>`:''}</div>`; }

const FD = D.findings, ST = D.staffing, FC = D.forecast;

// ---------- 首頁：今天／下一個上班日
function dayCard(title, r){
  if(!r) return `<div class="day"><div class="day-h">${title}</div><p class="lead">今天沒有門診預測${NOW.getDay()===0?'（週日）':''}。</p></div>`;
  if(r.closed) return `<div class="day"><div class="day-h">${title}｜${md(r.date)}（${DOWN[r.dow]}）${badge(r)}</div><p class="lead">今天休診${r.note?`：${esc(r.note.replace('（醫院休診）',''))}`:''}</p></div>`;
  const L = dayLoad(r), w = L.worst;
  return `<div class="day lvb${r.level}"><div class="day-h">${title}｜${md(r.date)}（${DOWN[r.dow]}）${badge(r)}</div><p class="big">${plain(r)}</p><p class="lead">約 <b>${fmt0(r.n)}</b> 張，預估候藥 <b>${fmt(r.wait_est,1)}</b> 分</p><p class="lead">最吃緊：<b>${w.h} 時</b>，${w.s} 人在班，每人約 ${fmt0(w.load)} 張</p><button type="button" class="btn" data-day="${r.date}">看各小時</button></div>`;
}
function renderHero(){
  const t = fcRow(TODAY), nx = nextOpen(TODAY); const nx2 = nx && nextOpen(nx.date);
  if(!nx && !t){ $('#hero').innerHTML = `<div class="alert">忙碌預測只做到 ${FC.horizon_end}，已經過期，請更新資料。</div>`; $('#ov-strip').innerHTML = ''; return; }
  $('#hero').innerHTML = dayCard('今天', t) + (nx ? dayCard('下一個上班日', nx) : '') + (nx2 && (!t || t.closed) ? dayCard('再下一個上班日', nx2) : '');
  $('#ov-strip').innerHTML = FC.rows.filter(r=>r.date>=TODAY).slice(0,12).map(r => `<button type="button" class="dy" data-day="${r.date}"><span class="d">${md(r.date)}（${DOWN[r.dow]}）${r.date===TODAY?'<b>今天</b>':''}</span><span class="n">${r.closed?'–':fmt0(r.n)}</span>${badge(r)}${weekTop(r)?'<span class="tag">當週最多張</span>':''}<span class="small">${esc(r.note)}</span></button>`).join('');
}

// ---------- 總覽
function renderOverview(){
  renderHero();
  const k26 = FD.kpi['2026'].wd.same, k25 = FD.kpi['2025'].wd.same, k24 = FD.kpi['2024'].wd.same; const s26 = FD.kpi['2026'].sat.same, s25 = FD.kpi['2025'].sat.same;
  const rm = FD.recent_months; const base = (rm['7'].wait + rm['8'].wait)/2; const late = FD.since_sep.after, ld = D.meta.last_date.slice(5).replace('-','/');
  $('#ov-kpis').innerHTML = [
    kpi('2026 平日日均領藥單', fmt0(k26.n), '張', {text:`比 2025 同期 ${pct(k26.n,k25.n)>0?'+':''}${fmt(pct(k26.n,k25.n),1)}%（${fmt0(k25.n)} 張）`}),
    kpi('2026 平日候藥時間', fmt(k26.wait), '分', {text:`2025 同期 ${fmt(k25.wait)} 分 → 改善 ${fmt(k25.wait-k26.wait)} 分`, cls:'down'}),
    kpi('2026 平日調劑時間', fmt(k26.disp), '分', {text:`2025 同期 ${fmt(k25.disp)} 分｜2024 ${fmt(k24.disp)} 分`}),
    kpi('2026 週六候藥時間', fmt(s26.wait), '分', {text:`週六日均 ${fmt0(s26.n)} 張｜2025 同期 ${fmt(s25.wait)} 分`}),
    kpi('9 月以來平日候藥', fmt(late.wait), '分', {text:`9 月 ${fmt(rm['9'].wait)}、10 月 ${fmt(rm['10'].wait)}、11 月 ${fmt(rm['11'].wait)}、12 月至 ${ld} ${fmt(rm['12'].wait)} 分；比 7–8 月平均 ${fmt(base)} 分多 ${fmt(late.wait-base)} 分`, cls:'up'}),
    kpi('85 歲以上占領藥單', fmt(FD.ge85['2026'].share), '%', {text:`藥袋占 ${fmt(FD.ge85['2026'].bags_share)}%｜每張 ${fmt(FD.ge85['2026'].bpp,2)} 筆｜資料至 ${D.meta.last85.slice(5).replace('-','/')}`}),
  ].join('');
  // 月趨勢：候藥與調劑
  const mon = ST.monthly; const xs = mon.map(m=>m.ym);
  legend($('#ov-l1'), [{name:'候藥時間', color:'var(--s1)'},{name:'調劑時間', color:'var(--s2)'}], true);
  lineChart($('#ov-c1'), {xlabels: xs, series:[{name:'候藥時間', color:'var(--s1)', vals: mon.map(m=>m.wait)},{name:'調劑時間', color:'var(--s2)', vals: mon.map(m=>m.disp)}], yd:1, labelEnds:true, aria:'每月候藥與調劑時間'});
  legend($('#ov-l2'), [{name:'平日日均張數', color:'var(--s1)'}]);
  barChart($('#ov-c2'), {xlabels: xs, series:[{name:'平日日均張數', color:'var(--s1)', vals: mon.map(m=>m.n)}], yd:0, height:360, aria:'每月平日日均領藥單數'});
  const wd = ST.weekday; const hrs = Object.keys(wd).map(Number).filter(h=>h>=8 && h<=20);
  legend($('#ov-l3'), [{name:'候藥時間（分）', color:'var(--s1)'}]);
  lineChart($('#ov-c3'), {xlabels: hrs.map(h=>h+'時'), series:[{name:'候藥時間（分）', color:'var(--s1)', vals: hrs.map(h=>wd[h].wait)}], yd:1, height:170, labelEnds:true, aria:'2026 平日各時段候藥'});
  legend($('#ov-l3b'), [{name:'領藥單（張／日）', color:'var(--s4)'}]);
  barChart($('#ov-c3b'), {xlabels: hrs.map(h=>h+'時'), series:[{name:'張／日', color:'var(--s4)', vals: hrs.map(h=>wd[h].n)}], yd:0, height:130, labels:true, aria:'2026 平日各時段處方量'});
  const hot = Object.entries(wd).filter(([h])=>h>=8&&h<=20).sort((a,b)=>b[1].wait-a[1].wait).slice(0,3);
  $('#ov-alerts').innerHTML = [
    `<div class="rec"><h4>9 月起全時段變慢，到 12 月仍未回落</h4><div class="num">${fmt(rm['8'].wait)} → ${fmt(late.wait)} 分</div><p>8 月與 9 月至 ${ld} 相比：調劑時間由 ${fmt(rm['8'].disp)} 升到 ${fmt(late.disp)} 分，日均處方量多 ${fmt(pct(late.n, rm['8'].n),1)}%，各時段慢 ${fmt(FD.since_sep.hour_delta_vs_aug[0])}～${fmt(FD.since_sep.hour_delta_vs_aug[1])} 分。12 月至今 ${fmt(rm['12'].wait)} 分，是 9 月以來最高。主要與新人比例高、調劑與覆核變慢有關，處方量增加是次要因素。</p></div>`,
    `<div class="rec"><h4>候藥熱點時段（2026 平日）</h4><div class="num">${hot.map(([h,v])=>h+'時 '+fmt(v.wait)).join('｜')} 分</div><p>${hot.map(([h,v])=>`${h}時 ${fmt0(v.n)} 張／${v.staff} 人＝${fmt(v.load)} 張（每人每小時）`).join('；')}。開診首小時人少量多，是人力規劃的優先目標。</p></div>`,
    `<div class="rec"><h4>週一最忙、週四最閒</h4><div class="num">${fmt0(FD.dow[0].n)} vs ${fmt0(FD.dow[3].n)} 張</div><p>週一候藥 ${fmt(FD.dow[0].wait)} 分、週四 ${fmt(FD.dow[3].wait)} 分。平日班表每天相同，週一每人要處理的張數比週四多 ${fmt(pct(FD.dow[0].n, FD.dow[3].n),0)}%。</p></div>`,
  ].join('');
}

// ---------- 趨勢探索
const ALLH = []; for(let h=7;h<=21;h++) ALLH.push(h);
const EXDEF = {years:[2024,2025,2026], dows:[0,1,2,3,4], hours:[8,9,10,11,12,13,14,15,16,17,18,19,20], classes:CLN.slice(), age:'all', normalOnly:true, metric:'wait', gran:'month', g1:'none', x2:'hour', g2:'year'};
const EX = {}; const exReset = o => { const v = Object.assign({}, EXDEF, o||{}); ['years','dows','hours','classes'].forEach(k => { EX[k] = new Set(v[k]); }); ['age','normalOnly','metric','gran','g1','x2','g2'].forEach(k => { EX[k] = v[k]; }); }; exReset();
const EXSEL = {metric:['wait','disp','n','bags','bpp'], gran:['month','week','day'], g1:['none','year','cls','dow'], x2:['hour','dow','month','wom'], g2:['year','none','cls','dow']};
const GROUPS = [
  {k:'years', label:'年度', items:[2024,2025,2026].map(y=>({v:y,label:y+' 年'}))},
  {k:'classes', label:'領藥號', items:CLN.map(k=>({v:k,label:CLNAME[k]}))},
  {k:'dows', label:'星期', items:[0,1,2,3,4,5].map(d=>({v:d,label:'週'+DOWN[d]})), quick:[{label:'平日',v:[0,1,2,3,4]},{label:'含週六',v:[0,1,2,3,4,5]}]},
  {k:'hours', label:'時段', items:ALLH.map(h=>({v:h,label:h+'時'})), quick:[{label:'8–20 時',v:EXDEF.hours},{label:'上午 8–11',v:[8,9,10,11]},{label:'午間 12–13',v:[12,13]},{label:'下午 14–17',v:[14,15,16,17]},{label:'夜診 18–21',v:[18,19,20,21]}]},
  {k:'age', label:'年齡', single:true, items:[{v:'all',label:'全部年齡'},{v:'85',label:'85 歲以上'}]},
  {k:'normalOnly', label:'日子', single:true, items:[{v:true,label:'只看正常開診日'},{v:false,label:'含假日、颱風、半天'}]},
];
// 常見問題：一鍵套用整組條件
const ASK = [
  {q:'9 月後變慢多少？', s:{years:[2026]}},
  {q:'週一早上 8 時有沒有變慢？', s:{years:[2026], dows:[0], hours:[8]}},
  {q:'下午 D 號等多久？', s:{years:[2026], classes:['D'], hours:[14,15,16,17]}},
  {q:'今年和去年差多少？', s:{g1:'year', years:[2025,2026]}},
  {q:'哪一種號等最久？', s:{years:[2026], g1:'cls', g2:'cls'}},
  {q:'處方量有沒有變多？', s:{metric:'n', g1:'year'}},
];
const sameSet = (s, a) => s.size===a.length && a.every(v=>s.has(v));
const exAll = g => g.items.map(x=>x.v);
// 尚未挑選過（全選或預設）時，點一個＝只看這個；之後再點＝加選／取消
function exToggle(g, v){
  if(g.single){ EX[g.k] = v; return; }
  const s = EX[g.k];
  if(sameSet(s, exAll(g)) || (sameSet(s, EXDEF[g.k]) && s.has(v))){ s.clear(); s.add(v); toast(`只看「${g.items.find(x=>x.v===v).label}」；再點其他${g.label}可以加進來`); return; }
  if(s.has(v)){ if(s.size===1){ EXDEF[g.k].forEach(x=>s.add(x)); toast(`${g.label}至少要選一個，已恢復預設`); return; } s.delete(v); } else s.add(v);
}
let exBuilt = false;
function buildExploreControls(){
  if(exBuilt) return; exBuilt = true;
  const btn = (cls, txt, fn) => { const b = el('button', {class:cls, type:'button'}, txt); b.addEventListener('click', fn); return b; };
  ASK.forEach(a => $('#ex-ask').appendChild(btn('chip', a.q, () => { exReset(a.s); exChanged(); })));
  GROUPS.forEach(g => { const f = el('div', {class:'g', role:'group', 'aria-label':g.label}, `<span class="gl-l">${g.label}</span>`); const box = el('div', {class:'chips'});
    g.items.forEach(it => { const b = btn('chip', it.label, () => { exToggle(g, it.v); exChanged(); }); b.dataset.g = g.k; b.dataset.v = String(it.v); box.appendChild(b); });
    (g.quick||[]).forEach(q => box.appendChild(btn('chip quick', q.label, () => { EX[g.k] = new Set(q.v); exChanged(); })));
    f.appendChild(box); $('#ex-ctl').appendChild(f); });
  Object.keys(EXSEL).forEach(k => $('#ex-'+k).addEventListener('change', e => { EX[k] = e.target.value; exChanged(); }));
  $('#ex-reset').addEventListener('click', () => { exReset(); exChanged(); toast('已恢復預設條件'); });
  $('#ex-share').addEventListener('click', () => copyText(location.href, '已複製連結，對方打開會看到同樣的條件'));
  $('#ex-copy').addEventListener('click', () => { const t = $('#ex-tb table'); if(!t) return; copyText([...t.rows].map(r=>[...r.cells].map(c=>c.textContent.replace(/,/g,'')).join('\t')).join('\n'), '已複製，可直接貼到 Excel'); });
}
function exChanged(){ setHash(false); renderExplore(); }
function exToQuery(){ const q = new URLSearchParams(); const S = {y:'years', d:'dows', h:'hours', c:'classes'}; for(const p in S) if(!sameSet(EX[S[p]], EXDEF[S[p]])) q.set(p, [...EX[S[p]]].sort((a,b)=>a>b?1:-1).join('.')); if(EX.age!=='all') q.set('age', EX.age); if(!EX.normalOnly) q.set('all', '1'); Object.keys(EXSEL).forEach(k => { if(EX[k]!==EXDEF[k]) q.set(k, EX[k]); }); return q; }
// 網址參數一律對照白名單，不在清單內的值直接忽略
function exFromQuery(q){ const o = {}; const S = {y:'years', d:'dows', h:'hours', c:'classes'}; for(const p in S){ if(!q.has(p)) continue; const g = GROUPS.find(x=>x.k===S[p]); const want = q.get(p).split('.'); const v = exAll(g).filter(x=>want.includes(String(x))); if(v.length) o[S[p]] = v; } if(q.get('age')==='85') o.age = '85'; if(q.get('all')==='1') o.normalOnly = false; Object.keys(EXSEL).forEach(k => { if(EXSEL[k].includes(q.get(k))) o[k] = q.get(k); }); exReset(o); }
function exSummary(){ const t = []; const nm = (k, all) => { const g = GROUPS.find(x=>x.k===k); if(sameSet(EX[k], exAll(g))) return all; const q = (g.quick||[]).find(q=>sameSet(EX[k], q.v)); return q ? q.label : g.items.filter(x=>EX[k].has(x.v)).map(x=>x.label).join('、'); };
  t.push(nm('years','2024–2026 年'), nm('dows','週一到週六'), nm('hours','7–21 時'), nm('classes','所有領藥號')); if(EX.age==='85') t.push(`85 歲以上（資料至 ${D.meta.last85}）`); if(!EX.normalOnly) t.push('含假日、颱風、半天'); return t.join('｜'); }
function renderExplore(){
  document.querySelectorAll('#ex-ctl .chip[data-g]').forEach(b => { const s = EX[b.dataset.g]; b.setAttribute('aria-pressed', String(s instanceof Set ? [...s].some(v=>String(v)===b.dataset.v) : String(s)===b.dataset.v)); });
  Object.keys(EXSEL).forEach(k => { $('#ex-'+k).value = EX[k]; });
  const gran = EX.gran, g1 = EX.g1, x2 = EX.x2, g2 = EX.g2===x2 ? 'none' : EX.g2; const yd = METRIC_D[EX.metric], mname = METRIC_NAME[EX.metric];
  $('#ex-sum').textContent = exSummary();
  const xDim = g1==='year' ? {month:'month', week:'week', day:'md'}[gran] : {month:'ym', week:'yw', day:'ymd'}[gran];
  const A = aggregate(EX, xDim, g1); const has = A.series.some(s=>s.vals.some(v=>v!=null));
  $('#ex-t1').textContent = `${{month:'每月',week:'每週',day:'每日'}[gran]}${mname}`;
  legend($('#ex-l1'), has && A.series.length>1 ? A.series : [], true);
  const marks = (xDim==='ym' && (EX.metric==='wait'||EX.metric==='disp')) ? [{x:'2026-09', label:'9 月起變慢'}] : [];
  lineChart($('#ex-c1'), {xlabels:A.xlabels, series:A.series, yd, height:260, labelEnds: A.series.length<=4, showDays: EX.metric==='n'||EX.metric==='bags', marks, aria:`${mname}趨勢圖`});
  $('#ex-n1').textContent = `共 ${filterDateIdx(EX).size} 天。候藥與調劑時間以張數加權平均；張數、藥袋為選定時段合計除以天數。${gran==='week'?'週別以 ISO 週（週一起算）編號。':''}`;
  const B = aggregate(EX, x2, g2);
  $('#ex-t2').textContent = `${{hour:'哪個時段',dow:'星期幾',month:'哪個月份',wom:'月初還是月底'}[x2]}比較高？${mname}`;
  const isLine = x2==='hour' || x2==='month'; legend($('#ex-l2'), B.series.length>1 ? B.series : [], isLine);
  if(isLine && B.xs.length>1) lineChart($('#ex-c2'), {xlabels:B.xlabels, series:B.series, yd, labelEnds: B.series.length<=4, aria:'比較圖'});
  else barChart($('#ex-c2'), {xlabels:B.xlabels, series:B.series, yd, labels: true, aria:'比較圖'});
  const Hm = aggregate(EX, 'hour', 'dow');
  $('#ex-t3').textContent = `星期 × 時段：${mname}`;
  heatmap($('#ex-heat'), {rows: Hm.series.map(s=>s.name.replace('星期','週')), cols: Hm.xs.map(h=>Number(h)+'時'), values: Hm.series.map(s=>s.vals), d: yd, min: EX.metric==='n'||EX.metric==='bags' ? 0 : undefined});
  $('#ex-tb').innerHTML = has ? tableHTML(['期間', ...A.series.map(s=>s.name)], A.xs.map((x,i)=>[A.xlabels[i], ...A.series.map(s=>fmt(s.vals[i], yd))]), {bare:true, caption:'趨勢圖數值'}) : '<div class="empty">沒有足夠的資料。</div>';
}

// ---------- 忙碌預測
const md = d => `${+d.slice(5,7)}/${+d.slice(8,10)}`;
const LOAD_MAX = 28; // 每人每小時建議上限（張），與人力規劃分頁相同
const NOW = new Date(); const TODAY = `${NOW.getFullYear()}-${pad2(NOW.getMonth()+1)}-${pad2(NOW.getDate())}`;
const fcRow = d => FC.rows.find(r=>r.date===d);
const nextOpen = d => FC.rows.find(r=>!r.closed && r.date>d);
const prOK = r => r.pr!=null;
// PR 換成白話：跟平常的同星期比
function plain(r){ const w = '平常的週'+DOWN[r.dow]; return r.level===3 ? `比${w}忙很多` : r.level===2 ? `比${w}忙` : r.level===0 ? `比${w}輕鬆` : `跟${w}差不多`; }
const badge = r => r.closed ? '<span class="badge lvx">休診</span>' : `<span class="badge ${LV[r.level][1]}">${LV[r.level][0]}</span>`;
function dayLoad(r){ const staff = r.dow===5 ? ST.sat_staff : ST.wd_staff; const H = FC.hours.map((h,i)=>({h, n:r.hours[i], s:staff[h]||0})).filter(x=>x.s>0 && x.h>=8 && x.h<=20).map(x=>Object.assign(x, {load:x.n/x.s})); return {H, worst:H.reduce((a,b)=>b.load>a.load?b:a), over:H.filter(x=>x.load>LOAD_MAX)}; }
const weekTop = r => { const ws = addDays(r.date, -r.dow), we = addDays(ws, 5); return !r.closed && r.n===Math.max(...FC.rows.filter(x=>!x.closed && x.date>=ws && x.date<=we).map(x=>x.n)); };
let fcMonthSel = null, fcSel = null, fcBuilt = false;
function fcDefault(){ const t = fcRow(TODAY); return t && !t.closed ? t : (nextOpen(TODAY) || FC.rows[FC.rows.length-1]); }
function renderForecast(){
  if(!fcSel) fcSel = fcDefault().date;
  const R = FC.rows.filter(r=>!r.closed && r.dow<5 && r.date>=TODAY); const m = FC.model, c = m.coefs, e = FC.effects;
  if(R.length){ const busy = R.filter(r=>r.level>=2).length, peak = R.reduce((a,b)=>b.n>a.n?b:a);
    $('#fc-kpis').innerHTML = [
      kpi('最忙的一天', `${md(peak.date)}（${DOWN[peak.dow]}）`, '', {text:`約 ${fmt0(peak.n)} 張${peak.post_hol?'，連假後第一天':''}`}),
      kpi('會忙的日子', busy, '天', {text:`今天起到 ${md(FC.horizon_end)} 的 ${R.length} 個平日中占 ${fmt0(busy/R.length*100)}%，其中 ${R.filter(r=>r.level===3).length} 天是尖峰`}),
      kpi('預測準不準', fmt(m.mape_backtest,1), '% 誤差', {text:`拿 ${md(m.bt_from)}～${md(m.bt_to)} 實際張數核對的平均誤差`}),
    ].join(''); } else $('#fc-kpis').innerHTML = `<div class="alert">預測只做到 ${FC.horizon_end}，已經過期，請更新資料。</div>`;
  // 每週
  const wk = FC.weeks.filter(w=>w.days>0 && addDays(w.week_start,6)>=TODAY); const inWk = w => FC.rows.filter(r=>!r.closed && r.dow<5 && r.date>=w.week_start && r.date<=addDays(w.week_start,6)); const lvOf = w => { const rs = inWk(w); return rs.length ? Math.max(...rs.map(r=>r.level)) : 1; };
  const lvcol = ['var(--good)','var(--s1)','var(--warn)','var(--crit)'];
  legend($('#fc-l1'), [{name:'一般', color:lvcol[1]},{name:'當週有「忙」的日子', color:lvcol[2]},{name:'當週有「尖峰」日', color:lvcol[3]},{name:'偏輕', color:lvcol[0]}]);
  barChart($('#fc-c1'), {xlabels: wk.map(w=>md(w.week_start)), series:[{name:'平日合計張數', color:'var(--s1)', vals: wk.map(w=>inWk(w).reduce((a,b)=>a+b.n,0)), colorAt: i => lvcol[lvOf(wk[i])]}], yd:0, height: innerWidth>980 && !printWidth ? 420 : 230, topText: i => ['輕','','忙','尖'][lvOf(wk[i])], tipTitle: i => `${md(wk[i].week_start)} 起這一週`, extra: i => `<div class="small">最忙等級：${LV[lvOf(wk[i])][0]}｜${wk[i].days} 個開診日${wk[i].closed?`，休診 ${wk[i].closed} 天`:''}</div>`, aria:'每週預估處方量'});
  $('#fc-model').innerHTML = `<dl class="kv"><dt>資料</dt><dd>2024-01 ～ ${FC.last_date} 正常開診平日 ${m.n_train} 天（排除假日、颱風、半天）</dd><dt>方法</dt><dd>貝氏迴歸（用過去的規律推估）：抽 ${fmt0(m.sims)} 組係數，各自一天一天往後模擬，得到每天的「預估張數（中位數）」、80% 可能範圍與忙／尖峰機率；越遠的日子範圍越寬</dd><dt>納入因素</dt><dd>星期、月份季節、年成長趨勢（每年約 +${fmt(c.trend*100,1)}%）、28／56／84 天前同星期的量（回診循環）、連假後第一天（+${fmt(c.post_hol*100,0)}%）、連假前一天（${fmt(c.pre_hol*100,0)}%）、<b>同星期前後週補位</b>：下週同一天休診 +${fmt(c.adj_prev*100,0)}%、上週同一天休診 +${fmt(c.adj_next*100,0)}%（例：週五休診，前後兩個週五都變多）；4、8、12 週前同一天休診則該日偏少（回診來源少）；<b>醫師休代診</b>：依掛號網公告清單，比平常多休的部分當天每 1 張少 ${FC.leave?fmt(FC.leave.slope,2):'–'} 張，同醫師前一週同診次 +${FC.leave?fmt(FC.leave.s_prev*100,1):'–'}%、後一週 +${FC.leave?fmt(FC.leave.s_next*100,1):'–'}%</dd><dt>資料口徑</dt><dd>10/11 之後接 2026 年處方明細彙整的每日領藥號數（比系統小時級匯出多約 ${fmt((m.scale-1)*100,1)}%），預測、門檻與 PR 均為該口徑；趨勢圖等歷史分頁仍為小時級口徑</dd><dt>PR 值</dt><dd>跟 2026 年同星期的正常開診日比，有百分之幾的日子比這天少（週一只跟週一比）。PR 50＝該星期的普通量；括號是 80% 範圍對應的 PR</dd><dt>假日規則</dt><dd>國定假日休診；補假日依過去經驗醫院照常開診、量約 7～9 成；春節前後四天（小年夜前一天、小年夜、初四、初五）另依開診醫師名單、往年同農曆日與預掛人數估計</dd><dt>等級門檻</dt><dd>${FC.thresholds.by_dow ? '同星期比較（週一跟 2026 年的週一比）：輕＝該星期最低 25%、忙＝最高 25%、尖峰＝最高 10%<br>' + [0,1,2,3,4,5].map(w=>{const q=FC.thresholds.by_dow[w]; return `${DOWN[w]} 忙 ≥${fmt0(q[1])}、尖峰 ≥${fmt0(q[2])}`;}).join('；') : `依 2026 平日分布：輕 <${fmt0(FC.thresholds.weekday[0])}、忙 ≥${fmt0(FC.thresholds.weekday[1])}、尖峰 ≥${fmt0(FC.thresholds.weekday[2])} 張；週六 忙 ≥${fmt0(FC.thresholds.saturday[1])}、尖峰 ≥${fmt0(FC.thresholds.saturday[2])} 張`}</dd><dt>預估候藥</dt><dd>依 2026 年「日處方量→日候藥」關係換算（每多 1,000 張約 +${fmt(m.wait_model.b*1000,1)} 分），僅供排班參考</dd></dl>`;
  // 逐日表
  if(!fcBuilt){ fcBuilt = true;
    const months = [...new Set(FC.rows.map(r=>r.date.slice(0,7)))].filter(mo=>mo>=TODAY.slice(0,7)); const box = $('#fc-months');
    [[null,'今天起']].concat(months.map(mo=>[mo, `${+mo.slice(5)} 月`])).forEach(([mo,t]) => { const b = el('button', {class:'chip', type:'button', 'aria-pressed':String(fcMonthSel===mo)}, t); b.addEventListener('click', ()=>{ fcMonthSel = mo; box.querySelectorAll('.chip').forEach(x=>x.setAttribute('aria-pressed', String(x===b))); renderFcTable(); }); box.appendChild(b); });
    $('#fc-tb').addEventListener('click', ev => { const tr = ev.target.closest('tr[data-d]'); if(tr) pickDay(tr.dataset.d, true); });
    $('#fc-prev').addEventListener('click', ()=>stepDay(-1)); $('#fc-next').addEventListener('click', ()=>stepDay(1));
    const inp = $('#fc-date'); inp.min = FC.rows[0].date; inp.max = FC.horizon_end; inp.addEventListener('change', () => { if(fcRow(inp.value)) pickDay(inp.value); else { toast('這天沒有預測：可能是週日，或超出預測期間'); inp.value = fcSel; } });
    $('#fc-adv').addEventListener('toggle', renderFcAdv);
  }
  renderFcTable(); renderFcDay(fcRow(fcSel)); renderFcAdv();
  // 連假效應
  $('#fc-hol').innerHTML = `<dl class="kv"><dt>連假後第一天</dt><dd>平均為同星期的 ${fmt(e.post_hol_ratio_mean*100,0)}%（模型另估 +${fmt(c.post_hol*100,0)}%）；2026 年 ${e.post_hol_2026.n} 次平均 ${fmt(e.post_hol_2026.ratio_mean*100,0)}%、候藥 ${fmt(e.post_hol_2026.wait_mean)} 分（2026 平日 ${fmt(e.normal_wait_2026)} 分，皆統計至 10/10）</dd><dt>連假後第二天</dt><dd>約 ${fmt(e.post2_ratio_mean*100,0)}%</dd><dt>連假前一天</dt><dd>約 ${fmt(e.pre_hol_ratio_mean*100,0)}%</dd>${FC.leave?`<dt>醫師休診</dt><dd>2026/8–10 共 ${fmt0(FC.leave.n_events)} 次休診事件：平常每天約 ${fmt(FC.leave.rate*100,0)}% 的診休診（模型已內含）；休診那一診只剩平常的 3%，同醫師前一週同診次 +${fmt(FC.leave.s_prev*100,1)}%、後一週 +${fmt(FC.leave.s_next*100,1)}%，再遠的週次沒有變化。公告清單（${FC.leave.list_from.slice(5).replace('-','/')}～${FC.leave.list_to.slice(5).replace('-','/')}，${fmt0(FC.leave.listed)} 筆）越遠越不完整，只在「比平常多休」時調整</dd>`:''}<dt>同星期前後週補位</dt><dd>歷史 ${FC.spill.n_events} 個平日休診日：前一週同一天平均 +${fmt(FC.spill.prev*100,0)}%、後一週同一天 +${fmt(FC.spill.next*100,0)}%（病人改掛該醫師前後週的門診）；颱風等臨時停診只有後一週效應</dd><dt>補假日（假日逢週末補的平日）</dt><dd>醫院照常開診，${e.makeup_days.length} 次量為同星期的 ${fmt(Math.min(...e.makeup_days.map(x=>x.ratio))*100,0)}～${fmt(Math.max(...e.makeup_days.map(x=>x.ratio))*100,0)}%，預測取 85%；不進模型</dd><dt>縮減開診日</dt><dd>${e.reduced_days.length} 個（春節補假、小年夜、颱風半天）量為同星期的 ${fmt(Math.min(...e.reduced_days.map(x=>x.ratio))*100,0)}～${fmt(Math.max(...e.reduced_days.map(x=>x.ratio))*100,0)}%，不進模型</dd></dl><details><summary class="small">看歷史連假後各日</summary>${tableHTML(['日期','星期','張數','同星期比','前面連休天數','候藥'], e.post_hol_days.map(x=>[x.date, DOWN[x.dow], fmt0(x.n), fmt(x.ratio,2), x.gap, fmt(x.wait,1)]))}</details>`;
  const dw = d => DOWN[(new Date(d+'T00:00').getDay()+6)%7]; const cal = Object.entries(FC.holidays).map(([d,n])=>[d, n, '休診']).concat(Object.entries(FC.makeup).map(([d,n])=>[d, n, `開診，量約平常的 ${fmt0(FC.makeup_factor[d]*100)}%`]));
  if(FC.leave) Object.entries(FC.leave.special).forEach(([d,v])=>cal.push([d, v.label, `部分開診，預估 ${fmt0(v.n)} 張（${fmt0(v.lo)}～${fmt0(v.hi)}）`]));
  $('#fc-cal').innerHTML = tableHTML(['日期','假日','怎麼估'], cal.filter(x=>x[0]>=TODAY).sort((a,b)=>a[0].localeCompare(b[0])).map(x=>[`${md(x[0])}（${dw(x[0])}）`, esc(x[1]), x[2]])) + `<p class="note">依 115、116 年政府行政機關辦公日曆表；補假日是否開診以院方公告為準，若不同請忽略當天預測。</p>`;
}
function renderFcTable(){
  const rows = FC.rows.filter(r => fcMonthSel ? r.date.startsWith(fcMonthSel) : r.date>=TODAY); if(!rows.length){ $('#fc-tb').innerHTML = '<div class="empty">沒有可顯示的預測日。</div>'; return; }
  const note = r => [r.post_hol?'連假後第一天':'', r.pre_hol?'連假前一天':'', r.note].filter(Boolean).map(esc).join('；');
  $('#fc-tb').innerHTML = tableHTML(['日期','忙碌程度','預估張數','預估候藥（分）','最吃緊時段','八成機會落在','PR','忙／尖峰機率','備註'], rows.map(r => { const L = r.closed ? null : dayLoad(r); return [ `<button type="button" class="daybtn">${md(r.date)}（${DOWN[r.dow]}）${r.date===TODAY?' 今天':''}</button>`, badge(r), r.closed ? '–' : fmt0(r.n), r.closed ? '–' : fmt(r.wait_est,1), L ? `${L.worst.h} 時` : '–', r.closed ? '–' : `${fmt0(r.lo80)}～${fmt0(r.hi80)}`, r.closed || !prOK(r) ? '–' : r.pr, r.closed ? '–' : `${fmt0((r.p[2]+r.p[3])*100)}%／${fmt0(r.p[3]*100)}%`, note(r) ]; }), {bare:true, caption:'逐日忙碌預測', rowAttr:(r,i)=>` data-d="${rows[i].date}"`});
  markDay();
}
function markDay(){ $('#fc-tb').querySelectorAll('tr[data-d]').forEach(t => { const on = t.dataset.d===fcSel; t.classList.toggle('hl', on); t.querySelector('button').setAttribute('aria-pressed', String(on)); }); }
function pickDay(d, scroll){ fcSel = d; setHash(false); markDay(); renderFcDay(fcRow(d)); if(scroll){ const b = $('#fc-day').getBoundingClientRect(); if(b.top<0 || b.top>innerHeight*0.5) $('#fc-day').scrollIntoView({block:'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); } }
function stepDay(k){ const i = FC.rows.findIndex(r=>r.date===fcSel)+k; if(i>=0 && i<FC.rows.length) pickDay(FC.rows[i].date); }
function addDays(s, k){ const d = new Date(s+'T00:00Z'); d.setUTCDate(d.getUTCDate()+k); return d.toISOString().slice(0,10); }
function renderFcAdv(){ if(!$('#fc-adv').open) return; const acf = FC.effects.acf; const lags = Object.keys(acf).map(Number).sort((a,b)=>a-b);
  barChart($('#fc-c3'), {xlabels: lags.map(l=>l+'天'), series:[{name:'相關程度', color:'var(--s1)', vals: lags.map(l=>acf[l]), colorAt: i => [28,56,84].includes(lags[i]) ? 'var(--s2)' : 'var(--s1)'}], yd:2, ymax:0.4, ymin:-0.2, labels:true, aria:'回診循環相關程度'}); renderFcPR(); }
function renderFcPR(){
  const box = $('#fc-pr'); if(!box) return; const R = FC.pr_ref; if(!R){ box.innerHTML = '<p class="note">本版預測沒有 PR 資料。</p>'; return; }
  const tr = [0,1,2,3,4,5].map(w => { const q = R[w]; return [`週${DOWN[w]}`, fmt0(q[0]), fmt0(q[1]), `<b>${fmt0(q[2])}</b>`, fmt0(q[3]), fmt0(q[4]), q[5]]; });
  let h = tableHTML(['星期','PR 10','PR 25（輕／一般分界）','PR 50（普通）','PR 75（忙）','PR 90（尖峰）','參考天數'], tr);
  const bt = (FC.backtest||[]).filter(b=>b.pr_act!=null);
  if(bt.length){
    const m = FC.model;
    h += `<details style="margin-top:8px"><summary class="small">看最近 ${bt.length} 個開診日：實際 PR 與預測 PR（只用 ${bt[0].date.slice(5).replace('-','/')} 之前的資料預測；平日誤差 ${fmt(m.mape_backtest,1)}%）</summary>` +
      tableHTML(['日期','實際張數','實際 PR','預測張數','預測 PR','差'], bt.map(b=>[`${md(b.date)}（${DOWN[b.dow]}）`, fmt0(b.actual), `<b>${b.pr_act}</b>`, fmt0(b.pred), b.pr_pred, (b.pr_act-b.pr_pred>0?'+':'')+(b.pr_act-b.pr_pred)])) + `</details>`;
  }
  box.innerHTML = h;
}
function renderFcDay(r){
  const i = FC.rows.indexOf(r); $('#fc-prev').disabled = i<=0; $('#fc-next').disabled = i>=FC.rows.length-1; $('#fc-date').value = r.date;
  $('#fc-dayt').innerHTML = `${md(r.date)}（${DOWN[r.dow]}）${badge(r)}`;
  if(r.closed){ $('#fc-daysum').innerHTML = `<div class="info">當天休診${r.note?`：${esc(r.note)}`:''}，沒有各小時預估。</div>`; $('#fc-l2').innerHTML = ''; $('#fc-c2').innerHTML = ''; $('#fc-dayd').innerHTML = ''; return; }
  const L = dayLoad(r), w = L.worst;
  $('#fc-daysum').innerHTML = `<p class="lead">約 <b>${fmt0(r.n)}</b> 張，${plain(r)}${prOK(r)?`（比 2026 年 ${r.pr}% 的週${DOWN[r.dow]}忙）`:''}</p><ul class="tight"><li><b>${w.h} 時最吃緊</b>：${fmt0(w.n)} 張 ÷ ${w.s} 人＝每人每小時 ${fmt0(w.load)} 張</li><li>${L.over.length ? `超過建議上限 ${LOAD_MAX} 張的時段：${L.over.map(x=>x.h+' 時').join('、')}` : `沒有時段超過每人每小時 ${LOAD_MAX} 張`}</li><li>預估候藥 ${fmt(r.wait_est,1)} 分；張數有八成機會落在 ${fmt0(r.lo80)}～${fmt0(r.hi80)}</li></ul>`;
  const staff = r.dow===5 ? ST.sat_staff : ST.wd_staff, hrs = FC.hours; const loads = hrs.map((h,j)=> staff[h] ? r.hours[j]/staff[h] : null); const hot = j => loads[j]!=null && loads[j]>LOAD_MAX;
  legend($('#fc-l2'), [{name:'預估張數', color:'var(--s1)'},{name:`吃緊：每人超過 ${LOAD_MAX} 張`, color:'var(--crit)'}]);
  barChart($('#fc-c2'), {xlabels: hrs.map(h=>h+'時'), series:[{name:'預估張數', color:'var(--s1)', vals: r.hours, colorAt: j => hot(j) ? 'var(--crit)' : 'var(--s1)'}], yd:0, topText: j => hot(j) ? '緊' : '', extra: j => `<div class="small">在班 ${staff[hrs[j]]??'–'} 人｜每人 ${fmt(loads[j],1)} 張</div>`, aria:`${r.date} 各小時預估`});
  $('#fc-dayd').innerHTML = tableHTML(['時段','預估張數','在班人數','每人張數'], hrs.map((h,j)=>[h+' 時', fmt0(r.hours[j]), staff[h] ? staff[h] : '–', loads[j]==null ? '–' : fmt(loads[j],1)+(hot(j)?'（緊）':'')]));
}

// ---------- 人力規劃
const PLAN = {}; const PLAN_SAT = {};
function miniRow(container, title, hrs, data, key, color, yd, hline, extra){ const c = el('div'); c.innerHTML = `<div class="small" style="margin-top:8px">${title}${hline!=null?`｜紅虛線＝建議上限 ${LOAD_MAX}`:''}</div><div class="chart"></div>`; container.appendChild(c); barChart($('.chart', c), {xlabels: hrs.map(h=>h+'時'), series:[{name:title, color, vals: hrs.map(h=>data[h]?data[h][key]:null), colorAt: extra}], yd, height:130, hline, labels:true, aria:title}); }
function renderStaff(){
  const wd = ST.weekday, sat = ST.saturday; const hw = Object.keys(wd).map(Number).filter(h=>h>=7&&h<=21), hs = Object.keys(sat).map(Number);
  const worst = hw.filter(h=>h>=8).reduce((a,h)=> wd[h].load>wd[a].load?h:a, 8);
  $('#st-kpis').innerHTML = [
    kpi('平日最高負荷時段', worst+'時', '', {text:`${fmt0(wd[worst].n)} 張 ÷ ${wd[worst].staff} 人＝${fmt(wd[worst].load)} 張（每人每小時），候藥 ${fmt(wd[worst].wait)} 分`, cls:'up'}),
    kpi('平日 9–11 時負荷（基準）', fmt((wd[9].load+wd[10].load+wd[11].load)/3), '張（每人每小時）', {text:`候藥 ${fmt((wd[9].wait+wd[10].wait+wd[11].wait)/3)} 分，為全日最穩定的時段`}),
    kpi('週六 8 時負荷', fmt(sat[8].load), '張（每人每小時）', {text:`${fmt0(sat[8].n)} 張 ÷ ${sat[8].staff} 人，候藥 ${fmt(sat[8].wait)} 分（全週最高）`, cls:'up'}),
    kpi('夜診 18 時', fmt(wd[18].wait), '分', {text:`${fmt0(wd[18].n)} 張 ÷ ${wd[18].staff} 人＝${fmt(wd[18].load)} 張（每人每小時）；19–20 時每張對候藥的影響最大`}),
  ].join('');
  const hot = i => null;
  const c1 = $('#st-wd'); c1.innerHTML=''; miniRow(c1, '張／日', hw, wd, 'n', 'var(--s1)', 0); miniRow(c1, '在班人力（人）', hw, wd, 'staff', 'var(--s4)', 1); miniRow(c1, '每人每小時張數', hw, wd, 'load', 'var(--s2)', 1, LOAD_MAX, i => wd[hw[i]].load>LOAD_MAX?'var(--crit)':'var(--s2)'); miniRow(c1, '候藥（分）', hw, wd, 'wait', 'var(--s3)', 1);
  const c2 = $('#st-sat'); c2.innerHTML=''; miniRow(c2, '張／日', hs, sat, 'n', 'var(--s1)', 0); miniRow(c2, '在班人力（人）', hs, sat, 'staff', 'var(--s4)', 1); miniRow(c2, '每人每小時張數', hs, sat, 'load', 'var(--s2)', 1, LOAD_MAX, i => sat[hs[i]].load>LOAD_MAX?'var(--crit)':'var(--s2)'); miniRow(c2, '候藥（分）', hs, sat, 'wait', 'var(--s3)', 1);
  // 星期×小時 負荷
  const bd = ST.by_dow; const hrs = []; for(let h=8;h<=20;h++) hrs.push(h);
  heatmap($('#st-heat'), {rows:[0,1,2,3,4].map(d=>'週'+DOWN[d]), cols: hrs.map(h=>h+'時'), values:[0,1,2,3,4].map(d=> hrs.map(h => bd[d].load[h-7])), d:0, min:0});
  $('#st-heat-note').textContent = `週一 8 時 ${fmt(bd[0].load[1],0)} 張（每人每小時）、週一 14 時 ${fmt(bd[0].load[7],0)}；週四 14 時僅 ${fmt(bd[3].load[7],0)}。各星期日均：${[0,1,2,3,4].map(d=>'週'+DOWN[d]+' '+fmt0(bd[d].total)).join('、')} 張。`;
  // 試算表
  renderPlan();
  if(!renderStaff.bound){ renderStaff.bound = true;
    $('#st-preset').addEventListener('click', ()=>{ planParse(PLAN, '8:2,13:2,18:1', 8, 20); planParse(PLAN_SAT, '8:1', 8, 12); setHash(false); renderPlan(); toast('已套用建議方案：平日 8、13 時各 +2，18 時 +1，週六 8 時 +1'); });
    $('#st-clear').addEventListener('click', ()=>{ planParse(PLAN, '', 0, 0); planParse(PLAN_SAT, '', 0, 0); setHash(false); renderPlan(); });
    $('#st-share').addEventListener('click', ()=>copyText(location.href, '已複製連結，對方打開會看到同樣的試算')); }
  // 建議卡
  const sc = ST.scenario, se = ST.sat_elasticity; const less17 = k => fmt(ST.elasticity[17].beta*wd[17].n*k/(wd[17].staff-k),1);
  $('#st-rec').innerHTML = [
    `<div class="rec"><h4>① 平日 8 時開診首小時 +2 人</h4><div class="num">負荷 ${fmt(wd[8].load,0)} → ${fmt(wd[8].n/(wd[8].staff+2),0)}，候藥約 −${fmt(-sc[8].plus2,1)} 分</div><details><summary>怎麼做、為什麼</summary><p>做法：首小時藥師全數上線（補藥由醫務員 A0 於 0730–0900 進行）、機動藥師（PRN）改 8:00 到；不建議 C 班改 A 班（17 時候藥約 +${less17(2)} 分）；必要時 B 班提早半小時（17 時約 +${less17(1)} 分）。假設：機動藥師若現為 9 時班，提早到 8:00 會使 17 時少 1 人約 +${less17(1)} 分，仍優於 C 班改 A 班；試行期間 17 時候藥一併監測。</p></details></div>`,
    `<div class="rec"><h4>② 午間 13 時 +2 人（錯開午休）</h4><div class="num">負荷 ${fmt(wd[13].load,0)} → ${fmt(wd[13].n/(wd[13].staff+2),0)}，候藥約 −${fmt(-sc[13].plus2,1)} 分</div><details><summary>怎麼做、為什麼</summary><p>做法：12:30 到班的 D3／D4 班到班即上線；午休分 12–13、13–14 兩梯各 1 小時，每梯不超過在線一半，13:00–13:30 維持至少 10 人在線。</p></details></div>`,
    `<div class="rec"><h4>③ 夜診 18 時 +1 人</h4><div class="num">候藥約 −${fmt(-sc[18].plus1,1)} 分（+2 人 −${fmt(-sc[18].plus2,1)} 分）</div><details><summary>怎麼做、為什麼</summary><p>18 時量只有 ${fmt0(wd[18].n)} 張，但每多 1 張對候藥的影響約為上午的 ${fmt(ST.elasticity[18].beta/ST.elasticity[11].beta,0)}～${fmt(ST.elasticity[18].beta/ST.elasticity[9].beta,0)} 倍：人少時排隊效應放大。週一、二的 D4＊幹部班別已補強，建議擴及週三（幹部補休排週四、五）。</p></details></div>`,
    `<div class="rec"><h4>④ 週六 8 時 +1 人（效益最高）</h4><div class="num">候藥約 −${fmt(-se[8].plus1,1)} 分</div><details><summary>怎麼做、為什麼</summary><p>週六 8 時 ${fmt0(sat[8].n)} 張只有 ${sat[8].staff} 人、候藥 ${fmt(sat[8].wait)} 分為全週最高；多 1 人的效果是平日的 3 倍。做法：優先 J／H 班 1 名提早到 8:00（零成本）；增 G 班 1 名則補休排週四、五。</p></details></div>`,
    `<div class="rec"><h4>⑤ 週一、二排滿，週四、五排教學與休假</h4><div class="num">週一比週四多 ${fmt(pct(FD.dow[0].n, FD.dow[3].n),0)}% 的量</div><details><summary>怎麼做、為什麼</summary><p>平日班表每天人數相同，週一每人負荷最高；建議教學、盤點、會議、休假優先排週四、五，週一、二避免同時多人休假。</p></details></div>`,
    `<div class="rec"><h4>⑥ 9 月起變慢：重點在調劑與覆核</h4><div class="num">調劑 ${fmt(FD.recent_months['8'].disp)} → ${fmt(FD.since_sep.after.disp)} 分</div><details><summary>怎麼做、為什麼</summary><p>9 月至今調劑時間（含覆核）維持在 ${fmt(Math.min(...['9','10','11','12'].map(m=>FD.recent_months[m].disp)))}～${fmt(Math.max(...['9','10','11','12'].map(m=>FD.recent_months[m].disp)))} 分，沒有回到 8 月水準。主要與新人比例高、有效人力下降有關，處方量增加是次要因素。</p></details></div>`,
  ].join('');
  // 近期警訊圖：2026 各月 小時候藥（8 月對照 9 月以後）
  const mh = ST.month_hour_wait_2026; const hh = []; for(let h=8;h<=20;h++) hh.push(h);
  const ser = [['8','var(--y1)'],['9','var(--s1)'],['10','var(--s4)'],['11','var(--s2)'],['12','var(--crit)']].filter(([m])=>mh[m]).map(([m,c])=>({name:m+' 月', color:c, vals: hh.map(h=>mh[m][h-7])}));
  legend($('#st-l5'), ser, true); lineChart($('#st-c5'), {xlabels: hh.map(h=>h+'時'), series: ser, yd:1, labelEnds:true, aria:'2026 各月各時段候藥'});
  const rmS = FD.recent_months, ls = FD.since_sep; const mtxt = ['8','9','10','11','12'].filter(m=>rmS[m]).map(m=>`${m} 月 ${fmt(rmS[m].wait)}／${fmt(rmS[m].disp)}`).join('、');
  $('#st-n5').textContent = `平日候藥／調劑（分）：${mtxt}（12 月至 ${D.meta.last_date.slice(5).replace('-','/')}）。與 8 月相比，9 月以後日均張數多 ${fmt(pct(ls.after.n, rmS['8'].n),1)}%，每個時段都慢 ${fmt(ls.hour_delta_vs_aug[0])}～${fmt(ls.hour_delta_vs_aug[1])} 分，屬系統性變化而非單一尖峰。`;
  $('#st-prn').innerHTML = `<ul class="tight"><li><b>常備人力</b>：A／B／D 台各配調劑 2、外用 1、覆核 1、發藥 1；B 台另有愛心櫃台發藥 1；A／B 台內 PRN 各 1、大 PRN 2–3 人，常備約 18 人。</li><li><b>救水順序</b>：發藥 → 覆核 → 調劑。門檻：發藥單台 20 號未打出、覆核單台 50 號未覆核、調劑手上為 12 分鐘前列印的單。</li><li><b>升級機制</b>：正副組長投入後兩邊待覆核仍 >160 筆 → 幹部群組請求支援。</li><li><b>已執行</b>：週一、二新增 D4＊幹部班別紓解 13、18 時尖峰；覆核 >160 筆的幹部支援機制。</li><li><b>班別時間</b>：A 8–17、B 8:30–17:30、C 9–18、D3／D4 12:30–20:30、D1／D2 13–21、E 14–22；週六 F 7:45–12:30、G 8–13、J 8:30–13:30、H 8:30–13、I 9–下診。</li></ul>`;
}
const PLAN_MAX = 10;
function planCalc(h, t){ const sat = t==='s'; const x = (sat ? ST.saturday : ST.weekday)[h], E = (sat ? ST.sat_elasticity : ST.elasticity)[h]; const a = (sat ? PLAN_SAT : PLAN)[h]||0; const dw = -(E?E.beta:0)*x.n*a/(x.staff+a); return {x, a, load:x.n/(x.staff+a), dw}; }
const planRows = () => Object.keys(ST.weekday).map(Number).filter(h=>h>=8&&h<=20).map(h=>[h,'w']).concat(Object.keys(ST.saturday).map(Number).filter(h=>h>=8&&h<=12).map(h=>[h,'s']));
function renderPlan(){
  const box = $('#st-plan');
  if(!$('table', box)){
    box.innerHTML = tableHTML(['時段','加派（人）','候藥變化（分）','候藥：現在 → 調整後','每人張數：現在 → 調整後','張／日','現在人力'], planRows().map(([h,t]) => { const {x} = planCalc(h,t); return [(t==='s'?'週六 ':'')+h+' 時', `<input class="pl" type="number" inputmode="decimal" step="0.5" min="0" max="${PLAN_MAX}" data-h="${h}" data-t="${t}" aria-label="${t==='s'?'週六 ':''}${h} 時加派人數">`, `<span id="pd-${t}${h}"></span>`, `<span id="pw-${t}${h}"></span>`, `<span id="pl-${t}${h}"></span>`, fmt0(x.n), x.staff]; }), {bare:true, caption:'加派人力試算'});
    box.addEventListener('input', ev => { const inp = ev.target.closest('input.pl'); if(!inp) return; const raw = inp.value.trim(), v = Number(raw); const bad = inp.validity.badInput || !Number.isFinite(v) || v<0 || v>PLAN_MAX; inp.setAttribute('aria-invalid', String(bad)); if(bad){ toast(`請輸入 0 到 ${PLAN_MAX} 之間的人數`); return; } const P = inp.dataset.t==='s' ? PLAN_SAT : PLAN; if(v) P[+inp.dataset.h] = v; else delete P[+inp.dataset.h]; setHash(false); updatePlan(); });
    box.addEventListener('change', ev => { const inp = ev.target.closest('input.pl'); if(inp && inp.getAttribute('aria-invalid')==='true') fillPlan(); });
  }
  fillPlan(); updatePlan();
}
function fillPlan(){ $('#st-plan').querySelectorAll('input.pl').forEach(i => { i.value = (i.dataset.t==='s'?PLAN_SAT:PLAN)[+i.dataset.h] || 0; i.removeAttribute('aria-invalid'); }); }
// 只更新算出來的格子，不重畫輸入框，才能用 Tab 連續輸入
function updatePlan(){
  planRows().forEach(([h,t]) => { const {x, a, load, dw} = planCalc(h,t), k = t+h; const hot = v => v>LOAD_MAX ? ` class="hot"` : ''; $('#pd-'+k).innerHTML = a ? `<b>${fmt(dw,1)}</b>` : '–'; $('#pw-'+k).textContent = fmt(x.wait)+(a ? ' → '+fmt(x.wait+dw) : ''); $('#pl-'+k).innerHTML = `<span${hot(x.load)}>${fmt0(x.load)}</span>`+(a ? ` → <span${hot(load)}>${fmt0(load)}</span>` : ''); });
  const sum = P => Object.values(P).reduce((a,b)=>a+b,0), w = sum(PLAN), s = sum(PLAN_SAT);
  $('#st-total').textContent = w||s ? `目前加派：平日共 ${fmt(w,1)} 人時、週六 ${fmt(s,1)} 人時（8 時 +2 代表 8:00–9:00 多 2 人）。條件已存進網址，可直接複製分享。` : '還沒加派。直接在表格輸入人數，結果會立刻更新。';
}
const planStr = P => Object.keys(P).map(h=>h+':'+P[h]).join(',');
function planParse(P, s, lo, hi){ Object.keys(P).forEach(k=>delete P[k]); (s||'').split(',').forEach(x => { const m = /^(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(x); if(m && +m[1]>=lo && +m[1]<=hi && +m[2]>0 && +m[2]<=PLAN_MAX) P[+m[1]] = +m[2]; }); }

function sgn(v){ return (v>0?'+':'')+fmt(v,1); } function sgnp(v){ return (v>0?'+':'')+fmt(v,1)+'%'; }

// ---------- 其他發現
function renderFindings(){
  const g = $('#fd-grid'); g.innerHTML='';
  const card = (span, title, sub, body) => { const c = el('div', {class:'card '+span}); c.innerHTML = `<h3>${title}${sub?`<small>${sub}</small>`:''}</h3>`; const b = el('div'); c.appendChild(b); g.appendChild(c); return b; };
  // 1 年度 KPI 表
  const ldF = D.meta.last_date.slice(5).replace('-','/'), SS = FD.since_sep; const K = FD.kpi; let b = card('span6', '三年成效總表', `正常開診日，同期＝1/1 至 ${ldF}`);
  b.innerHTML = tableHTML(['指標','2024 同期','2025 同期','2026','三年變化'], [
    ['平日日均領藥單（張）', fmt0(K['2024'].wd.same.n), fmt0(K['2025'].wd.same.n), fmt0(K['2026'].wd.same.n), sgnp(pct(K['2026'].wd.same.n, K['2024'].wd.same.n))],
    ['平日日均藥袋（筆）', fmt0(K['2024'].wd.same.bags), fmt0(K['2025'].wd.same.bags), fmt0(K['2026'].wd.same.bags), sgnp(pct(K['2026'].wd.same.bags, K['2024'].wd.same.bags))],
    ['平日候藥（分）', fmt(K['2024'].wd.same.wait), fmt(K['2025'].wd.same.wait), fmt(K['2026'].wd.same.wait), sgnp(pct(K['2026'].wd.same.wait, K['2024'].wd.same.wait))],
    ['平日調劑（分）', fmt(K['2024'].wd.same.disp), fmt(K['2025'].wd.same.disp), fmt(K['2026'].wd.same.disp), sgnp(pct(K['2026'].wd.same.disp, K['2024'].wd.same.disp))],
    ['週六日均領藥單（張）', fmt0(K['2024'].sat.same.n), fmt0(K['2025'].sat.same.n), fmt0(K['2026'].sat.same.n), sgnp(pct(K['2026'].sat.same.n, K['2024'].sat.same.n))],
    ['週六候藥（分）', fmt(K['2024'].sat.same.wait), fmt(K['2025'].sat.same.wait), fmt(K['2026'].sat.same.wait), sgnp(pct(K['2026'].sat.same.wait, K['2024'].sat.same.wait))],
    ['每張藥袋筆數', fmt(K['2024'].wd.same.bpp,2), fmt(K['2025'].wd.same.bpp,2), fmt(K['2026'].wd.same.bpp,2), ''],
  ]) + `<p class="note">量每年增加約 2–5%，全年平均候藥仍逐年縮短，主要來自 2025 年調劑時間的大幅改善（${fmt(K['2024'].wd.full.disp)} → ${fmt(K['2025'].wd.full.disp)} 分）。但 2026 年 9 月起回升：1–8 月平均 ${fmt(SS.before.wait)} 分，9 月至今 ${fmt(SS.after.wait)} 分。</p>`;
  // 2 候藥分布改善
  const W = FD.wait_dist; b = card('span6', '候藥超過 15／20 分的日子比例', '正常平日，日加權平均');
  b.innerHTML = `<div class="legend"><span><i style="background:var(--s2)"></i><b>&gt;15 分的天數比例</b></span><span><i style="background:var(--crit)"></i><b>&gt;20 分</b></span></div><div class="chart" id="fd-c2"></div>`;
  barChart($('#fd-c2', b), {xlabels:['2024','2025','2026'], series:[{name:'&gt;15 分 (%)', color:'var(--s2)', vals:[W['2024'].gt15, W['2025'].gt15, W['2026'].gt15]},{name:'&gt;20 分 (%)', color:'var(--crit)', vals:[W['2024'].gt20, W['2025'].gt20, W['2026'].gt20]}], yd:1, labels:true, height:200});
  b.insertAdjacentHTML('beforeend', `<p class="note">全年比例仍低於往年，但集中在下半年：2026 年 1–8 月超過 15 分的日子占 ${fmt(SS.before.gt15,0)}%，9 月至今占 ${fmt(SS.after.gt15,0)}%。2026 年最慢的一天是 ${W['2026'].max_date}（${fmt(W['2026'].max)} 分；當日 ${fmt0(W['2026'].max_n)} 張為三年最高，中秋連假前一週的週一）；2026 平日中位數 ${fmt(W['2026'].median)} 分、第 90 百分位 ${fmt(W['2026'].p90)} 分。小時級候藥超過 20 分的比例為 ${fmt(FD.hour_gt20_2026.pct)}%（${FD.hour_gt20_2026.count}／${FD.hour_gt20_2026.total} 個小時），集中在 ${Object.entries(FD.hour_gt20_by_hour).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([h,v])=>h+'時 '+fmt(v,0)+'%').join('、')}。</p>`);
  // 3 各時段三年比較
  b = card('span6', '各時段候藥三年比較', `同期（1/1–${ldF}）正常平日`);
  b.innerHTML = `<div class="legend" id="fd-l3"></div><div class="chart" id="fd-c3"></div>`;
  const hy = FD.hour_wait_year_same; const hrs = []; for(let h=8;h<=20;h++) hrs.push(h);
  const s3 = ['2024','2025','2026'].map(y=>({name:y+' 年', color:YCOL[y], vals: hrs.map(h=>hy[y][h-7])})); legend($('#fd-l3', b), s3, true); lineChart($('#fd-c3', b), {xlabels: hrs.map(h=>h+'時'), series:s3, yd:1, labelEnds:true, height:220});
  b.insertAdjacentHTML('beforeend', `<p class="note">14–17 時改善最多；殘餘熱點是 8、13、18 時（各波開診第一小時），2026 年 18 時 ${fmt(hy['2026'][11])} 分仍是全日最高。</p>`);
  // 4 星期與月份
  b = card('span6', '星期與月份的規律', '正常平日');
  b.innerHTML = `<div class="legend"><span><i style="background:var(--s1)"></i><b>2026 各星期日均張數</b></span></div><div class="chart" id="fd-c4a"></div><div class="legend" style="margin-top:6px"><span><i style="background:var(--s4)"></i><b>月份係數（三年平均，1＝全年平均）</b></span></div><div class="chart" id="fd-c4b"></div>`;
  barChart($('#fd-c4a', b), {xlabels:[0,1,2,3,4].map(d=>'週'+DOWN[d]), series:[{name:'張／日', color:'var(--s1)', vals:[0,1,2,3,4].map(d=>FD.dow[d].n)}], yd:0, labels:true, height:150, extra:i=>`<div class="small">候藥 ${fmt(FD.dow[i].wait)} 分</div>`});
  const mf = FD.month_factor; barChart($('#fd-c4b', b), {xlabels: Object.keys(mf).map(m=>m+'月'), series:[{name:'月份係數', color:'var(--s4)', vals: Object.values(mf), colorAt:i=> Object.values(mf)[i]>=1.02?'var(--s2)':'var(--s4)'}], yd:2, ymax:1.1, labels:true, height:150});
  b.insertAdjacentHTML('beforeend', `<p class="note">週一最忙（${fmt0(FD.dow[0].n)} 張、候藥 ${fmt(FD.dow[0].wait)} 分），週四最輕（${fmt0(FD.dow[3].n)} 張）；2、10、12 月偏高（春節前領藥、年底回診），5、8 月偏低。</p>`);
  // 5 類別
  const C = FD.cls_2026, CW = FD.cls_wait_year; b = card('span6', '四種領藥號的特性', '2026 正常平日');
  b.innerHTML = tableHTML(['類別','張／日','占比','候藥 2024','2025','2026','調劑 2026','每張筆數'], CLN.map(k=>[CLNAME[k], fmt0(C[k].n), fmt(C[k].share,1)+'%', fmt(CW['2024'][k]), fmt(CW['2025'][k]), fmt(CW['2026'][k]), fmt(C[k].disp), fmt(C[k].bpp,2)])) + `<p class="note">D 號候藥最長（${fmt(C.D.wait)} 分），但調劑（${fmt(C.D.disp)} 分）比 A、B 號快：等待較多發生在調劑完成之後（發藥排隊），且 D 台只在平日 9–11、14–16 時開台。C（愛心）候藥最短、調劑最快，因為優先處理。D 台 2024 年 4–9 月曾停開，比較 2024 年 D 號資料時要留意。</p>`;
  // 6 85 歲以上
  const G = FD.ge85; b = card('span6', '85 歲以上病人的特性', `正常平日，2026 年資料至 ${D.meta.last85.slice(5).replace('-','/')}`);
  b.innerHTML = tableHTML(['年','張／日','占領藥單','占藥袋','每張筆數','候藥','全齡候藥'], ['2024','2025','2026'].map(y=>[y, fmt0(G[y].n_day), fmt(G[y].share,2)+'%', fmt(G[y].bags_share,2)+'%', fmt(G[y].bpp,2), fmt(G[y].wait), fmt(G[y].wait_all)])) + `<div class="legend" style="margin-top:6px"><span><i style="background:var(--s3)"></i><b>85 歲以上各小時占比 (%)</b></span><span><i style="background:var(--s1)"></i><b>全齡</b></span></div><div class="chart" id="fd-c6"></div>`;
  const hs = FD.ge85_hour_share; const hi = hs.hours.map((h,i)=>i).filter(i=>hs.hours[i]>=8&&hs.hours[i]<=20);
  lineChart($('#fd-c6', b), {xlabels: hi.map(i=>hs.hours[i]+'時'), series:[{name:'85 歲以上', color:'var(--s3)', vals: hi.map(i=>hs.ge85[i])},{name:'全齡', color:'var(--s1)', vals: hi.map(i=>hs.all[i])}], yd:1, height:170, labelEnds:true});
  b.insertAdjacentHTML('beforeend', `<p class="note">85 歲以上集中在上午（8–11 時占 ${fmt(hi.filter(i=>hs.hours[i]<=11).reduce((a,i)=>a+hs.ge85[i],0),0)}%），夜診很少；每張藥品較多（${fmt(G['2026'].bpp,2)} 筆 vs 全齡 ${fmt(K['2026'].wd.full.bpp,2)} 筆），占藥袋筆數 ${fmt(G['2026'].bags_share,1)}% 高於占張數 ${fmt(G['2026'].share,1)}%。</p>`);
  // 7 連假與循環
  const E = FC.effects; b = card('span6', '連假效應與回診循環', '可用於排班與補藥');
  b.innerHTML = `<ul class="tight"><li>連假後第一天平均比同星期多 ${fmt((E.post_hol_ratio_mean-1)*100,0)}%（模型估 +${fmt(FC.model.coefs.post_hol*100,0)}%）；2026 年 ${E.post_hol_2026.n} 次平均 +${fmt((E.post_hol_2026.ratio_mean-1)*100,0)}%、候藥 ${fmt(E.post_hol_2026.wait_mean)} 分（2026 平日平均 ${fmt(E.normal_wait_2026)} 分，皆統計至 10/10）：量不一定爆，等待卻變長，開診首小時湧入更集中。</li><li>連假前一天約 ${fmt((E.pre_hol_ratio_mean-1)*100,0)}%；補假日（假日逢週末補的平日）醫院開診、量為同星期的 ${fmt(Math.min(...E.makeup_days.map(x=>x.ratio))*100,0)}～${fmt(Math.max(...E.makeup_days.map(x=>x.ratio))*100,0)}%（預測取 85%）；小年夜、春節補假約 5 成。</li><li>處方量去除星期與季節後，28、56、84 天前的相關係數分別為 ${fmt(E.acf[28],2)}、${fmt(E.acf[56],2)}、${fmt(E.acf[84],2)}，其他間隔接近 0：慢箋 28 天、回診 84 天的循環真實存在，忙的日子 4、8、12 週後會再忙一次。</li><li>日處方量與日候藥的相關係數 ${fmt(FD.wait_vs_n_corr_2026,2)}（2026）：量只能解釋約 ${fmt(FD.wait_vs_n_corr_2026**2*100,0)}% 的候藥變動，其餘來自人力與流程。</li></ul>`;
  // 8 9 月起
  const rm = FD.recent_months; b = card('span6', '2026 年 9 月起的變化', '正常平日');
  b.innerHTML = tableHTML(['月','張／日','候藥','調劑','候藥−調劑'], ['7','8','9','10','11','12'].filter(m=>rm[m]).map(m=>[m+' 月'+(m==='12'?`（至 ${ldF}）`:''), fmt0(rm[m].n), fmt(rm[m].wait), fmt(rm[m].disp), fmt(rm[m].wait-rm[m].disp)])) + `<p class="note">8 月與 9 月至今相比，候藥多 ${fmt(SS.after.wait-rm['8'].wait,1)} 分，其中調劑時間（含覆核）多 ${fmt(SS.after.disp-rm['8'].disp,1)} 分，是主要來源；調劑完成後的等待多 ${fmt((SS.after.wait-SS.after.disp)-(rm['8'].wait-rm['8'].disp),1)} 分，11、12 月的差距比 9 月大。</p>`;
  // 9 覆核發藥等待
  const gp = ST.gap_by_year; b = card('span6', '候藥時間的組成：調劑 vs 調劑後等待', '正常平日');
  b.innerHTML = `<div class="legend"><span><i style="background:var(--s2)"></i><b>調劑時間</b></span><span><i style="background:var(--s1)"></i><b>候藥時間</b></span></div><div class="chart" id="fd-c9"></div>`;
  barChart($('#fd-c9', b), {xlabels:['2024','2025','2026'], series:[{name:'調劑', color:'var(--s2)', vals:[gp['2024'].disp, gp['2025'].disp, gp['2026'].disp]},{name:'候藥', color:'var(--s1)', vals:[gp['2024'].wait, gp['2025'].wait, gp['2026'].wait]}], yd:1, labels:true, height:180});
  b.insertAdjacentHTML('beforeend', `<p class="note">2024 年調劑時間（${fmt(gp['2024'].disp)}）甚至高於候藥平均，代表當年調劑端是瓶頸；2025 年後調劑縮短 ${fmt(gp['2024'].disp-gp['2025'].disp,1)} 分，候藥隨之下降。2026 年候藥 ${fmt(gp['2026'].wait)} 分中約 ${fmt(gp['2026'].wait-gp['2026'].disp,1)} 分是調劑完成（含覆核）後的發藥等待。</p>`);
}

// ---------- 資料說明
function renderAbout(){
  $('#about-card').innerHTML = `<h3>資料來源與定義</h3><ul class="tight">
  <li><b>來源</b>：藥局系統（Power BI 匯出）小時級統計，欄位為年／月／日／小時／領藥單類別／領藥單數／藥袋筆數／調劑時間／候藥時間。篩選條件：內湖門診藥局、類別限一般 A、一般 B、愛心 C、D 號（系統名稱「現場慢箋」，也包含部分簡單科別；不含預約慢箋）、院內碼筆數 ≤33。</li>
  <li><b>資料範圍</b>：2024、2025 年為全年資料，2026 年為 1/1 至 ${D.meta.last_date}（最後一天沒有候藥時間，不列入候藥平均）；85 歲以上只到 ${D.meta.last85}。已逐檔核對合計數。</li>
  <li><b>為什麼同一個月份在不同分頁差 0.1 分</b>：總覽與其他發現計入 7–21 時，趨勢探索預設只看 8–20 時。</li>
  <li><b>正常開診日</b>：平日 ≥1,500 張、週六 ≥400 張；其餘視為假日、颱風或停診。預測模型另排除「縮減開診日」（補假、小年夜、颱風半天：量低於同星期中位數 72%）。</li>
  <li><b>候藥／調劑時間</b>：候藥＝批價後（免批價則結案後）到拿到藥；調劑＝結案後到覆核完成。以「計算單數」加權的平均（分鐘）；候藥計算單數約為領藥單數的 87–89%。</li>
  <li><b>時段</b>：只納入 7–21 時；不含週日。</li>
  <li><b>在班人力</b>：採組長核定的各時段人數（2026-09 核定，14–16 時於 2026-12 更正）（平日 8 時 7.5、9–11 時 20、12 時 12.5、13 時 8、14–16 時 23、17 時 13.5、18–19 時 7、20 時 5；週六 8 時 6、9–11 時 13、12 時 12、13 時 4.5）；7 時沒有門診排班、21 時依 2026 年 8–12 月班表平均為 2.5 人；週六 7、14 時為推估。</li>
  <li><b>限制</b>：候藥估計為線性迴歸外推（2026 年各時段分別估計，平日控制月份與星期）；人力試算未納入開診瞬間的排隊效應，屬保守估計；預測以歷史規律為基礎，無法預知停診、系統當機、疫情等事件。</li></ul>`;
  $('#about-terms').innerHTML = `<h3>名詞白話對照</h3><dl class="kv">${Object.entries(TERMS).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

// ---------- 名詞解釋
const TERMS = {
  '候藥時間':'批價後（免批價則醫師結案後）到拿到藥，病人等的時間。',
  '調劑時間':'醫師結案後到藥師完成覆核的時間。',
  'PR':'跟 2026 年同星期的日子比。PR 85＝比 85% 的同星期日子忙。',
  '忙碌程度':'跟平常的同星期比。輕：最少的 25%；忙：最多的 25%；尖峰：最多的 10%。所以週一張數多，仍可能是「一般」的週一。',
  '每人張數':`那個小時的張數 ÷ 在班人數，也就是負荷。建議不超過 ${LOAD_MAX} 張。`,
  '八成機會落在':'預測不會剛好命中，實際張數有八成機會在這個範圍內。',
  '正常開診日':'排除假日、颱風停診與半天。平日 1,500 張以上、週六 400 張以上才算。',
  'D 號':'系統名稱是「現場慢箋」，也包含一些簡單科別的病人。',
  '機動藥師（PRN）':'不固定在一台，哪裡塞車就去支援的藥師。',
};
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-term]'); if(t){ const r = t.getBoundingClientRect(), k = t.dataset.term; if(TERMS[k]){ showTip(`<div class="t">${k}</div>${TERMS[k]}`, r.left, r.bottom-8); $('#live').textContent = `${k}：${TERMS[k]}`; } return; }
  const d = ev.target.closest('[data-day]'); if(d && fcRow(d.dataset.day)){ fcSel = d.dataset.day; go('forecast'); return; }
  const g = ev.target.closest('[data-go]'); if(g && R[g.dataset.go]){ go(g.dataset.go); return; }
  if(!ev.target.closest('.chart')) hideTip();
});
document.addEventListener('keydown', ev => { if(ev.key==='Escape') hideTip(); });
addEventListener('scroll', hideTip, {passive:true});
let toastT = 0; function toast(m){ const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove('on'), 3500); }
function copyText(txt, ok){ const fail = () => toast('瀏覽器不允許自動複製，請手動選取'); if(navigator.clipboard) navigator.clipboard.writeText(txt).then(()=>toast(ok), fail); else fail(); }

// ---------- 分頁、網址與主題
const R = {overview:renderOverview, explore:()=>{ buildExploreControls(); renderExplore(); }, forecast:renderForecast, staff:renderStaff, findings:renderFindings, about:renderAbout};
const drawn = {}; let cur = 'overview', theme = 'dark';
const tabs = [...document.querySelectorAll('nav.tabs button')];
// 已畫過且寬度、主題沒變的分頁直接顯示，不重算
function draw(name, force){ const key = (printWidth||document.documentElement.clientWidth)+'|'+document.documentElement.dataset.theme; if(!force && drawn[name]===key) return; try{ R[name](); drawn[name] = key; }catch(err){ console.error(err); drawn[name] = ''; const p = $('#p-'+name); if(!$('.alert.err', p)) p.prepend(el('div', {class:'alert err', role:'alert'}, '這個分頁有部分內容無法顯示，請重新整理；若仍出現，請通知維護人員。')); } }
function showTab(name, force){ cur = name; hideTip(); tabs.forEach(b => { const on = b.dataset.tab===name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if(on){ const n = b.parentNode; n.scrollLeft = b.offsetLeft-(n.clientWidth-b.offsetWidth)/2; } }); document.querySelectorAll('section.panel').forEach(p=>p.classList.toggle('active', p.id==='p-'+name)); draw(name, force); }
function hashFor(){ const q = cur==='explore' ? exToQuery() : new URLSearchParams(); if(cur==='forecast' && fcSel) q.set('d', fcSel); if(cur==='staff'){ if(Object.keys(PLAN).length) q.set('w', planStr(PLAN)); if(Object.keys(PLAN_SAT).length) q.set('s', planStr(PLAN_SAT)); } const s = q.toString(); return '#'+cur+(s?'?'+s:''); }
function setHash(push){ const h = hashFor(); if(h===location.hash) return; history[push?'pushState':'replaceState'](null, '', h); }
function go(name){ showTab(name, name==='forecast'); setHash(true); scrollTo(0,0); }
function route(){ const [name, qs] = location.hash.slice(1).split('?'); const t = Object.prototype.hasOwnProperty.call(R, name) ? name : 'overview'; const q = new URLSearchParams(qs||'');
  if(t==='explore') exFromQuery(q); if(t==='forecast' && q.has('d') && fcRow(q.get('d'))) fcSel = q.get('d'); if(t==='staff'){ planParse(PLAN, q.get('w'), 8, 20); planParse(PLAN_SAT, q.get('s'), 8, 12); }
  showTab(t, t!==cur || t==='explore' || t==='forecast' || t==='staff'); }
$('#tabs').addEventListener('click', ev => { const b = ev.target.closest('button[data-tab]'); if(b && b.dataset.tab!==cur) go(b.dataset.tab); });
$('#tabs').addEventListener('keydown', ev => { const i = tabs.findIndex(b=>b.dataset.tab===cur); const j = {ArrowRight:(i+1)%tabs.length, ArrowLeft:(i+tabs.length-1)%tabs.length, Home:0, End:tabs.length-1}[ev.key]; if(j==null) return; ev.preventDefault(); go(tabs[j].dataset.tab); tabs[j].focus(); });
addEventListener('popstate', route); addEventListener('hashchange', route);
const root = document.documentElement;
function setTheme(t){ root.dataset.theme = t; }
function applyTheme(t){ setTheme(t); $('#themeBtn').textContent = t==='light' ? '深色' : '淺色'; $('#themeBtn').setAttribute('aria-label', t==='light' ? '切換成深色' : '切換成淺色'); }
try{ theme = localStorage.getItem('phdash.theme')==='light' ? 'light' : 'dark'; }catch(e){}
applyTheme(theme);
$('#themeBtn').addEventListener('click', ()=>{ theme = theme==='light' ? 'dark' : 'light'; applyTheme(theme); try{ localStorage.setItem('phdash.theme', theme); }catch(e){} draw(cur); });
let rsT = 0; addEventListener('resize', ()=>{ if(printWidth) return; clearTimeout(rsT); rsT = setTimeout(()=>draw(cur), 150); });
// 列印：改白底、圖表重畫成 A4 寬、建議做法展開，印完還原
addEventListener('beforeprint', ()=>{ printWidth = 680; setTheme('light'); draw(cur, true); document.querySelectorAll('.panel.active .rec details').forEach(d=>{ d.open = true; }); });
addEventListener('afterprint', ()=>{ printWidth = 0; setTheme(theme); draw(cur, true); });
$('#printBtn').addEventListener('click', ()=>print());
route();
})();
