import { computeConditions } from './risk.js';
import { STYLES, greeting } from './styles.js';

const CFG = window.APP_CONFIG || {};
const BASE = CFG.apiBase || '';
const STATIC = !!CFG.static;
const USER = 'Александра';

async function j(url) {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error((await r.text()).slice(0, 200) || r.status);
  return r.json();
}
async function fallbackWeather() {
  const fb = await (await fetch('data/weather_fallback.json')).json();
  const obs = fb.observed || {};
  const cur = fb.model_current || {};
  const rng = (fb.snow && fb.snow.synop_cm) || [18, 19];
  const sd = fb.snapshot_date || (fb.verified_at || '').slice(0, 10);
  const label = sd ? sd.split('-').reverse().join('.') : '';
  return {
    source: 'fallback', source_label: `Проверенный снимок ${label} (офлайн)`, is_fallback: true,
    fetched_at: fb.verified_at,
    display: { temperature_c: obs.temperature_c, precipitation_mm: cur.precipitation, snowfall_cm: cur.snowfall, snow_cover_cm: (rng[0] + rng[1]) / 2 },
    current: { temperature_c: cur.temperature_2m, precipitation_mm: cur.precipitation },
    forecast: fb.forecast || [], observed: obs, snow: fb.snow, river: fb.river, risk_episode: fb.risk_episode,
  };
}
export const api = {
  async config() {
    if (STATIC) return { default_style: 'business', user_name: USER };
    try { return await j('/api/config'); } catch { return null; }
  },
  async weather() {
    if (STATIC) return fallbackWeather();
    try { return await j('/api/weather'); } catch { return fallbackWeather(); }
  },
  async conditions(weather) {
    if (!STATIC) { try { return await j('/api/conditions'); } catch {} }
    return computeConditions(weather || await fallbackWeather());
  },
  async styles() {
    if (STATIC) return STYLES;
    try { return await j('/api/styles'); } catch { return STYLES; }
  },
  async greeting(style) {
    if (STATIC) return { style, greeting: greeting(style, USER) };
    try { return await j('/api/greeting?style=' + encodeURIComponent(style)); } catch { return null; }
  },
};
