# Candidate Notes

Fill this file during the assignment.

## Top Risks

- **Critical Security**: `app/nuxt.config.js` exposed `jwtSecret` and `redisUrl` in the `runtimeConfig.public` object, which sends these sensitive values directly to the frontend bundle.
- **CI/CD Security Leak**: `.github/workflows/ci.yml` printed the `PAYMENT_TOKEN` environment variable to stdout.
- **Infrastructure Security**: `infra/terraform/main.tf` had a Security Group allowing `0.0.0.0/0` ingress to port 5432 (Postgres), and an IAM policy with `Action = "*"` and `Resource = "*"`.
- **Dockerfile / Container Issues**: The container ran as `root`, built with `npm install` (instead of `npm ci`), lacked a `.dockerignore`, and defaulted to a development server (`npm run dev`) instead of a production build.

## Changes Made In 5 Hours

- Fixed Nuxt.js configuration to keep secrets on the server side (`app/nuxt.config.js`).
- Removed token leak and hardcoded environment secrets from CI pipeline (`.github/workflows/ci.yml`), replacing them with GitHub Secrets references (`${{ secrets.* }}`).
- Added a `.dockerignore` file to prevent copying unnecessary or sensitive files (`.env`, `.git`) into the image.
- Rewrote the `docker/Dockerfile` to be production-ready (uses `node:20-alpine` with `apk upgrade` for OS security patches, runs as a non-root user, and defaults to `npm run start`). (Note: used `npm install` instead of `npm ci` as `package-lock.json` is missing).
- Updated Terraform snippets (`infra/terraform/main.tf`) to restrict database access to a private CIDR block (`10.0.0.0/8`), apply the principle of least privilege to the IAM policy, and strictly pin Terraform/Provider versions.
- Removed hardcoded Postgres credentials from `docker-compose.yml`. Configured cascading `.env` loading (`.env.example` as required default, `.env` as optional override), allowing developers to create local overrides securely (since `.env` is in `.gitignore`).
- Added `.pre-commit-config.yaml` with hooks for Terraform, Dockerfile linting (hadolint), and general best practices.
## Skipped Scope

- I didn't change the worker logic or implement the actual queue since the focus was on critical security and infrastructure setup.
- Didn't set up full Terraform deployments (VPC, ECS/EKS clusters) as the snippet was just for demonstration, and it would require a cloud environment.
- Didn't add comprehensive testing or full CI/CD deployment logic (e.g., pushing the Docker image to a registry), simply stubbed it out since there's no registry configured.

## How To Run And Test

```bash
# Set up the environment variables
cp .env.example .env

# Start the local environment
docker compose up -d --build

# Verify the app is running
curl http://localhost:3000/api/health

# Verify the web container is running as the non-root user "appuser"
docker compose exec web whoami
# Verify no secrets are exposed in the client-side Nuxt payload (check the page source for jwtSecret)
```

## Evidence of Security Changes

- **Nuxt Runtime Config**: Verified `app/nuxt.config.js`. The `public` block no longer contains `jwtSecret` or `redisUrl`. These are now only accessible server-side via `runtimeConfig.jwtSecret` and `runtimeConfig.redisUrl`. This prevents them from being serialized into the `window.__NUXT__` payload sent to the browser.
- **CI Logs Leak**: Verified `.github/workflows/ci.yml`. The `echo "Debug token is $PAYMENT_TOKEN"` line has been completely removed and replaced with lint/test placeholders.
- **Infrastructure**: Verified `infra/terraform/main.tf`. The Postgres ingress CIDR is now `10.0.0.0/8`, meaning the database is no longer exposed to the public internet (`0.0.0.0/0`).

## Rollback / Cleanup Notes

- `docker compose down -v` to remove the containers and database volumes.
- Since no cloud resources were actually provisioned, no AWS cleanup is required.

## Next 30 / 60 / 90 Plan

- 30: Implement robust infrastructure as code (Terraform) for the full stack. Harden CI/CD (add linting, testing, semantic release, and Docker image pushing). Integrate vulnerability scanning for dependencies and container images (e.g., Trivy, Snyk, or Dependabot). Set up a staging environment. Improve local DevEx by implementing a UID-matching solution for Docker volumes to enable Nuxt Hot Module Replacement (live-reload) safely on Linux.
- 60: Introduce proper secret management (e.g., AWS Secrets Manager, HashiCorp Vault). Implement IaC security scanning (e.g., checkov, tfsec) and license scanning to ensure legal compliance.
- 90: Implement proper observability (metrics, logs, traces), autoscale the worker pool based on Redis queue depth, and set up alerts for high error rates or queue backups. Begin preparing for security compliance certifications (e.g., SOC2, ISO27001) by enforcing strict access controls and audit logs.
