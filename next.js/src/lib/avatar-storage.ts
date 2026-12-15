import "server-only";
import { unlink } from "node:fs/promises";
import { join } from "node:path";

export { MAX_AVATAR_BYTES } from "@/config/avatar";

export const AVATAR_DIRECTORY = join(
	process.cwd(),
	"uploads",
	"avatars",
);

export const AVATAR_FILENAME =
	/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/;

export async function removeLocalAvatar(avatarURL: string, replacementURL: string) {
	const prefix = "/api/avatars/";

	if (avatarURL === replacementURL || !avatarURL.startsWith(prefix))
	{
		return;
	}

	const filename = avatarURL.slice(prefix.length);

	if (!AVATAR_FILENAME.test(filename))
	{
		return;
	}

	try {
		await unlink(join(AVATAR_DIRECTORY, filename));
	} catch (error) {
		if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
		{
			throw error;
		}
	}
}
