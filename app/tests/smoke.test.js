import test from "node:test";
import assert from "node:assert/strict";
import { createEvent } from "h3";
import handler from "../server/api/health.get.js";

test("health endpoint returns ok when services are up", async () => {
  const event = createEvent(new Request("http://localhost/api/health"));
  const body = await handler(event);

  assert.equal(body.ok, true);
  assert.equal(body.service, "bookstore");
  assert.equal(body.components.postgres.ok, true);
  assert.equal(typeof body.components.postgres.latency_ms, "number");
  assert.equal(body.components.redis.ok, true);
  assert.equal(typeof body.components.redis.latency_ms, "number");
});