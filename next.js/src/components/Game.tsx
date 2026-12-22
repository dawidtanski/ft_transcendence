"use client";
import { useEffect, useRef } from "react";
import { GAME_WIDTH, GAME_HEIGHT } from "@/game/config";

type Props = { mode?: "solo" | "multi" };

export default function Game({ mode = "solo" }: Props) {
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
      const effectiveMode = useFake ? "multi" : mode;

      let scenes: Phaser.Types.Scenes.SceneType[];

      if (effectiveMode === "multi") {
        const MultiplayerScene = (await import("@/game/scenes/MultiplayerScene")).default;
        scenes = [MultiplayerScene];

        if (useFake) {
          const { FakeConnection } = await import("@/game/net/FakeConnection");
          conn = new FakeConnection();
          if (process.env.NODE_ENV !== "production") (window as any).__fake = conn; // console testing
        } else {
          // TODO: const { ColyseusConnection } = await import("@/game/net/ColyseusConnection");
          //       conn = await ColyseusConnection.join(...);
          console.warn("Multiplayer connection not implemented yet. Use ?fake=1");
          return;
        }
      } else {
        const GameScene = (await import("@/game/scenes/GameScene")).default;
        const GameOverScene = (await import("@/game/scenes/GameOverScene")).default;
        scenes = [GameScene, GameOverScene];
      }

      if (cancelled || !ref.current) {
        conn?.close();
        return;
      }

      // config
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
        // hand the connection to the scenes before they start
        callbacks: {
          preBoot: (g) => {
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
  }, [mode]);

  return <div ref={ref} className="w-full h-full rounded-lg overflow-hidden" />;
}