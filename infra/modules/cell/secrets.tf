# Passwords for the two application roles. The bootstrap task creates the
# roles with these; the services read only the URL for their own role.

resource "random_password" "owner" {
  length  = 32
  special = false
}

resource "random_password" "app" {
  length  = 32
  special = false
}

locals {
  db_host = aws_db_instance.this.address
  db_url = {
    owner = "postgres://fina_owner:${random_password.owner.result}@${local.db_host}:5432/fina?sslmode=verify-full"
    app   = "postgres://fina_app:${random_password.app.result}@${local.db_host}:5432/fina?sslmode=verify-full"
  }
}

resource "aws_secretsmanager_secret" "db_owner" {
  name                    = "${local.name}/db/owner"
  description             = "fina_owner: migrations only"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "db_owner" {
  secret_id = aws_secretsmanager_secret.db_owner.id
  secret_string = jsonencode({
    url      = local.db_url.owner
    password = random_password.owner.result
  })
}

resource "aws_secretsmanager_secret" "db_app" {
  name                    = "${local.name}/db/app"
  description             = "fina_app: api and worker"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "db_app" {
  secret_id = aws_secretsmanager_secret.db_app.id
  secret_string = jsonencode({
    url      = local.db_url.app
    password = random_password.app.result
  })
}

resource "aws_secretsmanager_secret" "sentry_dsn" {
  name                    = "${local.name}/sentry-dsn"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "sentry_dsn" {
  secret_id     = aws_secretsmanager_secret.sentry_dsn.id
  secret_string = var.sentry_dsn
}

# Signs session cookies. Changing it signs everyone out.
resource "random_password" "auth" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret" "auth" {
  name                    = "${local.name}/auth-secret"
  description             = "Session signing key: api only"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret_version" "auth" {
  secret_id     = aws_secretsmanager_secret.auth.id
  secret_string = random_password.auth.result
}
