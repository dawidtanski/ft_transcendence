"use client";

import FriendshipButtons from "./FriendshipButtons";
import useFriends from "./useFriends";

type FriendshipActionsProps = {
	currentUserId: number;
	otherUserId: number;
	nickname: string;
	avatarURL: string;
	isOnline: boolean;
};

export default function FriendshipActions({
	currentUserId,
	otherUserId,
	nickname,
	avatarURL,
	isOnline,
}: FriendshipActionsProps) {
	const {
		lists,
		busy,
		refreshing,
		error,
		notice,
		reload,
		sendRequest,
		acceptRequest,
		removeFriendship,
	} = useFriends(currentUserId);

	const relationships = lists
		? [...lists.friends, ...lists.incoming, ...lists.outgoing]: [];
	const friendship = relationships.find(
		(item) => item.otherUser.id === otherUserId,
	);
	const incoming = friendship?.status === "pending" &&
		friendship.requestedBy !== currentUserId;
	const otherUser = { id: otherUserId, nickname, avatarURL, isOnline };

	let label = "Connect with this player";
	let description = "Add this player to your circle and keep track of their online status.";

	if (friendship?.status === "accepted")
	{
		label = "Friends";
		description = `You and ${nickname} are friends.`;
	}
	else if (incoming) {
		label = "Request received";
		description = `${nickname} wants to add you as a friend.`;
	}
	else if (friendship) {
		label = "Request sent";
		description = "Your request is waiting for a reply.";
	}

	return (
		<article aria-labelledby="friendship-title" className="min-w-0 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<h2 id="friendship-title" className="text-lg font-semibold">Friendship</h2>
				{lists && friendship && (
					<span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700 dark:bg-purple-950 dark:text-purple-300">{label}</span>
				)}
			</div>
			<p className="mt-2 text-sm text-gray-600 [overflow-wrap:anywhere] dark:text-gray-400">
				{description}
			</p>
			{!lists && !error && <p role="status" className="mt-4 text-sm text-gray-500 dark:text-gray-400">Loading friendship…</p>}

			{lists && (
				<div className="mt-5">
					{friendship ? (
						<FriendshipButtons
							friendship={friendship}
							currentUserId={currentUserId}
							disabled={busy}
							onAccept={acceptRequest}
							onRemove={removeFriendship}
						/>
					) : (
						<button
							type="button"
							disabled={busy}
							onClick={() => void sendRequest(otherUser)}
							className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-50"
						>
							<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
								<circle cx="9" cy="7" r="3" />
								<path d="M3 20v-2a6 6 0 0 1 12 0v2M19 8v6M16 11h6" />
							</svg>
							Add friend
						</button>
					)}
				</div>
			)}

			{error && (
				<div className="mt-4">
					<p role="alert" className="text-sm text-red-600 [overflow-wrap:anywhere] dark:text-red-400">{error}</p>
					<button type="button" onClick={reload} disabled={busy || refreshing} className="mt-2 min-h-11 touch-manipulation rounded-lg px-3 py-2 text-sm font-medium text-purple-700 hover:bg-purple-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-50 dark:text-purple-300 dark:hover:bg-purple-950">
						Refresh status
					</button>
				</div>
			)}
			<p role="status" aria-live="polite" className="mt-3 text-sm text-purple-700 dark:text-purple-300">
				{busy ? "Updating friendship…" : notice}
			</p>
		</article>
	);
}
