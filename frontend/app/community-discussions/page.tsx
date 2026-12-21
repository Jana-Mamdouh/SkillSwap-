// Rendering method: ISR — generated on the server and regenerated at most every 60 seconds.
// Only discussions marked PUBLIC are listed (the same for every visitor), so the page can be cached and refreshed periodically.
import Link from 'next/link';
import NewDiscussionForm from '@/components/NewDiscussionForm';
import { CONVERSATIONS_API, ChatMessage, Conversation, MESSAGES_API, MessagePage, getJson } from '@/lib/api';

export const revalidate = 60;

export default async function CommunityDiscussions() {
  const discussions = await getJson<Conversation[]>(`${CONVERSATIONS_API}/conversations/public?limit=20`, [], { next: { revalidate: 60 } });
  // the latest 3 messages of each discussion (public discussions can be read without logging in)
  const previews = await Promise.all(
    discussions.map((d) => getJson<MessagePage>(`${MESSAGES_API}/messages/conversation/${d._id}?limit=3`, { messages: [], hasMore: false }, { next: { revalidate: 60 } })),
  );

  return (
    <main className="container">
      <h1>Public Community Discussions</h1>
      <p>Open conversations where the community shares tips and resources. Anyone can read them; log in and join to take part. Please follow the <Link href="/communication-guidelines">communication guidelines</Link>.</p>

      {discussions.length === 0 && <div className="card"><p>No public discussions yet — start the first one!</p></div>}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))' }}>
        {discussions.map((d, i) => (
          <article className="card" key={d._id}>
            <h3 style={{ marginTop: 0 }}>👥 {d.title}</h3>
            {d.description && <p className="muted">{d.description}</p>}
            <p><span className="tag">{d.participants.length} members</span><span className="tag">by {d.createdBy}</span></p>
            {previews[i].messages.length > 0 ? (
              <div style={{ borderTop: '1px solid #eef0f6', paddingTop: 8 }}>
                {previews[i].messages.map((m: ChatMessage) => (
                  <p key={m._id} style={{ margin: '4px 0', fontSize: 14 }}><strong>{m.senderId}:</strong> {m.deleted ? <em className="muted">message deleted</em> : m.content.length > 140 ? `${m.content.slice(0, 140)}…` : m.content}</p>
                ))}
              </div>
            ) : <p className="muted">No messages yet.</p>}
            <p style={{ marginBottom: 0 }}><Link href={`/live-chat?c=${d._id}`}><button>Open discussion</button></Link></p>
          </article>
        ))}
      </div>

      <div style={{ marginTop: 18 }}><NewDiscussionForm defaultPublic /></div>
      <p className="muted">This page is regenerated at most every 60 seconds (ISR). Generated at {new Date().toLocaleTimeString()}.</p>
    </main>
  );
}
