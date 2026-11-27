// ============================================================================
// LIGHTCONE // SLIDE-IN SPECTRA, RELATIVITY SANDBOX & MULTI-WAVELENGTH SKY LAB
// ============================================================================
// Interactive astrophysical laboratory drawer ('S' key):
//  1. Live Cosmological Redshift & Atomic Spectral Line Simulator (UV -> Visible -> JWST IR -> ALMA)
//  2. Live Multi-Wavelength Real Sky Survey Cutout (CDS Aladin HiPS2FITS: DSS2 / 2MASS / WISE / Planck)
//  3. Cosmic Expansion Box (a = 1/(1+z)) & CMB Ambient Blackbody Glow T(z)
//  4. Interactive FLRW Cosmology Sandbox (H0, Om, Ol sliders + Planck / SH0ES / EdS / Milne presets)

import {
  COSMOLOGY_PRESETS,
  MPC_TO_LY,
  T_CMB_0,
  formatDistanceLy,
  formatLookbackYr,
  formatRA,
  formatDec,
  formatRedshift,
} from './cosmology.js';

// Rest-frame iconic astrophysical emission/absorption spectral lines (nm)
const SPECTRAL_LINES = [
  { id: 'Lyα', name: 'Lyman-α (H I)', nm: 121.567, color: '#a78bfa' },
  { id: 'C IV', name: 'Carbon IV', nm: 154.9, color: '#818cf8' },
  { id: 'Mg II', name: 'Magnesium II', nm: 279.8, color: '#60a5fa' },
  { id: '[O II]', name: 'Oxygen II', nm: 372.7, color: '#38bdf8' },
  { id: 'Hβ', name: 'Balmer Hβ', nm: 486.1, color: '#2dd4bf' },
  { id: '[O III]', name: 'Oxygen III', nm: 500.7, color: '#34d399' },
  { id: 'Hα', name: 'Balmer Hα', nm: 656.3, color: '#fb7185' },
  { id: 'Paα', name: 'Paschen-α', nm: 1875.1, color: '#f59e0b' },
];

// Astronomical telescope passbands (nm)
const BANDS = [
  { label: 'HST UV/OPT', minNm: 115, maxNm: 950, col: 'rgba(56, 189, 248, 0.16)', txt: '#38bdf8' },
  { label: 'JWST NIRCam', minNm: 600, maxNm: 5000, col: 'rgba(255, 176, 0, 0.18)', txt: '#ffb000' },
  { label: 'JWST MIRI', minNm: 5000, maxNm: 28000, col: 'rgba(255, 77, 109, 0.16)', txt: '#ff4d6d' },
];

// Multi-wavelength CDS Aladin HiPS sky survey endpoints (public, zero API key!)
const SKY_SURVEYS = {
  dss2: {
    id: 'dss2',
    label: 'DSS2 OPTICAL',
    hips: 'CDS/P/DSS2/color',
    band: 'Visible Light (400–700 nm)',
  },
  twomass: {
    id: 'twomass',
    label: '2MASS NIR',
    hips: 'CDS/P/2MASS/color',
    band: 'Near-Infrared JHK (1.2–2.2 μm)',
  },
  allwise: {
    id: 'allwise',
    label: 'ALLWISE IR',
    hips: 'CDS/P/allWISE/color',
    band: 'Mid-Infrared (3.4–22 μm)',
  },
  planck: {
    id: 'planck',
    label: 'PLANCK CMB',
    hips: 'CDS/P/PLANCK/R2/HFI/color',
    band: 'Microwave / Sub-mm (353–857 GHz)',
  },
};

// Convert wavelength (380..750 nm) to visible rainbow CSS color
function visibleNmToRgb(nm) {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm >= 440 && nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm >= 490 && nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm >= 510 && nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm >= 580 && nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm >= 645 && nm <= 750) { r = 1; }
  const edge = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (750 - nm) / 50 : 1;
  return `rgb(${Math.round(r * edge * 255)}, ${Math.round(g * edge * 255)}, ${Math.round(b * edge * 255)})`;
}

// Approximate blackbody temperature K -> RGB color for CMB ambient universe glow!
function kelvinToCss(K) {
  if (K < 500) return '#050812'; // Microwave / invisible dark infrared
  const temp = Math.min(40000, Math.max(800, K)) / 100;
  let r, g, b;
  if (temp <= 66) {
    r = 255;
    g = Math.max(0, Math.min(255, 99.4708 * Math.log(temp) - 161.1196));
    b = temp <= 19 ? 0 : Math.max(0, Math.min(255, 138.5177 * Math.log(temp - 10) - 305.0448));
  } else {
    r = Math.max(0, Math.min(255, 329.6987 * Math.pow(temp - 60, -0.1332)));
    g = Math.max(0, Math.min(255, 288.1222 * Math.pow(temp - 60, -0.0755)));
    b = 255;
  }
  const glow = Math.min(1, (K - 500) / 1400);
  return `rgb(${Math.round(r * glow)}, ${Math.round(g * glow)}, ${Math.round(b * glow)})`;
}

export class SpectraRelativityLab {
  constructor({ drawerEl, cosmo, onCosmologyChange, onClick, onLog }) {
    this.drawer = drawerEl;
    this.cosmo = cosmo;
    this.onCosmologyChange = onCosmologyChange;
    this.onClick = onClick;
    this.onLog = onLog;

    this.isOpen = false;
    this.target = null;
    this.simZ = 14.32;
    this.surveyId = 'dss2';
    this.fovDeg = 0.25;
    this.customWidth = null;

    this._cacheEls();
    this._bindEvents();
    this._syncSandboxControls();
    this._renderAll();
  }

  _cacheEls() {
    const q = (id) => document.getElementById(id);
    this.elTitle = q('labTitle');
    this.elSub = q('labSub');
    this.elSpectrumCanvas = q('labSpectrumCanvas');
    this.elZSlider = q('labZSlider');
    this.elZVal = q('labZVal');
    this.elStretchVal = q('labStretchVal');
    this.elLyaVal = q('labLyaVal');
    this.elRecVal = q('labRecVal');
    this.elTempVal = q('labTempVal');
    this.elTempSwatch = q('labTempSwatch');
    this.elBoxCanvas = q('labScaleCanvas');

    this.elSkyImg = q('labSkyImg');
    this.elSkyStatus = q('labSkyStatus');
    this.elSkyBand = q('labSkyBand');
    this.elSurveyRow = q('labSurveyRow');
    this.elFovRow = q('labFovRow');

    this.elPresetRow = q('labCosmoPresetRow');
    this.elH0 = q('labH0Slider');
    this.elOm = q('labOmSlider');
    this.elOl = q('labOlSlider');
    this.elH0Val = q('labH0Val');
    this.elOmVal = q('labOmVal');
    this.elOlVal = q('labOlVal');
    this.elCosmoReadout = q('labCosmoReadout');
    this.elResizer = q('labResizer');
  }

  _bindEvents() {
    document.getElementById('btnCloseLab')?.addEventListener('click', () => this.close());
    document.getElementById('btnExpandLab')?.addEventListener('click', () => {
      this.drawer.classList.toggle('is-expanded');
      this.onClick?.();
      setTimeout(() => this._renderAll(), 220);
    });

    // Redshift slider (non-linear 0..1000 -> z in 0..1090)
    this.elZSlider?.addEventListener('input', () => {
      const u = Number(this.elZSlider.value) / 1000;
      this.simZ = u < 0.01 ? 0 : Math.pow(10, u * Math.log10(1091)) - 1;
      this._renderAll();
    });

    // Sync to locked target button
    document.getElementById('btnLabSyncTarget')?.addEventListener('click', () => {
      if (this.target?.desc) {
        this.setRedshift(this.target.desc.z);
        this.onClick?.();
      }
    });

    // Survey switcher
    this.elSurveyRow?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-survey]');
      if (!btn) return;
      this.surveyId = btn.dataset.survey;
      for (const b of this.elSurveyRow.querySelectorAll('[data-survey]')) {
        b.classList.toggle('active', b === btn);
      }
      this.onClick?.();
      this._loadSkyCutout();
    });

    // FOV switcher
    this.elFovRow?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fov]');
      if (!btn) return;
      this.fovDeg = Number(btn.dataset.fov) || 0.25;
      for (const b of this.elFovRow.querySelectorAll('[data-fov]')) {
        b.classList.toggle('active', b === btn);
      }
      this.onClick?.();
      this._loadSkyCutout();
    });

    // FLRW Cosmology Presets
    this.elPresetRow?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cosmo]');
      if (!btn) return;
      const preset = COSMOLOGY_PRESETS[btn.dataset.cosmo];
      if (!preset) return;
      this.applyPreset(preset.id);
    });

    // Live FLRW Parameter Sliders
    const onParamSlide = () => {
      const H0 = Number(this.elH0.value);
      const Om = Number(this.elOm.value);
      const Ol = Number(this.elOl.value);
      this.cosmo.setParams({ id: 'custom', name: 'Custom FLRW Sandbox', H0, Om, Ol });
      this._syncSandboxControls();
      this._renderAll();
      this.onCosmologyChange?.();
    };
    this.elH0?.addEventListener('input', onParamSlide);
    this.elOm?.addEventListener('input', onParamSlide);
    this.elOl?.addEventListener('input', onParamSlide);

    // Drawer left-edge resizer
    this.elResizer?.addEventListener('dblclick', () => {
      this.drawer.style.removeProperty('--lab-w');
      this.drawer.classList.remove('is-expanded');
      setTimeout(() => this._renderAll(), 120);
    });
    this.elResizer?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.elResizer.setPointerCapture(e.pointerId);
      const startX = e.clientX;
      const startW = this.drawer.getBoundingClientRect().width;
      const onMove = (ev) => {
        const nextW = Math.round(Math.max(360, Math.min(820, startW + (startX - ev.clientX))));
        this.drawer.style.setProperty('--lab-w', `${nextW}px`);
        this._renderAll();
      };
      const onUp = (ev) => {
        try { this.elResizer.releasePointerCapture(ev.pointerId); } catch {}
        this.elResizer.removeEventListener('pointermove', onMove);
        this.elResizer.removeEventListener('pointerup', onUp);
      };
      this.elResizer.addEventListener('pointermove', onMove);
      this.elResizer.addEventListener('pointerup', onUp);
    });
  }

  open(target = null) {
    this.isOpen = true;
    this.drawer.classList.add('open');
    document.getElementById('btnOpenLab')?.classList.add('active');
    if (target) this.setTarget(target);
    else this._renderAll();
    setTimeout(() => this._renderAll(), 180);
  }

  close() {
    this.isOpen = false;
    this.drawer.classList.remove('open');
    document.getElementById('btnOpenLab')?.classList.remove('active');
  }

  toggle(target = null) {
    if (this.isOpen) this.close();
    else this.open(target);
  }

  applyPreset(presetId) {
    const preset = COSMOLOGY_PRESETS[presetId];
    if (!preset) return;
    this.cosmo.setParams(preset);
    this._syncSandboxControls();
    this._renderAll();
    this.onCosmologyChange?.();
    this.onClick?.();
    this.onLog?.('INFO', `FLRW METRIC SET TO ${preset.name.toUpperCase()} (H0=${preset.H0}, Ωm=${preset.Om}, ΩΛ=${preset.Ol}, AGE=${this.cosmo.ageGyr.toFixed(2)} Gyr).`);
  }

  setTarget(obj) {
    this.target = obj;
    if (!obj) return;
    if (this.elTitle) this.elTitle.textContent = obj.name.toUpperCase();
    if (this.elSub) {
      this.elSub.textContent = `${formatRA(obj.ra)} · ${formatDec(obj.dec)} · ${obj.scaleTag || obj.category}`;
    }
    this.setRedshift(obj.desc?.z || 0);
    if (this.isOpen) this._loadSkyCutout();
  }

  setRedshift(z) {
    this.simZ = Math.max(0, Math.min(1090, Number(z) || 0));
    if (this.elZSlider) {
      const u = Math.log10(1 + this.simZ) / Math.log10(1091);
      this.elZSlider.value = String(Math.round(Math.max(0, Math.min(1000, u * 1000))));
    }
    this._renderAll();
  }

  _syncSandboxControls() {
    if (this.elH0) this.elH0.value = String(this.cosmo.H0);
    if (this.elOm) this.elOm.value = String(this.cosmo.Om);
    if (this.elOl) this.elOl.value = String(this.cosmo.Ol);
    if (this.elH0Val) this.elH0Val.textContent = `${this.cosmo.H0.toFixed(1)}`;
    if (this.elOmVal) this.elOmVal.textContent = `${this.cosmo.Om.toFixed(3)}`;
    if (this.elOlVal) this.elOlVal.textContent = `${this.cosmo.Ol.toFixed(3)}`;

    if (this.elPresetRow) {
      for (const b of this.elPresetRow.querySelectorAll('[data-cosmo]')) {
        b.classList.toggle('active', b.dataset.cosmo === this.cosmo.id);
      }
    }
    if (this.elCosmoReadout) {
      const evTxt = Number.isFinite(this.cosmo.eventHorizonGly)
        ? `${this.cosmo.eventHorizonGly.toFixed(1)} Gly`
        : '∞ (NO Λ)';
      this.elCosmoReadout.innerHTML =
        `<span>AGE <b>${this.cosmo.ageGyr.toFixed(2)} Gyr</b></span>` +
        `<span>HORIZON <b>${this.cosmo.particleHorizonGly.toFixed(1)} Gly</b></span>` +
        `<span>EVENT HOR <b>${evTxt}</b></span>` +
        `<span>Ωk <b>${this.cosmo.Ok >= 0 ? '+' : ''}${this.cosmo.Ok.toFixed(3)}</b></span>`;
    }
  }

  _loadSkyCutout() {
    if (!this.target || !this.elSkyImg) return;
    const survey = SKY_SURVEYS[this.surveyId] || SKY_SURVEYS.dss2;
    if (this.elSkyBand) this.elSkyBand.textContent = survey.band;

    // Solar System planets/probes move rapidly across sky so show deep-sky coordinates notice
    const fov = this.surveyId === 'planck' ? Math.max(8, this.fovDeg * 24) : this.fovDeg;
    const ra = this.target.ra.toFixed(5);
    const dec = this.target.dec.toFixed(5);

    // Use local Vite proxy first (/hips-proxy -> alasky.cds.unistra.fr) for seamless CORS-free imagery
    const url = `/hips-proxy/hips-image-services/hips2fits?hips=${encodeURIComponent(survey.hips)}&width=320&height=220&fov=${fov}&projection=TAN&coordsys=icrs&ra=${ra}&dec=${dec}&format=jpg`;

    if (this.elSkyStatus) this.elSkyStatus.textContent = `STREAMING ${survey.label} (${fov}° FOV)...`;
    this.elSkyImg.classList.add('loading');

    const img = new Image();
    img.onload = () => {
      this.elSkyImg.src = url;
      this.elSkyImg.classList.remove('loading');
      if (this.elSkyStatus) {
        this.elSkyStatus.textContent = `${survey.label} · FOV ${fov < 1 ? `${(fov * 60).toFixed(0)}'` : `${fov.toFixed(1)}°`} · CDS ALADIN HiPS`;
      }
    };
    img.onerror = () => {
      // Fallback direct URL if running static build outside Vite dev proxy
      const directUrl = `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=${encodeURIComponent(survey.hips)}&width=320&height=220&fov=${fov}&projection=TAN&coordsys=icrs&ra=${ra}&dec=${dec}&format=jpg`;
      if (this.elSkyImg.src !== directUrl) {
        this.elSkyImg.src = directUrl;
      }
      this.elSkyImg.classList.remove('loading');
      if (this.elSkyStatus) this.elSkyStatus.textContent = `${survey.label} · DIRECT ALADIN FEED`;
    };
    img.src = url;
  }

  _renderAll() {
    this._updateRelativityReadouts();
    this._drawSpectrumCanvas();
    this._drawScaleBoxCanvas();
  }

  _updateRelativityReadouts() {
    const z = this.simZ;
    const d = this.cosmo.describePoint({ z });
    const lyaObsNm = 121.567 * (1 + z);

    if (this.elZVal) this.elZVal.textContent = `z = ${formatRedshift(z)}`;
    if (this.elStretchVal) this.elStretchVal.textContent = `${(1 + z).toFixed(z < 10 ? 2 : 1)}×`;
    if (this.elLyaVal) {
      this.elLyaVal.textContent = lyaObsNm < 1000
        ? `${lyaObsNm.toFixed(0)} nm`
        : lyaObsNm < 1e6
          ? `${(lyaObsNm / 1000).toFixed(2)} μm`
          : `${(lyaObsNm / 1e6).toFixed(2)} mm`;
    }
    if (this.elRecVal) {
      this.elRecVal.textContent = `${d.recessionVoverC.toFixed(2)} c${d.recessionVoverC > 1 ? ' (SUPERLUMINAL)' : ''}`;
      this.elRecVal.classList.toggle('accent-crit', d.recessionVoverC > 1);
    }
    const tempK = T_CMB_0 * (1 + z);
    if (this.elTempVal) {
      this.elTempVal.textContent = tempK < 100 ? `${tempK.toFixed(1)} K` : `${Math.round(tempK).toLocaleString()} K`;
    }
    if (this.elTempSwatch) {
      this.elTempSwatch.style.background = kelvinToCss(tempK);
      this.elTempSwatch.style.boxShadow = tempK > 700 ? `0 0 12px ${kelvinToCss(tempK)}` : 'none';
    }
  }

  _drawSpectrumCanvas() {
    if (!this.elSpectrumCanvas) return;
    const rect = this.elSpectrumCanvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 360));
    const h = Math.max(120, Math.round(rect.height || 148));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.elSpectrumCanvas.width !== Math.round(w * dpr) || this.elSpectrumCanvas.height !== Math.round(h * dpr)) {
      this.elSpectrumCanvas.width = Math.round(w * dpr);
      this.elSpectrumCanvas.height = Math.round(h * dpr);
    }
    const ctx = this.elSpectrumCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, w, h);

    // Log wavelength axis: 80 nm (Far-UV) -> 30,000 nm (30 μm Mid-IR, JWST MIRI)
    const minLog = Math.log10(80);
    const maxLog = Math.log10(30000);
    const padL = 10;
    const padR = 10;
    const pw = w - padL - padR;
    const xOfNm = (nm) => {
      const l = Math.log10(Math.max(80, Math.min(30000, nm)));
      return padL + ((l - minLog) / (maxLog - minLog)) * pw;
    };

    // 1. Instrument passbands backdrop (HST / JWST NIRCam / JWST MIRI)
    ctx.font = '600 8px "SF Mono", Menlo, monospace';
    for (const b of BANDS) {
      const x1 = xOfNm(b.minNm);
      const x2 = xOfNm(b.maxNm);
      ctx.fillStyle = b.col;
      ctx.fillRect(x1, 14, x2 - x1, h - 32);
      ctx.fillStyle = b.txt;
      ctx.fillText(b.label, x1 + 3, 23);
    }

    // 2. True Visible Rainbow Spectrum Strip (380 - 750 nm)
    const visX1 = xOfNm(380);
    const visX2 = xOfNm(750);
    for (let x = Math.floor(visX1); x <= Math.ceil(visX2); x++) {
      const u = (x - padL) / pw;
      const nm = Math.pow(10, minLog + u * (maxLog - minLog));
      ctx.fillStyle = visibleNmToRgb(nm);
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x, 30, 1.5, 16);
      ctx.fillRect(x, 88, 1.5, 16);
    }
    ctx.globalAlpha = 1;

    // Rest-frame & Observed-frame bar frames
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, 30, pw, 16);
    ctx.strokeRect(padL, 88, pw, 16);

    ctx.fillStyle = '#9dbbd4';
    ctx.fillText('REST FRAME (EMITTED)', padL + 4, 11);
    ctx.fillText(`OBSERVED AT EARTH (λ × ${(1 + this.simZ).toFixed(2)})`, padL + 4, 83);

    // 3. Plot Real Spectral Lines + Relativistic Shift Vectors!
    const stretch = 1 + this.simZ;
    for (const line of SPECTRAL_LINES) {
      const x0 = xOfNm(line.nm);
      const obsNm = line.nm * stretch;
      const inRange = obsNm <= 30000;
      const x1 = xOfNm(Math.min(30000, obsNm));

      // Rest-frame line
      ctx.strokeStyle = line.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x0, 28);
      ctx.lineTo(x0, 48);
      ctx.stroke();

      // Diagonal shift vector arrow
      ctx.strokeStyle = line.color;
      ctx.globalAlpha = inRange ? 0.58 : 0.22;
      ctx.lineWidth = 1;
      ctx.setLineDash(inRange ? [] : [2, 2]);
      ctx.beginPath();
      ctx.moveTo(x0, 48);
      ctx.lineTo(x1, 88);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      if (inRange) {
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1, 86);
        ctx.lineTo(x1, 108);
        ctx.stroke();
      }

      // Label key lines cleanly
      if (line.id === 'Lyα' || line.id === '[O III]' || line.id === 'Hα') {
        ctx.fillStyle = line.color;
        ctx.fillText(line.id, Math.max(padL, x0 - 8), 57);
        if (inRange) {
          ctx.fillText(line.id, Math.max(padL, Math.min(w - 28, x1 - 8)), 118);
        }
      }
    }

    // Wavelength axis ticks
    ctx.fillStyle = '#6f92ae';
    for (const [nm, lbl] of [[100, '100nm UV'], [400, '400nm'], [700, '700nm'], [2000, '2μm'], [5000, '5μm'], [20000, '20μm']]) {
      const x = xOfNm(nm);
      ctx.fillText(lbl, Math.min(w - 30, Math.max(padL, x - 12)), h - 4);
    }
  }

  _drawScaleBoxCanvas() {
    if (!this.elBoxCanvas) return;
    const rect = this.elBoxCanvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 160));
    const h = Math.max(66, Math.round(rect.height || 76));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.elBoxCanvas.width !== Math.round(w * dpr) || this.elBoxCanvas.height !== Math.round(h * dpr)) {
      this.elBoxCanvas.width = Math.round(w * dpr);
      this.elBoxCanvas.height = Math.round(h * dpr);
    }
    const ctx = this.elBoxCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#030812';
    ctx.fillRect(0, 0, w, h);

    const a = 1 / (1 + this.simZ);
    const maxBox = Math.min(h - 22, 46);
    const emitBox = Math.max(3, maxBox * Math.pow(a, 0.45)); // Visual compressed scale so z=14 still readable

    const drawWireCube = (cx, cy, s, color) => {
      const d = s * 0.28;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - s / 2, cy - s / 2, s, s);
      ctx.globalAlpha = 0.5;
      ctx.strokeRect(cx - s / 2 + d, cy - s / 2 - d, s, s);
      ctx.beginPath();
      ctx.moveTo(cx - s / 2, cy - s / 2); ctx.lineTo(cx - s / 2 + d, cy - s / 2 - d);
      ctx.moveTo(cx + s / 2, cy - s / 2); ctx.lineTo(cx + s / 2 + d, cy - s / 2 - d);
      ctx.moveTo(cx - s / 2, cy + s / 2); ctx.lineTo(cx - s / 2 + d, cy + s / 2 - d);
      ctx.moveTo(cx + s / 2, cy + s / 2); ctx.lineTo(cx + s / 2 + d, cy + s / 2 - d);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const cy = h * 0.52;
    drawWireCube(w * 0.24, cy, emitBox, '#ffb000');
    drawWireCube(w * 0.74, cy, maxBox, '#00e5ff');

    // Expansion arrow
    ctx.strokeStyle = '#7fa6c4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.40, cy);
    ctx.lineTo(w * 0.56, cy);
    ctx.stroke();
    ctx.fillStyle = '#7fa6c4';
    ctx.font = '600 8px "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`a=${a.toFixed(a < 0.01 ? 4 : 3)}`, w * 0.24, h - 4);
    ctx.fillText('a=1.000 (NOW)', w * 0.74, h - 4);
    ctx.fillText('SPACE', w * 0.48, cy - 5);
    ctx.textAlign = 'left';
  }
}
