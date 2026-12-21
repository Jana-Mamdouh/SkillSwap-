# Person 6 — Reviews & Reputation

**Student:** _<your name>_ **ID:** _<your id>_ **GitHub:** see DEPLOYMENT_LINKS.md

## Local setup
Follow README.md for the full authenticated local system. Register a real account and complete a verified booking before submitting a review.

## API
Reviews: POST /reviews {bookingId,rating,comment}; GET /reviews/mine; PATCH /reviews/:id {rating,comment}; DELETE /reviews/:id; GET /reviews/user/:id; GET /reviews/user/:id/summary. Booking participant and completed status checked via HTTP with caller identity. One review per author per booking. Only author can edit/delete.
Reputation: POST /reputation/sync (recalculate own points from completed bookings and received reviews); GET /reputation/user/:id; GET /reputation/leaderboard. Points history is a current ledger, not an immutable audit log. Both participants receive 10 points per completed session; 20 once at five sessions; 5 per current five-star review. Sync is idempotent. Leaderboard shows synced users, polls every ten seconds and attempts to sync the signed-in user. Profile has manual sync; review changes are reflected after recipient sync.

## Pages
/submit-review CSR; /reputation-profile SSR (optional ?userId=); /reputation-guide SSG; /top-mentors ISR 60 seconds plus client polling 10 seconds.

## Additional manual verification checklist
1. Create completed booking using Person 3. Sign in as participant and submit 5-star review. Verify duplicate returns 409 and invalid rating 400.
2. Try scheduled booking and nonparticipant; expect rejection. Try editing another user's review; expect 404.
3. Sign in as recipient, sync points twice; total unchanged on second sync. Edit/delete review and sync again; points reflect current rating.
4. Open leaderboard in second tab, sync points in first tab; observe update within polling interval.
5. Open skill details for reviewed owner; verify rating and count.
6. Inspect Atlas: reviews_db and reputation_db separate. Set DEV_BYPASS_AUTH=false in production and use shared JWT.

No credentials embedded in new files. Current release uses the real Authentication Service and gateway; development identity is disabled by default.

## Architecture
```mermaid
flowchart TD
 F[Next.js] --> G[API Gateway]
 G --> R[Reviews :3009]
 G --> P[Reputation :3010]
 R --> B[Person 3 Bookings :3007]
 P --> B
 P --> R
 R --> RD[(reviews_db)]
 P --> PD[(reputation_db)]
```
Local direct API access is supported for Swagger; the actual frontend uses the gateway and real JWT.

## Endpoint examples (illustrative, not captured test results)
| Method/path | Purpose | Request example | Response example |
|---|---|---|---|
| POST /reviews | Create | {bookingId: valid completed booking ID, rating:5, comment:"Great"} | 201 {_id,bookingId,authorId,userId,rating:5,comment} |
| GET /reviews/mine | Own reviews | x-user-id: alice | 200 [review] |
| GET /reviews/user/bob | Received reviews | no body | 200 [review] |
| GET /reviews/user/bob/summary | Average | no body | 200 {averageRating:5,count:1,totalReviews:1,reviewCount:1,fiveStarCount:1} |
| PATCH /reviews/:id | Edit own review | {rating:4,comment:"Good"} | 200 updated review |
| DELETE /reviews/:id | Delete own review | no body | 200 {deleted:true} |
| POST /reputation/sync | Recalculate own points | x-user-id: alice; no body | 201 {userId:"alice",points:75,level:"Advanced",badges,history} |
| GET /reputation/user/alice | Profile/history | no body | 200 {userId,points,level,badges,history} |
| GET /reputation/leaderboard | Top 50 | no body | 200 [{userId,points,level,badges}] |

## Database schemas
Reviews collection `reviews`: _id ObjectId, bookingId String, authorId String, userId String (indexed), rating Number, comment String, createdAt/updatedAt Date. Unique compound index bookingId + authorId.
Reputation collection `reputations`: _id ObjectId, userId String (unique), points Number, level String, badges String[], history subdocuments (key String, action String, points Number), createdAt/updatedAt Date. Mongoose may include __v and subdocument IDs.

## NestJS building blocks
Each service uses `src/app.module.ts` and `src/feature.ts` (modules), `src/<name>.controller.ts` (routes), `src/<name>.service.ts` (injectable business logic), `src/<name>.dto.ts` (validation DTOs), `src/main.ts` (global ValidationPipe and ResponseInterceptor), `src/common/guards/jwt-auth.guard.ts` (authentication), and `src/common/interceptors/response.interceptor.ts` (request timing, unchanged response shape). Reviews additionally uses `src/common/pipes/parse-object-id.pipe.ts` on edit/delete. Reputation validates profile route params using UserIdDto. Names are reviews and reputation.

## Real-time flow and rendering rationale
`frontend/components/Leaderboard.tsx` runs an immediate tick and repeats every 10 seconds: POST sync for signed-in user, then GET leaderboard, update React state, clear interval on unmount. Short polling is simple HTTP and fits a periodically updated ranking. Recipient must sync for review changes to affect their points. Person 1 also uses short polling; confirm permitted duplication with instructor.
CSR submit-review uses client state and authenticated mutations; SSR reputation-profile uses force-dynamic and no-store to fetch current profile; SSG reputation-guide is static explanatory content; ISR top-mentors uses revalidate=60 for cached server HTML plus 10-second client polling. Verify ISR with production build/start.



## Final release architecture and integration

```mermaid
flowchart LR
  FE[Next.js frontend] --> GW[API Gateway]
  GW --> AUTH[Authentication Service]
  GW --> S1[Reviews :3009]
  GW --> S2[Reputation :3010]
  S1 --> DB1[(reviews_db)]
  S2 --> DB2[(reputation_db)]
  S1 -->|GET /bookings/:id| TEAM[Bookings Service (P3)]
```

Every protected operation uses JWT issued by the shared authentication service. The current frontend uses the gateway by default. Dev identities are not enabled in the release.

## Final release API examples
See [complete per-endpoint examples](docs/API_EXAMPLES.md), including all routes for these services, and their [actual local Swagger specifications](evidence/openapi/). Direct Swagger URLs: http://localhost:3009/api/docs and http://localhost:3010/api/docs. Internal calls remain service-to-service.

## Deployment
Proposed hosting: Render (two independently deployed NestJS services plus shared gateway, frontend and authentication) and MongoDB Atlas (separate logical databases reviews_db and reputation_db). **Online URLs are pending user-owned deployment and verification**; see [deployment links](DEPLOYMENT_LINKS.md) and [deployment guide](docs/DEPLOYMENT_GUIDE.md).
Environment variable names: PORT; MONGODB_URI; JWT_SECRET; DEV_BYPASS_AUTH; FRONTEND_ORIGIN; BOOKINGS_SERVICE_URL; REVIEWS_SERVICE_URL. Frontend: NEXT_PUBLIC_GATEWAY_URL and NEXT_PUBLIC_ENABLE_DEV_LOGIN.

## Run and test locally
Start MongoDB, then from root run `node scripts/build-all.mjs` and `node scripts/start-local.mjs`. Register/login via http://localhost:3000/register and use separate browser profiles for two participants. Run `node scripts/e2e-real.mjs` against a dedicated test database.
- Automated tests: **6/6 passed** for this person's two services during the final local build.
- Real MongoDB acceptance evidence: Unfinished and duplicate reviews rejected; verified completed review; 15 points, idempotent sync, leaderboard and rating integration.
- [Real acceptance log](evidence/e2e-test.log) · [Verification report](evidence/VERIFICATION.md)

### Actual local screenshots (synthetic demonstration data)

![person6 review](evidence/screenshots/person6-review.png)

![person6 reputation](evidence/screenshots/person6-reputation.png)

![person6 live leaderboard](evidence/screenshots/person6-live-leaderboard.png)

Online screenshots must be added after the actual deployment; these local screenshots are not proof of public hosting.

**Rubric note:** The approved list has five real-time methods and this six-person team reuses short polling for distinct features. Obtain the instructor’s explicit approval for the exception.
