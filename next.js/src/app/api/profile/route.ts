import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { usersTable } from "@/db/schema";
import { getAuthConfig } from "@/lib/auth/config";
import { readSmallJson } from "@/lib/auth/http";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "23505") return true;
  // Drizzle może opakować błąd pg w cause.
  return "cause" in error && error.cause !== error
    ? isUniqueViolation(error.cause)
    : false;
}

export async function PATCH(request: NextRequest) {
  if (request.headers.get("origin") !== getAuthConfig().origin) {
    return reply({ error: "Request origin is not allowed." }, 403);
  }
  const user = await getCurrentUser();
  if (!user) return reply({ error: "Please sign in again." }, 401);

  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json") {
    return reply({ error: "JSON is required." }, 415);
  }

  let body: unknown;
  try {
    body = await readSmallJson(request);
  } catch {
    return reply({ error: "Invalid JSON." }, 400);
  }
  if (
    !body || typeof body !== "object" || Array.isArray(body) ||
    !("nickname" in body) || typeof body.nickname !== "string" ||
    Object.keys(body).some((key) => key !== "nickname")
  ) {
    return reply({ error: "Provide only the nickname field." }, 400);
  }

  const nickname = body.nickname.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(nickname)) {
    return reply({ error: "Nickname must contain 3–30 characters: letters a-z, digits, or underscores." }, 400);
  }

  try {
    const [updated] = await db.update(usersTable)
      .set({ nickname })
      .where(eq(usersTable.id, user.id))
      .returning({ nickname: usersTable.nickname });
    if (!updated) return reply({ error: "Account does not exist." }, 401);
    return reply({ user: updated });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return reply({ error: "This nickname is already taken." }, 409);
    }
    console.error("Profile update failed", {
      name: error instanceof Error ? error.name : "UnknownError",
    });
    return reply({ error: "Could not save your profile." }, 500);
  }
}
