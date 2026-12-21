# SkillSwap — Skill Exchange Platform

Exchange skills, not money. Users create offered and wanted skills, find reciprocal matches, send requests, schedule learning sessions, chat, track progress and build reputation.

## Architecture
One Next.js 14 App Router frontend, an API Gateway, a shared Authentication Service and 12 independent NestJS microservices with their own MongoDB databases.

| Owner | Services | Real-time feature | Local ports |
|---|---|---|---|
| Person 1 | Skills, Categories | HTTP short polling (5 s) | 3001–3002 |
| Person 2 | Matching, Exchange Requests | HTTP long polling | 3003–3004 |
| Person 3 | Bookings, Availability | Webhooks | 3007–3008 |
| Person 4 | Conversations, Messages | WebSockets (Socket.IO) | 3011–3012 |
| Person 5 | Learning Goals, Progress Tracking | SSE | 3005–3006 |
| Person 6 | Reviews, Reputation | HTTP short polling (10 s) | 3009–3010 |
| Shared | Authentication Service, API Gateway, frontend | JWT, REST routing, Socket.IO proxy | 3013, 8080, 3000 |

The course allows five real-time methods for teams of up to five. With six members, the two distinct short-polling features require instructor approval for reuse of the method. Do not claim all six methods are different.

## Quick local start (Node.js 22 recommended)
1. Install Node.js and MongoDB 7 or connect a dedicated Atlas development cluster. Start local MongoDB on port 27017.
2. From the repository root: `node scripts/build-all.mjs` installs dependencies, builds all 15 projects and runs the backend automated tests.
3. `node scripts/start-local.mjs` starts the 13 backends, gateway and Next.js production frontend in authenticated mode. It creates temporary random secrets in memory; optionally set JWT_SECRET, WEBHOOK_SECRET, INTERNAL_API_KEY and MONGODB_URI in your private environment to persist configuration. Stop with Ctrl+C. No dev bypass is used.
4. Open http://localhost:3000/register, register a new account and log in. Use another browser profile or incognito for a second user. Gateway readiness: http://localhost:8080/health. Every backend has /health and /api/docs.
5. With all services running: `node scripts/e2e-real.mjs` verifies the cross-service acceptance scenario against real registered identities and real database data. Use a dedicated test database only; it creates sample records.
6. Individual documentation files include each person's routes, schemas, rendering, building blocks, real-time flow and integration.

## Evidence
[Local verification report](evidence/VERIFICATION.md), [real MongoDB acceptance log](evidence/e2e-test.log), [individual route examples](docs/API_EXAMPLES.md), [API specifications](evidence/openapi/), [screenshots](evidence/screenshots/). Local evidence is not evidence of an online deployment.

## Deploy online
See [deployment guide](docs/DEPLOYMENT_GUIDE.md), [render.yaml](render.yaml) and [deployment link register](DEPLOYMENT_LINKS.md). Render + MongoDB Atlas is a proposed free demo deployment. The Blueprint is prepared but must be validated using the team's actual accounts. Hosting is not completed until the public endpoints are live and verified.

## Individual documentation
- [Person 1](DOCUMENTATION.md)
- [Person 2](DOCUMENTATION_PERSON2.md)
- [Person 3](DOCUMENTATION_PERSON3.md)
- [Person 4](DOCUMENTATION_PERSON4.md)
- [Person 5](DOCUMENTATION_PERSON5.md)
- [Person 6](DOCUMENTATION_PERSON6.md)
- [Shared authentication](docs/AUTHENTICATION.md)

## Source and data
All services keep separate MongoDB names. All browser API and WebSocket traffic goes through the API Gateway by default. The optional service-specific frontend environment overrides are for local testing only. Do not publish secrets or development-only login access. The included local evidence uses synthetic accounts and data.
