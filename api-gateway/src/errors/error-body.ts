import { STATUS_CODES } from 'http';

/**
 * ERROR HANDLING (Person 4 shared task: "API Gateway - Authentication & Error Handling")
 * Whatever goes wrong (unknown route, bad token, a service is down / too slow, a service answers 4xx / 5xx)
 * the browser always receives the same JSON:
 *   { success: false, statusCode, error, message, path, timestamp, requestId }
 * `message` stays as the service wrote it (string or string[]), so frontend code that reads `message` keeps working.
 */
export const errorBody = (req: any, statusCode: number, message: unknown, error?: string) => ({
  success: false,
  statusCode,
  error: error || STATUS_CODES[statusCode] || 'Error',
  message,
  path: String(req.originalUrl ?? req.url).split('?')[0], // without the query string: it can contain a token (SSE)
  timestamp: new Date().toISOString(),
  requestId: req.requestId,
});

export function sendError(req: any, res: any, statusCode: number, message: unknown, error?: string) {
  if (res.headersSent) return res.end();
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(errorBody(req, statusCode, message, error)));
}

/** Rewrites an error answer of a service into the gateway shape. */
export function normalizeUpstreamError(req: any, statusCode: number, rawBody: string) {
  let parsed: any = null;
  try { parsed = JSON.parse(rawBody); } catch { /* not JSON */ }
  const plain = !parsed && rawBody.trim() && rawBody.length < 300 && !rawBody.trim().startsWith('<') ? rawBody.trim() : undefined;
  const message = parsed?.message ?? parsed?.error ?? plain ?? STATUS_CODES[statusCode];
  const error = typeof parsed?.error === 'string' && parsed.error !== message ? parsed.error : undefined;
  return errorBody(req, statusCode, message, error);
}
