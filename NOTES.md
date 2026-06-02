# Candidate Notes

## Top Risks

1. **CRITICAL — Secrets leaked to client** — `jwtSecret` and `redisUrl` were in `runtimeConfig.public`, serialized into every page's client-side JS payload. Anyone could extract Redis credentials and the JWT signing key from the browser.

2. **CRITICAL — At-most-once queue causes permanent order loss** — The worker used `RPOP` which deletes the message before processing. A crash mid-flight permanently destroys the order payload with no recovery.

3. **CRITICAL — Worker crash cascade** — The retry path called `processOrder()` directly inside the catch block. A second failure had no handler, causing `process.exit(1)` and killing the entire container.

4. **HIGH — Boot config logs all connection strings and secrets** — The `config.js` startup log printed full DB URLs, Redis URLs, and JWT secret to stdout on every container start.

5. **HIGH — Terraform allows public DB access + wildcard IAM** — Security group allowed `0.0.0.0/0` on port 5432. IAM policy granted `Action: "*"` on `Resource: "*"`.

6. **HIGH — Health check is a no-op** — `/api/health` returned static JSON without verifying Postgres or Redis connectivity. Would green-light deploy even if the DB was down.

7. **HIGH — CI doesn't run tests, leaks debug token** — No Postgres/Redis services in CI, no test step, and an `echo` step dumps `$PAYMENT_TOKEN` to build logs.

8. **MEDIUM — No DB index on title sort** — `books.get.js` sorts by `ORDER BY title ASC` on every request with no index.

9. **MEDIUM — Docker runs as root, no .dockerignore** — Container runs as root user. Build context includes `node_modules`, `.git`, etc. slowing builds.

## Changes Made In 5 Hours

### Security (1 commit)

- Removed `jwtSecret` and `redisUrl` from `runtimeConfig.public` in `nuxt.config.js`. Only `apiBase` and `paymentToken` remain public.
- Replaced boot config secret dump with a log listing only which config variables are loaded (names only, not values).
- Annotated `.env.example` with server-only vs public-safe sections to prevent future leaks.

### Queue Reliability (1 commit)

- Replaced `RPOP` with `BRPOPLPUSH` in `queue.js`. Orders are atomically moved to `order_events:processing` before processing.
- Added `ackOrder()`, `nackOrder()`, and `deadLetter()` helpers for lifecycle management.
- Rewrote worker with structured retry: 3 attempts with exponential backoff (1s, 2s, 4s). Exhausted retries go to `order_events:dead` DLQ.
- Worker loop wraps `handleOrder` in try/catch so individual order failures never kill the process.

### CI & Observability (1 commit)

- Added Postgres and Redis service containers to CI workflow with health checks.
- Added `npm ci` (with cache) + `npm test` step after build.
- Removed the `echo "Debug token is $PAYMENT_TOKEN"` step.
- Rewrote health endpoint to verify Postgres (`SELECT 1`) and Redis (`PING`) with per-component latency and status. Uses static `import` for ioredis and `Date.now()` timing to avoid top-level await incompatibility with the es2019 build target.
- Smoke test (`tests/smoke.test.js`) still passes against the new health response structure.

### Infrastructure & Docker & DB (1 commit)

- Restricted Terraform DB security group ingress from `0.0.0.0/0` to `var.vpc_cidr`.
- Scoped IAM policy to ECR push/pull, ECS deploy, RDS describe, and CloudWatch write actions.
- Added non-root `nodeuser` to Dockerfile, `HEALTHCHECK`, and `.dockerignore`.
- Added `healthcheck:` blocks to db and redis in Compose with `depends_on: condition: service_healthy`.
- Added `idx_books_title` index on `books(title)` in both migration script and SQL init.
- Upgraded Dockerfile from `node:20` to `node:24`, added `chown` so `nodeuser` can access `/app` after `npm ci` runs as root.
- Generated `package-lock.json` inside a Linux `node:24` container (`npm install --package-lock-only`) to resolve platform-specific optional deps for reproducible `npm ci` builds.
- Bumped CI actions to `actions/checkout@v6` and `actions/setup-node@v6`.

## Skipped Scope

- **Full Terraform VPC/RDS/ECS/ALB setup** — Only snippets existed. Proper infra would take 3-4 hours alone and falls under the "basic infrastructure snippets" description in the README.
- **Multi-stage production Dockerfile** — Kept dev-mode CMD in the Dockerfile since `docker compose up` runs `npm run dev` and the requirement is local dev execution. A production build would need the Nuxt build output copied into the final stage.
- **API authentication** — No auth layer exists on any endpoint and `JWT_SECRET` is defined but unused. Adding auth to orders/cart would require client changes and is a product feature, not a reliability/security fix.
- **Payment token in runtimeConfig.public** — This follows the existing pattern (it's a public key, like Stripe's `pk_*` tokens) and the `.env.example` labels it as `PUBLIC`. Left as-is since it appears intentional.
- **Input validation on order/cart endpoints** — The POST handlers accept any body shape. This is product scope and the existing schema is permissive by design for the take-home.
- **Linting, type checking** — `package.json` has `"lint": "echo \"lint not configured\""`. Setting up ESLint + Prettier would be a quick win but didn't fit within the focused 5 fixes.

## How To Run And Test

```bash
# Start everything
docker compose up -d --build

# Wait for healthy, then seed
docker compose exec web npm run seed

# Verify health
curl http://localhost:3000/api/health

# Expected response:
# {"ok":true,"service":"bookstore","timestamp":"...","components":{"postgres":{"ok":true,"latency_ms":X},"redis":{"ok":true,"latency_ms":X}}}

# Browse books
curl http://localhost:3000/api/books

# Create an order
curl -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","items":[{"slug":"system-design-field-guide","quantity":1}]}'

# Check worker confirmed it
docker compose logs worker | grep confirmed

# Run smoke tests
docker compose exec web npm test
```

## Rollback / Cleanup Notes

```bash
# Full teardown (volumes included)
docker compose down -v

# Reset DB without losing volumes
docker compose down && docker compose up -d --build

# Verify no zombie processing queue entries
docker compose exec redis redis-cli LLEN order_events:processing
docker compose exec redis redis-cli LLEN order_events:dead

# Inspect dead-letter queue for stranded orders
docker compose exec redis redis-cli LRANGE order_events:dead 0 -1
```

## Next 30 / 60 / 90 Plan

- **30 days**: Deploy the CI pipeline, verify it catches regressions. Add integration test that creates an order and asserts it reaches `confirmed` status within a timeout. Add `npm run lint` with ESLint config.

- **60 days**: Complete Terraform with VPC (public/private subnets, NAT gateway), RDS Postgres, ECS Fargate for web+worker, and ALB. Move deployments from manual docker-compose to CI-triggered ECR push + ECS rolling update. Add SSL termination at ALB.

- **90 days**: Add structured logging (JSON format, correlation IDs). Add Prometheus metrics endpoint (`/metrics`) with request latency, order throughput, queue depth, and DB connection pool stats. Set up alerting on dead-letter queue depth > 0, health check failures, and >95th percentile latency.
