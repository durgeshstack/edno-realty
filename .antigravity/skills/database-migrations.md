# Skill: Database Migrations

1. Read `.antigravity/database-guidelines.md`.
2. Generate migration: `pnpm db:make:migration <descriptive_name>`.
3. Use UUID PKs (`gen_random_uuid()`), timestamps (`table.timestamps(true, true)`), explicit FKs, and indexes.
4. Always implement a clean `down()` rollback.
5. Test with `pnpm db:migrate && pnpm db:rollback && pnpm db:migrate`.
