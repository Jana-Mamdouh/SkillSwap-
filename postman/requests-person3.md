# Person 3 — manual API requests (Bookings :3007, Availability :3008)

With `DEV_BYPASS_AUTH=true` send the header `x-user-id: <name>` instead of a token.
In Postman make two variables: `BK = http://localhost:3007`, `AV = http://localhost:3008`.

## Availability Service
```
POST   {{AV}}/slots                     x-user-id: bob     { "startAt": "2030-01-10T15:00:00.000Z", "endAt": "2030-01-10T16:00:00.000Z", "skillTitle": "Guitar basics" }
GET    {{AV}}/slots                     x-user-id: alice                 (available slots; ?ownerId= &from= &status=reserved)
GET    {{AV}}/slots/mine                x-user-id: bob
GET    {{AV}}/slots/featured?limit=6                                     (public, no header)
GET    {{AV}}/slots/<slotId>/availability   x-user-id: alice
PATCH  {{AV}}/slots/<slotId>            x-user-id: bob     { "note": "bring a guitar" }
PATCH  {{AV}}/slots/<slotId>/reserve    x-user-id: bob                   (block by hand)
PATCH  {{AV}}/slots/<slotId>/release    x-user-id: bob
DELETE {{AV}}/slots/<slotId>            x-user-id: bob
```

## Webhook (what the Bookings Service sends; you can also call it by hand)
```
POST {{AV}}/webhooks/bookings      x-webhook-secret: <WEBHOOK_SECRET>
{ "event": "booking.created", "bookingId": "abc", "slotId": "<slotId>" }
events: booking.created | booking.cancelled | booking.rescheduled (+ "previousSlotId") | booking.completed
```
No / wrong secret → 401. A slot that is already reserved by another booking → 409.

## Bookings Service
```
POST  {{BK}}/bookings                    x-user-id: alice   { "slotId": "<slotId>", "notes": "first lesson", "exchangeRequestId": "<accepted request id, optional>" }
GET   {{BK}}/bookings                    x-user-id: alice                 (?status=scheduled|completed|cancelled)
GET   {{BK}}/bookings/upcoming           x-user-id: alice
GET   {{BK}}/bookings/<bookingId>        x-user-id: alice (or bob)
PATCH {{BK}}/bookings/<bookingId>/reschedule   x-user-id: alice   { "newSlotId": "<another free slot of bob>" }
PATCH {{BK}}/bookings/<bookingId>/cancel       x-user-id: bob
PATCH {{BK}}/bookings/<bookingId>/complete     x-user-id: alice
```

## API Gateway (:8080)
```
GET http://localhost:8080/health
GET http://localhost:8080/api/slots/featured
POST http://localhost:8080/api/bookings      (same body and headers as above)
```
