import Link from "next/link";
import { notFound } from "next/navigation";
import UserAvatar from "@/components/UserAvatar";
import FriendshipActions from "@/components/friends/FriendshipActions";
import { getPublicUserProfile } from "@/db/queries/users";
import { requireUser } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({
	params,
}: {
	params: Promise<{ userId: string }>;
}) {
	const viewer = await requireUser();
	const { userId: rawUserId } = await params;
	const userId = Number(rawUserId);

	if (
		!/^[1-9]\d*$/.test(rawUserId) ||
		!Number.isSafeInteger(userId) ||
		userId > 2_147_483_647
	) {
		notFound();
	}

	const user = await getPublicUserProfile(userId);

	if (!user)
	{
		notFound();
	}

	return (
		<section
			aria-labelledby="player-profile-title"
			className="mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto px-4 py-6 text-gray-900 sm:px-6 lg:flex-none lg:overflow-visible lg:px-8 lg:py-10 dark:text-gray-100"
		>
			<header className="mb-6">
				<p className="mb-2 text-xs font-semibold tracking-widest text-purple-700 uppercase dark:text-purple-400">
					Player profile
				</p>
				<h1 id="player-profile-title" className="text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
					{user.nickname}
				</h1>
			</header>

			<div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-3">
				<article
					aria-labelledby="player-details-title"
					className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
				>
					<div className="h-20 bg-purple-100 dark:bg-purple-950" aria-hidden="true" />
					<div className="px-6 pb-6">
						<div className="-mt-10 inline-flex rounded-full border-4 border-white bg-white dark:border-gray-900 dark:bg-gray-900">
							<UserAvatar user={user} size={96} />
						</div>
						<h2 id="player-details-title" className="mt-4 text-xl font-semibold [overflow-wrap:anywhere]">
							{user.nickname}
						</h2>
						<p className={`mt-2 flex items-center gap-2 text-sm ${
							user.isOnline
								? "text-green-700 dark:text-green-400"
								: "text-gray-500 dark:text-gray-400"
						}`}>
							<span
								aria-hidden="true"
								className={`h-2 w-2 shrink-0 rounded-full ${
									user.isOnline ? "bg-green-500" : "bg-gray-400"
								}`}
							/>
							{user.isOnline ? "Online" : "Offline"}
						</p>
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

					{viewer.id !== user.id && (
						<FriendshipActions
							key={`${viewer.id}:${user.id}`}
							currentUserId={viewer.id}
							otherUserId={user.id}
							nickname={user.nickname}
							avatarURL={user.avatarURL}
							isOnline={user.isOnline}
						/>
					)}

					<div className="flex flex-wrap gap-3">
						<Link
							href="/leaderboards"
							className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
						>
							View leaderboards
						</Link>
						{viewer.id === user.id && (
							<Link
								href="/account"
								className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 dark:border-gray-600 dark:hover:bg-gray-800"
							>
								Manage my profile
							</Link>
						)}
					</div>
				</div>
			</div>
		</section>
	);
}
