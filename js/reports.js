import { addReport, listReports, deleteReport, rateReport, trackUrl, releaseUrl } from './session.js';
import { openSheet, closeSheet, toast, vib, esc, fdate, lightbox } from './ui.js';

export const KINDS = {
  sidewalk_ice: 'Гололёд на тротуаре', road_ice: 'Гололёд на автодороге', roof_snow: 'Риск схода снега с крыши',
  icicle: 'Сосульки', stairs_ice: 'Гололёд на лестнице', snow_drift: 'Снежный занос / не чищено', other: 'Другое',
};

function stars(name, value) {
  return `<div class="stars" data-name="${name}">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" class="${i <= value ? 'on' : ''}">${i}</button>`).join('')}</div>`;
}
function bindStars(root) {
  root.querySelectorAll('.stars').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => {
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', +x.dataset.v <= +b.dataset.v));
    g.dataset.value = b.dataset.v; vib(4);
  }));
}
export async function compress(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const mx = 1280, sc = Math.min(1, mx / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.78));
  } finally { URL.revokeObjectURL(url); }
}

export function openReportForm(lat, lon, { onSaved, userName } = {}) {
  let photos = [];
  openSheet(`<div class="sh-title">Сообщить об опасности</div><div class="sh-sub">${lat.toFixed(5)}, ${lon.toFixed(5)} · фото и комментарий</div>
    <div class="rp-form"><div class="kinds">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === 'sidewalk_ice' ? 'on' : ''}">${v}</button>`).join('')}</div>
    <textarea id="rpText" placeholder="Опишите: где лёд, насколько скользко, когда видели…"></textarea>
    <div class="rp-photos" id="rpTh"></div>
    <label class="rp-add">📎 Прикрепить фото (до 2)<input id="rpPhotos" type="file" accept="image/*" multiple hidden></label>
    <button class="rp-submit" id="rpSend">Добавить отметку</button>
    <div class="note">Отметка и фото хранятся только в этой сессии на вашем устройстве. Никуда не отправляются и исчезнут при обновлении или закрытии приложения.</div></div>`, null);
  const root = document.getElementById('sheetbody');
  let kind = 'sidewalk_ice';
  root.querySelectorAll('.kinds button').forEach(b => b.onclick = () => { kind = b.dataset.k; root.querySelectorAll('.kinds button').forEach(x => x.classList.toggle('on', x === b)); });
  const th = root.querySelector('#rpTh');
  const renderTh = () => { th.innerHTML = photos.map((p, i) => `<div class="th"><img src="${p.url}"><button type="button" data-i="${i}">✕</button></div>`).join(''); th.querySelectorAll('button').forEach(b => b.onclick = () => { releaseUrl(photos[+b.dataset.i].url); photos.splice(+b.dataset.i, 1); renderTh(); }); };
  root.querySelector('#rpPhotos').onchange = async e => {
    for (const f of [...e.target.files].slice(0, 2 - photos.length)) { const blob = await compress(f); if (blob) photos.push({ url: trackUrl(URL.createObjectURL(blob)) }); }
    renderTh();
  };
  root.querySelector('#rpSend').onclick = () => {
    const r = addReport({ lat, lon, kind, kind_label: KINDS[kind], comment: root.querySelector('#rpText').value.trim(), photos: photos.map(p => p.url), author: userName || 'Александра' });
    toast('Отметка добавлена в эту сессию ✓'); vib(10); closeSheet(); onSaved?.(r);
  };
}

export function openReportCard(r, { onDeleted, onFly } = {}) {
  openSheet(`<div class="sh-title">${esc(r.kind_label || KINDS[r.kind] || r.kind)} <span class="demo-badge">СЕССИЯ</span></div>
    <div class="sh-sub">${esc(r.author || 'Александра')} · ${fdate(r.created_at)} · ${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</div>
    ${r.comment ? `<div class="note" style="background:#eef4ff;color:#1e3a5f">${esc(r.comment)}</div>` : ''}
    <div class="rp-card">${(r.photos || []).map(p => `<img src="${esc(p)}" data-full="${esc(p)}">`).join('')}</div>
    <div class="fb-box"><div class="fb-title">Оценка правильности отметки (1–5)</div>${stars('mark', r.rating || 0)}
      <button class="rp-submit" id="fbSend" style="background:#2563eb">Сохранить оценку</button>
      <div class="note" id="fbAvg">${r.rating ? 'Ваша оценка: ' + r.rating + '/5.' : 'Оценка ещё не поставлена.'} Хранится только в этой сессии.</div></div>
    <div class="ndrow"><span class="d"></span><div class="t"><b>Локальная отметка</b>Не отправляется на сервер и не сохраняется между сессиями.</div></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="rp-add" id="rpFly" style="flex:1;justify-content:center">📍 Показать на карте</button>
    <button class="rp-add" id="rpDel" style="flex:1;justify-content:center;color:#b91c1c">Удалить</button></div>`, null);
  const root = document.getElementById('sheetbody'); bindStars(root);
  root.querySelectorAll('.rp-card img').forEach(img => img.onclick = () => lightbox(img.dataset.full));
  root.querySelector('#rpFly').onclick = () => { closeSheet(); onFly?.(r); };
  root.querySelector('#rpDel').onclick = () => { deleteReport(r.id); toast('Удалено'); closeSheet(); onDeleted?.(r); };
  root.querySelector('#fbSend').onclick = () => {
    const mark = +(root.querySelector('.stars[data-name="mark"]').dataset.value || 0);
    if (!mark) { toast('Поставьте оценку 1–5'); return; }
    rateReport(r.id, mark);
    root.querySelector('#fbAvg').textContent = 'Ваша оценка: ' + mark + '/5. Хранится только в этой сессии.';
    toast('Оценка сохранена в сессии ✓');
  };
}

export function openIceCard(s, { onReport }) {
  const src = s.src === 'named' ? 'Источник: локальное наблюдение (названо пользователем).' : 'Модельный очаг: конструкция промерзает быстрее дороги.';
  openSheet(`<div class="sh-title">${esc(s.label)}</div><div class="sh-sub">участок со льдом · синяя полоса</div>
    <div class="note">${src}</div>
    <div class="ndrow"><span class="d"></span><div class="t"><b>Не обследовано службами</b>Полоса показывает потенциальный участок обледенения, а не подтверждённый факт.</div></div>
    <button class="rp-submit" id="iceReport">📷 Сообщить об опасности здесь</button>`, null);
  document.getElementById('iceReport').onclick = () => { const ll = window.__proj.mercToLL(s.x, s.y); onReport?.(ll.lat, ll.lon); };
}

export function openBuildingCard(b, { onReport }) {
  const PN = ['min', 'low', 'mid', 'high']; const PR = { high: ['Высокий', '#ef4444'], mid: ['Средний', '#f59e0b'], low: ['Низкий', '#eab308'], min: ['Минимальный', '#94a3b8'] };
  const p = PN[b[8]], pr = PR[p], l = b[6], ar = b[7], nm = b[10] || '', ad = b[11] || '', rs = b[12] || '';
  const whys = []; if (l != null) { if (l >= 9) whys.push(l + ' эт. — большая высота падения'); else if (l >= 5) whys.push(l + ' эт. — значительная высота'); else if (l >= 3) whys.push(l + ' эт.'); else whys.push(l + ' эт. — малая высота падения'); } else whys.push('этажность не указана в OSM');
  if (b[9]) whys.push('рядом пешеходный маршрут (≤30 м)'); if (ar > 1500) whys.push('площадь кровли ~' + ar + ' м²');
  openSheet(`<div class="sh-title">${esc(nm || 'Здание без названия')}</div><div class="sh-sub">${esc(ad || 'адрес не указан в OSM')} · объект OpenStreetMap</div>
    <span class="pill" style="background:${pr[1]}22;color:${pr[1]}">Приоритет осмотра: ${pr[0]}</span>
    <div class="statgrid"><div class="stat"><div class="k">Этажность</div><div class="v">${l == null ? 'нет данных' : l + ' эт.'}</div></div><div class="stat"><div class="k">Площадь кровли</div><div class="v">~${ar} м²</div></div></div>
    <ul class="why">${whys.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
    ${rs ? `<div class="note">Тип кровли (OSM): ${esc(rs)}</div>` : '<div class="ndrow"><span class="d"></span><div class="t"><b>Тип кровли — нет данных</b>roof:shape отсутствует в OSM.</div></div>'}
    <div class="ndrow"><span class="d"></span><div class="t"><b>Снег / наледь / сосульки — не обследовано</b>Контур — приоритет проверки, а не обнаруженная опасность.</div></div>
    <button class="rp-submit" id="bReport">📷 Сообщить об опасности у этого здания</button>`, null);
  document.getElementById('bReport').onclick = () => { const latlon = window.__proj.mercToLL((b[2] + b[4]) / 2, (b[3] + b[5]) / 2); onReport?.(latlon.lat, latlon.lon); };
}

export function openClusterList(mem, { onPoint }) {
  openSheet(`<div class="sh-title">Точки на участке</div><div class="sh-sub">${mem.length} объектов · нажмите, чтобы открыть</div>
    <div class="rp-list">${mem.map((p, i) => `<button class="row" data-i="${i}"><span class="sw" style="background:${p.t === 'report' ? '#f59e0b' : (p.t === 'stairs' ? '#0b6bcb' : '#d92626')}"></span>${esc(p.t === 'report' ? (p.kind_label || KINDS[p.kind] || 'Отметка') : (p.t === 'stairs' ? 'Лестница' : 'Крыша · высокий приоритет'))}</button>`).join('')}</div>`, null);
  document.querySelectorAll('.rp-list .row').forEach(b => b.onclick = () => onPoint?.(mem[+b.dataset.i]));
}

export function legendHTML(counts, reports) {
  const rows = [];
  rows.push(`<div class="lg-row"><span class="sw strip-sw"></span>Участки со льдом<span class="n">${counts.ice}</span></div>`);
  if (counts.stairs > 0) rows.push(`<div class="lg-row"><span class="sw stairs-sw"></span>Лестницы<span class="n">${counts.stairs}</span></div>`);
  rows.push(`<div class="lg-row"><span class="sw" style="background:#d92626"></span>Крыши — приоритет осмотра<span class="n">${counts.roof}</span></div>`);
  rows.push(`<div class="lg-row"><span class="sw" style="background:#f59e0b"></span>Ваши отметки (сессия)<span class="n">${reports.length}</span></div>`);
  if (counts.done > 0) rows.push(`<div class="lg-row"><span class="sw" style="background:#16a34a"></span>Обработано службами<span class="n">${counts.done}</span></div>`);
  return rows.join('');
}
