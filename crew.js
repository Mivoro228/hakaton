import { crewStart, crewState, crewCurrent, crewComplete, crewAllDone, crewReset, trackUrl, releaseUrl } from './session.js';
import { openSheet, closeSheet, toast, vib, esc, lightbox } from './ui.js';
import { compress } from './reports.js';

const ROUTE_LEN = 10;
let map, proj, onChange, picking = false;

export function initCrew(deps) { map = deps.map; proj = deps.proj; onChange = deps.onChange; }
export function isPickingStart() { return picking; }
export function cancelPicking() { picking = false; }

function labelOf(p) {
  const b = map.BYID[p.bid];
  if (!b) return 'Крыша · OSM ' + p.bid;
  return b[11] || b[10] || ('Здание OSM ' + p.bid);
}
function candidates() {
  const done = crewAllDone();
  return (map.geo.points.roof || []).filter(p => !done.has(p.id)).map(p => ({ ...p, label: labelOf(p) }));
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

export function buildRoute(start) {
  const pool = candidates().filter(p => p.id !== start.id);
  const route = [start];
  let cur = start;
  while (route.length < ROUTE_LEN && pool.length) {
    let bi = 0, bd = Infinity;
    pool.forEach((p, i) => { const d = dist(cur, p); if (d < bd) { bd = d; bi = i; } });
    cur = pool.splice(bi, 1)[0];
    route.push(cur);
  }
  return route;
}

async function routeGeometry(route) {
  const coords = route.map(p => { const ll = proj.mercToLL(p.x, p.y); return `${ll.lon.toFixed(6)},${ll.lat.toFixed(6)}`; }).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error('routing');
    const j = await r.json();
    const rt = (j.routes || [])[0];
    if (!rt) throw new Error('no route');
    const pts = rt.geometry.coordinates.map(([lon, lat]) => { const m = proj.llToMerc(lat, lon); return [m.x, m.y]; });
    return { pts, distance_km: +(rt.distance / 1000).toFixed(1), duration_min: Math.round(rt.duration / 60), mode: 'road' };
  } catch {
    return { pts: route.map(p => [p.x, p.y]), distance_km: null, duration_min: null, mode: 'straight' };
  } finally { clearTimeout(t); }
}

async function startRoute(start) {
  const route = buildRoute(start);
  toast('Строим маршрут…');
  const geo = await routeGeometry(route);
  const c = crewStart(route, geo);
  map.setRouteGeometry(geo.pts);
  map.setCrew(c, crewAllDone());
  map.flyToLL(proj.mercToLL(start.x, start.y).lat, proj.mercToLL(start.x, start.y).lon, 1400);
  onChange?.();
  openCrewStep();
}

export function openCrewPanel() {
  const c = crewState();
  if (c && !c.finished) { openCrewStep(); return; }
  const center = { x: map.vb.x + map.vb.w / 2, y: map.vb.y + map.vb.w * map.asp() / 2 };
  const list = candidates().sort((a, b) => dist(a, center) - dist(b, center));
  openSheet(`<div class="sh-title">🪏 Режим коммунальных служб</div>
    <div class="sh-sub">Маршрут из ${ROUTE_LEN} красных точек · фото на каждой точке</div>
    <div class="note">Выберите начальную точку — маршрут построится по дорогам через ближайшие ${ROUTE_LEN} точек. После отправки отчёта точка станет зелёной.</div>
    <input id="crewSearch" class="crew-search" type="search" placeholder="Поиск по адресу начальной точки…">
    <button class="rp-add" id="crewPick" style="width:100%;justify-content:center;margin-top:8px">📍 Указать начальную точку на карте</button>
    <div class="sh-title" style="font-size:15px;margin-top:14px">Ближайшие точки</div>
    <div class="rp-list" id="crewList"></div>
    ${c && c.finished ? `<button class="rp-submit" id="crewAgain" style="background:#16a34a">Начать новый маршрут</button>` : ''}
    <div class="note">Отчёты и фото хранятся только в этой сессии на устройстве и не отправляются на сервер.</div>`, null);
  const root = document.getElementById('sheetbody');
  const render = (q) => {
    const f = (q || '').trim().toLowerCase();
    const items = (f ? list.filter(p => p.label.toLowerCase().includes(f)) : list).slice(0, 12);
    root.querySelector('#crewList').innerHTML = items.length
      ? items.map((p, i) => `<button class="row" data-id="${esc(p.id)}"><span class="sw" style="background:#d92626"></span>${esc(p.label)}<span style="margin-left:auto;color:#6b7a90;font-size:11px">${Math.round(dist(p, center))} м</span></button>`).join('')
      : '<div class="note">Ничего не найдено.</div>';
    root.querySelectorAll('#crewList .row').forEach(b => b.onclick = () => {
      const p = list.find(x => x.id === b.dataset.id);
      if (p) { closeSheet(); startRoute(p); }
    });
  };
  render('');
  root.querySelector('#crewSearch').oninput = e => render(e.target.value);
  root.querySelector('#crewPick').onclick = () => { picking = true; closeSheet(); onChange?.('pick'); toast('Нажмите на карту рядом с начальной точкой'); };
  const again = root.querySelector('#crewAgain');
  if (again) again.onclick = () => { crewReset(); map.setCrew(null, new Set()); onChange?.(); openCrewPanel(); };
}

export function handlePlace(lat, lon) {
  picking = false;
  const m = proj.llToMerc(lat, lon);
  const near = map.nearestRoofPoint(m.x, m.y);
  if (!near) { toast('Рядом нет красных точек'); return; }
  const done = crewAllDone();
  if (done.has(near.id)) { toast('Эта точка уже обработана'); return; }
  startRoute({ ...near, label: labelOf(near) });
}

export function openCrewStep() {
  const c = crewState();
  const p = crewCurrent();
  if (!c || !p) { openCrewSummary(); return; }
  const n = c.idx + 1, total = c.route.length;
  const meta = c.meta || {};
  const routeInfo = meta.mode === 'road' ? `Маршрут по дорогам: ${meta.distance_km} км · ~${meta.duration_min} мин` : 'Порядок объезда по прямой (дорожный сервис недоступен)';
  let photos = [];
  openSheet(`<div class="sh-title">Точка ${n} из ${total}</div>
    <div class="sh-sub">${esc(p.label)}</div>
    <div class="crew-progress"><i style="width:${Math.round((c.idx / total) * 100)}%"></i></div>
    <div class="note">${esc(routeInfo)}</div>
    <div class="rp-form">
      <label class="rp-add" style="width:100%;justify-content:center;margin-top:10px">📷 Сделать фото<input id="crewPhoto" type="file" accept="image/*" capture="environment" hidden></label>
      <div class="rp-photos" id="crewTh"></div>
      <textarea id="crewComment" placeholder="Что сделано: очистка, посыпка, уборка наледи…"></textarea>
      <button class="rp-submit" id="crewSend" style="background:#16a34a">${n === total ? 'Отправить и завершить маршрут' : 'Отправить и перейти к следующей'}</button>
      <button class="rp-add" id="crewFly" style="width:100%;justify-content:center;margin-top:8px">📍 Показать точку на карте</button>
      <div class="note">Фото обязательно. Отчёт сохраняется в этой сессии на устройстве, на сервер не отправляется.</div>
    </div>`, null);
  const root = document.getElementById('sheetbody');
  const th = root.querySelector('#crewTh');
  const renderTh = () => {
    th.innerHTML = photos.map((p, i) => `<div class="th"><img src="${p}"><button type="button" data-i="${i}">✕</button></div>`).join('');
    th.querySelectorAll('button').forEach(b => b.onclick = () => { releaseUrl(photos[+b.dataset.i]); photos.splice(+b.dataset.i, 1); renderTh(); });
    th.querySelectorAll('img').forEach(im => im.onclick = () => lightbox(im.src));
  };
  root.querySelector('#crewPhoto').onchange = async e => {
    for (const f of [...e.target.files].slice(0, 2 - photos.length)) {
      const blob = await compress(f);
      if (blob) photos.push(trackUrl(URL.createObjectURL(blob)));
    }
    renderTh();
  };
  root.querySelector('#crewFly').onclick = () => { const ll = proj.mercToLL(p.x, p.y); closeSheet(); map.flyToLL(ll.lat, ll.lon, 700); setTimeout(openCrewStep, 500); };
  root.querySelector('#crewSend').onclick = () => {
    if (!photos.length) { toast('Сначала сделайте фото точки'); vib(20); return; }
    crewComplete(p.id, photos, root.querySelector('#crewComment').value.trim());
    map.setCrew(crewState(), crewAllDone());
    onChange?.();
    vib(12);
    const nx = crewCurrent();
    if (nx) {
      toast(`Точка ${n} обработана ✓`);
      const ll = proj.mercToLL(nx.x, nx.y);
      map.flyToLL(ll.lat, ll.lon, 900);
      openCrewStep();
    } else {
      toast('Маршрут завершён ✓');
      openCrewSummary();
    }
  };
}

export function openCrewSummary() {
  const c = crewState();
  if (!c) { openCrewPanel(); return; }
  const entries = Object.entries(c.done);
  const photos = entries.reduce((s, [, d]) => s + (d.photos || []).length, 0);
  const mins = c.finished_at ? Math.max(1, Math.round((new Date(c.finished_at) - new Date(c.started_at)) / 60000)) : null;
  openSheet(`<div class="sh-title">Маршрут завершён ✓</div>
    <div class="sh-sub">${entries.length} точек обработано · ${photos} фото${mins ? ' · ' + mins + ' мин' : ''}</div>
    <div class="note" style="background:#eef7ee;color:#14532d">Все точки маршрута перекрашены в зелёный. Отчёты хранятся только в этой сессии.</div>
    <div class="rp-list">${c.route.map((p, i) => {
      const d = c.done[p.id];
      return `<div class="crew-done"><span class="num">${i + 1}</span><div><b>${esc(p.label)}</b>${d && d.comment ? `<div class="cm">${esc(d.comment)}</div>` : ''}<div class="ph">${(d && d.photos || []).map(u => `<img src="${u}">`).join('')}</div></div></div>`;
    }).join('')}</div>
    <button class="rp-submit" id="crewNew" style="background:#16a34a">Построить новый маршрут</button>
    <button class="rp-add" id="crewClose" style="width:100%;justify-content:center;margin-top:8px">Закрыть</button>`, null);
  const root = document.getElementById('sheetbody');
  root.querySelectorAll('.crew-done img').forEach(im => im.onclick = () => lightbox(im.src));
  root.querySelector('#crewNew').onclick = () => { crewReset(); map.setCrew(null, crewAllDone()); onChange?.(); openCrewPanel(); };
  root.querySelector('#crewClose').onclick = () => closeSheet();
}

export function openRoutePoint(p, i) {
  const c = crewState();
  if (!c) return;
  if (c.done[p.id]) {
    const d = c.done[p.id];
    openSheet(`<div class="sh-title">Точка ${i + 1} · обработано ✓</div><div class="sh-sub">${esc(p.label)}</div>
      ${d.comment ? `<div class="note">${esc(d.comment)}</div>` : ''}
      <div class="rp-card">${(d.photos || []).map(u => `<img src="${u}">`).join('')}</div>
      <button class="rp-add" id="backStep" style="width:100%;justify-content:center;margin-top:10px">Вернуться к маршруту</button>`, null);
    document.querySelectorAll('.rp-card img').forEach(im => im.onclick = () => lightbox(im.src));
    document.getElementById('backStep').onclick = () => c.finished ? openCrewSummary() : openCrewStep();
  } else if (i === c.idx) {
    openCrewStep();
  } else {
    toast(`Сначала обработайте точку ${c.idx + 1}`);
    const ll = proj.mercToLL(p.x, p.y);
    map.flyToLL(ll.lat, ll.lon, 800);
  }
}
