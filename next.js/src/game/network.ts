import { Client } from "@colyseus/sdk";

export async function joinGame() {
  const client = new Client(`${window.location.origin}/colyseus`);
  const value = new URLSearchParams(window.location.search).get("players") ?? "2";
  if (value !== "2" && value !== "3") throw new Error("Choose 2 or 3 players");
  const players = Number(value);
  return client.joinOrCreate("invaders", { players });
}
export type GameRoom = Awaited<ReturnType<typeof joinGame>>;
