// Smoke test for Person 3 (Bookings Service + Availability Service) against REAL running services and a REAL MongoDB.
// Start first (each needs its .env):  availability-service (3008) and bookings-service (3007) with DEV_BYPASS_AUTH=true.
// Optional for the exchange-request checks: exchange-requests-service (3004) + skills-service (3001).
//   node scripts/smoke-test-person3.mjs
// Env overrides: BOOKINGS_URL, AVAILABILITY_URL, WEBHOOK_SECRET (must match the services' .env)
const BOOKINGS = process.env.BOOKINGS_URL || 'http://localhost:3007';
const SLOTS = process.env.AVAILABILITY_URL || 'http://localhost:3008';
const HOOK = process.env.WEBHOOK_SECRET || 'change-me-webhook-secret';

let passed = 0, failed = 0;
const ok = (name, cond, extra = '') => { cond ? passed++ : failed++; console.log(`${cond ? '  ✔' : '  ✘'} ${name}${cond ? '' : `  ${extra}`}`); };
const section = (t) => console.log(`\n${t}`);

async function call(base, method, path, user, body, headers = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(user ? { 'x-user-id': user } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, data: json?.data, body: json };
}
const slots = (m, p, u, b, h) => call(SLOTS, m, p, u, b, h);
const bookings = (m, p, u, b, h) => call(BOOKINGS, m, p, u, b, h);

// every run uses its own users and its own days, so it never clashes with older data
const run = Date.now().toString(36);
const bob = `bob-${run}`, alice = `alice-${run}`, carol = `carol-${run}`;
const dayOffset = 20 + Math.floor(Math.random() * 300);
const at = (hour, minutes = 0) => { const d = new Date(Date.now() + dayOffset * 864e5); d.setUTCHours(hour, minutes, 0, 0); return d.toISOString(); };

try {
  section('Availability Service: add / view / edit / delete time slots');
  let r = await slots('POST', '/slots', bob, { startAt: at(9), endAt: at(10), skillTitle: 'Guitar basics', note: 'bring a guitar' });
  ok('bob adds slot 1 (201)', r.status === 201 && r.data?.status === 'available', JSON.stringify(r.body)); const s1 = r.data?._id;
  r = await slots('POST', '/slots', bob, { startAt: at(11), endAt: at(12), skillTitle: 'Guitar basics' });
  ok('bob adds slot 2', r.status === 201); const s2 = r.data?._id;
  r = await slots('POST', '/slots', bob, { startAt: at(13), endAt: at(14) });
  ok('bob adds slot 3 (to be deleted)', r.status === 201); const s3 = r.data?._id;
  r = await slots('POST', '/slots', bob, { startAt: at(9, 30), endAt: at(10, 30) });
  ok('overlapping slot -> 409', r.status === 409, JSON.stringify(r.body));
  r = await slots('POST', '/slots', bob, { startAt: new Date(Date.now() - 36e5).toISOString(), endAt: new Date(Date.now() + 36e5).toISOString() });
  ok('slot that already started -> 400', r.status === 400);
  r = await slots('POST', '/slots', bob, { startAt: at(15), endAt: at(15, 5) });
  ok('slot shorter than 15 min -> 400', r.status === 400);
  r = await slots('POST', '/slots', bob, { startAt: 'tomorrow', endAt: 'later' });
  ok('invalid dates -> 400', r.status === 400);
  r = await slots('GET', '/slots/mine', bob);
  ok('bob sees his 3 slots', r.status === 200 && r.data.length >= 3);
  r = await slots('GET', `/slots?ownerId=${bob}`, alice);
  ok('alice sees bob\'s available slots', r.status === 200 && r.data.length === 3 && r.data.every((s) => s.status === 'available'));
  r = await slots('PATCH', `/slots/${s3}`, alice, { note: 'hack' });
  ok('alice cannot edit bob\'s slot (403)', r.status === 403);
  r = await slots('PATCH', `/slots/${s3}`, bob, { note: 'edited' });
  ok('bob edits his slot', r.status === 200 && r.data.note === 'edited');
  r = await slots('GET', `/slots/${s1}/availability`, alice);
  ok('check availability: free', r.status === 200 && r.data.available === true);
  r = await slots('DELETE', `/slots/${s3}`, bob);
  ok('bob deletes slot 3', r.status === 200 && r.data.deleted === true);
  r = await slots('GET', `/slots/${s3}`, bob);
  ok('deleted slot is gone (404)', r.status === 404);
  r = await slots('GET', '/slots/featured?limit=3');
  ok('featured slots are public (no user needed)', r.status === 200 && Array.isArray(r.data));
  r = await slots('GET', '/slots');
  ok('listing without a user -> 401 (or open in dev bypass)', r.status === 401 || r.status === 200);

  section('Bookings Service: create booking -> WEBHOOK reserves the slot');
  r = await bookings('POST', '/bookings', alice, { slotId: s1, notes: 'first lesson' });
  ok('alice books slot 1 (201)', r.status === 201 && r.data?.status === 'scheduled' && r.data.providerId === bob && r.data.durationMinutes === 60, JSON.stringify(r.body)); const b1 = r.data?._id;
  ok('skill title is taken from the slot', r.data?.skillTitle === 'Guitar basics');
  r = await slots('GET', `/slots/${s1}/availability`, alice);
  ok('WEBHOOK worked: slot 1 is now reserved', r.data?.available === false && r.data?.status === 'reserved', JSON.stringify(r.body));
  r = await bookings('POST', '/bookings', carol, { slotId: s1 });
  ok('carol cannot book the reserved slot (409)', r.status === 409, JSON.stringify(r.body));
  r = await bookings('POST', '/bookings', bob, { slotId: s2 });
  ok('bob cannot book his own slot (400)', r.status === 400);
  r = await slots('DELETE', `/slots/${s1}`, bob);
  ok('a reserved slot cannot be deleted (409)', r.status === 409);
  r = await slots('PATCH', `/slots/${s1}`, bob, { note: 'x' });
  ok('a reserved slot cannot be edited (409)', r.status === 409);
  r = await bookings('POST', '/bookings', alice, { slotId: '507f1f77bcf86cd799439011' });
  ok('unknown slot -> 404', r.status === 404);
  r = await bookings('POST', '/bookings', alice, { slotId: 'nope' });
  ok('invalid slot id -> 400', r.status === 400);
  r = await bookings('POST', '/bookings', alice, { slotId: s2, learnerId: 'evil' });
  ok('extra field in body -> 400', r.status === 400);

  section('Bookings Service: view');
  r = await bookings('GET', `/bookings/${b1}`, alice);
  ok('learner opens the booking', r.status === 200 && r.data._id === b1);
  r = await bookings('GET', `/bookings/${b1}`, bob);
  ok('provider opens the booking', r.status === 200);
  r = await bookings('GET', `/bookings/${b1}`, carol);
  ok('a stranger cannot (403)', r.status === 403);
  r = await bookings('GET', '/bookings/upcoming', alice);
  ok('upcoming sessions contain it', r.status === 200 && r.data.some((b) => b._id === b1));
  r = await bookings('GET', '/bookings?status=scheduled', bob);
  ok('provider sees it too (status filter)', r.status === 200 && r.data.some((b) => b._id === b1));
  r = await bookings('GET', '/bookings?status=weird', alice);
  ok('invalid status filter -> 400', r.status === 400);

  section('Reschedule');
  r = await bookings('PATCH', `/bookings/${b1}/reschedule`, alice, { newSlotId: s2 });
  ok('alice moves the session to slot 2', r.status === 200 && r.data.slotId === s2 && r.data.rescheduleCount === 1, JSON.stringify(r.body));
  r = await slots('GET', `/slots/${s1}/availability`, alice);
  ok('WEBHOOK: old slot 1 is free again', r.data?.available === true);
  r = await slots('GET', `/slots/${s2}/availability`, alice);
  ok('WEBHOOK: new slot 2 is reserved', r.data?.available === false);
  r = await bookings('PATCH', `/bookings/${b1}/reschedule`, bob, { newSlotId: s1 });
  ok('only the learner can reschedule (403)', r.status === 403);

  section('Cancel');
  r = await bookings('PATCH', `/bookings/${b1}/cancel`, carol);
  ok('a stranger cannot cancel (403)', r.status === 403);
  r = await bookings('PATCH', `/bookings/${b1}/cancel`, bob);
  ok('the provider cancels', r.status === 200 && r.data.status === 'cancelled' && r.data.cancelledBy === bob);
  r = await slots('GET', `/slots/${s2}/availability`, alice);
  ok('WEBHOOK: slot 2 is free again', r.data?.available === true);
  r = await bookings('PATCH', `/bookings/${b1}/cancel`, alice);
  ok('cancelling twice -> 409', r.status === 409);
  r = await bookings('PATCH', `/bookings/${b1}/complete`, alice);
  ok('a cancelled booking cannot be completed (409)', r.status === 409);

  section('Complete (the contract that Person 5 reads)');
  r = await bookings('POST', '/bookings', alice, { slotId: s2, skillTitle: 'Guitar' });
  ok('alice books slot 2', r.status === 201); const b2 = r.data?._id;
  r = await bookings('PATCH', `/bookings/${b2}/complete`, alice);
  ok('alice marks the session completed', r.status === 200 && r.data.status === 'completed' && !!r.data.completedAt);
  r = await slots('GET', `/slots/${s2}/availability`, alice);
  ok('a completed session keeps its slot reserved', r.data?.available === false);
  r = await bookings('GET', '/bookings?status=completed', alice);
  const found = r.data?.find((b) => b._id === b2);
  ok('GET /bookings?status=completed returns it', !!found);
  ok('booking has the fields Person 5 reads (_id, status, skillTitle, durationMinutes, completedAt)', !!found && found.status === 'completed' && found.skillTitle === 'Guitar' && found.durationMinutes === 60 && !!found.completedAt, JSON.stringify(found));
  r = await bookings('GET', '/bookings?status=completed', bob);
  ok('the provider sees it as completed too', r.data?.some((b) => b._id === b2));

  section('Webhook security + manual reserve');
  const hook = { event: 'booking.created', bookingId: 'x', slotId: s1 };
  r = await slots('POST', '/webhooks/bookings', null, hook);
  ok('webhook without secret -> 401', r.status === 401);
  r = await slots('POST', '/webhooks/bookings', null, hook, { 'x-webhook-secret': 'wrong' });
  ok('webhook with wrong secret -> 401', r.status === 401);
  r = await slots('POST', '/webhooks/bookings', null, { ...hook, event: 'booking.exploded' }, { 'x-webhook-secret': HOOK });
  ok('webhook with an unknown event -> 400', r.status === 400);
  r = await slots('POST', '/webhooks/bookings', null, hook, { 'x-webhook-secret': HOOK });
  ok('webhook with the right secret reserves the slot', r.status === 200 && r.data?.slot?.status === 'reserved', JSON.stringify(r.body));
  r = await slots('POST', '/webhooks/bookings', null, hook, { 'x-webhook-secret': HOOK });
  ok('the same webhook again is accepted (idempotent retry)', r.status === 200);
  r = await slots('POST', '/webhooks/bookings', null, { ...hook, bookingId: 'other' }, { 'x-webhook-secret': HOOK });
  ok('another booking for the same slot -> 409', r.status === 409);
  r = await slots('POST', '/webhooks/bookings', null, { event: 'booking.cancelled', bookingId: 'x', slotId: s1 }, { 'x-webhook-secret': HOOK });
  ok('cancel webhook frees it again', r.status === 200 && r.data?.slot?.status === 'available');
  r = await slots('PATCH', `/slots/${s1}/reserve`, bob);
  ok('bob blocks slot 1 by hand ("mark as reserved")', r.status === 200 && r.data.status === 'reserved');
  r = await bookings('POST', '/bookings', carol, { slotId: s1 });
  ok('a blocked slot cannot be booked (409)', r.status === 409);
  r = await slots('PATCH', `/slots/${s1}/release`, bob);
  ok('bob frees it again', r.status === 200 && r.data.status === 'available');

  section('Integration with Person 2 (needs exchange-requests-service on 3004)');
  r = await bookings('POST', '/bookings', alice, { slotId: s1, exchangeRequestId: '507f1f77bcf86cd799439011' });
  ok('unknown exchange request is refused (404, or 503 if that service is not running)', [404, 503].includes(r.status), JSON.stringify(r.body));
  r = await slots('GET', `/slots/${s1}/availability`, alice);
  ok('and the slot stays free', r.data?.available === true);
} catch (e) {
  failed++;
  console.log(`\n✘ The test stopped: ${e.message}\n  Are availability-service (3008) and bookings-service (3007) running?`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
