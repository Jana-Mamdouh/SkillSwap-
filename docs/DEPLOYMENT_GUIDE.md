# Deploying SkillSwap — online competition demo

## Status and safety
Local builds and the real MongoDB integration scenario are verified. No GitHub repository or public hosting workspace was connected at packaging time. Do not present the local screenshots as proof of live deployment. Never commit Atlas passwords, JWT secrets, webhook secrets, internal keys, demo credentials or .env files.

## Recommended free demonstration option: Render + Atlas
The included render.yaml describes 15 separate web services (12 individual, authentication, gateway, frontend). Each database is logically distinct, with a fixed dbName in the backend. The Atlas cluster connection can be shared privately; one cluster is not one database.
Render's free instances sleep after idle time and the workspace has a shared hourly quota. Use the free setup for a short scheduled demo, not an always-on production system. The first run after idle may take a minute. Check https://render.com/docs/free for current limits. For a competition requiring uninterrupted availability, arrange a paid instance/VM or approved hosting before the deadline.

### 1. GitHub
Create a private Skillswap repository (make public only if your team/instructor approves). Unzip this package and open the inner SkillSwap_Complete folder. From its root:
    git init
    git add .
    git commit -m "SkillSwap competition release"
    git branch -M main
    git remote add origin YOUR_REAL_GITHUB_REPOSITORY_URL
    git push -u origin main
Use the GitHub website or GitHub CLI's normal sign-in flow. Do not paste tokens into a shared chat or commit secrets.

### 2. MongoDB Atlas
Create or choose an Atlas cluster. Create a restricted application database user with read/write access to the 13 SkillSwap databases (or a dedicated test-cluster user), and authorize the hosting platform's outbound IP range. For a free service where a broad allowlist is unavoidable, use a dedicated least-privilege user and strong unique random password; keep it private and rotate after the demo. Copy the driver connection string into the hosting secret field, not into code. The fixed backend dbName settings select skills_db, categories_db, matching_db, exchange_requests_db, learning_goals_db, progress_tracking_db, bookings_db, availability_db, reviews_db, reputation_db, conversations_db, messages_db and auth_db.

### 3. Deploy Blueprint
1. Open Render Dashboard, connect GitHub, choose **New → Blueprint**.
2. Select the repository and branch containing render.yaml. Review all 15 planned services and ensure all plans are Free if your goal is a free demonstration. Review any displayed charges before approving.
3. Provide MONGODB_URI as a secret for skillswap-auth when requested. The blueprint references that value for the other services and generates shared random secrets in environment groups.
4. Review the planned public service names and deploy. The blueprint maps service URLs using Render's RENDER_EXTERNAL_URL references, including the gateway URL in frontend build configuration and frontend URL for API CORS. If your workspace cannot resolve a reference to a default environment variable, set that variable manually to the actual full HTTPS URL shown in the target service's dashboard and redeploy the dependent service. All backend URL environment variables are listed below and in render.yaml.
5. Confirm each backend /health is HTTP 200 with the expected database name. Gateway /health should report all 13 upstream services up. Confirm /login opens on the deployed frontend.
6. Confirm JWT_SECRET is identical for the 13 backend services and gateway; WEBHOOK_SECRET identical for bookings/availability; INTERNAL_API_KEY identical for conversations/messages. DEV_BYPASS_AUTH=false everywhere. NEXT_PUBLIC_ENABLE_DEV_LOGIN=false. Browser requests should use the gateway (/api and /socket.io). Redeploy frontend after changing public build variables.
7. Before the demonstration, open the services and wait until the readiness checks are green. Then perform the real acceptance script against a dedicated demonstration database. Do not leave automated keep-alive traffic running.

### 4. Environment variable mapping (names only; no secrets)
All backends: MONGODB_URI, JWT_SECRET, DEV_BYPASS_AUTH (false), FRONTEND_ORIGIN, PORT (host sets it).
Auth additionally requires a strong JWT_SECRET of at least 32 characters.
- Skills: REVIEWS_SERVICE_URL.
- Categories, Matching, Exchange Requests: SKILLS_SERVICE_URL.
- Bookings: AVAILABILITY_SERVICE_URL, REQUESTS_SERVICE_URL, WEBHOOK_SECRET.
- Availability: WEBHOOK_SECRET.
- Learning Goals: PROGRESS_SERVICE_URL.
- Progress Tracking: GOALS_SERVICE_URL, BOOKINGS_SERVICE_URL.
- Reviews: BOOKINGS_SERVICE_URL.
- Reputation: BOOKINGS_SERVICE_URL, REVIEWS_SERVICE_URL.
- Conversations: REQUESTS_SERVICE_URL, INTERNAL_API_KEY, MONGODB_DB (conversations_db).
- Messages: CONVERSATIONS_SERVICE_URL, INTERNAL_API_KEY, MONGODB_DB (messages_db).
- Gateway: AUTH_SERVICE_URL, SKILLS_SERVICE_URL, CATEGORIES_SERVICE_URL, MATCHING_SERVICE_URL, REQUESTS_SERVICE_URL, GOALS_SERVICE_URL, PROGRESS_SERVICE_URL, BOOKINGS_SERVICE_URL, AVAILABILITY_SERVICE_URL, REVIEWS_SERVICE_URL, REPUTATION_SERVICE_URL, CONVERSATIONS_SERVICE_URL, MESSAGES_SERVICE_URL, JWT_SECRET, DEV_BYPASS_AUTH, FRONTEND_ORIGIN, PROXY_TIMEOUT_MS, PORT.
- Frontend: NEXT_PUBLIC_GATEWAY_URL, NEXT_PUBLIC_ENABLE_DEV_LOGIN (false). These are build-time public variables, never secrets.

### 5. Record real URLs and verify deployment
From the root of the local repository, using your **actual URLs**:
    FRONTEND_URL=https://ACTUAL-FRONTEND GATEWAY_URL=https://ACTUAL-GATEWAY GITHUB_URL=https://github.com/ACTUAL-OWNER/ACTUAL-REPO node scripts/verify-deployment.mjs
The script writes DEPLOYMENT_LINKS.md from the public gateway routing table and checks the endpoints. It fails if any component is unavailable. It does not claim the repository is publicly readable, since the team may keep it private.
Then test:
    GATEWAY_URL=https://ACTUAL-GATEWAY TEST_RESULTS_FILE=evidence/online-e2e-results.json node scripts/e2e-real.mjs
Run only on a dedicated demo/test database: this script creates synthetic users, skills, bookings, messages, learning goals and reviews. For real online screenshots set DEMO_STATE_FILE to a private temporary file when running the acceptance script, then run scripts/capture-evidence.py with FRONTEND_URL and that path. Delete the private file afterward. Do not overwrite local verification evidence with unrelated screenshots.

### 6. Final checklist
- [ ] Team approval for deployment plans, accounts and recurring costs.
- [ ] GitHub repository link and six contributions confirmed.
- [ ] 15 public components verified; 13 backend logical MongoDB databases confirmed.
- [ ] Online login, exchange, booking, live chat, progress, review/leaderboard demo passed.
- [ ] Online screenshots added to each student's documentation.
- [ ] Instructor confirms the 6-person exception: only five approved real-time methods exist; Person 1 and Person 6 use different short-polling features but share the method.
- [ ] Check quotas and platform availability before entering the competition.

## Local fallback
Run node scripts/build-all.mjs and node scripts/start-local.mjs with MongoDB running. This is useful for testing or recovering during a demo, but does not replace the required public deployment.
