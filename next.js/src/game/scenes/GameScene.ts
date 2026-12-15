import Phaser from "phaser";
import { INVADER_COLS, INVADER_STEP_DOWN } from "../config";
import { INVADER_ROWS } from "../config";
import { INVADER_SPACING_X } from "../config";
import { INVADER_SPACING_Y } from "../config";
import { INVADER_START_SPEED } from "../config";
import { INVADER_SPEEDUP } from "../config";
import Player from "../objects/Player";
import Bullet from "../objects/Bullet";
import Invader from "../objects/Invaders";

export default class GameScene extends Phaser.Scene {
    private player!: Player;
    private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
    private bullets!: Phaser.Physics.Arcade.Group;
    private nextShotAt = 0;
    private invaders!: Phaser.Physics.Arcade.Group;
    private invaderDir = 1;
    private invaderSpeed = INVADER_START_SPEED;
    private score = 0;
    private scoreText!: Phaser.GameObjects.Text;
    private lives = 3;
    private livesText!: Phaser.GameObjects.Text;
    private enemyBullets!: Phaser.Physics.Arcade.Group;
    private isGameOver = false;

  constructor() {
    super("game");
  }

    preload() {
        this.load.setPath("/assets");
        this.load.image("sky", "sky.png");
        this.load.spritesheet("invader", "invader.png", { frameWidth: 48, frameHeight: 44 } );
        this.load.image("bomb", "bomb.png");
        this.load.spritesheet("player", "player.png", { frameWidth: 48, frameHeight: 44 });
        this.load.image("bullet", "bullet.png");
    }

    create() {
        this.isGameOver = false;
        this.score = 0;
        this.lives = 3;
        this.nextShotAt = 0;

        this.add.image(400, 300, "sky");

        this.bullets = this.physics.add.group({
            classType: Bullet,
            maxSize: 20,
            runChildUpdate: true,
        });

        this.player = new Player(this, 400, 550);
        this.cursors = this.input.keyboard!.createCursorKeys();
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

        this.invaders = this.physics.add.group({ classType: Invader });
        this.invaderDir = 1;
        this.invaderSpeed = INVADER_START_SPEED;
        this.anims.create({
            key: "move",
            frames: this.anims.generateFrameNumbers("invader", { start: 0, end: 1 }),
            frameRate: 2,
            repeat: -1,
        });

        for (let row = 0; row < INVADER_ROWS; row++)
        {
            for (let col = 0; col < INVADER_COLS; col++)
            {
                const inv = new Invader(this, 40 + col * INVADER_SPACING_X, 60 + row * INVADER_SPACING_Y);
                this.invaders.add(inv, true);   // true = add to scene as well
                (inv.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
                inv.anims.play("move");
            }
        }
        this.physics.add.overlap(
        this.bullets,
        this.invaders,
        (bulletObj, invaderObj) => {
            const bullet = bulletObj as Bullet;
            const invader = invaderObj as Invader;

            bullet.disableBody(true, true);   // return the bullet to the pool
            invader.destroy();                // remove the invader from the game

            this.score += invader.points;
            this.scoreText.setText(`Score: ${this.score}`);
            this.invaderSpeed *= INVADER_SPEEDUP;
        }
        );

        this.scoreText = this.add.text(8, 8, "Score: 0", { fontSize: "16px", color: "#ffffff" });
        // this.livesText = this.add.text(8, 24, `Lives: ${this.lives}`, { fontSize: "16px", color: "#ffffff" });
        this.livesText = this.add.text(800 - 8, 8, "♥ ♥ ♥", { fontSize: "25px", color: "#ff4466" }).setOrigin(1, 0);

        this.enemyBullets = this.physics.add.group({
            classType: Bullet,
            maxSize: 10,
            runChildUpdate: true,
        });
        this.physics.add.overlap(this.player, this.enemyBullets, (_player, bulletObj) => {
            (bulletObj as Bullet).disableBody(true, true);
            this.loseLife();
        });
        this.scheduleInvaderShot();
    }

    update() { 
        if (this.cursors.left.isDown)
        {
            this.player.moveLeft();
        }
        else if (this.cursors.right.isDown)
        {
            this.player.moveRight();
        }
        else
        {
            this.player.anims.play("turn");
        }

        const time = this.time.now;
        if (this.cursors.space.isDown && time > this.nextShotAt) {
            this.nextShotAt = time + 400;   // ms between shots
            const bullet = this.bullets.get(this.player.x, this.player.y - 10) as Bullet | null;
            if (bullet) bullet.fire(this.player.x, this.player.y - 10, -400);
        }

        const alive = this.invaders.getChildren() as Invader[];
        if (alive.length === 0) return;     // wave cleared (handle later)

        // move all invaders
        alive.forEach((inv) => inv.setVelocityX(this.invaderDir * this.invaderSpeed));
        
        // did any invader reach a side edge?
        const left = Math.min(...alive.map((i) => i.x));
        const right = Math.max(...alive.map((i) => i.x));
        if ((this.invaderDir === 1 && right > 780) || (this.invaderDir === -1 && left < 20))
        {
            this.invaderDir *= -1;
            alive.forEach((inv) => { inv.y += INVADER_STEP_DOWN; });
        }

        // game over if they reach the player
        if (Math.max(...alive.map((i) => i.y)) > this.player.y - 20) {
        // TODO: switch to the game over scene
        }
    }

    private invaderShoot() {
        if (this.isGameOver) return;
        const alive = this.invaders.getChildren() as Invader[];
        if (alive.length === 0) return;

        const shooter = Phaser.Utils.Array.GetRandom(alive);
        const bullet = this.enemyBullets.get(shooter.x, shooter.y + 10) as Bullet | null;
        if (bullet) bullet.fire(shooter.x, shooter.y + 10, 200);   // positive = downward
    }
    private scheduleInvaderShot() {
        const delay = Phaser.Math.Between(600, 1800);   // ms, random each time
        this.time.delayedCall(delay, () => {
            this.invaderShoot();
            this.scheduleInvaderShot();                   // schedule the next one
        });
    }
    private loseLife() {
        this.lives--;
        if (this.lives <= 0) {
            this.isGameOver = true;
            this.scene.start("game-over", { score: this.score });
        } else {
            this.livesText.setText("♥ ".repeat(this.lives).trim());
        } 
    }

}