import "server-only";

import { createHash } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { loginSessionsTable } from "@/db/schema";
import { getAuthConfig } from "@/lib/auth/config";
import { db } from "@/lib/db";

type ChatSession = {
	tokenHash: string;
	userId: number;
};

export async function isChatSessionActive(session: ChatSession) {
	// Receiving heartbeats must not extend an idle session indefinitely.
	const [active] = await db
		.select({ userId: loginSessionsTable.userId })
		.from(loginSessionsTable)
		.where(
			and(
				eq(loginSessionsTable.tokenHash, session.tokenHash),
				eq(loginSessionsTable.userId, session.userId),
				gt(loginSessionsTable.expiresAt, sql`now()`),
				gt(loginSessionsTable.idleExpiresAt, sql`now()`),
			),
		)
		.limit(1);

	return Boolean(active);
}

export async function getCurrentChatSession(): Promise<ChatSession | null> {
	const token = (await cookies()).get(getAuthConfig().cookieName)?.value;

	if (!token || !/^[a-f0-9]{64}$/.test(token))
	{
		return null;
	}

	const tokenHash = createHash("sha256").update(token).digest("hex");
	const [session] = await db
		.select({ tokenHash: loginSessionsTable.tokenHash, userId: loginSessionsTable.userId })
		.from(loginSessionsTable)
		.where(
			and(
				eq(loginSessionsTable.tokenHash, tokenHash),
				gt(loginSessionsTable.expiresAt, sql`now()`),
				gt(loginSessionsTable.idleExpiresAt, sql`now()`),
			),
		)
		.limit(1);

	return session ?? null;
}
