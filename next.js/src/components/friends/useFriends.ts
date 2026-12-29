"use client";

import { useEffect, useRef, useState } from "react";
import { readJsonResponse } from "@/lib/http/response";
import {
	PRESENCE_POLL_MS,
	PRESENCE_REQUEST_TIMEOUT_MS,
} from "@/config/presence";

export type Friendship = {
	id: number;
	requestedBy: number;
	status: "pending" | "accepted";
	createdAt: string;
	acceptedAt: string | null;
	otherUser: {
		id: number;
		nickname: string;
		avatarURL: string;
		isOnline: boolean;
	};
};

type FriendLists = {
	friends: Friendship[];
	incoming: Friendship[];
	outgoing: Friendship[];
};

export default function useFriends(currentUserId: number) {
	const [lists, setLists] = useState<FriendLists | null>(null);
	const [loadError, setLoadError] = useState("");
	const [actionError, setActionError] = useState("");
	const [notice, setNotice] = useState("");
	const [busy, setBusy] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [presenceFresh, setPresenceFresh] = useState(false);
	const [revision, setRevision] = useState(0);
	const mounted = useRef(false);
	const readController = useRef<AbortController | null>(null);
	const actionController = useRef<AbortController | null>(null);

	useEffect(() => {
		mounted.current = true;

		return () => {
			mounted.current = false;
			actionController.current?.abort();
		};
	}, []);

	useEffect(() => {
		let disposed = false;
		let halted = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let controller: AbortController | null = null;

		async function load() {
			if (
				disposed || halted || controller || actionController.current ||
				document.visibilityState !== "visible"
			) {
				return;
			}

			const requestController = new AbortController();
			controller = requestController;
			readController.current = requestController;
			setRefreshing(true);
			let timedOut = false;
			const timeout = setTimeout(() => {
				timedOut = true;
				requestController.abort();
			}, PRESENCE_REQUEST_TIMEOUT_MS);

			try {
				const response = await fetch("/api/friends", {
					cache: "no-store",
					signal: requestController.signal,
				});

				if (response.status === 401 || response.status === 403)
				{
					halted = true;
					if (!disposed)
					{
						setLists(null);
					}
				}

				const data = await readJsonResponse<FriendLists>(
					response,
					"Could not load friends. Please try again.",
				);

				if (!isFriendLists(data, currentUserId))
				{
					throw new Error("Invalid friends response.");
				}

				if (!disposed && !requestController.signal.aborted)
				{
					setLists(data);
					setLoadError("");
					setPresenceFresh(true);
				}
			} catch (error) {
				if (
					!disposed && !actionController.current &&
					(!requestController.signal.aborted || timedOut)
				) {
					setPresenceFresh(false);
					setLoadError(timedOut
						? "Request timed out. Please try again."
						: error instanceof Error ? error.message : "Could not load friends.");
				}
			} finally {
				clearTimeout(timeout);
				controller = null;
				if (readController.current === requestController)
				{
					readController.current = null;
				}
				if (!disposed)
				{
					setRefreshing(false);
					if (!halted && document.visibilityState === "visible")
					{
						clearTimeout(timer);
						timer = setTimeout(() => void load(), PRESENCE_POLL_MS);
					}
				}
			}
		}

		function refresh() {
			clearTimeout(timer);
			void load();
		}

		document.addEventListener("visibilitychange", refresh);
		window.addEventListener("online", refresh);
		void load();

		return () => {
			disposed = true;
			clearTimeout(timer);
			controller?.abort();
			document.removeEventListener("visibilitychange", refresh);
			window.removeEventListener("online", refresh);
		};
	}, [currentUserId, revision]);

	async function change(
		method: "POST" | "PATCH" | "DELETE",
		id: number,
		message: string,
		otherUser?: Friendship["otherUser"],
	) {
		if (actionController.current)
		{
			return;
		}

		const controller = new AbortController();
		const relationships = lists
			? [...lists.friends, ...lists.incoming, ...lists.outgoing]
			: [];
		const knownUser = otherUser ?? relationships.find((item) => item.id === id)?.otherUser;
		actionController.current = controller;
		// Cancel an older read before changing the relationship
		readController.current?.abort();
		setBusy(true);
		setActionError("");
		setNotice("");
		const timeout = setTimeout(() => controller.abort(), PRESENCE_REQUEST_TIMEOUT_MS);

		try {
			const response = await fetch(method === "POST" ? "/api/friends" : `/api/friends/${id}`, {
				method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(method === "POST"
					? { otherUserId: id }
					: method === "PATCH" ? { action: "accept" } : {}),
				signal: controller.signal,
			});

			if (response.status === 401 && mounted.current)
			{
				setLists(null);
			}

			const data = await readJsonResponse<{
				friendship?: unknown;
				removedFriendshipId?: unknown;
			}>(response, "Could not update this friendship.");

			let savedFriendship: Friendship | null = null;
			let changedId = id;

			if (method === "DELETE")
			{
				if (data.removedFriendshipId !== id)
				{
					throw new Error("Could not confirm the change. Refresh the list.");
				}
			} else {
				const receipt = data.friendship;
				const saved = receipt && typeof receipt === "object" && !Array.isArray(receipt)
					? { ...receipt, otherUser: knownUser }
					: null;

				if (
					!isFriendship(saved) ||
					saved.status !== (method === "POST" ? "pending" : "accepted") ||
					(method === "POST" && (saved.requestedBy !== currentUserId || saved.otherUser.id !== id)) ||
					(method === "PATCH" && saved.id !== id)
				) {
					throw new Error("Could not confirm the change. Refresh the list.");
				}

				savedFriendship = saved;
				changedId = saved.id;
			}

			if (mounted.current && !controller.signal.aborted)
			{
				setNotice(message);
				setPresenceFresh(false);
				// Apply the confirmed change while keeping unrelated entries available
				setLists((current) => applyFriendshipUpdate(current, changedId, savedFriendship, currentUserId));
			}
		} catch (error) {
			if (mounted.current)
			{
				setActionError(controller.signal.aborted
					? "Could not confirm the change. Refresh before trying again."
					: error instanceof Error ? error.message : "Could not update this friendship.");
			}
		} finally {
			clearTimeout(timeout);
			actionController.current = null;
			if (mounted.current)
			{
				setBusy(false);
				// Reload after successes and conflicts so the server remains the source of truth
				setRevision((value) => value + 1);
			}
		}
	}

	return {
		lists,
		busy,
		refreshing,
		presenceFresh,
		error: actionError || loadError,
		notice,
		reload: () => {
			setActionError("");
			setNotice("");
			setRevision((value) => value + 1);
		},
		sendRequest: (otherUser: Friendship["otherUser"]) => change("POST", otherUser.id, "Friend request sent.", otherUser),
		acceptRequest: (friendshipId: number) => change("PATCH", friendshipId, "Friend request accepted."),
		removeFriendship: (friendship: Friendship) => change("DELETE", friendship.id,
			friendship.status === "accepted" ? "Friend removed."
				: friendship.requestedBy === currentUserId ? "Friend request cancelled." : "Friend request declined."),
	};
}

function applyFriendshipUpdate(
	lists: FriendLists | null,
	friendshipId: number,
	friendship: Friendship | null,
	currentUserId: number,
): FriendLists | null {
	if (!lists)
	{
		return null;
	}

	const updated = {
		friends: lists.friends.filter((item) => item.id !== friendshipId),
		incoming: lists.incoming.filter((item) => item.id !== friendshipId),
		outgoing: lists.outgoing.filter((item) => item.id !== friendshipId),
	};

	if (friendship)
	{
		const group = friendship.status === "accepted" ? "friends"
			: friendship.requestedBy === currentUserId ? "outgoing" : "incoming";
		updated[group].push(friendship);
		updated[group].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id);
	}

	return updated;
}

function isId(value: unknown): value is number {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647;
}

function isFriendship(value: unknown): value is Friendship {
	if (!value || typeof value !== "object")
	{
		return false;
	}
	const item = value as Partial<Friendship>;
	return isId(item.id) && isId(item.requestedBy) &&
		typeof item.createdAt === "string" &&
		(item.status === "pending" && item.acceptedAt === null ||
			item.status === "accepted" && typeof item.acceptedAt === "string") &&
		Boolean(item.otherUser) && typeof item.otherUser === "object" &&
		isId(item.otherUser?.id) && typeof item.otherUser?.nickname === "string" &&
		typeof item.otherUser.avatarURL === "string" && typeof item.otherUser.isOnline === "boolean";
}

function isFriendLists(value: FriendLists, userId: number): boolean {
	return ["friends", "incoming", "outgoing"].every((key) => {
		const list = value[key as keyof FriendLists];
		return Array.isArray(list) && list.every((item: unknown) =>
			isFriendship(item) && item.otherUser.id !== userId &&
			(item.requestedBy === userId || item.requestedBy === item.otherUser.id) &&
			(key === "friends" ? item.status === "accepted"
				: item.status === "pending" && (key === "outgoing"
					? item.requestedBy === userId : item.requestedBy !== userId)));
	});
}
