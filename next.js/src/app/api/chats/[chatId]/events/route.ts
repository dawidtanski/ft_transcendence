import { CHAT_HEARTBEAT_MS } from "@/config/chat";
import { findChatForUser } from "@/db/queries/chats";
import { getAuthConfig } from "@/lib/auth/config";
import { AuthHttpError, jsonResponse } from "@/lib/auth/http";
import { subscribeToChatEvents } from "@/lib/chat/events";
import { getCurrentChatSession, isChatSessionActive } from "@/lib/chat/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
	request: Request,
	{ params }: { params: Promise<{ chatId: string }> },
) {
	try {
		const origin = request.headers.get("origin");

		if (
			request.headers.get("sec-fetch-site") === "cross-site" ||
			(origin !== null && origin !== getAuthConfig().origin)
		) {
			throw new AuthHttpError(403, "Request origin is not allowed.");
		}

		const session = await getCurrentChatSession();

		if (!session)
		{
			throw new AuthHttpError(401, "Please sign in.");
		}

		const { chatId: rawChatId } = await params;
		const chatId = Number(rawChatId);

		if (
			!/^[1-9]\d*$/.test(rawChatId) ||
			!Number.isSafeInteger(chatId) ||
			chatId > 2_147_483_647
		) {
			throw new AuthHttpError(400, "Invalid chat ID.");
		}

		const chat = await findChatForUser(chatId, session.userId);

		if (!chat)
		{
			throw new AuthHttpError(404, "Chat not found.");
		}

		return await openChatStream(request, chat.id, session);
	} catch (error) {
		if (error instanceof AuthHttpError)
		{
			return jsonResponse({ error: error.message }, error.status);
		}

		return jsonResponse({ error: "Chat updates are unavailable." }, 503);
	}
}

async function openChatStream(
	request: Request,
	chatId: number,
	session: NonNullable<Awaited<ReturnType<typeof getCurrentChatSession>>>,
) {
	const encoder = new TextEncoder();
	let controller: ReadableStreamDefaultController<Uint8Array>;
	let closed = false;
	let unsubscribe: (() => void) | undefined;
	let heartbeat: ReturnType<typeof setInterval> | undefined;
	let checkingSession: Promise<boolean> | null = null;

	function finish(closeStream = true) {
		if (closed)
		{
			return;
		}

		closed = true;
		clearInterval(heartbeat);
		unsubscribe?.();
		request.signal.removeEventListener("abort", onAbort);

		if (closeStream)
		{
			controller.close();
		}
	}

	function onAbort() {
		finish();
	}

	function send(frame: string) {
		if (closed)
		{
			return;
		}

		// Drop a slow connection instead of keeping an unbounded output queue.
		if ((controller.desiredSize ?? 0) <= 0)
		{
			finish();
			return;
		}

		controller.enqueue(encoder.encode(frame));
	}

	function checkSession() {
		checkingSession ??= isChatSessionActive(session).finally(() => {
			checkingSession = null;
		});

		return checkingSession;
	}

	async function authorizeDelivery() {
		if (closed)
		{
			return false;
		}

		if (!await checkSession())
		{
			send("event: session-expired\ndata: {}\n\n");
			finish();
			return false;
		}

		return !closed;
	}

	const stream = new ReadableStream<Uint8Array>({
		start(streamController) {
			controller = streamController;
		},
		cancel() {
			finish(false);
		},
	}, {
		highWaterMark: 1024 * 1024,
		size: (chunk) => chunk.byteLength,
	});

	request.signal.addEventListener("abort", onAbort, { once: true });

	try {
		unsubscribe = await subscribeToChatEvents({
			chatId,
			async onMessage(message) {
				if (await authorizeDelivery())
				{
					send(`event: message\ndata: ${JSON.stringify(message)}\n\n`);
				}
			},
			onDisconnect: () => finish(),
		});

		if (closed || request.signal.aborted)
		{
			unsubscribe();
			finish();
		} else {
			// The browser loads history only after LISTEN is ready, avoiding a join gap.
			send(`retry: 2000\nevent: ready\ndata: ${JSON.stringify({ userId: session.userId })}\n\n`);

			if (!closed)
			{
				heartbeat = setInterval(() => {
					void authorizeDelivery().then((active) => {
						if (active)
						{
							send(": heartbeat\n\n");
						}
					}).catch(() => finish());
				}, CHAT_HEARTBEAT_MS);
			}
		}
	} catch (error) {
		finish();
		throw error;
	}

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream; charset=utf-8",
			"Cache-Control": "private, no-store, no-transform",
			"X-Accel-Buffering": "no",
			"X-Content-Type-Options": "nosniff",
		},
	});
}
