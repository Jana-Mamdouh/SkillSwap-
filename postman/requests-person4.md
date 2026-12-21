# Postman quick tests — Person 4 (Conversations, Messages, Live Chat)

**Fastest way:** Postman → *Import* → `postman/SkillSwap-Person4.postman_collection.json` → right-click the collection → *Run collection*.
It creates its own test users and data (through Person 1's and Person 2's services), runs 46 requests with 61 checks, and deletes the test skills at the end.
Needs Skills (3001), Exchange Requests (3004), Conversations (3011), Messages (3012) running with `DEV_BYPASS_AUTH=true`; folder 5 also needs the API Gateway (8080).
Command line: `npx newman run postman/SkillSwap-Person4.postman_collection.json`

The manual steps below do the same by hand.
Variables: `baseConv=http://localhost:3011`, `baseMsg=http://localhost:3012`, `baseRequests=http://localhost:3004` (or everything through the gateway: `http://localhost:8080/api`).
Local mode (`DEV_BYPASS_AUTH=true`): header `x-user-id: alice` (or `Authorization: Bearer <jwt>` in real mode).
You need an **accepted** exchange request between alice and bob (see `requests-person2.md`, steps 5–9) → its `_id` = `requestId`.

1. **Start the chat** (alice) — POST `{{baseConv}}/conversations` `{"exchangeRequestId":"<requestId>"}` → 201, copy `_id` = `convId`
2. **Same again** (bob) — same request → 200 with the same `_id`
3. **My conversations** — GET `{{baseConv}}/conversations` · archived: `?archived=true` · search: `?q=bob`
4. **Details** — GET `{{baseConv}}/conversations/{{convId}}` (as carol → 403)
5. **Send** (alice) — POST `{{baseMsg}}/messages` `{"conversationId":"{{convId}}","content":"Hola!"}`
6. **Unread** (bob) — GET `{{baseMsg}}/messages/unread-count` → `{ total: 1, byConversation: { convId: 1 } }`
7. **History** — GET `{{baseMsg}}/messages/conversation/{{convId}}?limit=50` (older page: `&before=<createdAt of the first one>`)
8. **Read all** (bob) — PATCH `{{baseMsg}}/messages/conversation/{{convId}}/read` → unread back to 0 · one message: PATCH `{{baseMsg}}/messages/<id>/read`
9. **Delete** (alice, own message) — DELETE `{{baseMsg}}/messages/<id>` (bob deleting it → 403)
10. **Archive** (alice) — PATCH `{{baseConv}}/conversations/{{convId}}/archive` · `.../unarchive`
11. **Public group** (alice) — POST `{{baseConv}}/conversations` `{"title":"Python learners","participantIds":["bob"],"isPublic":true}` → `groupId`
12. **Public list (no header)** — GET `{{baseConv}}/conversations/public`
13. **Join** (carol) — POST `{{baseConv}}/conversations/{{groupId}}/join`
14. **Add / remove** (alice = creator) — POST `{{baseConv}}/conversations/{{groupId}}/participants` `{"userId":"dave"}` · DELETE `.../participants/dave` · leave (carol): DELETE `.../participants/carol`

Errors to try: start a chat for a *pending* request → 400 · empty message / 2001 chars → 400 · write in a chat you are not in → 403 · join a private group → 403 · bad id → 400.

## WebSocket (Postman → New → Socket.IO)
URL `http://localhost:3012/chat`, Handshake auth: `{"userId":"bob"}` (dev) or `{"token":"<jwt>"}`. Listen to `message:new`, `typing`, `message:read`, `message:deleted`, `unread:changed`.
Emit (with acknowledgement): `conversation:join {"conversationId":"<convId>"}` → then send a message as alice (step 5) → it appears instantly in bob's socket.
