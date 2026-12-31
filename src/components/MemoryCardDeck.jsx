import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import memory1 from '../assets/memory-1.jpg';
import memory2 from '../assets/memory-2.jpg';
import memory3 from '../assets/memory-3.jpg';
import memorySound from '../assets/memory-background-music.mp3';

const EXTERNAL_URL = 'https://two-person-chat-eta.vercel.app/room/newyear2027';

/* ---- Exact personal messages (do not edit wording/punctuation) ---- */
const CARD2_TEXT =
  'Take a look at this , This is US !! Our first Together Pic , I lovee it Yarrr , How cute we are looking Together .. Hayeee ✨🤭';
const CARD3_TEXT =
  'Did u Forget This ?? We both loved thiss moment Togetherr . This is the best best memoryy of my lifee till nowww !! Ahh the Hands in Hands , Your Head in my Shoulder and the first time i put my hand in your waist , I wass really very nervous at that time 😶‍🌫️ . I want thiss Againn !! Manifesting so hardd 😭🤌';
const CARD4_TEXT =
  'Hehee , see youuu beating me , Veryy Badd !! but I Like itt . We both have a good time that time , buttt i wass thinking that we bothh dance togetherrr !! 😭 [dont mind thiss skipp]';

const LETTER = {
  to: 'To Miss Harshita ✨️',
  place: 'Ranchi, Jharkhand',
  greeting: 'Happyyy New Yearr !!!',
  body: 'I just want youu to know how grateful I am to have youu in my lifee !! Everyy moment with you is special, and I can’t wait to make countless more memories together in the yearr ahead ....',
  arz: 'Arzz Kiya Haii ...',
  line1: 'Tum Ho Meri Khushi Ka Sabse Pyaara Reason ..!!',
  line2: 'Kyukii Tumhare Saath Lagta Hai Har Din Ek Naya Season. ✨',
  signature: 'Your Bandarr',
  signoff: '~Maruti 🐒',
};

/**
 * Renders a photo message with identical wording, but keeps a
 * standalone punctuation token (",", "!!", "..", "?", ".") glued to
 * the word before it, so a comma/ellipsis can never be orphaned at
 * the start of a wrapped line.
 */
function renderPhotoText(text) {
  const groups = [];
  text.split(' ').forEach((token) => {
    if (token && /^[,.!?…]+$/.test(token) && groups.length > 0) {
      groups[groups.length - 1] += ` ${token}`;
    } else {
      groups.push(token);
    }
  });
  // The separating space stays OUTSIDE the nowrap span (as a normal
  // text node) so the browser can still break lines between words;
  // only "word + punctuation" itself is unbreakable.
  return groups.map((group, i) => (
    <Fragment key={i}>
      {i > 0 ? ' ' : ''}
      <span className="nowrap">{group}</span>
    </Fragment>
  ));
}

function SlideHint() {
  return (
    <p className="slide-hint" aria-hidden="true">
      slide left <span className="slide-arrow">←</span>
    </p>
  );
}

function CardBody({ index }) {
  if (index === 0) {
    return (
      <div className="card-body card-intro">
        <div className="intro-center float-inner">
          <div className="intro-ornament" aria-hidden="true">❄ ✨ ❄</div>
          <p className="intro-text">Let&rsquo;s Go in our memory and see what we have done this year</p>
        </div>
        {/* Anchored at the very bottom of the card (Cards 1–4 only) */}
        <div className="card-bottom-hint"><SlideHint /></div>
      </div>
    );
  }

  if (index === 4) {
    return (
      <div className="card-body card-letter-inner">
        <div className="letter-scroll">
          <p className="letter-to">{LETTER.to}</p>
          <p className="letter-place">{LETTER.place}</p>
          <p className="letter-greeting">{LETTER.greeting}</p>
          <p className="letter-body">{LETTER.body}</p>
          <p className="letter-arz">{LETTER.arz}</p>
          <p className="letter-poem">
            <span className="poem-line">Tum Ho Meri Khushi Ka Sabse <span className="nowrap">Pyaara Reason ..!!</span></span>
            <span className="poem-line">Kyukii Tumhare Saath Lagta Hai Har Din Ek Naya <span className="nowrap">Season. ✨</span></span>
          </p>
          <p className="letter-signature">{LETTER.signature}<br />{LETTER.signoff}</p>
        </div>
      </div>
    );
  }

  const data = [
    null,
    { img: memory1, text: CARD2_TEXT, alt: 'Our first together picture' },
    { img: memory2, text: CARD3_TEXT, alt: 'A special moment we both loved together' },
    { img: memory3, text: CARD4_TEXT, alt: 'A playful moment together' },
  ][index];

  return (
    <div className="card-body card-photo">
      <figure className="photo-frame">
        <img src={data.img} alt={data.alt} draggable={false} decoding="async" />
      </figure>
      <div className="photo-text-wrap">
        <p className="photo-text">{renderPhotoText(data.text)}</p>
      </div>
      {/* Anchored at the very bottom of the card (Cards 1–4 only) */}
      <div className="card-bottom-hint"><SlideHint /></div>
    </div>
  );
}

/**
 * Stage 5 — Five stacked memory cards in a real deck.
 *
 * Physical motion on swipe-left:
 *  1) the front card slides left + rotates + drops (phase 1),
 *  2) its z-index drops to the back of the deck and it glides
 *     into the rearmost slot BEHIND the other cards (phase 2),
 *  3) the next card rises to the front; the rest settle one
 *     slot forward. One gesture advances exactly one card.
 * No auto-advance, no looping past Card 5.
 */
export default function MemoryCardDeck() {
  const [frontIndex, setFrontIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [showNext, setShowNext] = useState(false);

  const deckRef = useRef(null);
  const lockRef = useRef(false);
  const dragRef = useRef({ id: null, startX: 0, startY: 0, dx: 0, horizontal: false });
  const timersRef = useRef([]);
  const frontRef = useRef(0);
  const audioRef = useRef(null);
  const audioPendingRef = useRef(false);
  frontRef.current = frontIndex;

  const later = useCallback((fn, ms) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => () => {
    timersRef.current.forEach(window.clearTimeout);
    timersRef.current = [];
  }, []);

  /* Next-button timer: starts only when Card 5 is front,
     cancelled if it stops being front, restarted on re-entry. */
  useEffect(() => {
    setShowNext(false);
    if (frontIndex !== 4) return undefined;
    const t = window.setTimeout(() => setShowNext(true), 2500);
    return () => window.clearTimeout(t);
  }, [frontIndex]);

  /* Background music: starts 0.1s after the deck mounts and stops
     when "The best part is next" is clicked (stopAudio below). The
     fireworks stage already unlocked media playback after the login
     click; if play is still rejected, the first deck tap retries. */
  useEffect(() => {
    const audio = new Audio(memorySound);
    audioRef.current = audio;
    audio.preload = 'auto';
    audio.volume = 0.9;
    const t = window.setTimeout(() => {
      audio.play()
        .then(() => { audioPendingRef.current = false; })
        .catch(() => { audioPendingRef.current = true; });
    }, 100);
    return () => {
      window.clearTimeout(t);
      audio.pause();
      try { audio.currentTime = 0; } catch { /* already released */ }
      audio.removeAttribute('src');
      audioRef.current = null;
    };
  }, []);

  const stopAudio = useCallback(() => {
    audioPendingRef.current = false;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try { audio.currentTime = 0; } catch { /* already released */ }
    }
  }, []);

  const commitAdvance = useCallback(() => {
    if (lockRef.current || frontRef.current >= 4) return;
    lockRef.current = true;
    setDragX(0);
    setDragging(false);
    setLeaving(true); // phase 1: front card exits left/down
    later(() => {
      setFrontIndex((i) => Math.min(4, i + 1)); // phase 2: it drops behind
      setLeaving(false);
    }, 380);
    later(() => { lockRef.current = false; }, 1000);
  }, [later]);

  /* Keyboard: ArrowLeft advances one card */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitAdvance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commitAdvance]);

  /* Trackpad / mouse-wheel horizontal swipe */
  const onWheel = (e) => {
    if (e.deltaX < -45) commitAdvance();
  };

  const onPointerDown = (e) => {
    if (audioPendingRef.current && audioRef.current?.paused) {
      audioRef.current.play().then(() => { audioPendingRef.current = false; }).catch(() => {});
    }
    if (lockRef.current || frontRef.current >= 4) return;
    if (e.button !== undefined && e.button > 0) return;
    dragRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, horizontal: false };
    deckRef.current?.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    d.dx = dx;
    if (!d.horizontal) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        d.horizontal = true;
        setDragging(true);
      } else if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
        d.id = null; // vertical scroll wins — abandon this gesture
        return;
      } else {
        return;
      }
    }
    const clamped = Math.max(-340, Math.min(90, dx));
    setDragX(clamped);
  };

  const endPointer = (e, cancelled) => {
    const d = dragRef.current;
    if (d.id !== e.pointerId) return;
    const wasHorizontal = d.horizontal;
    const dx = d.dx;
    dragRef.current = { id: null, startX: 0, startY: 0, dx: 0, horizontal: false };
    setDragging(false);
    if (cancelled || !wasHorizontal) { setDragX(0); return; }
    const w = deckRef.current?.getBoundingClientRect().width || 360;
    const threshold = Math.min(90, Math.max(48, w * 0.18));
    if (dx < -threshold) {
      commitAdvance();
    } else {
      setDragX(0); // snap back
    }
  };

  const slotTransform = (depth) =>
    `translateY(${depth * 14}px) scale(${1 - depth * 0.032}) rotate(${depth % 2 ? -0.7 : 0.7}deg)`;

  const isLetterFront = frontIndex === 4;

  return (
    <section className={`stage stage-deck${isLetterFront ? ' is-letter' : ''}`} aria-label="Memory cards">
      <div className={`deck-glow${isLetterFront ? ' on' : ''}`} aria-hidden="true" />
      <div className="deck-sparkles" aria-hidden="true">
        <span>✦</span><span>✨</span><span>✦</span><span>✨</span><span>✦</span>
      </div>

      <div
        ref={deckRef}
        className="deck"
        role="region"
        aria-label="Stacked memory cards. Swipe left, drag left, or press the left arrow key to reveal the next memory."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endPointer(e, false)}
        onPointerCancel={(e) => endPointer(e, true)}
        onWheel={onWheel}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const depth = (i - frontIndex + 5) % 5;
          const isFront = depth === 0;
          const isLeaving = isFront && leaving;
          let transform = slotTransform(depth);
          if (isLeaving) {
            transform = 'translateX(-138%) translateY(34px) rotate(-14deg) scale(0.94)';
          } else if (isFront && (dragging || dragX !== 0)) {
            const rot = Math.max(-14, Math.min(3, dragX * 0.045));
            transform = `translateX(${dragX}px) translateY(${Math.abs(dragX) * 0.06}px) rotate(${rot}deg)`;
          }
          return (
            <article
              key={i}
              className={`mem-card${isFront ? ' is-front' : ''}${isLeaving ? ' is-leaving' : ''}${i === 4 ? ' mem-card-letter' : ''}`}
              style={{
                transform,
                zIndex: isLeaving ? 60 : 50 - depth * 10,
                opacity: 1 - depth * 0.05,
                filter: depth === 0 ? 'none' : `brightness(${1 - depth * 0.08})`,
              }}
              aria-hidden={!isFront}
              aria-label={i === 4 ? 'Final letter to Miss Harshita' : `Memory card ${i + 1}`}
            >
              <CardBody index={i} />
            </article>
          );
        })}
      </div>

      <div className="next-slot">
        {showNext && (
          <a
            className="next-btn"
            href={EXTERNAL_URL}
            onClick={stopAudio}
            aria-label="The best part is next — continue to our chat room"
          >
            The best part is next ✨
          </a>
        )}
      </div>
    </section>
  );
}
