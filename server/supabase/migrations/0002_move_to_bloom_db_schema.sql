-- Move all Bloom tables and functions from public to "Bloom-db" schema
-- Note: PostgREST on self-hosted Supabase must also include "Bloom-db" in PGRST_DB_SCHEMAS.

CREATE SCHEMA IF NOT EXISTS "Bloom-db";

-- Move tables
ALTER TABLE public.users SET SCHEMA "Bloom-db";
ALTER TABLE public.sessions SET SCHEMA "Bloom-db";
ALTER TABLE public.rate_limits SET SCHEMA "Bloom-db";
ALTER TABLE public.profiles SET SCHEMA "Bloom-db";
ALTER TABLE public.user_settings SET SCHEMA "Bloom-db";
ALTER TABLE public.saved_articles SET SCHEMA "Bloom-db";
ALTER TABLE public.cycle_logs SET SCHEMA "Bloom-db";
ALTER TABLE public.period_logs SET SCHEMA "Bloom-db";
ALTER TABLE public.symptom_logs SET SCHEMA "Bloom-db";
ALTER TABLE public.daily_checkins SET SCHEMA "Bloom-db";
ALTER TABLE public.journal_entries SET SCHEMA "Bloom-db";
ALTER TABLE public.community_posts SET SCHEMA "Bloom-db";
ALTER TABLE public.community_comments SET SCHEMA "Bloom-db";
ALTER TABLE public.community_reactions SET SCHEMA "Bloom-db";

-- Move functions
ALTER FUNCTION public.set_updated_at() SET SCHEMA "Bloom-db";
ALTER FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) SET SCHEMA "Bloom-db";
ALTER FUNCTION public.sync_post_likes_count() SET SCHEMA "Bloom-db";
ALTER FUNCTION public.sync_post_comments_count() SET SCHEMA "Bloom-db";
ALTER FUNCTION public.get_insights_overview(UUID) SET SCHEMA "Bloom-db";
ALTER FUNCTION public.get_insights_symptoms(UUID) SET SCHEMA "Bloom-db";

-- Update function definitions to reference "Bloom-db" schema
CREATE OR REPLACE FUNCTION "Bloom-db".check_rate_limit(
  p_key TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE(allowed BOOLEAN, retry_after INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = "Bloom-db"
AS $$
DECLARE
  v_now BIGINT := EXTRACT(EPOCH FROM now())::BIGINT;
  v_reset BIGINT := v_now + p_window_seconds;
  v_count INTEGER;
  v_existing_reset BIGINT;
BEGIN
  INSERT INTO "Bloom-db".rate_limits (key, count, reset_at)
  VALUES (p_key, 1, v_reset)
  ON CONFLICT (key) DO UPDATE
    SET count = CASE
          WHEN "Bloom-db".rate_limits.reset_at <= v_now THEN 1
          ELSE "Bloom-db".rate_limits.count + 1
        END,
        reset_at = CASE
          WHEN "Bloom-db".rate_limits.reset_at <= v_now THEN v_reset
          ELSE "Bloom-db".rate_limits.reset_at
        END
  RETURNING "Bloom-db".rate_limits.count, "Bloom-db".rate_limits.reset_at
  INTO v_count, v_existing_reset;

  IF v_count > p_limit THEN
    RETURN QUERY SELECT false, GREATEST(1, (v_existing_reset - v_now)::INTEGER);
  ELSE
    RETURN QUERY SELECT true, 0;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION "Bloom-db".sync_post_likes_count()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE "Bloom-db".community_posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE "Bloom-db".community_posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION "Bloom-db".sync_post_comments_count()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE "Bloom-db".community_posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE "Bloom-db".community_posts SET comments_count = GREATEST(0, comments_count - 1) WHERE id = OLD.post_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION "Bloom-db".get_insights_overview(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = "Bloom-db"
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
    FROM "Bloom-db".cycle_logs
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

  SELECT COUNT(*)::INTEGER INTO v_total_symptoms FROM "Bloom-db".symptom_logs WHERE user_id = p_user_id;
  SELECT COUNT(*)::INTEGER INTO v_total_checkins FROM "Bloom-db".daily_checkins WHERE user_id = p_user_id;
  SELECT COUNT(*)::INTEGER INTO v_total_journal FROM "Bloom-db".journal_entries WHERE user_id = p_user_id;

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

CREATE OR REPLACE FUNCTION "Bloom-db".get_insights_symptoms(p_user_id UUID)
RETURNS TABLE(symptom TEXT, count BIGINT, avg_severity NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = "Bloom-db"
AS $$
  SELECT
    symptom,
    COUNT(*) AS count,
    ROUND(AVG(severity)::NUMERIC, 1) AS avg_severity
  FROM "Bloom-db".symptom_logs
  WHERE user_id = p_user_id
  GROUP BY symptom
  ORDER BY count DESC;
$$;

-- Grants for Supabase API roles
GRANT USAGE ON SCHEMA "Bloom-db" TO service_role, authenticated, anon;
GRANT ALL ON ALL TABLES IN SCHEMA "Bloom-db" TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA "Bloom-db" TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA "Bloom-db" TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "Bloom-db" TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA "Bloom-db" TO authenticated;

NOTIFY pgrst, 'reload schema';
