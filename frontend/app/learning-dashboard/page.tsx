'use client';
// Page: My Learning Dashboard — Rendering method: CSR (everything happens in the browser: create / edit goals, tick milestones,
// record progress, and watch the progress bars move).
// Real-time feature: SERVER-SENT EVENTS (SSE). The page opens ONE long-lived connection
//   new EventSource(`${PROGRESS_API}/progress/stream?...`)
// and the Progress Tracking Service PUSHES every change of my progress ("snapshot" first, then "progress" events), so the
// progress bars and statistics update by themselves — also when the change was made in another tab or by a completed booking.
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import GoalCard from '@/components/GoalCard';
import {
  EMPTY_PROGRESS, GOALS_API, GoalProgress, LearningGoal, LearningStats, PROGRESS_API, ProgressEvent, SyncResult,
  authFetch, fmtMinutes, getCurrentUserId, streamUrl,
} from '@/lib/api';

type Filter = 'all' | 'active' | 'completed' | 'paused';
const upsert = (list: GoalProgress[], p: GoalProgress) => [p, ...list.filter((x) => x.goalId !== p.goalId)];

export default function LearningDashboard() {
  const [me, setMe] = useState('');
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [progress, setProgress] = useState<GoalProgress[]>([]);
  const [stats, setStats] = useState<LearningStats | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [lastEvent, setLastEvent] = useState('');
  const [flash, setFlash] = useState('');
  const [syncMessage, setSyncMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [form, setForm] = useState({ title: '', skillTitle: '', description: '', targetDate: '', milestones: '' });
  const [creating, setCreating] = useState(false);

  const loadGoals = useCallback(async () => {
    try { setGoals(await authFetch<LearningGoal[]>(`${GOALS_API}/goals`)); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load your goals'); }
    setLoading(false);
  }, []);

  // 1) goals (normal request)
  useEffect(() => { setMe(getCurrentUserId()); loadGoals(); }, [loadGoals]);

  // 2) progress + statistics: ONE Server-Sent Events connection, kept open while the page is open
  useEffect(() => {
    const source = new EventSource(streamUrl());
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false); // EventSource reconnects by itself; "snapshot" re-syncs everything
    source.addEventListener('snapshot', (e) => {
      const data = JSON.parse((e as MessageEvent).data) as { progress: GoalProgress[]; stats: LearningStats };
      setProgress(data.progress); setStats(data.stats); setLive(true);
    });
    source.addEventListener('progress', (e) => {
      const ev = JSON.parse((e as MessageEvent).data) as ProgressEvent;
      if (ev.type === 'goal_removed') setProgress((l) => l.filter((x) => x.goalId !== ev.goalId));
      else if (ev.progress) setProgress((l) => upsert(l, ev.progress!));
      setStats(ev.stats);
      setLastEvent(new Date(ev.at).toLocaleTimeString());
      if (ev.type === 'sessions_synced' || ev.type === 'goal_removed') loadGoals(); // goal status may have changed on the server
      if (ev.progress && ev.progress.percentage >= 100 && ev.type !== 'goal_removed') { setFlash(`🎉 "${ev.progress.goalTitle ?? 'Goal'}" reached 100%!`); loadGoals(); }
    });
    return () => source.close();
  }, [loadGoals]);

  const progressOf = useMemo(() => {
    const map = new Map(progress.map((p) => [p.goalId, p]));
    return (id: string) => map.get(id) ?? EMPTY_PROGRESS(id);
  }, [progress]);
  const visible = goals.filter((g) => filter === 'all' || g.status === filter);

  async function createGoal(e: FormEvent) {
    e.preventDefault();
    setCreating(true); setError('');
    try {
      const milestones = form.milestones.split('\n').map((t) => t.trim()).filter(Boolean).map((title) => ({ title }));
      await authFetch(`${GOALS_API}/goals`, {
        method: 'POST',
        body: JSON.stringify({ title: form.title.trim(), skillTitle: form.skillTitle.trim(), ...(form.description.trim() && { description: form.description.trim() }), ...(form.targetDate && { targetDate: form.targetDate }), ...(milestones.length && { milestones }) }),
      });
      setForm({ title: '', skillTitle: '', description: '', targetDate: '', milestones: '' });
      await loadGoals();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create the goal'); }
    setCreating(false);
  }

  async function syncSessions() {
    setSyncing(true); setSyncMessage('');
    try {
      const r = await authFetch<SyncResult>(`${PROGRESS_API}/progress/sessions/sync`, { method: 'POST', body: JSON.stringify({}) });
      setSyncMessage(r.recorded ? `✔ ${r.recorded} completed session(s) added to your progress.` : `No new completed sessions (${r.skipped} already counted, ${r.unmatched} for skills without a goal).`);
    } catch (err) { setSyncMessage(`⚠ ${err instanceof Error ? err.message : 'Sync failed'}`); }
    setSyncing(false);
  }

  const max = Math.max(1, ...(stats?.last7Days.map((d) => d.count) ?? [1]));

  return (
    <main className="container">
      <h1>My Learning Dashboard</h1>
      <p className="muted">
        Acting as: <strong>{me}</strong> (<Link href="/login">change</Link>) · <Link href="/learning-tips">Learning tips</Link> · <Link href="/popular-goals">Popular goals</Link>
      </p>
      <p className="live" aria-live="polite">
        <span className={`dot${live ? '' : ' off'}`} />
        {live ? `Live: connected (Server-Sent Events)${lastEvent ? ` — last update ${lastEvent}` : ''}` : 'Reconnecting to the live stream…'}
      </p>
      {flash && <div className="notice"><span>{flash}</span><button onClick={() => setFlash('')} aria-label="Dismiss">✕</button></div>}
      {error && <p role="alert" className="error">{error}</p>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Learning statistics</h2>
        {stats ? (
          <>
            <div className="stats">
              <div className="stat"><b>{stats.goalsTracked}</b><span>goals tracked</span></div>
              <div className="stat"><b>{stats.goalsCompleted}</b><span>completed</span></div>
              <div className="stat"><b>{stats.averagePercentage}%</b><span>average progress</span></div>
              <div className="stat"><b>{stats.milestonesCompleted}</b><span>milestones done</span></div>
              <div className="stat"><b>{stats.sessionsCompleted}</b><span>sessions</span></div>
              <div className="stat"><b>{fmtMinutes(stats.totalMinutes)}</b><span>time learned</span></div>
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>Activity in the last 7 days</p>
            <div className="bars" aria-label="Activity of the last 7 days">
              {stats.last7Days.map((d, i) => <div key={d.date} className={i === 6 ? 'today' : ''} style={{ height: `${(d.count / max) * 100}%` }} title={`${d.date}: ${d.count} updates`} />)}
            </div>
          </>
        ) : <p className="muted">Waiting for the live stream…</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={syncSessions} disabled={syncing}>{syncing ? 'Checking…' : '🔄 Count my completed sessions'}</button>
          <span className="muted">Takes finished sessions from the Bookings Service into your progress.</span>
        </div>
        {syncMessage && <p aria-live="polite" style={{ marginBottom: 0 }}>{syncMessage}</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>New learning goal</h2>
        <form onSubmit={createGoal}>
          <div className="grid">
            <label>Goal<input required minLength={3} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Learn Python in 3 months" /></label>
            <label>Skill to learn<input required maxLength={80} value={form.skillTitle} onChange={(e) => setForm({ ...form, skillTitle: e.target.value })} placeholder="Python" /></label>
            <label>Target completion date<input type="date" value={form.targetDate} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} /></label>
          </div>
          <label>Description (optional)<textarea rows={2} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label>Milestones (optional, one per line)<textarea rows={3} value={form.milestones} onChange={(e) => setForm({ ...form, milestones: e.target.value })} placeholder={'Finish the basics\nBuild a small project\nReview with a mentor'} /></label>
          <button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create goal'}</button>
        </form>
      </section>

      <div className="tabs" role="tablist">
        {(['all', 'active', 'completed', 'paused'] as Filter[]).map((f) => <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>{f}</button>)}
      </div>
      {loading && <p>Loading your goals…</p>}
      {!loading && visible.length === 0 && <div className="card"><p>No goals here yet. Create one above, or get ideas from <Link href="/popular-goals">popular goals</Link>.</p></div>}
      {visible.map((goal) => (
        <GoalCard key={goal._id} goal={goal} progress={progressOf(goal._id)} onGoalChanged={loadGoals} onError={setError} />
      ))}
    </main>
  );
}
