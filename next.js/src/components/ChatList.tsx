
"use client";

import UserAvatar from "@/components/UserAvatar";
import type { SearchUser } from "@/components/UserSearch";

export type ChatSummary = {
	id: number;
	createdAt: string;
	recipient: SearchUser;
	lastMessage: {
		id: number;
		senderId: number;
		body: string;
		createdAt: string;
	} | null;
};

type ChatListProps = {
	chats: ChatSummary[];
	onSelect: (chat: ChatSummary) => void;
	disabled?: boolean;
};

export default function ChatList({
	chats,
	onSelect,
	disabled = false,
}: ChatListProps) {
	return (
		<div className="mt-4 min-h-0 flex-1 overflow-y-auto">
			<h3 className="mb-3 text-sm text-gray-400">
				Recent conversations
			</h3>

			{chats.length === 0 && (
				<p className="text-sm text-gray-400">
					No conversations yet.
				</p>
			)}

			<ul className="space-y-2">
				{chats.map((chat) => (
					<li key={chat.id}>
						<button
							type="button"
							disabled={disabled}
							onClick={() => onSelect(chat)}
							className="flex min-h-11 w-full touch-manipulation items-center gap-3 rounded-lg bg-gray-800 p-3 text-left hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-60"
						>
							<UserAvatar user={chat.recipient} size={40} />

							<div className="min-w-0 flex-1">
								<p className="truncate text-sm">
									{chat.recipient.nickname}
								</p>

								<p
									className={`mt-1 text-xs ${chat.recipient.isOnline
											? "text-green-400"
											: "text-gray-400"
										}`}
								>
									{chat.recipient.isOnline ? "Online" : "Offline"}
								</p>

								<p className="mt-1 truncate text-sm text-gray-400">
									{chat.lastMessage?.body ?? "No messages yet."}
								</p>
							</div>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
