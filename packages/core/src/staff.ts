import { users } from "@swapyx/db";
import { eq } from "drizzle-orm";
import { DomainError } from "./errors";
import type { Executor } from "./tx";

/** Asked again here, whatever the caller checked before. */
export async function requireStaff(
  tx: Executor,
  userId: string,
): Promise<void> {
  const [user] = await tx
    .select({ isStaff: users.isStaff, status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.isStaff || user.status === "suspended") {
    throw new DomainError("FORBIDDEN", "Only the Swapyx team can do this.");
  }
}
