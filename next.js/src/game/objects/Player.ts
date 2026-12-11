import Phaser from "phaser";
import { PLAYER_SPEED } from "../config";

export default class Player extends Phaser.Physics.Arcade.Sprite {
  lives = 3;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, "player", 0);
    scene.add.existing(this).setScale(1.5);
    scene.physics.add.existing(this);
  }

  moveLeft()
  {
    this.x = Math.max(15, this.x - PLAYER_SPEED);
    this.anims.play("left", true);
  }
  moveRight()
  {
    this.x = Math.min(785, this.x + PLAYER_SPEED);
    this.anims.play("right", true);
  }
}