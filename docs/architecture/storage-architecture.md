# Storage Architecture

Uploaded files are written to local filesystem storage outside `apps/web/public/` (`storage/uploads/<category>/`).

- **Categories**: `users`, `properties`, `documents`, `projects`, `temporary`.
- **Metadata**: Stored in PostgreSQL `files` table with SHA-256 checksum, MIME type, size, and soft-delete timestamp.
- **Safety**: Path traversal guard, configurable size limit (`STORAGE_MAX_FILE_SIZE_MB`), MIME type allowlist, UUID filenames.
- **Extensibility**: `StorageAdapter` interface allows adding S3/GCS/R2 later without changing business modules.
