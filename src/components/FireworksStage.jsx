import { useEffect, useRef, useState } from 'react';

/**
 * Fireworks stage — adapted from the supplied
 * happy-new-year-fireworks-100-lines-of-code.zip (src/script.js).
 *
 * Original effect preserved exactly: each word is sampled from a
 * bold Arial glyph canvas into particles; rockets launch (t<0.33)
 * then explode into the letter shapes with HSL color cycling.
 * Changes made only for safe integration into this app:
 *  - word list '2020' → '2027' (Happy → New → Year → 2027, 5s each)
 *  - canvas lives in this stage's fixed layer (no document.body
 *    styles touched, no extra canvas appended to <body>)
 *  - animation clock is relative to stage mount so the sequence
 *    always starts at "Happy" (the original used page-load time)
 *  - resize listener + rAF loop are cleaned up on unmount, so a
 *    remount can never create duplicate loops/canvases
 *  - after the final word completes (4 × 5s), the stage fades and
 *    hands off to the memory cards via onDone
 */
export default function FireworksStage({ onDone }) {
  const canvasRef = useRef(null);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const duration = 5000; // per word (original)
    const words = ['Happy', 'New', 'Year', '2027'];
    const total = duration * words.length;

    let w = 0;
    let h = 0;
    let particleCount = 99;
    let chars = null;
    let current = -1;
    let raf = 0;
    let finished = false;
    let fadeTimer = 0;
    const start = performance.now();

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
      w = canvas.width = Math.round(rect?.width || window.innerWidth);
      h = canvas.height = Math.round(rect?.height || window.innerHeight);
      // Original lightweight counts (55 on small screens, 99 otherwise),
      // capped further on low-powered devices.
      particleCount = w < 400 ? 55 : 99;
      if (navigator.deviceMemory && navigator.deviceMemory < 4) {
        particleCount = Math.min(particleCount, 45);
      }
      current = -1; // force word shapes to resample at the new size
    }

    function makeWords(t) {
      const actual = parseInt(t / duration, 10) % words.length;
      if (current === actual) return;
      current = actual;
      chars = [...words[actual]].map(makeChar);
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
      ctx.fillStyle = `hsl(${id * 55}, 55%, 55%)`;
      pts.forEach((xy, i) => {
        if (i % 20 === 0) {
          ctx.fillStyle = `hsl(${id * 55}, 55%, ${55 + t * Math.sin(t * 55 + i) * 45}%)`;
        }
        circle(t * xy[0] + x, h - y + t * xy[1] + dy, r);
      });
    }

    function firework(t, i, pts) {
      const tt = t - i * 200;
      const id = i + chars.length * parseInt(tt - (tt % duration), 10);
      const p = (tt % duration) / duration;
      let dx = ((i + 1) * w) / (1 + chars.length);
      dx += Math.min(0.33, p) * 100 * Math.sin(id);
      let dy = h * 0.5;
      dy += Math.sin(id * 4547.411) * h * 0.1;
      if (p < 0.33) {
        rocket(dx, dy, id, p * 3);
      } else {
        explosion(pts, dx, dy, id, Math.min(1, Math.max(0, p - 0.33) * 2));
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
      if (t >= total) {
        finish();
        return; // final word (2027) has completed — stop the loop
      }
      makeWords(t);
      raf = requestAnimationFrame(render);
      ctx.fillStyle = '#00000010';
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
