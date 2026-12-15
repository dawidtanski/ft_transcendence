// Shared limits keep browser validation consistent with the upload API.
export const MAX_AVATAR_BYTES = 80 * 1024 * 1024;
export const MAX_AVATAR_PIXELS = 16_000_000;

export const AVATAR_MIME_TYPES: readonly string[] = [
	"image/jpeg",
	"image/png",
	"image/webp",
];
