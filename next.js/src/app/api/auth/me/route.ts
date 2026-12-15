import { getCurrentUser } from "@/lib/auth/session";
import { authErrorResponse, jsonResponse } from "@/lib/auth/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
	try {
		const user = await getCurrentUser();
		return jsonResponse({ user }, user ? 200 : 401);
	} catch (error) {
		return authErrorResponse(error);
	}
}
