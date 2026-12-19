# Skill: Bug Fixing

1. Reproduce the issue and identify the root cause before editing.
2. Check logs (Pino structured output / `requestId`) and related validation/types.
3. Make the smallest clean fix without modifying unrelated modules.
4. Add a regression test when feasible.
5. Run typecheck, lint, tests, and build.
