variable "env" {
  description = "Environment name, e.g. staging or production."
  type        = string
}

variable "domain_name" {
  description = "Apex domain in Route 53, e.g. fina.app."
  type        = string
}

variable "hosted_zone_id" {
  description = "Route 53 hosted zone ID for domain_name."
  type        = string
}

variable "web_hostname" {
  description = "Hostname for the web app and /api/*, e.g. staging.fina.app."
  type        = string
}

variable "api_hostname" {
  description = "Hostname for the ALB, e.g. api.staging.fina.app."
  type        = string
}

variable "vpc_cidr" {
  type    = string
  default = "10.20.0.0/16"
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_allocated_storage_gb" {
  type    = number
  default = 20
}

variable "db_backup_retention_days" {
  description = "Automated backup retention. The AWS Free plan may reject more than 1."
  type        = number
  default     = 7
}

variable "nat_gateway" {
  description = "Run tasks in private subnets behind a NAT gateway. When false, tasks get public IPs in the public subnets; inbound is still only from the ALB."
  type        = bool
  default     = true
}

variable "disposable" {
  description = "Let terraform destroy remove everything: no final database snapshot, no secret recovery window, non-empty bucket and image repository deleted. Never for real user data."
  type        = bool
  default     = false
}

variable "db_deletion_protection" {
  type    = bool
  default = true
}

variable "api_desired_count" {
  type    = number
  default = 1
}

variable "container_cpu" {
  description = "CPU units for each of the api and worker containers (256 = 0.25 vCPU)."
  type        = number
  default     = 256
}

variable "container_memory" {
  description = "Memory in MiB for each of the api and worker containers."
  type        = number
  default     = 512
}

variable "image_tag" {
  description = "Image tag for the first task definition. CI registers later revisions."
  type        = string
  default     = "bootstrap"
}

variable "sentry_dsn" {
  description = "Sentry DSN (EU data region) for the api and worker."
  type        = string
  sensitive   = true
}

variable "log_retention_days" {
  type    = number
  default = 30
}
