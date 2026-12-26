import "server-only";

import { and, desc, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { isOnlineSql } from "@/db/queries/presence";
import { chatsTable, messagesTable, usersTable, userPresenceTable, } from "@/db/schema";

export async function getUserChats(currentUserId: number) {
	if (
		!Number.isSafeInteger(currentUserId) ||
		currentUserId <= 0 ||
		currentUserId > 2_147_483_647
	) {
		throw new Error("Invalid user ID.");
	}

	const recipient = alias(usersTable, "chat_recipient");

	// Read the latest message for each chat, including chats without messages.
	const lastMessage = db
		.select({
			id: messagesTable.id,
			senderId: messagesTable.senderId,
			body: messagesTable.body,
			createdAt: messagesTable.createdAt,
		})
		.from(messagesTable)
		.where(eq(messagesTable.chatId, chatsTable.id))
		.orderBy(desc(messagesTable.createdAt), desc(messagesTable.id))
		.limit(1)
		.as("last_message");

	return db
		.select({
			id: chatsTable.id,
			createdAt: chatsTable.createdAt,
			recipient: {
				id: recipient.id,
				nickname: recipient.nickname,
				avatarURL: recipient.avatarURL,
				isOnline: isOnlineSql(userPresenceTable.lastSeenAt),
			},
			lastMessage: {
				id: lastMessage.id,
				senderId: lastMessage.senderId,
				body: lastMessage.body,
				createdAt: lastMessage.createdAt,
			},
		})
		.from(chatsTable)
		.innerJoin(
			recipient,
			eq(recipient.id, sql<number>`case
				when ${chatsTable.firstUserId} = ${currentUserId}
				then ${chatsTable.secondUserId}
				else ${chatsTable.firstUserId}
			end`),
		)
		.leftJoin(
			userPresenceTable,
			eq(userPresenceTable.userId, recipient.id),
		)
		.leftJoinLateral(lastMessage, sql`true`)
		.where(
			or(
				eq(chatsTable.firstUserId, currentUserId),
				eq(chatsTable.secondUserId, currentUserId),
			),
		)
		// Conversations with recent messages appear first.
		.orderBy(
			desc(sql`coalesce(${lastMessage.createdAt}, ${chatsTable.createdAt})`),
			desc(chatsTable.id),
		);
}

export async function getChatRecipientPresence(
	chatId: number,
	currentUserId: number,
) {
	const recipientId = sql<number>`case
		when ${chatsTable.firstUserId} = ${currentUserId}
		then ${chatsTable.secondUserId}
		else ${chatsTable.firstUserId}
	end`;

	const [presence] = await db
		.select({
			userId: recipientId,
			isOnline: isOnlineSql(userPresenceTable.lastSeenAt),
		})
		.from(chatsTable)
		.leftJoin(
			userPresenceTable,
			eq(userPresenceTable.userId, recipientId),
		)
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

	return presence ?? null;
}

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
