import { createMessage, getChatMessages } from "@/db/queries/messages";
import { getCurrentUser } from "@/lib/auth/session";
import {
	AuthHttpError,
	jsonResponse,
	requireSameOriginJson,
} from "@/lib/auth/http";

export const runtime = "nodejs";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ chatId: string }> },
) {
	try {
		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const { chatId: rawChatId } = await params;
		const chatId = Number(rawChatId);

		if (
			!/^[1-9]\d*$/.test(rawChatId) ||
			!Number.isSafeInteger(chatId) ||
			chatId > 2_147_483_647
		) {
			throw new AuthHttpError(400, "Invalid chat ID.");
		}

		// Only participants can access this chat's message history.
		const messages = await getChatMessages(chatId, user.id);

		if (!messages)
		{
			throw new AuthHttpError(404, "Chat not found.");
		}

		return jsonResponse({ messages });
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Could not load messages." }, 503);
	}
}

export async function POST(
	request: Request,
	{ params }: { params: Promise<{ chatId: string }> },
) {
	try {
		requireSameOriginJson(request);

		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const { chatId: rawChatId } = await params;
		const chatId = Number(rawChatId);

		if (
			!/^[1-9]\d*$/.test(rawChatId) ||
			!Number.isSafeInteger(chatId) ||
			chatId > 2_147_483_647
		) {
			throw new AuthHttpError(400, "Invalid chat ID.");
		}

		let body: unknown;

		try {
			body = await request.json();
		} catch {
			throw new AuthHttpError(400, "Invalid JSON.");
		}

		// The session supplies the sender ID accept only the message text.
		if (
			!body ||
			typeof body !== "object" ||
			Array.isArray(body) ||
			!("body" in body) ||
			typeof body.body !== "string" ||
			body.body.trim().length === 0 ||
			Object.keys(body).length !== 1
		) {
			throw new AuthHttpError(400, "Provide a non-empty message body.");
		}

		// createMessage checks that the current user belongs to this chat.
		const message = await createMessage(chatId, user.id, body.body);

		if (!message)
		{
			throw new AuthHttpError(404, "Chat not found.");
		}

		return jsonResponse({ message }, 201);
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Could not send the message." }, 503);
	}
}
