
import "server-only";

import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { PRESENCE_TIMEOUT_SECONDS } from "@/config/presence";
import { db } from "@/lib/db";
import { userPresenceTable } from "@/db/schema";

export function isOnlineSql(lastSeenAt: AnyPgColumn) {
	return sql<boolean>`coalesce(
		${lastSeenAt} > now() - ${PRESENCE_TIMEOUT_SECONDS} * interval '1 second',
		false
	)`;
}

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
