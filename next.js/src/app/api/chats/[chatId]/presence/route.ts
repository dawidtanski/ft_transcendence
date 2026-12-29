import { getChatRecipientPresence } from "@/db/queries/chats";
import { AuthHttpError, jsonResponse } from "@/lib/auth/http";
import { getCurrentChatSession } from "@/lib/chat/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ chatId: string }> },
) {
	try {
		const session = await getCurrentChatSession();

		if (!session)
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

		const presence = await getChatRecipientPresence(chatId, session.userId);

		if (!presence)
		{
			throw new AuthHttpError(404, "Chat not found.");
		}

		return jsonResponse({ presence });
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Presence is temporarily unavailable." }, 503);
	}
}
