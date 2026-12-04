const state = { reports: [], forecastRating: null, seq: 0 };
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
export function clearSession() {
  state.reports.forEach(r => (r.photos || []).forEach(releaseUrl));
  state.reports = [];
  state.forecastRating = null;
}
addEventListener('pagehide', clearSession);
