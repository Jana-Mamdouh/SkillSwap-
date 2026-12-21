export const GATEWAY_URL = (process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8080').replace(/\/+$/, '');
export const AUTH_API = GATEWAY_URL + '/api';
export const DEV_LOGIN_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true';
// Base URLs. When the team's API Gateway is ready, point these env vars to the gateway routes.
export const SKILLS_API = process.env.NEXT_PUBLIC_SKILLS_API_URL || (GATEWAY_URL + '/api');
export const CATEGORIES_API = process.env.NEXT_PUBLIC_CATEGORIES_API_URL || (GATEWAY_URL + '/api');
// Person 6's Reviews Service (integration). Optional: the page degrades gracefully when it is not set / down.
export const REVIEWS_API = process.env.NEXT_PUBLIC_REVIEWS_API_URL || (GATEWAY_URL + '/api');

export type Skill = {
  _id: string; title: string; description: string; categoryId: string; ownerId: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced'; type: 'offered' | 'wanted'; createdAt: string;
};
export type Category = { _id: string; name: string; description: string };

/** Backend replies with { success, data }. This returns `data` (and also accepts a bare payload). */
export async function readData<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let msg = `Request failed (${response.status})`;
    try { const b = await response.json(); msg = Array.isArray(b.message) ? b.message.join(', ') : b.message || msg; } catch {}
    throw new Error(msg);
  }
  const body = await response.json();
  return (body && typeof body === 'object' && 'data' in body ? body.data : body) as T;
}

/** Server-side / public GET helper. Returns fallback instead of throwing (so a down service never crashes a page). */
export async function getJson<T>(url: string, fallback: T, init?: RequestInit & { next?: { revalidate?: number } }): Promise<T> {
  try { return await readData<T>(await fetch(url, init)); } catch { return fallback; }
}

// ---- Client-side identity (replace with the team's Auth Service token when it is ready) ----
function decodeJwtSub(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.sub ?? null;
  } catch { return null; }
}
export function getCurrentUserId(): string {
  if (typeof window === 'undefined') return 'local-demo-user';
  const token = localStorage.getItem('token');
  return (token && decodeJwtSub(token)) || (DEV_LOGIN_ENABLED ? localStorage.getItem('userId') || 'local-demo-user' : '');
}
export function authHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('token');
  // With a real token the backend reads `sub` from it. Otherwise (DEV_BYPASS_AUTH=true) send x-user-id.
  return token ? { Authorization: `Bearer ${token}` } : DEV_LOGIN_ENABLED ? { 'x-user-id': getCurrentUserId() } : {};
}

// =====================================================================================
// Person 2 — Skill Matching & Exchange Requests
// =====================================================================================
export const MATCHING_API = process.env.NEXT_PUBLIC_MATCHING_API_URL || (GATEWAY_URL + '/api');
export const REQUESTS_API = process.env.NEXT_PUBLIC_REQUESTS_API_URL || (GATEWAY_URL + '/api');

export type SkillRef = { _id: string; title: string; level: 'Beginner' | 'Intermediate' | 'Advanced'; categoryId: string };
export type PairMatch = { wantedSkill: SkillRef; offeredSkill: SkillRef; score: number; reason: 'same_skill' | 'similar_skill' | 'same_category' };
export type UserMatch = { partnerId: string; score: number; isMutual: boolean; theyOffer: PairMatch[]; iOffer: PairMatch[] };
export type MatchesResult = { matches: UserMatch[]; total: number; stale: boolean; computedAt: string | null };
export type RecommendedSkill = { title: string; categoryId: string; offeredBy: number; wantedBy: number };
export type Recommendations = { readyToExchange: RecommendedSkill[]; needTeachers: RecommendedSkill[] };

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type ExchangeRequest = {
  _id: string; fromUserId: string; toUserId: string;
  requestedSkillId: string; requestedSkillTitle: string; offeredSkillId?: string; offeredSkillTitle?: string;
  message: string; status: RequestStatus; respondedAt?: string; createdAt: string; updatedAt: string;
};
/** Answer of GET /requests/updates (HTTP long polling) */
export type UpdatesResult = { changed: boolean; requests: ExchangeRequest[]; serverTime: string };

export const REASON_TEXT: Record<PairMatch['reason'], string> = {
  same_skill: 'Same skill', similar_skill: 'Similar skill', same_category: 'Same category',
};

// ---- Session: the Auth Service (team task) gives a JWT; call setSession(token) after login. ----
// The token / user id is stored in localStorage (client pages) AND in cookies (so SSR pages can read it on the server).
const COOKIE_AGE = 60 * 60 * 8;
function writeCookie(name: string, value: string | null) {
  document.cookie = value === null
    ? `${name}=; path=/; max-age=0; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
    : `${name}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_AGE}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
}
/** Real mode: setSession({ token }). Local dev (DEV_BYPASS_AUTH=true): setSession({ userId: 'alice' }). */
export function setSession({ token, userId }: { token?: string; userId?: string }) {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('token'); localStorage.removeItem('userId');
  if (token) localStorage.setItem('token', token);
  if (userId && DEV_LOGIN_ENABLED) localStorage.setItem('userId', userId);
  writeCookie('token', token ?? null);
  writeCookie('userId', DEV_LOGIN_ENABLED ? userId ?? null : null);
}
export function clearSession() { setSession({}); }

// =====================================================================================
// Person 5 — Learning Goals & Progress Tracking
// =====================================================================================
export const GOALS_API = process.env.NEXT_PUBLIC_GOALS_API_URL || (GATEWAY_URL + '/api');
export const PROGRESS_API = process.env.NEXT_PUBLIC_PROGRESS_API_URL || (GATEWAY_URL + '/api');

export type GoalStatus = 'active' | 'completed' | 'paused';
export type Milestone = { _id: string; title: string; order: number };
export type LearningGoal = {
  _id: string; ownerId: string; title: string; description: string; skillTitle: string; skillId?: string; categoryId?: string;
  targetDate?: string; status: GoalStatus; milestones: Milestone[]; createdAt: string; updatedAt: string;
};
export type GoalProgress = {
  goalId: string; goalTitle?: string; skillTitle?: string; percentage: number; completedMilestoneIds: string[]; totalMilestones: number;
  completedSessions: number; totalMinutes: number; lastActivityAt?: string; completedAt?: string;
};
export type ProgressEntry = {
  _id: string; goalId: string; type: 'note' | 'percentage' | 'milestone' | 'session'; note: string; percentage: number;
  milestoneId?: string; milestoneTitle?: string; bookingId?: string; minutes?: number; createdAt: string;
};
export type LearningStats = {
  goalsTracked: number; goalsCompleted: number; averagePercentage: number; milestonesCompleted: number; sessionsCompleted: number;
  totalMinutes: number; lastActivityAt: string | null; last7Days: { date: string; count: number }[];
};
export type PopularGoal = { skillTitle: string; categoryId?: string; learners: number; activeGoals: number; completedGoals: number };
/** One message of the Server-Sent Events stream (event name "progress") */
export type ProgressEvent = { type: string; goalId: string; progress: GoalProgress | null; stats: LearningStats; at: string };
export type SyncResult = { recorded: number; skipped: number; unmatched: number; checked: number };

export const EMPTY_PROGRESS = (goalId: string): GoalProgress => ({ goalId, percentage: 0, completedMilestoneIds: [], totalMilestones: 0, completedSessions: 0, totalMinutes: 0 });

/** Authenticated request to one of the team's services; returns `data` or throws an Error with the server's message. */
export async function authFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) };
  return readData<T>(await fetch(url, { cache: 'no-store', ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } }));
}

/** EventSource cannot send headers, so the identity goes in the query string (the Progress Service accepts both). */
export function streamUrl(): string {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return `${PROGRESS_API}/progress/stream?${token ? `access_token=${encodeURIComponent(token)}` : `userId=${encodeURIComponent(getCurrentUserId())}`}`;
}

/** yyyy-mm-dd (the same on the server and in the browser, so there is no hydration mismatch) */
export const fmtDate = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 10) : '—');
/** whole days until `iso` (negative = overdue) */
export const daysLeft = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

// =====================================================================================
// Person 3 — Session Booking & Availability
// =====================================================================================
export const BOOKINGS_API = process.env.NEXT_PUBLIC_BOOKINGS_API_URL || (GATEWAY_URL + '/api');
export const AVAILABILITY_API = process.env.NEXT_PUBLIC_AVAILABILITY_API_URL || (GATEWAY_URL + '/api');

export type SlotStatus = 'available' | 'reserved';
export type TimeSlot = { _id: string; ownerId: string; startAt: string; endAt: string; skillTitle?: string; note?: string; status: SlotStatus; bookingId?: string };
export type BookingStatus = 'scheduled' | 'completed' | 'cancelled';
export type Booking = {
  _id: string; learnerId: string; providerId: string; slotId: string; startAt: string; endAt: string; durationMinutes: number;
  skillTitle?: string; skillId?: string; exchangeRequestId?: string; notes: string; status: BookingStatus; rescheduleCount: number;
  cancelledBy?: string; cancelledAt?: string; completedAt?: string; createdAt: string;
};
export type SlotCheck = { slotId: string; available: boolean; status: SlotStatus; startAt: string; endAt: string; ownerId: string };

/** "2030-01-10 15:00 UTC" (the same on the server and in the browser, so there is no hydration mismatch) */
export const fmtDateTime = (iso?: string) => (iso ? `${new Date(iso).toISOString().replace('T', ' ').slice(0, 16)} UTC` : '—');
/** value of <input type="datetime-local"> (browser local time) -> ISO string */
export const localInputToIso = (v: string) => new Date(v).toISOString();
/** ISO -> value for <input type="datetime-local"> */
export const isoToLocalInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export const REPUTATION_API = process.env.NEXT_PUBLIC_REPUTATION_API_URL || (GATEWAY_URL + '/api');

// =====================================================================================
// Person 4 — Communication & Live Chat
// =====================================================================================
export const CONVERSATIONS_API = process.env.NEXT_PUBLIC_CONVERSATIONS_API_URL || (GATEWAY_URL + '/api');
export const MESSAGES_API = process.env.NEXT_PUBLIC_MESSAGES_API_URL || (GATEWAY_URL + '/api');
/** Socket.IO server of the live chat: the Messages Service itself, or the API Gateway (it forwards /socket.io). */
export const CHAT_SOCKET_URL = process.env.NEXT_PUBLIC_CHAT_SOCKET_URL || GATEWAY_URL;

export type Conversation = {
  _id: string; type: 'direct' | 'group'; title?: string; description: string; isPublic: boolean;
  participants: string[]; createdBy: string; exchangeRequestId?: string; skillTitle?: string; archivedBy: string[];
  lastMessage?: { messageId: string; senderId: string; text: string; at: string }; lastActivityAt: string; createdAt: string;
};
export type ChatMessage = {
  _id: string; conversationId: string; senderId: string; content: string;
  readBy: string[]; recipients: string[]; deleted: boolean; createdAt: string;
};
export type MessagePage = { messages: ChatMessage[]; hasMore: boolean };
export type UnreadCount = { total: number; byConversation: Record<string, number> };

/** Name shown for a conversation: the group title, or "the other person" of a direct chat. */
export function conversationName(c: Conversation, me: string) {
  if (c.type === 'group') return c.title || 'Discussion';
  return c.participants.filter((p) => p !== me).join(', ') || 'Conversation';
}

export function sessionLabel(): string {
  if(typeof window==='undefined') return '';
  try { const token=localStorage.getItem('token'); if(token){ const p=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); if(p.exp*1000<=Date.now()){clearSession();return '';} return p.name||p.sub||''; } } catch { clearSession(); }
  return DEV_LOGIN_ENABLED ? getCurrentUserId() : '';
}
