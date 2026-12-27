import type { Connection } from "./net/types";
export type GameMode = "solo" | "multiplayer";
export type ConnectionStatus = "connecting" | "connected" | "disconnected";
export type OpponentStatus = "absent" | "connected" | "disconnected" | "expired";

export interface LobbyPlayer {
	id: string;
	name: string;
	connected: boolean;
	lives: number;
}

export interface LobbySnapshot {
	connectionStatus: ConnectionStatus;
	targetPlayers: 2 | 3;
	phase: "waiting" | "ready" | "finished";
	players: readonly LobbyPlayer[];
	opponentStatus: OpponentStatus;
	opponentReconnectDeadline: number | null;
	matchResult: MatchResult | null;
}

export interface MatchScore {
	playerId: string;
	name: string;
	score: number;
}

export interface MatchResult {
	outcome: "won" | "lost" | "abandoned";
	winnerId: string | null;
	scores: readonly MatchScore[];
}

export interface LobbySession {
	readonly connection: Connection;
	roomCode: string;
	playerId: string;
	reconnectionToken: string;
	getSnapshot(): LobbySnapshot;
	subscribe(listener: () => void): () => void;
	leave(): Promise<void>;
}

export class LobbyReconnectError extends Error {
	constructor(
		message: string,
		readonly reason: "expired" | "failed",
	) {
		super(message);
		this.name = "LobbyReconnectError";
	}
}

export interface LobbyClient {
	createRoom(playerName: string, players: 2 | 3): Promise<LobbySession>;
	joinRoom(playerName: string, roomCode: string): Promise<LobbySession>;
	reconnect(reconnectionToken: string): Promise<LobbySession>;
}
