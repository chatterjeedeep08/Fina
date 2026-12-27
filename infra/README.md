# Infrastructure and operations

Staging runs in AWS ap-south-1. Everything for one region is in `modules/cell`; `envs/staging` calls it with small sizes. The EU cell will be another env calling the same module in eu-central-1.

```
infra/
  bootstrap/          state bucket, applied once by hand with local state
  modules/cell/       VPC, ECR, ECS, ALB, RDS, S3 + CloudFront, secrets, IAM
  modules/github-deploy/  GitHub OIDC provider and the deploy role
  envs/staging/       the staging cell
  docker/postgres/    local database init (docker compose)
```

## First-time setup

Prerequisites: the AWS account, a Route 53 hosted zone for the domain, a Sentry project in the EU region, and Terraform 1.10 or later. Sign in with `aws login` first (AWS CLI 2.32 or later).

1. State bucket, once per account:

   ```sh
   cd infra/bootstrap
   terraform init && terraform apply
   ```

2. Staging. Copy `backend.hcl.example` to `backend.hcl` and `terraform.tfvars.example` to `terraform.tfvars`, fill both in, then:

   ```sh
   cd infra/envs/staging
   terraform init "-backend-config=backend.hcl"   # PowerShell needs the quotes
   terraform providers lock -platform=linux_amd64 -platform=windows_amd64 -platform=darwin_arm64
   terraform plan -out=tfplan      # paste the summary into the PR for review
   terraform apply tfplan
   ```

   Commit the `.terraform.lock.hcl` files the lock step creates. After apply, `https://api.staging.<domain>/health` answers 503 because no image exists yet.

3. Repository variables. Print them with `terraform output github_variables` and add each one under GitHub → Settings → Secrets and variables → Actions → Variables. None of them is a secret; the deploy authenticates through OIDC.

4. First deploy. In the Actions tab, run **Deploy staging** with **Create the fina_owner and fina_app roles first** ticked. That step uses the RDS master user to create both roles with the passwords Terraform stored in Secrets Manager, then the run continues with migrations and the rollout. It should finish with "Staging is serving <sha>". Every later deploy runs on merge to `main` without the box ticked; ticking it again only resets the two passwords to the stored ones.

5. Branch protection on `main`: require a pull request, and require the **Lint, typecheck, test**, **Container image builds** and **Terraform fmt and validate** checks.

## Deploying

Merge to `main`. The workflow builds the image tagged with the commit SHA, runs migrations as a one-off task (stopping if they fail, before any traffic moves), rolls the service, uploads the web build to S3, invalidates CloudFront and waits until `/api/health` reports the new commit. Expect 8 to 12 minutes.

ECS keeps the previous tasks serving until the new ones pass the ALB health check, and the deployment circuit breaker rolls back on its own if they never do.

## Rolling back

Point the service at the previous task definition revision. Images are immutable and stay in ECR (the last 20), so this takes a minute:

```sh
aws ecs list-task-definitions --family-prefix fina-staging-api --sort DESC --max-items 5
aws ecs update-service --cluster fina-staging --service fina-api \
  --task-definition fina-staging-api:<previous revision>
aws ecs wait services-stable --cluster fina-staging --services fina-api
```

Migrations are not rolled back. Write them so the previous release still works against the new schema: add columns and tables first, remove them a release later.

Re-running an old deploy workflow run fails at the image push, because the tag already exists. Roll back with the commands above, or revert the commit on `main`.

## Logs

```sh
aws logs tail /ecs/fina-staging/api --follow
aws logs tail /ecs/fina-staging/worker --since 1h
aws logs tail /ecs/fina-staging/ops --since 1h        # migrations and bootstrap
```

Every request log line carries `reqId`, which the API also returns as the `x-request-id` header.

## Cost

Staging costs about $68 a month left running, or about $2.20 a day (ap-south-1 list prices, December 2026): the ALB and its two public IPv4 addresses $25, one 0.5 vCPU / 1 GB Fargate task and its address $23, a db.t4g.micro with 20 GB $18, secrets and the hosted zone $2. Tax and traffic are extra. There is no NAT gateway; setting `nat_gateway = true` adds about $41.

Everything in `envs/staging` is disposable, so take it down when nobody is testing:

```sh
terraform destroy    # deletes the staging database and all its data
```

To bring it back, repeat steps 2 to 4 of the first-time setup. The web bucket, CloudFront ID, subnets and security group change each time, so copy the GitHub variables again. Until then, deploys to staging fail.

## Database access

There is no bastion. For a one-off query, run a task from the image with `node -e` and the `fina_app` secret, or add a temporary bastion when a sprint needs one.
