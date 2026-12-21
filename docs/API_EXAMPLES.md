# Complete endpoint examples

Generated from the final local OpenAPI specifications, with curated **illustrative abbreviated** payloads (not claimed as individual captured network responses). See evidence/e2e-test.log for actual tested operations. Real IDs, dates, and access tokens should come from your own test data. Every protected call needs Authorization: Bearer TOKEN. Successful responses for ports 3001–3008, 3011–3013 use the success/data envelope (except SSE). Reviews/Reputation return bare payloads. Use /api prefix through the gateway except internal /webhooks and /conversations/:id/activity, which must be called directly by the authorized service using its secret header.

## SkillSwap Skills Service (3001)

Local direct Swagger: http://localhost:3001/api/docs · [OpenAPI JSON](../evidence/openapi/service-3001.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/skills` | Add a skill (offered or wanted) for the logged-in user | `/skills` · `{"title":"Python","description":"I can teach Python fundamentals","categoryId":"507f1f77bcf86cd799439013","level":"Beginner","type":"offered"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}}` |
| GET `/skills` | View all skills | `/skills?q=Python&categoryId=507f1f77bcf86cd799439013&limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/skills/mine` | Skills of the logged-in user | `/skills/mine` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/skills/search` | Search skills by text (title/description), optional filters | `/skills/search?q=Python&categoryId=507f1f77bcf86cd799439013&limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/skills/filter` | Filter by level, type (offered/wanted), category, owner | `/skills/filter?q=Python&categoryId=507f1f77bcf86cd799439013&limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/skills/recent` | Skills created after `since` (used by the Explore short-polling) | `/skills/recent?since=2026-01-01T10:00:00.000Z` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/skills/count` | Number of skills in a category (used by Categories Service) | `/skills/count?categoryId=507f1f77bcf86cd799439013` · `(no JSON body)` | 200 · `{"success":true,"data":{"categoryId":"507f1f77bcf86cd799439013","count":1}}` |
| GET `/skills/{id}/owner-rating` | Person 6 integration: rating summary from Reviews Service | `/skills/507f1f77bcf86cd799439011/owner-rating` · `(no JSON body)` | 200 · `{"success":true,"data":{"averageRating":5,"totalReviews":1,"fiveStarCount":1}}` |
| GET `/skills/{id}` | View One | `/skills/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}}` |
| PATCH `/skills/{id}` | Edit a skill (owner only) | `/skills/507f1f77bcf86cd799439011` · `{"description":"Updated skill"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}}` |
| DELETE `/skills/{id}` | Delete a skill (owner only) | `/skills/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"message":"Skill deleted successfully"}}` |

## SkillSwap Categories Service (3002)

Local direct Swagger: http://localhost:3002/api/docs · [OpenAPI JSON](../evidence/openapi/service-3002.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/categories` | Create a category | `/categories` · `{"name":"Programming","description":"Programming and software development skills"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439013","name":"Programming","description":"Software development"}}` |
| GET `/categories` | View all categories | `/categories` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439013","name":"Programming","description":"Software development"}]}` |
| GET `/categories/{id}/skills` | View skills of a category (calls Skills Service) | `/categories/507f1f77bcf86cd799439011/skills` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Python","description":"Learn Python fundamentals","ownerId":"507f1f77bcf86cd799439012","categoryId":"507f1f77bcf86cd799439013","level":"Intermediate","type":"offered"}]}` |
| GET `/categories/{id}` | View One | `/categories/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439013","name":"Programming","description":"Software development"}}` |
| PATCH `/categories/{id}` | Edit a category | `/categories/507f1f77bcf86cd799439011` · `{"description":"Updated category"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439013","name":"Programming","description":"Software development"}}` |
| DELETE `/categories/{id}` | Delete a category (blocked while skills use it) | `/categories/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"message":"Category deleted successfully"}}` |

## SkillSwap Matching Service (3003)

Local direct Swagger: http://localhost:3003/api/docs · [OpenAPI JSON](../evidence/openapi/service-3003.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| GET `/matches/me` | My matches: users who offer skills I want, with a score. Supports filters. | `/matches/me?categoryId=507f1f77bcf86cd799439013&q=Python&limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":{"matches":[{"partnerId":"507f1f77bcf86cd799439013","score":100,"isMutual":true,"theyOffer":[],"iOffer":[]}],"total":1,"stale":false,"computedAt":"2030-01-01T00:00:00Z"}}` |
| GET `/matches/suggested` | Suggested matches: the strongest few matches for the logged-in user | `/matches/suggested?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":{"matches":[{"partnerId":"507f1f77bcf86cd799439013","score":100,"isMutual":true,"theyOffer":[],"iOffer":[]}],"total":1,"stale":false,"computedAt":"2030-01-01T00:00:00Z"}}` |
| GET `/matches/recommended` | General recommendations: skills that can be exchanged right now / skills that need teachers | `/matches/recommended?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":{"readyToExchange":[{"title":"Python","categoryId":"507f1f77bcf86cd799439013","offeredBy":1,"wantedBy":1}],"needTeachers":[]}}` |

## SkillSwap Exchange Requests Service (3004)

Local direct Swagger: http://localhost:3004/api/docs · [OpenAPI JSON](../evidence/openapi/service-3004.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/requests` | Send an exchange request to the owner of a skill | `/requests` · `{"requestedSkillId":"507f1f77bcf86cd799439013"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"pending"}}` |
| GET `/requests/incoming` | Requests other users sent to me (optional ?status=) | `/requests/incoming?status=pending` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"pending"}]}` |
| GET `/requests/outgoing` | Requests I sent (optional ?status=) | `/requests/outgoing?status=pending` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"pending"}]}` |
| GET `/requests/updates` | REAL-TIME (HTTP long polling): holds the request open until one of my requests changes (accepted / rejected / cancelled / new) or the timeout ends | `/requests/updates?since=2026-12-11T10:00:00.000Z&timeout=2` · `(no JSON body)` | 200 · `{"success":true,"data":{"changed":true,"requests":[{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"accepted"}],"serverTime":"2030-01-01T00:00:00Z"}}` |
| GET `/requests/{id}` | One request (sender or receiver only) | `/requests/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"pending"}}` |
| PATCH `/requests/{id}/accept` | Accept a pending request (receiver only) | `/requests/507f1f77bcf86cd799439011/accept` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"accepted"}}` |
| PATCH `/requests/{id}/reject` | Reject a pending request (receiver only) | `/requests/507f1f77bcf86cd799439011/reject` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"rejected"}}` |
| PATCH `/requests/{id}/cancel` | Cancel my pending request (sender only) | `/requests/507f1f77bcf86cd799439011/cancel` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","fromUserId":"507f1f77bcf86cd799439012","toUserId":"507f1f77bcf86cd799439013","requestedSkillId":"507f1f77bcf86cd799439013","requestedSkillTitle":"Python","status":"cancelled"}}` |

## SkillSwap Learning Goals Service (3005)

Local direct Swagger: http://localhost:3005/api/docs · [OpenAPI JSON](../evidence/openapi/service-3005.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/goals` | Create a learning goal (optionally with a target date and milestones) | `/goals` · `{"title":"Learn Python in 3 months","skillTitle":"Python"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| GET `/goals` | View my learning goals (optional ?status=active\|completed\|paused) | `/goals?status=active` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}]}` |
| GET `/goals/popular` | PUBLIC: the most popular goals (skills most users are learning) — used by the ISR page | `/goals/popular?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"skillTitle":"Python","learners":1,"activeGoals":1,"completedGoals":0}]}` |
| GET `/goals/{id}` | One goal with its milestones (owner only) | `/goals/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| PATCH `/goals/{id}` | Edit a goal (title, description, skill, category, target date) | `/goals/507f1f77bcf86cd799439011` · `{"title":"Learn Python well"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| DELETE `/goals/{id}` | Delete a goal (and its progress) | `/goals/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"deleted":true,"_id":"507f1f77bcf86cd799439011"}}` |
| PATCH `/goals/{id}/target-date` | Set / change / remove (null) the target completion date | `/goals/507f1f77bcf86cd799439011/target-date` · `{"targetDate":"2030-12-31"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}],"targetDate":"2030-12-31"}}` |
| PATCH `/goals/{id}/status` | Change the status: active \| completed \| paused (the Progress Service sets completed at 100%) | `/goals/507f1f77bcf86cd799439011/status` · `{"status":"paused"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"paused","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| GET `/goals/{id}/milestones` | View the milestones of a goal, in order | `/goals/507f1f77bcf86cd799439011/milestones` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}` |
| POST `/goals/{id}/milestones` | Add a learning milestone | `/goals/507f1f77bcf86cd799439011/milestones` · `{"title":"Finish the Python basics course"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| PATCH `/goals/{id}/milestones/{milestoneId}` | Rename / reorder a milestone | `/goals/507f1f77bcf86cd799439011/milestones/507f1f77bcf86cd799439013` · `{"title":"Basics and practice"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |
| DELETE `/goals/{id}/milestones/{milestoneId}` | Delete a milestone | `/goals/507f1f77bcf86cd799439011/milestones/507f1f77bcf86cd799439013` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439012","title":"Learn Python","skillTitle":"Python","status":"active","milestones":[{"_id":"507f1f77bcf86cd799439011","title":"Basics","order":0}]}}` |

## SkillSwap Progress Tracking Service (3006)

Local direct Swagger: http://localhost:3006/api/docs · [OpenAPI JSON](../evidence/openapi/service-3006.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| GET `/progress/stream` | REAL-TIME (Server-Sent Events): a stream that pushes my progress changes. First event "snapshot", then "progress" events and a "heartbeat". EventSource cannot send headers: use ?access_token=<jwt> (or ?userId= in DEV_BYPASS_AUTH mode). | `/progress/stream` · `(no JSON body)` | 200 · `event: snapshot\ndata: {"progress":[],"stats":{"goalsTracked":0}}` |
| GET `/progress/me` | The progress of all my goals (percentage, milestones, sessions) | `/progress/me` · `(no JSON body)` | 200 · `{"success":true,"data":[{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60}]}` |
| GET `/progress/stats` | View learning statistics (totals + activity of the last 7 days) | `/progress/stats` · `(no JSON body)` | 200 · `{"success":true,"data":{"goalsTracked":1,"goalsCompleted":0,"averagePercentage":50,"milestonesCompleted":1,"sessionsCompleted":1,"totalMinutes":60}}` |
| POST `/progress/sessions/sync` | INTEGRATION: count my completed sessions from the Bookings Service (Person 3) toward the matching goals | `/progress/sessions/sync` · `{}` | 201 · `{"success":true,"data":{"recorded":1,"skipped":0,"unmatched":0,"checked":1}}` |
| GET `/progress/goals/{goalId}` | Current progress of one goal | `/progress/goals/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60}}` |
| DELETE `/progress/goals/{goalId}` | Delete the progress + history of a goal (called by the Goals Service when a goal is deleted) | `/progress/goals/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"deletedProgress":1,"deletedEntries":1}}` |
| GET `/progress/goals/{goalId}/history` | View the progress history of a goal (newest first; ?type=&limit=) | `/progress/goals/507f1f77bcf86cd799439011/history?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}]}` |
| POST `/progress/goals/{goalId}/entries` | Record learning progress (a note, optionally the minutes spent) | `/progress/goals/507f1f77bcf86cd799439011/entries` · `{"note":"Practiced Python"}` | 201 · `{"success":true,"data":{"progress":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60},"entry":{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}}}` |
| PATCH `/progress/goals/{goalId}/percentage` | Update the completion percentage (0-100) | `/progress/goals/507f1f77bcf86cd799439011/percentage` · `{"percentage":50}` | 200 · `{"success":true,"data":{"progress":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60},"entry":{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}}}` |
| POST `/progress/goals/{goalId}/milestones/{milestoneId}/complete` | Mark a milestone as completed | `/progress/goals/507f1f77bcf86cd799439011/milestones/507f1f77bcf86cd799439013/complete` · `(no JSON body)` | 201 · `{"success":true,"data":{"progress":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60},"entry":{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}}}` |
| DELETE `/progress/goals/{goalId}/milestones/{milestoneId}/complete` | Re-open a milestone (undo "completed") | `/progress/goals/507f1f77bcf86cd799439011/milestones/507f1f77bcf86cd799439013/complete` · `(no JSON body)` | 200 · `{"success":true,"data":{"progress":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60},"entry":{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}}}` |
| POST `/progress/goals/{goalId}/sessions` | Record a completed learning session (optionally from a completed booking) | `/progress/goals/507f1f77bcf86cd799439011/sessions` · `{"bookingId":"507f1f77bcf86cd799439011"}` | 201 · `{"success":true,"data":{"progress":{"goalId":"507f1f77bcf86cd799439011","percentage":50,"completedMilestoneIds":["507f1f77bcf86cd799439013"],"totalMilestones":2,"completedSessions":1,"totalMinutes":60},"entry":{"_id":"507f1f77bcf86cd799439011","goalId":"507f1f77bcf86cd799439011","type":"percentage","note":"Progress updated","percentage":50}}}` |

## SkillSwap Bookings Service (3007)

Local direct Swagger: http://localhost:3007/api/docs · [OpenAPI JSON](../evidence/openapi/service-3007.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/bookings` | Create a session booking (reserves the slot through a webhook) | `/bookings` · `{"slotId":"507f1f77bcf86cd799439013","exchangeRequestId":"507f1f77bcf86cd799439011"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"scheduled","skillTitle":"Python","durationMinutes":60}}` |
| GET `/bookings` | My sessions (optional ?status=scheduled\|completed\|cancelled) | `/bookings?status=scheduled` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"scheduled","skillTitle":"Python","durationMinutes":60}]}` |
| GET `/bookings/upcoming` | View upcoming sessions | `/bookings/upcoming` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"scheduled","skillTitle":"Python","durationMinutes":60}]}` |
| GET `/bookings/{id}` | View booking details (learner or provider only) | `/bookings/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"scheduled","skillTitle":"Python","durationMinutes":60}}` |
| PATCH `/bookings/{id}/reschedule` | Reschedule a session to another free slot of the same provider | `/bookings/507f1f77bcf86cd799439011/reschedule` · `{"newSlotId":"507f1f77bcf86cd799439013"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"scheduled","skillTitle":"Python","durationMinutes":60}}` |
| PATCH `/bookings/{id}/cancel` | Cancel a session (frees the slot through a webhook) | `/bookings/507f1f77bcf86cd799439011/cancel` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"cancelled","skillTitle":"Python","durationMinutes":60}}` |
| PATCH `/bookings/{id}/complete` | Mark a session as completed | `/bookings/507f1f77bcf86cd799439011/complete` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013","learnerId":"507f1f77bcf86cd799439012","providerId":"507f1f77bcf86cd799439013","status":"completed","skillTitle":"Python","durationMinutes":60}}` |

## SkillSwap Availability Service (3008)

Local direct Swagger: http://localhost:3008/api/docs · [OpenAPI JSON](../evidence/openapi/service-3008.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/slots` | Add an available time slot | `/slots` · `{"startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}` |
| GET `/slots` | View available time slots (optional ?ownerId=&status=&from=) | `/slots?status=available` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}]}` |
| GET `/slots/featured` | PUBLIC: the next available slots (for the Featured Learning Sessions page) | `/slots/featured?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}]}` |
| GET `/slots/mine` | All my time slots (any status) | `/slots/mine` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}]}` |
| GET `/slots/{id}/availability` | Check slot availability | `/slots/507f1f77bcf86cd799439011/availability` · `(no JSON body)` | 200 · `{"success":true,"data":{"slotId":"507f1f77bcf86cd799439011","available":true,"status":"available","ownerId":"507f1f77bcf86cd799439013","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z"}}` |
| GET `/slots/{id}` | One time slot | `/slots/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}` |
| PATCH `/slots/{id}` | Edit my time slot (only while it is available) | `/slots/507f1f77bcf86cd799439011` · `{"note":"Updated availability"}` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}` |
| DELETE `/slots/{id}` | Delete my time slot (only while it is available) | `/slots/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"deleted":true}}` |
| PATCH `/slots/{id}/reserve` | Mark my time slot as reserved by hand (block it) | `/slots/507f1f77bcf86cd799439011/reserve` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"reserved","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}` |
| PATCH `/slots/{id}/release` | Free a time slot that I blocked by hand | `/slots/507f1f77bcf86cd799439011/release` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"available","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}` |
| POST `/webhooks/bookings` | WEBHOOK (from the Bookings Service): booking created / cancelled / rescheduled / completed -> update the time slot status | `/webhooks/bookings` · `{"event":"booking.created","bookingId":"507f1f77bcf86cd799439011","slotId":"507f1f77bcf86cd799439013"}` | 200 · `{"success":true,"data":{"slot":{"_id":"507f1f77bcf86cd799439011","ownerId":"507f1f77bcf86cd799439013","status":"reserved","startAt":"2030-01-10T09:00:00.000Z","endAt":"2030-01-10T10:00:00.000Z","skillTitle":"Python"}}}` |

## SkillSwap Reviews Service (3009)

Local direct Swagger: http://localhost:3009/api/docs · [OpenAPI JSON](../evidence/openapi/service-3009.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/reviews` | add | `/reviews` · `{"bookingId":"507f1f77bcf86cd799439011","rating":5,"comment":"Excellent session"}` | 201 · `{"_id":"507f1f77bcf86cd799439011","bookingId":"507f1f77bcf86cd799439013","authorId":"507f1f77bcf86cd799439012","userId":"507f1f77bcf86cd799439013","rating":5,"comment":"Excellent session"}` |
| GET `/reviews/mine` | mine | `/reviews/mine` · `(no JSON body)` | 200 · `[{"_id":"507f1f77bcf86cd799439011","bookingId":"507f1f77bcf86cd799439013","authorId":"507f1f77bcf86cd799439012","userId":"507f1f77bcf86cd799439013","rating":5,"comment":"Excellent session"}]` |
| GET `/reviews/user/{id}` | list | `/reviews/user/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `[{"_id":"507f1f77bcf86cd799439011","bookingId":"507f1f77bcf86cd799439013","authorId":"507f1f77bcf86cd799439012","userId":"507f1f77bcf86cd799439013","rating":5,"comment":"Excellent session"}]` |
| GET `/reviews/user/{id}/summary` | summary | `/reviews/user/507f1f77bcf86cd799439011/summary` · `(no JSON body)` | 200 · `{"averageRating":5,"totalReviews":1,"fiveStarCount":1}` |
| PATCH `/reviews/{id}` | edit | `/reviews/507f1f77bcf86cd799439011` · `{"rating":4,"comment":"Good session"}` | 200 · `{"_id":"507f1f77bcf86cd799439011","bookingId":"507f1f77bcf86cd799439013","authorId":"507f1f77bcf86cd799439012","userId":"507f1f77bcf86cd799439013","rating":5,"comment":"Excellent session"}` |
| DELETE `/reviews/{id}` | remove | `/reviews/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"deleted":true}` |

## SkillSwap Reputation Service (3010)

Local direct Swagger: http://localhost:3010/api/docs · [OpenAPI JSON](../evidence/openapi/service-3010.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/reputation/sync` | sync | `/reputation/sync` · `(no JSON body)` | 201 · `{"userId":"507f1f77bcf86cd799439013","points":15,"level":"Beginner","badges":["Five-star mentor"],"history":[{"key":"507f1f77bcf86cd799439011","action":"Five-star review","points":5}]}` |
| GET `/reputation/leaderboard` | leaderboard | `/reputation/leaderboard` · `(no JSON body)` | 200 · `[{"userId":"507f1f77bcf86cd799439013","points":15,"level":"Beginner","badges":["Five-star mentor"],"history":[{"key":"507f1f77bcf86cd799439011","action":"Five-star review","points":5}]}]` |
| GET `/reputation/user/{id}` | profile | `/reputation/user/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"userId":"507f1f77bcf86cd799439013","points":15,"level":"Beginner","badges":["Five-star mentor"],"history":[{"key":"507f1f77bcf86cd799439011","action":"Five-star review","points":5}]}` |

## SkillSwap Conversations Service (3011)

Local direct Swagger: http://localhost:3011/api/docs · [OpenAPI JSON](../evidence/openapi/service-3011.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/conversations` | Create a conversation: { exchangeRequestId } (direct chat after an ACCEPTED request) or { title, participantIds?, isPublic? } (group) | `/conversations` · `{"exchangeRequestId":"507f1f77bcf86cd799439011"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| GET `/conversations` | My conversations, latest activity first (?archived=true for archived, ?type=, ?q=) | `/conversations?q=Python` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}]}` |
| GET `/conversations/public` | Public community discussions (no token needed — used by the ISR page) | `/conversations/public?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":[{"_id":"507f1f77bcf86cd799439011","type":"group","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[],"isPublic":true,"title":"Python discussion"}]}` |
| GET `/conversations/by-request/{exchangeRequestId}` | The chat that belongs to an exchange request (null if not started yet) | `/conversations/by-request/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| GET `/conversations/{id}` | Conversation details (participants only; anyone for a public discussion) | `/conversations/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| PATCH `/conversations/{id}/archive` | Archive the conversation (only for me) | `/conversations/507f1f77bcf86cd799439011/archive` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| PATCH `/conversations/{id}/unarchive` | Move the conversation back to my active list | `/conversations/507f1f77bcf86cd799439011/unarchive` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| POST `/conversations/{id}/participants` | Add a participant (group creator only) | `/conversations/507f1f77bcf86cd799439011/participants` · `{"userId":"carol"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| DELETE `/conversations/{id}/participants/{userId}` | Remove a participant (creator), or leave (your own user id) | `/conversations/507f1f77bcf86cd799439011/participants/507f1f77bcf86cd799439012` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| POST `/conversations/{id}/join` | Join a public discussion | `/conversations/507f1f77bcf86cd799439011/join` · `(no JSON body)` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","type":"direct","participants":["507f1f77bcf86cd799439012","507f1f77bcf86cd799439013"],"archivedBy":[]}}` |
| POST `/conversations/{id}/activity` | INTERNAL (Messages Service): record the last message of a conversation | `/conversations/507f1f77bcf86cd799439011/activity` · `{"messageId":"507f1f77bcf86cd799439011","senderId":"507f1f77bcf86cd799439012","text":"Hello!","at":"2030-01-10T09:00:00.000Z"}` | 200 · `{"success":true,"data":{"ok":true}}` |

## SkillSwap Messages Service (3012)

Local direct Swagger: http://localhost:3012/api/docs · [OpenAPI JSON](../evidence/openapi/service-3012.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/messages` | Send a text message (participants only). Also delivered live over the WebSocket. | `/messages` · `{"conversationId":"507f1f77bcf86cd799439013","content":"Hi! When are you free for our first Python session?"}` | 201 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","conversationId":"507f1f77bcf86cd799439013","senderId":"507f1f77bcf86cd799439012","content":"Hello!","readBy":["507f1f77bcf86cd799439012"],"deleted":false}}` |
| GET `/messages/unread-count` | My unread messages: { total, byConversation: { <conversationId>: n } } | `/messages/unread-count` · `(no JSON body)` | 200 · `{"success":true,"data":{"total":1,"byConversation":{"507f1f77bcf86cd799439013":1}}}` |
| GET `/messages/conversation/{conversationId}` | Message history, oldest first (?before=ISO&limit=). Participants only — anyone for a public discussion. | `/messages/conversation/507f1f77bcf86cd799439011?limit=2` · `(no JSON body)` | 200 · `{"success":true,"data":{"messages":[{"_id":"507f1f77bcf86cd799439011","conversationId":"507f1f77bcf86cd799439013","senderId":"507f1f77bcf86cd799439012","content":"Hello!","readBy":["507f1f77bcf86cd799439012"],"deleted":false}],"hasMore":false}}` |
| PATCH `/messages/conversation/{conversationId}/read` | Mark all messages of a conversation as read for me | `/messages/conversation/507f1f77bcf86cd799439011/read` · `(no JSON body)` | 200 · `{"success":true,"data":{"conversationId":"507f1f77bcf86cd799439013","userId":"507f1f77bcf86cd799439012","readAt":"2030-01-01T00:00:00Z"}}` |
| PATCH `/messages/{id}/read` | Mark one message as read | `/messages/507f1f77bcf86cd799439011/read` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","conversationId":"507f1f77bcf86cd799439013","senderId":"507f1f77bcf86cd799439012","content":"Hello!","readBy":["507f1f77bcf86cd799439012"],"deleted":false}}` |
| DELETE `/messages/{id}` | Delete my own message (it stays as "message deleted") | `/messages/507f1f77bcf86cd799439011` · `(no JSON body)` | 200 · `{"success":true,"data":{"_id":"507f1f77bcf86cd799439011","conversationId":"507f1f77bcf86cd799439013","senderId":"507f1f77bcf86cd799439012","content":"","readBy":["507f1f77bcf86cd799439012"],"deleted":true}}` |

## SkillSwap Authentication (3013)

Local direct Swagger: http://localhost:3013/api/docs · [OpenAPI JSON](../evidence/openapi/service-3013.json)

| Method and path | Purpose | Request example | Response example |
|---|---|---|---|
| POST `/auth/register` | register | `/auth/register` · `{"name":"Alice","email":"alice@example.test","password":"example-only-password"}` | 201 · `{"success":true,"data":{"token":"REDACTED","user":{"id":"507f1f77bcf86cd799439012","name":"Alice","email":"alice@example.test"}}}` |
| POST `/auth/login` | login | `/auth/login` · `{"email":"alice@example.test","password":"example-only-password"}` | 200 · `{"success":true,"data":{"token":"REDACTED","user":{"id":"507f1f77bcf86cd799439012","name":"Alice","email":"alice@example.test"}}}` |
| GET `/auth/me` | me | `/auth/me` · `(no JSON body)` | 200 · `{"success":true,"data":{"id":"507f1f77bcf86cd799439012","name":"Alice","email":"alice@example.test"}}` |

