import { useEffect, useRef } from 'react';

/**
 * ONE persistent global snowfall layer for the whole experience.
 * Rendered once in App (outside the stage switch) so it never
 * resets/restarts when the user advances to another stage.
 * Canvas-based, pointer-events: none, sits behind content.
 */
export default function GlobalSnowfall() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let flakes = [];
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;

    const rand = (min, max) => min + Math.random() * (max - min);

    function targetCount() {
      const area = window.innerWidth * window.innerHeight;
      // Fewer particles on small / low-powered screens.
      let n = Math.round(area / 11000);
      n = Math.max(45, Math.min(150, n));
      if (window.innerWidth < 480) n = Math.min(n, 75);
      if (navigator.deviceMemory && navigator.deviceMemory < 4) n = Math.min(n, 60);
      return n;
    }

    function makeFlake(anyY) {
      return {
        x: rand(0, w),
        y: anyY ? rand(-10, h) : rand(-30, -5),
        r: rand(3.5, 13),               // glyph size (px)
        vy: rand(18, 62),                // px per second
        swayAmp: rand(10, 34),
        swayFreq: rand(0.4, 1.1),
        phase: rand(0, Math.PI * 2),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-0.6, 0.6),
        alpha: rand(0.35, 0.95),
        glyph: Math.random() < 0.55,     // some ❄ glyphs, some soft dots
      };
    }

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = targetCount();
      if (flakes.length !== n) {
        flakes = Array.from({ length: n }, () => makeFlake(true));
      }
      if (reduced) drawStatic();
    }

    function drawFlake(f, t) {
      const swayX = Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;
      const x = f.x + swayX;
      ctx.save();
      ctx.translate(x, f.y);
      ctx.rotate(f.rot);
      ctx.globalAlpha = f.alpha;
      ctx.shadowColor = 'rgba(99,102,241,0.9)';
      ctx.shadowBlur = f.glyph ? 6 : 3;
      if (f.glyph) {
        // Periwinkle (not pure white) so the snow stays visible on the
        // site's light background as well as over the dark fireworks sky.
        ctx.fillStyle = '#a5b4fc';
        ctx.font = `${f.r}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('❄', 0, 0);
      } else {
        ctx.fillStyle = '#a5b4fc';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.8, f.r * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) drawFlake(f, 0);
    }

    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.rot += f.vrot * dt;
        if (f.y > h + 24) flakes[i] = makeFlake(false);
        drawFlake(f, t);
      }
      raf = requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });
    if (!reduced) {
      raf = requestAnimationFrame((n) => { last = n; tick(n); });
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="global-snowfall" aria-hidden="true" />;
}
