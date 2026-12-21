// Demo data for Person 5 (learning goals + progress). Needs the Learning Goals (3005) and Progress Tracking (3006) services
// running with DEV_BYPASS_AUTH=true.
//   node scripts/seed-person5.mjs [goalsUrl] [progressUrl]
// Then open http://localhost:3000/dev-login → choose "alice" → /learning-dashboard.
const GOALS = process.argv[2] || 'http://localhost:3005';
const PROGRESS = process.argv[3] || 'http://localhost:3006';
const hdr = (u) => ({ 'x-user-id': u, 'Content-Type': 'application/json' });
const json = async (r) => { try { return await r.json(); } catch { return {}; } };
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const rows = [
  ['alice', { title: 'Learn Python in 3 months', skillTitle: 'Python', description: 'Automate my weekly reports.', targetDate: inDays(90), milestones: [{ title: 'Basics: variables, loops, functions' }, { title: 'Files and data' }, { title: 'Build a report script' }, { title: 'Review with a mentor' }] }],
  ['alice', { title: 'Figma for beginners', skillTitle: 'Figma', targetDate: inDays(30), milestones: [{ title: 'Frames and components' }, { title: 'Design a login screen' }] }],
  ['bob', { title: 'Python for data', skillTitle: 'python', milestones: [{ title: 'Pandas basics' }] }],
  ['carol', { title: 'Python scripting', skillTitle: 'Python' }],
  ['carol', { title: 'Learn SEO', skillTitle: 'SEO', targetDate: inDays(45) }],
  ['dave', { title: 'Public speaking', skillTitle: 'Public Speaking', milestones: [{ title: 'Join a club' }] }],
];
const created = {};
for (const [user, goal] of rows) {
  const r = await json(await fetch(`${GOALS}/goals`, { method: 'POST', headers: hdr(user), body: JSON.stringify(goal) }));
  console.log(r.data ? `✅ ${user}: ${goal.title}` : `❌ ${user}: ${goal.title} — ${r.message}`);
  if (r.data) (created[user] ??= []).push(r.data);
}
// some progress for alice's Python goal
const g = created.alice?.[0];
if (g) {
  const post = async (path, body) => json(await fetch(`${PROGRESS}/progress/goals/${g._id}${path}`, { method: 'POST', headers: hdr('alice'), body: JSON.stringify(body ?? {}) }));
  await post(`/milestones/${g.milestones[0]._id}/complete`);
  await post('/entries', { note: 'Finished chapter 3 (loops) and solved 5 exercises', minutes: 45 });
  await post('/sessions', { minutes: 60, note: 'Pair programming with Bob' });
  console.log('✅ alice: 1 milestone, 1 note and 1 session recorded');
}
console.log('\nDone. Open http://localhost:3000/dev-login → choose "alice" → /learning-dashboard (and /popular-goals).');
