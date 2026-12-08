-- Bloom PostgreSQL Schema for Self-Hosted Supabase
-- Migrated from Cloudflare D1 (SQLite) with PostgreSQL-native types,
-- composite integrity constraints, RLS policies, counter triggers, and RPCs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger function for updated_at
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. Auth & Rate Limiting (service_role only via RLS)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON public.sessions(expires_at);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  reset_at BIGINT NOT NULL
);

-- Atomic rate limit check/increment RPC
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE(allowed BOOLEAN, retry_after INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now BIGINT := EXTRACT(EPOCH FROM now())::BIGINT;
  v_reset BIGINT := v_now + p_window_seconds;
  v_count INTEGER;
  v_existing_reset BIGINT;
BEGIN
  INSERT INTO public.rate_limits (key, count, reset_at)
  VALUES (p_key, 1, v_reset)
  ON CONFLICT (key) DO UPDATE
    SET count = CASE
          WHEN public.rate_limits.reset_at <= v_now THEN 1
          ELSE public.rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN public.rate_limits.reset_at <= v_now THEN v_reset
          ELSE public.rate_limits.reset_at
        END
  RETURNING public.rate_limits.count, public.rate_limits.reset_at
  INTO v_count, v_existing_reset;

  IF v_count > p_limit THEN
    RETURN QUERY SELECT false, GREATEST(1, (v_existing_reset - v_now)::INTEGER);
  ELSE
    RETURN QUERY SELECT true, 0;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Profiles & User Settings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  preferred_name TEXT NOT NULL DEFAULT 'Friend' CHECK (char_length(preferred_name) BETWEEN 1 AND 40),
  last_period_start_date DATE,
  average_cycle_length SMALLINT NOT NULL DEFAULT 29 CHECK (average_cycle_length BETWEEN 15 AND 90),
  average_period_duration SMALLINT NOT NULL DEFAULT 5 CHECK (average_period_duration BETWEEN 1 AND 15),
  cycle_regularity TEXT NOT NULL DEFAULT 'regular'
    CHECK (cycle_regularity IN ('regular', 'somewhat-irregular', 'irregular', 'unsure')),
  tracking_goals TEXT[] NOT NULL DEFAULT '{}',
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'warm-editorial'
    CHECK (theme IN ('warm-editorial', 'rose-warmth', 'high-contrast')),
  period_reminder BOOLEAN NOT NULL DEFAULT true,
  period_reminder_days_before SMALLINT NOT NULL DEFAULT 2
    CHECK (period_reminder_days_before BETWEEN 1 AND 14),
  daily_checkin_reminder BOOLEAN NOT NULL DEFAULT true,
  symptom_log_reminder BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.saved_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  article_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, article_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_articles_user ON public.saved_articles(user_id);

-- ---------------------------------------------------------------------------
-- 3. Cycle, Period Flow, Symptom, Check-in & Journal Health Logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cycle_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE,
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date),
  UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_cycle_logs_user_start ON public.cycle_logs(user_id, start_date DESC);

CREATE TRIGGER trg_cycle_logs_updated_at
  BEFORE UPDATE ON public.cycle_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.period_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  flow_intensity TEXT NOT NULL CHECK (flow_intensity IN ('spotting', 'light', 'medium', 'heavy')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, log_date),
  FOREIGN KEY (cycle_id, user_id) REFERENCES public.cycle_logs(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_period_logs_user_date ON public.period_logs(user_id, log_date);
CREATE INDEX IF NOT EXISTS idx_period_logs_cycle_id ON public.period_logs(cycle_id);

CREATE TRIGGER trg_period_logs_updated_at
  BEFORE UPDATE ON public.period_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.symptom_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  symptom TEXT NOT NULL CHECK (symptom IN (
    'Cramps', 'Headaches', 'Bloating', 'Acne', 'Fatigue', 'Back pain',
    'Nausea', 'Breast tenderness', 'Anxiety', 'Irritability', 'Mood changes', 'Sleep quality'
  )),
  severity SMALLINT NOT NULL CHECK (severity BETWEEN 1 AND 5),
  log_date DATE NOT NULL,
  notes TEXT CHECK (notes IS NULL OR char_length(notes) <= 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_symptom_logs_user_date ON public.symptom_logs(user_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_symptom_logs_user_symptom ON public.symptom_logs(user_id, symptom);

CREATE TRIGGER trg_symptom_logs_updated_at
  BEFORE UPDATE ON public.symptom_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.daily_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  mood TEXT NOT NULL CHECK (mood IN (
    'calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable'
  )),
  energy SMALLINT NOT NULL CHECK (energy BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, log_date)
);

CREATE TRIGGER trg_daily_checkins_updated_at
  BEFORE UPDATE ON public.daily_checkins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  mood TEXT NOT NULL CHECK (mood IN (
    'calm', 'happy', 'grounded', 'sensitive', 'tired', 'anxious', 'irritable'
  )),
  entry_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_user_date ON public.journal_entries(user_id, entry_date DESC);

CREATE TRIGGER trg_journal_entries_updated_at
  BEFORE UPDATE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Community Posts, Comments & Reactions (with counter caches)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_display_name TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  topic TEXT NOT NULL CHECK (topic IN (
    'Cycle & Flow', 'Symptoms & Relief', 'Mood & Wellness', 'PCOS & Endo', 'Lifestyle'
  )),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 10 AND 1500),
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_created ON public.community_posts(created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_community_posts_topic ON public.community_posts(topic, created_at DESC, id DESC);

CREATE TRIGGER trg_community_posts_updated_at
  BEFORE UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.community_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_display_name TEXT NOT NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT false,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_comments_post ON public.community_comments(post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.community_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reaction_type TEXT NOT NULL DEFAULT 'like',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id, reaction_type)
);

CREATE INDEX IF NOT EXISTS idx_community_reactions_post ON public.community_reactions(post_id);

-- Counter cache triggers for community_posts
CREATE OR REPLACE FUNCTION public.sync_post_likes_count()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.community_posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.community_posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_community_reactions_count
  AFTER INSERT OR DELETE ON public.community_reactions
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_likes_count();

CREATE OR REPLACE FUNCTION public.sync_post_comments_count()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.community_posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.community_posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_community_comments_count
  AFTER INSERT OR DELETE ON public.community_comments
  FOR EACH ROW EXECUTE FUNCTION public.sync_post_comments_count();

-- ---------------------------------------------------------------------------
-- 5. Insights RPCs (single round-trip aggregations)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_insights_overview(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_cycles INTEGER;
  v_avg_cycle_length INTEGER;
  v_avg_period_duration INTEGER;
  v_total_symptoms INTEGER;
  v_total_checkins INTEGER;
  v_total_journal INTEGER;
BEGIN
  WITH ordered_cycles AS (
    SELECT
      start_date,
      end_date,
      LEAD(start_date) OVER (ORDER BY start_date ASC) AS next_start_date
    FROM public.cycle_logs
    WHERE user_id = p_user_id
  ),
  metrics AS (
    SELECT
      COUNT(*)::INTEGER AS total_cycles,
      ROUND(AVG(CASE
        WHEN next_start_date IS NOT NULL AND (next_start_date - start_date) BETWEEN 15 AND 90
        THEN (next_start_date - start_date)
      END))::INTEGER AS avg_len,
      ROUND(AVG(CASE
        WHEN end_date IS NOT NULL AND (end_date - start_date + 1) BETWEEN 1 AND 15
        THEN (end_date - start_date + 1)
      END))::INTEGER AS avg_dur
    FROM ordered_cycles
  )
  SELECT total_cycles, avg_len, avg_dur
  INTO v_total_cycles, v_avg_cycle_length, v_avg_period_duration
  FROM metrics;

  SELECT COUNT(*)::INTEGER INTO v_total_symptoms FROM public.symptom_logs WHERE user_id = p_user_id;
  SELECT COUNT(*)::INTEGER INTO v_total_checkins FROM public.daily_checkins WHERE user_id = p_user_id;
  SELECT COUNT(*)::INTEGER INTO v_total_journal FROM public.journal_entries WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'totalCycles', COALESCE(v_total_cycles, 0),
    'averageCycleLength', v_avg_cycle_length,
    'averagePeriodDuration', v_avg_period_duration,
    'totalSymptoms', COALESCE(v_total_symptoms, 0),
    'totalCheckins', COALESCE(v_total_checkins, 0),
    'totalJournalEntries', COALESCE(v_total_journal, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_insights_symptoms(p_user_id UUID)
RETURNS TABLE(symptom TEXT, count BIGINT, avg_severity NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    symptom,
    COUNT(*) AS count,
    ROUND(AVG(severity)::NUMERIC, 1) AS avg_severity
  FROM public.symptom_logs
  WHERE user_id = p_user_id
  GROUP BY symptom
  ORDER BY count DESC;
$$;

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security (RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cycle_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.period_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reactions ENABLE ROW LEVEL SECURITY;

-- Private health tables: strict owner-only policies for PostgREST authenticated role
CREATE POLICY profiles_owner ON public.profiles
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY user_settings_owner ON public.user_settings
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY saved_articles_owner ON public.saved_articles
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY cycle_logs_owner ON public.cycle_logs
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY period_logs_owner ON public.period_logs
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY symptom_logs_owner ON public.symptom_logs
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY daily_checkins_owner ON public.daily_checkins
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY journal_entries_owner ON public.journal_entries
  FOR ALL USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- Community tables: authenticated read, owner write/delete
CREATE POLICY community_posts_read ON public.community_posts
  FOR SELECT USING ((select auth.uid()) IS NOT NULL);
CREATE POLICY community_posts_insert ON public.community_posts
  FOR INSERT WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY community_posts_delete ON public.community_posts
  FOR DELETE USING (user_id = (select auth.uid()));

CREATE POLICY community_comments_read ON public.community_comments
  FOR SELECT USING ((select auth.uid()) IS NOT NULL);
CREATE POLICY community_comments_insert ON public.community_comments
  FOR INSERT WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY community_comments_delete ON public.community_comments
  FOR DELETE USING (user_id = (select auth.uid()));

CREATE POLICY community_reactions_read ON public.community_reactions
  FOR SELECT USING ((select auth.uid()) IS NOT NULL);
CREATE POLICY community_reactions_insert ON public.community_reactions
  FOR INSERT WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY community_reactions_delete ON public.community_reactions
  FOR DELETE USING (user_id = (select auth.uid()));
