"use client";

import { useEffect, useState } from "react";
import UserAvatar from "@/components/UserAvatar";
import { readJsonResponse } from "@/lib/http/response";

export type SearchUser = {
	id: number;
	nickname: string;
	avatarURL: string;
	isOnline: boolean;
};

type UserSearchProps = {
	query: string;
	onQueryChange: (value: string) => void;
	onSelect: (user: SearchUser) => void;
	disabled?: boolean;
};

export default function UserSearch({
	query,
	onQueryChange,
	onSelect,
	disabled = false,
}: UserSearchProps) {
	const [users, setUsers] = useState<SearchUser[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	const search = query.trim();

	useEffect(() => {
		if (search.length < 2) {
			return;
		}

		const controller = new AbortController();

		const timer = setTimeout(async () => {
			setLoading(true);

			try {
				const response = await fetch(
					`/api/users/search?q=${encodeURIComponent(search)}`,
					{
						signal: controller.signal,
						cache: "no-store",
					},
				);

				if (!response.ok) {
					throw new Error(
						response.status === 401
							? "Please sign in to search users."
							: "Could not load users.",
					);
				}

				const data = await readJsonResponse<{ users?: unknown }>(response, "Could not load users.");

				if (!Array.isArray(data.users) || !data.users.every(isSearchUser)) {
					throw new Error("Could not load users.");
				}

				if (!controller.signal.aborted) {
					setUsers(data.users);
				}
			} catch (error) {
				if (!controller.signal.aborted) {
					setError(
						error instanceof Error ? error.message : "Search failed.",
					);
				}
			} finally {
				if (!controller.signal.aborted) {
					setLoading(false);
				}
			}
		}, 300);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [query, search]);

	return (
		<div
			className={`mt-4 flex min-h-0 flex-col ${
				search.length > 0 ? "flex-1" : "shrink-0"
			}`}
		>
			<input
				type="search"
				aria-label="Find users"
				placeholder="Search by nickname"
				maxLength={50}
				disabled={disabled}
				value={query}
				onChange={(event) => {
					const value = event.target.value;

					onQueryChange(value);
					setUsers([]);
					setError("");
					setLoading(value.trim().length >= 2);
				}}
				className="min-h-11 w-full rounded-lg bg-gray-800 p-3 text-base outline-none"
			/>

			<div
				hidden={search.length === 0}
				className="mt-4 min-h-0 flex-1 overflow-y-auto"
			>
				<p role="status" className="text-sm text-gray-400">
					{search.length < 2
						? "Enter at least 2 characters."
						: loading
							? "Searching…"
							: !error && users.length === 0
								? "No users found."
								: ""}
				</p>

				{error && (
					<p role="alert" className="text-sm text-red-400">
						{error}
					</p>
				)}

				{!loading && !error && (
					<ul className="space-y-2">
						{users.map((user) => (
							<li key={user.id}>
								<button
									type="button"
									disabled={disabled}
									onClick={() => onSelect(user)}
									className="flex min-h-11 w-full touch-manipulation items-center gap-3 rounded-lg bg-gray-800 p-3 text-left hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-60"
								>
									<UserAvatar user={user} size={40} />

									<div className="min-w-0">
										<p className="text-sm [overflow-wrap:anywhere]">
											{user.nickname}
										</p>

										<p
											className={`mt-1 text-xs ${user.isOnline ? "text-green-400" : "text-gray-400"
												}`}
										>
											{user.isOnline ? "Online" : "Offline"}
										</p>
									</div>
								</button>
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	);
}

function isSearchUser(value: unknown): value is SearchUser {
	if (!value || typeof value !== "object") {
		return false;
	}
	const user = value as Partial<SearchUser>;
	return Number.isSafeInteger(user.id) && Number(user.id) > 0 &&
		typeof user.nickname === "string" && typeof user.avatarURL === "string" &&
		typeof user.isOnline === "boolean";
}
