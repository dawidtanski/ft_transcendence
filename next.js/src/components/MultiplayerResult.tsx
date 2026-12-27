"use client";

import type { LobbySession, MatchResult } from "@/game/lobby-client";

interface MultiplayerResultProps {
	session: LobbySession;
	result: MatchResult;
	isLeaving: boolean;
	error: string | null;
	onPlayAgain: () => void;
}

export default function MultiplayerResult({
	session,
	result,
	isLeaving,
	error,
	onPlayAgain,
}: MultiplayerResultProps) {
	const title = result.outcome === "won" ? "Team victory" :
    	result.outcome === "lost" ? "Team defeated" : "Match cancelled";
	const ranking = result.outcome === "abandoned" ? "No winner: player left" :
    	result.winnerId === null ? "Points: draw" :
    `Points leader: ${result.scores.find(s => s.playerId === result.winnerId)?.name ?? "—"}`;


	return (
		<section className="flex flex-col items-center gap-6 p-6 text-center" aria-live="polite">
			<div>
				<h2 className="text-4xl font-bold">{won ? "You won" : "You lost"}</h2>
				<p className="mt-2 text-gray-300">Final scores</p>
			</div>

			<ol className="w-full max-w-sm divide-y divide-gray-700 rounded border border-gray-700 bg-gray-900">
				{result.scores.map((score) => (
					<li
						key={score.playerId}
						className="flex items-center justify-between px-4 py-3 text-left"
					>
						<span className={score.playerId === session.playerId ? "font-semibold text-purple-300" : ""}>
							{score.name}
							{score.playerId === session.playerId ? " (you)" : ""}
						</span>
						<span className="font-mono text-xl">{score.score}</span>
					</li>
				))}
			</ol>

			{error && (
				<p role="alert" className="text-sm text-red-300">
					{error}
				</p>
			)}

			<button
				type="button"
				onClick={onPlayAgain}
				disabled={isLeaving}
				className="rounded bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300 disabled:cursor-not-allowed disabled:opacity-60"
			>
				{isLeaving ? "Returning to lobby..." : "Play again"}
			</button>
		</section>
	);
}
