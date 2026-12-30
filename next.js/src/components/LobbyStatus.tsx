"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { LobbySession, LobbySnapshot } from "@/game/lobby-client";

const EMPTY_SNAPSHOT: LobbySnapshot = {
	connectionStatus: "connecting",
	targetPlayers: 2,
	phase: "waiting",
	players: [],
	opponentStatus: "absent",
	opponentReconnectDeadline: null,
	matchResult: null,
};

export function useLobbySnapshot(session: LobbySession | null) {
	const subscribe = useCallback(
		(listener: () => void) => session?.subscribe(listener) ?? (() => {}),
		[session],
	);
	const getSnapshot = useCallback(
		() => session?.getSnapshot() ?? EMPTY_SNAPSHOT,
		[session],
	);

	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

interface LobbyStatusProps {
	session: LobbySession;
}

export default function LobbyStatus({ session }: LobbyStatusProps) {
	const snapshot = useLobbySnapshot(session);
	const disconnected = snapshot.players.filter(
		(player) => player.id !== session.playerId && !player.connected,
	);
	const opponentMessage = snapshot.phase === "finished" ? "Match finished" :
		disconnected.length ? `Waiting for reconnection: ${disconnected.map(player => player.name).join(", ")}` :
		snapshot.phase === "ready" ? "All players connected" :
		`Waiting for players: ${snapshot.players.length}/${snapshot.targetPlayers}`;

	return (
		<div className="flex flex-col items-center gap-2 text-center" aria-live="polite">
			<p className="text-sm text-gray-300">
				Connection:{" "}
				<span
					className={
						snapshot.connectionStatus === "connected"
							? "text-green-300"
							: snapshot.connectionStatus === "disconnected"
								? "text-red-300"
								: "text-yellow-200"
					}
				>
					{snapshot.connectionStatus === "connected"
						? "Connected"
						: snapshot.connectionStatus === "disconnected"
							? "Disconnected"
							: "Connecting"}
				</span>
			</p>
			<p className="text-gray-200">
				{snapshot.connectionStatus === "disconnected"
					? "Lobby connection lost"
					: opponentMessage}
			</p>
			<p className="text-xs text-gray-400">Players: {snapshot.players.length}/{snapshot.targetPlayers}</p>
			<ul className="text-xs text-gray-300">
				{snapshot.players.map(player => (
					<li key={player.id}>
						{player.name}{player.id === session.playerId ? " (you)" : ""}: {player.connected ? "connected" : "disconnected"}
						{" "}
						<span className="whitespace-nowrap text-red-400" aria-label={`${player.lives} lives`}>
							<span aria-hidden="true">{"♥".repeat(Math.max(0, player.lives))} ({player.lives})</span>
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
