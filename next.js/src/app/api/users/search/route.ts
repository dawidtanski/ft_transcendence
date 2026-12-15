import { NextRequest } from "next/server";
import { searchUsers } from "@/db/queries/users";
import { getCurrentUser } from "@/lib/auth/session";
import { jsonResponse } from "@/lib/auth/http";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
	try {
		const user = await getCurrentUser();

		if (!user) {
			return jsonResponse({ error: "Please sign in." }, 401);
		}

		const query = (
			request.nextUrl.searchParams.get("q") ?? ""
		).trim();

		if (query.length > 50) {
			return jsonResponse({ error: "Search query is too long." }, 400);
		}

		const users = await searchUsers(query, user.id);

		return jsonResponse({ users });
	} catch {
		return jsonResponse(
			{ error: "User search is temporarily unavailable." },
			503,
		);
	}
}
