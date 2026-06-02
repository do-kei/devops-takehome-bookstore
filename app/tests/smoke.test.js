import test from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import Redis from "ioredis";

const DATABASE_URL = process.env.DATABASE_URL || "postgres://bookstore:bookstore_password@localhost:5432/bookstore";
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

test("postgres accepts connections", async () => {
  const pool = new pg.Pool({ connectionString: DATABASE_URL });
  const { rows } = await pool.query("SELECT 1 as ok");
  assert.equal(rows[0].ok, 1);
  await pool.end();
});

test("redis responds to ping", async () => {
  const redis = new Redis(REDIS_URL, { connectTimeout: 3000, maxRetriesPerRequest: 1 });
  const pong = await redis.ping();
  assert.equal(pong, "PONG");
  redis.disconnect();
});