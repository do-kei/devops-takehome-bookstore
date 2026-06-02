import { getNextOrder, ackOrder, nackOrder, deadLetter } from "./queue.js";
import { query } from "../db/client.js";
import { log, error } from "../utils/logger.js";

const MAX_RETRIES = 3;

async function processOrder(order) {
  if (Math.random() < 0.15) {
    throw new Error("simulated flaky confirmation provider");
  }

  await query("UPDATE orders SET status = 'confirmed' WHERE id = $1", [order.order_id]);
}

async function handleOrder(rawOrder) {
  const order = JSON.parse(rawOrder);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      log(`processing order attempt ${attempt}/${MAX_RETRIES}`, { order_id: order.order_id });
      await processOrder(order);
      await ackOrder(rawOrder);
      log("confirmed order", { order_id: order.order_id, email: order.email });
      return;
    } catch (err) {
      error(`order processing failed attempt ${attempt}/${MAX_RETRIES}`, {
        message: err.message,
        order_id: order.order_id
      });

      if (attempt < MAX_RETRIES) {
        const delay = Math.pow(2, attempt) * 500;
        await new Promise((resolve) => setTimeout(resolve, delay));
        await nackOrder(rawOrder);
      } else {
        await deadLetter(rawOrder);
        error("order exhausted retries, moved to DLQ", { order_id: order.order_id });
      }
    }
  }
}

async function main() {
  log("worker started");

  while (true) {
    try {
      const rawOrder = await getNextOrder();
      if (!rawOrder) continue;

      await handleOrder(rawOrder);
    } catch (err) {
      error("worker loop error, continuing", { message: err.message, stack: err.stack });
    }
  }
}

main().catch((err) => {
  error("worker fatal crash", { message: err.message, stack: err.stack });
  process.exit(1);
});
