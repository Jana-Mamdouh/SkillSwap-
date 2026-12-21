'use client';
// Unread messages counter in the menu. Loaded once, then refreshed only when the chat server says
// something changed (WebSocket event "unread:changed") — no polling.
import { useEffect, useState } from 'react';
import { MESSAGES_API, UnreadCount, authHeaders, readData } from '@/lib/api';
import { getChatSocket } from '@/lib/chat-socket';

export default function UnreadBadge() {
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => fetch(`${MESSAGES_API}/messages/unread-count`, { headers: authHeaders(), cache: 'no-store' }).then(readData<UnreadCount>).then((u) => setTotal(u.total)).catch(() => {});
    const later = () => { clearTimeout(timer); timer = setTimeout(load, 250); }; // several events at once -> one request
    load();
    const s = getChatSocket();
    s.on('unread:changed', later);
    s.on('connect', later);
    return () => { clearTimeout(timer); s.off('unread:changed', later); s.off('connect', later); };
  }, []);
  if (!total) return null;
  return <span className="badge" aria-label={`${total} unread messages`}>{total > 99 ? '99+' : total}</span>;
}
