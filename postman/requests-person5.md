# Postman quick tests — Person 5
Variables: `baseGoals=http://localhost:3005`, `baseProgress=http://localhost:3006`. Local mode: header `x-user-id: alice` (real mode: `Authorization: Bearer <jwt>`). Run `node scripts/seed-person5.mjs` first.

1. **Create goal** — POST `{{baseGoals}}/goals` `{"title":"Learn Python","skillTitle":"Python","targetDate":"2027-03-01","milestones":[{"title":"Basics"},{"title":"Project"}]}` → copy `_id` (goalId) and the milestone ids
2. **My goals** — GET `{{baseGoals}}/goals?status=active` · **Popular (public)** — GET `{{baseGoals}}/goals/popular`
3. **Edit / target date** — PATCH `{{baseGoals}}/goals/<goalId>` `{"title":"Learn Python well"}` · PATCH `.../target-date` `{"targetDate":"2027-04-01"}` (or `null`)
4. **Milestones** — POST `.../goals/<goalId>/milestones` `{"title":"Exam"}` · PATCH/DELETE `.../milestones/<mid>`
5. **Open the SSE stream** (leave it running) — GET `{{baseProgress}}/progress/stream?userId=alice` (Postman: SSE request; or `curl -N`)
6. **Complete milestone** — POST `{{baseProgress}}/progress/goals/<goalId>/milestones/<mid>/complete` → the stream receives a `progress` event
7. **Percentage / note / session** — PATCH `.../percentage` `{"percentage":60}` · POST `.../entries` `{"note":"Chapter 3","minutes":45}` · POST `.../sessions` `{"minutes":30}`
8. **History / stats / all progress** — GET `.../progress/goals/<goalId>/history` · GET `{{baseProgress}}/progress/stats` · GET `{{baseProgress}}/progress/me`
9. **Bookings integration** — start `node scripts/mock-bookings-service.mjs`, create a completed booking (POST `http://localhost:3007/bookings` `{"skillTitle":"Python","status":"completed"}` as alice), then POST `{{baseProgress}}/progress/sessions/sync`
Errors to try: another user's goal → 403, milestone twice → 409, percentage 150 → 400, past target date → 400, bad id → 400.
