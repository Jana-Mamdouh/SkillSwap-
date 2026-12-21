'use client';
// Rendering method: CSR — messages are sent and received live in the browser.
// Real-time feature: WEBSOCKETS (Socket.IO, namespace /chat of the Messages Service).
//   The tab keeps ONE open connection. When someone sends a message the server pushes "message:new" to everybody
//   in that conversation's room, so it appears at once — no refresh, no polling. Read receipts ("Seen"),
//   "is typing…" and deleted messages travel over the same connection.
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  CONVERSATIONS_API, ChatMessage, Conversation, MESSAGES_API, MessagePage, UnreadCount,
  authHeaders, conversationName, getCurrentUserId, readData,
} from '@/lib/api';
import { emitAck, getChatSocket } from '@/lib/chat-socket';

const MAX = 2000;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const api = async <T,>(url: string, init?: RequestInit) =>
  readData<T>(await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(init?.headers ?? {}) } }));

export default function LiveChatPage() {
  return <Suspense fallback={<main className="container"><p>Loading…</p></main>}><LiveChat /></Suspense>;
}

function LiveChat() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get('c') ?? '';

  const [me, setMe] = useState('');
  const [connected, setConnected] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [newPerson, setNewPerson] = useState('');
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [listLoaded, setListLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0); // +1 = open the selected conversation again ("Try again")

  const selectedRef = useRef(selectedId); selectedRef.current = selectedId;
  const convsRef = useRef(conversations); convsRef.current = conversations;
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const typingSent = useRef(0);

  const isParticipant = !!current && current.participants.includes(me);

  // ---------- data loading (REST) ----------
  const loadConversations = useCallback(async () => {
    try { setConversations(await api<Conversation[]>(`${CONVERSATIONS_API}/conversations`)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load conversations'); }
    finally { setListLoaded(true); }
  }, []);
  const loadUnread = useCallback(async () => {
    try { setUnread((await api<UnreadCount>(`${MESSAGES_API}/messages/unread-count`)).byConversation); } catch { /* badge only */ }
  }, []);

  useEffect(() => { setMe(getCurrentUserId()); loadConversations(); loadUnread(); }, [loadConversations, loadUnread]);

  // ---------- the WebSocket connection ----------
  useEffect(() => {
    const s = getChatSocket();
    let unreadTimer: ReturnType<typeof setTimeout> | undefined;

    const onConnect = () => {
      setConnected(true); setError('');
      if (selectedRef.current) s.emit('conversation:join', { conversationId: selectedRef.current }, () => {}); // re-join after a reconnect
    };
    const onDisconnect = () => setConnected(false);
    const onAuthError = (e: { error: string }) => setError(`Chat connection refused: ${e.error}`);

    const onNew = (m: ChatMessage) => {
      if (m.conversationId === selectedRef.current) {
        setMessages((list) => (list.some((x) => x._id === m._id) ? list : [...list, m]));
        if (m.senderId !== getCurrentUserId() && document.visibilityState === 'visible') s.emit('message:read', { conversationId: m.conversationId }, () => {});
      }
      setTyping((t) => { const n = { ...t }; delete n[m.senderId]; return n; });
      setConversations((list) => {
        const c = list.find((x) => x._id === m.conversationId);
        if (!c) return list;
        const updated = { ...c, lastActivityAt: m.createdAt, lastMessage: { messageId: m._id, senderId: m.senderId, text: m.content, at: m.createdAt } };
        return [updated, ...list.filter((x) => x._id !== m.conversationId)];
      });
    };
    const onDeleted = (d: { _id: string; conversationId: string }) =>
      setMessages((list) => list.map((m) => (m._id === d._id ? { ...m, deleted: true, content: '' } : m)));
    const onRead = (r: { conversationId: string; userId: string }) => {
      if (r.conversationId !== selectedRef.current) return;
      setMessages((list) => list.map((m) => (m.recipients.includes(r.userId) && !m.readBy.includes(r.userId) ? { ...m, readBy: [...m.readBy, r.userId] } : m)));
    };
    const onTyping = (t: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (t.conversationId !== selectedRef.current) return;
      setTyping((cur) => { const n = { ...cur }; if (t.isTyping) n[t.userId] = Date.now(); else delete n[t.userId]; return n; });
    };
    const onUnreadChanged = (u: { conversationId: string }) => {
      clearTimeout(unreadTimer);
      unreadTimer = setTimeout(loadUnread, 200);
      if (!convsRef.current.some((c) => c._id === u.conversationId)) loadConversations(); // a chat somebody just started with me
    };

    s.on('connect', onConnect); s.on('disconnect', onDisconnect); s.on('auth:error', onAuthError);
    s.on('message:new', onNew); s.on('message:deleted', onDeleted); s.on('message:read', onRead);
    s.on('typing', onTyping); s.on('unread:changed', onUnreadChanged);
    if (s.connected) onConnect();
    return () => {
      clearTimeout(unreadTimer);
      s.off('connect', onConnect); s.off('disconnect', onDisconnect); s.off('auth:error', onAuthError);
      s.off('message:new', onNew); s.off('message:deleted', onDeleted); s.off('message:read', onRead);
      s.off('typing', onTyping); s.off('unread:changed', onUnreadChanged);
    };
  }, [loadConversations, loadUnread]);

  // forget "is typing" after 4 s without news
  useEffect(() => {
    const t = setInterval(() => setTyping((cur) => {
      const n = Object.fromEntries(Object.entries(cur).filter(([, at]) => Date.now() - at < 4000));
      return Object.keys(n).length === Object.keys(cur).length ? cur : n;
    }), 1000);
    return () => clearInterval(t);
  }, []);

  // ---------- open a conversation ----------
  useEffect(() => {
    setMessages([]); setHasMore(false); setTyping({}); setCurrent(null); setText('');
    if (!selectedId) return;
    const s = getChatSocket();
    let cancelled = false;
    setLoadingMsgs(true);
    (async () => {
      try {
        const [conv, page] = await Promise.all([
          api<Conversation>(`${CONVERSATIONS_API}/conversations/${selectedId}`),
          api<MessagePage>(`${MESSAGES_API}/messages/conversation/${selectedId}?limit=50`),
        ]);
        if (cancelled) return;
        setCurrent(conv); setMessages(page.messages); setHasMore(page.hasMore); setError('');
        stickToBottom.current = true;
        s.emit('conversation:join', { conversationId: selectedId }, (ack: any) => { if (!ack?.ok) setError(ack?.error ?? 'Could not join the live chat'); });
        if (conv.participants.includes(getCurrentUserId())) {
          s.emit('message:read', { conversationId: selectedId }, () => {});
          setUnread((u) => ({ ...u, [selectedId]: 0 }));
        }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not open this conversation'); }
      finally { if (!cancelled) setLoadingMsgs(false); }
    })();
    return () => { cancelled = true; s.emit('conversation:leave', { conversationId: selectedId }); };
  }, [selectedId, attempt]);

  // keep the view at the newest message (unless the user scrolled up to read older ones)
  useEffect(() => { if (stickToBottom.current) bottomRef.current?.scrollIntoView({ block: 'end' }); }, [messages]);

  // ---------- actions ----------
  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const content = text.trim();
    if (!content || !selectedId) return;
    setText(''); stickToBottom.current = true;
    try {
      const { message } = await emitAck<{ message: ChatMessage }>('message:send', { conversationId: selectedId, content });
      setMessages((list) => (list.some((x) => x._id === message._id) ? list : [...list, message]));
      getChatSocket().emit('typing', { conversationId: selectedId, isTyping: false });
      typingSent.current = 0;
    } catch (err) { setText(content); setError(err instanceof Error ? err.message : 'Message not sent'); }
  }

  function onType(value: string) {
    setText(value);
    if (!selectedId || !isParticipant) return;
    if (Date.now() - typingSent.current > 2000) { // tell the others at most every 2 s
      typingSent.current = Date.now();
      getChatSocket().emit('typing', { conversationId: selectedId, isTyping: true });
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this message for everyone?')) return;
    try { await emitAck('message:delete', { messageId: id }); } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete'); }
  }

  async function loadOlder() {
    if (!messages.length) return;
    stickToBottom.current = false;
    try {
      const page = await api<MessagePage>(`${MESSAGES_API}/messages/conversation/${selectedId}?limit=50&before=${encodeURIComponent(messages[0].createdAt)}`);
      setMessages((list) => [...page.messages.filter((m) => !list.some((x) => x._id === m._id)), ...list]);
      setHasMore(page.hasMore);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load older messages'); }
  }

  async function conversationAction(path: string, method: string, body?: unknown, after?: (c: Conversation) => void) {
    try {
      const c = await api<Conversation>(`${CONVERSATIONS_API}/conversations/${selectedId}${path}`, { method, body: body ? JSON.stringify(body) : undefined });
      setCurrent(c); after?.(c); loadConversations(); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
  }
  const archive = () => conversationAction('/archive', 'PATCH', undefined, () => router.push('/live-chat'));
  const join = () => conversationAction('/join', 'POST', undefined, () => getChatSocket().emit('conversation:join', { conversationId: selectedId }, () => {}));
  const addPerson = () => { if (newPerson.trim()) conversationAction('/participants', 'POST', { userId: newPerson.trim() }, () => setNewPerson('')); };
  const removePerson = (u: string) => {
    if (!confirm(u === me ? 'Leave this discussion?' : `Remove ${u}?`)) return;
    conversationAction(`/participants/${encodeURIComponent(u)}`, 'DELETE', undefined, () => { if (u === me) router.push('/live-chat'); });
  };

  // ---------- view ----------
  const typingNames = Object.keys(typing).filter((u) => u !== me);
  const lastMine = [...messages].reverse().find((m) => m.senderId === me && !m.deleted);
  const seenByAll = lastMine && lastMine.recipients.length > 0 && lastMine.recipients.every((r) => lastMine.readBy.includes(r));
  const seenBySome = lastMine && lastMine.recipients.some((r) => lastMine.readBy.includes(r));

  return (
    <main className="container" style={{ maxWidth: 1200 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>Live Chat</h1>
        <p className="live" style={{ margin: 0 }}><span className={`dot ${connected ? '' : 'off'}`} />{connected ? 'Connected (WebSocket) — messages arrive instantly' : 'Connecting…'} · Acting as <strong>{me}</strong></p>
      </div>
      {error && <p role="alert" className="error">{error} <button className="secondary" style={{ padding: '2px 8px' }} onClick={() => setError('')}>×</button></p>}

      <div className="chat" style={{ marginTop: 12 }}>
        <aside className="chat-list" aria-label="Conversations">
          <div className="chat-list-head"><strong>Conversations</strong><Link href="/conversations" className="muted">All / archived</Link></div>
          <div className="chat-list-items">
            {!listLoaded && <p className="muted" style={{ padding: 14 }}>Loading…</p>}
            {listLoaded && conversations.length === 0 && <p className="muted" style={{ padding: 14 }}>No conversations yet. Accept an <Link href="/exchange-requests">exchange request</Link> and press “Start conversation”, or join a <Link href="/community-discussions">community discussion</Link>.</p>}
            {conversations.map((c) => (
              <button key={c._id} className={`conv-item ${c._id === selectedId ? 'active' : ''}`} onClick={() => router.push(`/live-chat?c=${c._id}`)}>
                <div className="top">
                  <span className="name">{c.type === 'group' ? '👥 ' : ''}{conversationName(c, me)}</span>
                  {!!unread[c._id] && c._id !== selectedId && <span className="badge">{unread[c._id]}</span>}
                </div>
                <div className="preview">{c.lastMessage ? `${c.lastMessage.senderId === me ? 'You' : c.lastMessage.senderId}: ${c.lastMessage.text || 'message deleted'}` : c.skillTitle || c.description || 'No messages yet'}</div>
              </button>
            ))}
          </div>
        </aside>

        <section className="chat-main">
          {!selectedId && <div className="empty-chat"><p>Select a conversation to start chatting.</p><p className="muted">Please follow the <Link href="/communication-guidelines">communication guidelines</Link>.</p></div>}
          {selectedId && loadingMsgs && !current && <div className="empty-chat">Loading…</div>}
          {selectedId && !loadingMsgs && !current && error && (
            <div className="empty-chat"><p>This conversation could not be opened.</p><button onClick={() => { setError(''); setAttempt((n) => n + 1); if (!conversations.length) loadConversations(); }}>Try again</button></div>
          )}
          {current && (
            <>
              <div className="chat-head">
                <h2>{current.type === 'group' ? '👥 ' : ''}{conversationName(current, me)}</h2>
                {current.skillTitle && <span className="tag">{current.skillTitle}</span>}
                {current.isPublic && <span className="tag accepted">Public</span>}
                {isParticipant && <button className="secondary" onClick={archive}>Archive</button>}
              </div>
              {current.type === 'group' && (
                <div className="participants">
                  <span className="muted">Participants:</span>
                  {current.participants.map((p) => (
                    <span key={p} className="tag">
                      {p}{p === current.createdBy && ' ★'}
                      {isParticipant && p !== current.createdBy && (current.createdBy === me || p === me) && <button title={p === me ? 'Leave' : `Remove ${p}`} onClick={() => removePerson(p)}>×</button>}
                    </span>
                  ))}
                  {current.createdBy === me && (
                    <span className="row">
                      <input className="inline-input" style={{ minWidth: 120 }} placeholder="user id" value={newPerson} onChange={(e) => setNewPerson(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPerson()} aria-label="User id to add" />
                      <button style={{ padding: '6px 10px' }} onClick={addPerson}>Add</button>
                    </span>
                  )}
                </div>
              )}

              <div className="chat-messages" onScroll={(e) => { const el = e.currentTarget; stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
                {hasMore && <button className="secondary" style={{ alignSelf: 'center' }} onClick={loadOlder}>Load older messages</button>}
                {messages.length === 0 && !loadingMsgs && <div className="empty-chat">No messages yet — say hello 👋</div>}
                {messages.map((m) => {
                  const mine = m.senderId === me;
                  return (
                    <div key={m._id} className={`msg ${mine ? 'mine' : ''} ${m.deleted ? 'deleted' : ''}`}>
                      {!mine && current.type === 'group' && <div className="sender">{m.senderId}</div>}
                      {m.deleted ? '🚫 This message was deleted' : m.content}
                      <div className="meta">
                        <span>{time(m.createdAt)}</span>
                        {mine && m._id === lastMine?._id && <span>{seenByAll ? '✓✓ Seen' : seenBySome ? '✓✓ Seen by some' : '✓ Sent'}</span>}
                        {mine && !m.deleted && <button className="del" title="Delete message" onClick={() => remove(m._id)}>🗑</button>}
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              <div className="typing" aria-live="polite">{typingNames.length > 0 && `${typingNames.join(', ')} ${typingNames.length > 1 ? 'are' : 'is'} typing…`}</div>

              {isParticipant ? (
                <form className="chat-input" onSubmit={send}>
                  <textarea rows={2} maxLength={MAX} value={text} placeholder="Write a message… (Enter = send, Shift+Enter = new line)" aria-label="Message"
                    onChange={(e) => onType(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <div style={{ textAlign: 'right' }}>
                    <div className="muted" style={{ fontSize: 11 }}>{text.length}/{MAX}</div>
                    <button type="submit" disabled={!text.trim() || !connected}>Send</button>
                  </div>
                </form>
              ) : (
                <div className="chat-input" style={{ justifyContent: 'center' }}>
                  {current.isPublic ? <button onClick={join}>Join this discussion to write</button> : <span className="muted">You are no longer a participant.</span>}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
