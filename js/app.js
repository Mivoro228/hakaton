import { makeProjection } from './projection.js';
import { api } from './api.js';
import { MapEngine } from './map.js';
import { toast, vib, openSheet, closeSheet, initTopbar, esc, fdate } from './ui.js';
import { openReportForm, openReportCard, openBuildingCard, openClusterList, openIceCard, legendHTML, KINDS } from './reports.js';
import { openStylesPanel, getStyle, greeting } from './styles.js';
import { listReports, rateForecast, getForecastRating } from './session.js';

const $ = s => document.querySelector(s);
let map, geo, proj, cfg, weather, conditions, userName = 'Александра';

function refreshReports() { map.setReports(listReports()); renderLegend(); }
function renderLegend() {
  const el = $('#legendBody'); if (!el) return;
  el.innerHTML = legendHTML(map.counts(), listReports());
}
function updateSummary() {
  const d = (weather && weather.display) || {};
  $('#wtemp').textContent = (d.temperature_c != null ? d.temperature_c.toFixed(1).replace('.', ',') : '—') + '°';
  $('#wsource').textContent = weather ? weather.source_label : '';
  const c = conditions || {};
  const precip = c.precip_mm != null ? c.precip_mm : d.precipitation_mm;
  $('#sumPrecip').textContent = precip != null ? precip.toFixed(1).replace('.', ',') + ' мм' : '—';
  $('#sumIce').textContent = c.ice_percent != null ? c.ice_percent + '%' : '—';
}
function flyReport(r) { map.flyToLL(r.lat, r.lon, 600); }
function openLayers() {
  const L = map.layers;
  openSheet(`<div class="sh-title">Слои карты</div><div class="sh-sub">что отображать</div>
    ${[['roof', 'Приоритет кровель'], ['ice', 'Участки со льдом'], ['ped', 'Пешеходные маршруты'], ['reports', 'Мои отметки (сессия)']].map(([k, t]) => `<div class="swrow"><div class="lbl">${t}</div><label class="switch"><input type="checkbox" data-l="${k}" ${L[k] ? 'checked' : ''}><span class="track"></span></label></div>`).join('')}
    <div class="note">Текст на карте — только от Яндекс.Карт. Собственные подписи отключены.</div>`, 'layers');
  document.querySelectorAll('input[data-l]').forEach(i => i.onchange = () => { map.setLayers({ [i.dataset.l]: i.checked }); vib(4); renderLegend(); });
}
function openData() {
  const d = (weather && weather.display) || {}; const c = conditions || {};
  const L = { low: 'низкий', medium: 'средний', high: 'высокий', unknown: 'нет данных' };
  const fc = (weather && weather.forecast) || [];
  const fr = getForecastRating();
  openSheet(`<div class="sh-title">Данные и достоверность</div><div class="sh-sub">подтверждено / модель / пробелы</div>
    <div class="statgrid"><div class="stat"><div class="k">Температура</div><div class="v">${d.temperature_c ?? '—'} °C</div></div><div class="stat"><div class="k">Осадки</div><div class="v">${d.precipitation_mm ?? '—'} мм</div></div><div class="stat"><div class="k">Снег</div><div class="v">${d.snow_cover_cm ?? '—'} см</div></div><div class="stat"><div class="k">Обледенение</div><div class="v">${c.ice_percent ?? '—'}%</div></div></div>
    ${c.sidewalk ? `<div class="note"><b>Модель сейчас:</b> тротуары — ${L[c.sidewalk.level]}, автодороги — ${L[c.road.level]}, крыши — ${L[c.roof.level]}. ${esc(c.disclaimer || '')}</div>` : ''}
    <div class="fb-box"><div class="fb-title">Оценка прогноза (1–5)</div>
      <div class="stars" data-name="forecast">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" class="${i <= (fr || 0) ? 'on' : ''}">${i}</button>`).join('')}</div>
      <button class="rp-submit" id="fcSend" style="background:#2563eb">Сохранить оценку прогноза</button>
      <div class="note" id="fcAvg">${fr ? 'Ваша оценка прогноза: ' + fr + '/5.' : 'Оценка прогноза ещё не поставлена.'} Хранится только в этой сессии.</div></div>
    <div class="sh-title" style="font-size:15px;margin-top:12px">Прогноз</div>
    ${fc.map(f => `<div class="frow"><div class="fd">${esc(f.date || '')}</div><div>${f.min_c ?? '—'}…${f.max_c ?? '—'} °C</div><div class="fsn">❄ ${f.snow_cm ?? 0} см</div></div>`).join('')}
    <div class="note">Фактического снега/наледи по адресам в открытых данных нет. Красные контуры — приоритет проверки. Оценка прогноза отделена от оценки отметок.</div>`, 'data');
  const root = document.getElementById('sheetbody');
  root.querySelectorAll('.stars[data-name="forecast"] button').forEach(b => b.onclick = () => {
    root.querySelectorAll('.stars[data-name="forecast"] button').forEach(x => x.classList.toggle('on', +x.dataset.v <= +b.dataset.v));
    root.querySelector('.stars[data-name="forecast"]').dataset.value = b.dataset.v;
  });
  root.querySelector('#fcSend').onclick = () => {
    const v = +(root.querySelector('.stars[data-name="forecast"]').dataset.value || 0);
    if (!v) { toast('Поставьте оценку 1–5'); return; }
    rateForecast(v);
    root.querySelector('#fcAvg').textContent = 'Ваша оценка прогноза: ' + v + '/5. Хранится только в этой сессии.';
    toast('Оценка прогноза сохранена в сессии ✓');
  };
}
function bindSearch() {
  const q = $('#q'), res = $('#results');
  q.oninput = () => {
    const v = q.value.trim().toLowerCase(); if (v.length < 2) { res.style.display = 'none'; return; }
    const hits = geo.search.filter(s => s.n.toLowerCase().includes(v)).slice(0, 8);
    if (!hits.length) { res.style.display = 'none'; return; }
    res.innerHTML = hits.map((h, i) => `<button data-i="${i}">${esc(h.n)}</button>`).join(''); res.style.display = 'block';
    res.querySelectorAll('button').forEach(b => b.onclick = () => { const h = hits[+b.dataset.i]; res.style.display = 'none'; q.value = ''; q.blur(); map.animateTo(h.x, h.y, 700); if (h.id) setTimeout(() => { const bb = map.BYID[h.id]; if (bb) openBuildingCard(bb, { onReport: (lat, lon) => openReportForm(lat, lon, { userName, onSaved: r => { refreshReports(); openReportCard(r, { onDeleted: refreshReports, onFly: flyReport }); } }) }); }, 420); });
  };
}
async function main() {
  geo = await (await fetch('data/geo.json')).json();
  proj = makeProjection(geo.projection); window.__proj = proj;
  cfg = await api.config(); if (cfg && cfg.user_name) userName = cfg.user_name;
  weather = await api.weather(); conditions = await api.conditions();
  const reportHere = (lat, lon) => openReportForm(lat, lon, { userName, onSaved: r => { refreshReports(); openReportCard(r, { onDeleted: refreshReports, onFly: flyReport }); } });
  map = new MapEngine($('#mapwrap'), geo, proj, {
    onBuilding: b => openBuildingCard(b, { onReport: reportHere }),
    onIce: s => openIceCard(s, { onReport: reportHere }),
    onPoint: p => p.t === 'report' || p.session ? openReportCard(p, { onDeleted: refreshReports, onFly: flyReport }) : openIceCard({ ...p, label: p.t === 'stairs' ? 'Лестница' : 'Крыша — приоритет осмотра', src: 'model' }, { onReport: reportHere }),
    onCluster: mem => openClusterList(mem, { onPoint: p => p.session ? openReportCard(p, { onDeleted: refreshReports, onFly: flyReport }) : openIceCard({ ...p, label: p.t === 'stairs' ? 'Лестница' : 'Крыша — приоритет осмотра', src: 'model' }, { onReport: reportHere }) }),
    onPlace: ({ lat, lon }) => { map.setPlacing(false); $('#placeBanner').classList.remove('on'); reportHere(lat, lon); },
  });
  refreshReports(); updateSummary(); initTopbar(); bindSearch(); renderLegend();
  $('#zin').onclick = () => map.zoomIn(); $('#zout').onclick = () => map.zoomOut(); $('#zfit').onclick = () => map.fit();
  $('#styleBtn').onclick = () => openStylesPanel({ name: userName });
  $('#reportBtn').onclick = () => { vib(5); map.setPlacing(true); $('#placeBanner').classList.add('on'); closeSheet(); };
  $('#placeCancel').onclick = () => { map.setPlacing(false); $('#placeBanner').classList.remove('on'); };
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => { vib(6); if (b.dataset.nav === 'map') closeSheet(); else if (b.dataset.nav === 'layers') openLayers(); else openData(); });
  $('#backdrop').onclick = () => closeSheet();
  $('#lightbox').onclick = () => $('#lightbox').classList.remove('on');
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (map.placing) { map.setPlacing(false); $('#placeBanner').classList.remove('on'); } else closeSheet(); } });
  $('#greetLine').textContent = greeting(getStyle(), userName);
  setTimeout(() => toast('Карта готова · отметки хранятся только в этой сессии'), 900);
}
main().catch(e => { console.error(e); toast('Ошибка загрузки: ' + e.message); });
