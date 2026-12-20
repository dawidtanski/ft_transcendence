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

	onCreate(options: { players?: unknown}) {
		if (options.players !== 2 && options.players !== 3)
			throw new Error("Chooce 2 or 3 players");
		this.maxClients = options.players;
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

	onJoin(client: Client){
	// Client cannot join during match
		if (this.state.phase !== "waiting") throw new Error("Match in progress");
		const player = new PlayerState();
		const positions = this.state.targetPlayers === 2 ? [260,540] : [160, 400, 640];
		const occupied = new Set([...this.state.players.values()]);
		player.x = this.state.players.size === 0 ? 260 : 540;
		this.state.players.set(client.sessionId, player);
		this.controls.set(client.sessionId, {
			input: idle(), receivedAt: this.elapsed, nextShotAt: 0,
		});
		if (this.state.players.size === this.state.targetPlayers){

		}
	}



}