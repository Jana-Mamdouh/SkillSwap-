'use client';
// Identity page. The team's Authentication Service issues a JWT (its `sub` = user id).
// Paste that token here (or let the Auth login page call setSession({ token })). For local work with
// DEV_BYPASS_AUTH=true just choose a user id. The identity is stored in localStorage AND cookies (needed by the SSR page My Matches).
import { useEffect, useState } from 'react';
import { clearSession, getCurrentUserId, setSession, DEV_LOGIN_ENABLED } from '@/lib/api';

export default function DevLogin() {
  const [current, setCurrent] = useState('');
  const [userId, setUserId] = useState('');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => setCurrent(getCurrentUserId()), []);

  function useUser(id: string) {
    if (!id.trim()) return;
    setSession({ userId: id.trim() }); setCurrent(id.trim()); setMessage(`Now acting as ${id.trim()}`);
  }
  function useToken() {
    if (!token.trim()) return;
    setSession({ token: token.trim() }); setCurrent(getCurrentUserId()); setToken(''); setMessage('Token saved');
  }

  if (!DEV_LOGIN_ENABLED) return <main className="container"><h1>Developer login is disabled</h1><p>Use your real account: <a href="/login">Log in</a>.</p></main>;
  return (
    <main className="container">
      <h1>Choose Identity</h1>
      <p>Currently acting as: <strong>{current}</strong></p>

      <section className="card">
        <h2>Local development (DEV_BYPASS_AUTH=true)</h2>
        <p className="muted">Pick a user id. Run <code>node scripts/seed-person2.mjs</code> to create demo users with matching skills.</p>
        <div className="row">
          {['alice', 'bob', 'carol', 'dave'].map((u) => <button key={u} className={current === u ? '' : 'secondary'} onClick={() => useUser(u)}>{u}</button>)}
        </div>
        <label>Or any user id<input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="e.g. sara" /></label>
        <button onClick={() => useUser(userId)}>Use this user id</button>
      </section>

      <section className="card">
        <h2>With the Authentication Service (JWT)</h2>
        <p className="muted">Paste the JWT from the Auth Service (it must contain <code>sub</code>). <code>node scripts/make-token.mjs alice</code> creates a test token.</p>
        <label>JWT<textarea rows={3} value={token} onChange={(e) => setToken(e.target.value)} /></label>
        <button onClick={useToken}>Save token</button>
        <button className="secondary" onClick={() => { clearSession(); setCurrent(getCurrentUserId()); setMessage('Signed out'); }}>Sign out</button>
      </section>
      <p aria-live="polite">{message}</p>
    </main>
  );
}
