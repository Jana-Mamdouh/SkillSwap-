// Creates a test JWT (HS256) that the services accept when DEV_BYPASS_AUTH=false.
//   JWT_SECRET=<team secret> node scripts/make-token.mjs alice [hours=24]
// Paste the result in /dev-login, or use it as  Authorization: Bearer <token>.  (The real tokens come from the team's Auth Service.)
import { createHmac } from 'node:crypto';
const [sub, hours = '24'] = process.argv.slice(2);
const secret = process.env.JWT_SECRET;
if (!sub || !secret) { console.error('usage: JWT_SECRET=... node scripts/make-token.mjs <userId> [hours]'); process.exit(1); }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, iat: now, exp: now + Number(hours) * 3600 })}`;
console.log(`${head}.${createHmac('sha256', secret).update(head).digest('base64url')}`);
