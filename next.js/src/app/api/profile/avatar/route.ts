import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { MAX_AVATAR_PIXELS, MAX_AVATAR_REQUEST_BYTES } from "@/config/avatar";
import { usersTable } from "@/db/schema";
import { db } from "@/lib/db";
import {
	AVATAR_DIRECTORY,
	MAX_AVATAR_BYTES,
	removeLocalAvatar,
} from "@/lib/avatar-storage";
import { getAuthConfig } from "@/lib/auth/config";
import { AuthHttpError, jsonResponse, readLimitedBody } from "@/lib/auth/http";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
	// Remove the new file on failure until its URL has been saved in the database.
	let savedPath: string | null = null;

	try {
		// Validate the request origin before using the cookie-based session.
		if (
			request.headers.get("origin") !== getAuthConfig().origin ||
			request.headers.get("sec-fetch-site") === "cross-site"
		) {
			throw new AuthHttpError(403, "Request origin is not allowed.");
		}

		// The session determines the avatar owner the form cannot choose a user ID.
		const user = await getCurrentUser();

		if (!user)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		// File uploads use multipart/form-data so requireSameOriginJson cannot be used.
		const contentType = request.headers
			.get("content-type")
			?.split(";")[0]
			.trim()
			.toLowerCase();

		if (contentType !== "multipart/form-data")
		{
			throw new AuthHttpError(415, "Use multipart/form-data.");
		}

		let form: FormData;
		// Check Content-Length first and bound streamed bodies that omit or understate it.
		const body = await readLimitedBody(request, MAX_AVATAR_REQUEST_BYTES);

		try {
			form = await new Request(request.url, {
				method: "POST",
				headers: request.headers,
				body: new Uint8Array(body),
			}).formData();
		} catch {
			throw new AuthHttpError(400, "Invalid upload.");
		}

		// Accept exactly one file in the avatar field, with no additional fields.
		const file = form.get("avatar");

		if (
			!(file instanceof File) ||
			form.getAll("avatar").length !== 1 ||
			Array.from(form.keys()).some((key) => key !== "avatar")
		) {
			throw new AuthHttpError(400, "Provide one avatar file.");
		}

		if (file.size === 0)
		{
			throw new AuthHttpError(400, "Image cannot be empty.");
		}

		if (file.size > MAX_AVATAR_BYTES)
		{
			throw new AuthHttpError(
				413,
				`Maximum image size is ${MAX_AVATAR_BYTES / 1024 / 1024} MB.`,
			);
		}

		let image: Buffer;

		try {
			// Limit decoded pixels to bound memory use for highly compressed images.
			const source = sharp(Buffer.from(await file.arrayBuffer()), {
				limitInputPixels: MAX_AVATAR_PIXELS,
				failOn: "warning",
			});

			const metadata = await source.metadata();

			// Inspect the actual format rather than trusting the filename or browser MIME type.
			// Animated images are not accepted.
			if (
				!["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
				(metadata.pages ?? 1) !== 1
			) {
				throw new AuthHttpError(
					400,
					"Use a static JPG, PNG or WebP image.",
				);
			}

			// Apply photo orientation, crop to a square, and encode every avatar as WebP.
			image = await source
				.rotate()
				.resize(256, 256, { fit: "cover" })
				.webp({ quality: 85 })
				.toBuffer();
		} catch (error) {
			if (error instanceof AuthHttpError)
			{
				throw error;
			}

			throw new AuthHttpError(
				400,
				`Image is invalid or exceeds ${MAX_AVATAR_PIXELS / 1_000_000} megapixels.`,
			);
		}

		await mkdir(AVATAR_DIRECTORY, { recursive: true });

		// A unique filename avoids overwrites and gives each upload a new cache URL.
		const filename = `${randomUUID()}.webp`;
		const filepath = join(AVATAR_DIRECTORY, filename);

		await writeFile(filepath, image, { flag: "wx" });
		savedPath = filepath;

		// Store only the URL in the database; the image stays in the persistent volume.
		const { updated, previousAvatarURL } = await db.transaction(async (tx) => {
			// Lock the current value so concurrent uploads clean up the correct predecessor.
			const [previous] = await tx
				.select({ avatarURL: usersTable.avatarURL })
				.from(usersTable)
				.where(eq(usersTable.id, user.id))
				.limit(1)
				.for("update");

			if (!previous)
			{
				throw new AuthHttpError(401, "Account no longer exists.");
			}

			const [updated] = await tx
				.update(usersTable)
				.set({ avatarURL: `/api/avatars/${filename}` })
				.where(eq(usersTable.id, user.id))
				.returning({ avatarURL: usersTable.avatarURL });

			if (!updated)
			{
				throw new AuthHttpError(401, "Account no longer exists.");
			}

			return { updated, previousAvatarURL: previous.avatarURL };
		});

		// Keep the file once the database update succeeds, even if the client disconnects.
		savedPath = null;

		try {
			await removeLocalAvatar(previousAvatarURL, updated.avatarURL);
		} catch {
			// The new URL is committed; cleanup failures must not invalidate a saved upload.
			console.warn("Previous avatar cleanup failed.");
		}

		return jsonResponse({ user: updated });
	} catch (error) {
		// Clean up the new file if saving its URL failed.
		if (savedPath)
		{
			await unlink(savedPath).catch(() => { });
		}

		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Could not save your avatar." }, 503);
	}
}
