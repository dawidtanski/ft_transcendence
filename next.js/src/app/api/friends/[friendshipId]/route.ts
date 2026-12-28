import {
	acceptFriendRequest,
	removeFriendship,
} from "@/db/queries/friends";

import { getCurrentUser } from "@/lib/auth/session";
import {
	AuthHttpError,
	authErrorResponse,
	jsonResponse,
	readSmallJson,
	requireSameOriginJson,
} from "@/lib/auth/http";

export const runtime = "nodejs";

export async function PATCH(
	request: Request,
	{ params }: { params: Promise<{ friendshipId: string }> },
) {
	try {
		requireSameOriginJson(request);

		// The session identifies who accepts the request
		const user = await getCurrentUser();

		if (!user) {
			throw new AuthHttpError(401, "Please sign in.");
		}

		const { friendshipId: rawId } = await params;
		const friendshipId = Number(rawId);

		if (
			!/^[1-9]\d*$/.test(rawId) ||
			!Number.isSafeInteger(friendshipId) ||
			friendshipId > 2_147_483_647
		) {
			throw new AuthHttpError(400, "Invalid friendship ID.");
		}

		const body = await readSmallJson(request, 256);

		// Accept only the supported action without additional fields
		if (
			!body ||
			typeof body !== "object" ||
			Array.isArray(body) ||
			!("action" in body) ||
			body.action !== "accept" ||
			Object.keys(body).length !== 1
		) {
			throw new AuthHttpError(
				400,
				"Provide only action with the value accept.",
			);
		}

		const friendship = await acceptFriendRequest(
			user.id,
			friendshipId,
		);

		return jsonResponse({ friendship });
	} catch (error) {
		return authErrorResponse(error);
	}
}

export async function DELETE(
	request: Request,
	{ params }: { params: Promise<{ friendshipId: string }> },
) {
	try {
		requireSameOriginJson(request);

		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const { friendshipId: rawId } = await params;
		const friendshipId = Number(rawId);

		if (
			!/^[1-9]\d*$/.test(rawId) ||
			!Number.isSafeInteger(friendshipId) ||
			friendshipId > 2_147_483_647
		) {
			throw new AuthHttpError(400, "Invalid friendship ID.");
		}

		const body = await readSmallJson(request, 256);

		// The URL identifies the relationship and no extra fields are needed
		if (
			!body ||
			typeof body !== "object" ||
			Array.isArray(body) ||
			Object.keys(body).length !== 0
		) {
			throw new AuthHttpError(400, "Provide an empty JSON object.");
		}

		const removed = await removeFriendship(
			user.id,
			friendshipId,
		);

		return jsonResponse({
			removedFriendshipId: removed.id,
		});
	} catch (error) {
		return authErrorResponse(error);
	}
}
