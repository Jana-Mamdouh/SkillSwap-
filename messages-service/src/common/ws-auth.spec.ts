import * as jwt from 'jsonwebtoken';
import { authenticateSocket } from './ws-auth';

/** WebSocket handshake authentication (same rules as the HTTP JwtAuthGuard). */
describe('authenticateSocket', () => {
  const secret = 's3cret';
  const sock = (auth: any = {}, headers: any = {}) => ({ handshake: { auth, headers } }) as any;

  it('JWT mode: token in auth -> user id = sub, forwarded as Bearer', () => {
    const token = jwt.sign({ sub: 'alice' }, secret);
    expect(authenticateSocket(sock({ token }), { devBypass: false, secret })).toEqual({ userId: 'alice', headers: { Authorization: `Bearer ${token}` } });
  });
  it('JWT mode: token in the Authorization header also works', () => {
    const token = jwt.sign({ sub: 'bob' }, secret);
    expect(authenticateSocket(sock({}, { authorization: `Bearer ${token}` }), { devBypass: false, secret }).userId).toBe('bob');
  });
  it('JWT mode: missing / wrong secret / expired / no sub -> throws', () => {
    expect(() => authenticateSocket(sock(), { devBypass: false, secret })).toThrow('Missing token');
    expect(() => authenticateSocket(sock({ token: jwt.sign({ sub: 'a' }, 'other') }), { devBypass: false, secret })).toThrow();
    expect(() => authenticateSocket(sock({ token: jwt.sign({ sub: 'a' }, secret, { expiresIn: -5 }) }), { devBypass: false, secret })).toThrow('jwt expired');
    expect(() => authenticateSocket(sock({ token: jwt.sign({ name: 'a' }, secret) }), { devBypass: false, secret })).toThrow('sub');
  });
  it('JWT mode ignores a userId claimed by the client', () => {
    expect(() => authenticateSocket(sock({ userId: 'admin' }), { devBypass: false, secret })).toThrow();
  });
  it('dev mode: userId from auth, default local-demo-user', () => {
    expect(authenticateSocket(sock({ userId: 'carol' }), { devBypass: true, secret }).userId).toBe('carol');
    expect(authenticateSocket(sock(), { devBypass: true, secret }).userId).toBe('local-demo-user');
  });
});
