export type GameMode = "solo" | "multiplayer";
export type ConnectionStatus = "connecting" | "connected" | "disconnected";
export type OpponentStatus = "absent" | "connected" | "disconnected" | "expired";

export interface LobbyPlayer {
	id: string;
	name: string;
}

export interface LobbySnapshot {
	connectionStatus: ConnectionStatus;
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
	winnerId: string;
	scores: readonly [MatchScore, MatchScore];
}

export interface LobbySession {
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
	createRoom(playerName: string): Promise<LobbySession>;
	joinRoom(playerName: string, roomCode: string): Promise<LobbySession>;
	reconnect(reconnectionToken: string): Promise<LobbySession>;
}

const multiplayerUnavailable = async (): Promise<never> => {
	throw new Error("Multiplayer rooms are not connected yet. Please try again later.");
};

export const unavailableLobbyClient: LobbyClient = {
	createRoom: multiplayerUnavailable,
	joinRoom: multiplayerUnavailable,
	reconnect: multiplayerUnavailable,
};
