import { Client, ErrorCode, type Room } from "@colyseus/sdk";
import { LobbyReconnectError, type LobbyClient, type LobbySession,
  type LobbySnapshot, type MatchResult } from "../lobby-client";
import type { Connection, GameSnapshot } from "./types";

// Types to keep data from colyseus in react/ phaser
type WirePlayer = { name: string; x: number; y: number; score: number;
  lives: number; connected: boolean };
type WireShot = { x: number; y: number; owner: string; enemy: boolean };
// MapSchema implements the collection operations used below.
type WireState = { phase: string; targetPlayers: number;
  players: Map<string, WirePlayer>;
  enemies: Map<string, { x: number; y: number }>;
  shots: Map<string, WireShot> };
type SDKRoom = Room<unknown, WireState>;
const emptyGame = (): GameSnapshot => ({ phase: "waiting", winner: "",
  players: {}, bullets: [], invaders: [] });

// class session implements lobbysession interface. That means it has to all
// of fields an methods required by react
class Session implements LobbySession {
  readonly connection: Connection;
  private listeners = new Set<() => void>();
  // copy of state for phaser loop
  private game = emptyGame();
  // copy of state for react interface
  private lobby: LobbySnapshot = { connectionStatus: "connected", targetPlayers: 2, phase: "waiting",
    players: [], opponentStatus: "absent", opponentReconnectDeadline: null,
    matchResult: null };
  private status: LobbySnapshot["connectionStatus"] = "connected";
  private leaving: Promise<void> | null = null;

  constructor(private room: SDKRoom) {
    this.connection = {
      sessionId: room.sessionId,
      getSnapshot: () => this.game,
      sendInput: i => {
        if (this.status === "connected" && !this.leaving)
          room.send("input", { left: i.left, right: i.right, shoot: i.fire });
      },
      // Renderer cleanup must not leave the shared session.
      close: () => this.connection.sendInput({ left: false, right: false, fire: false }),
    };
    room.onStateChange(this.refresh);
    room.onDrop(this.dropped);
    room.onReconnect(this.reconnected);
    room.onLeave(this.ended);
    this.refresh();
  }

  get roomCode() { return this.room.roomId; }
  get playerId() { return this.room.sessionId; }
  get reconnectionToken() { return this.room.reconnectionToken; }
  getSnapshot = () => this.lobby;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private dropped = () => { this.status = "connecting"; this.refresh(); };
  private reconnected = () => {
    this.status = "connected";
    this.refresh();
  };
  private ended = () => {
    this.status = "disconnected";
    this.refresh();
    this.detach();
  };
  private detach() {
    this.room.onStateChange.remove(this.refresh);
    this.room.onDrop.remove(this.dropped);
    this.room.onReconnect.remove(this.reconnected);
    this.room.onLeave.remove(this.ended);
  }
  leave(): Promise<void> {
    if (!this.leaving) {
      this.connection.close();
      this.leaving = this.room.leave().then(() => {
        this.detach(); this.listeners.clear();
      });
    }
    return this.leaving;
  }

  private refresh = () => {
    const s = this.room.state;
    const players = s?.players ? [...s.players.entries()] : [];
    const finished = ["won", "lost", "abandoned"].includes(s?.phase);
    const outcome: MatchResult["outcome"] = s?.phase === "won" ? "won" :
      s?.phase === "lost" ? "lost" : "abandoned";
    const scores = players.map(([id, p]) => ({ playerId: id, name: p.name, score: p.score }));
    const sorted = [...scores].sort((a, b) => b.score - a.score);
    const winnerId = finished && outcome !== "abandoned" && sorted.length >= 2 &&
      sorted[0].score > sorted[1].score ? sorted[0].playerId : null;
    const teammates = players.filter(([id]) => id !== this.playerId);
    const disconnected = teammates.some(([, p]) => !p.connected);
    this.game = {
      phase: finished ? "finished" : s?.phase === "playing" ? "playing" : "waiting",
      winner: winnerId ?? "",
      players: Object.fromEntries(players.map(([id, p]) => [id, {
        x: p.x, y: p.y, score: p.score, lives: p.lives, connected: p.connected,
      }])),
      bullets: s?.shots ? [...s.shots.entries()].map(([id, b]) => ({
        id, x: b.x, y: b.y, owner: b.owner, enemy: b.enemy,
      })) : [],
      invaders: s?.enemies ? [...s.enemies.entries()].map(([id, e]) => ({
        id, x: e.x, y: e.y,
      })) : [],
    };
    this.lobby = {
      connectionStatus: this.status,
      targetPlayers: s?.targetPlayers === 3 ? 3 : 2,
      phase: finished ? "finished" : s?.phase === "playing" ? "ready" : "waiting",
      players: players.map(([id, p]) => ({ id, name: p.name, connected: p.connected, lives: p.lives })),
      opponentStatus: !teammates.length ? "absent" : disconnected ?
        s?.phase === "abandoned" ? "expired" : "disconnected" : "connected",
      // MVP has no synchronized deadline; show a pause without a countdown.
      opponentReconnectDeadline: null,
      matchResult: finished ? { outcome, winnerId, scores } : null,
    };
    this.listeners.forEach(listener => listener());
  };
}

const client = () => new Client(`${window.location.origin}/colyseus`);
async function open(action: () => Promise<SDKRoom>): Promise<LobbySession> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const pending = action().then(room => {
    if (expired) {
      void room.leave().catch(() => undefined);
      throw new Error("Connection timed out");
    }
    return new Session(room);
  });
  try {
    return await Promise.race([pending, new Promise<never>((_, reject) => {
      timeout = setTimeout(() => { expired = true; reject(new Error("Connection timed out")); }, 12000);
    })]);
  } finally { clearTimeout(timeout); }
}
export const colyseusLobbyClient: LobbyClient = {
  createRoom: (name, players) => open(() => client().create<WireState>("invaders", { players, name })),
  joinRoom: (name, code) => open(() => client().joinById<WireState>(code.trim(), { name })),
  reconnect: async token => {
    try { return await open(() => client().reconnect<WireState>(token)); }
    catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      // MATCHMAKE_INVALID_ROOM_ID / MATCHMAKE_EXPIRED in installed Colyseus.
      throw new LobbyReconnectError(error instanceof Error ? error.message : "Reconnect failed",
        code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID || code === ErrorCode.MATCHMAKE_EXPIRED ? "expired" : "failed");
    }
  },
};
