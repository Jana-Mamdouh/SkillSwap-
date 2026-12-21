// Demo data for Person 2 (matching / requests). Needs Skills + Categories services running, DEV_BYPASS_AUTH=true.
//   node scripts/seed-person2.mjs [skillsUrl] [categoriesUrl]
// Then open /dev-login, choose "alice" and visit /my-matches.
const SKILLS = process.argv[2] || 'http://localhost:3001';
const CATS = process.argv[3] || 'http://localhost:3002';
const hdr = (u) => ({ 'x-user-id': u, 'Content-Type': 'application/json' });
const json = async (r) => { try { return await r.json(); } catch { return {}; } };

const wanted = [['Programming', 'Python, JavaScript, Java, C++'], ['Design', 'Figma, UI/UX, Photoshop'], ['Marketing', 'SEO, Social Media, Content Marketing']];
const existing = (await json(await fetch(`${CATS}/categories`))).data || [];
const cat = Object.fromEntries(existing.map((c) => [c.name, c._id]));
for (const [name, description] of wanted) {
  if (cat[name]) continue;
  const r = await json(await fetch(`${CATS}/categories`, { method: 'POST', headers: hdr('seed'), body: JSON.stringify({ name, description }) }));
  cat[name] = r.data?._id;
}

// [user, type, title, category, level]
const rows = [
  ['alice', 'offered', 'Python', 'Programming', 'Advanced'], ['alice', 'wanted', 'Figma', 'Design', 'Beginner'],
  ['bob', 'offered', 'Figma', 'Design', 'Advanced'], ['bob', 'wanted', 'Python', 'Programming', 'Beginner'],
  ['carol', 'offered', 'Photoshop', 'Design', 'Intermediate'], ['carol', 'offered', 'SEO', 'Marketing', 'Intermediate'], ['carol', 'wanted', 'JavaScript', 'Programming', 'Beginner'],
  ['dave', 'offered', 'JavaScript', 'Programming', 'Advanced'], ['dave', 'wanted', 'SEO', 'Marketing', 'Beginner'], ['dave', 'wanted', 'Python', 'Programming', 'Beginner'],
  ['eve', 'wanted', 'Rust', 'Programming', 'Beginner'],
];
for (const [user, type, title, c, level] of rows) {
  const r = await json(await fetch(`${SKILLS}/skills`, { method: 'POST', headers: hdr(user), body: JSON.stringify({ title, description: `${type === 'offered' ? 'I can teach' : 'I want to learn'} ${title}`, categoryId: cat[c], level, type }) }));
  console.log(r.data ? `✅ ${user} ${type} ${title}` : `❌ ${user} ${title}: ${r.message}`);
}
console.log('\nDone. Open http://localhost:3000/dev-login → choose "alice" → /my-matches (bob = mutual, dave/carol = one-way).');
