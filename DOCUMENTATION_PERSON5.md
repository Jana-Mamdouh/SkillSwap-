# SkillSwap — Person 5 Documentation: Learning Goals & Progress Tracking

**Student:** _<your name>_  **ID:** _<your id>_  **GitHub:** _<repo link>_

## 1. Overview of my microservices
| Service | Port | Database | Purpose |
|---|---|---|---|
| **Learning Goals Service** | 3005 | `learning_goals_db` | Create / edit / delete learning goals, set the target completion date, add milestones, view goals, public "popular goals". |
| **Progress Tracking Service** | 3006 | `progress_tracking_db` | Record progress, mark milestones completed, update the completion percentage, record completed sessions, progress history, learning statistics. Real-time with **Server-Sent Events (SSE)**. |

## 2. Architecture
```mermaid
flowchart LR
  FE[Next.js Frontend :3000] --> GW[API Gateway :8080]
  GW -->|REST| GS[Learning Goals Service :3005]
  GW -->|REST + SSE EventSource| PS[Progress Tracking Service :3006]
  GS --> GDB[(learning_goals_db)]
  PS --> PDB[(progress_tracking_db)]
  PS -->|GET /goals/:id, PATCH /goals/:id/status| GS
  GS -->|DELETE /progress/goals/:id| PS
  PS -->|GET /bookings?status=completed , GET /bookings/:id| BK[Bookings Service :3007 - Person 3]
  FE -.JWT.-> AUTH[Authentication Service - team]
  FE -->|categories names| CS[Categories Service - Person 1]
```
Both services verify the team's JWT with the same `JwtAuthGuard` (shared `JWT_SECRET`, user id = `sub`). Browser calls may go through the API Gateway: only the `NEXT_PUBLIC_GOALS_API_URL` / `NEXT_PUBLIC_PROGRESS_API_URL` values change.

## 3. API endpoints
Success responses are `{ "success": true, "data": ... }`. 🔒 = token needed (or `x-user-id` when `DEV_BYPASS_AUTH=true`). Swagger: `:3005/api/docs`, `:3006/api/docs`.

### Learning Goals Service (`:3005`)
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/goals` | Create a goal. Body `{ title, skillTitle, description?, skillId?, categoryId?, targetDate?, milestones?: [{title}] }` |
| 🔒 GET | `/goals?status=` | View my goals |
| GET | `/goals/popular?limit=` | **Public.** Most popular skills being learned |
| 🔒 GET | `/goals/:id` | One goal with milestones (owner only) |
| 🔒 PATCH | `/goals/:id` | Edit title / description / skill / category / date |
| 🔒 DELETE | `/goals/:id` | Delete goal (+ its progress in the Progress Service) |
| 🔒 PATCH | `/goals/:id/target-date` | Set target completion date (`{targetDate}` or `null` to remove) |
| 🔒 PATCH | `/goals/:id/status` | `active` / `completed` / `paused` |
| 🔒 GET / POST | `/goals/:id/milestones` | View / add milestones |
| 🔒 PATCH / DELETE | `/goals/:id/milestones/:milestoneId` | Rename-reorder / delete a milestone |

Example `POST /goals`
```json
{ "title": "Learn Python in 3 months", "skillTitle": "Python", "targetDate": "2027-03-01",
  "milestones": [ { "title": "Basics" }, { "title": "Build a project" } ] }
```
→ `201`
```json
{ "success": true, "data": { "_id": "6761…", "ownerId": "alice", "title": "Learn Python in 3 months", "skillTitle": "Python",
  "status": "active", "targetDate": "2027-03-01T00:00:00.000Z",
  "milestones": [ { "_id": "6761…a1", "title": "Basics", "order": 0 }, { "_id": "6761…a2", "title": "Build a project", "order": 1 } ] } }
```
Example `GET /goals/popular` → `{ "success": true, "data": [ { "skillTitle": "Python", "learners": 3, "activeGoals": 2, "completedGoals": 1 } ] }`

Rules: the owner is always the token's `sub` (never the body); target date cannot be in the past (400); at most 30 milestones; another user's goal → 403; unknown → 404; bad id → 400.

### Progress Tracking Service (`:3006`) — every route needs a user
| Method | Path | Purpose |
|---|---|---|
| POST | `/progress/goals/:goalId/entries` | **Record learning progress** `{ note, minutes? }` |
| PATCH | `/progress/goals/:goalId/percentage` | **Update completion percentage** `{ percentage 0-100, note? }` |
| POST | `/progress/goals/:goalId/milestones/:milestoneId/complete` | **Mark milestone completed** |
| DELETE | `/progress/goals/:goalId/milestones/:milestoneId/complete` | Re-open a milestone |
| POST | `/progress/goals/:goalId/sessions` | **Record a completed session** `{ bookingId?, minutes?, note? }` |
| POST | `/progress/sessions/sync` | **Integration:** count my completed Bookings `{ goalId? }` |
| GET | `/progress/goals/:goalId` | Current progress of a goal |
| GET | `/progress/goals/:goalId/history?type=&limit=` | **Progress history** (newest first) |
| GET | `/progress/me` | Progress of all my goals |
| GET | `/progress/stats` | **Learning statistics** |
| GET | `/progress/stream` | **SSE real-time stream** (see §5) |
| DELETE | `/progress/goals/:goalId` | Delete progress + history (called by the Goals Service) |

Example `POST /progress/goals/<id>/milestones/<mid>/complete` → `201`
```json
{ "success": true, "data": {
  "progress": { "goalId": "…", "percentage": 25, "completedMilestoneIds": ["<mid>"], "totalMilestones": 4, "completedSessions": 0, "totalMinutes": 0 },
  "entry": { "type": "milestone", "milestoneTitle": "Basics", "note": "Completed: Basics", "percentage": 25 } } }
```
Example `GET /progress/stats`
```json
{ "success": true, "data": { "goalsTracked": 2, "goalsCompleted": 1, "averagePercentage": 62, "milestonesCompleted": 5,
  "sessionsCompleted": 4, "totalMinutes": 210, "lastActivityAt": "2026-12-19T10:00:00.000Z",
  "last7Days": [ { "date": "2026-12-13", "count": 0 }, "…", { "date": "2026-12-19", "count": 3 } ] } }
```
**Percentage rules (simple, no AI):** completing a milestone raises the percentage to *completed ÷ total milestones* if higher; every completed session adds **+10 %** (max 100); a manual update sets the exact value; the percentage never drops because of a new milestone/session (re-opening a milestone recalculates from milestones and sessions). At 100 % the goal becomes `completed`; if it drops below 100 it becomes `active` again. Code: `progress.rules.ts`.
Errors: milestone twice → 409; unknown milestone → 404; booking not completed → 400; booking already counted → 409; someone else's goal → 403; Bookings/Goals Service down → 503.

## 4. Database schemas
**learning_goals_db → `learninggoals`**
| Field | Type | Notes |
|---|---|---|
| `ownerId` | String | token `sub`, indexed |
| `title` | String 3-120 | |
| `description` | String ≤ 1000 | |
| `skillTitle` | String ≤ 80 | skill to learn; used for popular goals and for matching Bookings |
| `skillId`, `categoryId` | String (optional) | links to Person 1's Skills / Categories |
| `targetDate` | Date (optional) | |
| `status` | `active` \| `completed` \| `paused` | indexed |
| `milestones[]` | `{ _id, title ≤ 120, order }` | embedded |
| `createdAt`, `updatedAt` | Date | |

**progress_tracking_db → `goalprogresses`** (current state, unique `(userId, goalId)`): `userId`, `goalId`, `goalTitle`, `skillTitle`, `percentage` (0-100), `completedMilestoneIds[]`, `totalMilestones`, `completedSessions`, `totalMinutes`, `lastActivityAt`, `completedAt`, timestamps.

**progress_tracking_db → `progressentries`** (history, one row per change): `userId`, `goalId`, `type` (`note`\|`percentage`\|`milestone`\|`session`), `note` ≤ 500, `percentage` (after the change), `milestoneId`, `milestoneTitle`, `bookingId`, `minutes`, `createdAt`. A **unique partial index** `(userId, bookingId)` guarantees one Booking is never counted twice.

## 5. Real-time feature — Server-Sent Events (SSE)
* **Goal:** the **progress bar and the Learning Dashboard update automatically** whenever the user's progress changes — also when the change happens in another tab, or a completed Booking is counted.
* **Why SSE:** updates flow only server → browser, so a plain one-way, auto-reconnecting HTTP stream is enough (no WebSocket protocol), and it avoids the wasted requests of polling.
* **Where:** server `progress.controller.ts` (`@Sse('stream')`), `progress-events.service.ts` (pub/sub), `progress.service.ts` (`commit` publishes); client `frontend/app/learning-dashboard/page.tsx` (`new EventSource(...)`) and `components/GoalCard.tsx`.
* **Event flow:**
  1. The dashboard opens `GET /progress/stream?access_token=<jwt>` (`EventSource` cannot send headers, so the guard also accepts the token in the query; local mode: `?userId=`).
  2. The server answers `text/event-stream` and sends a **`snapshot`** event (all my progress + statistics).
  3. The user ticks a milestone / records progress / a Booking is synced → `ProgressService.commit` saves the history row and current progress, then `ProgressEvents.publish(userId, event)`.
  4. Every open stream of **that user** receives a **`progress`** event `{ type, goalId, progress, stats, at }`; the page replaces that goal's progress and the statistics → the bar moves without any refresh.
  5. A **`heartbeat`** every 20 s keeps proxies from closing the connection; if the connection drops `EventSource` reconnects by itself and the new `snapshot` re-syncs everything.
* **Event types:** `progress_recorded`, `percentage_updated`, `milestone_completed`, `milestone_reopened`, `session_recorded`, `sessions_synced`, `goal_removed`.
* **How to test:** open `/learning-dashboard` as *alice* in two browser tabs; tick a milestone in tab A → the bar and statistics in tab B move immediately (DevTools → Network → `stream` shows the open `text/event-stream`). API only: `curl -N "http://localhost:3006/progress/stream?userId=alice"` in one terminal, then `curl -X PATCH -H "x-user-id: alice" -H "Content-Type: application/json" -d '{"percentage":40}' http://localhost:3006/progress/goals/<goalId>/percentage` in another. Automatic check: `node scripts/smoke-test-person5.mjs`.

## 6. Next.js pages & rendering
| Page | Route | Rendering | Reason | File |
|---|---|---|---|---|
| My Learning Dashboard | `/learning-dashboard` | **CSR** (`'use client'`) | editing goals, ticking milestones and the live SSE stream all run in the browser | `app/learning-dashboard/page.tsx` (+ `components/GoalCard.tsx`) |
| Learning Goal Details | `/learning-goals/[id]` | **SSR** (`force-dynamic`, identity from cookies, `no-store`) | always the latest goal data, milestones and history of the logged-in user | `app/learning-goals/[id]/page.tsx` |
| Learning Tips | `/learning-tips` | **SSG** (`force-static`) | fixed educational content, built once | `app/learning-tips/page.tsx` |
| Popular Learning Goals | `/popular-goals` | **ISR** (`revalidate = 120`) | same list for everybody, regenerated periodically | `app/popular-goals/page.tsx` |

Shared task — **Next.js Frontend initial setup & main layout:** `app/layout.tsx` (grouped navigation + footer used by every page), `app/globals.css`, `lib/api.ts` (API base URLs, types, `authFetch`, `setSession`, `streamUrl`), `lib/server-auth.ts`.

## 7. NestJS components
| Component | Learning Goals Service | Progress Tracking Service |
|---|---|---|
| Modules | `app.module.ts`, `goals/goals.module.ts`, `progress-client/progress-client.module.ts` | `app.module.ts`, `progress/progress.module.ts`, `goals-client/goals-client.module.ts`, `bookings-client/bookings-client.module.ts` |
| Controller | `goals/goals.controller.ts` | `progress/progress.controller.ts` |
| Services | `goals/goals.service.ts`, `progress-client/progress-client.service.ts` | `progress/progress.service.ts`, `progress/progress-events.service.ts`, `progress/progress.rules.ts`, `goals-client/goals-client.service.ts`, `bookings-client/bookings-client.service.ts` |
| DTOs | `dto/create-goal.dto.ts`, `dto/update-goal.dto.ts`, `dto/goal-misc.dto.ts` | `dto/progress.dto.ts` |
| Guard | `common/guards/jwt-auth.guard.ts` (JWT, `@Public()`, `?access_token=`, dev bypass) | same |
| Interceptor | `common/interceptors/response.interceptor.ts` (`{success,data}` + timing log) | same (passes the SSE stream through untouched) |
| Pipes | global `ValidationPipe` (whitelist, transform, forbidNonWhitelisted) + `common/pipes/parse-object-id.pipe.ts` | same |
| Decorator | `common/decorators/public.decorator.ts` (`/goals/popular`) | same file |
| Schemas | `goals/goal.schema.ts` | `progress/progress.schema.ts` |

## 8. Integration with teammates' services
**Person 3 — Bookings Service (consumed by Progress Tracking):** completed sessions count toward the learner's progress.
Contract I need from Person 3 (both routes act for the caller; `Authorization: Bearer` / `x-user-id` is forwarded):
```
GET {BOOKINGS_SERVICE_URL}/bookings?status=completed  ->  { "success": true, "data": [ booking, ... ] }   (caller's own bookings)
GET {BOOKINGS_SERVICE_URL}/bookings/:id               ->  { "success": true, "data": booking }
booking = { "_id", "status": "completed", "skillTitle"?, "skillId"?, "durationMinutes"?, "completedAt"? }
```
Field names are read tolerantly (`bookings-client.service.ts → normalize`: `skillTitle`/`skill.title`, `durationMinutes`/`duration`, …). **Flow:** `POST /progress/sessions/sync` (dashboard button "Count my completed sessions") lists completed bookings, skips those already counted, attaches each to the goal learning the same skill (same `skillId`, or same title ignoring case; active goals first) → +1 session, +minutes, +10 % → SSE push. `POST /progress/goals/:id/sessions { bookingId }` validates one booking (must be completed, 404/403/503 mapped). The real Bookings Service (`bookings-service`, port 3007, see `DOCUMENTATION_PERSON3.md`) follows this contract; before it is running, `node scripts/mock-bookings-service.mjs` (port 3007) can stand in for testing.
**Person 1 (optional):** goals may reference a `skillId` / `categoryId`; the popular-goals page shows category names from the Categories Service.
**Internal (my two services):** Progress → Goals (`GET /goals/:id` ownership + milestones, `PATCH /goals/:id/status`), Goals → Progress (`DELETE /progress/goals/:id` on goal deletion).



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Learning Goals :3005]
  GW --> S2[Progress Tracking :3006]
  S1 --> DB1[(learning_goals_db)]
  S2 --> DB2[(progress_tracking_db)]
  S2 -->|GET /bookings?status=completed| TEAM[Bookings Service (P3)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3005/api/docs and http://localhost:3006/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases learning_goals_db and progress_tracking_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; PROGRESS_SERVICE_URL; GOALS_SERVICE_URL; BOOKINGS_SERVICE_URL. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **62/62 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: SSE snapshot and progress push; completed booking recorded once in learning progress.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person5 sse dashboard](evidence/screenshots/person5-sse-dashboard.png)

![person5 goal details](evidence/screenshots/person5-goal-details.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.
