import { pool } from "../db/client.js";
import { log, error } from "../utils/logger.js";

const { performance } = await import("node:perf_hooks");

async function checkPostgres() {
  const start = performance.now();
  try {
    await pool.query("SELECT 1");
    const ms = Math.round(performance.now() - start);
    return { ok: true, latency_ms: ms };
  } catch (err) {
    error("health: postgres check failed", { message: err.message });
    return { ok: false, error: err.message };
  }
}

async function checkRedis() {
  const start = performance.now();
  try {
    const { default: Redis } = await import("ioredis");
    const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
      connectTimeout: 3000,
      maxRetriesPerRequest: 1,
      lazyConnect: true
    });
    await redis.connect();
    await redis.ping();
    redis.disconnect();
    const ms = Math.round(performance.now() - start);
    return { ok: true, latency_ms: ms };
  } catch (err) {
    error("health: redis check failed", { message: err.message });
    return { ok: false, error: err.message };
  }
}

export default defineEventHandler(async () => {
  const [pg, redis] = await Promise.all([checkPostgres(), checkRedis()]);
  const ok = pg.ok && redis.ok;

  return {
    ok,
    service: "bookstore",
    timestamp: new Date().toISOString(),
    components: {
      postgres: pg,
      redis
    }
  };
});