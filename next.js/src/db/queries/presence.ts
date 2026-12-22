
import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { userPresenceTable } from "@/db/schema";

export async function updatePresence(userId: number) {
	if (
		!Number.isSafeInteger(userId) ||
		userId <= 0 ||
		userId > 2_147_483_647
	) {
		throw new Error("Invalid user ID.");
	}

	await db
		.insert(userPresenceTable)
		.values({
			userId,
			lastSeenAt: sql`now()`,
		})
		.onConflictDoUpdate({
			target: userPresenceTable.userId,
			set: {
				lastSeenAt: sql`now()`,
			},
		});
}
