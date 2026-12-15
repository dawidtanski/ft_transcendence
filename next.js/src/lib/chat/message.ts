import { CHAT_HISTORY_LIMIT } from "@/config/chat";

export type ChatMessage = {
	id: number;
	chatId: number;
	senderId: number;
	body: string;
	createdAt: string;
};

export function isChatMessage(value: unknown): value is ChatMessage {
	if (!value || typeof value !== "object")
	{
		return false;
	}

	const message = value as Partial<ChatMessage>;

	return Number.isSafeInteger(message.id) && Number(message.id) > 0 &&
		Number.isSafeInteger(message.chatId) && Number(message.chatId) > 0 &&
		Number.isSafeInteger(message.senderId) && Number(message.senderId) > 0 &&
		typeof message.body === "string" &&
		typeof message.createdAt === "string" &&
		Number.isFinite(Date.parse(message.createdAt));
}

export function mergeChatMessages(
	current: ChatMessage[],
	incoming: ChatMessage[],
) {
	// POST responses, history and SSE can contain the same saved message.
	const messages = new Map(current.map((message) => [message.id, message]));

	for (const message of incoming)
	{
		messages.set(message.id, message);
	}

	return Array.from(messages.values())
		.sort((first, second) =>
			Date.parse(first.createdAt) - Date.parse(second.createdAt) ||
			first.id - second.id,
		)
		.slice(-CHAT_HISTORY_LIMIT);
}
