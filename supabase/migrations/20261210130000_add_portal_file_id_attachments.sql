-- Add portal_file_id to permit_attachments for the hq-broker add_attachment action.
--
-- The hq-broker `add_attachment` action (HQ-Webserver integration, Decision
-- D-268, contract v1) relays tenant files uploaded in the Customer Portal into
-- the permit's Attachments tab. To make that relay idempotent — the Hub
-- portal-sync agent may retry — each portal file carries a stable
-- `portal_file_id` (uuid) minted on the portal side. We store it here and
-- enforce uniqueness so a retry returns the existing attachment instead of
-- inserting a duplicate.
--
-- Nullable + PARTIAL unique index (WHERE portal_file_id IS NOT NULL) so the many
-- existing in-app / public uploads (which have no portal_file_id) are unaffected
-- and multiple NULLs remain allowed.
--
-- Idempotent: IF NOT EXISTS on both the column and the index, so it is safe
-- whether or not the live DB already carries either.

BEGIN;

ALTER TABLE public.permit_attachments
  ADD COLUMN IF NOT EXISTS portal_file_id uuid;

COMMENT ON COLUMN public.permit_attachments.portal_file_id IS
  'Stable id of the source file in the Customer Portal (HQ-Webserver). Set only for attachments relayed via hq-broker add_attachment; NULL for in-app / public uploads. Backs idempotent relay.';

CREATE UNIQUE INDEX IF NOT EXISTS idx_permit_attachments_portal_file_id
  ON public.permit_attachments (portal_file_id)
  WHERE portal_file_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';

COMMIT;
