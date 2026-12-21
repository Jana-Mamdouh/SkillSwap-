// Fills the databases with demo data through the APIs (DEV_BYPASS_AUTH=true).  node scripts/seed.mjs
const SKILLS = process.argv[2] || 'http://localhost:3001';
const CATS = process.argv[3] || 'http://localhost:3002';
const H = { 'x-user-id': 'demo-user', 'Content-Type': 'application/json' };
const post = async (url, body) => (await (await fetch(url, { method: 'POST', headers: H, body: JSON.stringify(body) })).json());

const cats = {};
for (const [name, description] of [
  ['Programming', 'Python, JavaScript, Java, C++'], ['Design', 'Figma, UI/UX, Photoshop'],
  ['Marketing', 'SEO, Social Media, Content Marketing'], ['Photography', 'Portrait, Product, Photo Editing'],
  ['Languages', 'English, French, Spanish'],
]) {
  const r = await post(`${CATS}/categories`, { name, description });
  if (r.data?._id) cats[name] = r.data._id; else console.log(`skip "${name}":`, r.message);
}
const skills = [
  ['Python', 'I can teach Python fundamentals', 'Programming', 'Advanced', 'offered'],
  ['Figma', 'I want to learn Figma UI design', 'Design', 'Beginner', 'wanted'],
  ['JavaScript', 'Looking to learn modern JavaScript', 'Programming', 'Beginner', 'wanted'],
  ['Photoshop', 'I can teach photo editing', 'Design', 'Intermediate', 'offered'],
  ['SEO', 'I can teach SEO basics', 'Marketing', 'Intermediate', 'offered'],
];
for (const [title, description, c, level, type] of skills) {
  if (!cats[c]) continue;
  const r = await post(`${SKILLS}/skills`, { title, description, categoryId: cats[c], level, type });
  console.log(r.data ? `added ${title}` : `failed ${title}: ${r.message}`);
}
