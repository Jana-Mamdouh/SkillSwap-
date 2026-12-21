'use client';
// Buttons of the Session Details page. After an action the server page is rendered again (router.refresh), so the new status shows up.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BOOKINGS_API, authFetch } from '@/lib/api';

export default function SessionActions({ bookingId, learner }: { bookingId: string; learner: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function act(action: 'cancel' | 'complete') {
    setBusy(true); setError('');
    try { await authFetch(`${BOOKINGS_API}/bookings/${bookingId}/${action}`, { method: 'PATCH' }); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy} onClick={() => act('complete')}>Mark completed</button>
      <button disabled={busy} className="danger" onClick={() => act('cancel')}>Cancel session</button>
      {learner && <a href="/book-session"><button className="secondary">Reschedule…</button></a>}
    </div>
  );
}
