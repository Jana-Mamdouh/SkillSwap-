// Page: Featured Learning Sessions — Rendering method: ISR. The list of the next free sessions is the same for everybody, so it is
// generated on the server and regenerated in the background at most once every 2 minutes (`revalidate = 120`):
// fast like a static page, never stale for long.
import Link from 'next/link';
import { AVAILABILITY_API, TimeSlot, fmtDateTime, getJson } from '@/lib/api';

export const revalidate = 120;

export default async function FeaturedSessions() {
  const slots = await getJson<TimeSlot[]>(`${AVAILABILITY_API}/slots/featured?limit=9`, [], { next: { revalidate: 120 } });

  return (
    <main className="container">
      <h1>Featured Learning Sessions</h1>
      <p>The next sessions that members offer and that are still free. Log in and book one on <Link href="/book-session">Book a Session</Link>.</p>
      {slots.length === 0 && <div className="card"><p>No free sessions right now. Check again soon, or <Link href="/book-session">offer your own time</Link>.</p></div>}
      <div className="grid">
        {slots.map((s) => (
          <article className="card" key={s._id}>
            <h3 style={{ marginTop: 0 }}>{s.skillTitle || 'Skill exchange session'}</h3>
            <p><strong>{fmtDateTime(s.startAt)}</strong><br />→ {fmtDateTime(s.endAt).slice(11)}</p>
            <p className="muted">with <strong>{s.ownerId}</strong>{s.note && <> · {s.note}</>}</p>
            <span className="tag available">available</span>
          </article>
        ))}
      </div>
      <p className="muted">Refreshed at most every 2 minutes. New to booking? Read the <Link href="/booking-guide">booking guide</Link>.</p>
    </main>
  );
}
