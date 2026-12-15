import "server-only";

// Only known messages are logged: database errors can contain SQL parameters,
// and OAuth errors can contain credentials or tokens.
const safeMessages = new Set([
  "Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET environment variables",
  "Missing GOOGLE_REDIRECT_URI",
  "Google redirect origin must match APP_ORIGIN.",
  "Invalid GOOGLE_REDIRECT_URI",
  "APP_ORIGIN is required.",
  "APP_ORIGIN must be an HTTP(S) origin without a path.",
  "Production authentication requires HTTPS.",
  "Configure a trusted, isolated reverse proxy before production login.",
  "AUTH_RATE_LIMIT_SECRET must contain 32 random bytes as 64 hex characters.",
  "Session creation failed.",
  "fetch failed",
]);

function errorDetails(error: unknown, depth = 0): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: "UnknownError" };

  const details: Record<string, unknown> = {
    name: /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(error.name) ? error.name : "Error",
  };
  if (safeMessages.has(error.message)) details.message = error.message;
  if ("code" in error && typeof error.code === "string" &&
      /^[A-Za-z0-9_]{1,80}$/.test(error.code)) {
    details.code = error.code;
  }
  if (depth < 3 && error.cause) {
    details.cause = errorDetails(error.cause, depth + 1);
  }
  return details;
}

export function logAuthError(event: string, stage: string, error: unknown): void {
  console.error(event, { stage, error: errorDetails(error) });
}
