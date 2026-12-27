"use client";

import { useEffect, useRef, useState } from "react";
import type { LobbyClient, LobbySession } from "@/game/lobby-client";
import LobbyStatus, { useLobbySnapshot } from "@/components/LobbyStatus";
import {
	clearLobbyReconnectionToken,
	saveLobbyReconnectionToken,
} from "@/game/lobby-reconnect-storage";

interface GameLobbyProps {
	client: LobbyClient;
	initialSession?: LobbySession | null;
	initialError?: string | null;
	onMatchReady: (session: LobbySession) => void;
	onSessionCreated?: (session: LobbySession) => void;
	onBack: () => void;
}

export default function GameLobby({
	client,
	initialSession = null,
	initialError = null,
	onMatchReady,
	onSessionCreated,
	onBack,
}: GameLobbyProps) {
	const [playerName, setPlayerName] = useState("");
	const [roomCode, setRoomCode] = useState("");
	const [targetPlayers, setTargetPlayers] = useState<2 | 3>(2);
	const [session, setSession] = useState<LobbySession | null>(initialSession);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(initialError);
	const snapshot = useLobbySnapshot(session);
	const matchStarted = useRef(false);
	const active = useRef(true);
	const connecting = useRef(false);
	useEffect(() => {
		active.current = true;
		return () => { active.current = false; };
	}, []);


	useEffect(() => {
		if (
			session &&
			snapshot.connectionStatus === "connected" &&
			snapshot.phase === "ready" &&
			!matchStarted.current
		) {
			matchStarted.current = true;
			onMatchReady(session);
		}
	}, [onMatchReady, session, snapshot.connectionStatus, snapshot.phase]);

	const connect = async (action: () => Promise<LobbySession>) => {
		if (connecting.current) return;
		connecting.current = true;

		setError(null);
		setIsLoading(true);

		try {
			const connectedSession = await action();
			if (!active.current) {
				await connectedSession.leave();
				return;
			}
			onSessionCreated?.(connectedSession);

			setSession(connectedSession);
			try {
				saveLobbyReconnectionToken(connectedSession.reconnectionToken);
			} catch (cause) {
				setError(
					cause instanceof Error
						? `Connected, but reload recovery could not be saved: ${cause.message}`
						: "Connected, but reload recovery could not be saved.",
				);
			}
		} catch (cause) {
			if (active.current) {
				setError(cause instanceof Error ? cause.message : "Could not connect to the lobby.");
			}
		} finally {
			connecting.current = false;
			if (active.current) setIsLoading(false);
		}
	};

	const leaveLobby = async () => {
		if (connecting.current) return;
		if (!session) {
			onBack();
			return;
		}

		setError(null);
		setIsLoading(true);
		connecting.current = true;

		try {
			await session.leave();
			try { clearLobbyReconnectionToken(); } catch { /* Room already left. */ }
			setSession(null);

			onBack();
		} catch (cause) {
			if (active.current) {
				setError(cause instanceof Error ? cause.message : "Could not leave the lobby.");
			}
		} finally {
			connecting.current = false;
			if (active.current) setIsLoading(false);
		}
	};

	if (session) {
		return (
			<section className="flex flex-col items-center gap-5 p-6 text-center" aria-live="polite">
				<div>
					<h2 className="text-3xl font-bold">Waiting for players ({snapshot.targetPlayers} required)</h2>
					<p className="mt-2 text-gray-300">Share this room code with the other players.</p>
				</div>
				<LobbyStatus session={session} />
				<p className="rounded border border-purple-400 bg-gray-900 px-6 py-3 font-mono text-2xl tracking-widest">
					{session.roomCode}
				</p>
				{error && (
					<p role="alert" className="text-sm text-red-300">
						{error}
					</p>
				)}
				<button
					type="button"
					onClick={leaveLobby}
					disabled={isLoading}
					className="rounded border border-gray-600 px-5 py-2 hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-60"
				>
					{isLoading ? "Leaving..." : "Back to modes"}
				</button>
			</section>
		);
	}

	const trimmedName = playerName.trim();
	const trimmedRoomCode = roomCode.trim();

	return (
		<section className="flex w-full max-w-md flex-col gap-5 p-6" aria-labelledby="lobby-title">
			<header className="text-center">
				<h2 id="lobby-title" className="text-3xl font-bold">
					Multiplayer lobby
				</h2>
				<p className="mt-2 text-gray-300">Choose a name, then create or join a room.</p>
			</header>
			{isLoading && (
				<p role="status" className="text-center text-sm text-yellow-200">
					Connection: Connecting
				</p>
			)}

			<label className="flex flex-col gap-2 text-sm font-medium">
				Player name
				<input
					value={playerName}
					onChange={(event) => setPlayerName(event.target.value)}
					maxLength={24}
					autoComplete="nickname"
					className="rounded border border-gray-600 bg-gray-900 px-3 py-2 text-base text-white outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/40"
					placeholder="Enter your name"
				/>
			</label>

			<label className="flex flex-col gap-2 text-sm font-medium">
				Players in a new room
				<select
					value={targetPlayers}
					disabled={isLoading}
					onChange={(event) => setTargetPlayers(event.target.value === "3" ? 3 : 2)}
					className="rounded border border-gray-600 bg-gray-900 px-3 py-2"
				>
					<option value="2">2 players</option>
					<option value="3">3 players</option>
				</select>
			</label>
			<label className="flex flex-col gap-2 text-sm font-medium">Players in a new room
			<select value={targetPlayers} disabled={isLoading}
			onChange={event => setTargetPlayers(event.target.value === "3" ? 3 : 2)}
			className="rounded border border-gray-600 bg-gray-900 px-3 py-2">
			<option value="2">2 players</option>
			<option value="3">3 players</option>
			</select></label>

			<button
				type="button"
				disabled={!trimmedName || isLoading}
				onClick={() => connect(() => client.createRoom(trimmedName, targetPlayers))}
				className="rounded bg-purple-600 px-5 py-3 font-semibold hover:bg-purple-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
			>
				{isLoading ? "Connecting..." : "Create room"}
			</button>

			<div className="flex items-center gap-3 text-xs uppercase tracking-wider text-gray-500">
				<span className="h-px flex-1 bg-gray-700" />
				or join a room
				<span className="h-px flex-1 bg-gray-700" />
			</div>

			<label className="flex flex-col gap-2 text-sm font-medium">
				Room code
				<input
					value={roomCode}
					onChange={(event) => setRoomCode(event.target.value)}
					autoComplete="off"
					className="rounded border border-gray-600 bg-gray-900 px-3 py-2 font-mono text-base uppercase text-white outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-400/40"
					placeholder="Enter room code"
				/>
			</label>

			<button
				type="button"
				disabled={!trimmedName || !trimmedRoomCode || isLoading}
				onClick={() => connect(() => client.joinRoom(trimmedName, trimmedRoomCode))}
				className="rounded border border-purple-400 px-5 py-3 font-semibold hover:bg-purple-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
			>
				{isLoading ? "Connecting..." : "Join room"}
			</button>

			{error && (
				<p role="alert" className="text-center text-sm text-red-300">
					{error}
				</p>
			)}

			<button
				type="button"
				onClick={onBack}
				disabled={isLoading}
				className="self-center rounded px-4 py-2 text-sm text-gray-300 hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-60"
			>
				Back to modes
			</button>
		</section>
	);
}
