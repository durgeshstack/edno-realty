# Coding Standards

- Language: TypeScript in strict mode (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noImplicitReturns: true`).
- Use `import type` for type-only imports.
- Prefer `kebab-case` for filenames, `PascalCase` for components/classes/types, `camelCase` for functions/variables, `SCREAMING_SNAKE_CASE` for constants.
- Keep functions short and single-purpose.
- Avoid `console.log`; use Pino (`logger`) on the backend.
- Format with Prettier and verify with ESLint before committing.
