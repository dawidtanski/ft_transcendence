"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { LobbySession, LobbySnapshot } from "@/game/lobby-client";

const EMPTY_SNAPSHOT: LobbySnapshot = {
	connectionStatus: "connecting",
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
	const [now, setNow] = useState(0);
	const opponentCount = snapshot.players.filter((player) => player.id !== session.playerId).length;
	const opponent = snapshot.players.find((player) => player.id !== session.playerId);

	useEffect(() => {
		if (snapshot.opponentStatus !== "disconnected" || snapshot.opponentReconnectDeadline === null) {
			return;
		}

		const timer = window.setInterval(() => setNow(Date.now()), 250);
		return () => window.clearInterval(timer);
	}, [snapshot.opponentReconnectDeadline, snapshot.opponentStatus]);

	const opponentMessage =
		snapshot.opponentStatus === "disconnected" && snapshot.opponentReconnectDeadline !== null
			? `Opponent disconnected, waiting ${Math.ceil(Math.max(0, snapshot.opponentReconnectDeadline - now) / 1000)} s...`
			: snapshot.opponentStatus === "disconnected"
				? "Opponent disconnected"
				: snapshot.opponentStatus === "expired"
					? "Opponent did not reconnect"
					: opponent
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
