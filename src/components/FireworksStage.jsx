import { useEffect, useRef, useState } from 'react';
import fireworksSound from '../assets/fireworks-sound.mp3';

/**
 * Fireworks stage — the original supplied effect restored, with only
 * the visibility fixes marked OPTIMISED below:
 *  - glyph points are scaled to fit each letter's slot (originally a
 *    fixed-size glyph overlapped neighbouring letters, worst on phones)
 *  - many more sampled particles, brighter colours, and a minimum
 *    particle radius so the formed word stays visible instead of
 *    shrinking to nothing (originally HAPPY / NEW / YEAR faded out)
 *  - word-relative rocket stagger (no next-word letters leaking
 *    across the boundary — see firework())
 *  - sound starts 0.5s after the stage mounts and stops 0.4s before
 *    the 20s sequence ends
 * Everything else — rockets, trails, colour cycling, timing — is the
 * original effect (word list '2027', 5s per word, fade to cards).
 */
const WORD_DURATION = 5000;
const WORDS = ['Happy', 'New', 'Year', '2027'];
const TOTAL_DURATION = WORD_DURATION * WORDS.length;
const AUDIO_START_DELAY = 500;
const AUDIO_STOP_BEFORE_END = 400;

export default function FireworksStage({ onDone }) {
  const canvasRef = useRef(null);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    let particleCount = 320;
    let chars = null;
    let current = -1;
    let raf = 0;
    let finished = false;
    let fadeTimer = 0;
    const start = performance.now();

    /* ---- Background fireworks sound, synced to the sequence ---- */
    const audio = new Audio(fireworksSound);
    audio.preload = 'auto';
    audio.volume = 0.9;
    const audioStartTimer = window.setTimeout(() => {
      audio.play().catch(() => { /* autoplay blocked: fireworks stay visual-only */ });
    }, AUDIO_START_DELAY);
    const audioStopTimer = window.setTimeout(() => {
      audio.pause();
      try { audio.currentTime = 0; } catch { /* already released */ }
    }, TOTAL_DURATION - AUDIO_STOP_BEFORE_END);

    function makeChar(c) {
      const tmp = document.createElement('canvas');
      const size = (tmp.width = tmp.height = w < 400 ? 200 : 300);
      const tmpCtx = tmp.getContext('2d');
      tmpCtx.font = `bold ${size}px Arial`;
      tmpCtx.fillStyle = 'white';
      tmpCtx.textBaseline = 'middle';
      tmpCtx.textAlign = 'center';
      tmpCtx.fillText(c, size / 2, size / 2);
      const charData = tmpCtx.getImageData(0, 0, size, size);
      const charParticles = [];
      for (let i = 0; charParticles.length < particleCount; i += 1) {
        const x = size * Math.random();
        const y = size * Math.random();
        const offset = parseInt(y, 10) * size * 4 + parseInt(x, 10) * 4;
        if (charData.data[offset]) charParticles.push([x - size / 2, y - size / 2]);
      }
      return charParticles;
    }

    function resize() {
      const rect = canvas.parentElement?.getBoundingClientRect();
      w = Math.round(rect?.width || window.innerWidth);
      h = Math.round(rect?.height || window.innerHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // OPTIMISED: denser sampling so the letter shapes actually form.
      particleCount = w < 400 ? 210 : 320;
      if (navigator.deviceMemory && navigator.deviceMemory < 4) {
        particleCount = Math.min(particleCount, 150);
      }
      current = -1; // force word shapes to resample at the new size
    }

    function makeWords(t) {
      const actual = parseInt(t / WORD_DURATION, 10) % WORDS.length;
      if (current === actual) return;
      current = actual;
      const word = WORDS[actual];
      const rawChars = [...word].map(makeChar);
      // OPTIMISED: scale every letter of the word by ONE shared factor
      // (preserving the original proportions/baseline) so the widest
      // letter fits its slot on any screen instead of overlapping.
      const spacing = w / (word.length + 1);
      const targetH = Math.min(h * 0.36, spacing * 1.5, 360);
      let maxRawW = 1;
      let refRawH = 1;
      rawChars.forEach((pts, i) => {
        let minX = Infinity; let maxX = -Infinity;
        let minY = Infinity; let maxY = -Infinity;
        pts.forEach(([x, y]) => {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        });
        maxRawW = Math.max(maxRawW, maxX - minX);
        if (i === 0) refRawH = Math.max(1, maxY - minY);
      });
      const scale = Math.min((spacing * 0.94) / maxRawW, targetH / refRawH);
      chars = rawChars.map((pts) => pts.map(([x, y]) => [x * scale, y * scale]));
    }

    function circle(x, y, r) {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r, 0, 0, 6.283);
      ctx.fill();
    }

    function rocket(x, y, id, t) {
      ctx.fillStyle = 'white';
      const r = 2 - 2 * t + Math.pow(t, 15 * t) * 16;
      const yy = h - y * t;
      circle(x, yy, r);
    }

    function explosion(pts, x, y, id, t) {
      const dy = t * t * t * 20;
      let r = Math.sin(id) * 1 + 3;
      r = t < 0.5 ? (t + 0.5) * t * r : r - t * r;
      // OPTIMISED: never shrink to invisible at the formed shape, and
      // keep colours bright (originally lightness could hit ~10%).
      r = Math.max(r, 1.6);
      ctx.fillStyle = `hsl(${id * 55}, 90%, 68%)`;
      pts.forEach((xy, i) => {
        if (i % 20 === 0) {
          ctx.fillStyle = `hsl(${id * 55}, 90%, ${68 + t * Math.sin(t * 55 + i) * 18}%)`;
        }
        circle(t * xy[0] + x, h - y + t * xy[1] + dy, r);
      });
    }

    function firework(t, i, pts) {
      // OPTIMISED (boundary leak fix): phase is relative to the current
      // word, not absolute time modulo the word duration. The original
      // absolute-modulo maths offset each letter's cycle by i*200ms, so
      // at every word change the NEXT word's later letters were already
      // in their explosion phase — they flashed formed, vanished, then
      // launched again. Now every word starts cleanly with its rockets,
      // exactly like the first word always did. Stagger is unchanged.
      const wordIndex = Math.floor(t / WORD_DURATION);
      const tt = t - wordIndex * WORD_DURATION - i * 200;
      if (tt < 0) return; // this letter's stagger delay has not elapsed yet
      const id = i + chars.length * wordIndex * WORD_DURATION;
      const p = tt / WORD_DURATION;
      let dx = ((i + 1) * w) / (1 + chars.length);
      dx += Math.min(0.33, p) * 100 * Math.sin(id);
      let dy = h * 0.5;
      // OPTIMISED: slightly tighter vertical scatter than the original
      // (±10%) so each word reads as one word, letters still staggered.
      dy += Math.sin(id * 4547.411) * h * 0.06;
      if (p < 0.33) {
        rocket(dx, dy, id, p * 3);
      } else {
        // OPTIMISED: reach the full letter shape a little sooner so it
        // holds visibly for longer before the word ends.
        explosion(pts, dx, dy, id, Math.min(1, Math.max(0, p - 0.33) * 3.2));
      }
    }

    function finish() {
      if (finished) return;
      finished = true;
      setFading(true);
      fadeTimer = window.setTimeout(onDone, 800);
    }

    function render(ts) {
      const t = ts - start;
      if (t >= TOTAL_DURATION) {
        finish();
        return; // final word (2027) has completed — stop the loop
      }
      makeWords(t);
      raf = requestAnimationFrame(render);
      ctx.fillStyle = '#00000010'; // original trail fade
      ctx.fillRect(0, 0, w, h);
      if (chars) chars.forEach((pts, i) => firework(t, i, pts));
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(audioStartTimer);
      window.clearTimeout(audioStopTimer);
      audio.pause();
      try { audio.currentTime = 0; } catch { /* already released */ }
      audio.removeAttribute('src');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [onDone]);

  return (
    <div
      className={`fireworks-layer${fading ? ' is-fading' : ''}`}
      role="img"
      aria-label="Fireworks spelling out Happy New Year 2027"
    >
      <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />
      <span className="sr-only">Happy New Year 2027 fireworks celebration</span>
    </div>
  );
}
