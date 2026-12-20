# Certificates: one in this region for the ALB, one in us-east-1 for
# CloudFront (a CloudFront requirement).

resource "aws_acm_certificate" "api" {
  domain_name       = var.api_hostname
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate" "web" {
  provider          = aws.us_east_1
  domain_name       = var.web_hostname
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

locals {
  cert_validation = merge(
    { for o in aws_acm_certificate.api.domain_validation_options : "api-${o.domain_name}" => o },
    { for o in aws_acm_certificate.web.domain_validation_options : "web-${o.domain_name}" => o },
  )
}

resource "aws_route53_record" "cert_validation" {
  for_each        = local.cert_validation
  zone_id         = var.hosted_zone_id
  name            = each.value.resource_record_name
  type            = each.value.resource_record_type
  records         = [each.value.resource_record_value]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "api" {
  certificate_arn         = aws_acm_certificate.api.arn
  validation_record_fqdns = [for k, r in aws_route53_record.cert_validation : r.fqdn if startswith(k, "api-")]
}

resource "aws_acm_certificate_validation" "web" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.web.arn
  validation_record_fqdns = [for k, r in aws_route53_record.cert_validation : r.fqdn if startswith(k, "web-")]
}

resource "aws_route53_record" "api" {
  zone_id = var.hosted_zone_id
  name    = var.api_hostname
  type    = "A"
  alias {
    name                   = aws_lb.this.dns_name
    zone_id                = aws_lb.this.zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "web" {
  zone_id = var.hosted_zone_id
  name    = var.web_hostname
  type    = "A"
  alias {
    name                   = aws_cloudfront_distribution.web.domain_name
    zone_id                = aws_cloudfront_distribution.web.hosted_zone_id
    evaluate_target_health = false
  }
}
