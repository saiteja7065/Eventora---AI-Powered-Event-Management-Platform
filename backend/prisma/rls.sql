-- Lock down Supabase's auto-generated REST API (PostgREST) for app tables.
--
-- The app never reads these tables with the public anon key: all access goes
-- through the Express backend via Prisma, which connects as the `postgres`
-- role and is not affected by RLS. Enabling RLS with no policies therefore
-- blocks direct public access without changing app behaviour.
--
-- Re-run after any schema reset:  npm run db:rls --workspace=backend

ALTER TABLE public.users            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_analytics  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_view_hours ENABLE ROW LEVEL SECURITY;
