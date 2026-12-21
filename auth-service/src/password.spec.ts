import { hashPassword, verifyPassword } from './password';
describe('password hashing',()=>{
 it('uses independent salts, never stores plain passwords, and verifies safely',async()=>{
  const p='correct horse battery staple';
  const a=await hashPassword(p), b=await hashPassword(p);
  expect(a).not.toBe(b); expect(a).not.toContain(p);
  expect(await verifyPassword(p,a)).toBe(true);
  expect(await verifyPassword('wrong password',a)).toBe(false);
  expect(await verifyPassword(p,'invalid')).toBe(false);
 });
});
