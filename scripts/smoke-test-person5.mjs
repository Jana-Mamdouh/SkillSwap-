// End-to-end test of Person 5's services against RUNNING services (Node 18+).
// Needs: Learning Goals Service (3005), Progress Tracking Service (3006), MongoDB.
// Optional (integration): a Bookings Service on 3007 — the team's real one, or `node scripts/mock-bookings-service.mjs`.
//
//   DEV mode  (DEV_BYPASS_AUTH=true):   node scripts/smoke-test-person5.mjs
//   JWT mode  (DEV_BYPASS_AUTH=false):  JWT_SECRET=<same secret as the services> node scripts/smoke-test-person5.mjs
//   custom URLs:                        node scripts/smoke-test-person5.mjs [goalsUrl] [progressUrl] [bookingsUrl]
import { createHmac } from 'node:crypto';

const GOALS = process.argv[2] || 'http://localhost:3005';
const PROGRESS = process.argv[3] || 'http://localhost:3006';
const BOOKINGS = process.argv[4] || 'http://localhost:3007';
const JWT_SECRET = process.env.JWT_SECRET;
const run = Date.now().toString().slice(-8);
let failed = 0;

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub) {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: now, exp: now + 3600 })}`;
  return `${head}.${createHmac('sha256', JWT_SECRET).update(head).digest('base64url')}`;
}
const as = (user) => ({ 'Content-Type': 'application/json', ...(JWT_SECRET ? { Authorization: `Bearer ${token(user)}` } : { 'x-user-id': user }) });
const streamQuery = (user) => (JWT_SECRET ? `access_token=${token(user)}` : `userId=${user}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, url, headers, body) {
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, data: json?.data, json };
}
function check(name, ok, extra = '') { console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); if (!ok) failed++; }

/** Opens the Server-Sent Events stream like the browser's EventSource and collects the events. */
async function openStream(user) {
  const abort = new AbortController();
  const events = [];
  const res = await fetch(`${PROGRESS}/progress/stream?${streamQuery(user)}`, { headers: { Accept: 'text/event-stream' }, signal: abort.signal });
  (async () => {
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    try {
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const type = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
          const data = /^data: (.*)$/m.exec(block)?.[1];
          events.push({ type, data: data ? JSON.parse(data) : null, at: Date.now() });
        }
      }
    } catch { /* aborted */ }
  })();
  return { status: res.status, contentType: res.headers.get('content-type'), events, close: () => abort.abort() };
}
async function waitFor(fn, ms = 3000) { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(50); } return null; }

const [alice, bob] = [`alice-${run}`, `bob-${run}`];
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const SKILL = `Python${run}`;
console.log(`Mode: ${JWT_SECRET ? 'JWT (real tokens)' : 'DEV (x-user-id header)'} — run ${run}\n`);

// ---------- Learning Goals Service ----------
let r = await call('POST', `${GOALS}/goals`, as(alice), { title: `Learn ${SKILL}`, skillTitle: SKILL, description: 'test', targetDate: inDays(60), milestones: [{ title: 'Basics' }, { title: 'Project' }, { title: 'Review' }, { title: 'Exam' }] });
check('create goal (target date + 4 milestones) -> 201', r.status === 201 && r.data.ownerId === alice && r.data.milestones.length === 4 && r.data.status === 'active', JSON.stringify(r.json));
const goal = r.data; const ms = goal?.milestones ?? [];
check('milestones keep their order', ms.map((m) => m.order).join() === '0,1,2,3');

r = await call('POST', `${GOALS}/goals`, as(alice), { skillTitle: 'x' });
check('missing title -> 400', r.status === 400, r.status);
r = await call('POST', `${GOALS}/goals`, as(alice), { title: 'Old date', skillTitle: 'x', targetDate: '2020-01-01' });
check('target date in the past -> 400', r.status === 400, r.status);
r = await call('POST', `${GOALS}/goals`, as(alice), { title: 'Hack', skillTitle: 'x', ownerId: 'bob' });
check('owner cannot be chosen by the client -> 400', r.status === 400, r.status);
if (JWT_SECRET) { r = await call('GET', `${GOALS}/goals`, {}); check('JWT mode: no token -> 401', r.status === 401, r.status); }

r = await call('GET', `${GOALS}/goals`, as(alice));
check('GET /goals lists my goal', r.status === 200 && r.data.some((g) => g._id === goal._id));
r = await call('GET', `${GOALS}/goals`, as(bob));
check('bob does not see alice\'s goals', r.status === 200 && !r.data.some((g) => g._id === goal._id));
r = await call('GET', `${GOALS}/goals?status=completed`, as(alice));
check('status filter works', r.status === 200 && !r.data.some((g) => g._id === goal._id));
r = await call('GET', `${GOALS}/goals/${goal._id}`, as(bob));
check('another user cannot open the goal -> 403', r.status === 403, r.status);
r = await call('GET', `${GOALS}/goals/507f1f77bcf86cd799439099`, as(alice));
check('unknown goal -> 404', r.status === 404, r.status);
r = await call('GET', `${GOALS}/goals/not-an-id`, as(alice));
check('bad id -> 400 (ParseObjectIdPipe)', r.status === 400, r.status);

r = await call('PATCH', `${GOALS}/goals/${goal._id}`, as(alice), { title: `Learn ${SKILL} well` });
check('edit goal', r.status === 200 && r.data.title === `Learn ${SKILL} well`);
r = await call('PATCH', `${GOALS}/goals/${goal._id}/target-date`, as(alice), { targetDate: inDays(90) });
check('set target date', r.status === 200 && r.data.targetDate.slice(0, 10) === inDays(90));
r = await call('PATCH', `${GOALS}/goals/${goal._id}/target-date`, as(alice), { targetDate: null });
check('remove target date (null)', r.status === 200 && !r.data.targetDate);
r = await call('POST', `${GOALS}/goals/${goal._id}/milestones`, as(alice), { title: 'Extra' });
const extra = r.data?.milestones?.find((m) => m.title === 'Extra');
check('add milestone', r.status === 201 && extra && extra.order === 4, JSON.stringify(r.json));
r = await call('PATCH', `${GOALS}/goals/${goal._id}/milestones/${extra?._id}`, as(alice), { title: 'Extra renamed' });
check('edit milestone', r.status === 200 && r.data.milestones.some((m) => m.title === 'Extra renamed'));
r = await call('DELETE', `${GOALS}/goals/${goal._id}/milestones/${extra?._id}`, as(alice));
check('delete milestone', r.status === 200 && r.data.milestones.length === 4);
r = await call('GET', `${GOALS}/goals/${goal._id}/milestones`, as(alice));
check('view milestones', r.status === 200 && r.data.length === 4);

r = await call('GET', `${GOALS}/goals/popular`, {});
check('GET /goals/popular is public and counts my skill', r.status === 200 && r.data.some((p) => p.skillTitle === SKILL && p.learners === 1), JSON.stringify(r.json)?.slice(0, 200));
const other = await call('POST', `${GOALS}/goals`, as(bob), { title: `Also ${SKILL}`, skillTitle: SKILL.toLowerCase() });
r = await call('GET', `${GOALS}/goals/popular?limit=50`, {});
check('popular: same skill of 2 users (case-insensitive) = 2 learners', r.data?.find((p) => p.skillTitle.toLowerCase() === SKILL.toLowerCase())?.learners === 2);

// ---------- Progress Tracking Service ----------
r = await call('GET', `${PROGRESS}/progress/goals/${goal._id}`, as(bob));
check('progress of someone else\'s goal -> 403', r.status === 403, r.status);
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/entries`, as(bob), { note: 'x' });
check('bob cannot record progress on alice\'s goal -> 403', r.status === 403, r.status);
if (JWT_SECRET) { r = await call('GET', `${PROGRESS}/progress/me`, {}); check('JWT mode: progress without token -> 401', r.status === 401, r.status); }
r = await call('GET', `${PROGRESS}/progress/goals/${goal._id}`, as(alice));
check('fresh goal has 0 % progress', r.status === 200 && r.data.percentage === 0);

// ---------- REAL-TIME: Server-Sent Events ----------
const sa = await openStream(alice);
const sb = await openStream(bob);
check('GET /progress/stream -> 200 text/event-stream', sa.status === 200 && sa.contentType?.includes('text/event-stream'), `${sa.status} ${sa.contentType}`);
check('first event is a "snapshot" (progress + stats)', !!(await waitFor(() => sa.events.find((e) => e.type === 'snapshot'))));
if (JWT_SECRET) {
  const bad = await fetch(`${PROGRESS}/progress/stream?access_token=nope`); check('stream with a bad token -> 401', bad.status === 401, bad.status); await bad.body?.cancel();
}

const t0 = Date.now();
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/milestones/${ms[0]._id}/complete`, as(alice));
check('complete milestone 1 of 4 -> 25 %', r.status === 201 && r.data.progress.percentage === 25, JSON.stringify(r.json));
const ev = await waitFor(() => sa.events.find((e) => e.type === 'progress' && e.data.type === 'milestone_completed'));
check('alice\'s open stream is PUSHED the change (no polling, no refresh)', !!ev && ev.data.progress.percentage === 25 && ev.data.goalId === goal._id, JSON.stringify(sa.events.map((e) => e.type)));
check('...within a moment', !!ev && ev.at - t0 < 1500, `${ev ? ev.at - t0 : '-'} ms`);
check('the pushed event carries the updated statistics', ev?.data.stats.milestonesCompleted >= 1);
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/milestones/${ms[0]._id}/complete`, as(alice));
check('same milestone twice -> 409', r.status === 409, r.status);
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/milestones/507f1f77bcf86cd799439099/complete`, as(alice));
check('unknown milestone -> 404', r.status === 404, r.status);

r = await call('PATCH', `${PROGRESS}/progress/goals/${goal._id}/percentage`, as(alice), { percentage: 60 });
check('update completion percentage -> 60', r.status === 200 && r.data.progress.percentage === 60);
check('...pushed too', !!(await waitFor(() => sa.events.find((e) => e.type === 'progress' && e.data.type === 'percentage_updated' && e.data.progress.percentage === 60))));
r = await call('PATCH', `${PROGRESS}/progress/goals/${goal._id}/percentage`, as(alice), { percentage: 150 });
check('percentage > 100 -> 400', r.status === 400, r.status);
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/entries`, as(alice), { note: 'Chapter 3 done', minutes: 45 });
check('record learning progress (note + minutes)', r.status === 201 && r.data.progress.totalMinutes === 45 && r.data.progress.percentage === 60, JSON.stringify(r.json));
r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/sessions`, as(alice), { minutes: 30 });
check('record a (manual) completed session', r.status === 201 && r.data.progress.completedSessions === 1 && r.data.progress.totalMinutes === 75);
check('bob\'s stream received NOTHING about alice (events are per user)', !sb.events.some((e) => e.type === 'progress'));

r = await call('GET', `${PROGRESS}/progress/goals/${goal._id}/history`, as(alice));
check('progress history (newest first, 4 changes)', r.status === 200 && r.data.length === 4 && r.data[0].type === 'session' && r.data.at(-1).type === 'milestone', JSON.stringify(r.data?.map((h) => h.type)));
r = await call('GET', `${PROGRESS}/progress/goals/${goal._id}/history?type=note`, as(alice));
check('history filter ?type=note', r.status === 200 && r.data.length === 1);
r = await call('GET', `${PROGRESS}/progress/stats`, as(alice));
check('learning statistics', r.status === 200 && r.data.goalsTracked === 1 && r.data.milestonesCompleted === 1 && r.data.sessionsCompleted === 1 && r.data.totalMinutes === 75 && r.data.last7Days.length === 7, JSON.stringify(r.json));
r = await call('GET', `${PROGRESS}/progress/me`, as(alice));
check('GET /progress/me', r.status === 200 && r.data.length === 1 && r.data[0].goalId === goal._id);
r = await call('DELETE', `${PROGRESS}/progress/goals/${goal._id}/milestones/${ms[0]._id}/complete`, as(alice));
check('re-open a milestone -> percentage recalculated (max of milestones 0 %, sessions 10 %)', r.status === 200 && r.data.progress.percentage === 10, JSON.stringify(r.json));

// ---------- INTEGRATION: Bookings Service (Person 3) ----------
let bookingsUp = false;
try { bookingsUp = (await fetch(`${BOOKINGS}/bookings`, { headers: as(alice) })).status < 500; } catch {}
if (!bookingsUp) console.log(`⚠ Bookings Service not reachable on ${BOOKINGS} — integration checks skipped (start: node scripts/mock-bookings-service.mjs)`);
else {
  // Creates a booking. The mock accepts { skillTitle, durationMinutes, status } directly; the REAL Bookings Service
  // needs a time slot, so when the mock-style call is not accepted we do slot -> booking -> complete on the real services.
  const AVAILABILITY = process.env.AVAILABILITY_URL || 'http://localhost:3008';
  const mk = async (user, body) => {
    const direct = (await call('POST', `${BOOKINGS}/bookings`, as(user), body)).data;
    if (direct?._id) return direct;
    const teacher = `teacher-p5-${run}`;
    const startAt = new Date(Date.now() + (30 + Math.floor(Math.random() * 600)) * 864e5 + Math.floor(Math.random() * 12) * 36e5);
    const endAt = new Date(startAt.getTime() + (body.durationMinutes ?? 60) * 6e4);
    const slot = (await call('POST', `${AVAILABILITY}/slots`, as(teacher), { startAt: startAt.toISOString(), endAt: endAt.toISOString(), skillTitle: body.skillTitle })).data;
    const booking = (await call('POST', `${BOOKINGS}/bookings`, as(user), { slotId: slot?._id, skillTitle: body.skillTitle })).data;
    if (booking?._id && body.status === 'completed') return (await call('PATCH', `${BOOKINGS}/bookings/${booking._id}/complete`, as(user))).data ?? booking;
    return booking;
  };
  const b1 = await mk(alice, { skillTitle: ` ${SKILL.toLowerCase()} `, durationMinutes: 60, status: 'completed' });
  const b2 = await mk(alice, { skillTitle: `Cooking${run}`, durationMinutes: 30, status: 'completed' });
  const b3 = await mk(alice, { skillTitle: SKILL, durationMinutes: 45, status: 'confirmed' }); // not completed yet
  const before = (await call('GET', `${PROGRESS}/progress/goals/${goal._id}`, as(alice))).data;
  r = await call('POST', `${PROGRESS}/progress/sessions/sync`, as(alice), {});
  check('sync: 1 session recorded (matching skill), 1 unmatched (other skill), the unfinished booking ignored', r.status === 201 && r.data.recorded === 1 && r.data.unmatched === 1 && r.data.checked === 2, JSON.stringify(r.json));
  const after = (await call('GET', `${PROGRESS}/progress/goals/${goal._id}`, as(alice))).data;
  check('the completed session counts toward the goal (+1 session, +60 min, +10 %)', after.completedSessions === before.completedSessions + 1 && after.totalMinutes === before.totalMinutes + 60 && after.percentage === before.percentage + 10, JSON.stringify(after));
  check('...and was pushed by SSE ("sessions_synced")', !!(await waitFor(() => sa.events.find((e) => e.data?.type === 'sessions_synced'))));
  r = await call('POST', `${PROGRESS}/progress/sessions/sync`, as(alice), {});
  check('sync again: nothing is counted twice', r.status === 201 && r.data.recorded === 0 && r.data.skipped === 1, JSON.stringify(r.json));
  r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/sessions`, as(alice), { bookingId: b1._id });
  check('recording the same booking by hand -> 409', r.status === 409, r.status);
  r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/sessions`, as(alice), { bookingId: b3._id });
  check('a booking that is not completed -> 400', r.status === 400, r.status);
  r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/sessions`, as(alice), { bookingId: '000000000000000000000000' });
  check('unknown booking -> 404', r.status === 404, r.status);
  r = await call('POST', `${PROGRESS}/progress/goals/${goal._id}/sessions`, as(bob), { bookingId: b2._id });
  check('someone else\'s goal is rejected before the Bookings Service is asked -> 403', r.status === 403, r.status);
}

// ---------- goal reaches 100 % ----------
r = await call('PATCH', `${PROGRESS}/progress/goals/${goal._id}/percentage`, as(alice), { percentage: 100 });
check('100 % -> progress completed', r.status === 200 && r.data.progress.percentage === 100 && !!r.data.progress.completedAt);
await sleep(300);
r = await call('GET', `${GOALS}/goals/${goal._id}`, as(alice));
check('...and the Goals Service marked the goal "completed" (service-to-service call)', r.data?.status === 'completed', r.data?.status);

// ---------- delete a goal -> its progress disappears ----------
r = await call('DELETE', `${GOALS}/goals/${goal._id}`, as(alice));
check('delete goal', r.status === 200 && r.data.deleted === true);
check('...the open stream is told ("goal_removed")', !!(await waitFor(() => sa.events.find((e) => e.data?.type === 'goal_removed'))));
r = await call('GET', `${PROGRESS}/progress/me`, as(alice));
check('...and its progress + history were deleted in the Progress Service', r.status === 200 && r.data.length === 0);
sa.close(); sb.close();
if (other.data?._id) await call('DELETE', `${GOALS}/goals/${other.data._id}`, as(bob));

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed ✅');
process.exit(failed ? 1 : 0);
