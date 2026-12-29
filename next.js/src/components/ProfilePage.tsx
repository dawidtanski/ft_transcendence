"use client";

import { useEffect, useRef, useState, type  SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import AvatarUpload from "@/components/AvatarUpload";
import LogoutButton from "@/components/auth/LogoutButton";
import FriendsPanel from "@/components/friends/FriendsPanel";
import { readJsonResponse } from "@/lib/http/response";

type ProfileUser = {
	id: number;
	nickname: string;
	email: string;
	avatarURL: string;
	points: number;
};

const PROFILE_SAVE_TIMEOUT_MS = 10_000;

export default function ProfilePage({ user }: { user: ProfileUser }) {
	const router = useRouter();
	const [nickname, setNickname] = useState(user.nickname);
	const [editing, setEditing] = useState(false);
	const [savedNickname, setSavedNickname] = useState<{ source: string; value: string } | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const editButtonRef = useRef<HTMLButtonElement>(null);
	const wasEditing = useRef(false);
	const saveController = useRef<AbortController | null>(null);
	const mounted = useRef(false);
	const currentNickname = savedNickname?.source === user.nickname ? savedNickname.value : user.nickname;

	useEffect(() => {
		mounted.current = true;

		return () => {
			mounted.current = false;
			saveController.current?.abort();
		};
	}, []);

	useEffect(() => {
		if (editing)
		{
			inputRef.current?.focus();
		} else if (wasEditing.current) {
			editButtonRef.current?.focus();
		}
		wasEditing.current = editing;
	}, [editing]);

	function startEditing() {
		setNickname(currentNickname);
		setMessage("");
		setEditing(true);
	}

	function cancelEditing() {
		setNickname(currentNickname);
		setMessage("");
		setEditing(false);
	}

	async function save(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();
		if (saveController.current)
		{
			return;
		}
		const controller = new AbortController();
		saveController.current = controller;
		setBusy(true);
		setMessage("");
		const timeout = setTimeout(() => controller.abort(), PROFILE_SAVE_TIMEOUT_MS);

		try {
			const response = await fetch("/api/profile", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ nickname }),
				signal: controller.signal,
			});
			if (!mounted.current || controller.signal.aborted)
			{
				return;
			}
			if (response.status === 401)
			{
				router.replace("/sign-in");
				return;
			}
			const data = await readJsonResponse<{ user?: { nickname?: unknown } }>(response, "Could not save changes.");
			if (!mounted.current || controller.signal.aborted)
			{
				return;
			}
			if (typeof data.user?.nickname !== "string")
			{
				throw new Error("Could not confirm your profile changes.");
			}
			setNickname(data.user.nickname);
			setSavedNickname({ source: user.nickname, value: data.user.nickname });
			setEditing(false);
			setMessage("Nickname saved.");
			router.refresh();
		} catch (error) {
			if (mounted.current)
			{
				setMessage(controller.signal.aborted
					? "Request timed out. Your change may have been saved. Refresh the page before retrying."
					: error instanceof Error ? error.message : "Connection error. Please try again.");
			}
		} finally {
			clearTimeout(timeout);
			if (saveController.current === controller)
			{
				saveController.current = null;
			}
			if (mounted.current)
			{
				setBusy(false);
			}
		}
	}

	return (
		<section
			aria-labelledby="account-title"
			className="mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto px-4 py-6 text-gray-900 sm:px-6 lg:flex-none lg:overflow-visible lg:px-8 lg:py-10 dark:text-gray-100"
		>
			<header className="mb-6">
				<p className="mb-2 text-xs font-semibold tracking-widest text-purple-700 uppercase dark:text-purple-400">
					Player profile
				</p>
				<h1 id="account-title" className="text-3xl font-bold tracking-tight">Account</h1>
				<p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
					Your player details and account settings.
				</p>
			</header>

			<div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-3">
				<article
					aria-labelledby="player-name"
					className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
				>
					<div className="h-20 bg-purple-100 dark:bg-purple-950" aria-hidden="true" />
					<div className="px-6 pb-6">
						<AvatarUpload avatarURL={user.avatarURL} nickname={currentNickname} />
						<div className="mt-4 flex min-w-0 items-start justify-between gap-2">
							<h2 id="player-name" className="min-w-0 flex-1 py-2 text-xl font-semibold [overflow-wrap:anywhere]">
								{currentNickname}
							</h2>
							<button
								ref={editButtonRef}
								type="button"
								onClick={startEditing}
								disabled={busy || editing}
								aria-label="Edit nickname"
								aria-controls="nickname-form"
								aria-expanded={editing}
								className="min-h-11 shrink-0 touch-manipulation rounded-lg px-3 py-2 text-sm font-medium text-purple-700 hover:bg-purple-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-40 dark:text-purple-300 dark:hover:bg-purple-950"
							>
								Edit
							</button>
						</div>
						{editing && (
							<form id="nickname-form" onSubmit={save} aria-busy={busy} className="mt-2 space-y-2">
								<label htmlFor="nickname" className="sr-only">Nickname</label>
								<input
									ref={inputRef}
									id="nickname"
									name="nickname"
									value={nickname}
									onChange={(event) => setNickname(event.target.value)}
									required
									minLength={3}
									maxLength={30}
									autoComplete="nickname"
									aria-describedby="nickname-help nickname-feedback"
									disabled={busy}
									className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-base outline-none focus-visible:border-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/30 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800"
								/>
								<p id="nickname-help" className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
									3–30 characters: a-z, digits or underscores. Saved in lowercase.
								</p>
								<div className="flex flex-wrap gap-2">
									<button type="submit" disabled={busy} className="min-h-11 touch-manipulation rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-60">
										{busy ? "Saving…" : "Save"}
									</button>
									<button type="button" onClick={cancelEditing} disabled={busy} className="min-h-11 touch-manipulation rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-60 dark:text-gray-300 dark:hover:bg-gray-800">
										Cancel
									</button>
								</div>
							</form>
						)}
						<p id="nickname-feedback" role="status" aria-live="polite" className="mt-2 text-xs [overflow-wrap:anywhere]">{message}</p>
						<dl className="mt-5 border-t border-gray-200 pt-5 dark:border-gray-700">
							<div>
								<dt className="text-xs font-medium text-gray-500 dark:text-gray-400">Email address</dt>
								<dd className="mt-1 text-sm [overflow-wrap:anywhere]">{user.email}</dd>
							</div>
						</dl>
					</div>
				</article>

				<div className="min-w-0 space-y-6 lg:col-span-2">
					<div className="rounded-2xl border border-purple-200 bg-purple-50 p-6 dark:border-purple-900 dark:bg-purple-950/30">
						<dl>
							<dt className="text-sm font-medium text-purple-800 dark:text-purple-300">Total points</dt>
							<dd className="mt-2 text-4xl font-bold tracking-tight text-purple-900 tabular-nums [overflow-wrap:anywhere] dark:text-purple-100">
								{user.points}
							</dd>
						</dl>
					</div>

					<FriendsPanel key={user.id} currentUserId={user.id} />

					<div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-gray-700 dark:bg-gray-900">
						<div className="min-w-0">
							<h2 className="text-sm font-semibold">Account session</h2>
							<p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Finished playing? Sign out here.</p>
						</div>
						<div className="sm:max-w-48 [&_button]:min-h-11 [&_button]:w-full [&_button]:touch-manipulation [&_button]:rounded-lg [&_button]:border [&_button]:border-gray-300 [&_button]:px-4 [&_button]:py-2 [&_button]:text-sm [&_button]:font-medium [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-purple-500 [&_button]:disabled:opacity-60 [&_button]:hover:bg-gray-100 [&_p]:mt-2 [&_p]:text-sm [&_p]:text-red-600 dark:[&_button]:border-gray-600 dark:[&_button]:hover:bg-gray-800 dark:[&_p]:text-red-400">
							<LogoutButton />
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}
