terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }

  # Bucket created once by infra/bootstrap. S3-native locking, no DynamoDB.
  backend "s3" {
    key          = "envs/staging/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
    # bucket comes from backend.hcl: terraform init -backend-config=backend.hcl
  }
}

provider "aws" {
  region = "ap-south-1"
  default_tags {
    tags = { project = "fina", env = "staging", managed_by = "terraform" }
  }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = { project = "fina", env = "staging", managed_by = "terraform" }
  }
}

variable "domain_name" {
  type = string
}

variable "hosted_zone_id" {
  type = string
}

variable "sentry_dsn" {
  type      = string
  sensitive = true
}

variable "github_repository" {
  type    = string
  default = "chatterjeedeep08/Fina"
}

variable "github_owner_id" {
  type    = string
  default = "54524272"
}

variable "github_repository_id" {
  type    = string
  default = "1487292708"
}

module "cell" {
  source    = "../../modules/cell"
  providers = { aws = aws, aws.us_east_1 = aws.us_east_1 }

  env            = "staging"
  domain_name    = var.domain_name
  hosted_zone_id = var.hosted_zone_id
  web_hostname   = "staging.${var.domain_name}"
  api_hostname   = "api.staging.${var.domain_name}"
  sentry_dsn     = var.sentry_dsn

  # Small and cheap: single-AZ micro database, 0.25 vCPU per container, no
  # NAT gateway. Test data only, so the whole cell can be destroyed when idle.
  nat_gateway              = false
  disposable               = true
  db_backup_retention_days = 1
  db_instance_class        = "db.t4g.micro"
  db_multi_az              = false
  db_deletion_protection   = false
  api_desired_count        = 1
}

module "github_deploy" {
  source = "../../modules/github-deploy"

  name                        = "fina-staging"
  github_repository           = var.github_repository
  github_owner_id             = var.github_owner_id
  github_repository_id        = var.github_repository_id
  ecr_repository_arn          = module.cell.ecr_repository_arn
  ecs_cluster                 = module.cell.ecs_cluster
  pass_role_arns              = [module.cell.execution_role_arn, module.cell.task_role_arn]
  web_bucket_arn              = module.cell.web_bucket_arn
  cloudfront_distribution_arn = module.cell.cloudfront_distribution_arn
}

output "github_variables" {
  description = "Copy these into the repository's Actions variables (see infra/README.md)."
  value = {
    STAGING_AWS_REGION               = module.cell.aws_region
    STAGING_DEPLOY_ROLE_ARN          = module.github_deploy.role_arn
    STAGING_ECR_REPOSITORY           = module.cell.ecr_repository_url
    STAGING_ECS_CLUSTER              = module.cell.ecs_cluster
    STAGING_ECS_SERVICE              = module.cell.ecs_service
    STAGING_TASK_FAMILY_API          = module.cell.task_family_api
    STAGING_TASK_FAMILY_MIGRATE      = module.cell.task_family_migrate
    STAGING_TASK_FAMILY_BOOTSTRAP_DB = module.cell.task_family_bootstrap_db
    STAGING_SUBNETS                  = join(",", module.cell.task_subnet_ids)
    STAGING_ASSIGN_PUBLIC_IP         = module.cell.task_assign_public_ip
    STAGING_SECURITY_GROUP           = module.cell.tasks_security_group_id
    STAGING_WEB_BUCKET               = module.cell.web_bucket
    STAGING_CLOUDFRONT_ID            = module.cell.cloudfront_distribution_id
    STAGING_URL                      = module.cell.web_url
  }
}
