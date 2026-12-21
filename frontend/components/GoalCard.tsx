'use client';
// One learning goal on the dashboard: progress bar, milestones (tick to complete), and every action
// (note, percentage, session, edit, target date, milestones, delete). The progress bar is driven by the `progress`
// prop, which the dashboard keeps up to date from the Server-Sent Events stream.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GOALS_API, GoalProgress, LearningGoal, PROGRESS_API, authFetch, daysLeft, fmtDate, fmtMinutes } from '@/lib/api';
import ProgressBar from './ProgressBar';

type Props = { goal: LearningGoal; progress: GoalProgress; onGoalChanged: () => void; onError: (message: string) => void };

export default function GoalCard({ goal, progress, onGoalChanged, onError }: Props) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: goal.title, description: goal.description, skillTitle: goal.skillTitle });
  const [targetDate, setTargetDate] = useState(goal.targetDate ? fmtDate(goal.targetDate) : '');
  const [note, setNote] = useState('');
  const [minutes, setMinutes] = useState('');
  const [percent, setPercent] = useState(progress.percentage);
  const [newMilestone, setNewMilestone] = useState('');
  // the slider follows the live progress (SSE) whenever it changes
  useEffect(() => setPercent(progress.percentage), [progress.percentage]);

  /** run an API call; the progress bar updates by itself through SSE, goal data is reloaded with onGoalChanged */
  async function act(fn: () => Promise<unknown>, reloadGoal = false) {
    setBusy(true);
    try { await fn(); if (reloadGoal) onGoalChanged(); } catch (e) { onError(e instanceof Error ? e.message : 'Something went wrong'); }
    setBusy(false);
  }
  const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });
  const p = (path: string) => `${PROGRESS_API}/progress/goals/${goal._id}${path}`;
  const g = (path = '') => `${GOALS_API}/goals/${goal._id}${path}`;
  const minutesValue = minutes ? { minutes: Number(minutes) } : {};

  const milestones = [...goal.milestones].sort((a, b) => a.order - b.order);
  const overdue = goal.targetDate && goal.status !== 'completed' ? daysLeft(goal.targetDate) < 0 : false;

  return (
    <article className="card">
      <div className="row">
        <h3 style={{ margin: 0 }}><Link href={`/learning-goals/${goal._id}`}>{goal.title}</Link></h3>
        <span className={`tag ${goal.status}`}>{goal.status}</span>
        <span className="tag">{goal.skillTitle}</span>
        {goal.targetDate && <span className={`tag${overdue ? ' overdue' : ''}`}>🎯 {fmtDate(goal.targetDate)}{goal.status !== 'completed' && ` (${overdue ? `${-daysLeft(goal.targetDate)} days overdue` : `${daysLeft(goal.targetDate)} days left`})`}</span>}
      </div>
      {goal.description && <p className="muted">{goal.description}</p>}

      <ProgressBar value={progress.percentage} />
      <p className="muted" style={{ margin: 0 }}>
        {progress.completedMilestoneIds.filter((id) => milestones.some((m) => m._id === id)).length}/{milestones.length} milestones · {progress.completedSessions} sessions · {fmtMinutes(progress.totalMinutes)} learned
      </p>

      {milestones.length > 0 && (
        <div style={{ marginTop: 10 }}>
          {milestones.map((m) => {
            const done = progress.completedMilestoneIds.includes(m._id);
            return (
              <label key={m._id} className={`milestone${done ? ' done' : ''}`}>
                <input type="checkbox" checked={done} disabled={busy}
                  onChange={() => act(() => authFetch(p(`/milestones/${m._id}/complete`), json(done ? 'DELETE' : 'POST')))} aria-label={`Milestone: ${m.title}`} />
                <span>{m.title}</span>
                <button className="secondary" style={{ marginLeft: 'auto', padding: '2px 8px' }} disabled={busy} title="Delete milestone"
                  onClick={(e) => { e.preventDefault(); act(() => authFetch(g(`/milestones/${m._id}`), json('DELETE')), true); }}>✕</button>
              </label>
            );
          })}
        </div>
      )}

      <div className="goal-actions">
        <div className="row">
          <input value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder="New milestone" maxLength={120} aria-label="New milestone" />
          <button disabled={busy || !newMilestone.trim()} onClick={() => act(async () => { await authFetch(g('/milestones'), json('POST', { title: newMilestone.trim() })); setNewMilestone(''); }, true)}>Add milestone</button>
        </div>
        <div className="row">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you learn today?" maxLength={500} aria-label="Progress note" />
          <input type="number" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="min" style={{ maxWidth: 80, flex: 'none' }} aria-label="Minutes" />
          <button disabled={busy || !note.trim()} onClick={() => act(async () => { await authFetch(p('/entries'), json('POST', { note: note.trim(), ...minutesValue })); setNote(''); setMinutes(''); })}>Record progress</button>
          <button className="secondary" disabled={busy} onClick={() => act(async () => { await authFetch(p('/sessions'), json('POST', minutesValue)); setMinutes(''); })} title="Count one finished learning session">+ Session</button>
        </div>
        <div className="row">
          <label className="muted" htmlFor={`pct-${goal._id}`}>Completion</label>
          <input id={`pct-${goal._id}`} type="range" min={0} max={100} value={percent} onChange={(e) => setPercent(Number(e.target.value))} />
          <strong style={{ minWidth: 42 }}>{percent}%</strong>
          <button disabled={busy || percent === progress.percentage} onClick={() => act(() => authFetch(p('/percentage'), json('PATCH', { percentage: percent })))}>Update</button>
        </div>
        <div className="row">
          <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} aria-label="Target completion date" />
          <button className="secondary" disabled={busy || !targetDate} onClick={() => act(() => authFetch(g('/target-date'), json('PATCH', { targetDate })), true)}>Set target date</button>
          {goal.targetDate && <button className="secondary" disabled={busy} onClick={() => act(async () => { await authFetch(g('/target-date'), json('PATCH', { targetDate: null })); setTargetDate(''); }, true)}>Remove date</button>}
          <button className="secondary" disabled={busy} onClick={() => setEditing(!editing)}>{editing ? 'Close edit' : 'Edit goal'}</button>
          <button className="secondary" disabled={busy} onClick={() => act(() => authFetch(g('/status'), json('PATCH', { status: goal.status === 'paused' ? 'active' : 'paused' })), true)}>{goal.status === 'paused' ? 'Resume' : 'Pause'}</button>
          <button className="danger" disabled={busy} onClick={() => { if (confirm(`Delete "${goal.title}" and its progress?`)) act(() => authFetch(g(), json('DELETE')), true); }}>Delete</button>
        </div>
        {editing && (
          <div className="card" style={{ margin: '8px 0 0' }}>
            <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} /></label>
            <label>Skill<input value={form.skillTitle} onChange={(e) => setForm({ ...form, skillTitle: e.target.value })} maxLength={80} /></label>
            <label>Description<textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1000} /></label>
            <button disabled={busy} onClick={() => act(async () => { await authFetch(g(), json('PATCH', form)); setEditing(false); }, true)}>Save changes</button>
          </div>
        )}
      </div>
    </article>
  );
}
