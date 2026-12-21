'use client';
// Page: Book a Session — Rendering method: CSR. Everything depends on WHO is logged in and on slots that other people
// change all the time, so the browser loads the data after the page opens (useEffect) and refreshes it after every action.
// Three parts: 1) pick a free time slot and book it  2) my upcoming sessions (reschedule / cancel / complete)  3) my own availability.
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AVAILABILITY_API, BOOKINGS_API, Booking, ExchangeRequest, REQUESTS_API, TimeSlot,
  authFetch, fmtDateTime, getCurrentUserId, isoToLocalInput, localInputToIso,
} from '@/lib/api';

type SlotForm = { startAt: string; endAt: string; skillTitle: string; note: string };
const EMPTY_FORM: SlotForm = { startAt: '', endAt: '', skillTitle: '', note: '' };

export default function BookSession() {
  const [me, setMe] = useState('');
  const [free, setFree] = useState<TimeSlot[]>([]);
  const [mine, setMine] = useState<TimeSlot[]>([]);
  const [upcoming, setUpcoming] = useState<Booking[]>([]);
  const [accepted, setAccepted] = useState<ExchangeRequest[]>([]);
  const [picked, setPicked] = useState<Record<string, string>>({}); // slotId -> exchange request id
  const [notes, setNotes] = useState('');
  const [form, setForm] = useState<SlotForm>(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const [resched, setResched] = useState<{ bookingId: string; slotId: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [avail, my, up, inc, out] = await Promise.all([
        authFetch<TimeSlot[]>(`${AVAILABILITY_API}/slots`),
        authFetch<TimeSlot[]>(`${AVAILABILITY_API}/slots/mine`),
        authFetch<Booking[]>(`${BOOKINGS_API}/bookings/upcoming`),
        // Integration with Person 2: accepted exchange requests (optional: the page still works without them)
        authFetch<ExchangeRequest[]>(`${REQUESTS_API}/requests/incoming?status=accepted`).catch(() => [] as ExchangeRequest[]),
        authFetch<ExchangeRequest[]>(`${REQUESTS_API}/requests/outgoing?status=accepted`).catch(() => [] as ExchangeRequest[]),
      ]);
      setFree(avail); setMine(my); setUpcoming(up); setAccepted([...inc, ...out]); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the data'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { setMe(getCurrentUserId()); load(); }, [load]);

  /** run an action, show the result, reload everything (so a reserved slot disappears from the list) */
  async function run(action: () => Promise<unknown>, ok: string) {
    setMessage(''); setError('');
    try { await action(); setMessage(ok); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); await load(); }
  }

  const book = (slot: TimeSlot) => run(
    () => authFetch(`${BOOKINGS_API}/bookings`, { method: 'POST', body: JSON.stringify({ slotId: slot._id, ...(picked[slot._id] && { exchangeRequestId: picked[slot._id] }), ...(notes.trim() && { notes: notes.trim() }) }) }),
    'Session booked. The slot is now reserved.',
  );
  const cancel = (b: Booking) => run(() => authFetch(`${BOOKINGS_API}/bookings/${b._id}/cancel`, { method: 'PATCH' }), 'Session cancelled. The slot is free again.');
  const complete = (b: Booking) => run(() => authFetch(`${BOOKINGS_API}/bookings/${b._id}/complete`, { method: 'PATCH' }), 'Session marked as completed.');
  const reschedule = () => resched && run(async () => {
    await authFetch(`${BOOKINGS_API}/bookings/${resched.bookingId}/reschedule`, { method: 'PATCH', body: JSON.stringify({ newSlotId: resched.slotId }) });
    setResched(null);
  }, 'Session rescheduled.');

  function saveSlot(e: FormEvent) {
    e.preventDefault();
    if (!form.startAt || !form.endAt) return setError('Choose a start and an end time');
    const body = JSON.stringify({ startAt: localInputToIso(form.startAt), endAt: localInputToIso(form.endAt), ...(form.skillTitle.trim() && { skillTitle: form.skillTitle.trim() }), ...(form.note.trim() && { note: form.note.trim() }) });
    const url = editing ? `${AVAILABILITY_API}/slots/${editing}` : `${AVAILABILITY_API}/slots`;
    run(async () => { await authFetch(url, { method: editing ? 'PATCH' : 'POST', body }); setForm(EMPTY_FORM); setEditing(null); }, editing ? 'Time slot updated.' : 'Time slot added.');
  }
  const startEdit = (s: TimeSlot) => { setEditing(s._id); setForm({ startAt: isoToLocalInput(s.startAt), endAt: isoToLocalInput(s.endAt), skillTitle: s.skillTitle ?? '', note: s.note ?? '' }); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); };
  const removeSlot = (s: TimeSlot) => run(() => authFetch(`${AVAILABILITY_API}/slots/${s._id}`, { method: 'DELETE' }), 'Time slot deleted.');
  const block = (s: TimeSlot) => run(() => authFetch(`${AVAILABILITY_API}/slots/${s._id}/reserve`, { method: 'PATCH' }), 'Time slot marked as reserved.');
  const unblock = (s: TimeSlot) => run(() => authFetch(`${AVAILABILITY_API}/slots/${s._id}/release`, { method: 'PATCH' }), 'Time slot is available again.');

  const others = free.filter((s) => s.ownerId !== me);
  const requestsWith = (owner: string) => accepted.filter((r) => r.fromUserId === owner || r.toUserId === owner);

  return (
    <main className="container">
      <h1>Book a Session</h1>
      <p>Pick a free time slot of another member and book it. Acting as <strong>{me || '…'}</strong> (<Link href="/login">change</Link>).</p>
      {message && <div className="notice" role="status"><span>{message}</span><button className="secondary" onClick={() => setMessage('')}>×</button></div>}
      {error && <div className="notice bad" role="alert"><span>{error}</span><button className="secondary" onClick={() => setError('')}>×</button></div>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>1. Free time slots</h2>
        <label className="muted">Note for the teacher (optional)
          <input value={notes} maxLength={500} placeholder="What do you want to practise?" onChange={(e) => setNotes(e.target.value)} />
        </label>
        {loading && <p className="muted">Loading…</p>}
        {!loading && others.length === 0 && <p className="muted">No free slots from other members right now.</p>}
        {others.map((s) => {
          const options = requestsWith(s.ownerId);
          return (
            <div className="slot" key={s._id}>
              <div>
                <strong>{fmtDateTime(s.startAt)}</strong> → {fmtDateTime(s.endAt).slice(11)}
                <div className="muted">with <strong>{s.ownerId}</strong>{s.skillTitle && <> · <span className="tag">{s.skillTitle}</span></>}{s.note && <> · {s.note}</>}</div>
              </div>
              <div className="actions">
                {options.length > 0 && (
                  <select aria-label="Exchange request" style={{ margin: 0, width: 'auto' }} value={picked[s._id] ?? ''} onChange={(e) => setPicked({ ...picked, [s._id]: e.target.value })}>
                    <option value="">No exchange request</option>
                    {options.map((r) => <option key={r._id} value={r._id}>Request: {r.requestedSkillTitle}</option>)}
                  </select>
                )}
                <button onClick={() => book(s)}>Book</button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>2. My upcoming sessions</h2>
        {!loading && upcoming.length === 0 && <p className="muted">No upcoming sessions.</p>}
        {upcoming.map((b) => {
          const iAmLearner = b.learnerId === me;
          const options = free.filter((s) => s.ownerId === b.providerId && s._id !== b.slotId);
          return (
            <div className="slot" key={b._id}>
              <div>
                <Link href={`/sessions/${b._id}`}><strong>{fmtDateTime(b.startAt)}</strong></Link> · {b.durationMinutes} min
                <div className="muted">
                  {iAmLearner ? <>learning with <strong>{b.providerId}</strong></> : <>teaching <strong>{b.learnerId}</strong></>}
                  {b.skillTitle && <> · <span className="tag">{b.skillTitle}</span></>}
                  {b.rescheduleCount > 0 && <> · rescheduled {b.rescheduleCount}×</>}
                </div>
                {resched?.bookingId === b._id && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <select aria-label="New time slot" style={{ margin: 0, width: 'auto' }} value={resched.slotId} onChange={(e) => setResched({ bookingId: b._id, slotId: e.target.value })}>
                      <option value="">Choose a new time…</option>
                      {options.map((s) => <option key={s._id} value={s._id}>{fmtDateTime(s.startAt)}</option>)}
                    </select>
                    <button disabled={!resched.slotId} onClick={reschedule}>Confirm</button>
                    <button className="secondary" onClick={() => setResched(null)}>Close</button>
                    {options.length === 0 && <span className="muted">No other free slots of this person.</span>}
                  </div>
                )}
              </div>
              <div className="actions">
                {iAmLearner && <button className="secondary" onClick={() => setResched({ bookingId: b._id, slotId: '' })}>Reschedule</button>}
                <button onClick={() => complete(b)}>Mark completed</button>
                <button className="danger" onClick={() => cancel(b)}>Cancel</button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>3. My availability</h2>
        <p className="muted">Add the times when you can teach. Other members book them; a booked slot turns to “reserved” automatically (webhook).</p>
        <form onSubmit={saveSlot} className="slot-form">
          <label>Starts<input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} required /></label>
          <label>Ends<input type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} required /></label>
          <label>Skill (optional)<input value={form.skillTitle} maxLength={100} placeholder="Guitar basics" onChange={(e) => setForm({ ...form, skillTitle: e.target.value })} /></label>
          <label>Note (optional)<input value={form.note} maxLength={300} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          <div>
            <button type="submit">{editing ? 'Save changes' : 'Add time slot'}</button>
            {editing && <button type="button" className="secondary" onClick={() => { setEditing(null); setForm(EMPTY_FORM); }}>Cancel edit</button>}
          </div>
        </form>
        <div style={{ marginTop: 14 }}>
          {!loading && mine.length === 0 && <p className="muted">You have no time slots yet.</p>}
          {mine.map((s) => (
            <div className="slot" key={s._id}>
              <div>
                <strong>{fmtDateTime(s.startAt)}</strong> → {fmtDateTime(s.endAt).slice(11)} <span className={`tag ${s.status}`}>{s.status}</span>
                <div className="muted">{s.skillTitle}{s.note && ` · ${s.note}`}{s.status === 'reserved' && (s.bookingId ? ' · reserved by a booking' : ' · blocked by you')}</div>
              </div>
              <div className="actions">
                {s.status === 'available' && <><button className="secondary" onClick={() => startEdit(s)}>Edit</button><button className="secondary" onClick={() => block(s)}>Mark reserved</button><button className="danger" onClick={() => removeSlot(s)}>Delete</button></>}
                {s.status === 'reserved' && !s.bookingId && <button className="secondary" onClick={() => unblock(s)}>Make available</button>}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
