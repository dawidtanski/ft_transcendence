"use client";

import type { Friendship } from "./useFriends";

type FriendshipButtonsProps = {
	friendship: Friendship;
	currentUserId: number;
	disabled: boolean;
	onAccept: (friendshipId: number) => Promise<void>;
	onRemove: (friendship: Friendship) => Promise<void>;
};

const buttonStyle = "inline-flex min-h-11 touch-manipulation items-center justify-center rounded-lg px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-50";

export default function FriendshipButtons({
	friendship,
	currentUserId,
	disabled,
	onAccept,
	onRemove,
}: FriendshipButtonsProps) {
	const incoming = friendship.status === "pending" && friendship.requestedBy !== currentUserId;
	const removeLabel = friendship.status === "accepted"
		? "Remove friend"
		: incoming ? "Decline" : "Cancel request";

	return (
		<div className="flex flex-wrap gap-2">
			{incoming && (
				<button
					type="button"
					disabled={disabled}
					onClick={() => void onAccept(friendship.id)}
					aria-label={`Accept friend request from ${friendship.otherUser.nickname}`}
					className={`${buttonStyle} bg-purple-600 text-white hover:bg-purple-700`}
				>
					Accept
				</button>
			)}
			<button
				type="button"
				disabled={disabled}
				onClick={() => void onRemove(friendship)}
				aria-label={`${removeLabel}: ${friendship.otherUser.nickname}`}
				className={`${buttonStyle} border border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700`}
			>
				{removeLabel}
			</button>
		</div>
	);
}
