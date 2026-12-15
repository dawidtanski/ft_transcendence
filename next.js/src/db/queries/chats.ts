import "server-only";

import { and, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { chatsTable } from "@/db/schema";

export async function findOrCreatePrivateChat(
	currentUserId: number,
	otherUserId: number,
) {
	if (
		!Number.isSafeInteger(currentUserId) ||
		!Number.isSafeInteger(otherUserId) ||
		currentUserId <= 0 ||
		otherUserId <= 0
	) {
		throw new Error("Invalid user ID.");
	}

	if (currentUserId === otherUserId) {
		throw new Error("You cannot chat with yourself.");
	}

	const firstUserId = Math.min(currentUserId, otherUserId);
	const secondUserId = Math.max(currentUserId, otherUserId);

	const [created] = await db
		.insert(chatsTable)
		.values({ firstUserId, secondUserId })
		.onConflictDoNothing({
			target: [
				chatsTable.firstUserId,
				chatsTable.secondUserId,
			],
		})
		.returning({ id: chatsTable.id });

	if (created) return created;

	const [existing] = await db
		.select({ id: chatsTable.id })
		.from(chatsTable)
		.where(
			and(
				eq(chatsTable.firstUserId, firstUserId),
				eq(chatsTable.secondUserId, secondUserId),
			),
		)
		.limit(1);

	if (!existing) {
		throw new Error("Could not find or create the chat.");
	}

	return existing;
}

export async function findChatForUser(
	chatId: number,
	currentUserId: number,
) {
	const [chat] = await db
		.select({
			id: chatsTable.id,
			firstUserId: chatsTable.firstUserId,
			secondUserId: chatsTable.secondUserId,
		})
		.from(chatsTable)
		.where(
			and(
				eq(chatsTable.id, chatId),
				or(
					eq(chatsTable.firstUserId, currentUserId),
					eq(chatsTable.secondUserId, currentUserId),
				),
			),
		)
		.limit(1);

	return chat ?? null;
}
