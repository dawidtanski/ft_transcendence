import "server-only";

import { db } from "@/lib/db";
import { messagesTable } from "@/db/schema";
import { findChatForUser } from "@/db/queries/chats";
import { CHAT_EVENTS_CHANNEL, CHAT_HISTORY_LIMIT, MAX_MESSAGE_LENGTH } from "@/config/chat";
import { and, desc, eq, sql } from "drizzle-orm";

export async function createMessage(
	chatId: number,
	currentUserId: number,
	body: string,
) {
	if (
		!Number.isSafeInteger(chatId) ||
		chatId <= 0 ||
		chatId > 2_147_483_647
	) {
		throw new Error("Invalid chat ID.");
	}

	if (typeof body !== "string")
	{
		throw new Error("Message must be a string.");
	}

	if (body.length > MAX_MESSAGE_LENGTH)
	{
		throw new Error(`Message must not exceed ${MAX_MESSAGE_LENGTH} characters.`);
	}

	const text = body.trim();

	if (text.length === 0)
	{
		throw new Error("Message cannot be empty.");
	}

	const chat = await findChatForUser(chatId, currentUserId);

	if (!chat)
	{
		return null;
	}

	return db.transaction(async (tx) => {
		const [message] = await tx
			.insert(messagesTable)
			.values({
				chatId: chat.id,
				senderId: currentUserId,
				body: text,
			})
			.returning({
				id: messagesTable.id,
				chatId: messagesTable.chatId,
				senderId: messagesTable.senderId,
				body: messagesTable.body,
				createdAt: messagesTable.createdAt,
			});

		if (!message)
		{
			throw new Error("Could not save the message.");
		}

		// PostgreSQL delivers NOTIFY only after this transaction commits.
		// Keep the payload small; the listener reads the saved text separately.
		await tx.execute(sql`select pg_notify(
			${CHAT_EVENTS_CHANNEL},
			${JSON.stringify({ chatId: chat.id, messageId: message.id })}
		)`);

		return message;
	});
}

export async function getChatMessages(
	chatId: number,
	currentUserId: number,
) {
	// Only participants can read the message history.
	const chat = await findChatForUser(chatId, currentUserId);

	if (!chat)
	{
		return null;
	}

	const messages = await db
		.select({
			id: messagesTable.id,
			chatId: messagesTable.chatId,
			senderId: messagesTable.senderId,
			body: messagesTable.body,
			createdAt: messagesTable.createdAt,
		})
		.from(messagesTable)
		.where(eq(messagesTable.chatId, chat.id))
		.orderBy(
			desc(messagesTable.createdAt),
			desc(messagesTable.id),
		)
		.limit(CHAT_HISTORY_LIMIT);

	// Fetch the latest messages, then return them in reading order.
	return messages.reverse();
}

export async function getMessageForEvent(chatId: number, messageId: number) {
	const [message] = await db
		.select({
			id: messagesTable.id,
			chatId: messagesTable.chatId,
			senderId: messagesTable.senderId,
			body: messagesTable.body,
			createdAt: messagesTable.createdAt,
		})
		.from(messagesTable)
		.where(
			and(
				eq(messagesTable.chatId, chatId),
				eq(messagesTable.id, messageId),
			),
		)
		.limit(1);

	return message ?? null;
}
