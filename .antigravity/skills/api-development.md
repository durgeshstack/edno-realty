# Skill: API Development

1. Follow REST versioning under `/api/v1/<resource>`.
2. Validate params, query, and body with Zod (`parseOrThrow`).
3. Use standard success envelope `{ success: true, message, data, meta? }` and error envelope `{ success: false, message, errors, code, requestId? }`.
4. Use allowlisted `queryFilterHelper`, `sortingHelper`, and `paginationHelper` for list endpoints.
5. Document endpoints in `docs/api/`.
