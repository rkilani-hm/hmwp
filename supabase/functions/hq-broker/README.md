# hq-broker

HQ-Webserver ⇄ HM WorkPermits broker — **contract v1** (Decision D-268, 07/12/2026).

HQ-Webserver does **not** hold the WorkPermits service-role key. It calls this
one Edge Function, which performs the WorkPermits side with WorkPermits' own
code and service role. Only HQ-Webserver may call it.

## Security

Every request (except `OPTIONS`) must pass **all** of:

1. **Egress IP allowlist** — caller IP must be in `HQ_ALLOWED_IPS`. IP is read
   from `CF-Connecting-IP`, then the first `x-forwarded-for` hop.
2. **HMAC-SHA256 signature** — headers:
   - `X-HQ-Timestamp` — Unix seconds
   - `X-HQ-Nonce` — UUID (single-use)
   - `X-HQ-Signature` — hex HMAC-SHA256 over `` `${timestamp}.${nonce}.${rawBody}` ``, key = `HQ_BROKER_SECRET`
   - Timestamp must be within **300 s**; signatures compared in constant time.
   - Nonces are single-use, held **in memory for 10 min** (see note below).
3. Body must carry `"contract_version": "1"`.

Responses: `200` JSON; `400` bad body; `401` bad signature/IP; `409` conflict;
`500` unexpected. Error body: `{ "error": "<code>", "message": "<text>" }`.

> **Replay protection caveat:** Edge Function instances are ephemeral, so the
> in-memory nonce store only blocks replays hitting the same warm instance. The
> 300 s timestamp window is the primary guard. If cross-instance replay
> protection is needed, back the nonce store with a DB table (small change in
> `nonceAlreadyUsed`). The contract does not mandate persistence.

## Secrets (set as Supabase function secrets — never commit)

| Secret | Who sets it | Value |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | platform | provided automatically |
| `HQ_BROKER_SECRET` | Rami (both sides) | ≥ 32 random chars; also entered on HQ via `set-portal-secret.ps1` |
| `HQ_ALLOWED_IPS` | WorkPermits team | comma-separated egress IPs, e.g. `168.187.130.10` |

## Actions

`POST` JSON `{ "contract_version": "1", "action": "...", ... }`:

- **reference** — `work_types`, `locations`, `categories` for the portal tenant form.
- **account** — find an existing tenant account by `profile_id` (mapping) or exact
  case-insensitive e-mail. Accounts are never created here.
- **create_permit** — idempotent on `category_details->>portal_request_id`; mirrors
  `useCreatePermit` (number → first required workflow step → contractor upsert →
  insert → activity log → approver notification).
- **status** — current state + ordered `steps[]` for up to 200 permit ids; includes
  `replaced_by_*` when a rework version exists, and `attachment_count` per permit.
- **export** — keyset-paginated full history for Hub Customer 360 (cursor = base64
  `updated_at|id`, ordered by `updated_at, id`); includes `attachment_count` per
  permit. No attachment bytes, no Civil-ID data.
- **add_attachment** — relay a tenant file uploaded in the Customer Portal into a
  permit's Attachments tab. Idempotent on `portal_file_id` (unique). The permit
  must exist and have `source = 'customer_portal'` (else `409`). Same limits as
  the in-app uploader — ≤ 10 MB, non-empty, extensions
  jpg/jpeg/png/gif/webp/heic/heif/bmp/tiff/tif/pdf/doc/docx/xls/xlsx/txt (else
  `422`). Uploads to the `permit-attachments` bucket at
  `customer-portal/<permit_id>/<portal_file_id>.<ext>`, inserts a
  `permit_attachments` row (`uploaded_by` = the permit's requester), appends the
  path to the legacy `work_permits.attachments[]`, and writes an
  "Attachment added" activity log. For `document_type` `civil_id` /
  `driving_license` it invokes `extract-id-document` (best-effort) to populate the
  extracted fields; `other` is stored with `extraction_status = 'skipped'`.
  Request: `{ permit_id, portal_file_id, file_name, mime_type, file_size,
  document_type, content_base64 }`. Response:
  `{ attachment_id, file_path, existing }`.

  > `attachment_count` is the larger of the `permit_attachments` row count and the
  > legacy `work_permits.attachments[]` length — new permits write both (equal);
  > legacy permits predate the table and have only the array.

## ⚠️ Data-model assumptions (review before go-live)

The WorkPermits DB does not store everything the portal contract names. Current
behaviour, all easily changed if the portal needs otherwise:

- **No Arabic names** exist for work types, locations, or approval roles in the
  DB. `name_ar` falls back to the English value for `work_types`/`locations` and
  for step labels. Category `name_ar` **is** real — mirrored from the tenant
  wizard (`PurposeSelection.tsx`); update both if the labels change.
- **No `sort`/`active` columns** on `work_types`. `reference` sorts work types
  and locations by name and returns `active: true` for work types; location
  `active` reflects `work_locations.is_active`.
- **Category labels** live in the app's i18n layer, not the DB. They are embedded
  in `CATEGORY_LABELS` (keys: the `RequestCategory` union). Keep in sync with
  `src/components/forms/PurposeSelection.tsx`.
- **`steps[]`** is derived from the work type's workflow template (required steps)
  plus the legacy per-role columns on `work_permits` (the Phase-2b source of
  truth). Each step's `key` is the role name; `name_en`/`name_ar` use the role's
  English `label`. This assumes the role name matches the legacy column prefix
  (`helpdesk`, `pm`, `pd`, `bdcr`, `mpr`, `it`, `fitout`, `ecovert_supervisor`,
  `pmd_coordinator`, `customer_service`, `cr_coordinator`, `head_cr`,
  `fmsp_approval`). A role with no matching columns degrades gracefully to
  `now`/`todo` without `at`/`by`.

## Switching on

1. WorkPermits team: deploy `hq-broker`, set `HQ_ALLOWED_IPS`. Rami sets `HQ_BROKER_SECRET`.
2. Rami gives HQ the function URL and enters the same secret on HQ-Webserver.
3. HQ makes the first `reference` call, then enables the reference lists in the portal.
4. Add a pilot company in the portal (Staff → Modules → Work permits).
5. Run the history import; review the unmatched list in Hub.

## Verify locally

```bash
deno check supabase/functions/hq-broker/index.ts
```

This function has **not** been exercised against a live database. Run the
actions against a staging Supabase project before production use.
