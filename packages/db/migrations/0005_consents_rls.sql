-- Row-level security for consents: a person sees and adds only their own.
--
-- The table is a record of what people agreed to, so nothing the API or worker
-- does may rewrite it. Deleting the user still removes their rows: Postgres
-- runs the foreign key's cascade as the table owner.

ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE consents FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_isolation ON consents
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);
--> statement-breakpoint
REVOKE UPDATE, DELETE ON consents FROM fina_app;
