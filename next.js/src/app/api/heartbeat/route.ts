import { updatePresence } from "@/db/queries/presence";
import {
	getCurrentChatSession as getCurrentSession,
} from "@/lib/chat/session";
import {
	AuthHttpError,
	authErrorResponse,
	jsonResponse,
	readSmallJson,
	requireSameOriginJson,
} from "@/lib/auth/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
	try {
		requireSameOriginJson(request);

		const session = await getCurrentSession();

		if (!session)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const body = await readSmallJson(request, 256);

		if (
			!body ||
			typeof body !== "object" ||
			Array.isArray(body) ||
			Object.keys(body).length !== 0
		) {
			throw new AuthHttpError(400, "Provide an empty JSON object.");
		}

		await updatePresence(session.userId);

		return jsonResponse({ ok: true });
	} catch (error) {
		return authErrorResponse(error);
	}
}
