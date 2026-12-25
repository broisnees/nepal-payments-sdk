import { openAttempts } from "./store.ts";
import { settle } from "./payments.ts";

for (const attemptId of await openAttempts()) {
  try {
    console.log(attemptId, await settle(attemptId));
  } catch (error) {
    // Leave the attempt open. The next run tries again.
    console.error(attemptId, error instanceof Error ? error.message : error);
  }
}
process.exit();
