// ============================================================================
// LIGHTCONE // CORELLIAN / MILLENNIUM FALCON-INSPIRED VIEWPORT CANOPY & AVIONICS
// ============================================================================
// Renders a sleek, tasteful, toggleable radial-strutted curved starship dome
// canopy (with physical pitch/roll/thrust parallax!) plus crisp holographic
// 6-DOF flight avionics directly onto the stage HUD canvas:
//   - Top Galactic Longitude Heading Ribbon (0°–360° with Sgr A* & target diamond)
//   - Center Dynamic Pitch Ladder, Bank Roll Arc & Flight-Path Reticle
//   - Left Warp Throttle & Physical Speed Arc (AU/s -> Gly/s)
//   - Right 4-D Relativistic Chronometer Arc (Ship Lookback Time & Redshift z)
//   - Off-screen Target Lead Chevron pointing straight toward any locked galaxy!

import { formatDistanceLy, formatLookbackYr, formatRedshift } from './cosmology.js';

function getTheme() {
  const cs = getComputedStyle(document.documentElement);
  return {
    accent: cs.getPropertyValue('--accent').trim() || '#00e5ff',
    secondary: cs.getPropertyValue('--secondary').trim() || '#f5b841',
    ok: cs.getPropertyValue('--ok').trim() || '#00ff9c',
    warn: cs.getPropertyValue('--warn').trim() || '#ffb000',
    crit: cs.getPropertyValue('--crit').trim() || '#ff3b6b',
    dim: cs.getPropertyValue('--text-dim').trim() || '#789cb8',
    text: cs.getPropertyValue('--text-main').trim() || '#d8f3ff',
  };
}

/**
 * Render dynamic holographic starship avionics directly onto the HiDPI HUD Canvas2D
 * while Pilot Mode is active.
 */
export function drawPilotAvionics(ctx, width, height, telemetry, selectedScreen, selectedObj, now) {
  const t = getTheme();
  const cx = width * 0.5;
  const cy = height * 0.48;
  const minDim = Math.min(width, height);
  const ringR = Math.max(120, Math.min(250, minDim * 0.28));

  // Subtle inertial HUD parallax from angular velocity & acceleration
  const pxOff = (telemetry.parallaxX || 0) * 0.45;
  const pyOff = (telemetry.parallaxY || 0) * 0.45;

  ctx.save();

  // --------------------------------------------------------------------------
  // 1. TOP GALACTIC HEADING COMPASS TAPE (l = 0°..360°)
  // --------------------------------------------------------------------------
  const tapeW = Math.min(360, width * 0.36);
  const tapeX = cx - tapeW * 0.5;
  const tapeY = 26;
  const headingDeg = ((telemetry.headingDeg % 360) + 360) % 360;
  const fovSpanDeg = 90;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 8, 18, 0.62)';
  ctx.fillRect(tapeX, tapeY - 12, tapeW, 24);
  ctx.strokeStyle = t.accent;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tapeX, tapeY + 12);
  ctx.lineTo(tapeX + tapeW, tapeY + 12);
  ctx.stroke();

  // Clip inside tape
  ctx.beginPath();
  ctx.rect(tapeX, tapeY - 12, tapeW, 26);
  ctx.clip();

  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.textAlign = 'center';
  const startDeg = Math.floor((headingDeg - fovSpanDeg * 0.6) / 5) * 5;
  const endDeg = Math.ceil((headingDeg + fovSpanDeg * 0.6) / 5) * 5;

  const cardinals = { 0: 'SGR A* 0°', 90: 'CYG 90°', 180: 'ANTI 180°', 270: 'VELA 270°' };

  for (let d = startDeg; d <= endDeg; d += 5) {
    const norm = ((d % 360) + 360) % 360;
    const diff = d - headingDeg;
    const x = cx + (diff / fovSpanDeg) * tapeW;
    const isMajor = norm % 30 === 0;
    const isCard = norm % 90 === 0;
    ctx.strokeStyle = isCard ? t.secondary : t.accent;
    ctx.globalAlpha = isMajor ? 0.78 : 0.32;
    ctx.beginPath();
    ctx.moveTo(x, tapeY + 12);
    ctx.lineTo(x, tapeY + (isMajor ? 4 : 8));
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = isCard ? t.secondary : t.dim;
      ctx.globalAlpha = isCard ? 0.95 : 0.72;
      ctx.fillText(cardinals[norm] || `${String(norm).padStart(3, '0')}°`, x, tapeY + 1);
    }
  }

  // Locked target bearing marker on heading tape
  if (telemetry.targetBearingDeg !== null && telemetry.targetBearingDeg !== undefined) {
    let dBear = telemetry.targetBearingDeg - headingDeg;
    while (dBear > 180) dBear -= 360;
    while (dBear < -180) dBear += 360;
    const tx = Math.max(tapeX + 6, Math.min(tapeX + tapeW - 6, cx + (dBear / fovSpanDeg) * tapeW));
    ctx.fillStyle = t.warn;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(tx, tapeY + 11);
    ctx.lineTo(tx - 4, tapeY + 5);
    ctx.lineTo(tx + 4, tapeY + 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Center heading lubber caret + digital heading box
  ctx.fillStyle = t.accent;
  ctx.beginPath();
  ctx.moveTo(cx, tapeY + 13);
  ctx.lineTo(cx - 4.5, tapeY + 19);
  ctx.lineTo(cx + 4.5, tapeY + 19);
  ctx.closePath();
  ctx.fill();

  // --------------------------------------------------------------------------
  // 2. CENTER HOLOGRAPHIC ARTIFICIAL HORIZON, PITCH LADDER & BORESIGHT
  // --------------------------------------------------------------------------
  ctx.save();
  ctx.translate(cx + pxOff, cy + pyOff);

  // Subtle roll-stabilized pitch ladder
  ctx.save();
  ctx.rotate(-(telemetry.rollRad || 0));
  const pitchPxPerDeg = 3.2;
  const pitchDeg = telemetry.pitchDeg || 0;

  ctx.beginPath();
  ctx.arc(0, 0, ringR * 0.56, 0, Math.PI * 2);
  ctx.clip();

  ctx.font = '600 8px "SF Mono", Menlo, monospace';
  for (let p = -60; p <= 60; p += 15) {
    const y = (pitchDeg - p) * pitchPxPerDeg;
    if (Math.abs(y) > ringR * 0.52) continue;
    const isHorizon = p === 0;
    const halfW = isHorizon ? 58 : 30;
    const gap = isHorizon ? 20 : 14;
    ctx.strokeStyle = isHorizon ? t.accent : t.dim;
    ctx.globalAlpha = isHorizon ? 0.52 : 0.28;
    ctx.lineWidth = isHorizon ? 1.2 : 0.9;
    ctx.setLineDash(p < 0 ? [4, 3] : []);

    ctx.beginPath();
    ctx.moveTo(-halfW, y);
    ctx.lineTo(-gap, y);
    ctx.moveTo(gap, y);
    ctx.lineTo(halfW, y);
    // Tiny vertical end-ticks pointing toward horizon
    const tickDir = p >= 0 ? 4 : -4;
    ctx.moveTo(-halfW, y);
    ctx.lineTo(-halfW, y + tickDir);
    ctx.moveTo(halfW, y);
    ctx.lineTo(halfW, y + tickDir);
    ctx.stroke();

    if (!isHorizon) {
      ctx.setLineDash([]);
      ctx.fillStyle = t.dim;
      ctx.globalAlpha = 0.45;
      ctx.textAlign = 'right';
      ctx.fillText(`${p > 0 ? '+' : ''}${p}`, -halfW - 4, y + 3);
      ctx.textAlign = 'left';
      ctx.fillText(`${p > 0 ? '+' : ''}${p}`, halfW + 4, y + 3);
    }
  }
  ctx.restore();

  // Fixed Starship Boresight Gun-Sight / Nose Reticle (-o-)
  const warpGlow = telemetry.warpFactor || 0;
  ctx.strokeStyle = warpGlow > 0.3 ? t.warn : t.accent;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5 + warpGlow * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-8, 0);
  ctx.moveTo(8, 0);
  ctx.lineTo(18, 0);
  ctx.moveTo(0, -11);
  ctx.lineTo(0, -6.5);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = warpGlow > 0.3 ? t.warn : '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // --------------------------------------------------------------------------
  // 3. LEFT ARC: WARP THROTTLE & SPEED   |   RIGHT ARC: 4-D CHRONOMETER
  // --------------------------------------------------------------------------
  const arcR = ringR * 0.82;

  // Left Throttle Arc (from 145° to 215°)
  const lStart = (145 * Math.PI) / 180;
  const lEnd = (215 * Math.PI) / 180;
  ctx.strokeStyle = t.accent;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, arcR, lStart, lEnd);
  ctx.stroke();

  const speedFrac = Math.max(0.03, Math.min(1, telemetry.speedNorm || 0));
  ctx.strokeStyle = warpGlow > 0.3 ? t.warn : t.ok;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, arcR, lStart, lStart + (lEnd - lStart) * speedFrac);
  ctx.stroke();

  // Left Arc Readout
  ctx.textAlign = 'right';
  ctx.font = '700 8px "SF Mono", Menlo, monospace';
  ctx.fillStyle = warpGlow > 0.3 ? t.warn : t.dim;
  ctx.globalAlpha = 0.9;
  const driveTag = telemetry.autopilot ? 'AUTOPILOT WARP' : warpGlow > 0.35 ? 'HYPERDRIVE ENGAGED' : 'IMPULSE DRIVE';
  ctx.fillText(driveTag, -arcR - 10, -14);
  ctx.font = '800 11px "SF Mono", Menlo, monospace';
  ctx.fillStyle = warpGlow > 0.3 ? t.warn : t.text;
  ctx.fillText(telemetry.speedLabel || 'STATION-KEEP', -arcR - 10, 0);
  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.fillStyle = t.accent;
  ctx.fillText(`THROTTLE ${telemetry.throttleMul.toFixed(1)}×`, -arcR - 10, 14);

  // Right 4-D Chronometer Arc (from -35° to +35°)
  const rStart = (35 * Math.PI) / 180;
  const rEnd = (-35 * Math.PI) / 180;
  ctx.strokeStyle = t.accent;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, arcR, rEnd, rStart);
  ctx.stroke();

  const timeFrac = Math.max(0.02, Math.min(1, telemetry.lookbackFrac || 0));
  ctx.strokeStyle = telemetry.shipZ > 5 ? t.crit : telemetry.shipZ > 0.5 ? t.warn : t.accent;
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, arcR, rStart - (rStart - rEnd) * timeFrac, rStart);
  ctx.stroke();

  // Right Arc 4-D Readout (Ship's live lookback time & distance from Earth!)
  ctx.textAlign = 'left';
  ctx.font = '700 8px "SF Mono", Menlo, monospace';
  ctx.fillStyle = t.secondary;
  ctx.globalAlpha = 0.95;
  ctx.fillText(telemetry.eraName || 'LOCAL SPACE', arcR + 10, -16);
  ctx.font = '800 11px "SF Mono", Menlo, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${formatLookbackYr(telemetry.shipLookbackYr)} AGO`, arcR + 10, -2);
  ctx.font = '600 8.5px "SF Mono", Menlo, monospace';
  ctx.fillStyle = t.accent;
  const zDisp = telemetry.shipZ > 900
    ? ' · z=1090 CMB'
    : telemetry.shipZ >= 0.005
      ? ` · z=${formatRedshift(telemetry.shipZ)}`
      : '';
  ctx.fillText(`${formatDistanceLy(telemetry.shipComovingLy)}${zDisp}`, arcR + 10, 12);
  if (telemetry.shipRecessionC >= 0.05) {
    ctx.fillStyle = telemetry.shipRecessionC > 1 ? t.crit : t.dim;
    ctx.fillText(`HUBBLE FLOW ${telemetry.shipRecessionC.toFixed(2)} c`, arcR + 10, 24);
  }

  // --------------------------------------------------------------------------
  // 4. OFF-SCREEN TARGET STEERING CHEVRON (HUGS INNER HUD RING!)
  // --------------------------------------------------------------------------
  if (selectedObj && telemetry.targetDirLocal) {
    const [lx, ly, lz] = telemetry.targetDirLocal; // Camera-local direction (-Z is ahead!)
    const isBehind = lz > -0.15;
    const isOffCenter = !selectedScreen ||
      selectedScreen.sx < 50 || selectedScreen.sx > width - 50 ||
      selectedScreen.sy < 50 || selectedScreen.sy > height - 90;

    if (isBehind || isOffCenter) {
      const ang = Math.atan2(-ly, lx);
      const chevR = ringR * 0.64;
      const pulse = 0.72 + 0.28 * Math.sin(now * 0.008);
      ctx.save();
      ctx.rotate(ang);
      ctx.translate(chevR, 0);
      ctx.fillStyle = selectedObj.color || t.warn;
      ctx.globalAlpha = 0.92 * pulse;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Label tucked cleanly inside the inner avionics ring so it never hits speed/chronometer arcs!
      const tx = Math.cos(ang) * (chevR - 26);
      const ty = Math.sin(ang) * (chevR - 18);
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

/**
 * Update physical cockpit canopy parallax CSS variables smoothly every frame.
 */
export function updateCanopyParallax(canopyEl, telemetry) {
  if (!canopyEl || canopyEl.classList.contains('hidden')) return;
  const px = (telemetry.parallaxX || 0).toFixed(2);
  const py = (telemetry.parallaxY || 0).toFixed(2);
  const roll = Math.max(-6, Math.min(6, -(telemetry.rollVelDeg || 0) * 0.12)).toFixed(2);
  const warp = (telemetry.warpFactor || 0).toFixed(3);
  canopyEl.style.setProperty('--canopy-x', `${px}px`);
  canopyEl.style.setProperty('--canopy-y', `${py}px`);
  canopyEl.style.setProperty('--canopy-roll', `${roll}deg`);
  canopyEl.style.setProperty('--warp-glow', warp);
}
