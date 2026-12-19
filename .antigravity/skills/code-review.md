# Skill: Code Review

Check every change against:

1. Strict TypeScript cleanliness (no unjustified `any`, no suppressed errors).
2. Layering (`Routes → Controller → Service → Repository`).
3. Reuse of existing helpers, components, dropdowns, forms, and schemas.
4. Zod validation on every external input and allowlisted SQL columns.
5. Security (auth, RBAC, secrets, safe error messages, audit logging).
6. Tests covering core behavior and passing `typecheck`, `lint`, `test`, `build`.
