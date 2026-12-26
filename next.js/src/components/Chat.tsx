"use client";

import { useEffect, useRef, useState } from "react";
import ChatWindow from "@/components/ChatWindow";
import UserSearch, { type SearchUser } from "@/components/UserSearch";
import { readJsonResponse } from "@/lib/http/response";
import ChatList, { type ChatSummary } from "@/components/ChatList";
import {
	PRESENCE_POLL_MS,
	PRESENCE_REQUEST_TIMEOUT_MS,
} from "@/config/presence";

export default function Chat() {
	const [isOpen, setIsOpen] = useState(false);
	const [opening, setOpening] = useState(false);
	const [error, setError] = useState("");
	const [chats, setChats] = useState<ChatSummary[] | null>(null);
	const [chatsError, setChatsError] = useState("");
	const [searchQuery, setSearchQuery] = useState("");
	const openingController = useRef<AbortController | null>(null);

	const [activeChat, setActiveChat] = useState<{
		id: number;
		recipient: SearchUser;
	} | null>(null);

	const activeChatId = activeChat?.id ?? null;
	const isSearching = searchQuery.trim().length > 0;

	useEffect(() => {
		if (!isOpen || activeChatId !== null || isSearching)
		{
			return;
		}

		let disposed = false;
		let halted = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let controller: AbortController | null = null;

		async function loadChats() {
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
				const response = await fetch("/api/chats", {
					cache: "no-store",
					signal: currentController.signal,
				});

				if (response.status === 401 || response.status === 403)
				{
					halted = true;

					if (!disposed)
					{
						setChats(null);
					}
				}

				const data = await readJsonResponse<{ chats?: unknown }>(
					response,
					"Could not load conversations.",
				);

				if (!Array.isArray(data.chats) || !data.chats.every(isChatSummary))
				{
					throw new Error("Invalid conversations response.");
				}

				if (!disposed && !currentController.signal.aborted)
				{
					setChats(data.chats);
					setChatsError("");
				}
			} catch (error) {
				if (!disposed)
				{
					setChatsError(
						currentController.signal.aborted
							? "Request timed out. Will retry."
							: error instanceof Error
								? error.message
								: "Could not load conversations.",
					);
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
						void loadChats();
					}, PRESENCE_POLL_MS);
				}
			}
		}

		function refresh() {
			clearTimeout(timer);
			void loadChats();
		}

		document.addEventListener("visibilitychange", refresh);
		window.addEventListener("online", refresh);

		void loadChats();

		return () => {
			disposed = true;
			clearTimeout(timer);
			controller?.abort();

			document.removeEventListener("visibilitychange", refresh);
			window.removeEventListener("online", refresh);
		};
	}, [isOpen, activeChatId, isSearching]);

	useEffect(() => {
		return () => {
			openingController.current?.abort();
		};
	}, []);

	function closeChatPanel() {
		openingController.current?.abort();
		openingController.current = null;
		setOpening(false);
		setIsOpen(false);
		setChats(null);
		setChatsError("");
		setSearchQuery("");
		setActiveChat(null);
		setError("");
	}

	async function openChat(recipient: SearchUser) {
		if (opening || openingController.current)
		{
			return;
		}

		const controller = new AbortController();
		openingController.current = controller;
		setOpening(true);
		setError("");

		try {
			const response = await fetch("/api/chats", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ otherUserId: recipient.id }),
				signal: controller.signal,
			});

			if (controller.signal.aborted)
			{
				return;
			}

			if (response.status === 401 || response.status === 403)
			{
				setChats(null);
			}

			const data = await readJsonResponse<{ chat?: { id?: unknown } }>(response, "Could not open the chat.");
			const chatId = data.chat?.id;

			if (typeof chatId !== "number" || !Number.isSafeInteger(chatId) || chatId <= 0) {
				throw new Error("Could not open the chat.");
			}

			if (!controller.signal.aborted)
			{
				setActiveChat({
					id: chatId,
					recipient,
				});
			}
		} catch (error) {
			if (!controller.signal.aborted)
			{
				setError(
					error instanceof Error ? error.message : "Could not open the chat.",
				);
			}
		} finally {
			if (openingController.current === controller)
			{
				openingController.current = null;
				setOpening(false);
			}
		}
	}

	return (
		<>
			<button
				type="button"
				aria-controls="chat-panel"
				aria-expanded={isOpen}
				onClick={() => setIsOpen(true)}
				className="fixed bottom-6 right-6 z-40 min-h-11 min-w-11 touch-manipulation rounded-lg bg-purple-600 p-3 text-white"
			>
				Chats
			</button>

			{isOpen && (
				<aside
					id="chat-panel"
					aria-label="DM"
					className="fixed right-0 top-0 z-50 flex h-dvh w-full flex-col bg-gray-900 p-4 text-white sm:w-96"
				>
					<header className="flex shrink-0 items-center justify-between">
						<h2>Messages</h2>

						<button
							type="button"
							aria-label="Close chat"
							onClick={closeChatPanel}
							className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-lg"
						>
							✕
						</button>
					</header>

					<div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden outline-none">
						{error && (
							<p role="alert" className="mb-3 shrink-0 text-sm text-red-400">
								{error}
							</p>
						)}

						{activeChat ? (
							<ChatWindow
								key={activeChat.id}
								chatId={activeChat.id}
								recipient={activeChat.recipient}
								onViewProfile={closeChatPanel}
								onBack={() => {
									setSearchQuery("");
									setActiveChat(null);
									setError("");
								}}
							/>
						) : (
							<>
								{opening && (
									<p role="status" className="shrink-0 text-sm text-gray-400">
										Opening conversation…
									</p>
								)}

								<UserSearch
									query={searchQuery}
									onQueryChange={setSearchQuery}
									onSelect={openChat}
									disabled={opening}
								/>
								{!isSearching && chatsError && (
									<p role="alert" className="mt-3 shrink-0 text-sm text-red-400">
										{chatsError}
									</p>
								)}

								{!isSearching && chats === null && !chatsError && (
									<p role="status" className="mt-3 shrink-0 text-sm text-gray-400">
										Loading conversations…
									</p>
								)}

								{!isSearching && chats !== null && (
									<ChatList
										chats={chats}
										disabled={opening}
										onSelect={(chat) => {
											setError("");
											setActiveChat({
												id: chat.id,
												recipient: chat.recipient,
											});
										}}
									/>
								)}
							</>
						)}
					</div>
				</aside>
			)}
		</>
	);
}

function isChatSummary(value: unknown): value is ChatSummary {
	if (!value || typeof value !== "object")
	{
		return false;
	}

	const chat = value as Partial<ChatSummary>;
	const recipient = chat.recipient;
	const message = chat.lastMessage;

	if (
		!Number.isSafeInteger(chat.id) ||
		Number(chat.id) <= 0 ||
		typeof chat.createdAt !== "string" ||
		!recipient ||
		typeof recipient !== "object" ||
		!Number.isSafeInteger(recipient.id) ||
		recipient.id <= 0 ||
		typeof recipient.nickname !== "string" ||
		typeof recipient.avatarURL !== "string" ||
		typeof recipient.isOnline !== "boolean"
	) {
		return false;
	}

	return message === null || (
		typeof message === "object" &&
		message !== null &&
		Number.isSafeInteger(message.id) &&
		message.id > 0 &&
		Number.isSafeInteger(message.senderId) &&
		message.senderId > 0 &&
		typeof message.body === "string" &&
		typeof message.createdAt === "string"
	);
}
