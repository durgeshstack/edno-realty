# API Conventions

- Base prefix: `/api/v1` (configurable via `API_PREFIX`).
- Health endpoints: `GET /health` (liveness) and `GET /api/v1/health` (readiness with PostgreSQL & Redis checks).
- Auth endpoints:
  - `POST /api/v1/auth/register`
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh`
  - `POST /api/v1/auth/logout`
  - `GET /api/v1/auth/me`

## Standard Success Envelope

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {},
  "meta": {}
}
```

## Standard Error Envelope

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Invalid email", "code": "invalid_string" }],
  "code": "VALIDATION_ERROR",
  "requestId": "..."
}
```
