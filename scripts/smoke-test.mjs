// End-to-end smoke test against RUNNING services (Node 18+, DEV_BYPASS_AUTH=true).
// Usage:  node scripts/smoke-test.mjs [skillsUrl] [categoriesUrl]
const SKILLS = process.argv[2] || 'http://localhost:3001';
const CATS = process.argv[3] || 'http://localhost:3002';
const alice = { 'x-user-id': 'alice', 'Content-Type': 'application/json' };
const bob = { 'x-user-id': 'bob', 'Content-Type': 'application/json' };
let failed = 0;

async function call(method, url, headers, body) {
  const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, data: json?.data, json };
}
function check(name, ok, extra = '') { console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); if (!ok) failed++; }

const name = 'Programming ' + Date.now();
let r = await call('POST', `${CATS}/categories`, alice, { name, description: 'Software skills' });
check('create category', r.status === 201, JSON.stringify(r.json)); const catId = r.data?._id;

r = await call('POST', `${CATS}/categories`, alice, { name, description: 'dup' });
check('duplicate category name -> 409', r.status === 409, r.status);

r = await call('POST', `${SKILLS}/skills`, alice, { title: 'Python', description: 'I teach Python', categoryId: catId, level: 'Advanced', type: 'offered' });
check('add offered skill', r.status === 201, JSON.stringify(r.json)); const skillId = r.data?._id;

r = await call('POST', `${SKILLS}/skills`, alice, { title: 'Figma', description: 'Want to learn Figma', categoryId: catId, level: 'Beginner', type: 'wanted' });
check('add wanted skill', r.status === 201);

r = await call('POST', `${SKILLS}/skills`, alice, { title: 'X', description: 'x', categoryId: catId, level: 'Expert', type: 'offered' });
check('invalid level -> 400', r.status === 400, r.status);

r = await call('GET', `${SKILLS}/skills`, {});
check('list skills (public)', r.status === 200 && r.data.length >= 2);

r = await call('GET', `${SKILLS}/skills/search?q=pyth`, {});
check('search "pyth" finds Python', r.status === 200 && r.data.some((s) => s.title === 'Python'));

r = await call('GET', `${SKILLS}/skills/filter?level=Advanced&type=offered&categoryId=${catId}`, {});
check('filter level+type+category', r.status === 200 && r.data.length === 1);

r = await call('GET', `${SKILLS}/skills/mine`, alice);
check('GET /skills/mine returns only my skills', r.status === 200 && r.data.every((s) => s.ownerId === 'alice'));

r = await call('GET', `${SKILLS}/skills/recent?since=${new Date(Date.now() - 60000).toISOString()}`, {});
check('recent skills (polling endpoint)', r.status === 200 && r.data.length >= 2);

r = await call('GET', `${SKILLS}/skills/not-an-id`, {});
check('invalid id -> 400', r.status === 400, r.status);

r = await call('PATCH', `${SKILLS}/skills/${skillId}`, bob, { level: 'Beginner' });
check('other user cannot edit -> 403', r.status === 403, r.status);

r = await call('PATCH', `${SKILLS}/skills/${skillId}`, alice, { level: 'Intermediate' });
check('owner edits skill', r.status === 200 && r.data.level === 'Intermediate');

r = await call('GET', `${CATS}/categories/${catId}/skills`, {});
check('skills by category (Categories -> Skills service)', r.status === 200 && r.data.length === 2, JSON.stringify(r.json));

r = await call('DELETE', `${CATS}/categories/${catId}`, alice);
check('cannot delete category that has skills -> 409', r.status === 409, r.status);

r = await call('DELETE', `${SKILLS}/skills/${skillId}`, bob);
check('other user cannot delete -> 403', r.status === 403, r.status);

const mine = (await call('GET', `${SKILLS}/skills/mine`, alice)).data || [];
for (const s of mine.filter((s) => s.categoryId === catId)) await call('DELETE', `${SKILLS}/skills/${s._id}`, alice);
r = await call('DELETE', `${CATS}/categories/${catId}`, alice);
check('delete category after its skills are gone', r.status === 200, JSON.stringify(r.json));

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed 🎉');
process.exit(failed ? 1 : 0);
