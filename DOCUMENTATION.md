# SkillSwap — Person 1 Documentation: Skill Management

**Student:** _<your name>_  **ID:** _<your id>_  **GitHub:** _<repo link>_

## 1. Overview of my microservices
| Service | Port | Database | Purpose |
|---|---|---|---|
| **Skills Service** | 3001 | `skills_db` | Users add / edit / delete skills they **offer** (can teach) or **want** (to learn), with a level (Beginner / Intermediate / Advanced). Supports view-all, search and filter. Powers the Explore short-polling. |
| **Categories Service** | 3002 | `categories_db` | Create / edit / delete / view categories and view the skills of a category (by calling the Skills Service). Refuses to delete a category that still has skills. |

## 2. Architecture
```mermaid
flowchart LR
  FE[Next.js Frontend] -->|via API Gateway| GW[API Gateway - team]
  FE -.local / direct.-> SK
  GW --> AUTH[Authentication Service - team]
  GW --> SK[Skills Service :3001]
  GW --> CAT[Categories Service :3002]
  SK --> SDB[(skills_db)]
  CAT --> CDB[(categories_db)]
  CAT -->|GET /skills/count, /skills/filter| SK
  SK -->|GET /reviews/user/:id/summary| REV[Reviews Service - Person 6]
  MATCH[Matching Service - Person 2 :3003] -->|GET /skills| SK
```
JWT issued by the Authentication Service is verified in each of my services by `JwtAuthGuard` (shared `JWT_SECRET`).

## 3. API endpoints
All success responses: `{ "success": true, "data": ... }` (added by `ResponseInterceptor`). Errors use Nest's standard `{statusCode, message, error}`. 🔒 = needs token (or `x-user-id` in dev mode).

### Skills Service (`:3001`) — Swagger at `/api/docs`
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/skills` | Add a skill (owner = token `sub`) |
| GET | `/skills` | View all skills (query: `level,type,categoryId,ownerId,q,limit`) |
| 🔒 GET | `/skills/mine` | Skills of the logged-in user |
| GET | `/skills/search?q=` | Search title/description (partial, case-insensitive) |
| GET | `/skills/filter?level=&type=&categoryId=` | Filter skills |
| GET | `/skills/recent?since=ISO` | Skills created after `since` (polling) |
| GET | `/skills/count?categoryId=` | Count skills in a category (used by Categories Service) |
| GET | `/skills/:id` | Skill details |
| 🔒 PATCH | `/skills/:id` | Edit skill — **owner only** (403 otherwise) |
| 🔒 DELETE | `/skills/:id` | Delete skill — **owner only** |

Example — `POST /skills`
```json
{ "title": "Python", "description": "I can teach Python fundamentals", "categoryId": "665f1c2e8a1b2c3d4e5f6a7b", "level": "Advanced", "type": "offered" }
```
→ `201`
```json
{ "success": true, "data": { "_id": "6660...", "title": "Python", "description": "I can teach Python fundamentals", "categoryId": "665f1c2e8a1b2c3d4e5f6a7b", "ownerId": "user123", "level": "Advanced", "type": "offered", "createdAt": "2026-12-11T10:00:00.000Z", "updatedAt": "2026-12-11T10:00:00.000Z" } }
```
Example — `GET /skills/recent?since=2026-12-11T10:00:00.000Z` → `{ "success": true, "data": [ { ...newer skills... } ] }`
Example — `GET /skills/count?categoryId=665f...` → `{ "success": true, "data": { "categoryId": "665f...", "count": 3 } }`

### Categories Service (`:3002`) — Swagger at `/api/docs`
| Method | Path | Purpose |
|---|---|---|
| 🔒 POST | `/categories` | Create category (409 if the name exists) |
| GET | `/categories` | View all categories (sorted by name) |
| GET | `/categories/:id` | One category |
| 🔒 PATCH | `/categories/:id` | Edit category |
| 🔒 DELETE | `/categories/:id` | Delete — 409 if skills still use it, 503 if Skills Service is unreachable |
| GET | `/categories/:id/skills` | View skills of a category (calls Skills Service) |

Example — `POST /categories` `{ "name": "Programming", "description": "Programming and software development skills" }`
→ `{ "success": true, "data": { "_id": "665f...", "name": "Programming", "description": "...", "createdAt": "...", "updatedAt": "..." } }`

## 4. Database schemas
**skills_db → `skills`**
| Field | Type | Notes |
|---|---|---|
| `_id` | ObjectId | |
| `title` | String | required, ≤ 80 |
| `description` | String | required, ≤ 1000 |
| `categoryId` | String | required, indexed (the `_id` of a category) |
| `ownerId` | String | required, indexed (JWT `sub`) |
| `level` | String | `Beginner` \| `Intermediate` \| `Advanced` |
| `type` | String | `offered` \| `wanted`, indexed |
| `createdAt`, `updatedAt` | Date | automatic; index on `createdAt` |

**categories_db → `categories`**: `_id`, `name` (String, required, unique, ≤ 60), `description` (String, required, ≤ 500), `createdAt`, `updatedAt`.

## 5. Real-time feature — HTTP short polling
* **Method:** HTTP short polling. **Why:** the Explore page only needs "new skills appear within a few seconds"; short polling is the simplest method, works through any proxy / serverless host and needs no persistent connection.
* **Where:** `frontend/components/ExplorePolling.tsx`, interval 5 000 ms.
* **Event flow:** Explore page loads (ISR HTML with the first list) → every 5 s the browser sends `GET /skills/recent?since=<newest createdAt it already has>` → Skills Service returns only newer skills (`createdAt > since`) → the component prepends them (de-duplicated) and shows a green **New** badge. With filters active, it re-fetches the filtered list instead. The page shows "last check HH:MM:SS".
* **How to test:** open `/explore-skills` in tab A (DevTools → Network shows a `recent` request every 5 s). In tab B open `/manage-my-skills` and add a skill. Within ≤ 5 s it appears in tab A without a refresh. API-only: call `GET /skills/recent?since=<time before creating a skill>`.

## 6. Next.js pages & rendering
| Page | Route | Rendering | Reason | File |
|---|---|---|---|---|
| Manage My Skills | `/manage-my-skills` | **CSR** (`'use client'`) | user adds / edits / deletes their own skills in the browser | `app/manage-my-skills/page.tsx` |
| Skill Details | `/skills/[id]` | **SSR** (`dynamic='force-dynamic'`, `no-store`) | always show the latest details + owner rating | `app/skills/[id]/page.tsx` |
| Skill Categories Guide | `/skill-categories-guide` | **SSG** (`dynamic='force-static'`) | static informational content | `app/skill-categories-guide/page.tsx` |
| Explore Skills | `/explore-skills` | **ISR** (`revalidate = 60`) | list regenerated at most every 60 s; polling adds live updates | `app/explore-skills/page.tsx` |
| Categories (extra) | `/manage-categories` | CSR | CRUD for the Categories Service | `app/manage-categories/page.tsx` |

## 7. NestJS components (both services)
| Component | Skills Service | Categories Service |
|---|---|---|
| Module | `src/app.module.ts`, `src/skills/skills.module.ts` | `src/app.module.ts`, `src/categories/categories.module.ts` |
| Controller | `src/skills/skills.controller.ts` | `src/categories/categories.controller.ts` |
| Service | `src/skills/skills.service.ts` | `src/categories/categories.service.ts` |
| DTO | `src/skills/dto/create-skill.dto.ts`, `update-skill.dto.ts`, `query-skills.dto.ts`, `recent-skills.dto.ts` | `src/categories/dto/create-category.dto.ts`, `update-category.dto.ts` |
| Guard | `src/common/guards/jwt-auth.guard.ts` (JWT check, `@Public()` support, dev bypass) | same file in its own `src/common/guards/` |
| Interceptor | `src/common/interceptors/response.interceptor.ts` (wraps `{success,data}` + logs duration) | same |
| Pipes | global `ValidationPipe` in `src/main.ts` (whitelist, transform, forbidNonWhitelisted) + custom `src/common/pipes/parse-object-id.pipe.ts` | same |
| Custom decorator | `src/common/decorators/public.decorator.ts` | same |
| Schema | `src/skills/skill.schema.ts` | `src/categories/category.schema.ts` |

## 8. Integration with teammates
* New endpoint: `GET /skills/:id/owner-rating` → 200 averageRating and totalReviews, or 503 if Reviews is unavailable. See the full API appendix.
* **Person 6 – Reviews Service (consumed):** Skill Details (SSR) calls `GET /skills/:id/owner-rating` via the gateway. The Skills Service directly calls the Reviews Service's `GET /reviews/user/:ownerId/summary` and returns the rating. Falls back gracefully if unavailable.
* **Person 2 – Matching Service (provider):** consumes `GET /skills?type=&categoryId=&level=` and `GET /skills/:id`.
* **Inside my own system:** Categories Service → Skills Service (`/skills/count`, `/skills/filter`) with 5 s timeout and 503 handling.
* **Team Auth Service:** tokens are verified with the shared `JWT_SECRET`; `sub` = user id.



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Skills :3001]
  GW --> S2[Categories :3002]
  S1 --> DB1[(skills_db)]
  S2 --> DB2[(categories_db)]
  S1 -->|GET /reviews/user/:ownerId/summary| TEAM[Reviews Service (P6)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3001/api/docs and http://localhost:3002/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases skills_db and categories_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; REVIEWS_SERVICE_URL; SKILLS_SERVICE_URL. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **23/23 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: New skill found through short polling, skills by category, and owner rating through direct Skills → Reviews HTTP integration.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person1 explore short polling](evidence/screenshots/person1-explore-short-polling.png)

![person1 ssr rating integration](evidence/screenshots/person1-ssr-rating-integration.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.

**Rubric note:** The approved list has five real-time methods and this six-person team reuses short polling for distinct features. Obtain the instructor’s explicit approval for the exception.
