import { eq } from "drizzle-orm";
import { findOrCreatePrivateChat, getUserChats } from "@/db/queries/chats";
import { usersTable } from "@/db/schema";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getCurrentChatSession } from "@/lib/chat/session";
import {
	AuthHttpError,
	jsonResponse,
	readSmallJson,
	requireSameOriginJson,
} from "@/lib/auth/http";

export const runtime = "nodejs";

export async function GET() {
	try {
		const session = await getCurrentChatSession();

		if (!session)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		// Use the session owner, never a user ID supplied by the browser.
		const chats = await getUserChats(session.userId);

		return jsonResponse({ chats });
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Could not load chats." }, 503);
	}
}

export async function POST(request: Request) {
	try {
		requireSameOriginJson(request);
		const user = await getCurrentUser();
		if (!user)
		{
			return jsonResponse({ error: "Sign in!...." }, 401);
		}

		const body = await readSmallJson(request);
		if (!body || typeof body !== "object" ||
			Array.isArray(body) ||
			!("otherUserId" in body) ||
			Object.keys(body).length !== 1)
		{
			return jsonResponse({ error: "Provide only otherUserId." }, 400);
		}

		const otherUserId = body.otherUserId;

		if (typeof otherUserId !== "number" ||
			!Number.isSafeInteger(otherUserId) ||
			otherUserId <= 0 ||
			otherUserId > 2_147_483_647)
		{
			return jsonResponse({ error: "Invalid user ID." }, 400);
		}

		if (otherUserId === user.id)
		{
			return jsonResponse(
				{ error: "You cannot chat with yourself." },
				400,
			);
		}

		const [recipient] = await db
			.select({ id: usersTable.id })
			.from(usersTable)
			.where(eq(usersTable.id, otherUserId))
			.limit(1);

		if (!recipient)
		{
			return jsonResponse({ error: "User not found." }, 404);
		}

		const chat = await findOrCreatePrivateChat(user.id, otherUserId);

		return jsonResponse({ chat });
	} catch (error) {
		if (error instanceof AuthHttpError) {
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Could not open the chat." }, 503);
	}
}
