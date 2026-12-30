import { Room, type Client } from "colyseus";
import { InvadersState, PlayerState, EnemyState, ShotState} from "./schema/InvadersState.js";

// Handling player's keypresses
type Input = {
	left: boolean;
	right: boolean;
	shoot: boolean};


type Controls = {
	input: Input;
	receivedAt: number;
	nextShotAt: number;
}

// Helper function that returns object with no action (all key released)
const idle = (): Input => ({ left: false, right: false, shoot: false });
// Function that calculate collision
const hit = (a: { x: number; y: number }, b: { x: number; y: number}) =>
	Math.abs(a.x - b.x) < 28 && Math.abs(a.y - b.y) < 28;

export class InvadersRoom extends Room<{ state: InvadersState }>{
	maxClients = 3;
	// State monitoring object. Since then every change in this.state is automatically sending to player's browsers
	state = new InvadersState();
	// Map to link player with pressed keys
	private controls = new Map<string, Controls>();
	// Room's timer
	private elapsed = 0;
	// Bullet's counter. Every counter has it's own unique ID
	private shotId = 0;
	// Direction of alien's move
	private direction = 1;
	private speed = 30;
	private nextEnemyShotAt = 1000;

	private clearInputs() {
		this.controls.forEach(control => {
			control.input = idle();
			control.receivedAt = -Infinity;
		});
	}

	private finishMatch(phase: "won" | "lost" | "abandoned") {
		if (this.state.phase !== "playing") return;
		this.state.phase = phase;
		this.clearInputs();
		this.state.shots.clear();
	}


	onCreate(options: { players?: unknown}) {
		if (options.players !== 2 && options.players !== 3)
			throw new Error("Choose 2 or 3 players");
		this.maxClients = options.players;
		this.state.targetPlayers = options.players;
		// Sets hot often server sens changes in this.state to player's browsers
		// 1000 ms/ 50ms = 20/s
		this.setPatchRate(50);
		// server getting messages from browser
		this.onMessage("input", (client, value: unknown) => {
			if (!value || typeof value !== "object") return;
			// Record is a Typescript's label to object. Since we used it, we can acces 
			//  object's field's by type v.left, v.right
			const v = value as Record<string, unknown>;
			if ([v.left, v.right, v.shoot].some(x => typeof x !== "boolean"))
				return;
			const control = this.controls.get(client.sessionId);
			// If there's no player or he left
			if (!control)
				return;
			control.input = {
				left: v.left as boolean, right: v.right as boolean, shoot: v.shoot as boolean,
			};
			control.receivedAt = this.elapsed;
		});
		// Runs the game physics loop 60 times per second (every ~16.67ms).
		// Caps deltaMs at 100ms to prevent huge position jumps ("tunneling") if the server lags.
		this.setSimulationInterval(deltaMs => this.tick(Math.min(deltaMs, 100)), 1000 / 60);
	}

	onJoin(client: Client, options: { name?: unknown }){
	// Client cannot join during match
		if (this.state.phase !== "waiting") throw new Error("Match in progress");
		const name = typeof options.name === "string" ? options.name.trim() : "";
		if (!name || name.length > 24)
			throw new Error("Name must have 1-24 characters");
		const player = new PlayerState();
		const positions = this.state.targetPlayers === 2 ? [260,540] : [160, 400, 640];
		const occupied = new Set([...this.state.players.values()].map(p => p.slot));
		const slot = positions.findIndex((_, index) => !occupied.has(index));
		if (slot < 0) throw new Error("Room full");
		player.name = name;
		player.slot = slot;
		player.x = positions[slot];
		this.state.players.set(client.sessionId, player);
		this.controls.set(client.sessionId, {
			input: idle(), receivedAt: this.elapsed, nextShotAt: 0,
		});
		if (this.state.players.size === this.state.targetPlayers){
			// colyseus method - close the room. No more players here
			this.lock();
			for (let row = 0; row < 5; row++) {
				for (let col = 0; col < 8; col++) {
					const enemy = new EnemyState();
					enemy.x = 40 + col * 72;
					enemy.y = 60 + row * 60;
					this.state.enemies.set(`${row}-${col}`, enemy);
				}
			}
			this.state.phase = "playing";
		}
	}

	// Function fired when connection is lost
	async onDrop(client: Client){
		const player = this.state.players.get(client.sessionId);
		if (player) player.connected = false;
		this.clearInputs();
		try{
			await this.allowReconnection(client, 15);
		}catch{
			// onleave is responsible for quit finalization
		}
	}

	// bulit-in colyseus hook
	onReconnect(client: Client){
		const player = this.state.players.get(client.sessionId);
		if (player) player.connected = true;
		this.clearInputs();
	}

	onLeave(client: Client){
		this.controls.delete(client.sessionId);
		if (this.state.phase === "waiting") {
			this.state.players.delete(client.sessionId);
			return;
		}
		const player = this.state.players.get(client.sessionId);
		if (player) player.connected = false;
		this.finishMatch("abandoned");

	}

	// function to create shot
	private spawnShot(x: number, y:number, owner: string, enemy: boolean){
		if (this.state.shots.size >= 128) return;
		const shot = new ShotState();
		shot.x = x;
		shot.y = y;
		shot.owner = owner;
		shot.enemy = enemy;
		this.state.shots.set(String(++this.shotId), shot);
	}

	// Game simulation loop. deltaMs- time past since previous tick call
	private tick(deltaMs: number){
		
		if (this.state.phase !== "playing") return;
		// If there's connection lost loss. Match is stopped
		if ([...this.state.players.values()].some(p => !p.connected)) return;
		this.elapsed += deltaMs;
		const dt = deltaMs / 1000;

		this.state.players.forEach((player, id) => {
			const control = this.controls.get(id)!;
			//LAG / window minimalizing protection
			const input = this.elapsed - control.receivedAt > 250 ? idle () : control.input;
			if (player.lives <= 0) return;

			// checking if pressed keys  tells to move right or left
			const axis = Number(input.right) - Number(input.left);
			// counting player move and moving
			player.x = Math.max(36, Math.min(764, player.x + axis * 240 * dt));

			if (input.shoot && this.elapsed >= control.nextShotAt){
				control.nextShotAt = this.elapsed + 400;
				this.spawnShot(player.x, player.y - 30, id, false);
			}
		});
		
		// Enemies formation move
		const enemies = [...this.state.enemies.values()];
		// check for board overrun
		const edge = enemies.some(e =>
			e.x + this.direction * this.speed * dt < 24 ||
			e.x + this.direction * this.speed * dt > 776
		);
		// Enemies vertical movement
		if (edge){
			this.direction *= -1;
			enemies.forEach(e => {
				e.y += 16;
			});
		}
		// Enemies horizontal movement
		enemies.forEach(e => { e.x += this.direction * this.speed * dt;});

		// Check if passed the time since last alien shot and if there are any aliens
		if (this.elapsed >= this.nextEnemyShotAt && enemies.length){
			// determines the time until the enemy's next shot
			this.nextEnemyShotAt = this.elapsed + 600 + Math.random() * 1200;
			// Random select an enemy
			const enemy = enemies[Math.floor(Math.random() * enemies.length)];
			// create a shot
			this.spawnShot(enemy.x, enemy.y + 25, "", true);
			}

			for (const [id, shot] of this.state.shots){
				shot.y += (shot.enemy ? 200 : -400) * dt;
				if (shot.y < -10 || shot.y > 650){
					this.state.shots.delete(id);
					continue;
				}
				if (shot.enemy){
					for (const player of this.state.players.values()){
						if (player.lives > 0 && hit(shot, player)){
							player.lives--;
							this.state.shots.delete(id);
							break;
						}
					}
				}else {
					for (const [enemyId, enemy] of this.state.enemies){
						if (hit(shot, enemy)){
							this.state.enemies.delete(enemyId);
							this.state.shots.delete(id);
							const owner = this.state.players.get(shot.owner);
							if (owner) owner.score += 10;
							this.speed = Math.min(180, this.speed * 1.04);
							break;
						}
					}
				}
			}
			if (this.state.enemies.size === 0)
				this.finishMatch("won");
			else if ([...this.state.enemies.values()].some(e => e.y >= 510) ||
				[...this.state.players.values()].every(p => p.lives <= 0))
					this.finishMatch("lost");

		
	}



}
