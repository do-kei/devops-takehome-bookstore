import Redis from "ioredis";
import { config } from "../utils/config.js";

const redis = new Redis(config.redisUrl);

const MAIN_QUEUE = "order_events";
const PROCESSING_QUEUE = "order_events:processing";
const DEAD_QUEUE = "order_events:dead";

export async function enqueueOrder(order) {
  await redis.lpush(MAIN_QUEUE, JSON.stringify(order));
}

export async function getNextOrder() {
  const raw = await redis.brpoplpush(MAIN_QUEUE, PROCESSING_QUEUE, 5);
  return raw;
}

export async function ackOrder(raw) {
  await redis.lrem(PROCESSING_QUEUE, 1, raw);
}

export async function nackOrder(raw) {
  await redis.lrem(PROCESSING_QUEUE, 1, raw);
  await redis.lpush(MAIN_QUEUE, raw);
}

export async function deadLetter(raw) {
  await redis.lrem(PROCESSING_QUEUE, 1, raw);
  await redis.lpush(DEAD_QUEUE, raw);
}

export async function closeQueue() {
  redis.disconnect();
}
