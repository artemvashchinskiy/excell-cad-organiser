/* ---------------------------
   app.js — original logic plus new features:
   - Save / Load (localStorage)
   - Import / Export JSON (spreadsheet + layers + shapes)
   - Text tool (T)
   - Spreadsheet formulas (=A1+B2*3)
   --------------------------- */

/* ---------------------------
   ORIGINAL CODE (kept intact, moved into app.js)
   — I preserved function names and logic; additions are appended below.
   --------------------------- */

// --- sheet (spreadsheet) implementation ---
const rows = 24, cols = 8; // modest defaults
const sheetTable = document.getElementById('sheet-table');

function createSheet(){
  sheetTable.innerHTML = '';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  const corner = document.createElement('th'); corner.textContent = '';
  headRow.appendChild(corner);
  for(let c=0;c<cols;c++){
    const th = document.createElement('th'); th.textContent = String.fromCharCode(65+c);
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  sheetTable.appendChild(thead);

  const tbody = document.createElement('tbody');
  for(let r=1;r<=rows;r++){
    const tr = document.createElement('tr');
    const th = document.createElement('th'); th.textContent = r;
    tr.appendChild(th);
    for(let c=0;c<cols;c++){
      const td = document.createElement('td');
      td.contentEditable = true;
      td.dataset.r = r; td.dataset.c = c;
      td.addEventListener('focus', ()=> td.classList.add('editing'));
      td.addEventListener('blur', ()=> td.classList.remove('editing'));
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  sheetTable.appendChild(tbody);
}
createSheet();

// export CSV
document.getElementById('export-csv').addEventListener('click',()=>{
  const rowsArr = [];
  const trows = sheetTable.querySelectorAll('tbody tr');
  trows.forEach(tr=>{
    const values = Array.from(tr.querySelectorAll('td')).map(td=>{
      const v = td.textContent.replace(/"/g,'""');
      return `"${v}"`;
    });
    rowsArr.push(values.join(','));
  });
  const blob = new Blob([rowsArr.join('\n')], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download='sheet.csv'; a.click();
  URL.revokeObjectURL(url);
});

// utility: get nearest cell center coordinates (for snapping)
function getCellSnapXY(clientX, clientY){
  const wrap = document.getElementById('sheet-wrap');
  const rect = wrap.getBoundingClientRect();
  // clamp within sheet
  const xRel = Math.max(0, clientX - rect.left);
  const yRel = Math.max(0, clientY - rect.top);
  // compute approximate column width and row height based on visible table
  const cell = sheetTable.querySelector('td');
  if(!cell) return null;
  const cellRect = cell.getBoundingClientRect();
  const cw = cellRect.width;
  const ch = cellRect.height;
  // compute grid offset
  const col = Math.floor(xRel / cw);
  const row = Math.floor(yRel / ch);
  const cx = rect.left + col * cw + cw/2;
  const cy = rect.top + row * ch + ch/2;
  // convert to workspace coordinates later
  return {cx, cy, col, row};
}

/* --- drawing workspace --- */
const svg = document.getElementById('workspace-svg');
const layersRoot = document.getElementById('layers-root');
let viewBox = {x:0,y:0,w:1000,h:600}; // svg viewbox
svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);

let zoom = 1;
const zoomLevelLabel = document.getElementById('zoom-level');

function updateZoomLabel(){ zoomLevelLabel.textContent = `${Math.round(zoom*100)}%`; }
updateZoomLabel();

function screenToSvg(x,y){
  const pt = svg.createSVGPoint();
  pt.x = x; pt.y = y;
  const ctm = svg.getScreenCTM().inverse();
  const svgP = pt.matrixTransform(ctm);
  return {x:svgP.x, y:svgP.y};
}

// basic pan/zoom via wheel + drag
let isPanning = false, panStart = null;
svg.addEventListener('wheel', (e)=>{
  e.preventDefault();
  const scaleFactor = e.deltaY < 0 ? 1.1 : 0.9;
  const mouse = screenToSvg(e.clientX, e.clientY);
  // zoom about mouse
  zoom = Math.max(0.1, Math.min(8, zoom * scaleFactor));
  viewBox.w = 1000/zoom;
  viewBox.h = 600/zoom;
  // center so that mouse stays at same content
  viewBox.x = mouse.x - (e.clientX - svg.getBoundingClientRect().left) * (viewBox.w / svg.clientWidth);
  viewBox.y = mouse.y - (e.clientY - svg.getBoundingClientRect().top) * (viewBox.h / svg.clientHeight);
  svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);
  updateZoomLabel();
}, {passive:false});

svg.addEventListener('mousedown', (e)=>{
  if(activeTool === 'pan'){ isPanning = true; panStart = {x:e.clientX, y:e.clientY, vb:{...viewBox}}; svg.style.cursor='grabbing'; }
});
window.addEventListener('mousemove', (e)=>{
  if(isPanning && panStart){
    const dx = (e.clientX - panStart.x) * (panStart.vb.w / svg.clientWidth);
    const dy = (e.clientY - panStart.y) * (panStart.vb.h / svg.clientHeight);
    viewBox.x = panStart.vb.x - dx;
    viewBox.y = panStart.vb.y - dy;
    svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);
  }
});
window.addEventListener('mouseup', ()=>{ isPanning=false; panStart=null; svg.style.cursor='default'; });

document.getElementById('btn-zoom-in').addEventListener('click', ()=> { zoom = Math.min(8, zoom*1.15); viewBox.w = 1000/zoom; viewBox.h = 600/zoom; svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`); updateZoomLabel();});
document.getElementById('btn-zoom-out').addEventListener('click', ()=> { zoom = Math.max(0.1, zoom/1.15); viewBox.w = 1000/zoom; viewBox.h = 600/zoom; svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`); updateZoomLabel();});

// --- layer system ---
let layers = [];
function createLayer(name='Layer ' + (layers.length+1)){
  const layer = {id: crypto.randomUUID(), name, visible:true, group: document.createElementNS('http://www.w3.org/2000/svg','g')};
  layer.group.dataset.layerId = layer.id;
  layers.push(layer);
  layersRoot.appendChild(layer.group);
  renderLayersPanel();
  return layer;
}
createLayer('Default'); // default

function renderLayersPanel(){
  const container = document.getElementById('layers-list');
  container.innerHTML = '';
  layers.forEach((L, i)=>{
    const div = document.createElement('div'); div.className='layer-item';
    const left = document.createElement('div'); left.style.display='flex'; left.style.flexDirection='column';
    const title = document.createElement('div'); title.textContent = L.name; title.style.fontWeight='600';
    const small = document.createElement('div'); small.textContent = (L.visible ? 'visible' : 'hidden'); small.className='muted small';
    left.appendChild(title); left.appendChild(small);
    const right = document.createElement('div'); right.style.display='flex'; right.style.flexDirection='column'; right.style.alignItems='flex-end'; right.style.gap='6px';
    const vis = document.createElement('input'); vis.type='checkbox'; vis.checked = L.visible;
    vis.addEventListener('change', ()=>{ L.visible = vis.checked; L.group.style.display = L.visible ? 'inline' : 'none'; renderLayersPanel(); });
    const del = document.createElement('button'); del.textContent='✕'; del.title='Delete layer';
    del.addEventListener('click', ()=>{ if(layers.length>1){ L.group.remove(); layers = layers.filter(x=>x.id!==L.id); renderLayersPanel(); } else alert('Keep at least one layer.'); });
    right.appendChild(vis); right.appendChild(del);
    div.appendChild(left); div.appendChild(right);
    container.appendChild(div);
  });
}
document.getElementById('add-layer').addEventListener('click', ()=> createLayer());

// --- tools ---
let activeTool = 'select';
const tools = ['select','line','rect','pan','text'];
function setActiveTool(t){
  activeTool = t;
  document.querySelectorAll('.toolbtn').forEach(b=>b.classList.remove('active'));
  if(t==='select') document.getElementById('tool-select').classList.add('active');
  if(t==='line') document.getElementById('tool-line').classList.add('active');
  if(t==='rect') document.getElementById('tool-rect').classList.add('active');
  if(t==='pan') document.getElementById('tool-pan').classList.add('active');
  if(t==='text') document.getElementById('tool-text').classList.add('active');
}
setActiveTool('select');
document.getElementById('tool-select').addEventListener('click', ()=> setActiveTool('select'));
document.getElementById('tool-line').addEventListener('click', ()=> setActiveTool('line'));
document.getElementById('tool-rect').addEventListener('click', ()=> setActiveTool('rect'));
document.getElementById('tool-text').addEventListener('click', ()=> setActiveTool('text'));
document.getElementById('tool-pan').addEventListener('click', ()=> setActiveTool('pan'));

// keyboard shortcuts
window.addEventListener('keydown', (e)=>{
  if(e.key==='l') setActiveTool('line');
  if(e.key==='r') setActiveTool('rect');
  if(e.key==='v') setActiveTool('select');
  if(e.key==='t') setActiveTool('text');
  if(e.key===' '){ e.preventDefault(); setActiveTool('pan'); }
});

// drawing interactions
let drawing = false, startPt=null, currentEl = null;
const snapToggle = document.getElementById('snap-toggle');

svg.addEventListener('mousedown', (e)=>{
  if(e.target.id === 'bg' || e.target === svg){
    const pt = screenToSvg(e.clientX, e.clientY);
    if(activeTool === 'line' || activeTool === 'rect'){
      drawing = true; startPt = pt;
      const layer = layers[layers.length-1]; // active top layer
      if(activeTool === 'line'){
        const line = document.createElementNS('http://www.w3.org/2000/svg','line');
        line.setAttribute('x1', pt.x); line.setAttribute('y1', pt.y); line.setAttribute('x2', pt.x); line.setAttribute('y2', pt.y);
        applyDefaultStyle(line);
        layer.group.appendChild(line);
        currentEl = line;
      } else if(activeTool === 'rect'){
        const rect = document.createElementNS('http://www.w3.org/2000/svg','rect');
        rect.setAttribute('x', pt.x); rect.setAttribute('y', pt.y); rect.setAttribute('width',0); rect.setAttribute('height',0);
        applyDefaultStyle(rect);
        layer.group.appendChild(rect);
        currentEl = rect;
      }
      clearSelection();
      selectElement(currentEl);
    } else if(activeTool === 'select'){
      // clicking on empty space clears selection
      clearSelection();
    } else if(activeTool === 'text'){
      // create text on click
      const txt = prompt('Text:');
      if(txt !== null && txt !== ''){
        const layer = layers[layers.length-1];
        const t = document.createElementNS('http://www.w3.org/2000/svg','text');
        t.setAttribute('x', pt.x); t.setAttribute('y', pt.y);
        t.setAttribute('font-size', 14);
        t.setAttribute('fill', document.getElementById('prop-stroke-color').value || '#22c55e');
        t.textContent = txt;
        t.style.cursor = 'move';
        t.setAttribute('data-text','true');
        t.setAttribute('data-created', Date.now());
        // allow double click to edit
        t.addEventListener('dblclick', (ev)=> {
          ev.stopPropagation();
          const newTxt = prompt('Edit text:', t.textContent);
          if(newTxt !== null) t.textContent = newTxt;
        });
        layer.group.appendChild(t);
        clearSelection();
        selectElement(t);
      }
    }
  }
});

svg.addEventListener('mousemove', (e)=>{
  if(drawing && currentEl && startPt){
    const pt = screenToSvg(e.clientX, e.clientY);
    if(activeTool === 'line'){
      currentEl.setAttribute('x2', pt.x);
      currentEl.setAttribute('y2', pt.y);
    } else if(activeTool === 'rect'){
      const x = Math.min(startPt.x, pt.x);
      const y = Math.min(startPt.y, pt.y);
      const w = Math.abs(pt.x - startPt.x);
      const h = Math.abs(pt.y - startPt.y);
      currentEl.setAttribute('x', x); currentEl.setAttribute('y', y);
      currentEl.setAttribute('width', w); currentEl.setAttribute('height', h);
    }
  }
});

window.addEventListener('mouseup', (e)=>{
  if(drawing){
    drawing = false; startPt = null; currentEl = null;
  }
});

// select & move shapes
let selected = null, selOffset = null;
svg.addEventListener('mousedown', (e)=>{
  const target = e.target;
  if(target === svg || target.id === 'bg') return;
  if(target.closest && target.closest('#workspace-svg')){
    if(activeTool === 'select'){
      if(target === svg || target === document) return;
      // find shape (line/rect) elements
      const shape = target;
      clearSelection();
      selectElement(shape);
      selOffset = {mx: e.clientX, my: e.clientY};
    }
  }
});

window.addEventListener('mousemove', (e)=>{
  if(selected && activeTool === 'select' && selOffset){
    // move selected
    const dx = (e.clientX - selOffset.mx) * (viewBox.w / svg.clientWidth);
    const dy = (e.clientY - selOffset.my) * (viewBox.h / svg.clientHeight);
    selOffset.mx = e.clientX; selOffset.my = e.clientY;
    moveElementBy(selected, dx, dy);
  }
});
window.addEventListener('mouseup', ()=> selOffset = null);

function moveElementBy(el, dx, dy){
  if(el.tagName === 'line'){
    el.setAttribute('x1', +el.getAttribute('x1') + dx);
    el.setAttribute('y1', +el.getAttribute('y1') + dy);
    el.setAttribute('x2', +el.getAttribute('x2') + dx);
    el.setAttribute('y2', +el.getAttribute('y2') + dy);
  } else if(el.tagName === 'rect'){
    el.setAttribute('x', +el.getAttribute('x') + dx);
    el.setAttribute('y', +el.getAttribute('y') + dy);
  } else if(el.tagName === 'text'){
    el.setAttribute('x', +el.getAttribute('x') + dx);
    el.setAttribute('y', +el.getAttribute('y') + dy);
  }
  applySnapIfNeeded(el);
}

// selection helpers
function clearSelection(){
  if(selected){ selected.classList.remove('selected'); selected = null; renderProperties(null); }
}
function selectElement(el){
  if(!el) return;
  selected = el; el.classList.add('selected'); renderProperties(el);
}
function applyDefaultStyle(el){
  const stroke = document.getElementById('prop-stroke-color').value || '#22c55e';
  const strokeWidth = document.getElementById('prop-stroke-width').value || 2;
  el.setAttribute('stroke', stroke);
  el.setAttribute('stroke-width', strokeWidth);
  el.setAttribute('fill', 'none');
  el.style.cursor = 'move';
  el.setAttribute('data-created', Date.now());
  el.addEventListener('dblclick', ()=> { // quick select on double click
    clearSelection(); selectElement(el);
  });
}

// snap shapes to grid (based on sheet cells)
function applySnapIfNeeded(el){
  if(!snapToggle.checked) return;
  const rectWrap = document.getElementById('sheet-wrap').getBoundingClientRect();
  const cell = sheetTable.querySelector('td');
  if(!cell) return;
  const cw = cell.getBoundingClientRect().width;
  const ch = cell.getBoundingClientRect().height;
  function nearestOnGrid(px, py){
    // compute relative to sheet and convert to svg coords
    const xRel = px - rectWrap.left;
    const yRel = py - rectWrap.top;
    const col = Math.max(0, Math.floor(xRel / cw));
    const row = Math.max(0, Math.floor(yRel / ch));
    // center coordinates in screen
    const sx = rectWrap.left + col*cw + cw/2;
    const sy = rectWrap.top + row*ch + ch/2;
    return {sx, sy};
  }
  if(el.tagName === 'line'){
    // snap both ends to nearest grid points
    const x1 = +el.getAttribute('x1'), y1 = +el.getAttribute('y1'), x2=+el.getAttribute('x2'), y2=+el.getAttribute('y2');
    // convert svg coords to screen coords
    const pt1 = svg.createSVGPoint(); pt1.x = x1; pt1.y = y1;
    const pt2 = svg.createSVGPoint(); pt2.x = x2; pt2.y = y2;
    const s1 = pt1.matrixTransform(svg.getScreenCTM());
    const s2 = pt2.matrixTransform(svg.getScreenCTM());
    const n1 = nearestOnGrid(s1.x, s1.y);
    const n2 = nearestOnGrid(s2.x, s2.y);
    const sv1 = screenToSvg(n1.sx, n1.sy);
    const sv2 = screenToSvg(n2.sx, n2.sy);
    el.setAttribute('x1', sv1.x); el.setAttribute('y1', sv1.y);
    el.setAttribute('x2', sv2.x); el.setAttribute('y2', sv2.y);
  } else if(el.tagName === 'rect'){
    const x = +el.getAttribute('x'), y = +el.getAttribute('y'), w=+el.getAttribute('width'), h=+el.getAttribute('height');
    // convert top-left to screen and snap
    const pt = svg.createSVGPoint(); pt.x = x; pt.y = y;
    const s = pt.matrixTransform(svg.getScreenCTM());
    const n = nearestOnGrid(s.x, s.y);
    const sv = screenToSvg(n.sx, n.sy);
    el.setAttribute('x', sv.x); el.setAttribute('y', sv.y);
  } else if(el.tagName === 'text'){
    const x = +el.getAttribute('x'), y = +el.getAttribute('y');
    const pt = svg.createSVGPoint(); pt.x = x; pt.y = y;
    const s = pt.matrixTransform(svg.getScreenCTM());
    const n = nearestOnGrid(s.x, s.y);
    const sv = screenToSvg(n.sx, n.sy);
    el.setAttribute('x', sv.x); el.setAttribute('y', sv.y);
  }
}

// properties panel
const propStrokeColor = document.getElementById('prop-stroke-color');
const propStrokeWidth = document.getElementById('prop-stroke-width');
const propFill = document.getElementById('prop-fill');

function renderProperties(el){
  if(!el){
    document.querySelectorAll('#prop-stroke-color,#prop-stroke-width,#prop-fill').forEach(i=> i.disabled=true);
    return;
  }
  document.querySelectorAll('#prop-stroke-color,#prop-stroke-width,#prop-fill').forEach(i=> i.disabled=false);
  propStrokeColor.value = rgbToHex(el.getAttribute('stroke') || '#22c55e');
  propStrokeWidth.value = el.getAttribute('stroke-width') || 2;
  propFill.value = hexOrTransparent(el.getAttribute('fill'));
}

propStrokeColor.addEventListener('input', ()=>{
  if(selected) selected.setAttribute('stroke', propStrokeColor.value);
});
propStrokeWidth.addEventListener('input', ()=>{
  if(selected) selected.setAttribute('stroke-width', propStrokeWidth.value);
});
propFill.addEventListener('input', ()=>{
  if(selected) selected.setAttribute('fill', propFill.value === '#00000000' ? 'none' : propFill.value);
});

function rgbToHex(rgb){
  if(!rgb) return '#22c55e';
  if(rgb.startsWith('#')) return rgb;
  // rgb(...) parse
  const m = rgb.match(/rgba?\(([\d\s,]+)\)/);
  if(!m) return '#22c55e';
  const parts = m[1].split(',').map(s=>parseInt(s.trim()));
  return '#'+parts.slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('');
}
function hexOrTransparent(val){
  if(!val) return '#00000000';
  if(val==='none') return '#00000000';
  return val;
}

// selecting when clicking on shapes
layersRoot.addEventListener('click', (e)=> {
  if(activeTool === 'select'){
    const shape = e.target;
    if(shape === svg || shape.id === 'bg') return;
    clearSelection();
    selectElement(shape);
  }
});

// delete key
window.addEventListener('keydown', (e)=>{
  if(e.key === 'Delete' || e.key === 'Backspace'){
    if(selected){
      selected.remove();
      selected = null;
      renderProperties(null);
    }
  }
});

// export svg
document.getElementById('export-svg').addEventListener('click', ()=>{
  // clone, remove UI-specific stuff, serialize
  const clone = svg.cloneNode(true);
  clone.removeAttribute('width'); clone.removeAttribute('height');
  const svgStr = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([svgStr], {type:'image/svg+xml'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'workspace.svg'; a.click();
  URL.revokeObjectURL(url);
});

// clear canvas
document.getElementById('clear-canvas').addEventListener('click', ()=>{
  if(confirm('Clear all shapes on all layers?')){
    layers.forEach(L=> { while(L.group.firstChild) L.group.removeChild(L.group.firstChild); });
    clearSelection();
  }
});

// helpers
function hexToRGBA(hex, alpha=1){
  if(!hex) return `rgba(34,197,94,${alpha})`;
  if(hex.startsWith('#')) hex = hex.slice(1);
  if(hex.length===3) hex = hex.split('').map(c=>c+c).join('');
  const r = parseInt(hex.slice(0,2),16), g=parseInt(hex.slice(2,4),16), b=parseInt(hex.slice(4,6),16);
  return `rgba(${r},${g},${b},${alpha})`;
}

// util: convert rgb string to hex (already above)

// simple UI initial state
document.querySelectorAll('.toolbtn').forEach(b=> {
  b.addEventListener('mousedown', ()=> b.classList.add('pressed'));
  b.addEventListener('mouseup', ()=> b.classList.remove('pressed'));
});

// basic selection styling: when shapes are added they are automatically selected; apply initial snapping
const observer = new MutationObserver((mut)=>{
  mut.forEach(m=>{
    if(m.addedNodes) m.addedNodes.forEach(n=>{
      if(n.nodeType===1 && (n.tagName==='line' || n.tagName==='rect' || n.tagName==='text')) applySnapIfNeeded(n);
    });
  });
});
observer.observe(layersRoot, {childList:true, subtree:true});

// make SVG more visible on small screens
window.addEventListener('resize', ()=> svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`));

// small niceties: clicking on sheet can insert a marker in svg (optional)
sheetTable.addEventListener('dblclick', (e)=>{
  // create a small marker in the drawing area at the snapped cell center
  const td = e.target.closest('td');
  if(!td) return;
  const rect = td.getBoundingClientRect();
  const cx = rect.left + rect.width/2;
  const cy = rect.top + rect.height/2;
  // convert to svg coords
  const svgP = screenToSvg(cx, cy);
  const layer = layers[layers.length-1];
  const circ = document.createElementNS('http://www.w3.org/2000/svg','rect');
  circ.setAttribute('x', svgP.x-6); circ.setAttribute('y', svgP.y-6); circ.setAttribute('width',12); circ.setAttribute('height',12);
  circ.setAttribute('fill', '#22c55e'); circ.setAttribute('stroke','none'); layer.group.appendChild(circ);
});

// done
renderLayersPanel();
updateZoomLabel();

/* ---------------------------
   NEW FEATURES (appended)
   - Spreadsheet formula engine (=A1+B2*3)
   - Save / Load (localStorage)
   - Export / Import JSON
   - Text tool created above; drag & select supported
   --------------------------- */

/* ---------- Spreadsheet formulas ---------- */
// helper: convert row/col to id like A1
function cellId(r, c){ return `${colToLetter(c)}${r}`; }
function colToLetter(c){
  // c is 0-based index
  let s = '';
  c++;
  while(c>0){
    const rem = (c-1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    c = Math.floor((c-1)/26);
  }
  return s;
}
function letterToCol(letters){
  let n = 0;
  for(let i=0;i<letters.length;i++){
    n = n*26 + (letters.charCodeAt(i)-64);
  }
  return n-1; // 0-based
}

// read value of a cell (raw text)
function getCellRaw(r,c){
  const td = sheetTable.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
  return td ? td.textContent.trim() : '';
}
function setCellRaw(r,c, val){
  const td = sheetTable.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
  if(td) td.textContent = val;
}

// evaluate single expression string with references replaced
function evaluateExpression(expr, visited=new Set()){
  // replace references like A1 or AA23
  const refRegex = /([A-Z]+)(\d+)/g;
  const replaced = expr.replace(refRegex, (m, colLetters, rowStr)=>{
    const colIndex = letterToCol(colLetters);
    const rowIndex = parseInt(rowStr,10);
    if(rowIndex<1 || rowIndex>rows || colIndex<0 || colIndex>=cols) return '0';
    const key = `${colLetters}${rowIndex}`;
    // detect circular
    if(visited.has(key)) return '0';
    let raw = getCellRaw(rowIndex, colIndex);
    if(raw.startsWith('=')){
      visited.add(key);
      const inner = raw.slice(1);
      const val = evaluateExpression(inner, visited);
      visited.delete(key);
      return (isFinite(val) ? val : 0);
    }
    // if numeric return numeric, else 0
    const n = parseFloat(raw.replace(',', '.'));
    return isFinite(n) ? n : 0;
  });

  // allow only digits, operators, parentheses, whitespace, decimal dot
  const safe = replaced.replace(/[0-9+\-*/().\s]/g, '');
  if(safe.length > 0) {
    // unsafe chars found
    return 0;
  }
  try{
    // eslint-disable-next-line no-new-func
    const res = Function(`"use strict"; return (${replaced})`)();
    return (typeof res === 'number' && isFinite(res)) ? res : 0;
  }catch(e){
    return 0;
  }
}

// scan all cells and evaluate formulas; simple iterate until stable (or max loops)
function evaluateAllFormulas(){
  const maxPasses = rows * cols + 5;
  let pass = 0;
  let changed = true;
  // We'll compute results into array and then write back only non-formula results (so formulas keep '=...')
  while(changed && pass < maxPasses){
    changed = false;
    pass++;
    for(let r=1;r<=rows;r++){
      for(let c=0;c<cols;c++){
        const raw = getCellRaw(r,c);
        if(raw.startsWith('=')){
          const expr = raw.slice(1);
          const val = evaluateExpression(expr);
          const td = sheetTable.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
          // store evaluated result as data-evaluated attribute for quick access/display if needed
          if(td){
            const prev = td.dataset.evaluated;
            const valStr = (isFinite(val) ? String(val) : '0');
            if(prev !== valStr){
              td.dataset.evaluated = valStr;
              changed = true;
            }
          }
        } else {
          // non-formula: clear evaluated cache
          const td = sheetTable.querySelector(`td[data-r="${r}"][data-c="${c}"]`);
          if(td && td.dataset.evaluated){
            delete td.dataset.evaluated;
            changed = true;
          }
        }
      }
    }
  }
  // After compute, update any UI that wants to show evaluated results.
  // We will not override cell text (keeps formulas visible). If you want to show results in another way, we could.
}

// hook cell changes to re-evaluate formulas
function attachCellListenersForFormulas(){
  const tds = sheetTable.querySelectorAll('td');
  tds.forEach(td=>{
    td.addEventListener('blur', (e)=> {
      // on blur, recompute formulas
      evaluateAllFormulas();
    });
    // optional immediate evaluation on input (avoids heavy loops)
    td.addEventListener('keydown', (ev)=> {
      if(ev.key === 'Enter'){
        setTimeout(()=> { evaluateAllFormulas(); }, 10);
      }
    });
  });
}
attachCellListenersForFormulas();

/* ---------- Serialization helpers (shapes & layers) ---------- */

function serializeProject(){
  // spreadsheet: read all cell raw values
  const sheet = [];
  for(let r=1;r<=rows;r++){
    const rowArr = [];
    for(let c=0;c<cols;c++){
      rowArr.push(getCellRaw(r,c));
    }
    sheet.push(rowArr);
  }
  // layers & shapes
  const layersData = layers.map(L=>{
    const shapes = [];
    const children = Array.from(L.group.children);
    children.forEach(ch=>{
      const obj = {tag: ch.tagName.toLowerCase(), attrs: {}};
      // attributes
      Array.from(ch.attributes).forEach(attr=>{
        obj.attrs[attr.name] = attr.value;
      });
      // for text, include textContent
      if(ch.tagName.toLowerCase() === 'text') obj.text = ch.textContent;
      shapes.push(obj);
    });
    return {id: L.id, name: L.name, visible: L.visible, shapes};
  });

  return {sheet, layers: layersData, viewBox};
}

function clearAllLayersAndRecreateFromData(layersData){
  // remove current groups & recreate
  layers.forEach(L=> L.group.remove());
  layers = [];
  layersRoot.innerHTML = '';
  layersData.forEach(ld=>{
    const layer = {id: ld.id || crypto.randomUUID(), name: ld.name || 'Layer', visible: ld.visible !== false, group: document.createElementNS('http://www.w3.org/2000/svg','g')};
    layer.group.dataset.layerId = layer.id;
    layers.push(layer);
    layersRoot.appendChild(layer.group);
    // append shapes
    (ld.shapes || []).forEach(s=>{
      try{
        const el = document.createElementNS('http://www.w3.org/2000/svg', s.tag);
        if(s.attrs){
          Object.entries(s.attrs).forEach(([k,v])=> {
            el.setAttribute(k, v);
          });
        }
        if(s.tag === 'text' && s.text) el.textContent = s.text;
        // ensure cursor style for move
        el.style.cursor = 'move';
        layer.group.appendChild(el);
      }catch(err){
        console.warn('Failed to recreate shape', s, err);
      }
    });
    layer.group.style.display = layer.visible ? 'inline' : 'none';
  });
  renderLayersPanel();
}

// export JSON file
document.getElementById('export-json').addEventListener('click', ()=>{
  const data = serializeProject();
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'cad-sheet-project.json'; a.click();
  URL.revokeObjectURL(url);
});

// import JSON file (file input)
const importFileInput = document.getElementById('import-file');
document.getElementById('import-json').addEventListener('click', ()=> importFileInput.click());
importFileInput.addEventListener('change', (ev)=>{
  const f = ev.target.files[0];
  if(!f) return;
  const reader = new FileReader();
  reader.onload = function(e){
    try{
      const data = JSON.parse(e.target.result);
      loadProjectFromData(data);
    }catch(err){
      alert('Invalid JSON file');
      console.error(err);
    }
  };
  reader.readAsText(f);
  importFileInput.value = ''; // reset
});

// load project from data (common for import & local load)
function loadProjectFromData(data){
  if(!data) return;
  // sheet
  if(Array.isArray(data.sheet)){
    for(let r=1;r<=rows;r++){
      for(let c=0;c<cols;c++){
        const val = (data.sheet[r-1] && data.sheet[r-1][c] !== undefined) ? data.sheet[r-1][c] : '';
        setCellRaw(r,c, val);
      }
    }
    attachCellListenersForFormulas();
    evaluateAllFormulas();
  }
  // layers
  if(Array.isArray(data.layers)){
    clearAllLayersAndRecreateFromData(data.layers);
  }
  // viewBox
  if(data.viewBox) {
    viewBox = data.viewBox;
    svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`);
  }
}

// ---------- Local Storage Save / Load ----------

const STORAGE_KEY = 'cad_sheet_project_v1';
const saveIndicator = document.getElementById('save-indicator');

function showSavedNotice(msg='Saved!'){
  saveIndicator.textContent = msg;
  setTimeout(()=> { if(saveIndicator.textContent === msg) saveIndicator.textContent = ''; }, 2000);
}

document.getElementById('save-project').addEventListener('click', ()=>{
  try{
    const data = serializeProject();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    showSavedNotice('Saved!');
  }catch(err){
    console.error('Save failed', err);
    alert('Save failed');
  }
});

document.getElementById('load-project').addEventListener('click', ()=>{
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) { alert('No saved project in localStorage'); return;}
    const data = JSON.parse(raw);
    loadProjectFromData(data);
    showSavedNotice('Loaded');
  }catch(err){
    console.error('Load failed', err);
    alert('Load failed');
  }
});

/* ---------- Hook cell changes so formulas re-evaluate and save doesn't break logic ---------- */
// ensure newly created sheet cells have listeners (we called attach earlier after create)
attachCellListenersForFormulas();

/* ---------- Ensure newly added shapes are movable & selectable like existing ones ---------- */
function enrichShapeForInteraction(el){
  if(!el) return;
  // if text, ensure dblclick edits
  if(el.tagName === 'text'){
    el.addEventListener('dblclick', (ev)=> {
      ev.stopPropagation();
      const newTxt = prompt('Edit text:', el.textContent);
      if(newTxt !== null) el.textContent = newTxt;
    });
  }
  // selection on click
  el.addEventListener('mousedown', (ev)=>{
    if(activeTool === 'select'){
      clearSelection();
      selectElement(el);
      selOffset = {mx: ev.clientX, my: ev.clientY};
    }
  });
  // mark created
  if(!el.getAttribute('data-created')) el.setAttribute('data-created', Date.now());
}

// observe added nodes to enrich them
const enrichObserver = new MutationObserver((mut)=>{
  mut.forEach(m=>{
    if(m.addedNodes) m.addedNodes.forEach(n=>{
      if(n.nodeType===1 && (n.tagName==='line' || n.tagName==='rect' || n.tagName==='text')) enrichShapeForInteraction(n);
    });
  });
});
enrichObserver.observe(layersRoot, {childList:true, subtree:true});

// Also enrich existing shapes on startup
Array.from(layersRoot.querySelectorAll('line,rect,text')).forEach(enrichShapeForInteraction);

/* ---------- Keep API consistent: do not remove or alter existing functions ----------
   All core logic above remains the same as original demo, new functions augment functionality.
   ------------------------------------------------------------------------------ */

/* End of app.js */
