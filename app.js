const $ = id => document.getElementById(id);
let data = [];       // all rows
let cols = [];       // column names
let filtered = [];   // after filter
let sortBy = null, sortDir = 1;
let colFilters = {}; // { colName: {op, val} }

// ── CSV/TSV parser (handles quoted fields, embedded commas, escapes)
function parseDelim(text, sep){
  const rows = [];
  let row = [], field = '', i = 0, inQuote = false;
  while(i < text.length){
    const c = text[i];
    if(inQuote){
      if(c === '"'){
        if(text[i+1] === '"'){ field += '"'; i += 2; continue; }
        inQuote = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if(c === '"'){ inQuote = true; i++; continue; }
    if(c === sep){ row.push(field); field = ''; i++; continue; }
    if(c === '\n' || c === '\r'){
      if(field !== '' || row.length){ row.push(field); rows.push(row); row = []; field = ''; }
      if(c === '\r' && text[i+1] === '\n') i++;
      i++; continue;
    }
    field += c; i++;
  }
  if(field !== '' || row.length){ row.push(field); rows.push(row); }
  return rows;
}

function isJsonLinesFile(filename){
  return /\.(jsonl|ndjson)$/i.test(filename);
}

function detectFormat(text){
  const trimmed = text.trim();
  if(trimmed.startsWith('[') || trimmed.startsWith('{')) return 'json';
  // Data cells can contain either separator. Count only those outside
  // quotes in the first non-empty record, matching parseDelim's escaping.
  let tabs = 0, commas = 0, inQuote = false, start = 0;
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(c === '"'){
      if(inQuote && text[i+1] === '"'){ i++; continue; }
      inQuote = !inQuote;
    } else if(!inQuote){
      if(c === '\r' || c === '\n'){
        if(i > start) break;
        start = i + 1;
      } else if(c === '\t') tabs++;
      else if(c === ',') commas++;
    }
  }
  return tabs > commas ? 'tsv' : 'csv';
}

function toNum(v){
  if(typeof v === 'number') return v;
  if(typeof v !== 'string' || v.trim() === '') return NaN;
  const n = Number(v);
  // Distinct long IDs can round to the same number.
  return Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n)) ? n : NaN;
}

function parseJsonRows(text, filename){
  try{
    const obj = JSON.parse(text);
    return Array.isArray(obj) ? obj : [obj];
  }catch(err){
    const lines = text.split(/\r\n|\r|\n/);
    if(lines.length === 1 && !isJsonLinesFile(filename)) throw err;
    const rows = [];
    lines.forEach((line, i) => {
      if(!line.trim()) return;
      let obj;
      try{
        obj = JSON.parse(line);
      }catch{
        throw new Error(`Invalid JSON Lines at line ${i+1}: expected valid JSON.`);
      }
      if(!obj || typeof obj !== 'object' || Array.isArray(obj)){
        throw new Error(`Invalid JSON Lines at line ${i+1}: expected an object.`);
      }
      rows.push(obj);
    });
    return rows;
  }
}

function parse(text, filename = ''){
  const fmt = isJsonLinesFile(filename) ? 'json' : detectFormat(text);
  if(fmt === 'json'){
    const arr = parseJsonRows(text, filename);
    const colSet = new Set();
    arr.forEach(o => Object.keys(o||{}).forEach(k => colSet.add(k)));
    if(!colSet.size) throw new Error('This file has no rows.');
    cols = [...colSet];
    data = arr.map(o => Object.fromEntries(
      cols.map(c => [c, Object.hasOwn(o ?? {}, c) ? o[c] ?? null : null]),
    ));
  } else {
    const rows = parseDelim(text, fmt === 'tsv' ? '\t' : ',').filter(r => r.some(x => x !== ''));
    if(!rows.length) throw new Error('This file has no rows.');
    cols = rows[0];
    data = rows.slice(1).map(r => {
      const o = {};
      cols.forEach((c,i) => {
        const v = r[i] ?? '';
        // Preserve the original spelling for display and export.
        const n = toNum(v);
        if(Number.isFinite(n) && String(n) === v) o[c] = n;
        else if(v === 'true') o[c] = true;
        else if(v === 'false') o[c] = false;
        else if(v === '' || v === 'null') o[c] = null;
        else o[c] = v;
      });
      return o;
    });
  }
}

function loadFile(text, filename = ''){
  try{
    parse(text, filename);
    colFilters = {};
    $('filter-input').value = '';
    sortBy = null;
    $('empty-state').classList.add('hidden');
    $('workspace').classList.remove('hidden');
    renderColFilters();
    applyFilters();
    render();
  }catch(e){
    alert('Failed to parse: ' + e.message);
  }
}

$('upload-btn').onclick = $('upload-btn-2').onclick = () => $('file-input').click();
$('file-input').onchange = async e => {
  const f = e.target.files[0]; if(!f) return;
  const text = await f.text();
  loadFile(text, f.name);
};
$('paste-btn').onclick = () => { $('paste-input').classList.remove('hidden'); $('parse-btn').classList.remove('hidden'); };
$('parse-btn').onclick = () => { loadFile($('paste-input').value); };
$('sample-btn').onclick = $('sample-btn-2').onclick = () => {
  loadFile(`name,age,city,salary,active
Alice,30,Seattle,95000,true
Bob,45,Portland,72000,true
Carol,28,Austin,110000,false
Dan,52,NYC,145000,true
Eve,37,SF,160000,true
Frank,29,Boston,68000,false
Grace,41,Miami,88000,true
Henry,55,Chicago,92000,false
Iris,24,Denver,55000,true
Jack,33,Seattle,105000,true
Kate,48,Phoenix,78000,true
Leo,26,Austin,62000,false
Mia,39,SF,135000,true
Nina,31,Portland,82000,true
Owen,44,NYC,128000,false
Pat,35,Boston,95000,true
Quinn,27,Denver,70000,true
Ruth,50,Miami,105000,false
Sam,32,Chicago,88000,true
Tia,38,Phoenix,92000,true`);
};
$('close-btn').onclick = () => { $('empty-state').classList.remove('hidden'); $('workspace').classList.add('hidden'); };

$('filter-input').oninput = () => { applyFilters(); render(); };

function renderColFilters(){
  const wrap = $('col-filters');
  wrap.innerHTML = cols.map(c => {
    const f = colFilters[c] || {op:'contains',val:''};
    return `<div class="col-filter">
      <span class="cname">${esc(c)}</span>
      <select data-c="${esc(c)}" class="op">
        <option value="contains" ${f.op==='contains'?'selected':''}>⊃</option>
        <option value="=" ${f.op==='='?'selected':''}>=</option>
        <option value="!=" ${f.op==='!='?'selected':''}>≠</option>
        <option value=">" ${f.op==='>'?'selected':''}>&gt;</option>
        <option value="<" ${f.op==='<'?'selected':''}>&lt;</option>
        <option value=">=" ${f.op==='>='?'selected':''}>≥</option>
        <option value="<=" ${f.op==='<='?'selected':''}>≤</option>
      </select>
      <input data-c="${esc(c)}" class="val" placeholder="…" value="${esc(f.val||'')}">
    </div>`;
  }).join('');
  wrap.querySelectorAll('.op,.val').forEach(el => el.oninput = el.onchange = e => {
    const c = e.target.dataset.c;
    const parent = e.target.closest('.col-filter');
    const op = parent.querySelector('.op').value;
    const val = parent.querySelector('.val').value;
    colFilters[c] = {op, val};
    applyFilters(); render();
  });
}

function applyFilters(){
  const q = $('filter-input').value.toLowerCase();
  filtered = data.filter(r => {
    // global search
    if(q){
      const hit = cols.some(c => String(r[c] ?? '').toLowerCase().includes(q));
      if(!hit) return false;
    }
    // per-column
    for(const c of cols){
      const f = colFilters[c]; if(!f || !f.val) continue;
      const v = r[c]; const fv = f.val;
      const n = toNum(v), num = toNum(fv);
      switch(f.op){
        case 'contains': if(!String(v??'').toLowerCase().includes(fv.toLowerCase())) return false; break;
        case '=': if(String(v) !== fv && n !== num) return false; break;
        case '!=': if(String(v) === fv || n === num) return false; break;
        case '>': if(!(n > num)) return false; break;
        case '<': if(!(n < num)) return false; break;
        case '>=': if(!(n >= num)) return false; break;
        case '<=': if(!(n <= num)) return false; break;
      }
    }
    return true;
  });
  if(sortBy){
    filtered.sort((a,b) => {
      const av = a[sortBy], bv = b[sortBy];
      if(av == null && bv == null) return 0;
      if(av == null) return 1;
      if(bv == null) return -1;
      const an = toNum(av), bn = toNum(bv);
      if(Number.isFinite(an) && Number.isFinite(bn)) return (an - bn) * sortDir;
      return String(av).localeCompare(String(bv)) * sortDir;
    });
  }
  $('stat-rows').textContent = data.length;
  $('stat-cols').textContent = cols.length;
  $('stat-filtered').textContent = filtered.length;
}

function render(){
  const t = $('table');
  const head = '<tr><th class="idx">#</th>' + cols.map(c => {
    const arrow = sortBy === c ? (sortDir===1?'↑':'↓') : '';
    return `<th data-c="${esc(c)}">${esc(c)} ${arrow?`<span class="sort-arrow">${arrow}</span>`:''}</th>`;
  }).join('') + '</tr>';
  const body = filtered.slice(0, 1000).map((r,i) => '<tr>' +
    `<td class="idx">${i+1}</td>` +
    cols.map(c => {
      const v = r[c];
      if(v == null) return '<td class="null">null</td>';
      if(typeof v === 'number') return `<td class="num">${v}</td>`;
      return `<td>${esc(String(v))}</td>`;
    }).join('') + '</tr>').join('');
  t.innerHTML = '<thead>' + head + '</thead><tbody>' + body + '</tbody>' +
    (filtered.length > 1000 ? `<tfoot><tr><td colspan="${cols.length+1}" style="text-align:center;color:var(--dimmer);padding:16px">(${filtered.length-1000} more rows hidden)</td></tr></tfoot>` : '');
  t.querySelectorAll('th[data-c]').forEach(th => th.onclick = () => {
    const c = th.dataset.c;
    if(sortBy === c) sortDir *= -1; else { sortBy = c; sortDir = 1; }
    applyFilters(); render();
  });
}

function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

// Export
function toCSV(rows){
  const esc = v => {
    if(v == null) return '';
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s;
  };
  return cols.map(esc).join(',') + '\n' + rows.map(r => cols.map(c => esc(r[c])).join(',')).join('\n');
}
function download(name, content, type){
  const b = new Blob([content], {type});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
$('export-csv').onclick = () => download('export.csv', toCSV(filtered), 'text/csv');
$('export-json').onclick = () => download('export.json', JSON.stringify(filtered, null, 2), 'application/json');

// Chart
$('chart-btn').onclick = () => {
  $('chart-container').classList.remove('hidden');
  const sel1 = $('chart-x'), sel2 = $('chart-y');
  sel1.innerHTML = cols.map(c => `<option>${esc(c)}</option>`).join('');
  sel2.innerHTML = cols.map(c => `<option>${esc(c)}</option>`).join('');
  // pick first string as x, first numeric as y
  const firstNum = cols.find(c => filtered.some(r => typeof r[c] === 'number'));
  const firstStr = cols.find(c => c !== firstNum);
  if(firstStr) sel1.value = firstStr;
  if(firstNum) sel2.value = firstNum;
  drawChart();
};
$('chart-close').onclick = () => $('chart-container').classList.add('hidden');
$('chart-x').onchange = $('chart-y').onchange = $('chart-type').onchange = drawChart;

function drawChart(){
  const canvas = $('chart');
  const ctx = canvas.getContext('2d');
  const rect = canvas.parentElement.getBoundingClientRect();
  canvas.width = rect.width * devicePixelRatio;
  canvas.height = (rect.height - 60) * devicePixelRatio;
  canvas.style.width = rect.width + 'px';
  canvas.style.height = (rect.height - 60) + 'px';
  ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
  const W = rect.width, H = rect.height - 60;

  ctx.fillStyle = '#18181c';
  ctx.fillRect(0,0,W,H);

  const xCol = $('chart-x').value, yCol = $('chart-y').value;
  const type = $('chart-type').value;
  const rows = filtered.slice(0, 100);
  if(!rows.length) return;

  const ys = rows.map(r => typeof r[yCol] === 'number' ? r[yCol] : parseFloat(r[yCol])).filter(v => !isNaN(v));
  if(!ys.length){ ctx.fillStyle='#a1a1aa'; ctx.font='14px Inter'; ctx.fillText('Y column must be numeric', 20, 30); return; }
  const yMin = Math.min(0, Math.min(...ys));
  const yMax = Math.max(...ys);
  const pad = {l:60,r:20,t:20,b:60};
  const plotW = W - pad.l - pad.r, plotH = H - pad.t - pad.b;

  // axes
  ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, H-pad.b); ctx.lineTo(W-pad.r, H-pad.b); ctx.stroke();
  // y labels
  ctx.fillStyle='#a1a1aa'; ctx.font='11px Inter'; ctx.textAlign='right'; ctx.textBaseline='middle';
  for(let i=0;i<=5;i++){
    const y = pad.t + plotH * (1-i/5);
    const v = yMin + (yMax-yMin)*i/5;
    ctx.fillText(v.toFixed(v>100?0:1), pad.l-6, y);
    ctx.strokeStyle='rgba(255,255,255,.05)';
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W-pad.r, y); ctx.stroke();
  }
  ctx.textAlign='center'; ctx.textBaseline='top';

  if(type === 'bar'){
    const bw = plotW / rows.length;
    rows.forEach((r,i) => {
      const y = typeof r[yCol] === 'number' ? r[yCol] : parseFloat(r[yCol]) || 0;
      const h = ((y-yMin) / (yMax-yMin||1)) * plotH;
      const x = pad.l + i*bw + 2;
      const grad = ctx.createLinearGradient(x, H-pad.b-h, x, H-pad.b);
      grad.addColorStop(0, '#fbbf24'); grad.addColorStop(1, 'rgba(245,158,11,.6)');
      ctx.fillStyle = grad; ctx.fillRect(x, H-pad.b-h, bw-4, h);
      if(rows.length <= 30){
        ctx.fillStyle='#a1a1aa';
        ctx.save(); ctx.translate(x + bw/2, H-pad.b+8); ctx.rotate(-Math.PI/5);
        ctx.textAlign='right';
        ctx.fillText(String(r[xCol]).slice(0,12), 0, 0); ctx.restore();
      }
    });
  } else if(type === 'line'){
    ctx.strokeStyle='#fbbf24'; ctx.lineWidth=2;
    ctx.beginPath();
    rows.forEach((r,i) => {
      const y = typeof r[yCol] === 'number' ? r[yCol] : parseFloat(r[yCol]) || 0;
      const px = pad.l + (i/(rows.length-1||1))*plotW;
      const py = H-pad.b - ((y-yMin)/(yMax-yMin||1))*plotH;
      if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
    });
    ctx.stroke();
    // points
    ctx.fillStyle='#fbbf24';
    rows.forEach((r,i) => {
      const y = typeof r[yCol] === 'number' ? r[yCol] : parseFloat(r[yCol]) || 0;
      const px = pad.l + (i/(rows.length-1||1))*plotW;
      const py = H-pad.b - ((y-yMin)/(yMax-yMin||1))*plotH;
      ctx.beginPath(); ctx.arc(px,py,3,0,Math.PI*2); ctx.fill();
    });
  } else { // scatter
    const xs = rows.map(r => typeof r[xCol]==='number'?r[xCol]:parseFloat(r[xCol])).filter(v=>!isNaN(v));
    if(!xs.length){ ctx.fillStyle='#a1a1aa'; ctx.textAlign='left'; ctx.fillText('Scatter needs numeric X', 20, 30); return; }
    const xMin = Math.min(...xs), xMax = Math.max(...xs);
    ctx.fillStyle='#fbbf24';
    rows.forEach(r => {
      const x = typeof r[xCol]==='number'?r[xCol]:parseFloat(r[xCol]);
      const y = typeof r[yCol]==='number'?r[yCol]:parseFloat(r[yCol]);
      if(isNaN(x) || isNaN(y)) return;
      const px = pad.l + ((x-xMin)/(xMax-xMin||1))*plotW;
      const py = H-pad.b - ((y-yMin)/(yMax-yMin||1))*plotH;
      ctx.beginPath(); ctx.arc(px,py,5,0,Math.PI*2); ctx.fill();
    });
  }
}

// Drag & drop
addEventListener('dragover', e => { e.preventDefault(); });
addEventListener('drop', async e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0]; if(!f) return;
  const text = await f.text();
  loadFile(text, f.name);
});
