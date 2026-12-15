import "server-only";

import { db } from "@/lib/db";
import { messagesTable } from "@/db/schema";
import { findChatForUser } from "@/db/queries/chats";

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

	const [message] = await db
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

	return message;
}
