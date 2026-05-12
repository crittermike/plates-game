// Plate Hunt — license plate game tracker
// State data: window.STATES = [{name, abbr, d, cx, cy, dot?}]

const RARE = new Set(['HI','AK','PR','RI','DE','VT','ND','SD','WY','MT','ME','NH','DC','NM','ID']);
const KIDS = ['Mike','Nancy','Charlie','Henry','William','Thomas'];

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const LS_KEY = 'platehunt.v1';
function loadDB(){
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || null; } catch { return null; }
}
function saveDB(db){ localStorage.setItem(LS_KEY, JSON.stringify(db)); }

let db = loadDB();
if (!db) {
  db = {
    activeTripId: null,
    trips: {} // id -> {id, name, created, spots: { ABBR: {at, who, note} } }
  };
  const id = mkTrip('Default trip');
  db.activeTripId = id;
  saveDB(db);
}

function uid(){ return Math.random().toString(36).slice(2,9); }
function mkTrip(name){
  const id = uid();
  db.trips[id] = { id, name, created: Date.now(), spots: {} };
  return id;
}
function activeTrip(){ return db.trips[db.activeTripId]; }

// Render the SVG map
function renderMap(){
  const host = $('#mapHost');
  const states = window.STATES;
  // viewBox sized for our projection
  let svg = `<svg class="map" viewBox="0 0 900 620" preserveAspectRatio="xMidYMid meet" role="img" aria-label="US states map">
    <defs>
      <linearGradient id="spotGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#facc15"/>
        <stop offset="100%" stop-color="#22c55e"/>
      </linearGradient>
      <linearGradient id="rareGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#a855f7"/>
        <stop offset="100%" stop-color="#22d3ee"/>
      </linearGradient>
    </defs>`;
  for (const s of states){
    const isRare = RARE.has(s.abbr) ? ' rare' : '';
    if (s.dot || s.abbr === 'DC') {
      // small dot
      svg += `<circle class="dot${isRare}" data-abbr="${s.abbr}" cx="${s.cx}" cy="${s.cy}" r="5"/>`;
    } else {
      svg += `<path class="${''}${isRare}" data-abbr="${s.abbr}" d="${s.d}"/>`;
    }
  }
  // labels: only for larger states with d
  for (const s of states){
    if (!s.d) continue;
    // skip tiny states label, draw abbr at centroid
    svg += `<text class="lbl" data-lbl="${s.abbr}" x="${s.cx}" y="${s.cy+3}">${s.abbr}</text>`;
  }
  svg += `</svg>`;
  host.innerHTML = svg;
  // attach listeners
  host.querySelectorAll('[data-abbr]').forEach(el => {
    el.addEventListener('click', () => openSpotModal(el.dataset.abbr));
  });
}

// Update visual state for spotted plates
function refreshMap(){
  const trip = activeTrip();
  $$('#mapHost [data-abbr]').forEach(el => {
    const a = el.dataset.abbr;
    if (trip.spots[a]) el.classList.add('spotted'); else el.classList.remove('spotted');
  });
  $$('#mapHost [data-lbl]').forEach(el => {
    if (trip.spots[el.dataset.lbl]) el.classList.add('spotted'); else el.classList.remove('spotted');
  });
}

// Stats / sidebar
function refreshStats(){
  const trip = activeTrip();
  const spotted = Object.entries(trip.spots);
  const n = spotted.length;
  const rare = spotted.filter(([a]) => RARE.has(a)).length;
  const todayStart = new Date(); todayStart.setHours(0,0,0,0);
  const today = spotted.filter(([_,s]) => s.at >= +todayStart).length;
  $('#sCount').textContent = n;
  $('#sRare').textContent = rare;
  $('#sToday').textContent = today;
  $('#countNum').textContent = n;
  $('#bar').style.width = (n / 51 * 100).toFixed(1) + '%';
  // recent
  const recent = spotted.sort((a,b)=>b[1].at - a[1].at).slice(0, 30);
  const byAbbr = Object.fromEntries(window.STATES.map(s=>[s.abbr,s]));
  if (recent.length === 0) {
    $('#recent').innerHTML = '<div style="color:var(--muted);font-size:13px;padding:10px">No plates yet. Tap a state on the map when you spot one!</div>';
  } else {
    $('#recent').innerHTML = recent.map(([a,s]) => {
      const st = byAbbr[a];
      const cls = RARE.has(a) ? ' rare' : '';
      return `<div class="recent-item${cls}">
        <div class="abbr">${a}</div>
        <div class="nm">${st ? st.name : a}${s.who?` <span style="color:var(--muted);font-size:11px">· ${s.who}</span>`:''}${s.note?`<div style="color:var(--muted);font-size:11px">${escapeHtml(s.note)}</div>`:''}</div>
        <div class="when">${relTime(s.at)}</div>
      </div>`;
    }).join('');
  }
  // rare list
  const allRares = window.STATES.filter(s => RARE.has(s.abbr)).sort((a,b)=>a.abbr.localeCompare(b.abbr));
  $('#rares').innerHTML = allRares.map(s => {
    const cls = trip.spots[s.abbr] ? ' spotted' : '';
    return `<span class="tag${cls}" data-rare="${s.abbr}" title="${s.name}">${s.abbr}</span>`;
  }).join('');
  $$('#rares .tag').forEach(t => t.addEventListener('click', ()=> openSpotModal(t.dataset.rare)));
  // trip name in header
  $('#tripName').textContent = '— ' + trip.name;
}

function refreshTripSel(){
  const sel = $('#tripSel');
  const list = Object.values(db.trips).sort((a,b)=>b.created - a.created);
  sel.innerHTML = list.map(t => `<option value="${t.id}" ${t.id===db.activeTripId?'selected':''}>${escapeHtml(t.name)}</option>`).join('');
}

// Spot modal
let modalAbbr = null;
function openSpotModal(abbr){
  modalAbbr = abbr;
  const trip = activeTrip();
  const st = window.STATES.find(s => s.abbr === abbr);
  $('#spotName').textContent = st.name + ' (' + abbr + ')';
  const existing = trip.spots[abbr];
  $('#spotSub').textContent = existing ? `Spotted ${relTime(existing.at)}${existing.who?' by ' + existing.who:''}` : (RARE.has(abbr) ? '🦄 Rare plate — nice find!' : 'Mark this plate as spotted');
  $('#spotNote').value = existing?.note || '';
  // who pills
  const pre = existing?.who || '';
  $('#whoPills').innerHTML = KIDS.map(k => `<span class="who${k===pre?' on':''}" data-who="${k}">${k}</span>`).join('');
  $$('#whoPills .who').forEach(el => el.addEventListener('click', () => {
    $$('#whoPills .who').forEach(x => x.classList.toggle('on', x === el && !el.classList.contains('on') ? true : (x === el ? false : false)));
    // simple toggle: only the clicked is on
    const wasOn = el.classList.contains('on');
    $$('#whoPills .who').forEach(x => x.classList.remove('on'));
    if (!wasOn) el.classList.add('on');
  }));
  $('#spotRemove').style.display = existing ? 'inline-block' : 'none';
  $('#spotSave').textContent = existing ? 'Update' : 'Mark spotted';
  $('#spotModal').classList.add('show');
}
function closeSpotModal(){ $('#spotModal').classList.remove('show'); modalAbbr = null; }

$('#spotCancel').onclick = closeSpotModal;
$('#spotModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeSpotModal(); });
$('#spotSave').onclick = () => {
  if (!modalAbbr) return;
  const trip = activeTrip();
  const wasNew = !trip.spots[modalAbbr];
  const who = ([...$$('#whoPills .who.on')][0]?.dataset.who) || '';
  const note = $('#spotNote').value.trim();
  trip.spots[modalAbbr] = { at: Date.now(), who, note };
  saveDB(db);
  refreshMap(); refreshStats();
  closeSpotModal();
  if (wasNew) toast(RARE.has(modalAbbr) ? `🦄 RARE! ${modalAbbr} spotted!` : `+1 ${modalAbbr} spotted`, RARE.has(modalAbbr));
};
$('#spotRemove').onclick = () => {
  if (!modalAbbr) return;
  const trip = activeTrip();
  delete trip.spots[modalAbbr];
  saveDB(db);
  refreshMap(); refreshStats();
  closeSpotModal();
  toast(`${modalAbbr} removed`);
};

// Trip modal
$('#newTrip').onclick = () => { $('#tripInput').value=''; $('#tripModal').classList.add('show'); setTimeout(()=>$('#tripInput').focus(),50); };
$('#tripCancel').onclick = () => $('#tripModal').classList.remove('show');
$('#tripModal').addEventListener('click', e => { if (e.target === e.currentTarget) $('#tripModal').classList.remove('show'); });
$('#tripCreate').onclick = () => {
  const name = $('#tripInput').value.trim() || 'Trip ' + new Date().toLocaleDateString();
  const id = mkTrip(name); db.activeTripId = id; saveDB(db);
  refreshTripSel(); refreshMap(); refreshStats();
  $('#tripModal').classList.remove('show');
  toast(`Started trip: ${name}`);
};
$('#tripSel').onchange = e => { db.activeTripId = e.target.value; saveDB(db); refreshMap(); refreshStats(); };

$('#resetBtn').onclick = () => {
  if (!confirm('Reset all spots for this trip? This cannot be undone.')) return;
  activeTrip().spots = {};
  saveDB(db); refreshMap(); refreshStats();
  toast('Trip reset');
};

$('#shareBtn').onclick = async () => {
  const trip = activeTrip();
  const n = Object.keys(trip.spots).length;
  const list = Object.keys(trip.spots).sort().join(' ');
  const msg = `🚗 Plate Hunt — ${trip.name}\n${n}/51 states spotted${n?'\n'+list:''}`;
  if (navigator.share) {
    try { await navigator.share({title:'Plate Hunt', text: msg}); return; } catch {}
  }
  try { await navigator.clipboard.writeText(msg); toast('Copied to clipboard'); }
  catch { alert(msg); }
};

// Helpers
function escapeHtml(s){ return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function relTime(ts){
  const d = (Date.now() - ts)/1000;
  if (d < 60) return 'just now';
  if (d < 3600) return Math.floor(d/60) + 'm ago';
  if (d < 86400) return Math.floor(d/3600) + 'h ago';
  if (d < 86400*7) return Math.floor(d/86400) + 'd ago';
  return new Date(ts).toLocaleDateString();
}
let toastTimer;
function toast(msg, rare=false){
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('rare', !!rare);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

// Init
renderMap();
refreshTripSel();
refreshMap();
refreshStats();
