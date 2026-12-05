function level(score) {
  if (score == null) return 'unknown';
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}
const clamp = x => Math.max(0, Math.min(100, x));

export function computeConditions(weather) {
  const disp = (weather && weather.display) || {};
  const cur = (weather && weather.current) || {};
  const fc = (weather && weather.forecast) || [];
  let temp = disp.temperature_c;
  if (temp == null) temp = cur.temperature_c;
  let precip = disp.precipitation_mm;
  if (precip == null) precip = cur.precipitation_mm;
  let snowCover = disp.snow_cover_cm;
  if (snowCover == null) {
    const snow = (weather && weather.snow) || {};
    const rng = snow.synop_cm || snow.openmeteo_cm;
    if (Array.isArray(rng) && rng.length === 2) snowCover = (rng[0] + rng[1]) / 2;
  }
  let thaw = false;
  for (const f of fc.slice(0, 3)) {
    if (typeof f.max_c === 'number' && typeof f.min_c === 'number' && f.max_c > -3 && f.min_c < -7) thaw = true;
  }
  const common = [];
  if (thaw) common.push('Прогноз: цикл оттепель → заморозок в ближайшие 3 дня');
  if (typeof precip === 'number' && precip > 0) common.push(`Осадки: ${precip.toFixed(1)} мм`);
  const swReasons = [...common];
  let sw = null;
  if (typeof temp === 'number') {
    sw = 20;
    if (temp >= -6 && temp <= 2) { sw += 30; swReasons.push(`Температура ${temp.toFixed(1)} °C в зоне перехода через 0`); }
    else if (temp < -12) { sw -= 15; swReasons.push('Сильный мороз снижает вероятность жидкой плёнки, но не исключает наледь'); }
    if (typeof precip === 'number' && precip > 0) sw += 15;
    if (thaw) sw += 20;
    sw = clamp(sw);
  }
  const rdReasons = [...common];
  let rd = null;
  if (typeof temp === 'number') {
    rd = 18;
    if (temp >= -5 && temp <= 1) { rd += 30; rdReasons.push('Температура благоприятна для чёрного льда на проезжей части'); }
    else if (temp < -12) rd -= 12;
    if (typeof precip === 'number' && precip > 0) rd += 12;
    if (thaw) rd += 20;
    rd = clamp(rd);
  }
  const rfReasons = [...common];
  let rf = null;
  if (typeof temp === 'number' || typeof snowCover === 'number') {
    rf = 10;
    if (typeof snowCover === 'number' && snowCover >= 15) { rf += 25; rfReasons.push(`Снежный покров ~${Math.round(snowCover)} см — накопление массы на кровлях`); }
    if (typeof temp === 'number') {
      if (temp > -4) { rf += 25; rfReasons.push('Оттепель/около нуля: подтаивание и сход снега'); }
      else if (temp < -10) rf -= 10;
    }
    if (typeof precip === 'number' && precip > 0) rf += 10;
    if (thaw) rf += 20;
    rf = clamp(rf);
  }
  let icePercent = null;
  if (sw != null && rd != null) icePercent = Math.round((sw + rd) / 2);
  else if (sw != null) icePercent = Math.round(sw);
  else if (rd != null) icePercent = Math.round(rd);
  return {
    generated_at: new Date().toISOString(),
    weather_ref: weather && weather.fetched_at,
    weather_source: weather && weather.source,
    ice_percent: icePercent,
    precip_mm: precip,
    sidewalk: { level: level(sw), score: sw, reasons: swReasons },
    road: { level: level(rd), score: rd, reasons: rdReasons },
    roof: { level: level(rf), score: rf, reasons: rfReasons },
    disclaimer: 'Модельный приоритет, не данные датчиков. Фактическое наличие льда/сосулек требует натурного осмотра.',
  };
}
