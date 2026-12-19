# Backend Guidelines

- Every module follows: `Routes → Controller → Service → Repository → Database`.
- Reference implementation: `apps/api/src/modules/auth/`.
- File layout per module: `<name>.routes.ts`, `<name>.controller.ts`, `<name>.service.ts`, `<name>.repository.ts`, `<name>.schema.ts`, `<name>.types.ts`, `<name>.constants.ts`.
- Controllers handle HTTP input/output only — no business rules.
- Services contain business logic and transactions — no Fastify request/reply dependencies.
- Repositories handle Knex queries only — no business logic.
- Always return responses via `sendSuccess`, `sendCreated`, or `sendPaginated` in `src/utils/response.ts`.
- Throw domain errors (`AppError` subclasses) and let the global error handler format responses.
- Queue emails through `emailService.queueEmail()` rather than calling Resend directly from modules.
