const BASE = (window.APP_CONFIG && window.APP_CONFIG.apiBase) || '';
async function j(url) {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error((await r.text()).slice(0, 200) || r.status);
  return r.json();
}
export const api = {
  async config() { try { return await j('/api/config'); } catch { return null; } },
  async weather() {
    try { return await j('/api/weather'); }
    catch {
      const fb = await (await fetch('data/weather_fallback.json')).json();
      const obs = fb.observed || {}; const cur = fb.model_current || {};
      const rng = (fb.snow && fb.snow.synop_cm) || [18, 19];
      return { source: 'fallback', source_label: 'Проверенный снимок 04.12.2026 (офлайн)', is_fallback: true,
        fetched_at: fb.verified_at, display: { temperature_c: obs.temperature_c, precipitation_mm: cur.precipitation, snowfall_cm: cur.snowfall, snow_cover_cm: (rng[0] + rng[1]) / 2 },
        current: { temperature_c: cur.temperature_2m, precipitation_mm: cur.precipitation }, forecast: fb.forecast || [],
        observed: obs, snow: fb.snow, river: fb.river, risk_episode: fb.risk_episode };
    }
  },
  async conditions() { try { return await j('/api/conditions'); } catch { return null; } },
  async styles() { try { return await j('/api/styles'); } catch { return null; } },
  async greeting(style) { try { return await j('/api/greeting?style=' + encodeURIComponent(style)); } catch { return null; } },
};
