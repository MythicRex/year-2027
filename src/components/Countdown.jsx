import { useEffect, useRef, useState } from 'react';

/**
 * Stage 2 — Countdown.
 * "Let's Begin The Party With Me" stays visible while the timer
 * runs 00:10 → 00:00 (one tick per second). At 00:00 both the
 * heading and countdown fade out, then we advance to fireworks.
 */
export default function Countdown({ onDone }) {
  const [seconds, setSeconds] = useState(10);
  const [fading, setFading] = useState(false);
  const startedRef = useRef(false);
  const doneRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return; // never run twice / duplicate timers
    startedRef.current = true;

    const timer = window.setInterval(() => {
      setSeconds((prev) => {
        if (prev <= 0) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (seconds !== 0 || fading) return;
    // Hold 00:00 briefly, then fade heading + countdown together.
    const hold = window.setTimeout(() => setFading(true), 900);
    return () => window.clearTimeout(hold);
  }, [seconds, fading]);

  useEffect(() => {
    if (!fading || doneRef.current) return;
    const t = window.setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDone();
    }, 750);
    return () => window.clearTimeout(t);
  }, [fading, onDone]);

  const label = `00:${String(seconds).padStart(2, '0')}`;

  return (
    <section className={`stage stage-countdown${fading ? ' is-fading' : ''}`} aria-label="Countdown">
      <h2 className="countdown-heading">Let&rsquo;s Begin The Party With Me</h2>
      <div className="countdown-display" aria-live="polite" aria-label={`Countdown ${label}`}>
        <span key={label} className="countdown-digit">{label}</span>
      </div>
      <p className="countdown-sub">get ready… the sky is about to sparkle 🎆</p>
    </section>
  );
}
