import { useEffect, useRef, useState } from 'react';

/**
 * Stage 1 — Login.
 * Client-side password gate only (NOT secure authentication):
 * any non-empty name + exact case-sensitive password "Shuzuka".
 */
export default function LoginScreen({ onLogin }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    nameRef.current?.focus({ preventScroll: true });
  }, []);

  const fail = (msg) => {
    setError(msg);
    setShakeKey((k) => k + 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (leaving) return;
    if (!name.trim()) {
      fail('Please enter your name to continue ✨');
      nameRef.current?.focus();
      return;
    }
    if (password !== 'Shuzuka') {
      fail('Hmm… that password doesn’t match. Please try again.');
      return;
    }
    setError('');
    setLeaving(true);
    window.setTimeout(() => onLogin(name.trim()), 550);
  };

  return (
    <section className={`stage stage-login${leaving ? ' stage-exit' : ''}`} aria-label="Login">
      <form
        className={`glass-card login-card${shakeKey ? ' shake' : ''}`}
        key={shakeKey}
        onSubmit={handleSubmit}
        noValidate
      >
        <p className="login-eyebrow">❄ a little surprise awaits ❄</p>
        <h1 className="login-title">HERE WE GO</h1>

        <label className="field-label" htmlFor="ny-name">Name:</label>
        <input
          ref={nameRef}
          id="ny-name"
          className="field-input"
          type="text"
          name="name"
          autoComplete="name"
          placeholder="Your name"
          value={name}
          onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
          aria-invalid={Boolean(error)}
        />

        <label className="field-label" htmlFor="ny-password">Password:</label>
        <div className="password-wrap">
          <input
            id="ny-password"
            className="field-input"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
            aria-invalid={Boolean(error)}
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? '🙈' : '👁️'}
          </button>
        </div>

        <div className="login-error-slot" role="alert" aria-live="assertive">
          {error && <p className="login-error">{error}</p>}
        </div>

        <button type="submit" className="primary-btn" disabled={leaving}>
          Let’s Begin →
        </button>
        <p className="login-hint">Psst… this is a tiny client-side gate, just for fun 🐒</p>
      </form>
    </section>
  );
}
