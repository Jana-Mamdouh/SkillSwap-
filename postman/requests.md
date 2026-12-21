# Postman quick tests
Variables: `baseSkills=http://localhost:3001`, `baseCategories=http://localhost:3002`.
Local mode (`DEV_BYPASS_AUTH=true`): add header `x-user-id: user123` to POST/PATCH/DELETE. Header `Content-Type: application/json`.
Every success response looks like `{ "success": true, "data": ... }`.

1. **Create category** — POST `{{baseCategories}}/categories`  `{"name":"Programming","description":"Programming and software development skills"}` → copy `data._id` as `categoryId`
2. **Offered skill** — POST `{{baseSkills}}/skills`  `{"title":"Python","description":"I can teach Python fundamentals","categoryId":"<id>","level":"Advanced","type":"offered"}`
3. **Wanted skill** — POST `{{baseSkills}}/skills`  `{"title":"Figma","description":"I want to learn Figma UI design","categoryId":"<id>","level":"Beginner","type":"wanted"}`
4. **List** — GET `{{baseSkills}}/skills`
5. **My skills** — GET `{{baseSkills}}/skills/mine` (needs `x-user-id`)
6. **Search** — GET `{{baseSkills}}/skills/search?q=pyth`
7. **Filter** — GET `{{baseSkills}}/skills/filter?level=Advanced&type=offered&categoryId=<id>`
8. **Recent (polling)** — GET `{{baseSkills}}/skills/recent?since=2026-01-01T00:00:00.000Z`
9. **Skills in category** — GET `{{baseCategories}}/categories/<id>/skills`
10. **Update** — PATCH `{{baseSkills}}/skills/<skillId>`  `{"level":"Intermediate"}`
11. **Delete skill** — DELETE `{{baseSkills}}/skills/<skillId>`
12. **Delete category** — DELETE `{{baseCategories}}/categories/<id>` (409 while skills still use it)
