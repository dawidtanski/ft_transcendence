import { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { usersTable } from "@/db/schema";
import { parseLoginInput, isAcceptableNewPassword } from "@/lib/auth/input";
import { hashNewPassword } from "@/lib/auth/password";
import { enforceRequestLimits, enforceAccountLimit } from "@/lib/auth/rate-limit";
import { AuthHttpError, authErrorResponse, jsonResponse,
  readSmallJson, requireSameOriginJson } from "@/lib/auth/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    requireSameOriginJson(request);
    await enforceRequestLimits(request);
    const input = parseLoginInput(await readSmallJson(request));
    if (!input || !isAcceptableNewPassword(input.password)) {
      throw new AuthHttpError(400, "Enter a valid email and a password of 15–128 characters.");
    }
    await enforceAccountLimit(input.email);
    const passwordHash = await hashNewPassword(input.password);
    await db.insert(usersTable).values({
      nickname: `player_${randomBytes(12).toString("hex")}`,
      email: input.email,
      password_hash: passwordHash,
    }).onConflictDoNothing({ target: usersTable.email });
    // Same response for an existing address; never overwrite its password.
    return jsonResponse({ message: "If registration was possible, your account is ready. Try signing in." });
  } catch (error) {
    return authErrorResponse(error);
  }
}