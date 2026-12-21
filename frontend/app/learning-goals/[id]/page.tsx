// Page: Learning Goal Details — Rendering method: SSR. Rendered on the server on EVERY request (`force-dynamic`, no-store),
// so the goal, its milestones and its progress history are always the latest. The visitor's identity comes from cookies
// (set by setSession), so the server can call the Goals / Progress services on behalf of THIS user.
import Link from 'next/link';
import ProgressBar from '@/components/ProgressBar';
import { GOALS_API, GoalProgress, LearningGoal, PROGRESS_API, ProgressEntry, EMPTY_PROGRESS, fmtDate, fmtMinutes, readData, daysLeft } from '@/lib/api';
import { getServerAuth } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

const ICON: Record<ProgressEntry['type'], string> = { note: '📝', percentage: '📈', milestone: '🏁', session: '🎓' };

export default async function LearningGoalDetails({ params }: { params: { id: string } }) {
  const auth = getServerAuth();
  const get = async <T,>(url: string) => readData<T>(await fetch(url, { headers: auth.headers, cache: 'no-store' }));

  let goal: LearningGoal;
  try { goal = await get<LearningGoal>(`${GOALS_API}/goals/${params.id}`); }
  catch (e) {
    return (
      <main className="container">
        <h1>Learning goal</h1>
        <p role="alert" className="error">Could not open this goal: {e instanceof Error ? e.message : 'unknown error'}</p>
        <p className="muted">Acting as <strong>{auth.userId}</strong> (<Link href="/login">change</Link>). A goal can only be opened by its owner.</p>
        <Link href="/learning-dashboard">← Back to my dashboard</Link>
      </main>
    );
  }
  const [progress, history] = await Promise.all([
    get<GoalProgress>(`${PROGRESS_API}/progress/goals/${params.id}`).catch(() => EMPTY_PROGRESS(params.id)),
    get<ProgressEntry[]>(`${PROGRESS_API}/progress/goals/${params.id}/history?limit=30`).catch(() => [] as ProgressEntry[]),
  ]);
  const milestones = [...goal.milestones].sort((a, b) => a.order - b.order);
  const left = goal.targetDate ? daysLeft(goal.targetDate) : null;

  return (
    <main className="container">
      <Link href="/learning-dashboard">← Back to my dashboard</Link>
      <article className="card">
        <div className="row"><h1 style={{ margin: 0 }}>{goal.title}</h1><span className={`tag ${goal.status}`}>{goal.status}</span></div>
        <p>{goal.description || <span className="muted">No description.</span>}</p>
        <p><span className="tag">{goal.skillTitle}</span>
          {goal.targetDate && <span className={`tag${left! < 0 && goal.status !== 'completed' ? ' overdue' : ''}`}>🎯 Target: {fmtDate(goal.targetDate)}{goal.status !== 'completed' && (left! < 0 ? ` (${-left!} days overdue)` : ` (${left} days left)`)}</span>}
        </p>
        <ProgressBar value={progress.percentage} label="Completion" />
        <div className="stats" style={{ marginTop: 12 }}>
          <div className="stat"><b>{progress.completedMilestoneIds.filter((id) => milestones.some((m) => m._id === id)).length}/{milestones.length}</b><span>milestones</span></div>
          <div className="stat"><b>{progress.completedSessions}</b><span>sessions</span></div>
          <div className="stat"><b>{fmtMinutes(progress.totalMinutes)}</b><span>time learned</span></div>
          <div className="stat"><b>{progress.completedAt ? fmtDate(progress.completedAt) : '—'}</b><span>completed on</span></div>
        </div>
        <p className="muted">Rendered on the server at {new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC. Edit this goal in the <Link href="/learning-dashboard">dashboard</Link>.</p>
      </article>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Milestones</h2>
        {milestones.length === 0 && <p className="muted">No milestones yet.</p>}
        {milestones.map((m) => {
          const done = progress.completedMilestoneIds.includes(m._id);
          return <div key={m._id} className={`milestone${done ? ' done' : ''}`}>{done ? '✅' : '⬜'} <span>{m.title}</span></div>;
        })}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Progress history</h2>
        {history.length === 0 && <p className="muted">Nothing recorded yet.</p>}
        <ul className="history">
          {history.map((h) => (
            <li key={h._id}>
              {ICON[h.type]} <strong>{h.note || h.type}</strong>{h.minutes ? ` · ${h.minutes} min` : ''}{h.bookingId ? ' · from a booking' : ''}
              <span className="muted"> — {h.percentage}% · {new Date(h.createdAt).toISOString().replace('T', ' ').slice(0, 16)} UTC</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
