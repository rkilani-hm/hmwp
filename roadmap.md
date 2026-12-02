# Security Pass 2
- [x] Trace the five functions, browser/server callers, and notification triggers without creating accounts or sessions.
- [x] Require sign-in for AI and restrict email/push senders.
- [x] Move browser notification flows behind validated server actions with server-derived recipients.
- [x] Scope PDF emails to the specific document and audit senders.
- [x] Run 38 isolated authorization tests and verify all six deployed endpoints reject an explicitly invalid bearer; build clean.
- [x] Finalize the scoped change set for commit. Production pages require publishing to use the new notification gateway.

# Staff client-permit creation access
- [x] Inspect the three staff sidebar sections, tenant routes, and existing on-behalf permission hook.
- [x] Restrict staff New Permit links and guard direct page access without changing tenant/internal flows or backend permissions.
- [x] Verify seven isolated access tests and clean preview build; no users or sessions created.

# Staff client-permit access by email domain
- [x] Decide internal staff from the email domain (Al Hamra / Ecovert) instead of roles, in the page guard and the staff menus.
- [x] Update the isolated access tests for the four email cases; build clean and commit.
# Monitoring findings: approval triggers and rework email
- [x] Verify current database callers and dashboard query; dashboard finding is stale.
- [x] Restore trigger-driven approval assignment without widening direct client access.
- [x] Correct rework email status validation and add isolated regression coverage.
- [x] Verify deployed changes, clean build, resolve findings, and finalize for commit; 53 isolated tests passed, live privilege/count checks passed, no sessions or real messages created.
- [x] Sweep approval-assignment and rework-notification sibling paths; fix workflow-trigger assignment and enum-safe All Permits pending counts; preserve settled records and unrelated permissions.

# Consolidated PWA and push worker
- [x] Inspect the PWA and push registration paths and confirm the competing root-scope registration.
- [x] Merge push listeners into the generated worker and reuse its registration for subscriptions.
- [x] Centralize guarded registration, minute/focus update checks, and input-safe reload behavior.
- [x] Pass seven focused tests, verify a clean build and worker-free preview, and finalize for commit; real push delivery requires the published app.

# Remaining critical security hardening
- [x] Investigate and constrain ad-hoc and amendment creation without blocking legitimate requests.
- [x] Allowlist push endpoints in storage and delivery; all six live subscriptions already use valid providers.
- [x] Enforce current-step approval while preserving forwards, delegations, and ad-hoc resolution.
- [x] Restrict new-tenant notifications to fresh pending profiles with per-IP and per-applicant limits.
- [x] Add defense-in-depth profile update checks; reduce public QR lookup to status/dates with backward-compatible empty collections.
- [x] Re-confirm guarded on-behalf inserts, gate-pass PDF document access, and admin-only workflow overrides.
- [x] Pass 40 new and 87 existing isolated tests, verify live policies/deployed endpoints and clean build, and check the public page without creating users or sessions.

# Gated public permit full view
- [x] Add a private per-permit verification token without changing the minimal public status lookup.
- [x] Restore full public permit details only for a valid QR token or the Kuwait geofence, with rate limiting and view auditing.
- [x] Carry the token in both PDF QR generators and restore the full-details status-page layout with a restricted-state explanation.
- [x] Deploy and verify the gated function, run focused checks and a clean build, and commit the completed change.
