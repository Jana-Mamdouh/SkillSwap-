'use client';
// Integration with Person 2: after an exchange request is ACCEPTED, either user can open a chat with the other.
// POST /conversations { exchangeRequestId } — the Conversations Service checks with the Exchange Requests Service
// that the request is accepted and that I am part of it. Pressing it again just opens the same chat.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CONVERSATIONS_API, Conversation, authHeaders, readData } from '@/lib/api';

export default function StartConversationButton({ exchangeRequestId, label = '💬 Start conversation' }: { exchangeRequestId: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setBusy(true); setError('');
    try {
      const c = await readData<Conversation>(await fetch(`${CONVERSATIONS_API}/conversations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ exchangeRequestId }),
      }));
      router.push(`/live-chat?c=${c._id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start the conversation'); setBusy(false); }
  }

  return (
    <>
      <button onClick={start} disabled={busy}>{busy ? 'Opening…' : label}</button>
      {error && <span role="alert" className="error"> {error}</span>}
    </>
  );
}
