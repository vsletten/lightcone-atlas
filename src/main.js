// ============================================================================
// LIGHTCONE // 4-D OBSERVABLE UNIVERSE ATLAS — MAIN CONTROLLER & CLI
// ============================================================================

import {
  COSMOLOGY_PRESETS,
  CosmologyEngine,
  MPC_TO_LY,
  escapeHtml,
  formatDec,
  formatDistanceLy,
  formatLookbackYr,
  formatRA,
  formatRedshift,
  lookbackYrToTimelineNorm,
  timelineNormToLookbackYr,
} from './cosmology.js';
import { COSMIC_ANCHORS } from './data/anchors.js';
import {
  SCALE_BOOKMARKS,
  getCosmicEra,
  getEarthSynchronicity,
  neutralHydrogenFraction,
} from './data/cosmicHistory.js';
import { UniverseEngine } from './universeEngine.js';
import {
  CosmicTimelineStrip,
  CosmologyChartsWidget,
  SpacetimeRadarWidget,
} from './widgets.js';
import { SpectraRelativityLab } from './spectraLab.js';
import { PanelLayoutManager } from './panelLayout.js';
import { sfx } from './audio.js';

// ============================================================================
// BOOTSTRAP STATE
// ============================================================================
const STORAGE_PREFS = 'lightcone-prefs-v1';
const cosmo = new CosmologyEngine(COSMOLOGY_PRESETS.planck2018);

const state = {
  filter: 'ALL',
  search: '',
  theme: 'cosmos',
  leftCollapsed: false,
  rightCollapsed: false,
  prePilotLeft: false,
  prePilotRight: false,
  canopyVisible: true,
  canopyMode: 'full',
  cinemaPlaying: false,
  cinemaDir: 1,
  activeBookmarkIdx: SCALE_BOOKMARKS.length - 1,
  cmdHistory: [],
  cmdHistoryIdx: -1,
};

// DOM References
const $ = (id) => document.getElementById(id);
const opsGrid = $('opsGrid');
const leftCol = $('leftCol');
const rightCol = $('rightCol');
const mapStage = $('mapStage');
const glCanvas = $('cosmosGlCanvas');
const hudCanvas = $('cosmosHudCanvas');
const tooltipEl = $('mapTooltip');
const logFeed = $('logFeed');

// ============================================================================
// OBSERVATORY LOG HELPER
// ============================================================================
function appendLog(level, msg) {
  if (!logFeed) return;
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  const row = document.createElement('div');
  row.className = 'log-row';
  row.innerHTML = `<span class="log-ts">${ts}</span><span class="log-lvl ${level}">${level}</span><span class="log-msg">${escapeHtml(msg)}</span>`;
  logFeed.prepend(row);
  while (logFeed.children.length > 80) logFeed.removeChild(logFeed.lastChild);
}

// ============================================================================
// INITIALIZE 4-D UNIVERSE ENGINE & WIDGETS
// ============================================================================
let selectedTarget = null;

const engine = new UniverseEngine({
  stageEl: mapStage,
  glCanvas,
  hudCanvas,
  canopyEl: $('falconCanopy'),
  leftMfdCanvas: $('cockpitLeftMfd'),
  rightMfdCanvas: $('cockpitRightMfd'),
  cosmology: cosmo,
  anchors: COSMIC_ANCHORS,
  onSelectObject: (obj) => selectTarget(obj, { fly: false }),
  onHoverObject: (obj, sx, sy) => renderHoverTooltip(obj, sx, sy),
  onCursorSky: (sky) => {
    const el = $('coordReadout');
    if (el && sky) {
      const raShort = formatRA(sky.ra).slice(0, 7);
      const decShort = formatDec(sky.dec).slice(0, 8);
      el.textContent = `RA ${raShort} DEC ${decShort} // l=${sky.l.toFixed(1)}° b=${sky.b >= 0 ? '+' : '−'}${Math.abs(sky.b).toFixed(1)}°`;
    }
  },
  onShipTelemetry: (tel) => {
    // Live 4-D Position-Coupled Chronometer: moving outward in space moves backward in time!
    applyActiveLookback(tel.shipLookbackYr, { fromShip: true });
    const lockBtn = $('btnPointerLock');
    if (lockBtn) {
      const locked = engine.pilot.pointerLocked;
      lockBtn.classList.toggle('active', locked);
      lockBtn.textContent = locked ? 'MOUSE LOCKED (ESC)' : 'MOUSE LOOK';
    }
  },
  onWarpChange: (engaging, obj) => {
    if (engaging) {
      sfx.warpEngage();
      if (obj) appendLog('OK', `HYPERDRIVE ENGAGED — WARPING TO ${obj.name.toUpperCase()} (${formatDistanceLy(obj.desc.comovingLy)}).`);
    } else {
      sfx.warpDisengage();
    }
  },
  onFps: (fps) => {
    const el = $('fpsReadout');
    if (el) el.textContent = `${fps} FPS`;
  },
});

const radarWidget = new SpacetimeRadarWidget($('radarCanvas'), cosmo);
const chartsWidget = new CosmologyChartsWidget($('chartCanvas'), cosmo);

if (engine.bodies) {
  engine.bodies.onManifestLoaded = (manifest) => {
    appendLog('OK', `MOUNTED ${manifest.totalBodies} NASA ORBITAL MAPS & ${manifest.totalDso} OBSERVATORY DSO PLATES.`);
    if (selectedTarget) updateDossier(selectedTarget);
  };
}

const timelineStrip = new CosmicTimelineStrip({
  canvas: $('timelineCanvas'),
  cosmo,
  onScrub: (yr) => {
    stopCinema();
    applyActiveLookback(yr, { fromScrub: true });
  },
});

const spectraLab = new SpectraRelativityLab({
  drawerEl: $('spectraDrawer'),
  cosmo,
  onCosmologyChange: () => {
    engine.onCosmologyChanged();
    $('cosmoModelMeta').textContent = cosmo.id === 'custom' ? 'CUSTOM FLRW' : (COSMOLOGY_PRESETS[cosmo.id]?.shortName || 'FLRW');
    applyActiveLookback(Math.min(engine.activeLookbackYr, cosmo.ageGyr * 1e9));
    if (selectedTarget) {
      const updated = engine.enrichedAnchors.find((a) => a.id === selectedTarget.id) || selectedTarget;
      updateDossier(updated);
    }
    chartsWidget.draw();
    radarWidget.draw();
    timelineStrip.draw();
  },
  onClick: () => sfx.click(),
  onLog: (lvl, msg) => appendLog(lvl, msg),
});

const panelLayout = new PanelLayoutManager({
  opsGrid,
  leftCol,
  rightCol,
  onResize: () => handleResize(),
  onClick: () => sfx.click(),
  onLog: (lvl, msg) => appendLog(lvl, msg),
});

// ============================================================================
// LOAD REAL EMPIRICAL ASTRONOMICAL CATALOGS (ASYNC NON-BLOCKING)
// ============================================================================
async function loadEmpiricalArchives() {
  const specs = [
    { key: 'stars', url: '/data/stars.json', cntId: 'cntStars', label: 'Hipparcos/HYG Stars' },
    { key: 'dso', url: '/data/dso.json', cntId: 'cntDso', label: 'Milky Way DSOs & Globulars' },
    { key: 'exoplanets', url: '/data/exoplanets.json', cntId: 'cntExo', label: 'NASA Exoplanet Hosts' },
    { key: 'galaxies', url: '/data/galaxies.json', cntId: 'cntGal', label: '2MRS/SDSS 3D Cosmic Web' },
    { key: 'quasars', url: '/data/quasars.json', cntId: 'cntQso', label: 'SDSS/Milliquas High-z Quasars' },
  ];

  let totalLoaded = engine.enrichedAnchors.length;
  let completed = 0;

  const updateTotalBadges = () => {
    const pct = Math.round(((completed + 1) / (specs.length + 1)) * 100);
    $('meterCatalogs').style.width = `${pct}%`;
    $('valCatalogs').textContent = `${(totalLoaded / 1000).toFixed(1)}k`;
    $('catalogTotalText').textContent = `${totalLoaded.toLocaleString()} REAL OBJECTS`;
    $('mapTelemetryLine').textContent = `EMPIRICAL ARCHIVE LIVE • ${totalLoaded.toLocaleString()} STARS, GALAXIES, QUASARS & PLANCK 2018 CMB`;
  };

  // Load Planck 2018 CMB texture + metadata
  const loadCmb = async () => {
    try {
      const metaRes = await fetch('/data/cmb_meta.json');
      const meta = metaRes.ok ? await metaRes.json() : {};
      await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          engine.setPlanckCmbTexture(img, meta);
          appendLog('OK', `ESA PLANCK CMB MAP MOUNTED (${img.width}×${img.height} GALACTIC ΔT).`);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = '/data/cmb_planck_dt.png';
      });
    } catch {
      appendLog('WARN', 'PLANCK CMB FALLBACK SHADER ACTIVE.');
    }
  };

  const loadJsonCatalog = async (sp) => {
    try {
      const res = await fetch(sp.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      engine.setEmpiricalCatalog(sp.key, json);
      const n = json.rows?.length || 0;
      totalLoaded += n;
      completed++;
      const el = $(sp.cntId);
      if (el) el.textContent = n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
      updateTotalBadges();
      chartsWidget.updateHistogramData(engine);
      appendLog('OK', `LOADED ${n.toLocaleString()} ${sp.label.toUpperCase()}.`);
    } catch (err) {
      completed++;
      const el = $(sp.cntId);
      if (el) el.textContent = '0';
      appendLog('WARN', `ARCHIVE ${sp.key.toUpperCase()} UNAVAILABLE (${err.message}).`);
    }
  };

  $('cntAnchors').textContent = String(engine.enrichedAnchors.length);
  $('cntJwst').textContent = String(engine.enrichedAnchors.filter((a) => a.category === 'JWST').length);
  $('cntMm').textContent = String(engine.enrichedAnchors.filter((a) => a.category === 'MULTIMESSENGER').length);

  await Promise.all([loadCmb(), ...specs.map(loadJsonCatalog)]);
  updateTotalBadges();
  chartsWidget.updateHistogramData(engine);
}

// ============================================================================
// TARGET SELECTION, DOSSIER & TOOLTIP
// ============================================================================
function selectTarget(obj, { fly = false, syncTimeline = false } = {}) {
  if (!obj) return;
  selectedTarget = obj;
  engine.selectedObject = obj;

  updateDossier(obj);
  radarWidget.setTarget(obj);
  chartsWidget.setTarget(obj);
  spectraLab.setTarget(obj);
  highlightCatalogItem(obj.id);
  sfx.lock(obj.desc?.z || 0);

  if (syncTimeline && obj.desc) {
    applyActiveLookback(obj.desc.lookbackYr);
  }
  if (fly) {
    engine.flyToObject(obj);
  }

  appendLog(
    'INFO',
    `LOCKED ${obj.name.toUpperCase()} · ${formatLookbackYr(obj.desc.lookbackYr)} AGO · dC=${formatDistanceLy(obj.desc.comovingLy)}${obj.desc.z >= 0.01 ? ` · z=${formatRedshift(obj.desc.z)}` : ''}`
  );
  syncUrlState();
}

function updateDossier(obj) {
  const d = obj.desc;
  const era = obj.era || getCosmicEra(d.lookbackGyr, d.z);

  $('dossierCode').textContent = `${obj.category} // ${obj.scaleTag || era.shortName}`;
  $('dossierName').textContent = obj.name.toUpperCase();
  $('dossierSub').textContent = `${obj.subType || obj.altName} · ${obj.discovery || ''}`;
  $('dossierCoords').textContent = `${formatRA(obj.ra)}, ${formatDec(obj.dec)} (l=${obj.galL.toFixed(1)}° b=${obj.galB >= 0 ? '+' : '−'}${Math.abs(obj.galB).toFixed(1)}°)`;

  const eraPill = $('dossierEraPill');
  eraPill.textContent = era.shortName;
  eraPill.className = `status-pill ${d.z > 6 ? 'crit' : d.z > 0.5 ? 'warn' : 'ok'}`;
  $('dossierCatPill').textContent = obj.category;

  // Real NASA Orbital Map or Observatory DSO Plate attribution card
  const plateCard = $('dossierPlateCard');
  const imagery = engine.bodies?.getImageryMeta?.(obj.id);
  if (plateCard) {
    if (imagery?.path) {
      $('dossierPlateImg').src = imagery.path;
      $('dossierPlateImg').alt = `${obj.name} — ${imagery.source}`;
      $('dossierPlateTag').textContent = imagery.kind === 'body' ? 'NASA ORBITAL GLOBAL MAP' : 'REAL OBSERVATORY PLATE';
      $('dossierPlateCredit').textContent = imagery.source;
      plateCard.classList.remove('hidden');
    } else {
      plateCard.classList.add('hidden');
    }
  }

  const syncText = obj.earthSync || getEarthSynchronicity(d.lookbackYr, d.z);
  $('dossierSyncText').textContent = syncText;

  $('kvLookback').textContent = formatLookbackYr(d.lookbackYr);
  $('kvRedshift').textContent = d.z > 0.0002 ? formatRedshift(d.z) : 'LOCAL';
  $('kvComoving').textContent = formatDistanceLy(d.comovingLy);
  $('kvProperEmit').textContent = formatDistanceLy(d.properEmitLy);
  $('kvRecession').textContent = d.recessionVoverC >= 0.01 ? `${d.recessionVoverC.toFixed(2)} c` : 'BOUND';
  $('kvRecession').className = `kv-v ${d.beyondHubbleSphere ? 'accent-crit' : ''}`;
  $('kvUniAge').textContent = d.universeAgeGyr < 0.01
    ? `${(d.universeAgeGyr * 1000).toFixed(2)} Myr`
    : `${d.universeAgeGyr.toFixed(2)} Gyr`;

  $('dossierBrief').textContent = obj.summary || '';

  const m = obj.metrics || {};
  $('dossierMetaLine').textContent = [
    m.mass && m.mass !== '—' ? `MASS: ${m.mass}` : null,
    m.size && m.size !== '—' ? `SCALE: ${m.size}` : null,
    m.note ? m.note : null,
  ].filter(Boolean).join('  •  ');

  const srcBtn = $('btnDossierSource');
  if (obj.sourceUrl) {
    srcBtn.href = obj.sourceUrl;
    srcBtn.textContent = `${obj.sourceLabel || 'SIMBAD'} ↗`;
    srcBtn.classList.remove('hidden');
  } else {
    srcBtn.classList.add('hidden');
  }
}

function renderHoverTooltip(obj, sx, sy) {
  if (!obj) {
    tooltipEl.classList.add('hidden');
    return;
  }
  const d = obj.desc;
  tooltipEl.innerHTML = `
    <div class="tt-name">${escapeHtml(obj.name)}</div>
    <div class="tt-sub">${escapeHtml(obj.subType || obj.category)} · ${formatLookbackYr(d.lookbackYr)} AGO</div>
    <div class="tt-meta">dC ${formatDistanceLy(d.comovingLy)}${d.z >= 0.01 ? ` · z=${formatRedshift(d.z)} · v=${d.recessionVoverC.toFixed(2)}c` : ''}</div>
  `;
  tooltipEl.classList.remove('hidden');
  const pad = 14;
  const maxX = mapStage.clientWidth - tooltipEl.offsetWidth - 12;
  const maxY = mapStage.clientHeight - tooltipEl.offsetHeight - 66;
  tooltipEl.style.left = `${Math.max(8, Math.min(maxX, sx + pad))}px`;
  tooltipEl.style.top = `${Math.max(8, Math.min(maxY, sy + pad))}px`;
}

// ============================================================================
// 4-D LOOKBACK TIME & HORIZON SYNCHRONIZATION
// ============================================================================
function applyActiveLookback(yr, { fromScrub = false } = {}) {
  const maxYr = cosmo.ageGyr * 1e9;
  const clamped = Math.max(0, Math.min(maxYr, yr));
  engine.setActiveLookbackYr(clamped);
  if (!fromScrub) timelineStrip.setLookbackYr(clamped);
  chartsWidget.setActiveLookbackYr(clamped);

  const z = clamped > 5e6 ? cosmo.zFromLookbackGyr(clamped / 1e9) : 0;
  const desc = cosmo.describePoint({ z: z > 0.002 ? z : null, distLy: clamped });
  const era = getCosmicEra(desc.lookbackGyr, desc.z);

  // Top Bar Epoch Badge & Live Relativistic Readouts
  $('epochEraVal').textContent = era.shortName;
  $('epochLookbackVal').textContent = formatLookbackYr(desc.lookbackYr);
  $('epochRedshiftVal').textContent = desc.z > 900
    ? 'z = 1090 · CMB'
    : desc.z >= 0.01
      ? `z = ${formatRedshift(desc.z)}`
      : formatDistanceLy(desc.comovingLy);

  $('readoutComoving').textContent = formatDistanceLy(desc.comovingLy);
  $('readoutRecession').textContent = desc.recessionVoverC >= 0.01
    ? `${desc.recessionVoverC.toFixed(2)} c`
    : 'LOCAL';
  $('readoutRecession').className = `readout-val ${desc.beyondHubbleSphere ? 'accent-crit' : 'accent-warn'}`;

  $('readoutUniAge').textContent = desc.universeAgeGyr < 0.01
    ? `${(desc.universeAgeGyr * 1e6).toFixed(0)} kyr`
    : `${desc.universeAgeGyr.toFixed(2)} Gyr`;
  $('readoutCmbTemp').textContent = desc.cmbTempK < 100
    ? `${desc.cmbTempK.toFixed(1)} K`
    : `${Math.round(desc.cmbTempK).toLocaleString()} K`;

  // Left Sidebar Horizon Meters
  $('meterScaleA').style.width = `${Math.max(2, desc.scaleFactor * 100)}%`;
  $('valScaleA').textContent = desc.scaleFactor < 0.01 ? desc.scaleFactor.toExponential(1) : desc.scaleFactor.toFixed(3);

  $('meterRecession').style.width = `${Math.min(100, (desc.recessionVoverC / 3.3) * 100)}%`;
  $('valRecession').textContent = `${desc.recessionVoverC.toFixed(2)} c`;

  const tempLog = Math.log10(Math.max(2.7, desc.cmbTempK)) / Math.log10(3200);
  $('meterTemp').style.width = `${Math.min(100, tempLog * 100)}%`;
  $('valTemp').textContent = desc.cmbTempK < 100 ? `${desc.cmbTempK.toFixed(1)} K` : `${Math.round(desc.cmbTempK)} K`;

  const xHI = neutralHydrogenFraction(desc.z);
  $('meterNeutralH').style.width = `${Math.round(xHI * 100)}%`;
  $('valNeutralH').textContent = `${Math.round(xHI * 100)}%`;
}

// ============================================================================
// LEFT SIDEBAR LISTS (CURATED CATALOG & 12 SCALE/EPOCH BOOKMARKS)
// ============================================================================
function renderCatalogList() {
  const listEl = $('catalogList');
  if (!listEl) return;
  const q = state.search.trim().toLowerCase();

  const matchesFilter = (a) => {
    if (state.filter === 'ALL') return true;
    if (state.filter === 'SOLAR') return a.category === 'SOLAR';
    if (state.filter === 'LOCAL') return a.category === 'STAR' || a.category === 'DSO';
    return a.category === state.filter;
  };

  let items = engine.enrichedAnchors.filter((a) => {
    if (!matchesFilter(a)) return false;
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.altName.toLowerCase().includes(q) ||
      a.subType.toLowerCase().includes(q) ||
      a.scaleTag.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q)
    );
  });

  // If user typed a search that matches an empirical star/exoplanet/DSO/galaxy/quasar too, surface it at top!
  if (q && items.length < 3) {
    const emp = engine.searchAnyObject(q);
    if (emp && !emp.isAnchor) {
      items = [emp, ...items];
    }
  }

  $('catalogCountMeta').textContent = `${items.length} SHOWN`;
  listEl.innerHTML = '';

  for (const a of items) {
    const btn = document.createElement('button');
    btn.className = `catalog-item${selectedTarget?.id === a.id ? ' active' : ''}`;
    btn.dataset.id = a.id;
    const zTag = a.desc.z >= 0.02 ? `z=${formatRedshift(a.desc.z)}` : formatLookbackYr(a.desc.lookbackYr);
    btn.innerHTML = `
      <div class="item-top">
        <span class="item-name">${escapeHtml(a.name)}</span>
        <span class="item-tag" style="color:${a.color};border:1px solid ${a.color}55;background:${a.color}1a">${escapeHtml(a.category)}</span>
      </div>
      <div class="item-sub">
        <span>${escapeHtml(a.scaleTag || a.subType)}</span>
        <span>${escapeHtml(zTag)}</span>
      </div>
    `;
    btn.addEventListener('click', () => selectTarget(a, { fly: true }));
    listEl.appendChild(btn);
  }
}

function highlightCatalogItem(id) {
  for (const el of document.querySelectorAll('#catalogList .catalog-item')) {
    el.classList.toggle('active', el.dataset.id === id);
  }
}

function renderBookmarksList() {
  const listEl = $('bookmarkList');
  if (!listEl) return;
  listEl.innerHTML = '';
  $('bookmarkCountMeta').textContent = `${SCALE_BOOKMARKS.length} SCALES`;

  SCALE_BOOKMARKS.forEach((bm, idx) => {
    const btn = document.createElement('button');
    btn.className = `bookmark-item${idx === state.activeBookmarkIdx ? ' active' : ''}`;
    btn.dataset.idx = String(idx);
    btn.innerHTML = `
      <div class="item-top">
        <span class="item-name">${escapeHtml(bm.num)}. ${escapeHtml(bm.label)}</span>
        <span class="item-tag" style="color:var(--accent);border:1px solid var(--border)">${escapeHtml(formatLookbackYr(bm.lookbackYr))}</span>
      </div>
      <div class="item-sub">
        <span>${escapeHtml(bm.subtitle)}</span>
        <span>${bm.z >= 0.05 ? `z≈${bm.z}` : formatDistanceLy(bm.distLy)}</span>
      </div>
    `;
    btn.addEventListener('click', () => jumpToBookmark(idx));
    listEl.appendChild(btn);
  });
}

function jumpToBookmark(idx) {
  const bm = SCALE_BOOKMARKS[idx];
  if (!bm) return;
  stopCinema();
  state.activeBookmarkIdx = idx;
  for (const el of document.querySelectorAll('#bookmarkList .bookmark-item')) {
    el.classList.toggle('active', Number(el.dataset.idx) === idx);
  }
  applyActiveLookback(bm.lookbackYr);
  engine.flyToBookmark(bm);
  if (bm.targetId) {
    const target = engine.enrichedAnchors.find((a) => a.id === bm.targetId);
    if (target) selectTarget(target, { fly: false });
  }
  sfx.morph();
  appendLog('INFO', `SCALE JUMP [${bm.num}] ${bm.label.toUpperCase()} — ${bm.subtitle.toUpperCase()}.`);
}

// ============================================================================
// 4-D POWERS-OF-TEN LIGHTCONE CINEMA MODE (SPACE)
// ============================================================================
let cinemaRaf = null;
let cinemaLast = 0;

function startCinema() {
  if (state.cinemaPlaying) return;
  state.cinemaPlaying = true;
  const btn = $('btnCinemaPlay');
  btn.textContent = '❚❚';
  btn.classList.add('playing');
  engine.setAutoRotate(true);

  // If already at the outer edge, restart gently from Earth (NOW)!
  if (engine.activeLookbackYr >= cosmo.ageGyr * 0.97e9) {
    applyActiveLookback(0.001);
    if (engine.mode === 'log') engine.camTarget.radius = 16;
  }

  cinemaLast = performance.now();
  appendLog('OK', '4-D LIGHTCONE CINEMA ENGAGED — SWEEPING OUTWARD THROUGH COSMIC TIME.');

  const step = (now) => {
    if (!state.cinemaPlaying) return;
    const dt = Math.min(0.05, (now - cinemaLast) / 1000);
    cinemaLast = now;

    const uNow = lookbackYrToTimelineNorm(engine.activeLookbackYr, cosmo.ageGyr);
    const uNext = uNow + dt * 0.042;
    if (uNext >= 1.0) {
      applyActiveLookback(cosmo.cmbLookbackGyr * 1e9);
      stopCinema();
      appendLog('OK', 'REACHED SURFACE OF LAST SCATTERING (PLANCK CMB · z = 1089.8).');
      return;
    }

    const nextYr = timelineNormToLookbackYr(uNext, cosmo.ageGyr);
    applyActiveLookback(nextYr);

    // Synchronize smooth Powers-of-Ten camera zoom-out in 3D Log-Sphere mode!
    if (engine.mode === 'log') {
      engine.camTarget.radius = 14 + Math.pow(uNext, 1.05) * 168;
    }
    cinemaRaf = requestAnimationFrame(step);
  };
  cinemaRaf = requestAnimationFrame(step);
}

function stopCinema() {
  if (!state.cinemaPlaying) return;
  state.cinemaPlaying = false;
  if (cinemaRaf) cancelAnimationFrame(cinemaRaf);
  cinemaRaf = null;
  const btn = $('btnCinemaPlay');
  btn.textContent = '▶';
  btn.classList.remove('playing');
}

function toggleCinema() {
  if (state.cinemaPlaying) stopCinema();
  else startCinema();
}

// ============================================================================
// PROJECTION, THEME, LAYER & LAYOUT CONTROLS
// ============================================================================
function setMode(mode) {
  if (mode === 'sky' && engine.pilot.active) {
    setPilotMode(false);
  }
  engine.setMode(mode);
  sfx.morph();

  for (const btn of document.querySelectorAll('.top-controls [data-mode]')) {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  }
  $('coneMetricBar').classList.toggle('hidden', mode !== 'cone');
  updateProjectionBanner();
  syncUrlState();
  appendLog('INFO', `PROJECTION SWITCHED TO ${mode.toUpperCase()}.`);
}

function setPilotMode(active) {
  const next = Boolean(active);
  if (next === engine.pilot.active) return;

  if (next) {
    stopCinema();
    if (engine.mode === 'sky') setMode('log');
    state.prePilotLeft = state.leftCollapsed;
    state.prePilotRight = state.rightCollapsed;
    toggleLeftSidebar(true);
    toggleRightSidebar(true);
    $('layerSwitchboard').classList.add('hidden');
    document.querySelector('.map-hud-br')?.classList.add('hidden');
    $('cockpitBar')?.classList.remove('hidden');
    $('btnPilotMode')?.classList.add('active');
    engine.setPilotMode(true);
    setCanopyMode(state.canopyMode || 'full');
    sfx.cockpitToggle(true);
    updateProjectionBanner();
    appendLog('OK', 'STARSHIP BRIDGE ONLINE — WASD THRUST · Q/E ROLL · SPACE/C VERTICAL · SHIFT HYPERDRIVE · K COCKPIT MODE.');
  } else {
    engine.setPilotMode(false);
    $('cockpitBar')?.classList.add('hidden');
    $('falconCanopy')?.classList.add('hidden');
    $('btnPilotMode')?.classList.remove('active');
    $('layerSwitchboard').classList.remove('hidden');
    document.querySelector('.map-hud-br')?.classList.remove('hidden');
    toggleLeftSidebar(state.prePilotLeft);
    toggleRightSidebar(state.prePilotRight);
    sfx.cockpitToggle(false);
    updateProjectionBanner();
    appendLog('INFO', 'EXITED PILOT BRIDGE — ORBITAL OBSERVATORY RESTORED.');
  }
  syncUrlState();
}

function setCanopyMode(mode) {
  const valid = ['full', 'visor', 'off'];
  const next = valid.includes(mode) ? mode : 'full';
  state.canopyMode = next;
  state.canopyVisible = next === 'full';
  engine.pilot.canopyMode = next;
  engine.pilot.canopyVisible = next === 'full';

  const canopyEl = $('falconCanopy');
  if (canopyEl) {
    canopyEl.dataset.canopyMode = next;
    if (engine.pilot.active) {
      canopyEl.classList.toggle('hidden', next !== 'full');
    }
  }
  const btn = $('btnToggleCanopy');
  if (btn) {
    btn.classList.toggle('active', next !== 'off');
    const labels = { full: 'COCKPIT: FULL', visor: 'COCKPIT: VISOR', off: 'COCKPIT: OFF' };
    btn.textContent = labels[next];
  }
}

function cycleCanopyMode() {
  const order = ['full', 'visor', 'off'];
  const idx = order.indexOf(state.canopyMode || 'full');
  setCanopyMode(order[(idx + 1) % order.length]);
}

function setConeMetric(metric) {
  engine.setConeMetric(metric);
  sfx.morph();
  for (const btn of document.querySelectorAll('#coneMetricBar [data-metric]')) {
    btn.classList.toggle('active', btn.dataset.metric === metric);
  }
  updateProjectionBanner();
  syncUrlState();
  appendLog(
    'INFO',
    metric === 'proper'
      ? 'LIGHTCONE MORPHED TO PROPER DISTANCE AT EMISSION (GR TEARDROP — PEAKS AT z≈1.6!).'
      : 'LIGHTCONE MORPHED TO COMOVING 45° MINKOWSKI COORDINATES.'
  );
}

function updateProjectionBanner() {
  const frameShort = engine.coordFrame === 'equatorial' ? 'EQ J2000' : engine.coordFrame === 'supergalactic' ? 'SUPERGAL' : 'GALACTIC';
  if (engine.pilot.active) {
    const shortMode = engine.mode === 'cone'
      ? (engine.coneMetric === 'proper' ? '4-D TEARDROP' : '4-D LIGHTCONE')
      : engine.mode === 'web'
        ? 'COMOVING WEB'
        : '3D LOG-COSMOS';
    $('mapProjectionLabel').textContent = `BRIDGE (6-DOF): ${shortMode} // ${frameShort}`;
    return;
  }
  const frameLbl = engine.coordFrame === 'equatorial'
    ? 'EQUATORIAL J2000 (RA, Dec)'
    : engine.coordFrame === 'supergalactic'
      ? 'SUPERGALACTIC (SGL, SGB)'
      : 'GALACTIC (l, b)';
  const modeMap = {
    log: '3D LOG-COSMOS (18.7 DECADES)',
    cone: engine.coneMetric === 'proper'
      ? '4-D RELATIVISTIC LIGHTCONE (PROPER DISTANCE TEARDROP)'
      : '4-D MINKOWSKI LIGHTCONE (COMOVING 45° CONE)',
    web: 'TRUE-SCALE 3D COMOVING COSMIC WEB (Mpc)',
    sky: 'ALL-SKY 2D MOLLWEIDE EQUAL-AREA PROJECTION',
  };
  $('mapProjectionLabel').textContent = `PROJ: ${modeMap[engine.mode]} // ${frameLbl}`;
}

function setTheme(theme) {
  if (!['cosmos', 'jwst', 'emerald', 'redshift'].includes(theme)) return;
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  for (const dot of document.querySelectorAll('.theme-dot')) {
    dot.classList.toggle('active', dot.dataset.theme === theme);
  }
  engine.syncThemeColors();
  chartsWidget.draw();
  radarWidget.draw();
  timelineStrip.draw();
  savePrefs();
  syncUrlState();
}

function setLayer(layerKey, enabled) {
  engine.setLayerEnabled(layerKey, enabled);
  for (const el of document.querySelectorAll(`[data-layer="${layerKey}"]`)) {
    el.classList.toggle('active', enabled);
  }
  const activeCount = Object.values(engine.layers).filter(Boolean).length;
  $('layerTraySummary').textContent = `DATA LAYERS [${activeCount}/${Object.keys(engine.layers).length}]`;
}

function toggleLeftSidebar(forced = null) {
  state.leftCollapsed = forced !== null ? Boolean(forced) : !state.leftCollapsed;
  opsGrid.classList.toggle('left-collapsed', state.leftCollapsed);
  $('btnToggleLeft').classList.toggle('active', !state.leftCollapsed);
  $('dockLeftBtn').textContent = state.leftCollapsed ? '›' : '‹';
  $('btnCosmosOnly').classList.toggle('active', state.leftCollapsed && state.rightCollapsed);
  setTimeout(handleResize, 240);
}

function toggleRightSidebar(forced = null) {
  state.rightCollapsed = forced !== null ? Boolean(forced) : !state.rightCollapsed;
  opsGrid.classList.toggle('right-collapsed', state.rightCollapsed);
  $('btnToggleRight').classList.toggle('active', !state.rightCollapsed);
  $('dockRightBtn').textContent = state.rightCollapsed ? '‹' : '›';
  $('btnCosmosOnly').classList.toggle('active', state.leftCollapsed && state.rightCollapsed);
  setTimeout(handleResize, 240);
}

function toggleCosmosOnly() {
  const bothHidden = state.leftCollapsed && state.rightCollapsed;
  toggleLeftSidebar(!bothHidden);
  toggleRightSidebar(!bothHidden);
}

function handleResize() {
  engine.resize();
  chartsWidget.draw();
  radarWidget.draw();
  timelineStrip.draw();
}

// ============================================================================
// INTERACTIVE CLI (`LIGHTCONE://CMD >`) WITH AUTOCOMPLETE & HISTORY
// ============================================================================
const CLI_COMMANDS = [
  'help', 'pilot', 'canopy', 'warp', 'fly', 'focus', 'date', 'mode', 'metric', 'frame', 'color', 'slice', 'z', 'age',
  'spectra', 'lab', 'cinema', 'cosmo', 'cmb', 'theme', 'chart', 'reset', 'panels', 'clear',
];

function executeCommand(raw) {
  const line = raw.trim();
  if (!line) return;
  state.cmdHistory.unshift(line);
  if (state.cmdHistory.length > 40) state.cmdHistory.pop();
  state.cmdHistoryIdx = -1;

  const parts = line.split(/\s+/);
  const cmd = parts[0].toLowerCase();
  const arg = parts.slice(1).join(' ').trim();
  const argLower = arg.toLowerCase();

  if (cmd === 'help') {
    appendLog('INFO', 'CMDS: pilot [on|off], canopy [full|visor|off], warp <name>, fly <name>, date <YYYY-MM-DD|now>, mode <log|cone|web|sky>, metric <comoving|proper>, frame <gal|eq|sgal>, color <spectral|redshift|epoch>, slice <full|cone|shell>, z <num>, age <gyr>, spectra, cinema, cosmo <planck2018|shoes|eds|milne>, theme <cosmos|jwst|emerald|redshift>, reset.');
    return;
  }
  if (cmd === 'date' || cmd === 'ephemeris') {
    const targetDate = !arg || argLower === 'now' || argLower === 'today'
      ? new Date()
      : new Date(`${arg}${arg.includes('T') ? '' : 'T12:00:00Z'}`);
    if (Number.isNaN(targetDate.getTime())) {
      appendLog('WARN', 'USAGE: date YYYY-MM-DD (e.g., date 2020-12-21, date 1969-07-20, or date now).');
      return;
    }
    const eph = engine.setEphemerisDate(targetDate);
    renderCatalogList();
    if (selectedTarget?.isAnchor) {
      const updated = engine.enrichedAnchors.find((a) => a.id === selectedTarget.id);
      if (updated) {
        selectedTarget = updated;
        updateDossier(updated);
      }
    }
    sfx.morph();
    appendLog('OK', `JPL KEPLERIAN EPHEMERIS UPDATED TO ${eph.isoDate} UT (MOON ${eph.bodies.moon.phaseName.toUpperCase()} ${eph.bodies.moon.illumPct}%).`);
    return;
  }
  if (cmd === 'pilot' || cmd === 'cockpit' || cmd === 'falcon') {
    if (argLower === 'off' || argLower === 'exit') setPilotMode(false);
    else if (argLower === 'on') setPilotMode(true);
    else setPilotMode(!engine.pilot.active);
    return;
  }
  if (cmd === 'canopy') {
    if (argLower === 'off') setCanopyMode('off');
    else if (argLower === 'visor' || argLower === 'lite') setCanopyMode('visor');
    else if (argLower === 'on' || argLower === 'full') setCanopyMode('full');
    else cycleCanopyMode();
    return;
  }
  if (cmd === 'warp') {
    if (!engine.pilot.active) setPilotMode(true);
    const targetObj = arg ? engine.searchAnyObject(arg) : selectedTarget;
    if (targetObj) {
      selectTarget(targetObj, { fly: false });
      engine.warpToObject(targetObj);
    } else {
      appendLog('WARN', `NO TARGET FOUND FOR WARP "${arg.toUpperCase()}".`);
    }
    return;
  }
  if (cmd === 'fly' || cmd === 'focus' || cmd === 'find') {
    const found = engine.searchAnyObject(arg);
    if (found) {
      selectTarget(found, { fly: true });
    } else {
      appendLog('WARN', `NO CELESTIAL OBJECT FOUND MATCHING "${arg.toUpperCase()}".`);
    }
    return;
  }
  if (cmd === 'mode') {
    const map = { log: 'log', sphere: 'log', '3d': 'log', cone: 'cone', lightcone: 'cone', '4d': 'cone', web: 'web', mpc: 'web', sky: 'sky', '2d': 'sky', mollweide: 'sky' };
    if (map[argLower]) setMode(map[argLower]);
    else appendLog('WARN', 'USAGE: mode <log|cone|web|sky>');
    return;
  }
  if (cmd === 'metric') {
    if (argLower.startsWith('prop') || argLower.includes('tear')) {
      if (engine.mode !== 'cone') setMode('cone');
      setConeMetric('proper');
    } else if (argLower.startsWith('com')) {
      if (engine.mode !== 'cone') setMode('cone');
      setConeMetric('comoving');
    } else {
      appendLog('WARN', 'USAGE: metric <comoving|proper>');
    }
    return;
  }
  if (cmd === 'frame') {
    const map = { gal: 'galactic', galactic: 'galactic', eq: 'equatorial', equatorial: 'equatorial', sgal: 'supergalactic', supergalactic: 'supergalactic' };
    if (map[argLower]) {
      engine.setCoordFrame(map[argLower]);
      $('btnCoordFrame').textContent = map[argLower] === 'equatorial' ? 'EQ' : map[argLower] === 'supergalactic' ? 'SGAL' : 'GAL';
      updateProjectionBanner();
      appendLog('INFO', `COORDINATE FRAME SET TO ${map[argLower].toUpperCase()}.`);
    }
    return;
  }
  if (cmd === 'color') {
    const map = { spectral: 'natural', natural: 'natural', redshift: 'redshift', z: 'redshift', epoch: 'epoch', era: 'epoch' };
    if (map[argLower]) {
      engine.setColorMode(map[argLower]);
      for (const b of document.querySelectorAll('[data-color-mode]')) {
        b.classList.toggle('active', b.dataset.colorMode === map[argLower]);
      }
      appendLog('INFO', `COLOR CODING SET TO ${argLower.toUpperCase()}.`);
    }
    return;
  }
  if (cmd === 'slice') {
    const map = { full: 'full', cone: 'cumulative', cumulative: 'cumulative', shell: 'shell' };
    if (map[argLower]) {
      engine.setSliceMode(map[argLower]);
      for (const b of document.querySelectorAll('#sliceModeRow [data-slice]')) {
        b.classList.toggle('active', b.dataset.slice === map[argLower]);
      }
      appendLog('INFO', `4-D SLICE MODE SET TO ${map[argLower].toUpperCase()}.`);
    }
    return;
  }
  if (cmd === 'z' || cmd === 'redshift') {
    const zVal = Number(arg);
    if (Number.isFinite(zVal) && zVal >= 0) {
      const lbGyr = cosmo.lookbackTimeGyr(zVal);
      applyActiveLookback(lbGyr * 1e9);
      spectraLab.setRedshift(zVal);
      appendLog('INFO', `4-D HORIZON SET TO z=${formatRedshift(zVal)} (LOOKBACK ${lbGyr.toFixed(2)} Gyr).`);
    }
    return;
  }
  if (cmd === 'age' || cmd === 'lookback') {
    const gyr = Number(arg);
    if (Number.isFinite(gyr) && gyr >= 0) {
      applyActiveLookback(gyr * 1e9);
      appendLog('INFO', `4-D LOOKBACK HORIZON SET TO ${gyr.toFixed(2)} Gyr AGO.`);
    }
    return;
  }
  if (cmd === 'spectra' || cmd === 'lab') {
    if (argLower === 'off' || argLower === 'close') spectraLab.close();
    else spectraLab.open(selectedTarget);
    return;
  }
  if (cmd === 'cinema' || cmd === 'tour') {
    toggleCinema();
    return;
  }
  if (cmd === 'cosmo') {
    if (COSMOLOGY_PRESETS[argLower]) spectraLab.applyPreset(argLower);
    else appendLog('WARN', 'PRESETS: planck2018, shoes, eds, milne');
    return;
  }
  if (cmd === 'cmb') {
    engine.setCmbPalette(engine.cmbPalette + 1);
    appendLog('INFO', `PLANCK CMB PALETTE CYCLED (${['CLASSIC BLUE-GOLD', 'THEME PHOSPHOR', 'THERMAL ΔT'][engine.cmbPalette]}).`);
    return;
  }
  if (cmd === 'theme') {
    setTheme(argLower);
    appendLog('INFO', `THEME SET TO ${argLower.toUpperCase()}.`);
    return;
  }
  if (cmd === 'chart') {
    const map = { hubble: 'hubble', sfr: 'sfr', expansion: 'expansion', a: 'expansion', census: 'hist', hist: 'hist' };
    if (map[argLower]) setChartMode(map[argLower]);
    return;
  }
  if (cmd === 'reset') {
    engine.resetView();
    panelLayout.resetAll();
    return;
  }
  if (cmd === 'panels') {
    if (argLower === 'hide') toggleCosmosOnly();
    else { toggleLeftSidebar(false); toggleRightSidebar(false); }
    return;
  }
  if (cmd === 'clear') {
    logFeed.innerHTML = '';
    return;
  }

  // Fallback: try direct object search!
  const direct = engine.searchAnyObject(line);
  if (direct) {
    selectTarget(direct, { fly: true });
  } else {
    appendLog('WARN', `UNKNOWN COMMAND "${line}". TYPE "help" FOR COMMAND LIST.`);
  }
}

// ============================================================================
// PERSISTENCE & URL QUERY STATE
// ============================================================================
function savePrefs() {
  try {
    localStorage.setItem(STORAGE_PREFS, JSON.stringify({ theme: state.theme }));
  } catch {}
}

function syncUrlState() {
  try {
    const p = new URLSearchParams();
    p.set('mode', engine.mode);
    if (engine.mode === 'cone') p.set('metric', engine.coneMetric);
    if (engine.pilot.active) p.set('pilot', '1');
    if (state.theme !== 'cosmos') p.set('theme', state.theme);
    if (selectedTarget?.isAnchor) p.set('target', selectedTarget.id);
    const nextUrl = `${window.location.pathname}?${p.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  } catch {}
}

function setChartMode(mode) {
  chartsWidget.setMode(mode);
  const titles = {
    hubble: 'PLOT',
    sfr: 'SFR',
    expansion: 'FLRW',
    hist: 'DATA',
  };
  $('chartTitle').textContent = titles[mode] || 'COSMOLOGY CHART';
  for (const b of document.querySelectorAll('#chartModes [data-chart]')) {
    b.classList.toggle('active', b.dataset.chart === mode);
  }
}

// ============================================================================
// WIRE ALL DOM CONTROLS & KEYBOARD SHORTCUTS
// ============================================================================
function bindUI() {
  // Mode buttons
  for (const btn of document.querySelectorAll('.top-controls [data-mode]')) {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  }

  // Cone metric toggle
  for (const btn of document.querySelectorAll('#coneMetricBar [data-metric]')) {
    btn.addEventListener('click', () => setConeMetric(btn.dataset.metric));
  }

  // Epoch badge cycles bookmarks
  $('epochBadgeBtn').addEventListener('click', () => {
    const next = (state.activeBookmarkIdx + 1) % SCALE_BOOKMARKS.length;
    jumpToBookmark(next);
  });

  // Pilot Mode & Cockpit Bridge Buttons
  $('btnPilotMode')?.addEventListener('click', () => setPilotMode(!engine.pilot.active));
  $('btnExitPilot')?.addEventListener('click', () => setPilotMode(false));
  $('btnToggleCanopy')?.addEventListener('click', () => {
    sfx.click();
    cycleCanopyMode();
  });
  $('btnPointerLock')?.addEventListener('click', () => {
    sfx.click();
    engine.togglePointerLock();
  });
  $('btnWarpToTarget')?.addEventListener('click', () => {
    const tgt = selectedTarget || engine.enrichedAnchors.find((a) => a.id === 'andromeda');
    if (tgt) engine.warpToObject(tgt);
  });

  // Spectra Lab button
  $('btnOpenLab').addEventListener('click', () => {
    sfx.click();
    if (!spectraLab.isOpen && mapStage.clientWidth < 920) {
      $('layerSwitchboard').classList.add('collapsed');
      $('layerTrayChevron').textContent = '▸';
    }
    spectraLab.toggle(selectedTarget);
  });

  // Sidebar toggles & dock handles
  $('btnToggleLeft').addEventListener('click', () => { sfx.click(); toggleLeftSidebar(); });
  $('btnToggleRight').addEventListener('click', () => { sfx.click(); toggleRightSidebar(); });
  $('dockLeftBtn').addEventListener('click', () => { sfx.click(); toggleLeftSidebar(); });
  $('dockRightBtn').addEventListener('click', () => { sfx.click(); toggleRightSidebar(); });
  $('btnCosmosOnly').addEventListener('click', () => { sfx.click(); toggleCosmosOnly(); });

  // Theme dots
  for (const dot of document.querySelectorAll('.theme-dot')) {
    dot.addEventListener('click', () => { sfx.click(); setTheme(dot.dataset.theme); });
  }

  // SFX, CRT, Fullscreen
  $('btnAudio').addEventListener('click', () => {
    const on = sfx.toggle();
    $('btnAudio').textContent = on ? 'SFX ON' : 'SFX OFF';
    $('btnAudio').classList.toggle('active', on);
  });
  $('btnCrt').addEventListener('click', () => {
    const on = document.body.classList.toggle('crt-enabled');
    $('btnCrt').classList.toggle('active', on);
    sfx.click();
  });
  $('btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // Viewport quick buttons
  $('btnZoomIn').addEventListener('click', () => { sfx.click(); engine.zoomBy(0.75); });
  $('btnZoomOut').addEventListener('click', () => { sfx.click(); engine.zoomBy(1.33); });
  $('btnResetView').addEventListener('click', () => { sfx.click(); engine.resetView(); });
  $('btnAutoRotate').addEventListener('click', () => {
    const next = !engine.autoRotate;
    engine.setAutoRotate(next);
    $('btnAutoRotate').classList.toggle('active', next);
    sfx.click();
  });
  $('btnCoordFrame').addEventListener('click', () => {
    const order = ['galactic', 'equatorial', 'supergalactic'];
    const next = order[(order.indexOf(engine.coordFrame) + 1) % order.length];
    engine.setCoordFrame(next);
    $('btnCoordFrame').textContent = next === 'equatorial' ? 'EQ' : next === 'supergalactic' ? 'SGAL' : 'GAL';
    updateProjectionBanner();
    sfx.click();
    appendLog('INFO', `COORDINATE FRAME ROTATED TO ${next.toUpperCase()}.`);
  });
  $('btnCmbPalette').addEventListener('click', () => {
    engine.setCmbPalette(engine.cmbPalette + 1);
    sfx.click();
    appendLog('INFO', `PLANCK CMB PALETTE: ${['CLASSIC BLUE-GOLD', 'THEME PHOSPHOR', 'HIGH-CONTRAST THERMAL'][engine.cmbPalette]}.`);
  });

  // Layer tray collapse & color mode
  $('btnToggleLayerTray').addEventListener('click', () => {
    const collapsed = $('layerSwitchboard').classList.toggle('collapsed');
    $('layerTrayChevron').textContent = collapsed ? '▸' : '▾';
  });
  for (const btn of document.querySelectorAll('[data-color-mode]')) {
    btn.addEventListener('click', () => {
      engine.setColorMode(btn.dataset.colorMode);
      for (const b of document.querySelectorAll('[data-color-mode]')) {
        b.classList.toggle('active', b === btn);
      }
      sfx.click();
    });
  }

  // Layer chips & bottom layer pills (synced!)
  for (const el of document.querySelectorAll('[data-layer]')) {
    el.addEventListener('click', () => {
      const key = el.dataset.layer;
      setLayer(key, !engine.layers[key]);
      sfx.click();
    });
  }

  // Timeline cinema & slice mode
  $('btnCinemaPlay').addEventListener('click', () => { sfx.click(); toggleCinema(); });
  for (const btn of document.querySelectorAll('#sliceModeRow [data-slice]')) {
    btn.addEventListener('click', () => {
      engine.setSliceMode(btn.dataset.slice);
      for (const b of document.querySelectorAll('#sliceModeRow [data-slice]')) {
        b.classList.toggle('active', b === btn);
      }
      sfx.click();
      appendLog('INFO', `4-D TIME SLICE MODE: ${btn.textContent}.`);
    });
  }

  // Catalog filter & search
  for (const btn of document.querySelectorAll('#catFilterRow [data-filter]')) {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      for (const b of document.querySelectorAll('#catFilterRow [data-filter]')) {
        b.classList.toggle('active', b === btn);
      }
      renderCatalogList();
      sfx.click();
    });
  }
  const searchInput = $('catSearchInput');
  const searchClear = $('catSearchClear');
  searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    searchClear.classList.toggle('hidden', !state.search);
    renderCatalogList();
  });
  searchClear.addEventListener('click', () => {
    state.search = '';
    searchInput.value = '';
    searchClear.classList.add('hidden');
    renderCatalogList();
  });

  // Dossier action buttons
  $('btnDossierFly').addEventListener('click', () => {
    if (selectedTarget) { engine.flyToObject(selectedTarget); sfx.morph(); }
  });
  $('btnDossierPing').addEventListener('click', () => {
    if (selectedTarget) { engine.triggerPing(selectedTarget); sfx.ping(selectedTarget.desc?.z || 0); }
  });
  $('btnDossierSpectra').addEventListener('click', () => {
    sfx.click();
    if (!spectraLab.isOpen && mapStage.clientWidth < 920) {
      $('layerSwitchboard').classList.add('collapsed');
      $('layerTrayChevron').textContent = '▸';
    }
    spectraLab.open(selectedTarget);
  });

  // Chart tabs
  for (const btn of document.querySelectorAll('#chartModes [data-chart]')) {
    btn.addEventListener('click', () => { sfx.click(); setChartMode(btn.dataset.chart); });
  }

  // CLI Form + Tab Autocomplete + History
  const cmdInput = $('cmdInput');
  $('cmdForm').addEventListener('submit', (e) => {
    e.preventDefault();
    executeCommand(cmdInput.value);
    cmdInput.value = '';
    $('cmdHint').textContent = '';
  });
  cmdInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const val = cmdInput.value.trim().toLowerCase();
      if (!val) return;
      const hit = CLI_COMMANDS.find((c) => c.startsWith(val));
      if (hit) cmdInput.value = `${hit} `;
    } else if (e.key === 'ArrowUp' && state.cmdHistory.length) {
      e.preventDefault();
      state.cmdHistoryIdx = Math.min(state.cmdHistory.length - 1, state.cmdHistoryIdx + 1);
      cmdInput.value = state.cmdHistory[state.cmdHistoryIdx];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.cmdHistoryIdx = Math.max(-1, state.cmdHistoryIdx - 1);
      cmdInput.value = state.cmdHistoryIdx >= 0 ? state.cmdHistory[state.cmdHistoryIdx] : '';
    }
  });

  // Global Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea')) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const key = e.key.toLowerCase();

    // Always-available Pilot Mode / Canopy / CLI / Sidebar toggles
    if (key === 'p') { setPilotMode(!engine.pilot.active); return; }
    if (key === 'k' && engine.pilot.active) { sfx.click(); cycleCanopyMode(); return; }
    if (key === 'l' && engine.pilot.active) { sfx.click(); engine.togglePointerLock(); return; }
    if (e.key === '/') { e.preventDefault(); cmdInput.focus(); return; }
    if (e.key === '[') { toggleLeftSidebar(); return; }
    if (e.key === ']') { toggleRightSidebar(); return; }
    if (key === 'm') { $('btnAudio').click(); return; }
    if (key === 'f') { $('btnFullscreen').click(); return; }
    if (e.key === 'Escape') { spectraLab.close(); return; }

    // While piloting, WASD / Q / E / C / Space / Arrows are reserved for 6-DOF flight!
    if (engine.pilot.active) {
      if (key === 'v') {
        const order = ['log', 'cone', 'web'];
        setMode(order[(order.indexOf(engine.mode) + 1) % order.length]);
      } else if (key === 'g' && selectedTarget) {
        engine.warpToObject(selectedTarget);
      }
      return;
    }

    if (e.key === ' ') { e.preventDefault(); toggleCinema(); }
    else if (key === 'v') {
      const order = ['log', 'cone', 'web', 'sky'];
      setMode(order[(order.indexOf(engine.mode) + 1) % order.length]);
    } else if (key === 's') { spectraLab.toggle(selectedTarget); }
    else if (key === 'h') { toggleCosmosOnly(); }
    else if (key === 'r') { engine.resetView(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      stopCinema();
      const u = lookbackYrToTimelineNorm(engine.activeLookbackYr, cosmo.ageGyr);
      const nextU = Math.max(0, Math.min(1, u + (e.key === 'ArrowRight' ? 0.025 : -0.025)));
      applyActiveLookback(timelineNormToLookbackYr(nextU, cosmo.ageGyr));
    } else if (/^[0-9]$/.test(e.key)) {
      const layerMap = {
        '1': 'stars', '2': 'dso', '3': 'exoplanets', '4': 'galaxies', '5': 'quasars',
        '6': 'jwst', '7': 'multimessenger', '8': 'cmb', '9': 'shells', '0': 'labels',
      };
      const lk = layerMap[e.key];
      if (lk) { setLayer(lk, !engine.layers[lk]); sfx.click(); }
    }
  });

  window.addEventListener('resize', () => handleResize());

  // Animate the mini 4-D Spacetime Radar photon cleanly at 20 FPS (pauses when hidden/collapsed/unfocused!)
  let radarRaf = null;
  let lastRadarMs = 0;
  const startRadar = () => {
    if (radarRaf !== null || document.hidden) return;
    const step = (now) => {
      if (document.hidden) { radarRaf = null; return; }
      radarRaf = requestAnimationFrame(step);
      if (state.rightCollapsed) return;
      const interval = document.hasFocus() ? 50 : 250;
      if (now - lastRadarMs < interval) return;
      lastRadarMs = now;
      radarWidget.draw(now);
    };
    radarRaf = requestAnimationFrame(step);
  };
  const stopRadar = () => {
    if (radarRaf !== null) { cancelAnimationFrame(radarRaf); radarRaf = null; }
  };

  document.addEventListener('visibilitychange', () => {
    engine.setPaused(document.hidden);
    if (document.hidden) stopRadar();
    else startRadar();
  });
  startRadar();
}

// ============================================================================
// INIT SEQUENCE
// ============================================================================
function init() {
  bindUI();
  renderBookmarksList();
  renderCatalogList();

  // Parse URL params BEFORE any state setter calls syncUrlState()!
  const params = new URLSearchParams(window.location.search);

  // Restore saved theme & URL params
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_PREFS) || '{}');
    if (saved.theme && !params.get('theme')) setTheme(saved.theme);
  } catch {}

  if (params.get('theme')) setTheme(params.get('theme'));
  if (params.get('mode')) setMode(params.get('mode'));
  if (params.get('metric') && engine.mode === 'cone') setConeMetric(params.get('metric'));

  applyActiveLookback(cosmo.cmbLookbackGyr * 1e9);

  // Default featured target: JADES-GS-z14-0 (or URL ?target=...)
  const requestedId = params.get('target') || 'jades-gs-z14-0';
  const initialObj =
    engine.enrichedAnchors.find((a) => a.id === requestedId) ||
    engine.enrichedAnchors.find((a) => a.featured) ||
    engine.enrichedAnchors[0];
  if (initialObj) selectTarget(initialObj, { fly: false });

  if (params.get('pilot') === '1') setPilotMode(true);

  appendLog('OK', 'LIGHTCONE 4-D OBSERVABLE UNIVERSE ENGINE ONLINE (PLANCK 2018 ΛCDM).');
  if (engine.ephemeris) {
    const m = engine.ephemeris.bodies.moon;
    appendLog('OK', `LIVE JPL KEPLERIAN EPHEMERIS SYNCED (${engine.ephemeris.isoDate} UT · MOON ${m.phaseName.toUpperCase()} ${m.illumPct}%).`);
  }
  appendLog('INFO', 'CLICK ✦ PILOT [P] TO FLY A 6-DOF STARSHIP · TYPE "date YYYY-MM-DD" TO JUMP PLANETARY ORBITS.');

  loadEmpiricalArchives();
}

init();
