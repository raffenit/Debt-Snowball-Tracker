# Playbook — persistence and new fields

## Register every new persisted field in

| Step | File | Symbol |
| --- | --- | --- |
| Payload | `src/app/storage.js` | `buildSavePayload` |
| Sanitize | `src/core/health.js` | `FIELD_SPECS`, `sanitizeData` |
| Month backup slice | `src/core/backups.js` | `filterBackupFields` |
| Import/export | `src/app/render-export.js` | backup field lists |

## Safety

- `sanitizeData` — all inbound data ([`.devin/rules/data-integrity.md`](../../../../.devin/rules/data-integrity.md) in workspace)
- `reportError` — never `console.error` alone (`src/app/error-report.js`)

## Tests

`tests/health.test.js`, `tests/backups.test.js` — add cases for new field shapes.
