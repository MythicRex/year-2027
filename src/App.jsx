import { useCallback, useEffect, useState } from 'react';
import GlobalSnowfall from './components/GlobalSnowfall.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import Countdown from './components/Countdown.jsx';
import FireworksStage from './components/FireworksStage.jsx';
import MemoryCardDeck from './components/MemoryCardDeck.jsx';

/**
 * Stage controller.
 * LOGIN → COUNTDOWN → FIREWORKS (Happy New Year 2027) → MEMORY_CARDS
 * The fireworks stage is rendered as its own fixed layer (outside
 * stage-host) so the global snowfall canvas (z-index above it)
 * keeps falling visibly over the fireworks.
 * GlobalSnowfall is mounted ONCE here, outside the stage switch,
 * so snowfall never restarts between stages.
 *
 * Browser-back reset: when the user follows "Next" to the external
 * site (same tab) and presses BACK, the page is restored from the
 * back/forward cache. The `pageshow` handler detects BFCache
 * restoration (event.persisted) and resets everything to LOGIN —
 * clearing name/password, timers, animations and the card deck
 * (via a fresh resetEpoch key). Ordinary internal stage changes
 * never fire pageshow, so they are unaffected.
 */
export default function App() {
  const [stage, setStage] = useState('LOGIN');
  const [userName, setUserName] = useState('');
  const [resetEpoch, setResetEpoch] = useState(0);

  const resetToLogin = useCallback(() => {
    setStage('LOGIN');
    setUserName('');
    setResetEpoch((v) => v + 1);
  }, []);

  useEffect(() => {
    const onPageShow = (e) => {
      if (e.persisted) resetToLogin();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [resetToLogin]);

  const handleLogin = useCallback((name) => {
    setUserName(name);
    setStage('COUNTDOWN');
  }, []);

  const goFireworks = useCallback(() => setStage('FIREWORKS'), []);
  const goCards = useCallback(() => setStage('MEMORY_CARDS'), []);

  return (
    <div className="app-shell">
      <div className="bg-gradient" aria-hidden="true" />
      <div className="bg-glow bg-glow-a" aria-hidden="true" />
      <div className="bg-glow bg-glow-b" aria-hidden="true" />

      {/* Fireworks layer sits below the snowfall canvas (z-index 3)
          and below stage content (z-index 10): snow keeps falling
          over the fireworks, exactly as on every other stage. */}
      {stage === 'FIREWORKS' && (
        <FireworksStage key={`fireworks-${resetEpoch}`} onDone={goCards} />
      )}

      {/* Persistent — never remounted between stages */}
      <GlobalSnowfall />

      <main className="stage-host">
        {stage === 'LOGIN' && (
          <LoginScreen key={`login-${resetEpoch}`} onLogin={handleLogin} />
        )}
        {stage === 'COUNTDOWN' && (
          <Countdown key="countdown" onDone={goFireworks} />
        )}
        {stage === 'MEMORY_CARDS' && (
          <MemoryCardDeck key={`deck-${resetEpoch}`} userName={userName} />
        )}
      </main>
    </div>
  );
}
