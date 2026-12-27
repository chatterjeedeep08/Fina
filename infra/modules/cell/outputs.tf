# The deploy workflow reads these as GitHub environment variables; see
# infra/README.md for the one-time copy.

output "aws_region" {
  value = local.region
}

output "ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "ecs_cluster" {
  value = aws_ecs_cluster.this.name
}

output "ecs_service" {
  value = aws_ecs_service.api.name
}

output "task_family_api" {
  value = aws_ecs_task_definition.api.family
}

output "task_family_migrate" {
  value = aws_ecs_task_definition.migrate.family
}

output "task_family_bootstrap_db" {
  value = aws_ecs_task_definition.bootstrap_db.family
}

output "task_subnet_ids" {
  value = local.task_subnet_ids
}

output "task_assign_public_ip" {
  value = var.nat_gateway ? "DISABLED" : "ENABLED"
}

output "tasks_security_group_id" {
  value = aws_security_group.tasks.id
}

output "web_bucket" {
  value = aws_s3_bucket.web.bucket
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.web.id
}

output "web_url" {
  value = "https://${var.web_hostname}"
}

output "execution_role_arn" {
  value = aws_iam_role.execution.arn
}

output "task_role_arn" {
  value = aws_iam_role.task.arn
}

output "web_bucket_arn" {
  value = aws_s3_bucket.web.arn
}

output "cloudfront_distribution_arn" {
  value = aws_cloudfront_distribution.web.arn
}

output "ecr_repository_arn" {
  value = aws_ecr_repository.api.arn
}
