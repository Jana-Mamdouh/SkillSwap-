// A tiny STAND-IN for Person 3's Bookings Service (port 3007) so Person 5's integration can be tested before Person 3 deploys.
// It follows the contract documented in DOCUMENTATION_PERSON5.md §8 and keeps everything in memory.
//
//   node scripts/mock-bookings-service.mjs            (listens on :3007, or PORT=...)
//
//   GET   /bookings?status=completed      the caller's own bookings (caller = JWT `sub` or x-user-id header)
//   GET   /bookings/:id                   one booking of the caller
//   POST  /bookings                       create (testing helper)  { skillTitle, durationMinutes?, status? }
//   PATCH /bookings/:id/complete          mark as completed (testing helper)
//
// NOT part of the product. Do not deploy it: the team's real Bookings Service replaces it.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const PORT = Number(process.env.PORT || 3007);
const bookings = [];

function callerOf(req) {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) {
    try { return JSON.parse(Buffer.from(auth.slice(7).split('.')[1], 'base64url').toString()).sub; } catch { return null; }
  }
  return req.headers['x-user-id'] || null; // dev mode
}
const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } }); });

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const user = callerOf(req);
  if (!user) return send(res, 401, { message: 'Missing identity' });
  const mine = bookings.filter((b) => b.participants.includes(user));

  if (req.method === 'GET' && url.pathname === '/bookings') {
    const status = url.searchParams.get('status');
    return send(res, 200, { success: true, data: mine.filter((b) => !status || b.status === status) });
  }
  const one = url.pathname.match(/^\/bookings\/([^/]+)(\/complete)?$/);
  if (one) {
    const b = bookings.find((x) => x._id === one[1]);
    if (!b) return send(res, 404, { message: 'Booking not found' });
    if (!b.participants.includes(user)) return send(res, 403, { message: 'Not your booking' });
    if (req.method === 'GET' && !one[2]) return send(res, 200, { success: true, data: b });
    if (req.method === 'PATCH' && one[2]) { b.status = 'completed'; b.completedAt = new Date().toISOString(); return send(res, 200, { success: true, data: b }); }
  }
  if (req.method === 'POST' && url.pathname === '/bookings') {
    const body = await readBody(req);
    const b = { _id: randomBytes(12).toString('hex'), participants: [user, body.partnerId || 'partner'], status: body.status || 'confirmed', skillTitle: body.skillTitle, durationMinutes: body.durationMinutes ?? 60, completedAt: body.status === 'completed' ? new Date().toISOString() : undefined };
    bookings.push(b);
    return send(res, 201, { success: true, data: b });
  }
  send(res, 404, { message: 'Not found' });
}).listen(PORT, () => console.log(`Mock Bookings Service on http://localhost:${PORT}`));
