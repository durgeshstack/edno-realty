# Testing Guidelines

- Use Vitest across packages, API, and web.
- Use React Testing Library for frontend component tests.
- Co-locate unit tests as `*.test.ts` / `*.test.tsx`.
- Focus tests on critical logic: validation schemas, security helpers, queue backoff/retry, services, and reusable UI behavior.
- Never ship failing tests or skip failing checks without documenting why.
