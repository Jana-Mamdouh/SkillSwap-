# SkillSwap — Person 3 Documentation: Session Booking & Availability

**Student:** _<your name>_  **ID:** _<your id>_  **GitHub:** _<repo link>_

## 1. Overview of my microservices
| Service | Port | Database | Purpose |
|---|---|---|---|
| **Bookings Service** | 3007 | `bookings_db` | Create a session booking, view upcoming sessions, view booking details, reschedule, cancel, mark as completed. Sends **webhooks** to the Availability Service. |
| **Availability Service** | 3008 | `availability_db` | Add / edit / delete time slots, view available slots, check slot availability, mark slots as reserved. **Receives the webhook** and updates the slot status automatically. |
| **API Gateway** (shared task) | 8080 | — | Initial setup & service routing: one front door `/api/<service>/...` that forwards to the right microservice. |

## 2. Architecture
```mermaid
flowchart LR
  FE[Next.js Frontend :3000] --> GW[API Gateway :8080]
  GW --> AV[Availability Service :3008]
  GW --> BK[Bookings Service :3007]
  GW --> BK
  GW --> AV
  GW --> OTHERS[Skills, Categories, Matching, Requests, Goals, Progress]
  BK --> BDB[(bookings_db)]
  AV --> ADB[(availability_db)]
  BK -->|GET /slots/:id| AV
  BK == WEBHOOK POST /webhooks/bookings ==> AV
  BK -->|GET /requests/:id| ER[Exchange Requests Service - Person 2]
  PS[Progress Tracking - Person 5] -->|GET /bookings?status=completed| BK
  FE -.JWT.-> AUTH[Authentication Service - team]
```
Both services verify the team's JWT with the same `JwtAuthGuard` (shared `JWT_SECRET`, user id = `sub`). The Bookings Service forwards the caller's token to the services it calls.

## 3. API endpoints
Success responses are `{ "success": true, "data": ... }`. 🔒 = token needed (or `x-user-id` when `DEV_BYPASS_AUTH=true`). Swagger: `:3007/api/docs`, `:3008/api/docs`.

### Bookings Service (`:3007`) — every route needs a user
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/bookings` | **Create session booking.** Body `{ slotId, exchangeRequestId?, skillTitle?, notes? }`. The provider is the owner of the slot (never taken from the body). |
| 🔒 GET | `/bookings?status=` | My sessions (as learner or provider), optional `scheduled` / `completed` / `cancelled` |
| 🔒 GET | `/bookings/upcoming` | **View upcoming sessions** (scheduled, not finished, soonest first) |
| 🔒 GET | `/bookings/:id` | **View booking details** (learner or provider only, else 403) |
| 🔒 PATCH | `/bookings/:id/reschedule` | **Reschedule.** Body `{ newSlotId }`: another free slot of the same provider (learner only) |
| 🔒 PATCH | `/bookings/:id/cancel` | **Cancel** (learner or provider) |
| 🔒 PATCH | `/bookings/:id/complete` | **Mark as completed** (learner or provider) |

### Availability Service (`:3008`)
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/slots` | **Add available time slot.** Body `{ startAt, endAt, skillTitle?, note? }` (ISO dates) |
| 🔒 GET | `/slots?ownerId=&status=&from=` | **View available time slots** (default: available and not started) |
| GET | `/slots/featured?limit=` | **Public.** The next free slots (Featured Learning Sessions page) |
| 🔒 GET | `/slots/mine` | All my slots, any status |
| 🔒 GET | `/slots/:id` | One slot |
| 🔒 GET | `/slots/:id/availability` | **Check slot availability** → `{ available, status, startAt, endAt, ownerId }` |
| 🔒 PATCH | `/slots/:id` | **Edit time slot** (owner only, only while available) |
| 🔒 DELETE | `/slots/:id` | **Delete time slot** (owner only, only while available) |
| 🔒 PATCH | `/slots/:id/reserve` | **Mark time slot as reserved** by hand (owner blocks it) |
| 🔒 PATCH | `/slots/:id/release` | Free a slot that the owner blocked by hand |
| POST | `/webhooks/bookings` | **WEBHOOK receiver.** Header `x-webhook-secret`. Body `{ event, bookingId, slotId, previousSlotId? }` |

Validation (pipes + service): a slot starts in the future, lasts 15 min – 8 h, and cannot overlap another slot of the same owner. You cannot book your own slot, a reserved slot, or a time when you already have a session. Errors: 400 invalid data · 401 no/invalid token · 403 not yours · 404 not found · 409 conflict (taken / overlapping / wrong status) · 503 another service is down.

### API Gateway (`:8080`) — shared task "Initial Setup & Service Routing"
| Gateway path | Forwards to |
|---|---|
| `/api/skills/*` | Skills Service `:3001/skills/*` |
| `/api/categories/*` | Categories Service `:3002/categories/*` |
| `/api/matches/*` | Matching Service `:3003/matches/*` |
| `/api/requests/*` | Exchange Requests Service `:3004/requests/*` |
| `/api/goals/*` | Learning Goals Service `:3005/goals/*` |
| `/api/progress/*` | Progress Tracking Service `:3006/progress/*` |
| `/api/bookings/*` | Bookings Service `:3007/bookings/*` |
| `/api/slots/*` | Availability Service `:3008/slots/*` |
| `GET /health` | The routing table and whether each service answers |

Method, query string, body and the `Authorization` header are forwarded untouched. A service that is down gives `502 Bad Gateway`; an unknown route gives `404`. The webhook route is **not** exposed (service-to-service only). Target URLs come from env vars (`SKILLS_SERVICE_URL`, …); the local ports are the defaults. To use it, set the frontend variables to e.g. `NEXT_PUBLIC_BOOKINGS_API_URL=http://localhost:8080/api`. (Authentication and error handling in the gateway belong to Person 4's shared task.)

## 4. Database schemas
**`availability_db` → `timeslots`**
| Field | Type | Notes |
|---|---|---|
| `ownerId` | string, indexed | the user who offers the time (token `sub`) |
| `startAt`, `endAt` | Date | UTC |
| `skillTitle`, `note` | string, optional | max 100 / 300 characters |
| `status` | `available` \| `reserved` | default `available` |
| `bookingId` | string, optional | set when a booking reserved it (empty when the owner blocked it by hand) |
| `createdAt`, `updatedAt` | Date | |

Indexes: `(ownerId, startAt)`, `(status, startAt)`.

**`bookings_db` → `bookings`**
| Field | Type | Notes |
|---|---|---|
| `learnerId` | string, indexed | the user who booked (token `sub`) |
| `providerId` | string, indexed | owner of the slot (read from the Availability Service) |
| `slotId` | string, indexed | the booked slot |
| `startAt`, `endAt`, `durationMinutes` | Date, Date, number | copied from the slot |
| `skillTitle`, `skillId` | string, optional | from the slot, the body, or the exchange request |
| `exchangeRequestId` | string, optional | an **accepted** request of Person 2 |
| `notes` | string (≤ 500) | |
| `status` | `scheduled` \| `completed` \| `cancelled` | default `scheduled` |
| `rescheduleCount` | number | |
| `cancelledBy`, `cancelledAt`, `completedAt` | optional | |

Indexes: `(learnerId, status, startAt)`, `(providerId, status, startAt)`.
The two services never read each other's database: they talk over HTTP.

## 5. Real-time feature — Webhooks
When a user **books, reschedules or cancels** a session, the **Bookings Service calls a webhook on the Availability Service**, which updates the time slot automatically (no page refresh, no polling).
```mermaid
sequenceDiagram
  participant U as User (browser)
  participant B as Bookings Service
  participant A as Availability Service
  U->>B: POST /bookings { slotId }
  B->>A: GET /slots/:id  (is it free? who owns it?)
  B->>B: save booking (scheduled)
  B->>A: POST /webhooks/bookings { event: booking.created }  + x-webhook-secret
  A->>A: slot available -> reserved (atomic)
  A-->>B: 200   (409 if somebody was faster -> booking is removed, user gets 409)
  B-->>U: 201 booking
```
| Event | What the Availability Service does |
|---|---|
| `booking.created` | `available → reserved` (atomic update; the same booking id again is accepted = safe retry) |
| `booking.cancelled` | `reserved → available` (only if reserved by that booking) |
| `booking.rescheduled` | reserves the **new** slot first; only if that worked frees the old one |
| `booking.completed` | nothing: a completed session keeps its slot |

Security: the webhook is protected by a shared secret (`WEBHOOK_SECRET`, header `x-webhook-secret`, compared in constant time). A JWT is **not** accepted there and the gateway does not route it. Because the reservation is one atomic MongoDB update, two people booking the same slot at the same moment can never both win. If the Availability Service is down, creating / rescheduling / cancelling a booking answers `503` and nothing is half-done.

## 6. Next.js pages & rendering
| Page | Route | Rendering | Why |
|---|---|---|---|
| **Book a Session** | `/book-session` | **CSR** (`'use client'`, data loaded in `useEffect`) | Depends on who is logged in and on slots that change all the time; also holds upcoming sessions and "My availability" |
| **Session Details** | `/sessions/[id]` | **SSR** (`dynamic = 'force-dynamic'`, `no-store`, identity from cookies) | Always shows the latest booking status and the slot status (proof that the webhook worked) |
| **Session Booking Guide** | `/booking-guide` | **SSG** (`dynamic = 'force-static'`) | Static instructions, built once |
| **Featured Learning Sessions** | `/featured-sessions` | **ISR** (`revalidate = 120`) | Public list of the next free slots, refreshed at most every 2 minutes |

Main layout (`app/layout.tsx`) has a "Sessions" group in the navigation. Shared helpers: `lib/api.ts` (Person 3 section), `components/SessionActions.tsx`.

## 7. NestJS components
| Building block | Where (both services unless noted) |
|---|---|
| **Module** | `AppModule`, `SlotsModule` (Availability), `BookingsModule`, `AvailabilityClientModule`, `RequestsClientModule` |
| **Controller** | `SlotsController`, `WebhooksController`, `BookingsController` |
| **Service** | `SlotsService`, `BookingsService`, `AvailabilityClient`, `RequestsClient` |
| **DTO** (class-validator) | `CreateSlotDto`, `UpdateSlotDto`, `QuerySlotsDto`, `FeaturedQueryDto`, `BookingWebhookDto`, `CreateBookingDto`, `RescheduleBookingDto`, `QueryBookingsDto` |
| **Pipe** | global `ValidationPipe` (whitelist, transform, forbidNonWhitelisted) and `ParseObjectIdPipe` |
| **Guard** | `JwtAuthGuard` (JWT, `@Public()` routes), `WebhookSecretGuard` (webhook secret) |
| **Interceptor** | `ResponseInterceptor` (wraps `{ success, data }`, logs duration) |
| **Schema** | `TimeSlot`, `Booking` (Mongoose) |
| API Gateway | `GatewayMiddleware` (proxy), `HealthController`, `routes.ts` (routing table) |

## 8. Integration with teammates' services
**Person 2 — Exchange Requests Service (I call it):** `POST /bookings` may contain an `exchangeRequestId`. The Bookings Service calls `GET {REQUESTS_SERVICE_URL}/requests/:id` (the caller's token is forwarded) and accepts it only if the request is **accepted** and is **between the learner and the owner of the slot**. The skill of the request becomes the session's skill. The "Book a Session" page lists my accepted requests with that person in a dropdown. If the other service answers 404 / 403 the booking is refused with the same error, if it is down: 503.
**Person 5 — Progress Tracking (calls me):** `GET /bookings?status=completed` and `GET /bookings/:id` return `{ _id, status, skillTitle, skillId, durationMinutes, completedAt }`. Completed sessions then count toward the learner's goal (+1 session, +minutes, +10 %). This is the contract documented in `DOCUMENTATION_PERSON5.md` §8; the real service replaces `scripts/mock-bookings-service.mjs`.
**Person 1 (optional):** `skillId` / `skillTitle` link a session to a skill.



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Bookings :3007]
  GW --> S2[Availability :3008]
  S1 --> DB1[(bookings_db)]
  S2 --> DB2[(availability_db)]
  S1 -->|GET /requests/:id| TEAM[Exchange Requests (P2)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3007/api/docs and http://localhost:3008/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases bookings_db and availability_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; AVAILABILITY_SERVICE_URL; REQUESTS_SERVICE_URL; WEBHOOK_SECRET. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **55/55 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: Booking creation reserves the slot via webhook; cancellation releases it; completed session becomes available to P5/P6.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person3 session details](evidence/screenshots/person3-session-details.png)

![person3 availability](evidence/screenshots/person3-availability.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.
