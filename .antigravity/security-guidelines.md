# Security Guidelines

- Hash passwords with `node:crypto` scrypt and per-user random salt (`core/security/`).
- Never store raw opaque tokens — store SHA-256 digests (`hashToken`).
- Use httpOnly, SameSite=lax refresh token cookies (`COOKIE_SECURE=true` in production).
- Always enforce authentication (`authenticate`) and authorization (`requireRoles` / `requirePermissions`) on protected routes.
- Validate all request body, query, and route params with Zod.
- Keep Helmet, CORS allowlist, and rate limiting enabled.
- Never return stack traces or internal errors in production responses.
- Write audit logs (`recordAuditLog`) for security-sensitive actions.
