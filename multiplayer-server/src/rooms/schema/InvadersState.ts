import { schema, t, type SchemaType} from "@colyseus/schema";

export const PlayerState = schema({
	name: t.string().default(""),
	slot: t.number().default(0),
	x: t.number().default(400),
	y: t.number().default(550),
	lives:t.number().default(3),
	score: t.number().default(0),
	connected: t.boolean().default(true),
});

export const EnemyState = schema({
	x: t.number().default(0),
	y: t.number().default(0),
});

export const ShotState = schema({
	x: t.number().default(0),
	y: t.number().default(0),
	owner: t.string().default(""),
	enemy: t.boolean().default(false),
});

export const InvadersState = schema({
	phase: t.string().default("waiting"),
	targetPlayers: t.number().default(2),
	players: t.map(PlayerState),
	enemies: t.map(EnemyState),
	shots: t.map(ShotState),
})

export type InvadersState = SchemaType<typeof InvadersState>;