import {
	getFriendLists,
	sendFriendRequest,
} from "@/db/queries/friends";
import { getCurrentUser } from "@/lib/auth/session";
import { getCurrentChatSession } from "@/lib/chat/session";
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

		// The authenticated session determines who sends the request
		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const body = await readSmallJson(request, 256);

		// Accept only the recipient ID from the browser
		if (
			!body ||
			typeof body !== "object" ||
			Array.isArray(body) ||
			!("otherUserId" in body) ||
			typeof body.otherUserId !== "number" ||
			Object.keys(body).length !== 1
		) {
			throw new AuthHttpError(400, "Provide only otherUserId.");
		}

		const friendship = await sendFriendRequest(
			user.id,
			body.otherUserId,
		);

		return jsonResponse({ friendship });
	} catch (error) {
		return authErrorResponse(error);
	}
}

export async function GET() {
	try {
		const session = await getCurrentChatSession();

		if (!session)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const lists = await getFriendLists(session.userId);

		return jsonResponse(lists);
	} catch (error) {
		return authErrorResponse(error);
	}
}


