let toastT;
export function toast(msg) {
  const el = document.getElementById('toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show'); clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2400);
}
export function vib(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch {} }
export function openSheet(html, nav) {
  const body = document.getElementById('sheetbody');
  body.innerHTML = html;
  document.getElementById('sheet').classList.add('open');
  document.getElementById('backdrop').classList.add('show');
  body.scrollTop = 0;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === nav));
}
export function closeSheet() {
  document.getElementById('sheet').classList.remove('open');
  document.getElementById('backdrop').classList.remove('show');
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.nav === 'map'));
}
export function lightbox(src) {
  const lb = document.getElementById('lightbox'); lb.querySelector('img').src = src; lb.classList.add('on');
}
export function esc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
export function fdate(t) { try { return new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return t; } }
export function initTopbar() {
  const top = document.querySelector('.topbar'), btn = document.getElementById('tbtn');
  const up = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 14l6-6 6 6"/></svg>';
  const dn = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 10l6 6 6-6"/></svg>';
  function set(min) { top.classList.toggle('min', min); btn.innerHTML = min ? dn : up; localStorage.setItem('km_top', min ? '1' : '0'); }
  btn.onclick = () => { vib(5); set(!top.classList.contains('min')); };
  const s = localStorage.getItem('km_top'); set(s !== null ? s === '1' : innerWidth < 560);
  document.getElementById('tsearch').onclick = () => { set(false); setTimeout(() => document.getElementById('q').focus(), 50); };
}
