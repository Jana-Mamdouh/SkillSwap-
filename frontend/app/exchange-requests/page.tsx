'use client';
// Rendering method: CSR — accept / reject / cancel and live updates all happen in the browser.
// Real-time feature: HTTP LONG POLLING.
//   The page opens  GET /requests/updates?since=<last change we know>&timeout=25000.
//   The server HOLDS that request open until one of my requests changes (the other user accepted / rejected, a new
//   request arrived, ...) or 25 s pass. As soon as it answers, the page merges the change and immediately opens the next poll.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import StartConversationButton from '@/components/StartConversationButton';
import { ExchangeRequest, REQUESTS_API, UpdatesResult, authHeaders, getCurrentUserId, readData } from '@/lib/api';

type Notice = { id: number; text: string; bad?: boolean };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newest = (list: ExchangeRequest[]) => list.reduce((m, r) => (r.updatedAt > m ? r.updatedAt : m), new Date(0).toISOString());
const byNewest = (a: ExchangeRequest, b: ExchangeRequest) => (a.createdAt < b.createdAt ? 1 : -1);

export default function ExchangeRequests() {
  const [me, setMe] = useState('');
  const [incoming, setIncoming] = useState<ExchangeRequest[]>([]);
  const [outgoing, setOutgoing] = useState<ExchangeRequest[]>([]);
  const [tab, setTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [busy, setBusy] = useState('');
  const incomingRef = useRef(incoming); incomingRef.current = incoming;
  const outgoingRef = useRef(outgoing); outgoingRef.current = outgoing;
  const noticeId = useRef(0);

  const notify = (text: string, bad = false) => setNotices((n) => [{ id: ++noticeId.current, text, bad }, ...n].slice(0, 5));

  /** Puts changed requests into the right list (idempotent: the same change can arrive twice). */
  function merge(changed: ExchangeRequest[], userId: string) {
    const upsert = (list: ExchangeRequest[], r: ExchangeRequest) => [r, ...list.filter((x) => x._id !== r._id)].sort(byNewest);
    for (const r of changed) {
      if (r.toUserId === userId) {
        const before = incomingRef.current.find((x) => x._id === r._id);
        if (!before) notify(`📩 New request from ${r.fromUserId}: ${r.requestedSkillTitle}`);
        else if (before.status === 'pending' && r.status === 'cancelled') notify(`${r.fromUserId} cancelled the request for ${r.requestedSkillTitle}`, true);
        setIncoming((l) => upsert(l, r));
      }
      if (r.fromUserId === userId) {
        const before = outgoingRef.current.find((x) => x._id === r._id);
        if (before?.status === 'pending' && r.status === 'accepted') notify(`🎉 ${r.toUserId} accepted your request for ${r.requestedSkillTitle}!`);
        if (before?.status === 'pending' && r.status === 'rejected') notify(`${r.toUserId} rejected your request for ${r.requestedSkillTitle}.`, true);
        setOutgoing((l) => upsert(l, r));
      }
    }
  }

  useEffect(() => {
    const userId = getCurrentUserId();
    setMe(userId);
    let stopped = false;
    const abort = new AbortController();

    (async () => {
      // 1) first load of both lists (retry until the service answers)
      let since = '';
      while (!stopped) {
        try {
          const [inc, out] = await Promise.all([
            fetch(`${REQUESTS_API}/requests/incoming`, { headers: authHeaders(), cache: 'no-store' }).then(readData<ExchangeRequest[]>),
            fetch(`${REQUESTS_API}/requests/outgoing`, { headers: authHeaders(), cache: 'no-store' }).then(readData<ExchangeRequest[]>),
          ]);
          setIncoming(inc); setOutgoing(out); setError(''); setLoading(false);
          since = newest([...inc, ...out]);
          break;
        } catch (e) { setError(e instanceof Error ? e.message : 'Could not load requests'); setLoading(false); await sleep(3000); }
      }
      // 2) long-polling loop: ask -> wait (server holds the request) -> merge -> ask again
      while (!stopped) {
        try {
          const res = await fetch(`${REQUESTS_API}/requests/updates?since=${encodeURIComponent(since)}&timeout=25000`, { headers: authHeaders(), cache: 'no-store', signal: abort.signal });
          const data = await readData<UpdatesResult>(res);
          if (stopped) break;
          setLive(true); setError('');
          if (data.changed) { merge(data.requests, userId); since = newest([...data.requests, { updatedAt: since } as ExchangeRequest]); }
        } catch (e) {
          if (stopped || (e instanceof DOMException && e.name === 'AbortError')) break;
          setLive(false); setError(e instanceof Error ? e.message : 'Connection lost');
          await sleep(3000); // back off, then reconnect
        }
      }
    })();

    return () => { stopped = true; abort.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function act(id: string, action: 'accept' | 'reject' | 'cancel') {
    setBusy(id);
    try {
      const updated = await readData<ExchangeRequest>(await fetch(`${REQUESTS_API}/requests/${id}/${action}`, { method: 'PATCH', headers: authHeaders() }));
      merge([updated], me); // show it at once; the long poll will deliver the same change again (harmless)
    } catch (e) { notify(e instanceof Error ? e.message : 'Action failed', true); }
    finally { setBusy(''); }
  }

  const list = (tab === 'incoming' ? incoming : outgoing).filter((r) => !filter || r.status === filter);
  const pendingIn = incoming.filter((r) => r.status === 'pending').length;

  return (
    <main className="container">
      <h1>Exchange Requests</h1>
      <p className="muted">Acting as: <strong>{me}</strong> · <Link href="/my-matches">Find people to exchange with →</Link></p>
      <p className="live"><span className={`dot ${live ? '' : 'off'}`} />{live ? 'Live — answers appear here automatically (HTTP long polling), no refresh needed.' : 'Connecting…'}</p>

      {notices.map((n) => (
        <div key={n.id} className={`notice ${n.bad ? 'bad' : ''}`} role="status">
          <span>{n.text}</span><button className="secondary" onClick={() => setNotices((l) => l.filter((x) => x.id !== n.id))}>×</button>
        </div>
      ))}
      {error && <p role="alert" className="error">{error}</p>}

      <div className="tabs">
        <button className={tab === 'incoming' ? 'active' : ''} onClick={() => setTab('incoming')}>Incoming ({incoming.length}{pendingIn ? `, ${pendingIn} pending` : ''})</button>
        <button className={tab === 'outgoing' ? 'active' : ''} onClick={() => setTab('outgoing')}>Outgoing ({outgoing.length})</button>
        <select style={{ width: 'auto', margin: '4px 0 4px auto' }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Status filter">
          <option value="">All statuses</option><option value="pending">Pending</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
        </select>
      </div>

      {loading && <p>Loading…</p>}
      {!loading && list.length === 0 && <p className="muted">{tab === 'incoming' ? 'No incoming requests.' : 'You have not sent any requests yet.'}</p>}

      {list.map((r) => (
        <article className="card" key={r._id}>
          <div className="row">
            <strong>{tab === 'incoming' ? `From ${r.fromUserId}` : `To ${r.toUserId}`}</strong>
            <span className={`tag ${r.status}`}>{r.status}</span>
            <span className="muted">{new Date(r.createdAt).toLocaleString()}</span>
          </div>
          <p>
            {tab === 'incoming' ? <>Wants to learn <strong>{r.requestedSkillTitle}</strong> from you</> : <>You asked to learn <strong>{r.requestedSkillTitle}</strong></>}
            {r.offeredSkillTitle && <> and offers <strong>{r.offeredSkillTitle}</strong> in return</>}.
          </p>
          {r.message && <p className="muted">“{r.message}”</p>}
          {r.status === 'pending' && tab === 'incoming' && (
            <p>
              <button disabled={busy === r._id} onClick={() => act(r._id, 'accept')}>Accept</button>
              <button disabled={busy === r._id} className="danger" onClick={() => act(r._id, 'reject')}>Reject</button>
            </p>
          )}
          {r.status === 'pending' && tab === 'outgoing' && (
            <p><button disabled={busy === r._id} className="secondary" onClick={() => act(r._id, 'cancel')}>Cancel request</button></p>
          )}
          {/* Person 4: an accepted request opens the chat between the two users */}
          {r.status === 'accepted' && <p><StartConversationButton exchangeRequestId={r._id} /></p>}
        </article>
      ))}
    </main>
  );
}
