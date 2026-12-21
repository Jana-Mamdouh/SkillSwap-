/**
 * Routing table of the API Gateway: the first path segment after `/api` decides which service gets the request.
 *   GET /api/skills/123      ->  GET {SKILLS_SERVICE_URL}/skills/123
 *   POST /api/bookings       ->  POST {BOOKINGS_SERVICE_URL}/bookings
 * The services keep their own paths (`/skills`, `/bookings` ...), the gateway only adds the `/api` front door.
 * (The Availability webhook `/webhooks/...` is deliberately NOT routed: it is for service-to-service calls only.)
 */
export interface ServiceRoute {
  /** first path segment after /api */
  segment: string;
  /** name of the service (for logs / health) */
  service: string;
  /** env var that holds the service URL */
  env: string;
  /** used when the env var is not set (local development) */
  fallback: string;
  // ---- used by the authentication middleware (Person 4) ----
  /** GET paths that need a logged-in user (POST / PATCH / DELETE always need one). Not set = every GET is public. */
  protectedGet?: RegExp;
  publicPost?: RegExp;
  /** service-to-service paths that must never be reachable from outside */
  internal?: RegExp;
  /** paths that may carry the token as `?access_token=` (EventSource cannot send headers) */
  queryToken?: RegExp;
}

export const SERVICE_ROUTES: ServiceRoute[] = [
  { segment: 'auth', service: 'auth-service', env: 'AUTH_SERVICE_URL', fallback: 'http://localhost:3013', protectedGet: /^\/auth\/me\/?$/i, publicPost: /^\/auth\/(register|login)\/?$/i },
  { segment: 'reviews', service: 'reviews-service', env: 'REVIEWS_SERVICE_URL', fallback: 'http://localhost:3009', protectedGet: /^\/reviews\/mine\/?$/i },
  { segment: 'reputation', service: 'reputation-service', env: 'REPUTATION_SERVICE_URL', fallback: 'http://localhost:3010' },
  { segment: 'skills', service: 'skills-service', env: 'SKILLS_SERVICE_URL', fallback: 'http://localhost:3001', protectedGet: /^\/skills\/mine\/?$/i },
  { segment: 'categories', service: 'categories-service', env: 'CATEGORIES_SERVICE_URL', fallback: 'http://localhost:3002' },
  { segment: 'matches', service: 'matching-service', env: 'MATCHING_SERVICE_URL', fallback: 'http://localhost:3003', protectedGet: /^\/matches\/(me|suggested)\/?$/i },
  { segment: 'requests', service: 'exchange-requests-service', env: 'REQUESTS_SERVICE_URL', fallback: 'http://localhost:3004', protectedGet: /./ },
  { segment: 'goals', service: 'learning-goals-service', env: 'GOALS_SERVICE_URL', fallback: 'http://localhost:3005', protectedGet: /^\/goals(?!\/popular\/?$)/i },
  { segment: 'progress', service: 'progress-tracking-service', env: 'PROGRESS_SERVICE_URL', fallback: 'http://localhost:3006', protectedGet: /./, queryToken: /^\/progress\/stream\/?$/i },
  { segment: 'bookings', service: 'bookings-service', env: 'BOOKINGS_SERVICE_URL', fallback: 'http://localhost:3007', protectedGet: /./ },
  { segment: 'slots', service: 'availability-service', env: 'AVAILABILITY_SERVICE_URL', fallback: 'http://localhost:3008', protectedGet: /^\/slots(?!\/featured\/?$)/i },
  // Person 4: public discussions can be read without login; the services check who may read a private one
  { segment: 'conversations', service: 'conversations-service', env: 'CONVERSATIONS_SERVICE_URL', fallback: 'http://localhost:3011', protectedGet: /^\/conversations\/?($|by-request\/)/i, internal: /^\/conversations\/+[^/]+\/+activity\/?$/i },
  { segment: 'messages', service: 'messages-service', env: 'MESSAGES_SERVICE_URL', fallback: 'http://localhost:3012', protectedGet: /^\/messages\/unread-count\/?$/i },
];

export type Env = Record<string, string | undefined>;

export const targetOf = (route: ServiceRoute, env: Env) => (env[route.env] || route.fallback).replace(/\/+$/, '');

/** `/api/bookings/5?status=x` -> { route, upstreamPath: '/bookings/5?status=x' }  (null when no service matches) */
export function resolveRoute(originalUrl: string): { route: ServiceRoute; upstreamPath: string } | null {
  const match = /^\/api\/([^/?#]+)(.*)$/.exec(originalUrl);
  if (!match) return null;
  const route = SERVICE_ROUTES.find((r) => r.segment === match[1]);
  if (!route) return null;
  return { route, upstreamPath: `/${route.segment}${match[2]}` };
}
