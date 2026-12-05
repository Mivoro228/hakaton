const ROOF_COL = '#d92626';
const ICE_COL = '#1e7bff';
const STAIRS_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h5v-5h5v-5h5V5h3"/></svg>';
const ICE_KINDS = new Set(['sidewalk_ice', 'road_ice', 'ice', 'path']);

export class MapEngine {
  constructor(wrap, geo, proj, cb = {}) {
    this.wrap = wrap; this.geo = geo; this.proj = proj; this.cb = cb;
    this.world = wrap.querySelector('#world'); this.tilesEl = wrap.querySelector('#tiles');
    this.ptsEl = wrap.querySelector('#pts'); this.svg = wrap.querySelector('#map');
    this.reports = []; this.layers = { roof: true, ice: true, ped: true, reports: true, roofSnow: true };
    this.role = 'pedestrian'; this.roofSnow = null;
    this.crew = null; this.routeCoords = null; this.routeEls = []; this.doneIds = new Set();
    this.placing = false; this.tilePool = new Map(); this.markers = []; this.strips = []; this.clusters = [];
    this.BYID = {}; for (const b of geo.buildings) this.BYID[b[0]] = b;
    this._buildOverlay(); this._bind();
    const asp = this.asp(); const w0 = 5400;
    this.vb = { x: geo.init.x - w0 / 2, y: geo.init.y - w0 * asp / 2, w: w0 }; this.cvb = null;
    this.commit();
  }
  asp() { return this.wrap.clientHeight / this.wrap.clientWidth; }
  _buildOverlay() {
    const G = [[], [], [], []];
    for (const b of this.geo.buildings) G[b[8]].push(b[1]);
    let s = '<g id="L-buildings">';
    ['min', 'low', 'mid', 'high'].forEach((n, i) => { s += `<path class="bld p-${n}" d="${G[i].join('')}"/>`; });
    s += '</g><g id="L-roof" style="pointer-events:none">';
    ['low', 'mid', 'high'].forEach((n, i) => { s += `<path class="r-${n}" d="${G[i + 1].join('')}"/>`; });
    s += '</g><g id="L-route" style="pointer-events:none"></g><g id="L-snow"></g><path id="selbld" fill="none" stroke="#0b6bcb" style="display:none" pointer-events="none"/>';
    if (this.geo.ped_d) s += `<g id="L-ped" style="pointer-events:none"><path d="${this.geo.ped_d}" fill="none" stroke="#94a3b8" stroke-width="4" stroke-dasharray="12 8" stroke-linecap="round" opacity=".8"/></g>`;
    this.svg.innerHTML = s;
    this.svg.setAttribute('viewBox', `0 0 ${this.geo.vw} ${this.geo.vh}`);
    this.selbld = this.svg.querySelector('#selbld');
    this.snowG = this.svg.querySelector('#L-snow');
    this.routeG = this.svg.querySelector('#L-route');
    this.snowG.addEventListener('click', e => {
      const id = e.target && e.target.dataset ? e.target.dataset.id : null;
      if (id && this.BYID[id]) { this.select(this.BYID[id]); this.cb.onBuilding?.(this.BYID[id]); }
    });
  }
  isPC() { return matchMedia('(min-width: 900px) and (pointer: fine)').matches; }
  setCrew(crew, doneIds) {
    this.crew = crew;
    this.doneIds = doneIds || new Set();
    if (!crew) { this.routeCoords = null; this.routeG.innerHTML = ''; }
    this.drawRoute(); this.rebuildPoints();
  }
  setRouteGeometry(coords) { this.routeCoords = coords; this.drawRoute(); }
  drawRoute() {
    this.routeG.innerHTML = '';
    if (!this.crew) return;
    let pts = this.routeCoords;
    if (!pts || !pts.length) pts = this.crew.route.map(p => [p.x, p.y]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    const mk = (stroke, w, op) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', d); el.setAttribute('fill', 'none'); el.setAttribute('stroke', stroke);
      el.setAttribute('stroke-width', w); el.setAttribute('stroke-opacity', op);
      el.setAttribute('stroke-linecap', 'round'); el.setAttribute('stroke-linejoin', 'round');
      el.setAttribute('vector-effect', 'non-scaling-stroke');
      return el;
    };
    this.routeG.appendChild(mk('#ffffff', 9, 0.9));
    this.routeG.appendChild(mk('#f59e0b', 5, 0.95));
  }
  nearestRoofPoint(x, y) {
    let best = null, bd = 1e18;
    for (const p of this.geo.points.roof || []) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  setRole(role) { this.role = role; this.svg.querySelector('#L-ped').style.display = (this.layers.ped && role === 'pedestrian') ? '' : 'none'; this.rebuildPoints(); }
  setRoofSnow(data) { this.roofSnow = data; this.buildSnow(); }
  buildSnow() {
    this.snowG.innerHTML = '';
    if (!this.isPC() || !this.layers.roofSnow || !this.roofSnow) return;
    const picked = [];
    for (const b of this.geo.buildings) {
      const s = this.roofSnow[b[0]];
      if (!s) continue;
      if (s.l === 'low' && (b[7] || 0) < 1200) continue;
      picked.push([b, s]);
    }
    picked.sort((a, c) => (c[1].h - a[1].h) || ((c[0][7] || 0) - (a[0][7] || 0)));
    const frag = document.createDocumentFragment();
    for (const [b, s] of picked.slice(0, 4000)) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', b[1]);
      p.setAttribute('class', 'snowpath' + (s.l === 'low' ? ' snow-low' : ''));
      p.setAttribute('fill', '#dbe9ff');
      p.setAttribute('fill-opacity', Math.min(0.62, 0.10 + s.s / 50).toFixed(3));
      p.setAttribute('stroke', s.l === 'high' ? '#ff5a5f' : s.l === 'medium' ? '#ffb020' : '#9fc2ec');
      p.setAttribute('stroke-width', s.l === 'high' ? 1.8 : s.l === 'medium' ? 1.1 : 0.5);
      p.setAttribute('stroke-opacity', s.l === 'low' ? 0.35 : 0.85);
      p.dataset.id = b[0];
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      t.textContent = `Снег ≈ ${s.s} см · сход ${Math.round(s.h * 100)}%`;
      p.appendChild(t);
      frag.appendChild(p);
    }
    this.snowG.appendChild(frag);
  }
  _bind() {
    const ptrs = new Map(); let moved = 0, downT = 0, prevDist = 0, lastTap = 0;
    const dist = () => { const a = [...ptrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
    this.wrap.addEventListener('pointerdown', e => {
      if (e.target.closest && e.target.closest('.pt,.cluster,.strip,.stairs')) return;
      cancelAnimationFrame(this._anim); clearTimeout(this._commitT); this.commitIfDirty();
      try { this.wrap.setPointerCapture(e.pointerId); } catch {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; downT = performance.now();
      if (ptrs.size === 2) prevDist = dist();
    });
    this.wrap.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); const k = this.vb.w / this.wrap.clientWidth; this.vb.x -= dx * k; this.vb.y -= dy * k; this.schedule(); }
      else if (ptrs.size === 2) { moved += 10; const d = dist(), a = [...ptrs.values()]; if (prevDist > 0) { this.zoomAt((a[0].x + a[1].x) / 2, (a[0].y + a[1].y) / 2, prevDist / d); this.schedule(); } prevDist = d; }
    });
    const end = e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId);
      if (ptrs.size === 0) {
        cancelAnimationFrame(this._raf); this._raf = 0; this.commitIfDirty();
        const dt = performance.now() - downT;
        if (moved < 8 && dt < 600) {
          const now = performance.now();
          if (now - lastTap < 300) { this.zoomAt(e.clientX, e.clientY, 0.5); this.animateTo(this.vb.x + this.vb.w / 2, this.vb.y + this.vb.w * this.asp() / 2, this.vb.w, 220); lastTap = 0; return; }
          lastTap = now;
          const r = this.wrap.getBoundingClientRect();
          const wx = this.vb.x + (e.clientX - r.left) / r.width * this.vb.w, wy = this.vb.y + (e.clientY - r.top) / r.height * (this.vb.w * this.asp());
          if (this.placing) { this.cb.onPlace?.(this.proj.mercToLL(wx, wy)); return; }
          const b = this.bldAt(wx, wy); if (b) { this.select(b); this.cb.onBuilding?.(b); return; }
          this.cb.onTap?.(this.proj.mercToLL(wx, wy));
        }
      }
      if (ptrs.size < 2) { prevDist = 0; if (ptrs.size === 1) this.commitIfDirty(); }
    };
    this.wrap.addEventListener('pointerup', end); this.wrap.addEventListener('pointercancel', end);
    this.wrap.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(this._anim); this.zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.16 : 0.86); this.schedule(); this.scheduleCommit(); }, { passive: false });
    addEventListener('resize', () => this.commit());
  }
  clamp() {
    const D = this.geo; const maxW = Math.max(D.vw, D.vh / this.asp()) * 1.35;
    this.vb.w = Math.max(165, Math.min(maxW, this.vb.w));
    const h = this.vb.w * this.asp(), m = this.vb.w * 0.18;
    this.vb.x = (this.vb.w >= D.vw) ? (D.vw - this.vb.w) / 2 : Math.max(-m, Math.min(D.vw - this.vb.w + m, this.vb.x));
    this.vb.y = (h >= D.vh) ? (D.vh - h) / 2 : Math.max(-m, Math.min(D.vh - h + m, this.vb.y));
  }
  commit() {
    this.clamp(); this.cvb = { ...this.vb };
    this.svg.setAttribute('viewBox', `${this.cvb.x} ${this.cvb.y} ${this.cvb.w} ${this.cvb.w * this.asp()}`);
    this.world.style.transform = ''; this.rebuildTiles(); this.lod(); this.rebuildPoints();
  }
  preview() {
    this.clamp(); if (!this.cvb) { this.commit(); return; }
    const S = this.wrap.clientWidth / this.vb.w, k = this.cvb.w / this.vb.w;
    this.world.style.transform = `translate(${(this.cvb.x - this.vb.x) * S}px,${(this.cvb.y - this.vb.y) * S}px) scale(${k})`;
    this.positionPoints();
  }
  schedule() { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this.preview(); }); }
  scheduleCommit() { clearTimeout(this._commitT); this._commitT = setTimeout(() => this.commit(), 160); }
  commitIfDirty() { if (this.world.style.transform !== '') this.commit(); }
  lod() { this.svg.classList.toggle('z1', this.vb.w > 8600); this.svg.classList.toggle('z3', this.vb.w > 14000); }
  snowStats() {
    if (!this.roofSnow) return null;
    let n = 0, sum = 0, maxShed = 0;
    for (const b of this.geo.buildings) { const s = this.roofSnow[b[0]]; if (!s) continue; n++; sum += s.s; if (s.h > maxShed) maxShed = s.h; }
    return n ? { count: n, avg_cm: +(sum / n).toFixed(1), max_shed_pct: Math.round(maxShed * 100) } : null;
  }
  rebuildTiles() {
    const z = Math.max(10, Math.min(19, Math.round(Math.log2(this.proj.C / (256 * (this.cvb.w / this.wrap.clientWidth))))));
    const tm = this.proj.C / Math.pow(2, z), S0 = this.wrap.clientWidth / this.cvb.w, tp = tm * S0, pad = tm;
    const tx0 = Math.floor((this.cvb.x - pad + this.proj.OX + this.proj.C / 2) / tm), tx1 = Math.floor((this.cvb.x + this.cvb.w + pad + this.proj.OX + this.proj.C / 2) / tm);
    const ty0 = Math.floor((this.cvb.y - pad + this.proj.C / 2 - this.proj.OY) / tm), ty1 = Math.floor((this.cvb.y + this.cvb.w * this.asp() + pad + this.proj.C / 2 - this.proj.OY) / tm);
    const want = new Set();
    for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
      const key = `${z}_${tx}_${ty}`; want.add(key);
      let img = this.tilePool.get(key);
      if (!img) { img = document.createElement('img'); img.decoding = 'async'; img.src = `https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x=${tx}&y=${ty}&z=${z}&scale=1&lang=ru_RU`; img.onerror = () => { img.style.visibility = 'hidden'; }; this.tilesEl.appendChild(img); this.tilePool.set(key, img); }
      img.style.left = ((tx * tm - this.proj.C / 2 - this.proj.OX) - this.cvb.x) * S0 + 'px';
      img.style.top = ((ty * tm - this.proj.C / 2 + this.proj.OY) - this.cvb.y) * S0 + 'px';
      img.style.width = tp + 'px'; img.style.height = tp + 'px';
    }
    for (const [k, img] of this.tilePool) if (!want.has(k)) { img.remove(); this.tilePool.delete(k); }
  }
  zoomAt(cx, cy, f) {
    const r = this.wrap.getBoundingClientRect();
    const mx = this.vb.x + (cx - r.left) / r.width * this.vb.w, my = this.vb.y + (cy - r.top) / r.height * (this.vb.w * this.asp());
    const nw = Math.max(165, Math.min(Math.max(this.geo.vw, this.geo.vh / this.asp()) * 1.35, this.vb.w * f)), k = nw / this.vb.w;
    this.vb.x = mx - (mx - this.vb.x) * k; this.vb.y = my - (my - this.vb.y) * k; this.vb.w = nw;
  }
  animateTo(x, y, w, dur = 380) {
    cancelAnimationFrame(this._anim); clearTimeout(this._commitT);
    const s = { ...this.vb }, tx = x - w / 2, ty = y - (w * this.asp()) / 2, t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      this.vb.x = s.x + (tx - s.x) * e; this.vb.y = s.y + (ty - s.y) * e; this.vb.w = s.w + (w - s.w) * e; this.preview();
      if (p < 1) this._anim = requestAnimationFrame(step); else this.commit(); };
    this._anim = requestAnimationFrame(step);
  }
  fit() { const w = Math.max(this.geo.vw, this.geo.vh / this.asp()); this.animateTo(this.geo.vw / 2, this.geo.vh / 2, w); }
  zoomIn() { this.zoomAt(innerWidth / 2, innerHeight / 2, 0.68); this.animateTo(this.vb.x + this.vb.w / 2, this.vb.y + this.vb.w * this.asp() / 2, this.vb.w, 220); }
  zoomOut() { this.zoomAt(innerWidth / 2, innerHeight / 2, 1.45); this.animateTo(this.vb.x + this.vb.w / 2, this.vb.y + this.vb.w * this.asp() / 2, this.vb.w, 220); }
  bldAt(wx, wy) { let best = null, bd = 1e18; for (const b of this.geo.buildings) if (wx >= b[2] && wx <= b[4] && wy >= b[3] && wy <= b[5]) { const cx = (b[2] + b[4]) / 2, cy = (b[3] + b[5]) / 2, d = (wx - cx) ** 2 + (wy - cy) ** 2; if (d < bd) { bd = d; best = b; } } return best; }
  select(b) { this.selbld.setAttribute('d', b[1]); this.selbld.setAttribute('stroke-width', (3 / (this.wrap.clientWidth / this.vb.w)).toFixed(2)); this.selbld.style.display = ''; }
  clearSelect() { this.selbld.style.display = 'none'; }
  setReports(reports) { this.reports = reports; this.rebuildPoints(); }
  setLayers(l) { this.layers = { ...this.layers, ...l }; this.svg.querySelector('#L-roof').style.display = this.layers.roof ? '' : 'none'; this.svg.querySelector('#L-ped').style.display = (this.layers.ped && this.role === 'pedestrian') ? '' : 'none'; if ('roofSnow' in l) this.buildSnow(); this.rebuildPoints(); }
  iceStrips() {
    const a = [];
    if (this.layers.ice) {
      for (const p of this.geo.points.bridge || []) a.push({ x: p.x, y: p.y, angle: p.angle ?? -35, len: 64, label: 'Мост — промерзает первым', kind: 'bridge', src: 'model', roles: ['pedestrian', 'driver'] });
      for (const s of this.geo.risk_segments || []) a.push({ ...s, src: 'named', roles: s.id === 'pionerskaya' ? ['pedestrian'] : ['pedestrian', 'driver'] });
    }
    if (this.layers.reports) for (const r of this.reports) if (ICE_KINDS.has(r.kind)) { const m = this.proj.llToMerc(r.lat, r.lon); a.push({ x: m.x, y: m.y, angle: -35, len: 60, label: r.kind_label || r.kind, kind: 'report', ref: r, src: 'session', roles: r.kind === 'road_ice' ? ['driver'] : ['pedestrian'] }); }
    return a.filter(s => (s.roles || ['pedestrian', 'driver']).includes(this.role));
  }
  pointMarkers() {
    const a = [];
    const routeIds = new Set(this.crew ? this.crew.route.map(p => p.id) : []);
    if (this.layers.roof) for (const p of this.geo.points.roof || []) {
      if (routeIds.has(p.id)) continue;
      a.push({ ...p, t: this.doneIds.has(p.id) ? 'done' : 'roof' });
    }
    if (this.layers.ice && this.role === 'pedestrian') for (const p of this.geo.points.step || []) a.push({ ...p, t: 'stairs' });
    if (this.layers.reports) for (const r of this.reports) {
      if (ICE_KINDS.has(r.kind)) continue;
      if (r.kind === 'stairs_ice' && this.role !== 'pedestrian') continue;
      const m = this.proj.llToMerc(r.lat, r.lon);
      a.push({ ...r, x: m.x, y: m.y, t: r.kind === 'stairs_ice' ? 'stairs' : (r.kind === 'roof_snow' || r.kind === 'icicle' ? 'roof' : 'report') });
    }
    return a;
  }
  rebuildPoints() {
    const S = this.wrap.clientWidth / this.vb.w;
    this.strips = this.iceStrips();
    const pts = this.pointMarkers();
    const cell = this.vb.w > 14000 ? 76 : 56, grid = new Map();
    pts.forEach(p => { const sx = (p.x - this.vb.x) * S, sy = (p.y - this.vb.y) * S; const key = Math.floor(sx / cell) + '_' + Math.floor(sy / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(p); });
    this.clusters = [...grid.values()];
    this.ptsEl.innerHTML = ''; this.markers = []; this.stripEls = []; this.routeEls = [];
    if (this.crew) {
      this.crew.route.forEach((p, i) => {
        const el = document.createElement('div');
        const done = this.doneIds.has(p.id);
        const current = !this.crew.finished && i === this.crew.idx;
        el.className = 'rbadge' + (done ? ' done' : current ? ' current' : '');
        el.textContent = done ? '✓' : String(i + 1);
        el.title = p.label || ('Точка ' + (i + 1));
        el.onclick = ev => { ev.stopPropagation(); this.cb.onRoutePoint?.(p, i); };
        this.ptsEl.appendChild(el);
        this.routeEls.push({ el, p });
      });
    }
    for (const s of this.strips) {
      const el = document.createElement('div'); el.className = 'strip'; el.title = s.label;
      el.onclick = ev => { ev.stopPropagation(); this.cb.onIce?.(s); };
      this.ptsEl.appendChild(el); this.stripEls.push({ el, s });
    }
    this.clusters.forEach(mem => {
      const el = document.createElement('div');
      if (mem.length === 1) {
        const p = mem[0];
        if (p.t === 'stairs') { el.className = 'stairs'; el.innerHTML = STAIRS_SVG; el.title = 'Лестница'; }
        else if (p.t === 'done') { el.className = 'pt done'; el.textContent = '✓'; el.title = 'Обработано в этой сессии'; }
        else if (p.t === 'roof') { el.className = 'pt roof'; el.textContent = '!'; el.title = 'Крыша — приоритет осмотра'; }
        else { el.className = 'pt rep'; el.textContent = '📷'; el.title = p.kind_label || p.kind; }
        el.onclick = ev => { ev.stopPropagation(); this.cb.onPoint?.(p); };
      } else { el.className = 'cluster'; el.textContent = mem.length; el.onclick = ev => { ev.stopPropagation(); this.cb.onCluster?.(mem); }; }
      const half = mem.length === 1 ? 13 : 15;
      this.ptsEl.appendChild(el); this.markers.push({ el, mem, half });
    });
    this.positionPoints();
  }
  positionPoints() {
    const W = this.wrap.clientWidth, H = this.wrap.clientHeight, S = W / this.vb.w;
    for (const { el, s } of this.stripEls) {
      const sx = (s.x - this.vb.x) * S, sy = (s.y - this.vb.y) * S;
      const off = sx < -80 || sx > W + 80 || sy < -80 || sy > H + 80;
      el.style.display = off ? 'none' : '';
      if (!off) { const w = Math.max(26, s.len * S); el.style.width = w + 'px'; el.style.transform = `translate(${sx - w / 2}px,${sy - 3}px) rotate(${s.angle}deg)`; }
    }
    for (const { el, p } of this.routeEls) {
      const sx = (p.x - this.vb.x) * S, sy = (p.y - this.vb.y) * S;
      const off = sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40;
      el.style.display = off ? 'none' : '';
      if (!off) el.style.transform = `translate(${sx - 14}px,${sy - 14}px)`;
    }
    for (const m of this.markers) {
      let sx = 0, sy = 0; for (const p of m.mem) { sx += (p.x - this.vb.x) * S; sy += (p.y - this.vb.y) * S; }
      sx /= m.mem.length; sy /= m.mem.length;
      const off = sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40;
      m.el.style.display = off ? 'none' : '';
      if (!off) m.el.style.transform = `translate(${sx - m.half}px,${sy - m.half}px)`;
    }
  }
  setPlacing(on) { this.placing = on; this.wrap.classList.toggle('placing', on); }
  flyToLL(lat, lon, w = 700) { const m = this.proj.llToMerc(lat, lon); this.animateTo(m.x, m.y, w); }
  counts() { return { roof: (this.geo.points.roof || []).length, stairs: (this.geo.points.step || []).length, ice: this.iceStrips().length, reports: this.reports.length, done: this.doneIds.size }; }
}
