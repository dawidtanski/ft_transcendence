"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { LobbySession, LobbySnapshot } from "@/game/lobby-client";

const EMPTY_SNAPSHOT: LobbySnapshot = {
	connectionStatus: "connecting",
	phase: "waiting",
	players: [],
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
	const opponentCount = snapshot.players.filter((player) => player.id !== session.playerId).length;
	const opponent = snapshot.players.find((player) => player.id !== session.playerId);

	const opponentMessage = opponent
		? `${opponent.name} connected`
		: snapshot.phase === "ready"
			? "Opponent connected"
			: "Waiting for opponent";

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
			<p className="text-xs text-gray-400">Players: {snapshot.players.length}/2 (opponent: {opponentCount})</p>
		</div>
	);
}
