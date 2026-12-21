# SkillSwap — Person 2 Documentation: Skill Matching & Exchange Requests

**Student:** _<your name>_  **ID:** _<your id>_  **GitHub:** _<repo link>_

## 1. Overview of my microservices
| Service | Port | Database | Purpose |
|---|---|---|---|
| **Matching Service** | 3003 | `matching_db` | Finds users whose **offered** skills match my **wanted** skills, calculates a simple score (rules, no AI), filters results, shows suggested matches and general recommendations. |
| **Exchange Requests Service** | 3004 | `exchange_requests_db` | Send / view incoming / view outgoing / accept / reject / cancel exchange requests. Real-time answer with **HTTP long polling**. |

## 2. Architecture
```mermaid
flowchart LR
  FE[Next.js Frontend :3000] --> GW[API Gateway :8080]
  GW --> MS[Matching Service :3003]
  GW --> RS[Exchange Requests Service :3004]
  MS -->|GET /skills?type=offered/wanted| SK[Skills Service :3001 - Person 1]
  RS -->|GET /skills/:id| SK
  MS --> MDB[(matching_db)]
  RS --> RDB[(exchange_requests_db)]
  FE -.JWT.-> AUTH[Authentication Service - team]
```
Both services verify the team's JWT with the same `JwtAuthGuard` as Person 1 (shared `JWT_SECRET`, user id = `sub`).

## 3. Matching rules (simple, no AI)
Each pair *(skill I want, skill they offer)* is scored:

| Rule | Points |
|---|---|
| Same title (case/accents/punctuation ignored) | 60 |
| Similar title (all words of the shorter title appear in the longer, e.g. "Python" / "Python Basics"; "Java" ≠ "JavaScript") | 40 |
| Same category only | 20 |
| Level bonus: their level ≥ the level I want | +10 |
| **Mutual** exchange: they also want a skill I offer | +30 |

`score = min(100, best direct pair + mutual bonus)`. Users with no offered skill matching my wishes are not listed. Sorted by score, then mutual first. Code: `matching-service/src/matching/matching.engine.ts` (pure functions, fully unit-tested).

## 4. API endpoints
Success responses: `{ "success": true, "data": ... }`. 🔒 = token needed (or `x-user-id` when `DEV_BYPASS_AUTH=true`). Swagger: `:3003/api/docs`, `:3004/api/docs`.

### Matching Service (`:3003`)
| Method | Path | Purpose |
|---|---|---|
| 🔒 GET | `/matches/me` | My matches with score. Filters: `minScore`, `categoryId`, `level`, `mutualOnly`, `q`, `limit` |
| 🔒 GET | `/matches/suggested?limit=` | Short list of strong matches (score ≥ 30) |
| GET | `/matches/recommended?limit=` | Public: `readyToExchange` (offered + wanted) and `needTeachers` (wanted only) |

Example `GET /matches/me?mutualOnly=true`:
```json
{ "success": true, "data": { "stale": false, "computedAt": "2026-12-11T17:20:11.026Z", "total": 1, "matches": [
  { "partnerId": "bob", "score": 100, "isMutual": true,
    "theyOffer": [ { "score": 70, "reason": "same_skill",
       "wantedSkill": { "_id": "…", "title": "Figma", "level": "Beginner", "categoryId": "…" },
       "offeredSkill": { "_id": "…", "title": "Figma", "level": "Advanced", "categoryId": "…" } } ],
    "iOffer": [ { "score": 70, "reason": "same_skill", "wantedSkill": { "title": "Python" }, "offeredSkill": { "title": "Python" } } ] } ] } }
```
If the Skills Service is down, the last saved snapshot is returned with `"stale": true` (503 if none exists).

### Exchange Requests Service (`:3004`) — every route needs a user
| Method | Path | Purpose |
|---|---|---|
| POST | `/requests` | Send a request. Body: `{ requestedSkillId, offeredSkillId?, message? }` |
| GET | `/requests/incoming?status=` | Requests sent to me |
| GET | `/requests/outgoing?status=` | Requests I sent |
| GET | `/requests/:id` | One request (sender / receiver only) |
| PATCH | `/requests/:id/accept` | Accept (receiver only, pending only) |
| PATCH | `/requests/:id/reject` | Reject (receiver only, pending only) |
| PATCH | `/requests/:id/cancel` | Cancel (sender only, pending only) |
| GET | `/requests/updates?since=ISO&timeout=ms` | **Long polling** (see §6) |

Business rules: the receiver is the **owner of the requested skill** (read from the Skills Service — the client cannot choose it); the requested skill must be *offered*; the skill given back must be mine and *offered*; no request to myself (400); no second *pending* request for the same skill (409); a non-pending request cannot change again (409, done with an atomic `findOneAndUpdate({status:'pending'})` so two simultaneous answers cannot both win); unknown skill → 404; Skills Service down → 503.

## 5. Database schemas
**matching_db → `matches`** (latest snapshot, used as fallback): `userId`, `partnerId` (unique together), `score`, `isMutual`, `theyOffer[]`, `iOffer[]`, `computedAt`, `createdAt`, `updatedAt`.

**exchange_requests_db → `exchangerequests`**
| Field | Type | Notes |
|---|---|---|
| `fromUserId` | String | sender (token `sub`), indexed |
| `toUserId` | String | receiver = owner of the requested skill, indexed |
| `requestedSkillId` / `requestedSkillTitle` | String | skill the sender wants to learn |
| `offeredSkillId` / `offeredSkillTitle` | String (optional) | skill the sender gives back |
| `message` | String ≤ 500 | |
| `status` | `pending` \| `accepted` \| `rejected` \| `cancelled` | default `pending`, indexed |
| `respondedAt`, `createdAt`, `updatedAt` | Date | `updatedAt` drives long polling |

## 6. Real-time feature — HTTP long polling
* **Goal:** after sending a request, the sender learns that it was accepted / rejected **without refreshing**. The same loop also shows new incoming requests and cancellations to the receiver.
* **Where:** server `RequestsService.waitForUpdates` + `GET /requests/updates`; client `frontend/app/exchange-requests/page.tsx`.
* **Event flow:**
  1. Page loads both lists, remembers `since` = newest `updatedAt`.
  2. Browser calls `GET /requests/updates?since=<since>&timeout=25000`.
  3. Server checks the DB: if something changed after `since` it answers at once. Otherwise it **holds the connection open** and subscribes to an in-memory event (`RequestEvents`).
  4. Bob presses *Accept* → the service updates the DB and notifies both users → Alice's waiting request wakes up and returns `{ changed: true, requests:[…] }`.
  5. The browser merges the change (shows "🎉 bob accepted your request"), updates `since` and **immediately opens the next poll**.
  6. No change for 25 s → server answers `{ changed: false }` and the browser simply polls again.
* **Details:** the subscription is created before the final check (no lost change); a 5 s DB re-check is a safety net if the event is missed (e.g. several instances); when the browser disconnects the wait ends and the listener is removed; errors → client waits 3 s and reconnects; max timeout 30 s (the gateway and hosting proxy must permit this duration).
* **Why long polling (and not short polling):** the answer arrives immediately and no requests are wasted while nothing changes.
* **How to test:** open `/exchange-requests` as *alice* in tab A (Network tab shows one pending `updates` request). In tab B choose *bob* in `/dev-login` and accept → tab A shows the green notice and the new status within a moment. API-only: `scripts/smoke-test-person2.mjs`.

## 7. Next.js pages & rendering
| Page | Route | Rendering | Reason | File |
|---|---|---|---|---|
| Exchange Requests | `/exchange-requests` | **CSR** (`'use client'`) | accept / reject / cancel + live updates in the browser | `app/exchange-requests/page.tsx` |
| My Matches | `/my-matches` | **SSR** (`force-dynamic`, identity from cookies, `no-store`) | always the latest matches of the logged-in user | `app/my-matches/page.tsx` |
| How Matching Works | `/how-matching-works` | **SSG** (`force-static`) | fixed explanation | `app/how-matching-works/page.tsx` |
| Recommended Skills to Exchange | `/recommended-skills` | **ISR** (`revalidate = 120`) | general recommendations refreshed periodically | `app/recommended-skills/page.tsx` |
| Choose Identity (helper) | `/dev-login` | CSR | stores token / user id in localStorage **and cookies** so SSR can read it | `app/dev-login/page.tsx` |

Shared: `components/RequestExchangeButton.tsx` (send request), `lib/server-auth.ts` (identity on the server), additions in `lib/api.ts` (types, `setSession`).

## 8. NestJS components
| Component | Matching Service | Exchange Requests Service |
|---|---|---|
| Modules | `app.module.ts`, `matching/matching.module.ts`, `skills-client/skills-client.module.ts` | `app.module.ts`, `requests/requests.module.ts`, `skills-client/skills-client.module.ts` |
| Controller | `matching.controller.ts` | `requests.controller.ts` |
| Services | `matching.service.ts`, `matching.engine.ts`, `skills-client.service.ts` | `requests.service.ts`, `request-events.service.ts`, `skills-client.service.ts` |
| DTOs | `query-matches.dto.ts` | `create-request.dto.ts`, `query-requests.dto.ts` |
| Guard | `common/guards/jwt-auth.guard.ts` (JWT, `@Public()`, dev bypass) | same |
| Interceptor | `ResponseInterceptor` (`{success,data}` + timing log) | same |
| Pipes | global `ValidationPipe` (whitelist, transform, forbidNonWhitelisted) | + `ParseObjectIdPipe` |
| Decorator | `@Public()` (used by `/matches/recommended`) | same file |
| Schema | `match.schema.ts` | `exchange-request.schema.ts` |

## 9. Authentication (shared task) — JWT & token validation
Same contract as Person 1: `Authorization: Bearer <JWT>` signed (HS256) with the team's `JWT_SECRET`, containing `sub`. The guard returns 401 for a missing, forged, expired or `sub`-less token. `DEV_BYPASS_AUTH=true` (local only) reads the user from `x-user-id`. The shared Authentication Service now issues real tokens through /api/auth/register and /api/auth/login. Frontend calls setSession({ token }) after successful authentication. See docs/AUTHENTICATION.md.

## 10. Integration
* **Person 1 – Skills Service (consumed):** Matching calls `GET /skills?type=offered|wanted&limit=200` (the service caps `limit` at 200, so the 200 newest skills of each type are matched); Exchange Requests calls `GET /skills/:id` to validate the skills and find the receiver. Both use a 5 s timeout and answer 503 when it is down.
* **Categories Service:** the frontend reads category names (`GET /categories`) for display and filters.
* **Reviews / Person 6:** not used here.



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Matching :3003]
  GW --> S2[Exchange Requests :3004]
  S1 --> DB1[(matching_db)]
  S2 --> DB2[(exchange_requests_db)]
  S1 -->|GET /skills, GET /skills/:id| TEAM[Skills Service (P1)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3003/api/docs and http://localhost:3004/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases matching_db and exchange_requests_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; SKILLS_SERVICE_URL. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **47/47 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: Reciprocal skill match and accepted exchange delivered over long polling.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person2 matching](evidence/screenshots/person2-matching.png)

![person2 accepted request](evidence/screenshots/person2-accepted-request.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.
