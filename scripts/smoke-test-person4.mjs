// End-to-end test of Person 4's services against RUNNING services (Node 18+).
// Needs: Skills (3001), Exchange Requests (3004), Conversations (3011), Messages (3012), MongoDB.
// Optional: API Gateway (8080) — its checks are skipped if it is not running.
// Uses socket.io-client from messages-service/node_modules (run `npm install` there first).
//
//   DEV mode  (DEV_BYPASS_AUTH=true):   node scripts/smoke-test-person4.mjs
//   JWT mode  (DEV_BYPASS_AUTH=false):  JWT_SECRET=<same secret as the services> node scripts/smoke-test-person4.mjs
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(fileURLToPath(new URL('../messages-service/package.json', import.meta.url)));
const { io } = require('socket.io-client');

const SKILLS = process.env.SKILLS_URL || 'http://localhost:3001';
const REQUESTS = process.env.REQUESTS_URL || 'http://localhost:3004';
const CONV = process.env.CONVERSATIONS_URL || 'http://localhost:3011';
const MSG = process.env.MESSAGES_URL || 'http://localhost:3012';
const GATEWAY = process.env.GATEWAY_URL || 'http://localhost:8080';
const JWT_SECRET = process.env.JWT_SECRET;
const run = Date.now().toString().slice(-8);
let failed = 0;
let passed = 0;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${head}.${createHmac('sha256', JWT_SECRET).update(head).digest('base64url')}`;
}
const as = (user) => ({ 'Content-Type': 'application/json', ...(user ? (JWT_SECRET ? { Authorization: `Bearer ${token(user)}` } : { 'x-user-id': user }) : {}) });
async function call(method, url, user, body) {
  const r = await fetch(url, { method, headers: as(user), body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, data: json?.data, json };
}
function check(name, ok, extra = '') { console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); ok ? passed++ : failed++; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(user, url = MSG) {
  const s = io(`${url}/chat`, { auth: JWT_SECRET ? { token: token(user) } : { userId: user }, transports: ['websocket'], reconnection: false, forceNew: true });
  s.events = [];
  s.onAny((event, payload) => s.events.push({ event, payload, at: Date.now() }));
  return new Promise((resolve, reject) => { s.on('connect', () => resolve(s)); s.on('connect_error', reject); setTimeout(() => reject(new Error('socket timeout')), 8000); });
}
const ack = (s, event, payload) => new Promise((resolve) => s.timeout(8000).emit(event, payload, (err, res) => resolve(err ? { ok: false, error: 'timeout' } : res)));
async function waitEvent(s, event, pred = () => true, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const e = s.events.find((x) => x.event === event && pred(x.payload)); if (e) return e; await sleep(20); }
  return null;
}

const [alice, bob, carol, dave] = ['alice', 'bob', 'carol', 'dave'].map((n) => `${n}-p4-${run}`);
const cat = 'a'.repeat(24);
const createdSkills = [];
const sockets = [];

console.log(`Mode: ${JWT_SECRET ? 'JWT (real tokens)' : 'DEV (x-user-id header)'} — run ${run}\n`);
try {
  // ---------- setup through Person 1 + Person 2 ----------
  const bobSkill = (await call('POST', `${SKILLS}/skills`, bob, { title: `Guitar${run}`, description: 'guitar lessons', categoryId: cat, level: 'Advanced', type: 'offered' })).data;
  const aliceSkill = (await call('POST', `${SKILLS}/skills`, alice, { title: `Spanish${run}`, description: 'spanish lessons', categoryId: cat, level: 'Advanced', type: 'offered' })).data;
  [bobSkill, aliceSkill].forEach((s, i) => s && createdSkills.push([[bob, alice][i], s._id]));
  check('test skills created in the Skills Service (Person 1)', !!bobSkill?._id && !!aliceSkill?._id);
  let r = await call('POST', `${REQUESTS}/requests`, alice, { requestedSkillId: bobSkill._id, offeredSkillId: aliceSkill._id, message: 'Guitar for Spanish?' });
  const reqId = r.data?._id;
  check('alice sends an exchange request to bob (Person 2)', r.status === 201, JSON.stringify(r.json));

  // ---------- Conversations Service + integration ----------
  r = await call('POST', `${CONV}/conversations`, alice, { exchangeRequestId: reqId });
  check('cannot start a conversation while the request is pending -> 400', r.status === 400, `${r.status} ${JSON.stringify(r.json)}`);
  await call('PATCH', `${REQUESTS}/requests/${reqId}/accept`, bob);
  r = await call('POST', `${CONV}/conversations`, carol, { exchangeRequestId: reqId });
  check('an outsider cannot start the chat of somebody else\'s request -> 403', r.status === 403, `${r.status}`);
  r = await call('POST', `${CONV}/conversations`, alice, { exchangeRequestId: reqId });
  const convId = r.data?._id;
  check('after ACCEPT alice starts the conversation -> 201 direct, 2 participants', r.status === 201 && r.data.type === 'direct' && r.data.participants.length === 2 && r.data.participants.includes(bob), `${r.status} ${JSON.stringify(r.json)}`);
  check('conversation keeps the skills of the exchange', r.data?.skillTitle === `Guitar${run} ⇄ Spanish${run}`, r.data?.skillTitle);
  r = await call('POST', `${CONV}/conversations`, bob, { exchangeRequestId: reqId });
  check('bob presses "start" too -> 200, the SAME conversation (one chat per request)', r.status === 200 && r.data._id === convId, `${r.status}`);
  r = await call('GET', `${CONV}/conversations/by-request/${reqId}`, bob);
  check('GET /conversations/by-request/:id finds it', r.data?._id === convId);
  r = await call('GET', `${CONV}/conversations/${convId}`, carol);
  check('details: outsider -> 403', r.status === 403);
  r = await call('GET', `${CONV}/conversations/${convId}`, null);
  check('details of a private chat without login -> 401', r.status === 401 || r.status === 403, `${r.status}`);
  r = await call('POST', `${CONV}/conversations`, alice, { exchangeRequestId: 'nope' });
  check('validation: bad id and no title -> 400 with error shape', r.status === 400 && r.json?.success === false && !!r.json?.message, JSON.stringify(r.json));
  r = await call('POST', `${CONV}/conversations/${convId}/participants`, alice, { userId: carol });
  check('a direct chat cannot get more participants -> 400', r.status === 400);

  // ---------- WebSocket live chat ----------
  const sa = await connect(alice); const sb = await connect(bob); const sc = await connect(carol);
  sockets.push(sa, sb, sc);
  check('3 WebSocket clients connected to /chat', sa.connected && sb.connected && sc.connected);
  let a = await ack(sa, 'conversation:join', { conversationId: convId });
  const b = await ack(sb, 'conversation:join', { conversationId: convId });
  check('alice and bob join the conversation room', a.ok && b.ok, JSON.stringify([a, b]));
  a = await ack(sc, 'conversation:join', { conversationId: convId });
  check('carol (not a participant) cannot join -> ack ok:false 403', a.ok === false && a.status === 403, JSON.stringify(a));

  sa.emit('typing', { conversationId: convId, isTyping: true });
  check('bob sees "alice is typing…"', !!(await waitEvent(sb, 'typing', (p) => p.userId === alice && p.isTyping)));

  const sentAt = Date.now();
  a = await ack(sa, 'message:send', { conversationId: convId, content: '  Hola Bob! When can we start?  ' });
  check('alice sends over the WebSocket -> ack with the saved message (trimmed)', a.ok && a.message?.content === 'Hola Bob! When can we start?', JSON.stringify(a));
  const msg1 = a.message;
  const got = await waitEvent(sb, 'message:new', (p) => p._id === msg1?._id);
  check(`bob receives it instantly WITHOUT asking (${got ? got.at - sentAt : '?'} ms)`, !!got && got.at - sentAt < 1500);
  check('carol (outsider) did NOT receive it', !sc.events.some((e) => e.event === 'message:new'));
  check('bob gets "unread:changed" in his private room (menu badge)', !!(await waitEvent(sb, 'unread:changed', (p) => p.conversationId === convId)));

  r = await call('GET', `${MSG}/messages/unread-count`, bob);
  check('bob: unread count = 1 for that conversation', r.data?.byConversation?.[convId] === 1 && r.data.total >= 1, JSON.stringify(r.data));
  r = await call('GET', `${MSG}/messages/unread-count`, alice);
  check('alice: her own message is not unread for her', !r.data?.byConversation?.[convId], JSON.stringify(r.data));

  a = await ack(sb, 'message:read', { conversationId: convId });
  check('bob opens the chat -> message:read marks 1 message', a.ok && a.updated === 1, JSON.stringify(a));
  check('alice receives the read receipt ("Seen")', !!(await waitEvent(sa, 'message:read', (p) => p.userId === bob)));
  r = await call('GET', `${MSG}/messages/unread-count`, bob);
  check('bob: unread count back to 0', !r.data?.byConversation?.[convId], JSON.stringify(r.data));

  r = await call('POST', `${MSG}/messages`, bob, { conversationId: convId, content: 'Tomorrow at 6pm works for me 🎸' });
  const msg2 = r.data;
  check('bob sends through REST -> 201', r.status === 201 && !!msg2?._id, JSON.stringify(r.json));
  check('...and alice still receives it live over the WebSocket', !!(await waitEvent(sa, 'message:new', (p) => p._id === msg2?._id)));
  r = await call('PATCH', `${MSG}/messages/${msg2._id}/read`, alice);
  check('PATCH /messages/:id/read marks one message', r.status === 200 && r.data.readBy.includes(alice));

  a = await ack(sa, 'message:send', { conversationId: convId, content: '   ' });
  check('empty message refused -> ack 400', a.ok === false && a.status === 400, JSON.stringify(a));
  r = await call('POST', `${MSG}/messages`, alice, { conversationId: convId, content: 'x'.repeat(2001) });
  check('message longer than 2000 chars -> 400', r.status === 400);
  r = await call('POST', `${MSG}/messages`, carol, { conversationId: convId, content: 'let me in' });
  check('outsider cannot write into the chat -> 403', r.status === 403, `${r.status}`);
  r = await call('GET', `${MSG}/messages/conversation/${convId}`, carol);
  check('outsider cannot read the history -> 403', r.status === 403, `${r.status}`);

  r = await call('DELETE', `${MSG}/messages/${msg2._id}`, alice);
  check('alice cannot delete bob\'s message -> 403', r.status === 403);
  a = await ack(sb, 'message:delete', { messageId: msg2._id });
  check('bob deletes his message', a.ok && a.message.deleted === true && a.message.content === '');
  check('alice receives "message:deleted" live', !!(await waitEvent(sa, 'message:deleted', (p) => p._id === msg2._id)));

  r = await call('GET', `${MSG}/messages/conversation/${convId}`, alice);
  check('history: 2 messages, oldest first, deleted one has no text', r.data?.messages.length === 2 && r.data.messages[0]._id === msg1._id && r.data.messages[1].deleted && r.data.messages[1].content === '', JSON.stringify(r.data)?.slice(0, 200));
  r = await call('GET', `${MSG}/messages/conversation/${convId}?limit=1`, alice);
  check('history pagination: limit=1 -> newest + hasMore', r.data?.messages.length === 1 && r.data.messages[0]._id === msg2._id && r.data.hasMore === true);
  r = await call('GET', `${MSG}/messages/conversation/${convId}?limit=1&before=${encodeURIComponent(r.data.messages[0].createdAt)}`, alice);
  check('history pagination: ?before= loads the older one', r.data?.messages[0]?._id === msg1._id && r.data.hasMore === false);

  await sleep(400); // the "last message" update is asynchronous
  r = await call('GET', `${CONV}/conversations`, alice);
  const inList = r.data?.find((c) => c._id === convId);
  check('My Conversations: chat listed with last message preview (Messages -> Conversations)', inList?.lastMessage?.messageId === msg2._id, JSON.stringify(inList?.lastMessage));
  r = await call('POST', `${CONV}/conversations/${convId}/activity`, alice, { messageId: 'x', senderId: 'x', text: 'fake', at: new Date().toISOString() });
  check('internal "activity" route refuses calls without the internal key -> 401', r.status === 401);

  // archive is per user
  await call('PATCH', `${CONV}/conversations/${convId}/archive`, alice);
  const activeA = (await call('GET', `${CONV}/conversations`, alice)).data ?? [];
  const archivedA = (await call('GET', `${CONV}/conversations?archived=true`, alice)).data ?? [];
  const activeB = (await call('GET', `${CONV}/conversations`, bob)).data ?? [];
  check('archive: hidden for alice, in her archive, still active for bob', !activeA.some((c) => c._id === convId) && archivedA.some((c) => c._id === convId) && activeB.some((c) => c._id === convId));
  await call('PATCH', `${CONV}/conversations/${convId}/unarchive`, alice);
  check('unarchive brings it back', ((await call('GET', `${CONV}/conversations`, alice)).data ?? []).some((c) => c._id === convId));

  // ---------- group / public discussions + participants ----------
  r = await call('POST', `${CONV}/conversations`, alice, { title: `Language learners ${run}`, description: 'tips', participantIds: [bob], isPublic: true });
  const gId = r.data?._id;
  check('alice creates a public group discussion with bob', r.status === 201 && r.data.type === 'group' && r.data.isPublic && r.data.participants.length === 2, JSON.stringify(r.json));
  r = await call('GET', `${CONV}/conversations/public`, null);
  check('public list (no login) contains it', r.status === 200 && r.data.some((c) => c._id === gId));
  r = await call('POST', `${MSG}/messages`, carol, { conversationId: gId, content: 'hi all' });
  check('carol must join before writing -> 403', r.status === 403);
  r = await call('POST', `${CONV}/conversations/${gId}/join`, carol);
  check('carol joins the public discussion', r.status === 201 && r.data.participants.includes(carol), `${r.status}`);
  r = await call('POST', `${MSG}/messages`, carol, { conversationId: gId, content: 'Hi all, I am learning Spanish too!' });
  check('...then she can write', r.status === 201, `${r.status} ${JSON.stringify(r.json)}`);
  r = await call('GET', `${MSG}/messages/conversation/${gId}`, null);
  check('anyone can READ a public discussion (used by the ISR page)', r.status === 200 && r.data.messages.length === 1);
  r = await call('POST', `${CONV}/conversations/${gId}/participants`, bob, { userId: dave });
  check('only the creator adds participants (bob -> 403)', r.status === 403);
  r = await call('POST', `${CONV}/conversations/${gId}/participants`, alice, { userId: dave });
  check('creator adds dave', r.status === 201 && r.data.participants.includes(dave));
  r = await call('DELETE', `${CONV}/conversations/${gId}/participants/${dave}`, alice);
  check('creator removes dave', r.status === 200 && !r.data.participants.includes(dave));
  r = await call('DELETE', `${CONV}/conversations/${gId}/participants/${carol}`, carol);
  check('carol leaves by herself', r.status === 200 && !r.data.participants.includes(carol));
  r = await call('DELETE', `${CONV}/conversations/${gId}/participants/${alice}`, bob);
  check('nobody can remove the creator', r.status === 403 || r.status === 400);
  r = await call('POST', `${CONV}/conversations`, alice, { title: `Private ${run}` });
  const privId = r.data?._id;
  r = await call('POST', `${CONV}/conversations/${privId}/join`, carol);
  check('private groups cannot be joined -> 403', r.status === 403);

  // ---------- API Gateway (optional) ----------
  const gw = await fetch(`${GATEWAY}/health`).then((x) => x.ok).catch(() => false);
  if (!gw) console.log('\n(API Gateway not running on 8080 — gateway checks skipped)');
  else {
    r = await call('GET', `${GATEWAY}/api/conversations`, alice);
    check('gateway: /api/conversations -> Conversations Service', r.status === 200 && r.data.some((c) => c._id === convId));
    r = await call('GET', `${GATEWAY}/api/messages/unread-count`, bob);
    check('gateway: /api/messages/unread-count -> Messages Service', r.status === 200 && typeof r.data.total === 'number');
    r = await call('POST', `${GATEWAY}/api/conversations/${convId}/activity`, alice, {});
    check('gateway: internal route blocked -> 404', r.status === 404);
    r = await call('GET', `${GATEWAY}/api/conversations/${convId}`, carol);
    check('gateway: service errors come back in the gateway shape (requestId)', r.status === 403 && r.json?.success === false && !!r.json?.requestId, JSON.stringify(r.json));
    r = await call('GET', `${GATEWAY}/api/does-not-exist`, alice);
    check('gateway: unknown route -> 404', r.status === 404);
    const sg = await connect(bob, GATEWAY); sockets.push(sg);
    await ack(sg, 'conversation:join', { conversationId: convId });
    a = await ack(sa, 'message:send', { conversationId: convId, content: 'through the gateway?' });
    check('gateway: WebSocket through the gateway receives live messages', !!(await waitEvent(sg, 'message:new', (p) => p._id === a.message?._id)));
  }
} catch (e) {
  failed++;
  console.error('❌ crashed:', e);
} finally {
  sockets.forEach((s) => s.close());
  for (const [owner, id] of createdSkills) await call('DELETE', `${SKILLS}/skills/${id}`, owner).catch(() => {});
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
