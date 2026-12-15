export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Keep the existing URL as an alias of the canonical authentication endpoint.
export { GET } from "@/app/api/auth/me/route";
