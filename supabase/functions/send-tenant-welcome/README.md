# send-tenant-welcome

Sends a tenant a bilingual (EN/AR) **welcome email with the "how to use the
system" guide attached as a PDF**, right after they accept their invitation and
finish setup on `/accept-invite`.

## Flow

1. Admin invites a tenant → `invite-tenant` sends the **invitation** email.
2. Tenant opens the link, sets a password + details on `/accept-invite`.
3. On success, `AcceptInvite.tsx` fire-and-forget invokes **this** function
   with the tenant's fresh session.
4. This function pulls the tenant guide PDF from Storage, base64-encodes it, and
   sends the welcome email via Microsoft Graph with the guide attached.

If the guide can't be fetched, the welcome email is still sent (without the
attachment) — the tenant is always welcomed.

## Auth

- Tenant session JWT (normal path) → recipient resolved from the caller's
  `profiles` row (`email`, `full_name`).
- Service-role key + body `{ "email": "...", "name": "..." }` → admin re-send.

## Secrets / env

Reuses the secrets already set for `email-permit-pdf` / `send-email-notification`
— **no new secrets required**:

- `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_SENDER_EMAIL`
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
- `APP_URL` (falls back to `HMWP_BASE_URL`, then the prod domain)

Optional overrides for where the guide lives in Storage:

- `TENANT_MANUAL_BUCKET` — default `company-assets`
- `TENANT_MANUAL_PATH` — default `manuals/AlHamra-WorkPermit-Tenant-Manual.pdf`

## One-time setup (owner)

1. **Deploy the function:**
   ```bash
   supabase functions deploy send-tenant-welcome
   ```
2. **Upload the guide PDF to Storage** so the function can attach it. Use the
   copy committed at `docs/manuals/AlHamra-WorkPermit-Tenant-Manual.pdf`:
   - Supabase Dashboard → Storage → `company-assets` bucket → create folder
     `manuals` → upload the PDF as `AlHamra-WorkPermit-Tenant-Manual.pdf`.
   - To refresh the guide later, just replace that file — no redeploy needed.

## Delivery audit

Every send is logged to `email_delivery_logs` with
`notification_type = 'tenant_welcome'` and `has_attachment` reflecting whether
the guide was attached — visible in the admin Email Delivery Log screen.
