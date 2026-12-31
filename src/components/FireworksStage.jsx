import { useEffect, useRef, useState } from 'react';
import fireworksSound from '../assets/fireworks-sound.mp3';

/**
 * Celebration stage — replaces the old Countdown + FireworksStage.
 * One continuous canvas sequence (22.4s incl. 2.5s idle, then quick fade to Memory Cards):
 *   0.0-2.5s idle bg, then 2.5-12.5s countdown  glitter countdown 10..1 at 1s each (top-right) + centre rocket
 *   10.0s      gold bloom burst + ring of 6 coloured satellites
 *   10.0-13.3s burst showers down and settles into a gold dust cloud
 *   12.55s     dust particles fly together into "2027"
 *   13.30s     "Happy New Year" types itself left-to-right above it
 *   14.70s     finale salvo of 8 coloured shells behind the text
 *   16.95s     the letters drip, then rain down (dust.fall)
 * Fireworks sound (fireworks-sound.mp3) starts 0.2s BEFORE the
 * countdown ends (t=12.3s) and stops 0.4s BEFORE the sequence ends
 * (t=22.0s). It is unlocked with a silent play/pause on mount
 * (still inside the login-click gesture) so the scheduled play at
 * 9.8s is allowed by browser autoplay policies; if that play is
 * still rejected, the next tap/click starts it mid-window.
 */
const AUDIO_START = 12.3;  /* MIDNIGHT (12.5) - 0.2s */
const AUDIO_STOP = 22.0;  /* LOOP (22.4) - 0.4s */

export default function FireworksStage({ onDone }) {
  const canvasRef = useRef(null);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let cancelled = false;
    let raf = 0;
    let fadeTimer = 0;
    let resizeTimer = null;
    let ro = null;
    let simT = 0;
    let prevT = 0;
    let lastNow = performance.now();
    let finished = false;
    let audioPending = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) { simT = 17.7; prevT = 17.7; }

    /* ---- Fireworks sound, synced to this sequence ---- */
    const audio = new Audio(fireworksSound);
    audio.preload = 'auto';
    audio.volume = 0.9;
    const stopAudio = () => {
      audioPending = false;
      audio.pause();
      try { audio.currentTime = 0; } catch { /* already released */ }
    };
    const startAudio = () => {
      try { audio.currentTime = 0; } catch { /* not loaded yet */ }
      audio.play().then(() => { audioPending = false; }).catch(() => { audioPending = true; });
    };
    /* Unlock media while still inside the login-click gesture. */
    audio.play().then(() => { audio.pause(); try { audio.currentTime = 0; } catch { /* noop */ } }).catch(() => {});
    const onGesture = () => {
      if (audioPending && simT >= AUDIO_START && simT < AUDIO_STOP) {
        try { audio.currentTime = Math.max(0, simT - AUDIO_START); } catch { /* noop */ }
        audio.play().then(() => { audioPending = false; }).catch(() => {});
      }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture);
  const LOOP = 22.4;  /* 2.5s idle + 10s countdown + show, tail trimmed */
  const MIDNIGHT = 12.5;  /* countdown ends here: COUNT_START + 10 numbers x 1s */
  const FALL_T = 19.45;
  const CD_SLOT = 1.0;    /* seconds per countdown number (10 down to 1) */
  const COUNT_START = 2.5;  /* idle background before the countdown begins */

  /* ---------------- seeded rng (same show every loop) ---------------- */
  function mulberry32(a){ return function(){ a|=0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rand = mulberry32(20270101);
  const rr = (a, b) => a + rand() * (b - a);
  const pick = arr => arr[(rand() * arr.length) | 0];
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const easeOutCubic = v => 1 - Math.pow(1 - v, 3);
  const easeInOutCubic = v => v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
  const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };


  let W = 0, H = 0, HORIZON = 0, DPR = 1;
  let S = null; /* scene data */

  /* ---------------- static scenery (normalised, built once) ---------------- */
  function buildStatic(){
    const stars = [];
    for (let i = 0; i < 150; i++) stars.push({ x: rand(), y: rand() * 0.78, r: rr(0.5, 1.3), ph: rr(0, 6.28) });

    const aspectHW = Math.max(0.15, H / Math.max(1, W)); /* widths sized by height, like the portrait video */
    /* far skyline row */
    const far = [];
    let x = -0.01;
    while (x < 1.01){ const w = rr(0.02, 0.045) * aspectHW; far.push({ x, w, h: rr(0.02, 0.07) }); x += w + rr(0.002, 0.01) * aspectHW + 0.002; }

    /* near skyline row (leave a gap for the clock tower at ~0.165) */
    const buildings = [];
    x = -0.005;
    while (x < 1.005){
      const w = rr(0.016, 0.038) * aspectHW;
      const cx = x + w / 2;
      if (cx > 0.142 && cx < 0.19){ x += w + 0.004; continue; }
      const h = rr(0.03, 0.10) * (rand() < 0.10 ? 1.45 : 1);
      const cols = Math.max(1, Math.round((w * W) / 6)), rows = Math.max(2, Math.round((h * H) / 6));
      const wins = [];
      for (let c = 0; c < cols; c++) for (let r2 = 0; r2 < rows; r2++){
        if (rand() < 0.5) wins.push({ u: (c + 0.5) / cols, v: (r2 + 0.5) / rows, c: pick(['#ffe9b8','#ffffff','#cfe0ff','#9fc0ff','#ffd977']), a: rr(0.35, 1), ph: rr(0, 6.28) });
      }
      buildings.push({ x, w, h, wins });
      x += w + rr(0.001, 0.007);
    }
    /* tall stepped tower on the right with the red beacon (seen in the video) */
    buildings.push({ x: 0.8, w: 0.034 * aspectHW, h: 0.20, tall: true, wins: [] });
    for (let i = 0; i < 46; i++) buildings[buildings.length - 1].wins.push({ u: rand(), v: rand(), c: pick(['#ffe9b8','#ffffff','#cfe0ff']), a: rr(0.4, 1), ph: rr(0, 6.28) });

    /* water sparkles concentrated centre */
    const water = [];
    for (let i = 0; i < 320; i++){
      const bx = (rand() + rand() + rand()) / 3;
      water.push({ x: 0.5 + (bx - 0.5) * 0.78, y: rr(0.015, 0.97), len: rr(0.004, 0.013), c: pick(['#fff6da','#ffffff','#bcd2ff','#ffd977']), a: rr(0.25, 0.9), ph: rr(0, 6.28) });
    }

    /* main gold bloom + satellite ring */
    const burst = [];
    for (let i = 0; i < 900; i++){
      const shell = rand() < 0.6;
      burst.push({
        ang: rr(0, Math.PI * 2),
        spd: shell ? rr(0.55, 1.0) : rr(0.08, 0.55),
        size: rr(0.9, 1.9), grav: rr(0.7, 1.3), ph: rr(0, 6.28),
        col: pick(['#fff8e7','#fff8e7','#ffe9b8','#ffe1a1','#ffd977','#ffffff'])
      });
    }
    const satCols = ['#ff6fa5','#3ddc84','#ff5d5d','#ffc94d','#4da3ff','#f06bd8'];
    const sats = [];
    for (let i = 0; i < 6; i++){
      const a = -Math.PI / 2 + 0.26 + i * (Math.PI * 2 / 6);
      const parts = [];
      for (let j = 0; j < 85; j++) parts.push({ ang: rr(0, Math.PI * 2), spd: Math.pow(rand(), 0.55), size: rr(0.8, 1.6), grav: rr(0.8, 1.35), col: rand() < 0.3 ? '#ffffff' : satCols[i] });
      sats.push({ dx: Math.cos(a) * 0.34, dy: Math.sin(a) * 0.34, parts, start: 12.73 + i * 0.05, col: satCols[i] });
    }
    const core = [];
    for (let j = 0; j < 75; j++) core.push({ ang: rr(0, Math.PI * 2), spd: Math.pow(rand(), 0.5), size: rr(0.8, 1.5), col: rand() < 0.45 ? '#ffffff' : '#7cc4ff' });

    /* bright twinkle flashes inside the burst (the white orbs in the shower) */
    const flashes = [];
    for (let i = 0; i < 26; i++){
      const a = rr(0, Math.PI * 2), d = Math.pow(rand(), 0.6) * 0.8;
      flashes.push({ dx: Math.cos(a) * d * 0.36, dy: Math.sin(a) * d * 0.36, t0: rr(12.8, 14.95), dur: rr(0.22, 0.4), r: rr(0.018, 0.045) });
    }

    /* finale salvo = 8 shells behind the text */
    const salvoDefs = [
      { t: 17.20, x: 0.13, y: 0.17, c: '#ff5d7a', R: 0.115 },
      { t: 17.40, x: 0.87, y: 0.17, c: '#4da3ff', R: 0.115 },
      { t: 17.80, x: 0.07, y: 0.26, c: '#ff6fa5', R: 0.15 },
      { t: 18.00, x: 0.93, y: 0.26, c: '#2fd4a7', R: 0.15 },
      { t: 18.30, x: 0.50, y: 0.08, c: '#ffd977', R: 0.105 },
      { t: 18.55, x: 0.17, y: 0.69, c: '#5d9bff', R: 0.18 },
      { t: 18.80, x: 0.83, y: 0.69, c: '#e06bd8', R: 0.18 },
      { t: 19.05, x: 0.50, y: 0.30, c: '#fff3d0', R: 0.13 }
    ];
    const salvo = salvoDefs.map(d => {
      const parts = [];
      for (let j = 0; j < 105; j++) parts.push({ ang: rr(0, Math.PI * 2), spd: 0.25 + 0.75 * Math.pow(rand(), 0.7), size: rr(0.8, 1.7), grav: rr(0.75, 1.3), col: rand() < 0.32 ? '#ffffff' : d.c });
      const trail = [];
      for (let j = 0; j < 16; j++) trail.push({ u: j / 16, jx: rr(-0.004, 0.004), jy: rr(-0.004, 0.004), life: rr(0.5, 1) });
      return { ...d, parts, trail };
    });

    /* hero rocket trail sparks (launched before t=0, bursts at MIDNIGHT) */
    const rocketSparks = [];
    for (let i = 0; i < 520; i++){
      rocketSparks.push({ tb: rr(1.85, 12.45), life: rr(0.6, 1.4), jx: rr(-1, 1), fall: rr(35, 120), ph: rr(0, 6.28) });
    }

    return { stars, far, buildings, water, burst, sats, core, flashes, salvo, rocketSparks };
  }

  /* ---------------- text-as-particles targets (rebuilt on resize) ---------------- */
  function sampleText(text, fontStr, cxFrac, cyFrac, boxWFrac, boxHFrac, condense, heightRatio, gapFactor, maxPts, clipBottom){
    const scale = Math.min(1, 1600 / Math.max(W, 1));
    const sw = Math.max(50, Math.round(W * scale)), sh = Math.max(50, Math.round(H * scale));
    const off = document.createElement('canvas'); off.width = sw; off.height = sh;
    const o = off.getContext('2d');
    const m = document.createElement('canvas').getContext('2d');
    m.font = fontStr(100);
    const width100 = m.measureText(text).width * condense;
    const fontPx = Math.min((W * boxWFrac) / (width100 / 100), (H * boxHFrac) / heightRatio);
    const fs = fontPx * scale;
    o.font = fontStr(fs);
    o.textAlign = 'center'; o.textBaseline = 'middle';
    if ('fontVariantNumeric' in o) o.fontVariantNumeric = 'lining-nums';
    o.save();
    o.translate(cxFrac * sw, cyFrac * sh);
    o.scale(condense, 1);
    o.fillStyle = '#fff';
    o.fillText(text, 0, 0);
    o.restore();
    const img = o.getImageData(0, 0, sw, sh).data;
    let gap = Math.max(2.2, fontPx * gapFactor) * scale;
    let pts = [];
    for (let pass = 0; pass < 4; pass++){
      pts = [];
      const rowOff = (pass % 2) * gap * 0.5;
      for (let y = 0; y < sh; y += gap){
        for (let x = rowOff; x < sw; x += gap){
          const a = img[(((y | 0) * sw + (x | 0)) * 4) + 3];
          if (a > 120) pts.push({ x: (x + rr(-0.3, 0.3) * gap) / scale, y: (y + rr(-0.3, 0.3) * gap) / scale });
        }
      }
      if (pts.length <= maxPts) break;
      gap *= 1.25;
    }
    if (clipBottom && pts.length){
      /* some serifs give "7" a descending tail — clip sampled points below
         the baseline shared by the other digits (sparse rows at the bottom) */
      const rows = new Map();
      for (const p of pts){ const k = Math.round(p.y / 2); rows.set(k, (rows.get(k) || 0) + 1); }
      const maxRow = Math.max(...rows.values());
      let bottomRef = -Infinity;
      for (const [k, c] of rows) if (c >= maxRow * 0.15) bottomRef = Math.max(bottomRef, k * 2);
      if (isFinite(bottomRef)) pts = pts.filter(p => p.y <= bottomRef + 2);
    }
    if (pts.length > maxPts){
      const stride = pts.length / maxPts, out = [];
      for (let i = 0; i < maxPts; i++) out.push(pts[(i * stride) | 0]);
      pts = out;
    }
    return { pts, fontPx };
  }

  function buildTargets(){
    const minDim = Math.min(W, H);
    const sc = clamp01(minDim / 550) * 0.7 + 0.3; /* particle size scale */

    const yearPal = ['#ffe9b0','#ffd977','#f7c65c','#fff3d0','#eab54d','#ffffff','#ffe9b0'];
    const happyPal = ['#ffffff','#eef2ff','#dbe4f0','#fff8e6','#ffffff','#ffffff'];

    const year = sampleText('2027', fs => `900 ${fs}px "Playfair Display", Georgia, serif`,
      0.5, 0.475, 0.90, 0.36, 0.86, 0.72, 0.020, 3400, true);
    const happy = sampleText('Happy New Year', fs => `${fs}px "Great Vibes", cursive`,
      0.5, 0.23, 0.94, 0.20, 1.0, 0.95, 0.022, 2000);
    const dig = {};
    for (let n = 10; n >= 1; n--){
      const d = String(n), two = d.length > 1;
      dig[d] = sampleText(d, fs => `900 ${fs}px "Playfair Display", Georgia, serif`,
        two ? 0.825 : 0.845, 0.205,
        W > H ? (two ? 0.24 : 0.19) : (two ? 0.33 : 0.22),
        0.20, 0.9, 0.72, 0.026, 800, true).pts;
    }

    const textParts = [];
    const yearTop = Math.min(...year.pts.map(p => p.y)), yearBot = Math.max(...year.pts.map(p => p.y));
    for (const p of year.pts){
      textParts.push({
        kind: 0, x: p.x, y: p.y, col: pick(yearPal),
        r: Math.max(0.9, Math.min(2.1, H * 0.0038)) * rr(0.75, 1.3) * sc + 0.45,
        fx: W / 2 + rr(-1, 1) * minDim * 0.36 * Math.sqrt(rand()),
        fy: H * 0.40 + rr(-1, 1) * minDim * 0.27 * Math.sqrt(rand()),
        start: 15.05 + rand() * 0.9, dur: rr(1.0, 1.45),
        ph: rr(0, 6.28), grav: rr(0.78, 1.28), swirl: rr(-1, 1) * H * 0.07,
        fallOff: (p.y - yearTop) / Math.max(1, yearBot - yearTop)
      });
    }
    const happyTop = Math.min(...happy.pts.map(p => p.y)), happyBot = Math.max(...happy.pts.map(p => p.y));
    for (const p of happy.pts){
      textParts.push({
        kind: 1, x: p.x, y: p.y, col: pick(happyPal),
        r: Math.max(0.85, Math.min(1.9, H * 0.0034)) * rr(0.75, 1.25) * sc + 0.4,
        fx: W / 2 + rr(-1, 1) * minDim * 0.35 * Math.sqrt(rand()),
        fy: yearTop - H * 0.015 + rr(-1, 1) * minDim * 0.048 * Math.sqrt(rand()),
        start: 15.8 + clamp01((p.x / W - 0.04) / 0.92) * 0.95 + rand() * 0.12, dur: rr(0.45, 0.65),
        ph: rr(0, 6.28), grav: rr(0.8, 1.25), swirl: rr(-1, 1) * H * 0.045,
        fallOff: (p.y - happyTop) / Math.max(1, happyBot - happyTop)
      });
    }

    const digits = {};
    for (let n = 10; n >= 1; n--){
      const d = String(n);
      digits[d] = dig[d].map(p => ({
        x: p.x, y: p.y,
        sx: p.x + rr(-1, 1) * H * 0.07, sy: p.y + rr(-1, 1) * H * 0.07,
        dx: rr(-1, 1), dy: rr(-0.4, 1), ph: rr(0, 6.28),
        col: pick(['#ffe9b0','#ffd977','#fff3d0','#ffffff','#f7c65c']),
        r: Math.max(1.0, Math.min(2.3, H * 0.0042)) * rr(0.8, 1.25) * sc + 0.5
      }));
    }
    S.digits = digits;
    S.textParts = textParts;
  }

  /* ---------------- drawing helpers ---------------- */
  function rocketPosAt(time){
    const p = clamp01((time - COUNT_START + 0.65) / (MIDNIGHT - COUNT_START + 0.65));
    const e = Math.pow(p, 0.8);
    const apexY = H * 0.37;
    return { x: W * 0.5, y: HORIZON - (HORIZON - apexY) * e, p };
  }
  let mirrors = [];
  function addMirror(x, y, a, r, col){
    const my = HORIZON + (HORIZON - y) * 0.20;
    if (my > HORIZON && my < H - 2) mirrors.push({ x, y: my, a, r, col });
  }
  function glowDot(x, y, r, inner, outer){
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  function activityAt(t){
    let a = 0.35;
    a += 0.65 * smooth(12.5, 13.05, t) * (1 - smooth(14.85, 16.45, t));
    a += 0.35 * smooth(15.45, 16.75, t) * (1 - smooth(19.45, 20.75, t));
    a += 0.5 * smooth(19.45, 20.45, t) * (1 - smooth(21.55, 22.3, t));
    return a;
  }

  /* ---------------- scene layers ---------------- */
  function drawSky(t){
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#000000'); g.addColorStop(0.55, '#010208');
    g.addColorStop(0.85, '#030610'); g.addColorStop(1, '#01030a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'source-over';
    for (const s of S.stars){
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.3 + s.ph));
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }

  function drawCountdown(t){
    if (t < COUNT_START || t >= MIDNIGHT) return; /* idle background first */
    const ct = t - COUNT_START;
  const slot = Math.min(9, (ct / CD_SLOT) | 0);
    const digit = String(10 - slot);
    const lt = ct - slot * CD_SLOT;
    const parts = S.digits[digit];
    if (!parts) return;
    const conv = easeOutCubic(clamp01(lt / 0.16));
    const fadeIn = clamp01(lt / 0.08);
    const fadeOut = 1 - clamp01((lt - (CD_SLOT - 0.12)) / 0.11);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts){
      const dis = Math.max(0, lt - (CD_SLOT - 0.20)) * 90;
      const x = p.sx + (p.x - p.sx) * conv + Math.sin(t * 2.4 + p.ph) * 0.8 + p.dx * dis;
      const y = p.sy + (p.y - p.sy) * conv + Math.cos(t * 2.1 + p.ph) * 0.8 + p.dy * dis * 0.7;
      ctx.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(t * 3 + p.ph));
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawRocket(t){
    if (t < COUNT_START - 0.65) return; /* rocket launches as the countdown begins */
  if (t >= MIDNIGHT) return;
    const sc = clamp01(Math.min(W, H) / 550) * 0.7 + 0.3;
    ctx.globalCompositeOperation = 'lighter';
    /* dense glowing column under the head */
    const headPre = rocketPosAt(t);
    const colLen = Math.min(HORIZON - headPre.y, H * 0.36);
    if (colLen > 4){
      const cg = ctx.createLinearGradient(0, headPre.y, 0, headPre.y + colLen);
      cg.addColorStop(0, 'rgba(255,226,160,0.20)'); cg.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(headPre.x - 3.5 * sc, headPre.y, 7 * sc, colLen);
    }
    /* trail sparks */
    for (const s of S.rocketSparks){
      const age = t - s.tb;
      if (age < 0 || age > s.life) continue;
      const base = rocketPosAt(s.tb);
      const x = base.x + s.jx * 7 * sc + Math.sin(age * 9 + s.ph) * 1.5;
      const y = base.y + age * s.fall * sc + 0.5 * H * 0.05 * age * age;
      if (y > HORIZON) continue;
      ctx.globalAlpha = (1 - age / s.life) * 0.85;
      ctx.fillStyle = age < 0.25 ? '#fff6da' : '#ffd977';
      ctx.beginPath(); ctx.arc(x, y, (age < 0.25 ? 1.9 : 1.35) * sc + 0.4, 0, 6.2832); ctx.fill();
    }
    /* head + glow */
    const head = rocketPosAt(t);
    const pulse = 0.55 + 0.1 * Math.sin(t * 17);
    glowDot(head.x, head.y, H * 0.20 * sc + 30, `rgba(255,238,190,${0.5 * pulse + 0.18})`, 'rgba(255,220,150,0)');
    ctx.fillStyle = '#ffe9b0'; ctx.globalAlpha = 0.45;
    ctx.beginPath(); ctx.arc(head.x, head.y, 7 * sc + 1.5, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath(); ctx.arc(head.x, head.y, 2.6 * sc + 0.8, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function burstPos(p, age, cx, cy, R, droopK){
    const ek = clamp01(age / 1.5);
    const e = 1 - (1 - ek) * (1 - ek);
    const rad = R * p.spd * e;
    return [
      cx + Math.cos(p.ang) * rad,
      cy + Math.sin(p.ang) * rad * 0.92 + 0.5 * H * droopK * age * age * p.grav
    ];
  }

  function drawMainBurst(t){
    const age = t - MIDNIGHT;
    if (age < 0) return;
    const BCx = W * 0.5, BCy = H * 0.37, R = Math.min(W, H) * 0.45;
    const sc = clamp01(Math.min(W, H) / 550) * 0.7 + 0.3;
    ctx.globalCompositeOperation = 'lighter';

    /* bloom flash */
    if (age < 0.4){
      const k = 1 - age / 0.4;
      glowDot(BCx, BCy, R * (0.55 + age * 1.4), `rgba(255,248,220,${0.75 * k})`, 'rgba(255,220,150,0)');
    }

    const env = clamp01(age / 0.07) * (age <= 2 ? 1 : Math.max(0, 1 - (age - 2) / 1.7));
    if (env > 0){
      ctx.lineWidth = Math.max(1, 1.3 * sc);
      ctx.lineCap = 'round';
      for (let i = 0; i < S.burst.length; i++){
        const p = S.burst[i];
        const [x, y] = burstPos(p, age, BCx, BCy, R, 0.045);
        const [px, py] = burstPos(p, Math.max(0, age - 0.16), BCx, BCy, R, 0.045);
        const a = env * (0.8 + 0.2 * Math.sin(t * 2.5 + p.ph));
        if (a <= 0.02) continue;
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = p.col;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(x, y, p.size * sc * 0.75 + 0.4, 0, 6.2832); ctx.fill();
        if (i % 3 === 0) addMirror(x, y, a * 0.16, p.size * sc * 0.7, p.col);
      }
    }

    /* satellite ring (6) + centre core puff */
    const drawPuff = (cx, cy, Rp, parts, age2, droopK) => {
      if (age2 < 0) return;
      const e2 = clamp01(age2 / 0.06) * (age2 <= 1.6 ? 1 : Math.max(0, 1 - (age2 - 1.6) / 1.2));
      if (e2 <= 0) return;
      for (const p of parts){
        const [x, y] = burstPos(p, age2, cx, cy, Rp, droopK);
        ctx.globalAlpha = e2 * 0.9;
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(x, y, p.size * sc * 0.75 + 0.4, 0, 6.2832); ctx.fill();
      }
    };
    drawPuff(BCx, BCy, R * 0.13, S.core, age - 0.2, 0.05);
    for (const s of S.sats) drawPuff(W * 0.5 + s.dx * Math.min(W, H), H * 0.37 + s.dy * Math.min(W, H), R * 0.19, s.parts, t - s.start, 0.06);

    /* twinkle flashes */
    for (const f of S.flashes){
      const a = t - f.t0;
      if (a < 0 || a > f.dur) continue;
      const k = Math.sin((a / f.dur) * Math.PI);
      const fx2 = W * 0.5 + f.dx * Math.min(W, H), fy2 = H * 0.37 + f.dy * Math.min(W, H);
      glowDot(fx2, fy2, f.r * Math.min(W, H) * (0.35 + k * 0.4), `rgba(255,250,230,${0.7 * k})`, 'rgba(255,240,200,0)');
      ctx.globalAlpha = k; ctx.fillStyle = '#fffdf4';
      ctx.beginPath(); ctx.arc(fx2, fy2, 1.6 * sc + 0.5, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSalvo(t, behind){
    const sc = clamp01(Math.min(W, H) / 550) * 0.7 + 0.3;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of S.salvo){
      const cx = s.x * W, cy = s.y * H, R = s.R * Math.min(W, H);
      /* rising rocket before the burst */
      const ra = t - (s.t - 0.45);
      if (ra >= 0 && ra < 0.45){
        const k = easeInOutCubic(ra / 0.45);
        const rx = cx, ry = HORIZON + (cy - HORIZON) * k;
        glowDot(rx, ry, H * 0.05 * sc + 12, 'rgba(255,240,200,0.5)', 'rgba(255,220,150,0)');
        ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff6da';
        ctx.beginPath(); ctx.arc(rx, ry, 2.2 * sc + 0.8, 0, 6.2832); ctx.fill();
        for (const tr of s.trail){
          const u = clamp01((ra / 0.45) - tr.u * 0.55);
          if (u <= 0) continue;
          ctx.globalAlpha = u * tr.life * 0.8;
          ctx.fillStyle = '#ffd977';
          ctx.beginPath(); ctx.arc(cx + tr.jx * W, HORIZON + (cy - HORIZON) * u + tr.jy * H, 1.2 * sc + 0.4, 0, 6.2832); ctx.fill();
        }
      }
      const age = t - s.t;
      if (age < 0 || age > 2.0) continue;
      const env = clamp01(age / 0.06) * (age <= 1.1 ? 1 : Math.max(0, 1 - (age - 1.1) / 0.9));
      if (env <= 0) continue;
      ctx.lineWidth = Math.max(1, 1.15 * sc);
      for (const p of s.parts){
        const [x, y] = burstPos(p, age, cx, cy, R, 0.05);
        const [px, py] = burstPos(p, Math.max(0, age - 0.05), cx, cy, R, 0.05);
        ctx.globalAlpha = env * 0.75;
        ctx.strokeStyle = p.col;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = env;
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(x, y, p.size * sc * 0.7 + 0.4, 0, 6.2832); ctx.fill();
        if (behind) addMirror(x, y, env * 0.12, p.size * 0.6, p.col);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawTextParticles(t){
    if (!S.textParts || !S.textParts.length) return;
    ctx.globalCompositeOperation = 'lighter';
    const yearCloudA = smooth(13.45, 14.85, t) * 0.8;
    const happyCloudA = smooth(15.45, 16.15, t) * 0.85;
    for (const p of S.textParts){
      const fallStart = FALL_T + p.fallOff * 0.45 + (p.kind ? 0.05 : 0);
      let x, y, alpha, r = p.r;
      if (t < p.start){
        const ca = p.kind ? happyCloudA : yearCloudA;
        if (ca <= 0.01) continue;
        x = p.fx + Math.sin(t * 1.8 + p.ph) * 2.2;
        y = p.fy + Math.cos(t * 1.5 + p.ph) * 2.2;
        alpha = ca * (0.55 + 0.45 * Math.sin(t * 3 + p.ph * 2));
        r = p.r * 0.85;
      } else if (t < p.start + p.dur){
        const k = easeInOutCubic(clamp01((t - p.start) / p.dur));
        const arc = Math.sin(k * Math.PI) * p.swirl;
        x = p.fx + (p.x - p.fx) * k + arc * 0.4;
        y = p.fy + (p.y - p.fy) * k - Math.abs(arc) * 0.5;
        alpha = 0.95;
      } else if (t < fallStart){
        x = p.x + Math.sin(t * 2.2 + p.ph) * 0.7;
        y = p.y + Math.cos(t * 1.9 + p.ph) * 0.7;
        alpha = 0.82 + 0.18 * Math.sin(t * 2.7 + p.ph);
      } else {
        /* dust.fall(gravity=9.8) — drip, then rain with dotted trails */
        const dt = t - fallStart;
        const G = H * 0.42 * p.grav;
        const vel = G * dt;
        y = p.y + 0.5 * G * dt * dt;
        x = p.x + Math.sin(dt * 2 + p.ph) * 1.4;
        alpha = clamp01(1 - Math.max(0, y - HORIZON) / (H * 0.09));
        if (alpha <= 0.01) continue;
        r = p.r * Math.max(0.6, 1.02 - dt * 0.22);
        const trailLen = Math.max(6, Math.min(H * 0.30, vel * 0.22));
        ctx.strokeStyle = p.col;
        ctx.lineWidth = Math.max(0.8, r * 0.55);
        ctx.globalAlpha = alpha * 0.30;
        ctx.beginPath(); ctx.moveTo(x, Math.max(0, y - trailLen)); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = p.col;
        for (let k2 = 1; k2 <= 3; k2++){
          const ty = y - trailLen * k2 / 3;
          if (ty < 0) break;
          ctx.globalAlpha = alpha * (1 - k2 / 4) * 0.55;
          ctx.beginPath(); ctx.arc(x, ty, r * 0.7, 0, 6.2832); ctx.fill();
        }
      }
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      /* shimmering mirror in the water while the letters are formed */
      if (t >= p.start + p.dur && t < fallStart) addMirror(x, y, alpha * 0.09, r * 0.7, p.col);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSkyline(t){
    const towerH = H * 0.315, towerW = towerH * 0.24;
    const tcx = W * 0.165;

    /* far row */
    ctx.fillStyle = 'rgba(8,13,26,0.55)';
    ctx.strokeStyle = 'rgba(140,170,220,0.20)'; ctx.lineWidth = 1;
    for (const b of S.far){
      const bw = b.w * W, bh = b.h * H, bx = b.x * W, by = HORIZON - bh;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh);
    }

    /* near row */
    for (const b of S.buildings){
      const bw = b.w * W, bh = b.h * H, bx = b.x * W, by = HORIZON - bh;
      ctx.fillStyle = 'rgba(2,5,12,0.92)'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(155,185,235,0.30)'; ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, Math.max(1, bw - 1), Math.max(1, bh - 1));
      const ww = Math.max(1.5, Math.min(2.8, bw * 0.1)), wh = Math.max(1.8, Math.min(3.2, bh * 0.06));
      for (const wn of b.wins){
        ctx.globalAlpha = wn.a * (0.8 + 0.2 * Math.sin(t * 0.9 + wn.ph));
        ctx.fillStyle = wn.c;
        ctx.fillRect(bx + wn.u * bw - ww / 2, by + wn.v * bh - wh / 2, ww, wh);
      }
      ctx.globalAlpha = 1;
      if (b.tall){
        /* stepped top, spire and red beacon */
        ctx.strokeStyle = 'rgba(170,200,250,0.4)';
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.3, by); ctx.lineTo(bx + bw * 0.3, by - bh * 0.14);
        ctx.lineTo(bx + bw * 0.7, by - bh * 0.14); ctx.lineTo(bx + bw * 0.7, by);
        ctx.moveTo(bx + bw * 0.5, by - bh * 0.14); ctx.lineTo(bx + bw * 0.5, by - bh * 0.3);
        ctx.stroke();
        const bl = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4));
        ctx.globalAlpha = bl; ctx.fillStyle = '#ff5a4d';
        ctx.beginPath(); ctx.arc(bx + bw * 0.5, by - bh * 0.3, 1.6, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    /* clock tower (left) */
    const topY = HORIZON - towerH;
    const roofBaseY = topY + towerH * 0.17;
    const flash = smooth(MIDNIGHT, MIDNIGHT + 0.15, t) * (1 - smooth(MIDNIGHT + 0.5, MIDNIGHT + 1.6, t));
    if (flash > 0.02) glowDot(tcx, roofBaseY + towerH * 0.16, towerW * 2.4, `rgba(255,225,160,${0.35 * flash})`, 'rgba(255,220,150,0)');

    ctx.strokeStyle = 'rgba(215,205,175,0.55)'; ctx.lineWidth = 1.1;
    ctx.fillStyle = 'rgba(3,6,13,0.92)';
    ctx.fillRect(tcx - towerW / 2, roofBaseY, towerW, HORIZON - roofBaseY);
    ctx.strokeRect(tcx - towerW / 2 + 0.5, roofBaseY + 0.5, towerW - 1, HORIZON - roofBaseY - 0.5);
    /* verticals + floor bands */
    ctx.strokeStyle = 'rgba(190,185,160,0.28)';
    for (const f of [-0.22, 0, 0.22]){
      ctx.beginPath(); ctx.moveTo(tcx + f * towerW, roofBaseY + towerH * 0.3); ctx.lineTo(tcx + f * towerW, HORIZON); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(190,185,160,0.20)';
    for (let i = 1; i < 7; i++){
      const yy = roofBaseY + towerH * 0.3 + i * towerH * 0.085;
      if (yy < HORIZON - 2){ ctx.beginPath(); ctx.moveTo(tcx - towerW / 2, yy); ctx.lineTo(tcx + towerW / 2, yy); ctx.stroke(); }
    }
    /* roof + spire */
    ctx.strokeStyle = 'rgba(220,210,180,0.75)';
    ctx.beginPath();
    ctx.moveTo(tcx - towerW * 0.62, roofBaseY);
    ctx.lineTo(tcx, topY);
    ctx.lineTo(tcx + towerW * 0.62, roofBaseY);
    ctx.moveTo(tcx, topY); ctx.lineTo(tcx, topY - towerH * 0.055);
    ctx.stroke();
    ctx.fillStyle = 'rgba(230,220,190,0.9)';
    ctx.beginPath(); ctx.arc(tcx, topY - towerH * 0.06, 1.5, 0, 6.2832); ctx.fill();

    /* clock face — hands creep to 12:00 at MIDNIGHT */
    const ccy = roofBaseY + towerH * 0.155, cr = towerW * 0.37;
    ctx.strokeStyle = 'rgba(240,220,170,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(tcx, ccy, cr, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = 'rgba(245,230,190,0.85)';
    for (let i = 0; i < 12; i++){
      const a = i * Math.PI / 6 - Math.PI / 2;
      ctx.beginPath(); ctx.arc(tcx + Math.cos(a) * cr * 0.82, ccy + Math.sin(a) * cr * 0.82, Math.max(0.9, cr * 0.07), 0, 6.2832); ctx.fill();
    }
    const mins = t < MIDNIGHT ? 54 + clamp01((t - COUNT_START) / (MIDNIGHT - COUNT_START)) * 6 : 60;
    const minA = (mins / 60) * Math.PI * 2 - Math.PI / 2;
    const hourA = ((11 + mins / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = Math.max(1.6, cr * 0.14); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tcx, ccy); ctx.lineTo(tcx + Math.cos(hourA) * cr * 0.55, ccy + Math.sin(hourA) * cr * 0.55); ctx.stroke();
    ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = Math.max(1.2, cr * 0.1);
    ctx.beginPath(); ctx.moveTo(tcx, ccy); ctx.lineTo(tcx + Math.cos(minA) * cr * 0.8, ccy + Math.sin(minA) * cr * 0.8); ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(tcx, ccy, Math.max(1.2, cr * 0.1), 0, 6.2832); ctx.fill();
  }

  function drawWater(t){
    const g = ctx.createLinearGradient(0, HORIZON, 0, H);
    g.addColorStop(0, 'rgba(2,5,12,0.94)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g; ctx.fillRect(0, HORIZON, W, H - HORIZON);

    /* mirrored burst / letters (compressed, shimmering) */
    ctx.globalCompositeOperation = 'lighter';
    for (const m of mirrors){
      const mx = m.x + Math.sin(t * 2.6 + m.y * 0.4) * 1.6;
      ctx.globalAlpha = m.a;
      ctx.fillStyle = m.col;
      ctx.beginPath(); ctx.arc(mx, m.y, m.r, 0, 6.2832); ctx.fill();
    }
    /* ripple sparkles */
    const act = activityAt(t);
    for (const s of S.water){
      const tw = 0.5 + 0.5 * Math.sin(t * 1.8 + s.ph);
      ctx.globalAlpha = s.a * (0.10 + 0.38 * tw) * (0.4 + 0.55 * act);
      ctx.fillStyle = s.c;
      const len = s.len * H * (0.7 + 0.3 * tw) + 1;
      ctx.fillRect(s.x * W - len / 2 + Math.sin(t * 1.2 + s.ph) * 1.5, HORIZON + s.y * (H - HORIZON), len, 1.1);
    }
    ctx.globalAlpha = 1;

    /* horizon line */
    const hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, 'rgba(190,215,255,0.35)'); hg.addColorStop(0.5, 'rgba(230,240,255,0.65)'); hg.addColorStop(1, 'rgba(190,215,255,0.35)');
    ctx.fillStyle = hg; ctx.fillRect(0, HORIZON - 0.5, W, 1.2);
    ctx.globalAlpha = 0.16; ctx.fillStyle = '#cfe0ff'; ctx.fillRect(0, HORIZON + 0.7, W, 2.5);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawScene(t){
    mirrors = [];
    ctx.clearRect(0, 0, W, H);
    drawSky(t);
    drawCountdown(t);
    drawSalvo(t, true);
    drawMainBurst(t);
    drawRocket(t);
    drawTextParticles(t);
    drawSkyline(t);
    drawWater(t);
  }


    function resize() {
      const host = canvas.parentElement;
      const rect = host ? host.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
      W = Math.max(50, rect.width);
      H = Math.max(50, rect.height);
      HORIZON = H * 0.855;
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      const pxBudget = 4200000, pxNow = W * H * DPR * DPR;
      if (pxNow > pxBudget) DPR = Math.max(1, DPR * Math.sqrt(pxBudget / pxNow));
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (!S) S = buildStatic();
      buildTargets();
      drawScene(simT);
    }

    function finish() {
      if (finished) return;
      finished = true;
      stopAudio();
      setFading(true);
      fadeTimer = window.setTimeout(onDone, 400);
    }

    function tickAudio(t) {
      if (prevT < AUDIO_START && t >= AUDIO_START) startAudio();
      if (prevT < AUDIO_STOP && t >= AUDIO_STOP) stopAudio();
    }

    function frame(now) {
      if (cancelled || finished) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      if (!reducedMotion) simT += dt;
      const t = simT;
      tickAudio(t);
      if (t >= LOOP) { finish(); return; }
      drawScene(t);
      prevT = t;
      raf = requestAnimationFrame(frame);
    }

    function onOrient() { window.setTimeout(resize, 120); }

    function init() {
      if (cancelled) return;
      resize();
      ro = new ResizeObserver(() => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 60);
      });
      if (canvas.parentElement) ro.observe(canvas.parentElement);
      window.addEventListener('orientationchange', onOrient);
      lastNow = performance.now();
      raf = requestAnimationFrame(frame);
    }

    if (document.fonts && document.fonts.ready) {
      Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(init);
    } else {
      init();
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('orientationchange', onOrient);
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
      if (resizeTimer) clearTimeout(resizeTimer);
      window.clearTimeout(fadeTimer);
      stopAudio();
      audio.removeAttribute('src');
      try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch { /* noop */ }
    };
  }, [onDone]);

  return (
    <div
      className={'fireworks-layer' + (fading ? ' is-fading' : '')}
      role="img"
      aria-label="Fireworks countdown and Happy New Year 2027 celebration"
    >
      <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />
      <span className="fireworks-watermark" aria-hidden="true">@maruti.exe</span>
      <span className="sr-only">Happy New Year 2027 fireworks celebration</span>
    </div>
  );
}
