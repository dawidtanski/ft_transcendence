import "server-only";
import { join } from "node:path";

export { MAX_AVATAR_BYTES } from "@/config/avatar";

export const AVATAR_DIRECTORY = join(
	process.cwd(),
	"uploads",
	"avatars",
);

export const AVATAR_FILENAME =
	/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/;
