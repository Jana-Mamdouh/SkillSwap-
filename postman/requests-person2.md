# Postman quick tests — Person 2
Variables: `baseSkills=http://localhost:3001`, `baseMatching=http://localhost:3003`, `baseRequests=http://localhost:3004`.
Local mode (`DEV_BYPASS_AUTH=true`): header `x-user-id: alice` (or `Authorization: Bearer <jwt>` in real mode). Run `node scripts/seed-person2.mjs` first.

1. **My matches** — GET `{{baseMatching}}/matches/me` (as alice)
2. **Filters** — GET `{{baseMatching}}/matches/me?mutualOnly=true&minScore=60&level=Advanced&q=figma`
3. **Suggested** — GET `{{baseMatching}}/matches/suggested?limit=3`
4. **Recommended (public)** — GET `{{baseMatching}}/matches/recommended`
5. **Find a skill id** — GET `{{baseSkills}}/skills?type=offered&ownerId=bob` → copy bob's Figma `_id` as `skillId`
6. **Send request** (alice) — POST `{{baseRequests}}/requests` `{"requestedSkillId":"<skillId>","offeredSkillId":"<alice's Python id>","message":"Python for Figma?"}`
7. **Long poll** (alice, leave it running) — GET `{{baseRequests}}/requests/updates?since=<request updatedAt>&timeout=25000`
8. **Incoming** (bob) — GET `{{baseRequests}}/requests/incoming?status=pending`
9. **Accept** (bob) — PATCH `{{baseRequests}}/requests/<id>/accept` → request 7 returns immediately with `changed:true`
10. **Reject** (receiver) — PATCH `.../reject` · **Cancel** (sender) — PATCH `.../cancel` · **Outgoing** (alice) — GET `.../requests/outgoing`
Errors to try: duplicate pending → 409, request to yourself → 400, accept as the sender → 403, accept twice → 409.
