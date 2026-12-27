export type PlayerSnap = { x: number; y?:number; score: number; lives: number; connected: boolean };
export type BulletSnap = { id: string; x: number; y: number; owner: string, enemy?: boolean };
export type InvaderSnap = { id: string; x: number; y: number };

export type GameSnapshot = {
  phase: "waiting" | "playing" | "finished";
  winner: string;
  players: Record<string, PlayerSnap>;   // key = session id
  bullets: BulletSnap[];
  invaders: InvaderSnap[];
};

export type InputMsg = { left: boolean; right: boolean; fire: boolean };

export interface Connection {
  sessionId: string;
  getSnapshot(): GameSnapshot;
  sendInput(input: InputMsg): void;
  close(): void;
}