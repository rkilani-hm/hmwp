-- Allow 'customer_portal' as a work_permits.source value.
--
-- The hq-broker edge function (HQ-Webserver integration, Decision D-268) inserts
-- permits with source = 'customer_portal'. The original constraint from
-- 20260616134148_*.sql only permitted ('web','whatsapp','public'), so
-- create_permit failed at insert with 500 insert_failed. This widens the
-- allowed set and keeps the provenance comment in sync.
--
-- Idempotent: drop-if-exists then re-add, so it is safe whether or not the
-- live DB already carries the original constraint.

ALTER TABLE public.work_permits
  DROP CONSTRAINT IF EXISTS work_permits_source_check;

ALTER TABLE public.work_permits
  ADD CONSTRAINT work_permits_source_check
  CHECK (source IN ('web','whatsapp','public','customer_portal'));

COMMENT ON COLUMN public.work_permits.source IS
  'Permit provenance: web (in-app wizard), whatsapp (WA orchestrator), public (anonymous /request-permit intake), customer_portal (HQ-Webserver via hq-broker).';
