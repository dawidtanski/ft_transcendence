import Phaser from "phaser";
import type { Connection, GameSnapshot } from "../net/types";

export default class MultiplayerScene extends Phaser.Scene {
  private conn!: Connection;
  private shapes = new Map<string, Phaser.GameObjects.Image>();
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private lastInput = "";
  private nextInputAt = 0;

    private stopInput = () => {
    this.input.keyboard?.resetKeys();
    this.lastInput = "";
    this.nextInputAt = 0;
    this.conn.sendInput({ left: false, right: false, fire: false });
  };
  private visibilityChanged = () => { if (document.hidden) this.stopInput(); };
  private editing = () => {
    const el = document.activeElement;
    return el instanceof HTMLElement && (el.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
  };
  private focusChanged = () => {
    this.stopInput();
    if (this.editing()) this.input.keyboard?.disableGlobalCapture();
    else this.input.keyboard?.enableGlobalCapture();
  };



  constructor() { super("multiplayer"); }

  preload() {
      this.load.setPath("/assets");
      this.load.image("sky", "sky.png");
      this.load.spritesheet("invader", "invader.png", { frameWidth: 48, frameHeight: 44 } );
      this.load.image("bomb", "bomb.png");
      this.load.spritesheet("player", "player.png", { frameWidth: 48, frameHeight: 44 });
      this.load.image("bullet", "bullet.png");
      this.load.spritesheet("player2", "player2.png", { frameWidth: 48, frameHeight: 44 });
  }

  create() {
    this.conn = this.registry.get("connection") as Connection;
    this.cursors = this.input.keyboard!.createCursorKeys();
	window.addEventListener("blur", this.stopInput);
    document.addEventListener("visibilitychange", this.visibilityChanged);
    window.addEventListener("focusin", this.focusChanged);
    window.addEventListener("focusout", this.focusChanged);
    this.events.once("shutdown", () => {
      this.stopInput();
      window.removeEventListener("blur", this.stopInput);
      document.removeEventListener("visibilitychange", this.visibilityChanged);
      window.removeEventListener("focusin", this.focusChanged);
      window.removeEventListener("focusout", this.focusChanged);
    });


    this.add.image(400, 300, "sky");

    this.anims.create({
            key: "left",
            frames: [{ key: "player", frame: 0 }],
            frameRate: 10,
        });
        this.anims.create({
            key: "right",
            frames: [{ key: "player", frame: 2 }],
            frameRate: 10,
        });
        this.anims.create({
            key: "turn",
            frames: [{ key: "player", frame: 1 }],
            frameRate: 20,
        });
  }

  update() {
    this.sendInput();
    this.render(this.conn.getSnapshot());
  }

  private sendInput() {
	// block control during pause
	const snapshot = this.conn.getSnapshot();
    const me = snapshot.players[this.conn.sessionId];
    if (document.hidden || !document.hasFocus() || this.editing() ||
        snapshot.phase !== "playing" || !me || me.lives <= 0 ||
        Object.values(snapshot.players).some(p => !p.connected)) {
      this.stopInput();
      return;
    }

    const input = {
      left: this.cursors.left.isDown,
      right: this.cursors.right.isDown,
      fire: this.cursors.space.isDown,
    };
    const key = JSON.stringify(input);
    if (key === this.lastInput && this.time.now < this.nextInputAt) return;
    this.nextInputAt = this.time.now + 50;
    this.lastInput = key;
    this.conn.sendInput(input);
  }

  private render(s: GameSnapshot) {
    const seen = new Set<string>();
    const draw = (id: string, texture: string, x: number, y: number, w: number, h: number, tint?: number) => {
    seen.add(id);
    let img = this.shapes.get(id);
    if (!img) {
      img = this.add.sprite(x, y, texture);
      if (tint !== undefined) img.setTint(tint);
      this.shapes.set(id, img);
    }
    img.x = Phaser.Math.Linear(img.x, x, 0.3);
    img.y = Phaser.Math.Linear(img.y, y, 0.3);
    return img;
  };

    for (const [id, p] of Object.entries(s.players)) {
    if (p.lives <= 0) continue;
    const isMe = id === this.conn.sessionId;
	const tint = [0xffffff, 0x66ccff, 0xffbb66][Object.keys(s.players).indexOf(id)] ?? 0xffffff;
    if (isMe)
    {
        draw(`p:${id}`, "player", p.x, p.y ?? 550, 30, 16, tint);
    }
    else
    {
        draw(`p:${id}`, "player2", p.x, p.y ?? 550, 30, 16, tint);
    }

    
  }
	s.bullets.forEach((b) => draw(`b:${b.id}`, "bullet", b.x, b.y, 4, 12,
		b.enemy ? 0xff6666 : 0xffffff));
	s.invaders.forEach((i) => draw(`i:${i.id}`, "invader", i.x, i.y, 24, 16));

    for (const [id, r] of this.shapes) {      // remove what the snapshot no longer has
      if (!seen.has(id)) { r.destroy(); this.shapes.delete(id); }
    }
  }
}