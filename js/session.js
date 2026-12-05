const state = { reports: [], forecastRating: null, seq: 0, crew: null };
const urls = new Set();

export function trackUrl(u) { urls.add(u); return u; }
export function releaseUrl(u) { if (urls.has(u)) { URL.revokeObjectURL(u); urls.delete(u); } }

export function addReport(r) {
  state.seq += 1;
  const item = { ...r, id: 'local-' + state.seq + '-' + Date.now().toString(36), created_at: new Date().toISOString(), rating: null, session: true };
  state.reports.unshift(item);
  return item;
}
export function listReports() { return state.reports; }
export function getReport(id) { return state.reports.find(r => r.id === id) || null; }
export function deleteReport(id) {
  const i = state.reports.findIndex(r => r.id === id);
  if (i < 0) return false;
  (state.reports[i].photos || []).forEach(releaseUrl);
  state.reports.splice(i, 1);
  return true;
}
export function rateReport(id, value) {
  const r = getReport(id);
  if (r) r.rating = value;
  return r;
}
export function rateForecast(value) { state.forecastRating = value; return value; }
export function getForecastRating() { return state.forecastRating; }

export function crewStart(route, meta) {
  state.crew = { route, idx: 0, done: {}, started_at: new Date().toISOString(), meta: meta || {}, finished: false };
  return state.crew;
}
export function crewState() { return state.crew; }
export function crewCurrent() {
  const c = state.crew;
  return c && !c.finished ? c.route[c.idx] || null : null;
}
export function crewComplete(pointId, photos, comment) {
  const c = state.crew;
  if (!c) return null;
  c.done[pointId] = { photos: photos || [], comment: comment || '', at: new Date().toISOString() };
  c.idx += 1;
  if (c.idx >= c.route.length) { c.finished = true; c.finished_at = new Date().toISOString(); }
  return c;
}
export function crewDoneIds() { return state.crew ? Object.keys(state.crew.done) : []; }
export function crewAllDone() {
  const all = new Set();
  for (const id of crewDoneIds()) all.add(id);
  return all;
}
export function crewReset() {
  if (state.crew) Object.values(state.crew.done).forEach(d => (d.photos || []).forEach(releaseUrl));
  state.crew = null;
}
export function clearSession() {
  state.reports.forEach(r => (r.photos || []).forEach(releaseUrl));
  state.reports = [];
  state.forecastRating = null;
  crewReset();
}
addEventListener('pagehide', clearSession);
