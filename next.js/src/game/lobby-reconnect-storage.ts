const RECONNECTION_TOKEN_KEY = "ft-transcendence:lobby-reconnection-token";

export function readLobbyReconnectionToken(): string | null {
	if (typeof window === "undefined") {
		return null;
	}

	return window.sessionStorage.getItem(RECONNECTION_TOKEN_KEY);
}

export function saveLobbyReconnectionToken(token: string): void {
	if (typeof window === "undefined") {
		throw new Error("Lobby recovery is only available in a browser.");
	}
	if (!token.trim()) {
		throw new Error("The server returned an empty lobby reconnection token.");
	}

	window.sessionStorage.setItem(RECONNECTION_TOKEN_KEY, token);
}

export function clearLobbyReconnectionToken(): void {
	if (typeof window === "undefined") {
		return;
	}

	window.sessionStorage.removeItem(RECONNECTION_TOKEN_KEY);
}
