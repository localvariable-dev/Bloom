CREATE TABLE IF NOT EXISTS "Bloom-db".push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES "Bloom-db".users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON "Bloom-db".push_subscriptions(user_id);

CREATE TRIGGER trg_push_subscriptions_updated_at
  BEFORE UPDATE ON "Bloom-db".push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION "Bloom-db".set_updated_at();
