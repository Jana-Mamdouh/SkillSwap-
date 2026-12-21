// Per-password random salt and memory-hard scrypt. The plaintext is never persisted.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const derive = (password: string, salt: string): Promise<Buffer> => new Promise((resolve,reject) => {
  scrypt(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key));
});
export async function hashPassword(password:string) {
  const salt=randomBytes(24).toString('hex');
  return salt+':'+(await derive(password,salt)).toString('hex');
}
export async function verifyPassword(password:string, stored:string) {
  const [salt,hash]=stored.split(':');
  if (!salt || !hash || !/^[0-9a-f]{128}$/.test(hash)) return false;
  const actual=await derive(password,salt);
  return timingSafeEqual(actual,Buffer.from(hash,'hex'));
}
