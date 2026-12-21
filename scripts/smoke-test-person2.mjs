// End-to-end test of Person 2's services against RUNNING services (Node 18+).
// Needs: Skills Service (3001), Matching Service (3003), Exchange Requests Service (3004), MongoDB.
//
//   DEV mode  (DEV_BYPASS_AUTH=true):   node scripts/smoke-test-person2.mjs
//   JWT mode  (DEV_BYPASS_AUTH=false):  JWT_SECRET=<same secret as the services> node scripts/smoke-test-person2.mjs
//   custom URLs:                        node scripts/smoke-test-person2.mjs [skillsUrl] [matchingUrl] [requestsUrl]
import { createHmac, randomBytes } from 'node:crypto';

const SKILLS = process.argv[2] || 'http://localhost:3001';
const MATCHING = process.argv[3] || 'http://localhost:3003';
const REQUESTS = process.argv[4] || 'http://localhost:3004';
const JWT_SECRET = process.env.JWT_SECRET; // set -> real tokens, unset -> x-user-id header (DEV_BYPASS_AUTH=true)
const run = Date.now().toString().slice(-8);
let failed = 0;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${head}.${createHmac('sha256', JWT_SECRET).update(head).digest('base64url')}`;
}
const as = (user) => ({ 'Content-Type': 'application/json', ...(JWT_SECRET ? { Authorization: `Bearer ${token(user)}` } : { 'x-user-id': user }) });

async function call(method, url, headers, body) {
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, data: json?.data, json };
}
function check(name, ok, extra = '') { console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); if (!ok) failed++; }

const [alice, bob, carol, dave] = ['alice', 'bob', 'carol', 'dave'].map((n) => `${n}-${run}`);
const catDesign = randomBytes(12).toString('hex'); // any ObjectId-looking string works: the Skills Service only validates the format
const catFood = randomBytes(12).toString('hex');
const F = `Figma${run}`; // unique title per run so old data never interferes
const P = `Python${run}`;
const created = [];

async function addSkill(user, title, type, level, categoryId) {
  const r = await call('POST', `${SKILLS}/skills`, as(user), { title, description: `${title} (${type})`, categoryId, level, type });
  if (r.data?._id) created.push([user, r.data._id]);
  return r.data;
}

console.log(`Mode: ${JWT_SECRET ? 'JWT (real tokens)' : 'DEV (x-user-id header)'} — run ${run}\n`);

// ---------- test data (through Person 1's Skills Service) ----------
const aliceP = await addSkill(alice, P, 'offered', 'Advanced', catDesign);
await addSkill(alice, F, 'wanted', 'Beginner', catDesign);
const bobF = await addSkill(bob, F, 'offered', 'Advanced', catDesign);
await addSkill(bob, P, 'wanted', 'Beginner', catDesign);
const carolF = await addSkill(carol, F, 'offered', 'Beginner', catDesign);
await addSkill(dave, 'Cooking' + run, 'offered', 'Advanced', catFood);
check('test data created in the Skills Service', aliceP && bobF && carolF);

// ---------- Matching Service ----------
let r = await call('GET', `${MATCHING}/matches/me`, as(alice));
check('GET /matches/me -> 200', r.status === 200, JSON.stringify(r.json));
const ids = (r.data?.matches || []).map((m) => m.partnerId);
check('finds bob and carol (they offer what alice wants), not dave', ids.includes(bob) && ids.includes(carol) && !ids.includes(dave), ids.join());
const mBob = r.data?.matches.find((m) => m.partnerId === bob);
const mCarol = r.data?.matches.find((m) => m.partnerId === carol);
check('bob = mutual exchange, score 100', mBob?.isMutual === true && mBob.score === 100, JSON.stringify(mBob?.score));
check('carol = one-way, score 70 (same skill 60 + level 10)', mCarol?.isMutual === false && mCarol.score === 70, JSON.stringify(mCarol?.score));
check('results are sorted by score (bob before carol)', ids.indexOf(bob) < ids.indexOf(carol));
check('match shows the skill to request', mBob?.theyOffer[0].offeredSkill._id === bobF._id && mBob.iOffer[0].offeredSkill._id === aliceP._id);
check('response says it is fresh (stale=false)', r.data?.stale === false && !!r.data?.computedAt);

r = await call('GET', `${MATCHING}/matches/me?mutualOnly=true&q=${F}`, as(alice));
check('filter mutualOnly + q -> only bob', r.status === 200 && r.data.matches.length === 1 && r.data.matches[0].partnerId === bob, JSON.stringify(r.json));
r = await call('GET', `${MATCHING}/matches/me?level=Beginner&q=${F}`, as(alice));
check('filter level=Beginner (level of the skill they offer) -> only carol', r.data?.matches.length === 1 && r.data.matches[0].partnerId === carol);
r = await call('GET', `${MATCHING}/matches/me?minScore=90&q=${F}`, as(alice));
check('filter minScore=90 -> only bob', r.data?.matches.length === 1 && r.data.matches[0].partnerId === bob);
r = await call('GET', `${MATCHING}/matches/me?categoryId=${catFood}`, as(alice));
check('filter by another category -> none', r.status === 200 && r.data.matches.length === 0);
r = await call('GET', `${MATCHING}/matches/me?minScore=500`, as(alice));
check('invalid filter -> 400', r.status === 400, r.status);
r = await call('GET', `${MATCHING}/matches/suggested?limit=3`, as(alice));
check('GET /matches/suggested (short list of strong matches)', r.status === 200 && r.data.matches.length <= 3 && r.data.matches.every((m) => m.score >= 30));
r = await call('GET', `${MATCHING}/matches/recommended`, {});
check('GET /matches/recommended is public and lists the shared skills', r.status === 200 && r.data.readyToExchange.some((s) => s.title === F || s.title === P), JSON.stringify(r.json)?.slice(0, 200));
if (JWT_SECRET) {
  r = await call('GET', `${MATCHING}/matches/me`, {});
  check('JWT mode: /matches/me without token -> 401', r.status === 401, r.status);
}

// ---------- Exchange Requests Service ----------
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: bobF._id, offeredSkillId: aliceP._id, message: 'Python for Figma?' });
check('alice sends a request to bob -> 201 pending', r.status === 201 && r.data.status === 'pending' && r.data.toUserId === bob && r.data.fromUserId === alice, JSON.stringify(r.json));
const reqId = r.data?._id;
check('request stores both skill titles', r.data?.requestedSkillTitle === F && r.data?.offeredSkillTitle === P);
const sentAt = r.data?.updatedAt;

r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: bobF._id });
check('duplicate pending request -> 409', r.status === 409, r.status);
r = await call('POST', `${REQUESTS}/requests`, as(bob), { requestedSkillId: bobF._id });
check('request to myself -> 400', r.status === 400, r.status);
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: aliceP._id, offeredSkillId: bobF._id });
check('cannot offer someone else\'s skill / own skill as target -> 400/403', [400, 403].includes(r.status), r.status);
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: randomBytes(12).toString('hex') });
check('unknown skill (checked in the Skills Service) -> 404', r.status === 404, r.status);
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: bobF._id, toUserId: 'someone-else' });
check('receiver cannot be chosen by the client -> 400', r.status === 400, r.status);

r = await call('GET', `${REQUESTS}/requests/incoming`, as(bob));
check('bob sees it in INCOMING', r.status === 200 && r.data.some((x) => x._id === reqId));
r = await call('GET', `${REQUESTS}/requests/outgoing`, as(alice));
check('alice sees it in OUTGOING', r.status === 200 && r.data.some((x) => x._id === reqId));
r = await call('GET', `${REQUESTS}/requests/outgoing?status=accepted`, as(alice));
check('status filter works', r.status === 200 && !r.data.some((x) => x._id === reqId));
r = await call('GET', `${REQUESTS}/requests/${reqId}`, as(dave));
check('a stranger cannot read the request -> 403', r.status === 403, r.status);
r = await call('PATCH', `${REQUESTS}/requests/${reqId}/accept`, as(alice));
check('sender cannot accept his own request -> 403', r.status === 403, r.status);
r = await call('PATCH', `${REQUESTS}/requests/${reqId}/cancel`, as(bob));
check('receiver cannot cancel -> 403', r.status === 403, r.status);

// ---------- REAL-TIME: HTTP long polling ----------
// alice opens a long poll, then bob accepts 700 ms later. alice's poll must return right away, without any refresh.
let t0 = Date.now();
const poll = call('GET', `${REQUESTS}/requests/updates?since=${encodeURIComponent(sentAt)}&timeout=20000`, as(alice));
await new Promise((res) => setTimeout(res, 700));
r = await call('PATCH', `${REQUESTS}/requests/${reqId}/accept`, as(bob));
check('bob accepts -> 200 accepted', r.status === 200 && r.data.status === 'accepted', JSON.stringify(r.json));
const polled = await poll;
const elapsed = Date.now() - t0;
check('LONG POLL: alice is told "accepted" automatically', polled.status === 200 && polled.data.changed && polled.data.requests[0]?.status === 'accepted', JSON.stringify(polled.json));
check(`LONG POLL: answered by the event (${elapsed} ms), not by the 20 s timeout`, elapsed < 4000, elapsed);

r = await call('PATCH', `${REQUESTS}/requests/${reqId}/reject`, as(bob));
check('an accepted request cannot be rejected afterwards -> 409', r.status === 409, r.status);

t0 = Date.now();
r = await call('GET', `${REQUESTS}/requests/updates?timeout=900`, as(alice));
check('LONG POLL: nothing changed -> held ~0.9 s then changed=false', r.status === 200 && r.data.changed === false && Date.now() - t0 >= 800, `${Date.now() - t0}ms ${JSON.stringify(r.json)}`);

// reject flow (sender is notified by the long poll)
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: carolF._id });
const rejId = r.data?._id;
t0 = Date.now();
const poll2 = call('GET', `${REQUESTS}/requests/updates?since=${encodeURIComponent(r.data.updatedAt)}&timeout=20000`, as(alice));
await new Promise((res) => setTimeout(res, 500));
await call('PATCH', `${REQUESTS}/requests/${rejId}/reject`, as(carol));
const polled2 = await poll2;
check('LONG POLL: alice is told "rejected" automatically', polled2.data?.changed && polled2.data.requests[0]?.status === 'rejected' && Date.now() - t0 < 4000, JSON.stringify(polled2.json));

// cancel flow (receiver is notified by the long poll). A rejected request does not block a new one.
r = await call('POST', `${REQUESTS}/requests`, as(alice), { requestedSkillId: carolF._id, message: 'please?' });
check('new request after a rejection is allowed', r.status === 201, JSON.stringify(r.json));
const cancelId = r.data?._id;
const poll3 = call('GET', `${REQUESTS}/requests/updates?since=${encodeURIComponent(r.data.updatedAt)}&timeout=20000`, as(carol));
await new Promise((res) => setTimeout(res, 500));
r = await call('PATCH', `${REQUESTS}/requests/${cancelId}/cancel`, as(alice));
check('alice cancels her pending request', r.status === 200 && r.data.status === 'cancelled', JSON.stringify(r.json));
const polled3 = await poll3;
check('LONG POLL: carol (receiver) sees the cancellation automatically', polled3.data?.changed && polled3.data.requests[0]?.status === 'cancelled');
r = await call('PATCH', `${REQUESTS}/requests/${cancelId}/accept`, as(carol));
check('a cancelled request cannot be accepted -> 409', r.status === 409, r.status);

r = await call('GET', `${REQUESTS}/requests/updates?since=bad`, as(alice));
check('invalid `since` -> 400', r.status === 400, r.status);
if (JWT_SECRET) {
  r = await call('GET', `${REQUESTS}/requests/incoming`, {});
  check('JWT mode: no token -> 401', r.status === 401, r.status);
  r = await call('GET', `${REQUESTS}/requests/incoming`, { Authorization: 'Bearer abc.def.ghi' });
  check('JWT mode: forged token -> 401', r.status === 401, r.status);
}

// ---------- cleanup (Person 1's API) ----------
for (const [user, id] of created) await call('DELETE', `${SKILLS}/skills/${id}`, as(user));

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed 🎉');
process.exit(failed ? 1 : 0);
