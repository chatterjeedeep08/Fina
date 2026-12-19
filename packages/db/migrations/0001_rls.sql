-- Row-level security for user-owned tables.
--
-- ENABLE turns policies on; FORCE applies them to the table owner as well.
-- Policies read app.user_id, which withUser() sets per transaction. With no
-- user id set, current_setting(..., true) is NULL or '' (once the setting has
-- been used on a pooled connection), and NULLIF turns '' into NULL so the
-- comparison is false instead of a uuid cast error.

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_isolation ON users
  USING (id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.user_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE user_settings FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_isolation ON user_settings
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);
