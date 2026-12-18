export type GameMode = "solo" | "multiplayer";
export type ConnectionStatus = "connecting" | "connected" | "disconnected";

export interface LobbyPlayer {
	id: string;
	name: string;
}

export interface LobbySnapshot {
	connectionStatus: ConnectionStatus;
	phase: "waiting" | "ready";
	players: readonly LobbyPlayer[];
}

export interface LobbySession {
	roomCode: string;
	playerId: string;
	getSnapshot(): LobbySnapshot;
	subscribe(listener: () => void): () => void;
	leave(): Promise<void>;
}

export interface LobbyClient {
	createRoom(playerName: string): Promise<LobbySession>;
	joinRoom(playerName: string, roomCode: string): Promise<LobbySession>;
}

const multiplayerUnavailable = async (): Promise<never> => {
	throw new Error("Multiplayer rooms are not connected yet. Please try again later.");
};

export const unavailableLobbyClient: LobbyClient = {
	createRoom: multiplayerUnavailable,
	joinRoom: multiplayerUnavailable,
};
