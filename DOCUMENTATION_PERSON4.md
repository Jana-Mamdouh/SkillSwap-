# SkillSwap — Person 4 Documentation: Communication & Live Chat

**Student:** _<your name>_  **ID:** _<your id>_  **GitHub:** _<repo link>_

## 1. Overview of my microservices
| Service | Port | Database | Purpose |
|---|---|---|---|
| **Conversations Service** | 3011 | `conversations_db` | Create conversations (direct chat after an **accepted** exchange request, or group discussions), list my conversations, details, archive / unarchive (per user), manage participants, public community discussions. |
| **Messages Service** | 3012 | `messages_db` | Send messages, message history (paginated), delete (soft), mark as read, unread counter. Hosts the **WebSocket** live chat (Socket.IO namespace `/chat`, same port). |
| **API Gateway** (shared task) | 8080 | — | My part: **authentication & error handling** at the gateway (`api-gateway/src/auth/`, `api-gateway/src/errors/`), added to Person 3's NestJS gateway. |

Text messages only — no voice, video or files.

## 2. Architecture
```mermaid
flowchart LR
  FE[Next.js Frontend :3000] -->|REST| GW[API Gateway :8080<br/>auth + errors]
  FE -->|WebSocket /chat| MS
  GW --> CS[Conversations Service :3011]
  GW --> MS[Messages Service :3012]
  GW --> OTHERS[Skills / Requests / ... services]
  CS -->|GET /requests/:id<br/>with the caller's token| RS[Exchange Requests Service :3004 - Person 2]
  MS -->|GET /conversations/:id<br/>who may read / write| CS
  MS -->|POST /conversations/:id/activity<br/>x-internal-key| CS
  CS --> CDB[(conversations_db)]
  MS --> MDB[(messages_db)]
```
* **Conversations → Exchange Requests (Person 2):** a direct conversation can only be created for an exchange request that is `accepted`. The Conversations Service calls `GET /requests/:id` **with the caller's own credentials**, so Person 2's service itself proves the caller is the sender or receiver.
* **Messages → Conversations:** before reading / writing, the Messages Service asks who the participants are (cached 5 s). After each message it tells the Conversations Service the "last message" (used for the preview and to sort the list), using a shared `INTERNAL_API_KEY`. This internal route is blocked by the gateway.

## 3. API endpoints
Success responses: `{ "success": true, "data": ... }`. Errors: `{ "success": false, "statusCode", "error", "message", "path", "timestamp" }`.
🔒 = token needed (or `x-user-id` when `DEV_BYPASS_AUTH=true`). Swagger: `:3011/api/docs`, `:3012/api/docs`.

### Conversations Service (`:3011`)
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/conversations` | Create. `{ exchangeRequestId }` → direct chat (201 new / 200 already existed). `{ title, description?, participantIds?, isPublic? }` → group |
| 🔒 GET | `/conversations?archived=&type=&q=` | My conversations, latest activity first. Archived ones only with `archived=true` |
| GET | `/conversations/public?limit=` | Public community discussions (no token) |
| GET | `/conversations/:id` | Details — participants only; anyone for a public discussion |
| 🔒 GET | `/conversations/by-request/:exchangeRequestId` | The chat of an exchange request (or `null`) |
| 🔒 PATCH | `/conversations/:id/archive` · `/unarchive` | Archive for **me only** |
| 🔒 POST | `/conversations/:id/participants` `{ userId }` | Add a participant (group creator only) |
| 🔒 DELETE | `/conversations/:id/participants/:userId` | Remove (creator) or leave (own id) |
| 🔒 POST | `/conversations/:id/join` | Join a public discussion |
| POST | `/conversations/:id/activity` | **Internal** (header `x-internal-key`), called by the Messages Service |

Rules: one chat per exchange request (unique index — if both users press "start" at the same moment only one is created); only `accepted` requests (pending/rejected/cancelled → 400); outsider → 403; direct chats always have exactly 2 participants (add / leave → 400, archive instead); the creator cannot be removed; private groups cannot be joined (403).

### Messages Service (`:3012`)
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/messages` `{ conversationId, content }` | Send (participants only, 1–2000 chars, trimmed). Also pushed live to the WebSocket |
| GET | `/messages/conversation/:conversationId?before=&limit=` | History, oldest first, `{ messages, hasMore }`. Participants only; anyone for a public discussion |
| 🔒 DELETE | `/messages/:id` | Delete my own message (stays as "message deleted", text erased) |
| 🔒 PATCH | `/messages/:id/read` | Mark one message as read |
| 🔒 PATCH | `/messages/conversation/:conversationId/read` | Mark the whole conversation as read |
| 🔒 GET | `/messages/unread-count` | `{ total, byConversation: { <conversationId>: n } }` |

## 4. Database schemas
**conversations_db → `conversations`**
| Field | Type | Notes |
|---|---|---|
| `type` | `direct` \| `group` | |
| `title`, `description` | String | groups |
| `isPublic` | Boolean | groups only; listed on Community Discussions |
| `participants` | [String] | user ids (token `sub`), indexed |
| `createdBy` | String | group admin |
| `exchangeRequestId` | String | unique (sparse) — link to Person 2's request |
| `skillTitle` | String | e.g. "Guitar ⇄ Spanish", copied from the request |
| `archivedBy` | [String] | per-user archive |
| `lastMessage` | `{ messageId, senderId, text (120 chars), at }` | preview |
| `lastActivityAt` | Date | sort key, indexed |

**messages_db → `messages`**
| Field | Type | Notes |
|---|---|---|
| `conversationId` | String | indexed with `createdAt` |
| `senderId` | String | |
| `content` | String | max 2000, erased when deleted |
| `recipients` | [String] | the other participants when sent — for them the message is "unread" |
| `readBy` | [String] | sender included automatically |
| `deleted`, `deletedAt` | Boolean, Date | soft delete |

Unread count = `{ recipients: me, readBy: { $ne: me }, deleted: false }` grouped by conversation (MongoDB aggregation).

## 5. Real-time feature — WebSockets
The Live Chat page opens **one** Socket.IO connection (`io('<messages service>/chat', { auth: { token } })`, WebSocket transport only). The user is authenticated **once in the handshake** (same JWT rules as HTTP; dev mode: `auth: { userId }`). The server puts the socket in a private room `user:<id>`, and in `conv:<id>` when the user opens a conversation (after checking access).

| Client → server (with acknowledgement `{ok, ...}` / `{ok:false, status, error}`) | Server → clients |
|---|---|
| `conversation:join {conversationId}` / `conversation:leave` | `message:new` (to the conversation room) |
| `message:send {conversationId, content}` | `message:deleted {_id, conversationId}` |
| `message:read {conversationId}` | `message:read {conversationId, userId, readAt}` → "✓✓ Seen" |
| `message:delete {messageId}` | `typing {conversationId, userId, isTyping}` |
| `typing {conversationId, isTyping}` | `unread:changed` (to `user:<id>` → refresh the menu badge) |

Flow: Alice sends → saved in `messages_db` → broadcast `message:new` to `conv:<id>` → Bob's page appends it **immediately** (measured ≈ 230 ms with Atlas), no refresh, no polling. Messages sent through REST are pushed the same way. After a disconnect, Socket.IO reconnects automatically and the page re-joins the open conversation.

**Why WebSockets here:** chat is two-way and frequent; a persistent connection avoids opening an HTTP request for every message and lets the server push instantly (unlike short / long polling).

## 6. Next.js pages & rendering
| Page | Route | Rendering | Why |
|---|---|---|---|
| Live Chat | `/live-chat?c=<id>` | **CSR** (`'use client'`) | Send/receive over the WebSocket, typing, seen, delete, archive, participants |
| My Conversations | `/conversations` | **SSR** (`dynamic = 'force-dynamic'`) | Latest conversations + unread counts of the visitor (identity from cookies), accepted exchanges without a chat |
| Communication Guidelines | `/communication-guidelines` | **SSG** (`force-static`) | Fixed text |
| Public Community Discussions | `/community-discussions` | **ISR** (`revalidate = 60`) | Public discussions + last 3 messages; the same for everybody, refreshed every minute |

Also: `components/StartConversationButton.tsx` (used on Exchange Requests and My Conversations), `components/UnreadBadge.tsx` (red counter in the menu, updated by `unread:changed`), `components/NewDiscussionForm.tsx`, `lib/chat-socket.ts` (one shared socket per tab).

## 7. NestJS components
| Kind | Where | What |
|---|---|---|
| Guard | `common/guards/jwt-auth.guard.ts` | JWT check (`sub` = user id), `@Public()` routes; keeps the caller's credentials in `req.authHeaders` for service-to-service calls |
| Pipe | `ValidationPipe` (global) + `ParseObjectIdPipe` | DTO validation / whitelist; invalid ids → 400 |
| Interceptor | `common/interceptors/response.interceptor.ts` | `{ success, data }` + request timing log |
| Exception filter | `common/filters/all-exceptions.filter.ts` | One error shape, Mongo down → 503, 5xx logged without leaking details |
| WebSocket gateway | `messages/chat.gateway.ts` | Socket.IO events, rooms, error acks |
| Clients | `requests-client/`, `conversations-client/` | Calls to Person 2's service and between my two services (timeouts → 503; reading a conversation is retried once) |

## 8. API Gateway — Authentication & Error Handling (shared task)
Person 3 built the gateway (NestJS, routing table and proxy). My part adds authentication and error handling to it, plus the routes of my two services and the forwarding of the live-chat WebSocket (`/socket.io` -> Messages Service). Every `NEXT_PUBLIC_*_API_URL` can be `http://localhost:8080/api`, and `NEXT_PUBLIC_CHAT_SOCKET_URL` can be `http://localhost:8080`.

**Authentication (`src/auth/gateway-auth.middleware.ts`)**
* invalid / expired token → **401** ("Your session has expired, please log in again"), even on public routes
* POST / PUT / PATCH / DELETE without a token → 401; protected GET routes (`protectedGet` in `src/gateway/routes.ts`) → 401; Person 5's SSE stream may send its token as `?access_token=`
* valid token → forwarded unchanged + `x-user-id: <sub>`; a client-sent `x-user-id` is **removed** (cannot be faked) unless `DEV_BYPASS_AUTH=true`
* internal routes (`/api/conversations/:id/activity`) → 404, never forwarded

**Error handling (`src/errors/`, `src/gateway/gateway.middleware.ts`)** — every failure has the same shape:
```json
{ "success": false, "statusCode": 502, "error": "Bad Gateway", "message": "skills-service is unavailable",
  "path": "/api/skills", "timestamp": "2026-12-21T10:00:00.000Z", "requestId": "8f0c…" }
```
* unknown route → 404 · service down → **502** with the service name · service too slow → **504** (default 60 s, longer than Person 2's 25 s long poll)
* 4xx / 5xx JSON answers of the services are normalised into the same shape (the service's `message` is kept)
* every request gets an `x-request-id` (returned to the browser, sent to the service, printed in the logs)
* successful answers are **streamed untouched** (long polling and Person 5's SSE keep working)
* `GET /health` shows which services are up

## 9. Integration
* **Person 2 – Exchange Requests (I call it):** `GET /requests/:id` (sender/receiver only, so I forward the user's token). Only `status: "accepted"` creates a chat. UI: a **"💬 Start conversation"** button on accepted requests in `/exchange-requests` (one line added to Person 2's page) and a box "Accepted exchanges — start talking" on `/conversations`.
* **Person 3 – API Gateway:** my auth and error handling run inside it; new services are added in `api-gateway/src/gateway/routes.ts`.
* **Person 5 – ports:** 3005 / 3006 belong to Learning Goals / Progress Tracking, so my services use 3011 / 3012.
* **Everyone – Auth:** same `JWT_SECRET`, user id = `sub`, same `x-user-id` dev mode.



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Conversations :3011]
  GW --> S2[Messages :3012]
  S1 --> DB1[(conversations_db)]
  S2 --> DB2[(messages_db)]
  S1 -->|GET /requests/:id| TEAM[Exchange Requests (P2)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3011/api/docs and http://localhost:3012/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases conversations_db and messages_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; REQUESTS_SERVICE_URL; CONVERSATIONS_SERVICE_URL; INTERNAL_API_KEY; MONGODB_DB. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **45/45 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: An accepted exchange creates a conversation and a WebSocket message reaches its partner.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person4 chat](evidence/screenshots/person4-chat.png)

![person4 conversations](evidence/screenshots/person4-conversations.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.
