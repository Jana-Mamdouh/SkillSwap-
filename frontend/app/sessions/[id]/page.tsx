// Page: Session Details — Rendering method: SSR. Rendered on the server on EVERY request (`force-dynamic`, no-store), so the
// booking status and the slot status are always the latest. The visitor's identity comes from cookies (set by setSession),
// so the server calls the Bookings Service on behalf of THIS user (only the learner or the provider may open a booking).
import Link from 'next/link';
import SessionActions from '@/components/SessionActions';
import { AVAILABILITY_API, BOOKINGS_API, Booking, SlotCheck, fmtDateTime, readData } from '@/lib/api';
import { getServerAuth } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function SessionDetails({ params }: { params: { id: string } }) {
  const auth = getServerAuth();
  const get = async <T,>(url: string) => readData<T>(await fetch(url, { headers: auth.headers, cache: 'no-store' }));

  let booking: Booking;
  try { booking = await get<Booking>(`${BOOKINGS_API}/bookings/${params.id}`); }
  catch (e) {
    return (
      <main className="container">
        <h1>Session details</h1>
        <p role="alert" className="error">Could not open this session: {e instanceof Error ? e.message : 'unknown error'}</p>
        <p className="muted">Acting as <strong>{auth.userId}</strong> (<Link href="/login">change</Link>). A session can only be opened by the learner or the provider.</p>
        <Link href="/book-session">← Back to Book a Session</Link>
      </main>
    );
  }
  // the slot status proves that the webhook worked (scheduled booking <-> reserved slot)
  const slot = await get<SlotCheck>(`${AVAILABILITY_API}/slots/${booking.slotId}/availability`).catch(() => null);
  const iAmLearner = booking.learnerId === auth.userId;

  return (
    <main className="container">
      <Link href="/book-session">← Back to Book a Session</Link>
      <article className="card">
        <div className="row"><h1 style={{ margin: 0 }}>{booking.skillTitle || 'Skill exchange session'}</h1><span className={`tag ${booking.status}`}>{booking.status}</span></div>
        <p>
          <strong>{fmtDateTime(booking.startAt)}</strong> → {fmtDateTime(booking.endAt).slice(11)} · {booking.durationMinutes} min
        </p>
        <div className="stats">
          <div className="stat"><b>{booking.learnerId}</b><span>learner{iAmLearner ? ' (you)' : ''}</span></div>
          <div className="stat"><b>{booking.providerId}</b><span>provider{!iAmLearner ? ' (you)' : ''}</span></div>
          <div className="stat"><b>{booking.rescheduleCount}</b><span>times rescheduled</span></div>
          <div className="stat"><b>{slot ? (slot.status === 'reserved' ? 'reserved' : 'free') : '—'}</b><span>time slot</span></div>
        </div>
        {booking.notes && <p><strong>Notes:</strong> {booking.notes}</p>}
        {booking.exchangeRequestId && <p className="muted">Linked to an accepted <Link href="/exchange-requests">exchange request</Link>.</p>}
        {booking.status === 'cancelled' && <p className="muted">Cancelled by <strong>{booking.cancelledBy}</strong> on {fmtDateTime(booking.cancelledAt)}. The time slot was freed.</p>}
        {booking.status === 'completed' && <p className="muted">Completed on {fmtDateTime(booking.completedAt)}. It counts toward your <Link href="/learning-dashboard">learning progress</Link>.</p>}
        {booking.status === 'scheduled' && <SessionActions bookingId={booking._id} learner={iAmLearner} />}
        <p className="muted">Rendered on the server at {new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC. Booking id: {booking._id}</p>
      </article>
    </main>
  );
}
