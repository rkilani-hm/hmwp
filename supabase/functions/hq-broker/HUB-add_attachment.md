# hq-broker — `add_attachment` contract (for the HQ Hub portal-sync agent)

Relays a tenant file uploaded in the Customer Portal onto a permit's Attachments
tab in HM WorkPermits. Same endpoint and same signing as every other
`hq-broker` action (Decision D-268, contract v1). Live since 2026-12-14.

## Endpoint

```
POST https://soqesuykbgriweanllzo.supabase.co/functions/v1/hq-broker
```

## Signing (unchanged from the other actions)

Every request requires:

- `X-HQ-Timestamp` — Unix seconds, within 300s of now
- `X-HQ-Nonce` — single-use UUID
- `X-HQ-Signature` — hex HMAC-SHA256 over `` `${timestamp}.${nonce}.${rawBody}` ``
  using the shared `HQ_BROKER_SECRET`
- Body must include `"contract_version": "1"`
- Must originate from the allow-listed egress IP

## Request

```json
{
  "contract_version": "1",
  "action": "add_attachment",
  "permit_id": "<work_permits.id, uuid — from create_permit/status>",
  "portal_file_id": "<uuid, stable per portal file — see idempotency>",
  "file_name": "civil-id.jpg",
  "mime_type": "image/jpeg",
  "file_size": 123456,
  "document_type": "civil_id | driving_license | other",
  "content_base64": "<base64 of the raw file; a data: URL is also accepted>"
}
```

### Field notes

- **`portal_file_id`** — mint a *stable* UUID per source file on the portal side
  and reuse it on retries. Idempotency keys off this: a repeat call returns the
  already-stored attachment instead of creating a duplicate.
- **`permit_id`** — must be a permit created via `create_permit`
  (i.e. `source = 'customer_portal'`). Attaching to any other permit is rejected
  with `409`.
- **`file_size`** is informational; the broker validates the *decoded* byte size
  itself.
- **`document_type`** drives extraction: `civil_id` / `driving_license` are run
  through ID extraction automatically; `other` is stored without extraction.

### Limits (else `422 invalid_file`)

- ≤ 10 MB decoded. Note: a 10 MB file ≈ 13.4 MB as base64 — size the HTTP client
  accordingly.
- Not empty; `content_base64` must be valid base64.
- Allowed extensions: `jpg, jpeg, png, gif, webp, heic, heif, bmp, tiff, tif,
  pdf, doc, docx, xls, xlsx, txt`.

## Responses

| Case | HTTP | Body |
|------|------|------|
| Success | 200 | `{ "attachment_id": "<uuid>", "file_path": "customer-portal/<permit_id>/<portal_file_id>.<ext>", "existing": false }` |
| Idempotent (already relayed) | 200 | same shape, `"existing": true` — treat as success, no re-upload |
| Permit missing / not a portal permit | 409 | `{ "error": "permit_not_portal", "message": "Permit not found or not a customer-portal permit" }` |
| Validation failure | 422 | `{ "error": "invalid_file", "message": "<reason>" }` (exceeds 10MB / type not allowed / empty / invalid base64) |
| Gate errors (unchanged) | 400 / 401 / 500 | `bad_body`, `bad_contract`, `forbidden_ip`, `bad_signature`, `upload_failed`, `insert_failed` |

## Related: attachment counts

`status` and `export` now return `"attachment_count": <int>` per permit, so the
Hub can reconcile how many files have landed.

## Suggested flow

1. `create_permit` → capture `permit_id`.
2. For each tenant file, call `add_attachment` with a stable `portal_file_id`
   (retry-safe).
3. Optionally confirm via `status` → `attachment_count`.

Run one signed `add_attachment` against a test permit to confirm end-to-end
before relying on it in production.
