import { pool } from "../db/client.js";
import { log, error } from "../utils/logger.js";
import Redis from "ioredis";

async function checkPostgres() {
  const start = Date.now();
  try {
    await pool.query("SELECT 1");
    const ms = Date.now() - start;
    return { ok: true, latency_ms: ms };
  } catch (err) {
    error("health: postgres check failed", { message: err.message });
    return { ok: false, error: err.message };
  }
}

async function checkRedis() {
  const start = Date.now();
  try {
    const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
      connectTimeout: 3000,
      maxRetriesPerRequest: 1,
      lazyConnect: true
    });
    await redis.connect();
    await redis.ping();
    redis.disconnect();
    const ms = Date.now() - start;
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
