ALTER TABLE public.work_permits ADD COLUMN IF NOT EXISTS verify_token text;
UPDATE public.work_permits SET verify_token = replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','') WHERE verify_token IS NULL;
ALTER TABLE public.work_permits ALTER COLUMN verify_token SET DEFAULT replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
ALTER TABLE public.work_permits ALTER COLUMN verify_token SET NOT NULL;