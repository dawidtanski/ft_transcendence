import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { usersTable } from "@/db/schema";
import {
	AuthHttpError,
	jsonResponse,
	readSmallJson,
	requireSameOriginJson,
} from "@/lib/auth/http";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";

function isUniqueViolation(error: unknown): boolean {
	if (!error || typeof error !== "object")
	{
		return false;
	}

	if ("code" in error && error.code === "23505")
	{
		return true;
	}

	return "cause" in error && error.cause !== error
		? isUniqueViolation(error.cause)
		: false;
}

export async function PATCH(request: Request) {
	try {
		requireSameOriginJson(request);
		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in again.");
		}

		const body = await readSmallJson(request);

		if (
			!body || typeof body !== "object" || Array.isArray(body) ||
			!("nickname" in body) || typeof body.nickname !== "string" ||
			Object.keys(body).some((key) => key !== "nickname")
		) {
			throw new AuthHttpError(400, "Provide only the nickname field.");
		}

		const nickname = body.nickname.trim().toLowerCase();

		if (!/^[a-z0-9_]{3,30}$/.test(nickname))
		{
			throw new AuthHttpError(400, "Nickname must contain 3–30 characters: letters a-z, digits, or underscores.");
		}

		const [updated] = await db.update(usersTable)
			.set({ nickname })
			.where(eq(usersTable.id, user.id))
			.returning({ nickname: usersTable.nickname });

		if (!updated)
		{
			throw new AuthHttpError(401, "Account does not exist.");
		}

		return jsonResponse({ user: updated });
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		if (isUniqueViolation(error))
		{
			return jsonResponse({ error: "This nickname is already taken." }, 409);
		}

		console.error("Profile update failed", {
			name: error instanceof Error ? error.name : "UnknownError",
		});
		return jsonResponse({ error: "Could not save your profile." }, 503);
	}
}
