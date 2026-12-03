// ============================================================================
// LIGHTCONE // FUTURISTIC STARSHIP GLASS COMBINER AVIONICS & DIEGETIC MFDs
// ============================================================================
// Drives the multi-layer futuristic starship cockpit experience:
//   1. Holographic Forward Glass Combiner HUD (`drawPilotAvionics`):
//      - Sleek Upper Galactic Heading Ribbon tucked under the overhead canopy arch
//      - Roll-Stabilized Bank Angle Scale & Minimalist Pitch Ladder
//      - Real 3D Newtonian Flight-Path Vector (-o-) + Center Nose Boresight
//      - Wide Panoramic Segmented Velocity & 4-D Relativistic Chronometer Arcs
//      - Off-Screen Target Steering Chevron hugging the inner combiner circle
//   2. Live Diegetic 3D-Canted Multi-Function Displays (`drawCockpitMfds`):
//      - LEFT MFD: Elite-style 3D Holographic Ellipsoid Proximity Scanner with
//        vertical target/planet elevation stalks + segmented Drive Core bars
//      - RIGHT MFD: Live 4-D Past Lightcone Curve with pulsing Ship Worldline
//        + Locked Target Telemetry & Ambient CMB / Hubble Flow monitor
//   3. Dual-Depth Canopy Parallax & Hyperdrive Reactivity (`updateCanopyParallax`):
//      - Independent mid-depth armored canopy + foreground glare-shield parallax
//      - Live solar specular glass sheen + Hyperdrive micro-vibration & amber shift

import { MPC_TO_LY, formatDistanceLy, formatLookbackYr, formatRedshift } from './cosmology.js';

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

function prepMfdCanvas(canvas) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(120, Math.round(rect.width || canvas.width || 248));
  const h = Math.max(60, Math.round(rect.height || canvas.height || 106));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// ============================================================================
// 1. HOLOGRAPHIC FORWARD GLASS COMBINER AVIONICS
// ============================================================================
export function drawPilotAvionics(ctx, width, height, telemetry, selectedScreen, selectedObj, now) {
  const t = getTheme();
  const isFull = telemetry.canopyMode !== 'visor';
  const cx = width * 0.5;
  const cy = isFull ? height * 0.455 : height * 0.48;
  const minDim = Math.min(width, height);
  const ringR = Math.max(138, Math.min(282, minDim * 0.315));
  const warpGlow = telemetry.warpFactor || 0;
  const primaryCol = warpGlow > 0.35 ? t.warn : t.accent;

  // Subtle inertial HUD parallax from angular velocity & lateral thrust
  const pxOff = (telemetry.parallaxX || 0) * 0.42;
  const pyOff = (telemetry.parallaxY || 0) * 0.42;

  ctx.save();

  // --------------------------------------------------------------------------
  // A. TOP GALACTIC COMPASS RIBBON (TUCKED CLEANLY BELOW OVERHEAD CANOPY ARCH)
  // --------------------------------------------------------------------------
  const tapeW = Math.min(410, width * 0.34);
  const tapeX = cx - tapeW * 0.5;
  const tapeY = isFull ? Math.max(58, height * 0.068) : 28;
  const headingDeg = ((telemetry.headingDeg % 360) + 360) % 360;
  const fovSpanDeg = 90;

  ctx.save();
  // Translucent etched holographic combiner strip
  const gradTape = ctx.createLinearGradient(tapeX, 0, tapeX + tapeW, 0);
  gradTape.addColorStop(0, 'rgba(2, 10, 22, 0)');
  gradTape.addColorStop(0.15, 'rgba(2, 10, 22, 0.58)');
  gradTape.addColorStop(0.85, 'rgba(2, 10, 22, 0.58)');
  gradTape.addColorStop(1, 'rgba(2, 10, 22, 0)');
  ctx.fillStyle = gradTape;
  ctx.fillRect(tapeX, tapeY - 12, tapeW, 24);

  // Fine combiner baseline with tapered alpha
  ctx.strokeStyle = primaryCol;
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tapeX + 14, tapeY + 11);
  ctx.lineTo(tapeX + tapeW - 14, tapeY + 11);
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(tapeX + 6, tapeY - 13, tapeW - 12, 26);
  ctx.clip();

  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.textAlign = 'center';
  const startDeg = Math.floor((headingDeg - fovSpanDeg * 0.6) / 5) * 5;
  const endDeg = Math.ceil((headingDeg + fovSpanDeg * 0.6) / 5) * 5;
  const cardinals = { 0: 'SGR A*', 90: 'CYG 090', 180: 'ANTI 180', 270: 'VELA 270' };

  for (let d = startDeg; d <= endDeg; d += 5) {
    const norm = ((d % 360) + 360) % 360;
    const diff = d - headingDeg;
    const x = cx + (diff / fovSpanDeg) * tapeW;
    const edgeFade = Math.max(0, 1 - Math.pow(Math.abs(x - cx) / (tapeW * 0.5), 2.4));
    const isMajor = norm % 30 === 0;
    const isCard = norm % 90 === 0;

    ctx.strokeStyle = isCard ? t.secondary : primaryCol;
    ctx.globalAlpha = (isMajor ? 0.82 : 0.34) * edgeFade;
    ctx.beginPath();
    ctx.moveTo(x, tapeY + 11);
    ctx.lineTo(x, tapeY + (isMajor ? 3 : 7.5));
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isCard ? t.secondary : t.dim;
      ctx.globalAlpha = (isCard ? 0.96 : 0.78) * edgeFade;
      ctx.fillText(cardinals[norm] || `${String(norm).padStart(3, '0')}°`, x, tapeY);
    }
  }

  // Locked target bearing diamond on compass ribbon
  if (telemetry.targetBearingDeg !== null && telemetry.targetBearingDeg !== undefined) {
    let dBear = telemetry.targetBearingDeg - headingDeg;
    while (dBear > 180) dBear -= 360;
    while (dBear < -180) dBear += 360;
    const tx = Math.max(tapeX + 12, Math.min(tapeX + tapeW - 12, cx + (dBear / fovSpanDeg) * tapeW));
    ctx.fillStyle = t.warn;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(tx, tapeY + 11);
    ctx.lineTo(tx - 4.5, tapeY + 4.5);
    ctx.lineTo(tx, tapeY + 1.5);
    ctx.lineTo(tx + 4.5, tapeY + 4.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Digital Heading Readout Pill right beneath center lubber caret
  ctx.fillStyle = primaryCol;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(cx, tapeY + 12);
  ctx.lineTo(cx - 4.5, tapeY + 18);
  ctx.lineTo(cx + 4.5, tapeY + 18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(2, 9, 20, 0.78)';
  ctx.fillRect(cx - 24, tapeY + 19, 48, 13);
  ctx.strokeStyle = primaryCol;
  ctx.globalAlpha = 0.48;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(cx - 24, tapeY + 19, 48, 13);
  ctx.fillStyle = t.text;
  ctx.globalAlpha = 0.92;
  ctx.font = '700 8.5px "SF Mono", Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`l ${String(Math.round(headingDeg)).padStart(3, '0')}°`, cx, tapeY + 28.5);

  // --------------------------------------------------------------------------
  // B. CENTER COMBINER GLASS: BANK ARC, PITCH LADDER, BORESIGHT & PROGRADE FPV
  // --------------------------------------------------------------------------
  ctx.save();
  ctx.translate(cx + pxOff, cy + pyOff);

  // 1. Subtle Top Bank Roll Angle Arc (-45° .. 0° .. +45°)
  const bankR = ringR * 0.74;
  ctx.save();
  ctx.strokeStyle = primaryCol;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, bankR, -Math.PI * 0.5 - 0.78, -Math.PI * 0.5 + 0.78);
  ctx.stroke();

  for (const deg of [-45, -30, -15, 0, 15, 30, 45]) {
    const a = -Math.PI * 0.5 + (deg * Math.PI) / 180;
    const len = deg === 0 ? 7 : deg % 30 === 0 ? 5.5 : 3.5;
    ctx.globalAlpha = deg === 0 ? 0.65 : 0.34;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * bankR, Math.sin(a) * bankR);
    ctx.lineTo(Math.cos(a) * (bankR - len), Math.sin(a) * (bankR - len));
    ctx.stroke();
  }
  // Live roll pointer caret
  const rollClamped = Math.max(-0.78, Math.min(0.78, -(telemetry.rollRad || 0)));
  const ra = -Math.PI * 0.5 + rollClamped;
  ctx.save();
  ctx.rotate(ra + Math.PI * 0.5);
  ctx.fillStyle = primaryCol;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, -bankR + 1);
  ctx.lineTo(-3.5, -bankR + 7);
  ctx.lineTo(3.5, -bankR + 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 2. Minimalist Roll-Stabilized Pitch Ladder (whisper-light so planets shine through!)
  ctx.save();
  ctx.rotate(-(telemetry.rollRad || 0));
  const pitchPxPerDeg = 3.0;
  const pitchDeg = telemetry.pitchDeg || 0;

  ctx.beginPath();
  ctx.arc(0, 0, ringR * 0.50, 0, Math.PI * 2);
  ctx.clip();

  ctx.font = '600 7.5px "SF Mono", Menlo, monospace';
  for (let p = -45; p <= 45; p += 15) {
    const y = (pitchDeg - p) * pitchPxPerDeg;
    if (Math.abs(y) > ringR * 0.46) continue;
    const isHorizon = p === 0;
    const halfW = isHorizon ? 64 : 32;
    const gap = isHorizon ? 26 : 18;
    const vertFade = Math.max(0, 1 - Math.abs(y) / (ringR * 0.48));
    ctx.strokeStyle = isHorizon ? primaryCol : t.dim;
    ctx.globalAlpha = (isHorizon ? 0.38 : 0.22) * vertFade;
    ctx.lineWidth = isHorizon ? 1.1 : 0.85;
    ctx.setLineDash(p < 0 ? [3, 3] : []);

    ctx.beginPath();
    ctx.moveTo(-halfW, y);
    ctx.lineTo(-gap, y);
    ctx.moveTo(gap, y);
    ctx.lineTo(halfW, y);
    const tickDir = p >= 0 ? 4 : -4;
    ctx.moveTo(-halfW, y);
    ctx.lineTo(-halfW, y + tickDir);
    ctx.moveTo(halfW, y);
    ctx.lineTo(halfW, y + tickDir);
    ctx.stroke();

    if (!isHorizon) {
      ctx.setLineDash([]);
      ctx.fillStyle = t.dim;
      ctx.globalAlpha = 0.38 * vertFade;
      ctx.textAlign = 'right';
      ctx.fillText(`${p > 0 ? '+' : ''}${p}`, -halfW - 4, y + 2.5);
      ctx.textAlign = 'left';
      ctx.fillText(`${p > 0 ? '+' : ''}${p}`, halfW + 4, y + 2.5);
    }
  }
  ctx.restore();

  // 3. Real 3D Newtonian Flight-Path Vector (FPV / Prograde Marker -o-)
  if (telemetry.localVel) {
    const [vx, vy, vz] = telemetry.localVel;
    const spd = Math.hypot(vx, vy, vz);
    if (spd > 0.35 && vz < 1.0) {
      const fwd = Math.max(2.5, -vz);
      const fpX = Math.max(-ringR * 0.55, Math.min(ringR * 0.55, (vx / fwd) * 145));
      const fpY = Math.max(-ringR * 0.45, Math.min(ringR * 0.45, (-vy / fwd) * 145));
      ctx.save();
      ctx.translate(fpX, fpY);
      ctx.strokeStyle = t.ok;
      ctx.globalAlpha = Math.min(0.78, spd * 0.25);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-5.5, 0);
      ctx.moveTo(5.5, 0);
      ctx.lineTo(13, 0);
      ctx.moveTo(0, -5.5);
      ctx.lineTo(0, -10.5);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Crisp Fixed Ship Nose Boresight (- · -)
  ctx.strokeStyle = primaryCol;
  ctx.globalAlpha = 0.82;
  ctx.lineWidth = 1.3;
  const bGap = 7 + warpGlow * 4;
  ctx.beginPath();
  ctx.moveTo(-bGap - 11, 0);
  ctx.lineTo(-bGap, 0);
  ctx.lineTo(-bGap, 3.5);
  ctx.moveTo(bGap + 11, 0);
  ctx.lineTo(bGap, 0);
  ctx.lineTo(bGap, 3.5);
  ctx.stroke();

  ctx.fillStyle = warpGlow > 0.35 ? t.warn : '#ffffff';
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // --------------------------------------------------------------------------
  // C. WIDE PANORAMIC SIDE COMBINER ARCS (UNCLUTTERED AROUND CENTER PLANETS!)
  // --------------------------------------------------------------------------
  const arcR = ringR * 0.96;

  // Left Segmented Drive Core & Velocity Arc (150° to 210°)
  const lStart = (150 * Math.PI) / 180;
  const lEnd = (210 * Math.PI) / 180;
  const segments = 14;
  const speedFrac = Math.max(0.05, Math.min(1, telemetry.speedNorm || 0));
  const litSegs = Math.round(speedFrac * segments);

  for (let i = 0; i < segments; i++) {
    const a0 = lStart + ((lEnd - lStart) * i) / segments + 0.012;
    const a1 = lStart + ((lEnd - lStart) * (i + 1)) / segments - 0.012;
    const lit = i < litSegs;
    ctx.strokeStyle = lit ? (warpGlow > 0.35 ? t.warn : i > 10 ? t.warn : t.ok) : primaryCol;
    ctx.globalAlpha = lit ? 0.86 : 0.16;
    ctx.lineWidth = lit ? 3.4 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, a0, a1);
    ctx.stroke();
  }

  // Left Readout
  ctx.textAlign = 'right';
  ctx.font = '700 8px "SF Mono", Menlo, monospace';
  ctx.fillStyle = warpGlow > 0.35 ? t.warn : t.dim;
  ctx.globalAlpha = 0.9;
  const driveTag = telemetry.autopilot ? 'AUTOPILOT WARP' : warpGlow > 0.35 ? 'HYPERDRIVE ENGAGED' : 'IMPULSE DRIVE';
  ctx.fillText(driveTag, -arcR - 12, -13);
  ctx.font = '800 11px "SF Mono", Menlo, monospace';
  ctx.fillStyle = warpGlow > 0.35 ? t.warn : t.text;
  ctx.fillText(telemetry.speedLabel || 'STATION-KEEP', -arcR - 12, 1);
  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.fillStyle = primaryCol;
  ctx.fillText(`THROTTLE ${telemetry.throttleMul.toFixed(1)}×`, -arcR - 12, 14);

  // Right Segmented 4-D Relativistic Chronometer Arc (-30° to +30°)
  const rStart = (30 * Math.PI) / 180;
  const rEnd = (-30 * Math.PI) / 180;
  const timeFrac = Math.max(0.04, Math.min(1, telemetry.lookbackFrac || 0));
  const litTimeSegs = Math.max(1, Math.round(timeFrac * segments));
  const chronoCol = telemetry.shipZ > 5 ? t.crit : telemetry.shipZ > 0.5 ? t.warn : t.accent;

  for (let i = 0; i < segments; i++) {
    const a0 = rStart - ((rStart - rEnd) * (i + 1)) / segments + 0.012;
    const a1 = rStart - ((rStart - rEnd) * i) / segments - 0.012;
    const lit = i < litTimeSegs;
    ctx.strokeStyle = lit ? chronoCol : t.accent;
    ctx.globalAlpha = lit ? 0.88 : 0.16;
    ctx.lineWidth = lit ? 3.4 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, a0, a1);
    ctx.stroke();
  }

  // Right 4-D Readout
  ctx.textAlign = 'left';
  ctx.font = '700 8px "SF Mono", Menlo, monospace';
  ctx.fillStyle = t.secondary;
  ctx.globalAlpha = 0.95;
  ctx.fillText(telemetry.eraName || 'LOCAL SPACE', arcR + 12, -14);
  ctx.font = '800 11px "SF Mono", Menlo, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${formatLookbackYr(telemetry.shipLookbackYr)} AGO`, arcR + 12, 0);
  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.fillStyle = t.accent;
  const zDisp = telemetry.shipZ > 900
    ? ' · z=1090 CMB'
    : telemetry.shipZ >= 0.005
      ? ` · z=${formatRedshift(telemetry.shipZ)}`
      : '';
  ctx.fillText(`${formatDistanceLy(telemetry.shipComovingLy)}${zDisp}`, arcR + 12, 13);
  if (telemetry.shipRecessionC >= 0.05) {
    ctx.fillStyle = telemetry.shipRecessionC > 1 ? t.crit : t.dim;
    ctx.fillText(`HUBBLE FLOW ${telemetry.shipRecessionC.toFixed(2)} c`, arcR + 12, 25);
  }

  // --------------------------------------------------------------------------
  // D. OFF-SCREEN TARGET STEERING CHEVRON (HUGS INNER COMBINER CIRCLE)
  // --------------------------------------------------------------------------
  if (selectedObj && telemetry.targetDirLocal) {
    const [lx, ly, lz] = telemetry.targetDirLocal;
    const isBehind = lz > -0.15;
    const isOffCenter = !selectedScreen ||
      selectedScreen.sx < 70 || selectedScreen.sx > width - 70 ||
      selectedScreen.sy < 70 || selectedScreen.sy > height - 175;

    if (isBehind || isOffCenter) {
      const ang = Math.atan2(-ly, lx);
      const chevR = ringR * 0.68;
      const pulse = 0.72 + 0.28 * Math.sin(now * 0.008);
      ctx.save();
      ctx.rotate(ang);
      ctx.translate(chevR, 0);
      ctx.fillStyle = selectedObj.color || t.warn;
      ctx.globalAlpha = 0.94 * pulse;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      const tx = Math.cos(ang) * (chevR - 30);
      const ty = Math.sin(ang) * (chevR - 20);
      ctx.font = '700 8px "SF Mono", Menlo, monospace';
      ctx.fillStyle = selectedObj.color || t.warn;
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.92;
      ctx.fillText(`▸ ${selectedObj.name.toUpperCase()}`, tx, ty);
    }
  }

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 2. LIVE DIEGETIC 3D-CANTED COCKPIT MFD SCREENS (LEFT RADAR + RIGHT 4D SCOPE)
// ============================================================================
export function drawCockpitMfds(leftCanvas, rightCanvas, telemetry, selectedObj, cosmo, now) {
  const t = getTheme();
  const warpGlow = telemetry.warpFactor || 0;
  const primary = warpGlow > 0.35 ? t.warn : t.accent;

  // Update MFD status header badges smoothly
  const leftTagEl = document.getElementById('mfdLeftTag');
  if (leftTagEl) {
    leftTagEl.textContent = telemetry.autopilot ? 'AUTOPILOT' : warpGlow > 0.35 ? 'HYPERDRIVE' : 'IMPULSE';
  }
  const rightTagEl = document.getElementById('mfdRightTag');
  if (rightTagEl) {
    rightTagEl.textContent = telemetry.shipZ > 900
      ? 'z=1090'
      : telemetry.shipZ >= 0.01
        ? `z=${formatRedshift(telemetry.shipZ)}`
        : telemetry.shipComovingLy < 0.05
          ? 'SOLAR'
          : 'LOCAL';
  }

  // --------------------------------------------------------------------------
  // LEFT MFD: ELITE-STYLE 3D HOLOGRAPHIC SPATIAL SCANNER & DRIVE CORE
  // --------------------------------------------------------------------------
  const left = prepMfdCanvas(leftCanvas);
  if (left) {
    const { ctx, w, h } = left;
    ctx.clearRect(0, 0, w, h);

    // Divide: Left 66% = 3D Ellipsoid Scanner, Right 34% = Drive Capacitor & Attitude
    const splitX = Math.round(w * 0.66);
    const rx = splitX * 0.44;
    const ry = h * 0.34;
    const scx = splitX * 0.5;
    const scy = h * 0.54;

    // Perspective-tilted scanner rings
    ctx.save();
    for (const frac of [1.0, 0.66, 0.33]) {
      ctx.strokeStyle = primary;
      ctx.globalAlpha = frac === 1.0 ? 0.46 : 0.22;
      ctx.lineWidth = frac === 1.0 ? 1.1 : 0.8;
      ctx.beginPath();
      ctx.ellipse(scx, scy, rx * frac, ry * frac, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle rotating sweep beam
    const sweepAng = (now * 0.0014) % (Math.PI * 2);
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx + Math.cos(sweepAng) * rx, scy + Math.sin(sweepAng) * ry);
    ctx.stroke();

    // Forward field-of-view cone pointing straight up (-Z ahead)
    ctx.fillStyle = primary;
    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx - rx * 0.58, scy - ry * 0.86);
    ctx.lineTo(scx + rx * 0.58, scy - ry * 0.86);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx - rx * 0.56, scy - ry * 0.84);
    ctx.moveTo(scx, scy);
    ctx.lineTo(scx + rx * 0.56, scy - ry * 0.84);
    ctx.stroke();

    // Plot real 3D celestial blips with vertical elevation stalks!
    const blips = telemetry.radarBlips || [];
    for (const b of blips) {
      // Ship-local: +x right, +y up, -z ahead (maps to -ry on scanner!)
      const bx = scx + b.x * rx;
      const byBase = scy + b.z * ry;
      const elevPx = -b.y * (h * 0.36);
      const byTip = Math.max(8, Math.min(h - 6, byBase + elevPx));

      // Vertical elevation stalk connecting blip to scanner plane
      ctx.strokeStyle = b.isTarget ? t.warn : b.color;
      ctx.globalAlpha = b.isTarget ? 0.9 : 0.48;
      ctx.lineWidth = b.isTarget ? 1.2 : 0.85;
      ctx.beginPath();
      ctx.moveTo(bx, byBase);
      ctx.lineTo(bx, byTip);
      ctx.stroke();

      // Footprint tick on horizontal plane
      ctx.fillStyle = b.isTarget ? t.warn : b.color;
      ctx.globalAlpha = 0.4;
      ctx.fillRect(bx - 1.5, byBase - 0.5, 3, 1);

      // Blip head
      ctx.globalAlpha = b.isTarget ? 1.0 : 0.85;
      ctx.fillStyle = b.isTarget ? t.warn : b.color;
      const rDot = b.isTarget ? 2.8 : b.isSolar ? 2.1 : 1.5;
      ctx.beginPath();
      ctx.arc(bx, byTip, rDot, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing lock brackets around active target blip
      if (b.isTarget) {
        const pR = 5.5 + Math.sin(now * 0.008) * 1.2;
        ctx.strokeStyle = t.warn;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - pR, byTip - pR, pR * 2, pR * 2);
      }
    }

    // Center Ship Delta Icon (▲)
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(scx, scy - 4.5);
    ctx.lineTo(scx - 3.5, scy + 3.5);
    ctx.lineTo(scx, scy + 1.5);
    ctx.lineTo(scx + 3.5, scy + 3.5);
    ctx.closePath();
    ctx.fill();

    // Vertical divider
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(splitX, 6);
    ctx.lineTo(splitX, h - 6);
    ctx.stroke();

    // Right column: Segmented Drive Core Capacitor + Attitude Readouts
    const rx0 = splitX + 7;
    const rw = w - rx0 - 6;
    ctx.font = '700 7px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.dim;
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'left';
    ctx.fillText('DRIVE CORE', rx0, 12);

    const bars = 10;
    const activeBars = Math.max(1, Math.round((telemetry.speedNorm * 0.7 + warpGlow * 0.3) * bars));
    const barW = (rw - (bars - 1) * 2) / bars;
    for (let i = 0; i < bars; i++) {
      const lit = i < activeBars;
      ctx.fillStyle = lit ? (i >= 7 || warpGlow > 0.35 ? t.warn : t.ok) : 'rgba(255,255,255,0.08)';
      ctx.globalAlpha = lit ? 0.92 : 0.4;
      ctx.fillRect(rx0 + i * (barW + 2), 16, barW, 10);
    }

    // Telemetry lines (clean non-overlapping vertical cadence!)
    ctx.globalAlpha = 0.95;
    ctx.font = '700 7.2px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.dim;
    ctx.fillText('VEL', rx0, 38);
    ctx.fillStyle = warpGlow > 0.35 ? t.warn : t.text;
    ctx.textAlign = 'right';
    ctx.fillText((telemetry.speedLabel || 'HOLD').slice(0, 11), w - 6, 38);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('THR', rx0, 50);
    ctx.fillStyle = primary;
    ctx.textAlign = 'right';
    ctx.fillText(`${telemetry.throttleMul.toFixed(1)}×`, w - 6, 50);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('PIT', rx0, 62);
    ctx.fillStyle = t.text;
    ctx.textAlign = 'right';
    const pDeg = Math.round(telemetry.pitchDeg || 0);
    ctx.fillText(`${pDeg >= 0 ? '+' : ''}${pDeg}°`, w - 6, 62);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('ROL', rx0, 74);
    ctx.fillStyle = t.text;
    ctx.textAlign = 'right';
    const rDeg = Math.round(((telemetry.rollRad || 0) * 180) / Math.PI);
    ctx.fillText(`${rDeg >= 0 ? '+' : ''}${rDeg}°`, w - 6, 74);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.ok;
    ctx.globalAlpha = 0.88;
    ctx.fillText('RCS 6-DOF OK', rx0, h - 5);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // RIGHT MFD: LIVE 4-D PAST LIGHTCONE CURVE & TARGET TELEMETRY SCOPE
  // --------------------------------------------------------------------------
  const right = prepMfdCanvas(rightCanvas);
  if (right && cosmo) {
    const { ctx, w, h } = right;
    ctx.clearRect(0, 0, w, h);

    const splitX = Math.round(w * 0.43);
    const lcx = splitX * 0.5;
    const topY = 12;
    const botY = h - 12;
    const spanY = botY - topY;
    const maxR = splitX * 0.40;
    const age = Math.max(1, cosmo.ageGyr);
    const maxCom = Math.max(1, cosmo.particleHorizonGly);
    const peakProp = Math.max(1, (cosmo.angularDiameterMpc(1.6) * MPC_TO_LY) / 1e9);

    ctx.save();
    // Comoving 45° Minkowski cone
    ctx.strokeStyle = t.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lcx, topY);
    ctx.lineTo(lcx - maxR, botY);
    ctx.lineTo(lcx + maxR, botY);
    ctx.closePath();
    ctx.stroke();

    // Inner GR Proper-Distance Teardrop
    ctx.strokeStyle = t.warn;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const f = i / 20;
        const z = cosmo.zFromLookbackGyr(f * age * 0.998);
        const d = cosmo.describePoint({ z });
        const r = (d.properEmitGly / peakProp) * (maxR * 0.62);
        const y = topY + f * spanY;
        if (i === 0) ctx.moveTo(lcx + side * r, y);
        else ctx.lineTo(lcx + side * r, y);
      }
      ctx.stroke();
    }

    // Pulsing Ship Position along Past Lightcone!
    const fShip = Math.max(0, Math.min(1, telemetry.lookbackFrac || 0));
    const yShip = topY + fShip * spanY;
    const rShip = Math.min(maxR, ((telemetry.shipComovingLy / 1e9) / maxCom) * maxR);
    ctx.strokeStyle = t.ok;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(lcx - maxR * 0.9, yShip);
    ctx.lineTo(lcx + maxR * 0.9, yShip);
    ctx.stroke();

    ctx.fillStyle = t.ok;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(lcx + rShip, yShip, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Locked Target Dot on Cone
    if (selectedObj?.desc) {
      const fT = Math.max(0, Math.min(1, selectedObj.desc.lookbackGyr / age));
      const yT = topY + fT * spanY;
      const rT = Math.min(maxR, (selectedObj.desc.comovingGly / maxCom) * maxR);
      ctx.fillStyle = t.warn;
      ctx.beginPath();
      ctx.arc(lcx - rT, yT, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '700 6.8px "SF Mono", Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = t.ok;
    ctx.fillText('NOW', lcx, 8);
    ctx.fillStyle = t.crit;
    ctx.fillText('CMB 13.8G', lcx, h - 3);

    // Vertical divider
    ctx.strokeStyle = primary;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(splitX, 6);
    ctx.lineTo(splitX, h - 6);
    ctx.stroke();

    // Right column: Locked Target & Ship Spacetime Telemetry
    const tx0 = splitX + 7;
    ctx.textAlign = 'left';
    ctx.font = '700 7px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.secondary;
    ctx.globalAlpha = 0.9;
    ctx.fillText('TARGET LOCK', tx0, 12);

    const tName = selectedObj ? selectedObj.name.toUpperCase() : 'NO TARGET';
    ctx.font = '800 9px "SF Mono", Menlo, monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tName.slice(0, 16), tx0, 24);

    if (selectedObj?.desc) {
      ctx.font = '600 7.5px "SF Mono", Menlo, monospace';
      ctx.fillStyle = primary;
      const tMeta = selectedObj.desc.z >= 0.02
        ? `${formatLookbackYr(selectedObj.desc.lookbackYr)} · z=${formatRedshift(selectedObj.desc.z)}`
        : `${formatLookbackYr(selectedObj.desc.lookbackYr)} · ${formatDistanceLy(selectedObj.desc.comovingLy)}`;
      ctx.fillText(tMeta.slice(0, 20), tx0, 35);
    }

    // Divider line
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.moveTo(tx0, 42);
    ctx.lineTo(w - 6, 42);
    ctx.stroke();

    // Live Ship Epoch, Ambient CMB Temperature & Scale Factor
    ctx.font = '700 7px "SF Mono", Menlo, monospace';
    ctx.fillStyle = t.dim;
    ctx.fillText('SHIP LOOKBACK', tx0, 53);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(`${formatLookbackYr(telemetry.shipLookbackYr)}`, w - 6, 53);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('SHIP RANGE', tx0, 66);
    ctx.fillStyle = t.accent;
    ctx.textAlign = 'right';
    ctx.fillText(formatDistanceLy(telemetry.shipComovingLy), w - 6, 66);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('CMB TEMP', tx0, 79);
    const cmbK = telemetry.shipCmbTempK || 2.73;
    ctx.fillStyle = cmbK > 20 ? t.warn : t.ok;
    ctx.textAlign = 'right';
    ctx.fillText(cmbK < 100 ? `${cmbK.toFixed(2)} K` : `${Math.round(cmbK)} K`, w - 6, 79);

    ctx.textAlign = 'left';
    ctx.fillStyle = t.dim;
    ctx.fillText('EPOCH', tx0, 92);
    ctx.fillStyle = t.secondary;
    ctx.textAlign = 'right';
    ctx.fillText((telemetry.eraName || 'LOCAL').slice(0, 12), w - 6, 92);
    ctx.restore();
  }
}

// ============================================================================
// 3. DUAL-DEPTH CANOPY PARALLAX, SOLAR GLASS SHEEN & HYPERDRIVE VIBRATION
// ============================================================================
export function updateCanopyParallax(canopyEl, telemetry) {
  if (!canopyEl || canopyEl.classList.contains('hidden')) return;
  const warp = telemetry.warpFactor || 0;
  const now = telemetry.now || performance.now();

  // Subtle physical engine vibration when Hyperdrive surges!
  const vibX = warp > 0.22 ? Math.sin(now * 0.085) * warp * 1.45 : 0;
  const vibY = warp > 0.22 ? Math.cos(now * 0.112) * warp * 1.15 : 0;

  const basePx = (telemetry.parallaxX || 0) + vibX;
  const basePy = (telemetry.parallaxY || 0) + vibY;
  const roll = Math.max(-5.5, Math.min(5.5, -(telemetry.rollVelDeg || 0) * 0.11));
  const sunGlow = telemetry.sunGlare?.strength ?? 0.14;

  // Depth Plane 1 (Mid canopy frame): 1.0x shift
  canopyEl.style.setProperty('--canopy-x', `${basePx.toFixed(2)}px`);
  canopyEl.style.setProperty('--canopy-y', `${basePy.toFixed(2)}px`);
  // Depth Plane 2 (Foreground flight deck): 1.45x shift for genuine 3D interior depth!
  canopyEl.style.setProperty('--deck-x', `${(basePx * 1.45).toFixed(2)}px`);
  canopyEl.style.setProperty('--deck-y', `${(basePy * 1.45).toFixed(2)}px`);
  canopyEl.style.setProperty('--canopy-roll', `${roll.toFixed(2)}deg`);
  canopyEl.style.setProperty('--warp-glow', warp.toFixed(3));
  canopyEl.style.setProperty('--sun-glow', sunGlow.toFixed(3));
  canopyEl.classList.toggle('is-warping', warp > 0.35);
}
