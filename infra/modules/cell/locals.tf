data "aws_region" "current" {}
data "aws_caller_identity" "current" {}
data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  name   = "fina-${var.env}"
  region = data.aws_region.current.region
  azs    = slice(data.aws_availability_zones.available.names, 0, 2)

  task_subnet_ids = var.nat_gateway ? aws_subnet.private[*].id : aws_subnet.public[*].id
}
