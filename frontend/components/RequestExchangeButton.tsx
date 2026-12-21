'use client';
// Sends an exchange request (POST /requests) from the My Matches page.
import Link from 'next/link';
import { useState } from 'react';
import { REQUESTS_API, authHeaders, readData } from '@/lib/api';

type Props = {
  requestedSkillId: string; requestedSkillTitle: string; partnerId: string;
  /** one of MY offered skills that the partner wants (optional) */
  offeredSkill?: { _id: string; title: string };
};

export default function RequestExchangeButton({ requestedSkillId, requestedSkillTitle, partnerId, offeredSkill }: Props) {
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  async function send() {
    setState('sending'); setError('');
    try {
      await readData(await fetch(`${REQUESTS_API}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ requestedSkillId, ...(offeredSkill && { offeredSkillId: offeredSkill._id }), ...(message.trim() && { message: message.trim() }) }),
      }));
      setState('sent');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send the request'); setState('error'); }
  }

  if (state === 'sent') {
    return <p className="tag accepted">✔ Request sent to {partnerId} — <Link href="/exchange-requests">track it live</Link></p>;
  }
  return (
    <div>
      <input className="inline-input" maxLength={500} placeholder="Message (optional)" value={message} onChange={(e) => setMessage(e.target.value)} aria-label={`Message for ${partnerId}`} />
      <button onClick={send} disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : `Request ${requestedSkillTitle}${offeredSkill ? ` for ${offeredSkill.title}` : ''}`}
      </button>
      {state === 'error' && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
