"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import UserAvatar from "@/components/UserAvatar";
import type { SearchUser } from "@/components/UserSearch";
import { isChatMessage, mergeChatMessages, type ChatMessage } from "@/lib/chat/message";
import { MAX_MESSAGE_LENGTH } from "@/config/chat";
import {
	PRESENCE_POLL_MS,
	PRESENCE_REQUEST_TIMEOUT_MS,
} from "@/config/presence";
import { readJsonResponse } from "@/lib/http/response";

type PresenceStatus = "checking" | "online" | "offline" | "unavailable";

type ChatWindowProps = {
	chatId: number;
	recipient: SearchUser;
	onBack: () => void;
	onViewProfile: () => void;
};

export default function ChatWindow({ chatId, recipient, onBack, onViewProfile }: ChatWindowProps) {
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [userId, setUserId] = useState<number | null>(null);
	const [draft, setDraft] = useState("");
	const [loading, setLoading] = useState(true);
	const [connected, setConnected] = useState(false);
	const [unavailable, setUnavailable] = useState(false);
	const [sending, setSending] = useState(false);
	const [historyError, setHistoryError] = useState("");
	const [sendError, setSendError] = useState("");
	const [presenceStatus, setPresenceStatus] = useState<PresenceStatus>("checking");
	const historyRef = useRef<HTMLDivElement>(null);
	const scrollToBottom = useRef(true);
	const sendController = useRef<AbortController | null>(null);

	useEffect(() => {
		const controller = new AbortController();
		let source: EventSource | null = null;
		let retry: ReturnType<typeof setTimeout> | undefined;
		let stopped = false;

		function stop(message: string) {
			stopped = true;
			source?.close();
			clearTimeout(retry);
			setConnected(false);
			setLoading(false);
			setUnavailable(true);
			setHistoryError(message);
		}

		async function loadHistory() {
			try {
				const response = await fetch(`/api/chats/${chatId}/messages`, {
					cache: "no-store",
					signal: controller.signal,
				});

				if (stopped)
				{
					return false;
				}

				if (response.status === 401 || response.status === 404)
				{
					stop(response.status === 401 ? "Please sign in again." : "Chat not found.");
					return false;
				}

				const data = await readJsonResponse<{ messages?: unknown }>(response, "Could not load messages.");
				const history = data.messages;

				if (
					!Array.isArray(history) ||
					!history.every((message: unknown): message is ChatMessage =>
						isChatMessage(message) && message.chatId === chatId,
					)
				) {
					throw new Error("Could not load messages.");
				}

				if (!stopped)
				{
					// Merge with events received while the history request was in flight.
					setMessages((current) => mergeChatMessages(current, history));
					setHistoryError("");
				}
			} catch (error) {
				if (!controller.signal.aborted && !stopped)
				{
					setHistoryError(error instanceof Error ? error.message : "Could not load messages.");
				}
			} finally {
				if (!controller.signal.aborted && !stopped)
				{
					setLoading(false);
				}
			}

			return !stopped;
		}

		function connect() {
			if (stopped)
			{
				return;
			}

			clearTimeout(retry);
			source?.close();
			const connection = new EventSource(`/api/chats/${chatId}/events`);
			source = connection;

			connection.addEventListener("ready", (event: MessageEvent<string>) => {
				if (stopped || source !== connection)
				{
					return;
				}

				try {
					const data = JSON.parse(event.data);

					if (!Number.isSafeInteger(data.userId) || data.userId <= 0)
					{
						throw new Error("Invalid session.");
					}

					setUserId(data.userId);
					setConnected(true);
					// Reload recent history on reconnect; NOTIFY is not a replay log.
					void loadHistory();
				} catch {
					stop("Could not connect to the chat.");
				}
			});

			connection.addEventListener("message", (event: MessageEvent<string>) => {
				if (stopped || source !== connection)
				{
					return;
				}

				try {
					const message: unknown = JSON.parse(event.data);

					if (isChatMessage(message) && message.chatId === chatId)
					{
						setMessages((current) => mergeChatMessages(current, [message]));
					}
				} catch {
					void loadHistory();
				}
			});

			connection.addEventListener("session-expired", () => {
				if (!stopped && source === connection)
				{
					stop("Your session has ended. Please sign in again.");
				}
			});

			connection.onerror = () => {
				if (stopped || source !== connection)
				{
					return;
				}

				setConnected(false);

				// EventSource retries interrupted streams itself; HTTP errors may close it.
				if (connection.readyState === EventSource.CLOSED)
				{
					void loadHistory().then((allowed) => {
						if (allowed && !stopped)
						{
							retry = setTimeout(connect, 2000);
						}
					});
				}
			};
		}

		connect();

		return () => {
			stopped = true;
			controller.abort();
			source?.close();
			clearTimeout(retry);
			sendController.current?.abort();
		};
	}, [chatId]);

	useEffect(() => {
		if (unavailable)
		{
			return;
		}

		let disposed = false;
		let halted = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let controller: AbortController | null = null;

		async function loadPresence() {
			if (
				disposed ||
				halted ||
				controller ||
				document.visibilityState !== "visible"
			) {
				return;
			}

			const currentController = new AbortController();
			controller = currentController;

			const timeout = setTimeout(() => {
				currentController.abort();
			}, PRESENCE_REQUEST_TIMEOUT_MS);

			try {
				const response = await fetch(`/api/chats/${chatId}/presence`, {
					cache: "no-store",
					signal: currentController.signal,
				});

				if (
					response.status === 401 ||
					response.status === 403 ||
					response.status === 404
				) {
					halted = true;
				}

				const data = await readJsonResponse<{ presence?: unknown }>(
					response,
					"Could not load presence.",
				);
				const presence = data.presence;

				if (
					!presence ||
					typeof presence !== "object" ||
					!("userId" in presence) ||
					presence.userId !== recipient.id ||
					!("isOnline" in presence) ||
					typeof presence.isOnline !== "boolean"
				) {
					throw new Error("Invalid presence response.");
				}

				if (!disposed && !currentController.signal.aborted)
				{
					setPresenceStatus(presence.isOnline ? "online" : "offline");
				}
			} catch {
				if (!disposed)
				{
					setPresenceStatus("unavailable");
				}
			} finally {
				clearTimeout(timeout);
				controller = null;

				if (
					!disposed &&
					!halted &&
					document.visibilityState === "visible"
				) {
					clearTimeout(timer);

					timer = setTimeout(() => {
						void loadPresence();
					}, PRESENCE_POLL_MS);
				}
			}
		}

		function refresh() {
			clearTimeout(timer);
			void loadPresence();
		}

		document.addEventListener("visibilitychange", refresh);
		window.addEventListener("online", refresh);

		void loadPresence();

		return () => {
			disposed = true;
			clearTimeout(timer);
			controller?.abort();

			document.removeEventListener("visibilitychange", refresh);
			window.removeEventListener("online", refresh);
		};
	}, [chatId, recipient.id, unavailable]);

	useEffect(() => {
		if (scrollToBottom.current && historyRef.current)
		{
			historyRef.current.scrollTop = historyRef.current.scrollHeight;
		}
	}, [messages]);

	async function sendMessage(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const body = draft.trim();

		if (!body || sending || unavailable || !connected || loading)
		{
			return;
		}

		if (draft.length > MAX_MESSAGE_LENGTH)
		{
			setSendError(`Message must not exceed ${MAX_MESSAGE_LENGTH} characters.`);
			return;
		}

		const controller = new AbortController();
		sendController.current = controller;
		setSending(true);
		setSendError("");

		try {
			const response = await fetch(`/api/chats/${chatId}/messages`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ body }),
				signal: controller.signal,
			});
			if (response.status === 401 || response.status === 404)
			{
				setUnavailable(true);
			}

			const data = await readJsonResponse<{ message?: unknown }>(response, "Could not send the message.");
			const message = data.message;

			if (!isChatMessage(message) || message.chatId !== chatId)
			{
				throw new Error("Could not confirm message delivery. Check the conversation before retrying.");
			}

			scrollToBottom.current = true;
			setMessages((current) => mergeChatMessages(current, [message]));
			setDraft("");
		} catch (error) {
			if (!controller.signal.aborted)
			{
				setSendError(error instanceof Error ? error.message : "Could not send the message.");
			}
		} finally {
			if (!controller.signal.aborted)
			{
				setSending(false);
			}
		}
	}

	return (
		<section aria-labelledby="conversation-title" className="flex min-h-0 flex-1 flex-col">
			<header className="flex shrink-0 items-center gap-3 border-b border-gray-800 bg-gray-900/50 px-4 py-4">
				<button
					type="button"
					aria-label="Back to user search"
					onClick={onBack}
					className="flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-gray-400 hover:bg-gray-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
				>
					<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
						<path d="m14 7-5 5 5 5" />
					</svg>
				</button>

				<Link
					href={`/users/${recipient.id}`}
					prefetch={false}
					onClick={onViewProfile}
					aria-label={`View ${recipient.nickname}'s profile`}
					className="flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
				>
					<UserAvatar user={recipient} size={44} />
				</Link>

				<div className="min-w-0">
					<h3 id="conversation-title" className="text-sm font-semibold text-gray-100 [overflow-wrap:anywhere]">
						{recipient.nickname}
					</h3>
					<p
						role="status"
						className={`mt-1 text-xs ${
							!unavailable && presenceStatus === "online"
								? "text-green-400"
								: "text-gray-400"
						}`}
					>
						{unavailable || presenceStatus === "unavailable"
							? "Status unavailable"
							: presenceStatus === "checking"
								? "Checking status…"
								: presenceStatus === "online"
									? "Online"
									: "Offline"}
					</p>
					{(unavailable || !connected) && (
						<p role="status" className="mt-1 text-xs text-gray-400">
							{unavailable ? "Connection closed" : "Connecting…"}
						</p>
					)}
				</div>
			</header>

			{historyError && <p role="alert" className="shrink-0 px-4 pt-3 text-sm text-red-400">{historyError}</p>}

			<div
				ref={historyRef}
				role="log"
				aria-label="Conversation messages"
				aria-live="polite"
				aria-relevant="additions"
				aria-busy={loading}
				onScroll={() => {
					const history = historyRef.current;
					if (history)
					{
						scrollToBottom.current = history.scrollHeight - history.scrollTop - history.clientHeight < 80;
					}
				}}
				className="min-h-0 flex-1 overflow-y-auto px-4 py-5"
			>
				{loading && <p role="status" className="text-center text-sm text-gray-400">Loading messages…</p>}

				{!loading && !historyError && messages.length === 0 && (
					<div className="flex h-full flex-col items-center justify-center text-center">
						<p className="text-sm font-semibold text-gray-200">Your private conversation</p>
						<p className="mt-2 text-sm text-gray-400">Send your first message.</p>
					</div>
				)}

				<ul className="space-y-3">
					{messages.map((message) => {
						const own = message.senderId === userId;

						return (
							<li key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
								<div className={`max-w-[85%] rounded-2xl px-4 py-3 ${own ? "bg-purple-600 text-white" : "bg-gray-800 text-gray-100"}`}>
									<p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{message.body}</p>
									<time dateTime={message.createdAt} className={`mt-1 block text-right text-xs ${own ? "text-purple-200" : "text-gray-400"}`}>
										{new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
									</time>
								</div>
							</li>
						);
					})}
				</ul>
			</div>

			<form onSubmit={sendMessage} className="shrink-0 border-t border-gray-800 bg-gray-900/40 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
				{sendError && <p role="alert" className="mb-3 text-sm text-red-400">{sendError}</p>}
				<div className="flex items-end gap-3 rounded-2xl border border-gray-800 bg-gray-900 p-3">
					<textarea
						aria-label="Write a message"
						placeholder="Write a message…"
						rows={2}
						maxLength={MAX_MESSAGE_LENGTH}
						aria-describedby="message-length"
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
						disabled={sending || unavailable}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing)
							{
								event.preventDefault();
								event.currentTarget.form?.requestSubmit();
							}
						}}
						className="min-h-11 min-w-0 flex-1 resize-none bg-transparent p-1 text-base text-gray-200 outline-none placeholder:text-gray-600 disabled:cursor-not-allowed"
					/>
					<button
						type="submit"
						aria-label={sending ? "Sending message" : "Send message"}
						disabled={!draft.trim() || sending || loading || unavailable || !connected}
						className="flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl bg-purple-600 text-white disabled:cursor-not-allowed disabled:opacity-40"
					>
						<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
							<path d="m21 3-7 18-4-7-7-4 18-7ZM10 14 21 3" />
						</svg>
					</button>
				</div>
				<p id="message-length" className="mt-2 text-right text-xs text-gray-400">
					{draft.length}/{MAX_MESSAGE_LENGTH}
				</p>
			</form>
		</section>
	);
}
