resource "aws_ecs_cluster" "this" {
  name = local.name
  setting {
    name  = "containerInsights"
    value = "disabled"
  }
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${local.name}/api"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/ecs/${local.name}/worker"
  retention_in_days = var.log_retention_days
}

resource "aws_cloudwatch_log_group" "ops" {
  name              = "/ecs/${local.name}/ops"
  retention_in_days = var.log_retention_days
}

locals {
  image = "${aws_ecr_repository.api.repository_url}:${var.image_tag}"

  common_env = [
    { name = "APP_ENV", value = var.env },
  ]

  log_config = { for k, g in {
    api    = aws_cloudwatch_log_group.api.name
    worker = aws_cloudwatch_log_group.worker.name
    ops    = aws_cloudwatch_log_group.ops.name
    } : k => {
    logDriver = "awslogs"
    options = {
      awslogs-group         = g
      awslogs-region        = local.region
      awslogs-stream-prefix = k
    }
  } }

  app_secrets = [
    { name = "DATABASE_URL", valueFrom = "${aws_secretsmanager_secret.db_app.arn}:url::" },
    { name = "SENTRY_DSN", valueFrom = aws_secretsmanager_secret.sentry_dsn.arn },
  ]
}

# The long-running task: api and worker share one task, so one deploy
# moves both to the same image.
resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.container_cpu * 2
  memory                   = var.container_memory * 2
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }
  container_definitions = jsonencode([
    {
      name         = "api"
      image        = local.image
      essential    = true
      cpu          = var.container_cpu
      memory       = var.container_memory
      command      = ["node", "--enable-source-maps", "dist/server.js"]
      portMappings = [{ containerPort = 3000, protocol = "tcp" }]
      environment = concat(local.common_env, [
        { name = "API_PUBLIC_URL", value = "https://${var.web_hostname}/api" },
      ])
      secrets = concat(local.app_secrets, [
        { name = "AUTH_SECRET", valueFrom = aws_secretsmanager_secret.auth.arn },
      ])
      logConfiguration       = local.log_config.api
      readonlyRootFilesystem = true
    },
    {
      name                   = "worker"
      image                  = local.image
      essential              = true
      cpu                    = var.container_cpu
      memory                 = var.container_memory
      command                = ["node", "--enable-source-maps", "dist/worker.js"]
      environment            = local.common_env
      secrets                = local.app_secrets
      logConfiguration       = local.log_config.worker
      readonlyRootFilesystem = true
    },
  ])
}

# One-off: schema migrations and pg-boss setup, as fina_owner. CI runs it
# before every deploy.
resource "aws_ecs_task_definition" "migrate" {
  family                   = "${local.name}-migrate"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  container_definitions = jsonencode([{
    name             = "migrate"
    image            = local.image
    essential        = true
    command          = ["node", "--enable-source-maps", "dist/migrate.js"]
    environment      = local.common_env
    secrets          = [{ name = "DATABASE_URL_OWNER", valueFrom = "${aws_secretsmanager_secret.db_owner.arn}:url::" }]
    logConfiguration = local.log_config.ops
  }])
}

# One-off, run by hand once after the first apply: creates the fina_owner
# and fina_app roles with the master user. See infra/README.md.
resource "aws_ecs_task_definition" "bootstrap_db" {
  family                   = "${local.name}-bootstrap-db"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn
  container_definitions = jsonencode([{
    name      = "bootstrap-db"
    image     = local.image
    essential = true
    command   = ["node", "--enable-source-maps", "dist/bootstrap-db.js"]
    environment = [
      { name = "PGHOST", value = aws_db_instance.this.address },
      { name = "PGDATABASE", value = "fina" },
      { name = "PGSSLMODE", value = "verify-full" },
    ]
    secrets = [
      { name = "PGUSER", valueFrom = "${aws_db_instance.this.master_user_secret[0].secret_arn}:username::" },
      { name = "PGPASSWORD", valueFrom = "${aws_db_instance.this.master_user_secret[0].secret_arn}:password::" },
      { name = "FINA_OWNER_PASSWORD", valueFrom = "${aws_secretsmanager_secret.db_owner.arn}:password::" },
      { name = "FINA_APP_PASSWORD", valueFrom = "${aws_secretsmanager_secret.db_app.arn}:password::" },
    ]
    logConfiguration = local.log_config.ops
  }])
}

resource "aws_ecs_service" "api" {
  name                               = "fina-api"
  cluster                            = aws_ecs_cluster.this.id
  task_definition                    = aws_ecs_task_definition.api.arn
  desired_count                      = var.api_desired_count
  launch_type                        = "FARGATE"
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  health_check_grace_period_seconds  = 30
  enable_execute_command             = false

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.tasks.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 3000
  }

  # CI registers new task definition revisions on every deploy.
  lifecycle {
    ignore_changes = [task_definition]
  }

  depends_on = [aws_lb_listener.https]
}
