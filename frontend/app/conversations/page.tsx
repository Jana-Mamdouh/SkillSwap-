// Rendering method: SSR — rendered on the server on every request, so the user always sees their latest
// conversations, last messages and unread counts. The identity comes from cookies (set by setSession on /dev-login).
import Link from 'next/link';
import NewDiscussionForm from '@/components/NewDiscussionForm';
import StartConversationButton from '@/components/StartConversationButton';
import { CONVERSATIONS_API, Conversation, ExchangeRequest, MESSAGES_API, REQUESTS_API, UnreadCount, conversationName, readData } from '@/lib/api';
import { getServerAuth } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

async function load<T>(url: string, headers: Record<string, string>): Promise<{ data: T | null; error: string }> {
  try { return { data: await readData<T>(await fetch(url, { headers, cache: 'no-store' })), error: '' }; }
  catch (e) { return { data: null, error: e instanceof Error ? e.message : 'unavailable' }; }
}

export default async function MyConversations({ searchParams }: { searchParams: { archived?: string; q?: string } }) {
  const auth = getServerAuth();
  const archived = searchParams.archived === 'true';
  const qs = new URLSearchParams({ archived: String(archived), ...(searchParams.q?.trim() && { q: searchParams.q.trim() }) });

  const [convs, unread, incoming, outgoing] = await Promise.all([
    load<Conversation[]>(`${CONVERSATIONS_API}/conversations?${qs}`, auth.headers),
    load<UnreadCount>(`${MESSAGES_API}/messages/unread-count`, auth.headers),
    load<ExchangeRequest[]>(`${REQUESTS_API}/requests/incoming?status=accepted`, auth.headers),
    load<ExchangeRequest[]>(`${REQUESTS_API}/requests/outgoing?status=accepted`, auth.headers),
  ]);
  const list = convs.data ?? [];
  const counts = unread.data?.byConversation ?? {};

  // Integration with Person 2: accepted exchanges that do not have a chat yet
  const withChat = new Set((archived ? [] : list).map((c) => c.exchangeRequestId).filter(Boolean));
  const accepted = [...(incoming.data ?? []), ...(outgoing.data ?? [])].filter((r) => !withChat.has(r._id));
  // (when looking at the archive we did not load the active chats, so only show this box on the active tab)

  return (
    <main className="container">
      <h1>My Conversations</h1>
      <p className="muted">Acting as: <strong>{auth.userId}</strong> (<Link href="/login">change</Link>) · {unread.data ? <><strong>{unread.data.total}</strong> unread message{unread.data.total === 1 ? '' : 's'}</> : 'unread count unavailable'} · <Link href="/communication-guidelines">Guidelines</Link></p>

      <div className="row">
        <div className="tabs" style={{ margin: 0 }}>
          <Link href="/conversations"><button className={archived ? '' : 'active'}>Active</button></Link>
          <Link href="/conversations?archived=true"><button className={archived ? 'active' : ''}>Archived</button></Link>
        </div>
        <form method="get" action="/conversations" className="row" style={{ marginLeft: 'auto' }}>
          {archived && <input type="hidden" name="archived" value="true" />}
          <input className="inline-input" name="q" defaultValue={searchParams.q ?? ''} placeholder="Search by person, skill or title" />
          <button type="submit" className="secondary">Search</button>
        </form>
      </div>

      {convs.error && <p role="alert" className="error">Could not load your conversations: {convs.error}</p>}

      {!archived && accepted.length > 0 && (
        <section className="card" style={{ background: '#f4fbf6', borderColor: '#b7e5c4' }}>
          <h3 style={{ marginTop: 0 }}>Accepted exchanges — start talking</h3>
          {accepted.map((r) => {
            const other = r.fromUserId === auth.userId ? r.toUserId : r.fromUserId;
            return (
              <div className="pair row" key={r._id}>
                <span style={{ marginRight: 'auto' }}><strong>{other}</strong> · {r.requestedSkillTitle}{r.offeredSkillTitle && ` ⇄ ${r.offeredSkillTitle}`}</span>
                <StartConversationButton exchangeRequestId={r._id} />
              </div>
            );
          })}
        </section>
      )}

      {!convs.error && list.length === 0 && (
        <div className="card"><p>{archived ? 'No archived conversations.' : searchParams.q ? 'No conversation matches your search.' : 'No conversations yet.'}</p>
          {!archived && <p className="muted">A conversation starts after an <Link href="/exchange-requests">exchange request</Link> is accepted. You can also open a group discussion.</p>}</div>
      )}

      {list.map((c) => (
        <Link key={c._id} href={`/live-chat?c=${c._id}`} style={{ color: 'inherit', display: 'block' }}>
          <article className="card">
            <div className="row">
              <strong style={{ fontSize: 17 }}>{c.type === 'group' ? '👥 ' : '💬 '}{conversationName(c, auth.userId)}</strong>
              {!!counts[c._id] && <span className="badge">{counts[c._id]} new</span>}
              {c.isPublic && <span className="tag accepted">Public</span>}
              {c.skillTitle && <span className="tag">{c.skillTitle}</span>}
              <span className="muted" style={{ marginLeft: 'auto' }}>{new Date(c.lastActivityAt).toLocaleString()}</span>
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              {c.lastMessage ? <>{c.lastMessage.senderId === auth.userId ? 'You' : c.lastMessage.senderId}: {c.lastMessage.text || <em>message deleted</em>}</> : 'No messages yet'}
              {c.type === 'group' && <> · {c.participants.length} participant{c.participants.length === 1 ? '' : 's'}</>}
            </p>
          </article>
        </Link>
      ))}

      {!archived && <div style={{ marginTop: 18 }}><NewDiscussionForm /></div>}
      <p className="muted">Rendered on the server at {new Date().toLocaleTimeString()} (SSR — always up to date).</p>
    </main>
  );
}
