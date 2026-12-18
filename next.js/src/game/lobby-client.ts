export type GameMode = "solo" | "multiplayer";

export interface LobbySession {
	roomCode: string;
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
