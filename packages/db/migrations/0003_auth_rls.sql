-- Row-level security for sign-in.
--
-- Sign-in looks people up by email and sessions up by token, before any user
-- id is known, so app.user_id cannot scope those queries. Better Auth gets its
-- own pool (createAuthDb) whose connections start with app.auth_service = 'on'.
-- The policies below accept only that setting: request handlers, which use
-- withUser(), see no rows in the sign-in tables, and still see only their own
-- row in users.

CREATE POLICY auth_service ON users
  USING (current_setting('app.auth_service', true) = 'on')
  WITH CHECK (current_setting('app.auth_service', true) = 'on');
--> statement-breakpoint
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sessions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auth_service ON sessions
  USING (current_setting('app.auth_service', true) = 'on')
  WITH CHECK (current_setting('app.auth_service', true) = 'on');
--> statement-breakpoint
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE accounts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auth_service ON accounts
  USING (current_setting('app.auth_service', true) = 'on')
  WITH CHECK (current_setting('app.auth_service', true) = 'on');
--> statement-breakpoint
ALTER TABLE verifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verifications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auth_service ON verifications
  USING (current_setting('app.auth_service', true) = 'on')
  WITH CHECK (current_setting('app.auth_service', true) = 'on');
--> statement-breakpoint
ALTER TABLE code_send_limits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE code_send_limits FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY auth_service ON code_send_limits
  USING (current_setting('app.auth_service', true) = 'on')
  WITH CHECK (current_setting('app.auth_service', true) = 'on');
