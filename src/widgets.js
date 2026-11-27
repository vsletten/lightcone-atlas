// ============================================================================
// LIGHTCONE // 4-D SPACETIME RADAR, COSMOLOGY CHARTS & TIMELINE SCRUBBER
// ============================================================================

import {
  MPC_TO_LY,
  formatDistanceLy,
  formatLookbackYr,
  formatRedshift,
  lookbackYrToTimelineNorm,
  timelineNormToLookbackYr,
} from './cosmology.js';
import { madauDickinsonSFR, neutralHydrogenFraction } from './data/cosmicHistory.js';

function getTheme() {
  const cs = getComputedStyle(document.documentElement);
  return {
    accent: cs.getPropertyValue('--accent').trim() || '#00e5ff',
    secondary: cs.getPropertyValue('--secondary').trim() || '#f5b841',
    ok: cs.getPropertyValue('--ok').trim() || '#00ff9c',
    warn: cs.getPropertyValue('--warn').trim() || '#ffb000',
    crit: cs.getPropertyValue('--crit').trim() || '#ff3b6b',
    dim: cs.getPropertyValue('--text-dim').trim() || '#789cb8',
    muted: cs.getPropertyValue('--text-muted').trim() || '#3d5870',
    text: cs.getPropertyValue('--text-main').trim() || '#d8f3ff',
  };
}

function prepCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(40, Math.round(rect.width || canvas.width || 110));
  const h = Math.max(40, Math.round(rect.height || canvas.height || 110));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// ============================================================================
// 1. 4-D SPACETIME LIGHTCONE MINIMAP (IN TARGET DOSSIER)
// ============================================================================
export class SpacetimeRadarWidget {
  constructor(canvas, cosmo) {
    this.canvas = canvas;
    this.cosmo = cosmo;
    this.target = null;
  }

  setTarget(obj) {
    this.target = obj;
    this.draw();
  }

  draw(now = performance.now()) {
    if (!this.canvas) return;
    const { ctx, w, h } = prepCanvas(this.canvas);
    const t = getTheme();

    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const topY = 12;
    const botY = h - 12;
    const spanY = botY - topY;
    const maxR = w * 0.43;
    const age = Math.max(1, this.cosmo.ageGyr);
    const maxCom = Math.max(1, this.cosmo.particleHorizonGly);
    const peakProp = Math.max(1, (this.cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);

    // Subtle horizontal time ticks
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i <= 4; i++) {
      const y = topY + (spanY * i) / 4;
      ctx.beginPath();
      ctx.moveTo(6, y);
      ctx.lineTo(w - 6, y);
      ctx.stroke();
    }

    // 1. Outer 45° Comoving Minkowski Cone outline
    ctx.strokeStyle = t.accent;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx - maxR, botY);
    ctx.lineTo(cx + maxR, botY);
    ctx.closePath();
    ctx.stroke();

    // 2. Inner Relativistic Proper-Distance Teardrop!
    ctx.strokeStyle = t.warn;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.15;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const f = i / 36;
        const tlGyr = f * age * 0.999;
        const z = this.cosmo.zFromLookbackGyr(tlGyr);
        const d = this.cosmo.describePoint({ z });
        const r = (d.properEmitGly / peakProp) * (maxR * 0.62);
        const y = topY + f * spanY;
        if (i === 0) ctx.moveTo(cx + side * r, y);
        else ctx.lineTo(cx + side * r, y);
      }
      ctx.stroke();
    }

    // Central Earth Worldline
    ctx.strokeStyle = t.ok;
    ctx.globalAlpha = 0.45;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, botY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Plot locked target on BOTH the comoving cone (cyan) & proper teardrop (gold) + animated photon!
    if (this.target?.desc) {
      const d = this.target.desc;
      const f = Math.min(1, d.lookbackGyr / age);
      const yT = topY + f * spanY;
      const rCom = (d.comovingGly / maxCom) * maxR;
      const rProp = Math.min(1.1, d.properEmitGly / peakProp) * (maxR * 0.62);

      // Horizontal link showing cosmic expansion from emission to today!
      if (d.z > 0.05) {
        ctx.strokeStyle = t.secondary;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(cx + rProp, yT);
        ctx.lineTo(cx + rCom, yT);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Animated photon sliding from emission point up to Earth NOW!
      const uPhoton = ((now * 0.00055) % 1);
      const fP = f * (1 - uPhoton);
      const tlP = fP * age * 0.999;
      const zP = this.cosmo.zFromLookbackGyr(tlP);
      const dP = this.cosmo.describePoint({ z: zP });
      const rxP = (dP.properEmitGly / peakProp) * (maxR * 0.62);
      const ryP = topY + fP * spanY;

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx + rxP, ryP, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Target dot on Proper Teardrop (where photon was emitted)
      ctx.fillStyle = t.warn;
      ctx.beginPath();
      ctx.arc(cx + rProp, yT, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Target dot on Comoving Cone (where galaxy is NOW)
      ctx.fillStyle = t.accent;
      ctx.beginPath();
      ctx.arc(cx + rCom, yT, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Labels
    ctx.font = '600 8px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.ok;
    ctx.textAlign = 'center';
    ctx.fillText('NOW (EARTH)', cx, 9);
    ctx.fillStyle = t.crit;
    ctx.fillText('BIG BANG (t=0)', cx, h - 3);
    ctx.textAlign = 'left';
  }
}

// ============================================================================
// 2. FOUR SWITCHABLE COSMOLOGICAL DIAGNOSTIC CHARTS
// ============================================================================
export class CosmologyChartsWidget {
  constructor(canvas, cosmo) {
    this.canvas = canvas;
    this.cosmo = cosmo;
    this.mode = 'hubble'; // 'hubble' | 'sfr' | 'expansion' | 'hist'
    this.target = null;
    this.activeLookbackYr = cosmo.ageGyr * 1e9;
    this.histBins = null;
  }

  setMode(mode) {
    this.mode = mode;
    this.draw();
  }

  setTarget(obj) {
    this.target = obj;
    this.draw();
  }

  setActiveLookbackYr(yr) {
    this.activeLookbackYr = yr;
    if (this.mode === 'hist' || this.mode === 'sfr' || this.mode === 'expansion') this.draw();
  }

  updateHistogramData(engine) {
    // 24 logarithmic distance bins from 10^-4 ly to 10^11 ly
    const numBins = 24;
    const minL = -4;
    const maxL = 11;
    const bins = Array.from({ length: numBins }, () => ({
      stars: 0, dso: 0, galaxies: 0, quasars: 0, total: 0,
    }));

    const add = (ly, key) => {
      if (!Number.isFinite(ly) || ly <= 0) return;
      const l = Math.log10(ly);
      const idx = Math.floor(((l - minL) / (maxL - minL)) * numBins);
      if (idx >= 0 && idx < numBins) {
        bins[idx][key]++;
        bins[idx].total++;
      }
    };

    engine.catalogs.stars?.rows?.forEach((r) => add(r[2], 'stars'));
    engine.catalogs.exoplanets?.rows?.forEach((r) => add(r[3], 'stars'));
    engine.catalogs.dso?.rows?.forEach((r) => add(r[5], 'dso'));
    engine.catalogs.galaxies?.rows?.forEach((r) => add((r[3] || 1) * MPC_TO_LY, 'galaxies'));
    engine.catalogs.quasars?.rows?.forEach((r) => add(this.cosmo.comovingDistanceMpc(r[2]) * MPC_TO_LY, 'quasars'));
    engine.enrichedAnchors?.forEach((a) => add(a.desc.comovingLy, 'dso'));

    this.histBins = { bins, minL, maxL };
    if (this.mode === 'hist') this.draw();
  }

  draw() {
    if (!this.canvas) return;
    const { ctx, w, h } = prepCanvas(this.canvas);
    const t = getTheme();

    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, w, h);

    if (this.mode === 'hubble') this._drawHubble(ctx, w, h, t);
    else if (this.mode === 'sfr') this._drawSfr(ctx, w, h, t);
    else if (this.mode === 'expansion') this._drawExpansion(ctx, w, h, t);
    else this._drawHistogram(ctx, w, h, t);
  }

  _drawGrid(ctx, pad, w, h, t) {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 0.8;
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + (ph * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const x = pad.l + (pw * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, pad.t);
      ctx.lineTo(x, h - pad.b);
      ctx.stroke();
    }
    ctx.strokeStyle = t.muted;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();
  }

  _drawHubble(ctx, w, h, t) {
    const pad = { l: 34, r: 10, t: 18, b: 20 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    this._drawGrid(ctx, pad, w, h, t);

    const zMax = 15;
    const dMaxGly = 42;
    const xOf = (z) => pad.l + (Math.min(zMax, z) / zMax) * pw;
    const yOf = (gly) => h - pad.b - (Math.min(dMaxGly, gly) / dMaxGly) * ph;

    // 1. Comoving Distance d_C(z) (cyan)
    const plotCurve = (fn, color, lw = 1.5, dash = []) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const z = (i / 60) * zMax;
        const gly = fn(z);
        const x = xOf(z);
        const y = yOf(gly);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    plotCurve((z) => (this.cosmo.comovingDistanceMpc(z) * MPC_TO_LY) / 1e9, t.accent, 1.7);
    plotCurve((z) => this.cosmo.lookbackTimeGyr(z), t.ok, 1.4, [3, 2]);
    plotCurve((z) => (this.cosmo.angularDiameterMpc(z) * MPC_TO_LY) / 1e9, t.warn, 1.7);

    // Highlight Angular-Diameter Turnaround Peak at z ≈ 1.6!
    const peakZ = 1.6;
    const peakGly = (this.cosmo.angularDiameterMpc(peakZ) * MPC_TO_LY) / 1e9;
    ctx.fillStyle = t.warn;
    ctx.beginPath();
    ctx.arc(xOf(peakZ), yOf(peakGly), 3, 0, Math.PI * 2);
    ctx.fill();

    // Target redshift vertical marker
    if (this.target?.desc && this.target.desc.z > 0.02 && this.target.desc.z <= 20) {
      const tz = Math.min(zMax, this.target.desc.z);
      const tx = xOf(tz);
      ctx.strokeStyle = t.crit;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(tx, pad.t);
      ctx.lineTo(tx, h - pad.b);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Legend & Axes
    ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.accent;
    ctx.fillText('— dC (NOW)', pad.l + 4, 11);
    ctx.fillStyle = t.warn;
    ctx.fillText('— dA (EMIT PEAK z≈1.6)', pad.l + 68, 11);
    ctx.fillStyle = t.ok;
    ctx.fillText('-- t_LB', w - 44, 11);

    ctx.fillStyle = t.dim;
    ctx.fillText('0', pad.l - 10, h - pad.b + 3);
    ctx.fillText(`${dMaxGly}G`, 3, pad.t + 6);
    ctx.fillText('z=0', pad.l, h - 6);
    ctx.fillText('z=5', xOf(5) - 8, h - 6);
    ctx.fillText('z=10', xOf(10) - 10, h - 6);
    ctx.fillText('z=15', w - 26, h - 6);
  }

  _drawSfr(ctx, w, h, t) {
    const pad = { l: 34, r: 10, t: 18, b: 20 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    this._drawGrid(ctx, pad, w, h, t);

    const zMax = 15;
    const sfrMax = 0.145;
    const xOf = (z) => pad.l + (Math.min(zMax, z) / zMax) * pw;
    const ySfr = (val) => h - pad.b - (Math.min(sfrMax, val) / sfrMax) * ph;
    const yXhi = (val) => h - pad.b - val * ph;

    // Filled Madau-Dickinson Cosmic SFR curve
    ctx.beginPath();
    ctx.moveTo(xOf(0), h - pad.b);
    for (let i = 0; i <= 75; i++) {
      const z = (i / 75) * zMax;
      ctx.lineTo(xOf(z), ySfr(madauDickinsonSFR(z)));
    }
    ctx.lineTo(xOf(zMax), h - pad.b);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
    grad.addColorStop(0, 'rgba(255, 176, 0, 0.36)');
    grad.addColorStop(1, 'rgba(255, 176, 0, 0.02)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = t.warn;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 75; i++) {
      const z = (i / 75) * zMax;
      const x = xOf(z);
      const y = ySfr(madauDickinsonSFR(z));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Neutral Hydrogen Reionization Fraction x_HI(z) (Planck 2018)
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    for (let i = 0; i <= 75; i++) {
      const z = (i / 75) * zMax;
      const x = xOf(z);
      const y = yXhi(neutralHydrogenFraction(z));
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Active lookback redshift line
    const activeZ = this.cosmo.zFromLookbackGyr(this.activeLookbackYr / 1e9);
    if (activeZ <= 25) {
      const ax = xOf(Math.min(zMax, activeZ));
      ctx.strokeStyle = t.ok;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ax, pad.t);
      ctx.lineTo(ax, h - pad.b);
      ctx.stroke();
    }

    ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.warn;
    ctx.fillText('— COSMIC SFR (NOON z≈2)', pad.l + 4, 11);
    ctx.fillStyle = t.accent;
    ctx.fillText('-- H I FOG (z_re≈7.7)', w - 108, 11);

    ctx.fillStyle = t.dim;
    ctx.fillText('0.14', 4, pad.t + 6);
    ctx.fillText('0', 18, h - pad.b + 3);
    ctx.fillText('NOW', pad.l, h - 6);
    ctx.fillText('z=2', xOf(2) - 8, h - 6);
    ctx.fillText('z=8', xOf(8) - 8, h - 6);
    ctx.fillText('z=15', w - 26, h - 6);
  }

  _drawExpansion(ctx, w, h, t) {
    const pad = { l: 32, r: 10, t: 18, b: 20 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    this._drawGrid(ctx, pad, w, h, t);

    const pts = this.cosmo.sampleExpansionHistory(60, 36);
    const tMax = Math.max(26, pts[pts.length - 1]?.tGyr || 28);
    const aMax = 3.2;
    const xOf = (tG) => pad.l + (Math.min(tMax, tG) / tMax) * pw;
    const yOf = (a) => h - pad.b - (Math.min(aMax, a) / aMax) * ph;

    // Dark-energy dominance vertical shading (t > ~9.8 Gyr in Planck)
    const deStart = pts.find((p) => p.olFrac > p.omFrac);
    if (deStart) {
      const xDe = xOf(deStart.tGyr);
      ctx.fillStyle = 'rgba(0, 229, 255, 0.06)';
      ctx.fillRect(xDe, pad.t, w - pad.r - xDe, ph);
    }

    // Scale Factor a(t) curve
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = xOf(p.tGyr);
      const y = yOf(p.a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // NOW marker (t = ageGyr, a = 1.0)
    const xNow = xOf(this.cosmo.ageGyr);
    const yNow = yOf(1.0);
    ctx.strokeStyle = t.ok;
    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xNow, pad.t);
    ctx.lineTo(xNow, h - pad.b);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = t.ok;
    ctx.beginPath();
    ctx.arc(xNow, yNow, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.accent;
    ctx.fillText(`a(t) SCALE FACTOR • AGE ${this.cosmo.ageGyr.toFixed(2)} Gyr`, pad.l + 4, 11);
    ctx.fillStyle = t.ok;
    ctx.fillText('NOW (a=1)', Math.min(w - 56, xNow + 4), yNow - 4);
    ctx.fillStyle = t.dim;
    ctx.fillText('a=3', 6, pad.t + 6);
    ctx.fillText('a=0', 6, h - pad.b + 3);
    ctx.fillText('0 Gyr', pad.l, h - 6);
    ctx.fillText(`${Math.round(tMax)} Gyr`, w - 34, h - 6);
  }

  _drawHistogram(ctx, w, h, t) {
    const pad = { l: 30, r: 10, t: 18, b: 20 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    this._drawGrid(ctx, pad, w, h, t);

    if (!this.histBins) {
      ctx.font = '600 9px "SF Mono", Menlo, monospace';
      ctx.fillStyle = t.dim;
      ctx.fillText('INDEXING EMPIRICAL CATALOGS...', pad.l + 10, h * 0.5);
      return;
    }

    const { bins, minL, maxL } = this.histBins;
    const maxLogCount = Math.max(1.5, ...bins.map((b) => Math.log10(1 + b.total)));
    const bw = pw / bins.length;

    bins.forEach((b, i) => {
      if (!b.total) return;
      const frac = Math.log10(1 + b.total) / maxLogCount;
      const bh = frac * ph;
      const x = pad.l + i * bw + 1;
      const y = h - pad.b - bh;
      // Dominant color per bin
      let col = t.accent;
      if (b.quasars >= b.galaxies && b.quasars > b.stars) col = '#c084fc';
      else if (b.galaxies >= b.stars && b.galaxies >= b.dso) col = t.secondary;
      else if (b.dso > b.stars) col = '#ff6ca8';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(x, y, Math.max(2, bw - 2), bh);
    });
    ctx.globalAlpha = 1;

    // Active horizon line
    const desc = this.cosmo.describePoint({
      z: this.activeLookbackYr > 5e6 ? this.cosmo.zFromLookbackGyr(this.activeLookbackYr / 1e9) : null,
      distLy: this.activeLookbackYr,
    });
    const logD = Math.log10(Math.max(1e-4, desc.comovingLy));
    const hx = pad.l + Math.max(0, Math.min(1, (logD - minL) / (maxL - minL))) * pw;
    ctx.strokeStyle = t.ok;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx, pad.t);
    ctx.lineTo(hx, h - pad.b);
    ctx.stroke();

    ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.accent;
    ctx.fillText('EMPIRICAL LOG-DISTANCE CENSUS (15 DECADES)', pad.l + 4, 11);
    ctx.fillStyle = t.dim;
    ctx.fillText('10⁻⁴', pad.l, h - 6);
    ctx.fillText('1 kly', pad.l + pw * 0.45, h - 6);
    ctx.fillText('10 Mly', pad.l + pw * 0.72, h - 6);
    ctx.fillText('CMB', w - 24, h - 6);
  }
}

// ============================================================================
// 3. SYNCHRONIZED 4-D COSMIC TIME & HORIZON TIMELINE SCRUBBER
// ============================================================================
export class CosmicTimelineStrip {
  constructor({ canvas, cosmo, onScrub }) {
    this.canvas = canvas;
    this.cosmo = cosmo;
    this.onScrub = onScrub;
    this.lookbackYr = cosmo.ageGyr * 1e9;
    this.dragging = false;
    this._bindEvents();
    this.draw();
  }

  setLookbackYr(yr) {
    this.lookbackYr = Math.max(0, Math.min(this.cosmo.ageGyr * 1e9, yr));
    this.draw();
  }

  _bindEvents() {
    const scrubAt = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const padL = 14;
      const padR = 14;
      const u = Math.max(0, Math.min(1, (clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)));
      const yr = timelineNormToLookbackYr(u, this.cosmo.ageGyr);
      this.lookbackYr = yr;
      this.draw();
      this.onScrub?.(yr);
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.canvas.setPointerCapture?.(e.pointerId);
      scrubAt(e.clientX);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      scrubAt(e.clientX);
    });
    const end = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      try { this.canvas.releasePointerCapture?.(e.pointerId); } catch {}
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  draw() {
    if (!this.canvas) return;
    const { ctx, w, h } = prepCanvas(this.canvas);
    const t = getTheme();

    ctx.fillStyle = 'rgba(3, 8, 17, 0.92)';
    ctx.fillRect(0, 0, w, h);

    const padL = 14;
    const padR = 14;
    const plotW = w - padL - padR;
    const topY = 8;
    const botY = h - 16;
    const plotH = botY - topY;
    const age = this.cosmo.ageGyr;

    // 1. Background Cosmic Star Formation Rate (Madau-Dickinson) curve across the 4-D timeline!
    ctx.beginPath();
    ctx.moveTo(padL, botY);
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const yr = timelineNormToLookbackYr(u, age);
      const z = yr > 5e6 ? this.cosmo.zFromLookbackGyr(yr / 1e9) : 0;
      const sfr = z < 25 ? madauDickinsonSFR(z) : 0;
      const y = botY - Math.min(1, sfr / 0.14) * plotH * 0.85;
      ctx.lineTo(padL + u * plotW, y);
    }
    ctx.lineTo(padL + plotW, botY);
    ctx.closePath();
    const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
    grad.addColorStop(0.0, 'rgba(0, 255, 156, 0.14)');
    grad.addColorStop(0.45, 'rgba(0, 229, 255, 0.18)');
    grad.addColorStop(0.78, 'rgba(255, 176, 0, 0.30)');
    grad.addColorStop(0.95, 'rgba(255, 59, 107, 0.32)');
    grad.addColorStop(1.0, 'rgba(255, 110, 64, 0.42)');
    ctx.fillStyle = grad;
    ctx.fill();

    // 2. Milestone ticks along the non-linear 4-D axis
    const ticks = [
      { yr: 0, lbl: 'NOW' },
      { yr: 1e3, lbl: '1 kyr' },
      { yr: 1e5, lbl: 'MW' },
      { yr: 6.6e7, lbl: 'DINO 66M' },
      { yr: 1e9, lbl: '1 Gyr' },
      { yr: 4.54e9, lbl: 'EARTH 4.5G' },
      { yr: 10.5e9, lbl: 'NOON z≈2' },
      { yr: 13.0e9, lbl: 'REION' },
      { yr: age * 1e9, lbl: 'CMB' },
    ];

    ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    for (const tk of ticks) {
      if (tk.yr > age * 1e9 * 1.001) continue;
      const u = lookbackYrToTimelineNorm(tk.yr, age);
      const x = padL + u * plotW;
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, botY - 5);
      ctx.lineTo(x, botY + 2);
      ctx.stroke();

      ctx.fillStyle = tk.lbl === 'CMB' ? t.crit : tk.lbl.startsWith('JWST') ? t.warn : t.dim;
      const tx = Math.max(padL + 12, Math.min(w - padR - 12, x));
      ctx.fillText(tk.lbl, tx, h - 4);
    }

    // 3. Active Horizon Scrub Playhead!
    const activeU = lookbackYrToTimelineNorm(this.lookbackYr, age);
    const px = padL + activeU * plotW;

    // Illuminated active range bar
    ctx.fillStyle = t.accent;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(padL, botY - 3, Math.max(0, px - padL), 3);
    ctx.globalAlpha = 1;

    // Vertical laser needle
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, 2);
    ctx.lineTo(px, botY + 1);
    ctx.stroke();

    // Diamond scrub handle
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, topY - 2);
    ctx.lineTo(px + 5.5, topY + 4);
    ctx.lineTo(px, topY + 10);
    ctx.lineTo(px - 5.5, topY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Compact live readout pill next to needle
    const zVal = this.lookbackYr > 5e6 ? this.cosmo.zFromLookbackGyr(this.lookbackYr / 1e9) : 0;
    const zStr = zVal > 900 ? ' · CMB z=1090' : zVal >= 0.01 ? ` · z=${formatRedshift(zVal)}` : '';
    const tag = `${formatLookbackYr(this.lookbackYr)}${zStr}`;
    ctx.font = '700 9px "SF Mono", Menlo, monospace';
    const tw = ctx.measureText(tag).width + 10;
    const pillX = px + tw + 12 > w - padR ? px - tw - 8 : px + 8;
    ctx.fillStyle = 'rgba(4, 14, 28, 0.9)';
    ctx.fillRect(pillX, 3, tw, 13);
    ctx.strokeStyle = t.accent;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(pillX, 3, tw, 13);
    ctx.fillStyle = t.text;
    ctx.textAlign = 'left';
    ctx.fillText(tag, pillX + 5, 12);
  }
}
