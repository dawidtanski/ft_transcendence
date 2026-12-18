"use client"
import dynamic from "next/dynamic";
import { useState } from "react";
import GameLobby from "@/components/GameLobby";
import { unavailableLobbyClient, type GameMode, type LobbySession } from "@/game/lobby-client";

const Game = dynamic(() => import("@/components/Game"), { ssr: false });

export default function GamePage() {
	const [mode, setMode] = useState<GameMode | null>(null);
	const [roomSession, setRoomSession] = useState<LobbySession | null>(null);
	const [isLeavingGame, setIsLeavingGame] = useState(false);
	const [leaveError, setLeaveError] = useState<string | null>(null);

	const returnToModes = () => {
		setMode(null);
		setRoomSession(null);
		setLeaveError(null);
	};

	const leaveGame = async () => {
		if (roomSession) {
			setIsLeavingGame(true);
			setLeaveError(null);
			try {
				await roomSession.leave();
			} catch (cause) {
				setLeaveError(cause instanceof Error ? cause.message : "Could not leave the room.");
				setIsLeavingGame(false);
				return;
			}
			setIsLeavingGame(false);
		}

		returnToModes();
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
				<div className="w-full h-full lg:h-auto lg:aspect-video bg-black rounded-lg shadow-2xl flex items-center justify-center border border-purple-500">
					{mode === "solo" || (mode === "multiplayer" && roomSession) ? (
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
					) : mode === "multiplayer" ? (
						<GameLobby
							client={unavailableLobbyClient}
							onSessionReady={setRoomSession}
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
