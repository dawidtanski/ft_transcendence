// test option

"use client";

import { useEffect, useRef } from "react";
import type { GameMode, LobbySession } from "@/game/lobby-client";
import LobbyStatus from "@/components/LobbyStatus";
import { GAME_WIDTH, GAME_HEIGHT } from "@/game/config";

interface GameProps {
	mode?: GameMode;
	room?: LobbySession | null;
}

export default function Game({ mode = "solo", room = null }: GameProps) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		let game: import("phaser").Game | undefined;
		let conn: import("@/game/net/types").Connection | undefined;
		let cancelled = false;

		(async () => {
			// Imported here, so they only load in the browser
			const Phaser = (await import("phaser")).default;

			// ?fake=1 forces multiplayer with a fake connection (for testing without a server)
			const useFake = new URLSearchParams(window.location.search).has("fake");
			const isMultiplayer = useFake || mode === "multiplayer";

			let scenes: Phaser.Types.Scenes.SceneType[];

			if (isMultiplayer) {
				const MultiplayerScene = (await import("@/game/scenes/MultiplayerScene")).default;
				scenes = [MultiplayerScene];

				if (useFake) {
					const { FakeConnection } = await import("@/game/net/FakeConnection");
					conn = new FakeConnection();
					if (process.env.NODE_ENV !== "production") {
						(window as unknown as { __fake?: typeof conn }).__fake = conn;
					}
				} else if (!room) {
					console.warn("Multiplayer room session missing. Use ?fake=1 to test without a server.");
					return;
				}
				else
					conn = room.connection;
			} else {
				const GameScene = (await import("@/game/scenes/GameScene")).default;
				const GameOverScene = (await import("@/game/scenes/GameOverScene")).default;
				scenes = [GameScene, GameOverScene];
			}

			if (cancelled || !ref.current) {
				conn?.close();
				return;
			}

			game = new Phaser.Game({
				type: Phaser.AUTO,
				parent: ref.current,
				width: GAME_WIDTH,
				height: GAME_HEIGHT,
				scene: scenes,
				physics: {
					default: "arcade",
				},
				scale: {
					mode: Phaser.Scale.FIT,
					autoCenter: Phaser.Scale.CENTER_BOTH,
				},
				callbacks: {
					preBoot: (g) => {
						g.registry.set("mode", isMultiplayer ? "multiplayer" : mode);
						g.registry.set("room", room);
						if (conn) g.registry.set("connection", conn);
					},
				},
			});
		})();

		return () => {
			cancelled = true;
			conn?.close();
			game?.destroy(true);
		};
	}, [mode, room]);

	return (
		<div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg">
			<div ref={ref} className="absolute inset-0" />
			{mode === "multiplayer" && room && (
				<div className="absolute left-3 top-3 rounded bg-gray-950/90 px-3 py-2">
					<LobbyStatus session={room} />
				</div>
			)}
		</div>
	);
}