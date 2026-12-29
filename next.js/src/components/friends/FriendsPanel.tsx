"use client";

import Link from "next/link";
import { useState } from "react";
import UserAvatar from "@/components/UserAvatar";
import FriendshipButtons from "./FriendshipButtons";
import useFriends from "./useFriends";

const tabs = [
	{ key: "friends", label: "Friends", empty: "Your friends will appear here." },
	{ key: "incoming", label: "Incoming", empty: "No incoming friend requests." },
	{ key: "outgoing", label: "Outgoing", empty: "No outgoing friend requests." },
] as const;

export default function FriendsPanel({ currentUserId }: { currentUserId: number }) {
	const [activeTab, setActiveTab] = useState<typeof tabs[number]["key"]>("friends");
	const { lists, busy, refreshing, presenceFresh, error, notice, reload, acceptRequest, removeFriendship } = useFriends(currentUserId);
	const selectedTab = tabs.find((tab) => tab.key === activeTab)!;
	const items = lists?.[activeTab];
	const onlineCount = lists?.friends.filter((friendship) => friendship.otherUser.isOnline).length ?? 0;
	const presenceSummary = presenceFresh ? `${onlineCount} online` : "status unavailable";

	return (
		<article
			aria-labelledby="friends-title"
			className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-700 dark:bg-gray-900"
		>
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 id="friends-title" className="text-lg font-semibold">Your circle</h2>
					<p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
						{lists
							? `${lists.friends.length} friends · ${presenceSummary}`
							: "Friends and requests, all in one place."}
					</p>
				</div>
				<button
					type="button"
					onClick={reload}
					disabled={busy || refreshing}
					aria-label="Refresh friends and requests"
					className="inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
				>
					<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
						<path d="M20 7v5h-5M4 17v-5h5" />
						<path d="M6 7a7 7 0 0 1 11-1l3 3M4 15l3 3a7 7 0 0 0 11-1" />
					</svg>
					Refresh
				</button>
			</header>

			<div aria-label="Friend lists" role="group" className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
				{tabs.map((tab) => (
					<button
						key={tab.key}
						type="button"
						aria-pressed={activeTab === tab.key}
						onClick={() => setActiveTab(tab.key)}
						className={`flex min-h-11 min-w-0 touch-manipulation flex-wrap items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 sm:gap-2 sm:text-sm ${activeTab === tab.key
							? "bg-white text-purple-700 shadow-sm dark:bg-gray-700 dark:text-purple-300"
							: "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"}`}
					>
						{tab.label}
						{lists && (
							<span className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${tab.key === "incoming" && lists.incoming.length > 0
								? "bg-purple-600 text-white"
								: "bg-gray-200 text-gray-600 dark:bg-gray-600 dark:text-gray-200"}`}>
								{lists[tab.key].length}
								<span className="sr-only"> entries</span>
							</span>
						)}
					</button>
				))}
			</div>

			{error && <p role="alert" className="mt-4 text-sm text-red-600 [overflow-wrap:anywhere] dark:text-red-400">{error}</p>}
			<p role="status" aria-live="polite" className="mt-3 text-sm text-purple-700 dark:text-purple-300">
				{busy ? "Updating friendship…" : notice}
			</p>

			{!lists && !error && <p role="status" className="mt-4 text-sm text-gray-500 dark:text-gray-400">Loading friends…</p>}

			{items?.length === 0 && (
				<div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-7 text-center dark:border-gray-700 dark:bg-gray-800/40">
					<p className="text-sm font-medium">{selectedTab.empty}</p>
					<p className="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
						Find a player in Chats and open their profile to send a request.
					</p>
				</div>
			)}

			{items && items.length > 0 && (
				<ul aria-label={selectedTab.label} className="mt-4 space-y-3">
					{items.map((friendship) => (
						<li key={friendship.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:flex-row sm:items-center dark:border-gray-700 dark:bg-gray-800/40">
							<Link
								href={`/users/${friendship.otherUser.id}`}
								prefetch={false}
								className="flex min-h-11 min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
							>
								<UserAvatar user={friendship.otherUser} size={40} />
								<div className="min-w-0">
									<p className="text-sm font-medium [overflow-wrap:anywhere]">{friendship.otherUser.nickname}</p>
									<p className={`mt-1 flex items-center gap-1.5 text-xs ${presenceFresh && friendship.otherUser.isOnline ? "text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}>
										<span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${presenceFresh && friendship.otherUser.isOnline ? "bg-green-500" : "bg-gray-400"}`} />
										{!presenceFresh ? "Status unavailable" : friendship.otherUser.isOnline ? "Online" : "Offline"}
									</p>
								</div>
							</Link>
							<FriendshipButtons
								friendship={friendship}
								currentUserId={currentUserId}
								disabled={busy}
								onAccept={acceptRequest}
								onRemove={removeFriendship}
							/>
						</li>
					))}
				</ul>
			)}
		</article>
	);
}
