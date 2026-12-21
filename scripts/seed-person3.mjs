// Demo data for Person 3: a few time slots of two teachers and one booking, so the pages are not empty.
// Needs availability-service (3008) and bookings-service (3007) running with DEV_BYPASS_AUTH=true.
//   node scripts/seed-person3.mjs
const BOOKINGS = process.env.BOOKINGS_URL || 'http://localhost:3007';
const SLOTS = process.env.AVAILABILITY_URL || 'http://localhost:3008';

async function call(base, method, path, user, body) {
  const res = await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', 'x-user-id': user }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json.message ?? json)}`);
  return json.data;
}
const at = (days, hour) => { const d = new Date(Date.now() + days * 864e5); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };

const plan = [
  ['teacher-bob', 'Guitar basics', 2, 14], ['teacher-bob', 'Guitar basics', 3, 14], ['teacher-bob', 'Guitar chords', 4, 16],
  ['teacher-sara', 'Figma for beginners', 2, 10], ['teacher-sara', 'Figma for beginners', 5, 10], ['teacher-sara', 'UI design review', 6, 12],
];
const created = [];
for (const [owner, skillTitle, days, hour] of plan) {
  try { created.push(await call(SLOTS, 'POST', '/slots', owner, { startAt: at(days, hour), endAt: at(days, hour + 1), skillTitle, note: 'Online session' })); console.log(`slot ${owner} ${skillTitle} +${days}d`); }
  catch (e) { console.log(`skipped: ${e.message}`); }
}
if (created[0]) {
  try { const b = await call(BOOKINGS, 'POST', '/bookings', 'learner-alice', { slotId: created[0]._id, notes: 'Looking forward to it' }); console.log(`booking ${b._id} (learner-alice <- teacher-bob)`); }
  catch (e) { console.log(`booking skipped: ${e.message}`); }
}
console.log('\nDone. In the app open /dev-login, choose "learner-alice" or "teacher-bob", then /book-session.');
