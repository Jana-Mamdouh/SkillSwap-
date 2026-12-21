# Shared task — Authentication Service
Person 1: registration and login; Person 2: JWT validation. Implementation in auth-service; Gateway authentication middleware and the existing individual service guards validate the same HS256 JWT with a shared secret, and use sub as the stable MongoDB account ID.

```mermaid
flowchart LR
 UI[Register / Login - Next.js] --> GW[API Gateway]
 GW --> A[Authentication Service :3013]
 A --> DB[(auth_db: users)]
 A -->|JWT - signed| GW
 GW -->|Bearer JWT| Services[12 individual services]
```

| Method | Gateway path | Purpose | Request example | Response example (abbreviated) |
|---|---|---|---|---|
| POST | /api/auth/register | Create an account | {"name":"Alice","email":"alice@example.test","password":"example-only-password"} | {"success":true,"data":{"token":"REDACTED","user":{"id":"507f1f77bcf86cd799439011","name":"Alice","email":"alice@example.test"}}} |
| POST | /api/auth/login | Verify credentials and issue token | {"email":"alice@example.test","password":"example-only-password"} | {"success":true,"data":{"token":"REDACTED","user":{"id":"507f1f77bcf86cd799439011","name":"Alice","email":"alice@example.test"}}} |
| GET | /api/auth/me | Return authenticated account | Authorization: Bearer TOKEN | {"success":true,"data":{"id":"507f1f77bcf86cd799439011","name":"Alice","email":"alice@example.test"}} |

Database: auth_db.users. Fields: _id (ObjectId), name, unique normalized email, passwordHash (salt + scrypt-derived hash, excluded in ordinary queries), createdAt, updatedAt. Passwords are never stored in plaintext. JWT validity is 8 hours. Duplicate email is 409, invalid credentials 401, invalid fields 400. Basic in-memory per-email rate limiting applies to auth requests; multi-instance production should add distributed rate limiting and additional account recovery/security reviews. The web UI stores the JWT for authenticated browser/SSR requests (SameSite=Lax cookie; Secure on HTTPS). This is a demonstration architecture, not a claim of hardened production security. Logout clears browser session; it does not revoke an already-issued JWT.
Files: auth.dto.ts (DTO), auth.controller.ts (controller), auth.service.ts (service), auth.guard.ts (guard), password.ts (hashing), user.schema.ts (schema), app.module.ts (module), main.ts (validation pipe and Swagger). /health checks actual MongoDB readiness. No standalone password/secret is required in project files.

Local verification: [E2E log](../evidence/e2e-test.log); [Register](../evidence/screenshots/auth-register.png); [Login](../evidence/screenshots/auth-login.png).
Deployment: [guide](DEPLOYMENT_GUIDE.md) and [actual URL register](../DEPLOYMENT_LINKS.md).
