import type { Connection, GameSnapshot, InputMsg } from "./types";
import { GAME_WIDTH, GAME_HEIGHT, PLAYER_SPEED, INVADER_COLS, INVADER_SPACING_X, INVADER_ROWS, INVADER_SPACING_Y } from "../config";

export class FakeConnection implements Connection {
  sessionId = "me";
  private input: InputMsg = { left: false, right: false, fire: false };
  private snap: GameSnapshot = {
    phase: "playing",
    winner: "",
    players: {
      me:  { x: 120, score: 0, lives: 3, connected: true },
      bot: { x: 240, score: 0, lives: 3, connected: true },
    },
    bullets: [],
    invaders: [],
  };
  private timer: number;
  private nextId = 0;
  private dir = 1;
  private lastStep = 0;
  private lastShot = 0;

  constructor(updatesPerSecond = 20)
  {          // lower it to fake a bad connection
    const gridWidth = (INVADER_COLS - 1) * INVADER_SPACING_X;
    const startX = (GAME_WIDTH - gridWidth) / 2;

    for (let r = 0; r < INVADER_ROWS; r++)
      for (let c = 0; c < INVADER_COLS; c++)
        this.snap.invaders.push({
          id: `i${r}-${c}`,
          x: startX + c * INVADER_SPACING_X,
          y: 60 + r * INVADER_SPACING_Y,
        });
    this.timer = window.setInterval(() => this.tick(), 1000 / updatesPerSecond);
  }

  getSnapshot() { return this.snap; }
  sendInput(i: InputMsg) { this.input = i; }
  close() { clearInterval(this.timer); }

  // helpers you can call from the browser console to test situations
  setPhase(p: GameSnapshot["phase"], winner = "") { this.snap.phase = p; this.snap.winner = winner; }
  setBotConnected(v: boolean) { this.snap.players.bot.connected = v; }
  killInvader() { this.snap.invaders.pop(); }

  private tick() {
    const now = Date.now();
    const me = this.snap.players.me;
    me.x += (Number(this.input.right) - Number(this.input.left)) * PLAYER_SPEED * 2.5;

    this.snap.players.bot.x = 180 + Math.sin(now / 800) * 100;   // the "opponent" drifts around

    if (this.input.fire && now - this.lastShot > 400) {
      this.lastShot = now;
      this.snap.bullets.push({ id: `b${this.nextId++}`, x: me.x, y: GAME_HEIGHT - 50, owner: "me" });
    }
    this.snap.bullets.forEach((b) => (b.y -= 12));
    this.snap.bullets = this.snap.bullets.filter((b) => b.y > -10);

    if (now - this.lastStep > 600) {                              // choppy invader step
      this.lastStep = now;
      const xs = this.snap.invaders.map((i) => i.x);
      const edge = (this.dir === 1 && Math.max(...xs) > GAME_WIDTH - 30) || (this.dir === -1 && Math.min(...xs) < 30);
      if (edge) { this.dir *= -1; this.snap.invaders.forEach((i) => (i.y += 16)); }
      else this.snap.invaders.forEach((i) => (i.x += this.dir * 8));
    }
  }
}