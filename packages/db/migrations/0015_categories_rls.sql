-- Row-level security for remembered categories: a person sees and changes only
-- their own.

ALTER TABLE category_rules ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE category_rules FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_isolation ON category_rules
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);
