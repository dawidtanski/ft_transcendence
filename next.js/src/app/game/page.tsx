"use client"
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import GameLobby from "@/components/GameLobby";
import MultiplayerResult from "@/components/MultiplayerResult";
import { useLobbySnapshot } from "@/components/LobbyStatus";
import { colyseusLobbyClient } from "@/game/net/ColyseusLobbyClient";

import {
	LobbyReconnectError,
	type GameMode,
	type LobbySession,
} from "@/game/lobby-client";
import {
	clearLobbyReconnectionToken,
	readLobbyReconnectionToken,
	saveLobbyReconnectionToken,
} from "@/game/lobby-reconnect-storage";

const Game = dynamic(() => import("@/components/Game"), { ssr: false });

export default function GamePage() {
	const [mode, setMode] = useState<GameMode | null>(null);
	const [roomSession, setRoomSession] = useState<LobbySession | null>(null);
	const roomSnapshot = useLobbySnapshot(roomSession);
	const [isLeavingGame, setIsLeavingGame] = useState(false);
	const [leaveError, setLeaveError] = useState<string | null>(null);
	const [reconnectToken, setReconnectToken] = useState<string | null>(null);
	const [recoveredSession, setRecoveredSession] = useState<LobbySession | null>(null);
	const [showReconnectPanel, setShowReconnectPanel] = useState(false);
	const [isRecovering, setIsRecovering] = useState(false);
	const [reconnectError, setReconnectError] = useState<string | null>(null);
	const recoveryChecked = useRef(false);

		const sessionOwner = useRef<LobbySession | null>(null);
	const mounted = useRef(true);
	const recoveryPending = useRef(false);
	const cleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const ownSession = useCallback((session: LobbySession) => {
		sessionOwner.current = session;
		setRoomSession(session);
	}, []);

	useEffect(() => {
		mounted.current = true;
		if (cleanupTimer.current) clearTimeout(cleanupTimer.current);
		return () => {
			mounted.current = false;
			cleanupTimer.current = setTimeout(() => {
				const session = sessionOwner.current;
				sessionOwner.current = null;
				if (session) void session.leave().catch(() => undefined);
				try { clearLobbyReconnectionToken(); } catch { /* Navigation continues. */ }
			}, 0);
		};
	}, []);

	useEffect(() => {
		if (!roomSession) return;
		let saved = "";
		const save = () => {
			if (roomSession.getSnapshot().connectionStatus === "disconnected" ||
				saved === roomSession.reconnectionToken) return;
			try {
				saveLobbyReconnectionToken(roomSession.reconnectionToken);
				saved = roomSession.reconnectionToken;
			} catch { setReconnectError("Reload recovery could not be saved."); }
		};
		save();
		return roomSession.subscribe(save);
	}, [roomSession]);


	const attemptReconnect = useCallback(async (token: string) => {
		if (recoveryPending.current) return;
		recoveryPending.current = true;

		setIsRecovering(true);
		setReconnectError(null);

		try {
			const session = await colyseusLobbyClient.reconnect(token);
						if (!mounted.current) {
				await session.leave();
				return;
			}
			ownSession(session);
			setRecoveredSession(session);
			setMode("multiplayer");
			setShowReconnectPanel(false);
			try {
				// Replacing the token rotates the one used for this recovery.
				saveLobbyReconnectionToken(session.reconnectionToken);
			} catch (cause) {
				setReconnectError(
					cause instanceof Error
						? `Reconnected, but reload recovery could not be saved: ${cause.message}`
						: "Reconnected, but reload recovery could not be saved.",
				);
			}
		} catch (cause) {
			let message = cause instanceof Error ? cause.message : "Could not reconnect to the room.";
			if (cause instanceof LobbyReconnectError && cause.reason === "expired") {
				try {
					clearLobbyReconnectionToken();
					setReconnectToken(null);
				} catch (storageError) {
					message = storageError instanceof Error
						? `${message} The expired token could not be cleared: ${storageError.message}`
						: `${message} The expired token could not be cleared.`;
				}
			}
			setReconnectError(message);
		} finally {
			recoveryPending.current = false;
			if (mounted.current) setIsRecovering(false);
		}
	}, [ownSession]);


	useEffect(() => {
		if (recoveryChecked.current) {
			return;
		}
		recoveryChecked.current = true;

		window.queueMicrotask(() => {
			let token: string | null;
			try {
				token = readLobbyReconnectionToken();
			} catch (cause) {
				setShowReconnectPanel(true);
				setReconnectError(
					cause instanceof Error
						? `Could not read the saved reconnect token: ${cause.message}`
						: "Could not read the saved reconnect token.",
				);
				return;
			}

			if (token) {
				setReconnectToken(token);
				setShowReconnectPanel(true);
				void attemptReconnect(token);
			}
		});
	}, [attemptReconnect]);

	const returnToModes = () => {
		sessionOwner.current = null;
		setShowReconnectPanel(false);
		setReconnectToken(null);
		setReconnectError(null);
		setMode(null);
		setRoomSession(null);
		setRecoveredSession(null);
		setLeaveError(null);
	};

	const leaveGame = async () => {
		if (roomSession) {
			setIsLeavingGame(true);
			setLeaveError(null);
			try {
				await roomSession.leave();
				try { clearLobbyReconnectionToken(); } catch { /* Room already left. */ }

			} catch (cause) {
				setLeaveError(cause instanceof Error ? cause.message : "Could not leave the room.");
				setIsLeavingGame(false);
				return;
			}
			setIsLeavingGame(false);
		}

		returnToModes();
	};

	const playAgain = async () => {
		if (!roomSession) {
			return;
		}

		setIsLeavingGame(true);
		setLeaveError(null);
		try {
			await roomSession.leave();
		} catch (cause) {
			setLeaveError(cause instanceof Error ? cause.message : "Could not leave the finished room.");
			setIsLeavingGame(false);
			return;
		}

		try {
			clearLobbyReconnectionToken();
		} catch (cause) {
			setLeaveError(
				cause instanceof Error
					? `Returned to the lobby, but could not clear the reconnect token: ${cause.message}`
					: "Returned to the lobby, but could not clear the reconnect token.",
			);
		}
		setRoomSession(null);
		setRecoveredSession(null);
		setIsLeavingGame(false);
		sessionOwner.current = null;
	};

	return (
		<>

		<div className="grid grid-cols-1 flex-1 min-h-0 lg:grid-cols-5 lg:h-screen w-full text-white">
			{/* LEFT COLUMN	- SIDEBAR WITH LEADERBOARDS*/}
				<aside className="hidden lg:block lg:col-span-1 bg-gray-800 p-4 border-r border-gray-700 overflow-y-auto">
					<h2 className="text-xl font-bold mb-4">🔥 Highlights</h2>
				</aside>
			{/* CENTRE - THE GAME ITSELF */}
			<main className="min-h-0 lg:col-span-3 flex flex-col items-center justify-center p-6 bg-gray-950">
				<div className="w-full h-full lg:h-auto lg:aspect-[4/3] bg-black rounded-lg shadow-2xl flex items-center justify-center border border-purple-500">
					{mode === "multiplayer" && roomSession && roomSnapshot.phase === "finished" && roomSnapshot.matchResult ? (
						<MultiplayerResult
							session={roomSession}
							result={roomSnapshot.matchResult}
							isLeaving={isLeavingGame}
							error={leaveError}
							onPlayAgain={playAgain}
						/>
					) : mode === "solo" || (mode === "multiplayer" && roomSession && roomSnapshot.phase === "ready") ? (

						<div className="flex h-full w-full flex-col">
							<div className="flex justify-end p-3">
								<button
									type="button"
									onClick={leaveGame}
									disabled={isLeavingGame}
									className="rounded border border-gray-600 px-3 py-1 text-sm text-gray-200 hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
								>
									{isLeavingGame ? "Leaving..." : "Leave game"}
								</button>
							</div>
							<div className="min-h-0 flex-1">
								<Game
									mode={mode}
									room={mode === "multiplayer" ? roomSession : null}
								/>
							</div>
							{leaveError && <p role="alert" className="px-3 pb-3 text-sm text-red-300">{leaveError}</p>}
						</div>
					) : showReconnectPanel && !recoveredSession ? (
						<section className="flex flex-col items-center gap-4 p-6 text-center" aria-live="polite">
							<h2 className="text-3xl font-bold">
								{isRecovering ? "Reconnecting to your room" : "Room reconnection"}
							</h2>
							<p className="text-gray-300">
								{isRecovering
									? "Connecting with your saved reconnection token..."
									: reconnectError ?? "A saved room can be recovered in this tab."}
							</p>
							{reconnectError && <p role="alert" className="text-sm text-red-300">{reconnectError}</p>}
							{reconnectToken && !isRecovering && (
								<button
									type="button"
									onClick={() => void attemptReconnect(reconnectToken)}
									className="rounded bg-purple-600 px-5 py-2 font-semibold hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300"
								>
									Retry reconnect
								</button>
							)}
							<button
								type="button"
								disabled={isRecovering}
								onClick={() => {
									try {
										clearLobbyReconnectionToken();
										setReconnectToken(null);
										setShowReconnectPanel(false);
										setReconnectError(null);
									} catch (cause) {
										setReconnectError(
											cause instanceof Error
												? `Could not clear the saved reconnect token: ${cause.message}`
												: "Could not clear the saved reconnect token.",
										);
									}
								}}
								className="rounded border border-gray-600 px-5 py-2 text-gray-200 hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-60"
							>
								Discard saved room
							</button>
						</section>
					) : mode === "multiplayer" ? (
						<GameLobby
							client={colyseusLobbyClient}
							initialSession={roomSession ?? recoveredSession}
							initialError={leaveError ?? reconnectError}
							onMatchReady={setRoomSession}
							onSessionCreated={ownSession}
							onBack={returnToModes}
						/>
					) : (
						<div className="flex flex-col items-center gap-6 p-6 text-center">
							<div>
								<h2 className="text-3xl font-bold">Choose a game mode</h2>
								<p className="mt-2 text-gray-300">How would you like to play?</p>
							</div>
							<div className="flex flex-wrap justify-center gap-4">
								<button
									type="button"
									onClick={() => setMode("solo")}
									className="min-w-40 rounded bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300"
								>
									Solo
								</button>
								<button
									type="button"
									onClick={() => setMode("multiplayer")}
									className="min-w-40 rounded border border-purple-400 px-6 py-3 font-semibold hover:bg-purple-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300"
								>
									Multiplayer
								</button>
							</div>
						</div>
					)}
				</div>
				<h1 className="hidden lg:block text-2xl font-bold mt-4">Game name</h1>
			</main>
			{/* RIGHT COLUMN - SIDEBAR WITH CHAT */}
			<aside className="hidden lg:flex lg:col-span-1 bg-gray-800 p-4 border-l border-gray-700 flex-col justify-between">
				<div>
					<h2 className="text-xl font-bold mb-4">💬 Chat</h2>
				</div>
			</aside>
		</div>
		</>
	);
}
