# Skill: Authentication & Authorization

1. Read `.antigravity/security-guidelines.md`.
2. Enforce `authenticate` middleware on private routes.
3. Enforce `requireRoles` / `requirePermissions` on privileged actions.
4. Use `useAuthStore` helpers (`hasPermission`, `hasRole`) only for UI visibility — never rely on frontend checks for security.
5. Record security events using `recordAuditLog`.
