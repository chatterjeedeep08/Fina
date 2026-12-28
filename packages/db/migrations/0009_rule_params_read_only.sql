-- The API and worker only read the rules. Migrations write them, as fina_owner.

REVOKE INSERT, UPDATE, DELETE ON rule_params FROM fina_app;
