/**
 * Video calls for members who don't want a selfie check:
 *
 *   pnpm --filter @swapyx/identity calls
 *   pnpm --filter @swapyx/identity calls pass <id>
 *   pnpm --filter @swapyx/identity calls fail <id> "The passport has expired."
 *
 * Uses DATABASE_URL. The member gets the reason as it is written here.
 */
import { getDb } from "@swapyx/db";
import { decideCall, waitingCalls } from "../src/checks";

const [command, checkId, reason] = process.argv.slice(2);

if (!command) {
  const calls = await waitingCalls(getDb());
  if (calls.length === 0) console.log("Nobody is waiting for a call.");
  for (const call of calls) {
    console.log(`${call.id}  ${call.askedAt.toISOString()}  ${call.email}`);
  }
} else if ((command === "pass" || command === "fail") && checkId) {
  await decideCall(getDb(), {
    checkId,
    passed: command === "pass",
    reason,
  });
  console.log("Saved. The member gets an e-mail.");
} else {
  console.error('Use: calls | calls pass <id> | calls fail <id> "reason"');
  process.exitCode = 1;
}
process.exit();
