import { Request } from 'express';

/** The user id set by the guard. */
export const userId = (req: Request) => (req as any).user.sub as string;

/** The identity headers of the caller, forwarded as they are to the services this service calls. */
export function identity(req: Request): Record<string, string> {
  const h: Record<string, string> = {};
  if (req.headers.authorization) h.authorization = req.headers.authorization as string;
  if (req.headers['x-user-id']) h['x-user-id'] = req.headers['x-user-id'] as string;
  if (!h.authorization && (req as any).user?.sub) h['x-user-id'] = (req as any).user.sub;
  return h;
}
