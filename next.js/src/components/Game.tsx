"use client";
import { useEffect, useRef } from "react";
import type { GameMode, LobbySession } from "@/game/lobby-client";
import LobbyStatus from "@/components/LobbyStatus";

interface GameProps {
	mode: GameMode;
	room: LobbySession | null;
}

export default function Game({ mode, room }: GameProps) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		let game: import("phaser").Game | undefined;
		let cancelled = false;

		(async () => {
			// Imported here, so they only load in the browser
			const Phaser = (await import("phaser")).default;
			const GameScene = (await import("@/game/scenes/GameScene")).default;
			const GameOverScene = (await import("@/game/scenes/GameOverScene")).default;

			if (cancelled || !ref.current) return;
	
		// config
			game = new Phaser.Game({
				type: Phaser.AUTO,
				parent: ref.current,
				width: 800,
				height: 600,
				scene: [GameScene, GameOverScene],
				physics: {
					default: "arcade",
					// arcade: { gravity: { x: 0, y: 300 }, debug: false },
				},
				scale: {
					mode: Phaser.Scale.FIT,
					autoCenter: Phaser.Scale.CENTER_BOTH,
				},
			});
			game.registry.set("mode", mode);
			game.registry.set("room", room);
			
		})();

		return () => {
			cancelled = true;
			game?.destroy(true);
		};
	}, [mode, room]);

	return (
		<div className="relative h-full w-full overflow-hidden rounded-lg">
			<div ref={ref} className="h-full w-full" />
			{mode === "multiplayer" && room && (
				<div className="absolute left-3 top-3 rounded bg-gray-950/90 px-3 py-2">
					<LobbyStatus session={room} />
				</div>
			)}
		</div>
	);
}