import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
	AVATAR_DIRECTORY,
	AVATAR_FILENAME,
} from "@/lib/avatar-storage";

export const runtime = "nodejs";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ filename: string }> },
) {
	const { filename } = await params;

	// Accept only generated UUID.webp names, preventing arbitrary file paths.
	if (!AVATAR_FILENAME.test(filename))
	{
		return new Response(null, { status: 404 });
	}

	try {
		const image = await readFile(
			join(AVATAR_DIRECTORY, filename),
		);

		return new Response(new Uint8Array(image), {
			headers: {
				"Content-Type": "image/webp",
				// Each upload has a unique filename, so cached images never change.
				"Cache-Control": "public, max-age=31536000, immutable",
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch (error) {
		const missing =
			error instanceof Error &&
			"code" in error &&
			error.code === "ENOENT";

		return new Response(null, {
			status: missing ? 404 : 503,
		});
	}
}
