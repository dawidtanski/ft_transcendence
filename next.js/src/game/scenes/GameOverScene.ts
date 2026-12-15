import Phaser from 'phaser';

export default class GameOverScene extends Phaser.Scene {
  constructor() {
    super('game-over');
  }

  preload() {
    this.load.setPath('/assets');
    this.load.image('game-over', 'game-over.png');
    this.load.image("sky", "sky.png");
  }

  create() {
    this.add.image(400, 300, 'sky');

    this.add.text(400, 200, 'Game Over', { fontSize: '64px', color: '#fff' }).setOrigin(0.5);

    const score = (this.scene.settings.data as { score?: number } | undefined)?.score ?? 0;
    this.add.text(400, 300, `Score: ${score}`, { fontSize: '32px', color: '#fff' }).setOrigin(0.5);

    const restartButton = this.add.text(400, 400, 'Restart', { fontSize: '32px', color: '#fff', backgroundColor: '#000' })
      .setOrigin(0.5)
      .setPadding(10)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.start('game'));
  }


}
