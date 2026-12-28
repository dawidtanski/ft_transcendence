import { sql } from "drizzle-orm";
import { check,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	varchar,
	primaryKey, } from "drizzle-orm/pg-core";

export const usersTable = pgTable(
	"users",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		nickname: varchar({ length: 50 }).notNull().unique(),
		name: varchar({ length: 50 }),
		surName: varchar("surName", { length: 50 }),
		email: varchar({ length: 255 }).notNull().unique(),
		age: integer(),
		avatarURL: varchar("avatar_url")
			.notNull()
			.default("https://api.dicebear.com/10.x/lorelei/svg?seed=default"),
		password_hash: varchar({ length: 255 }),
		points: integer().notNull().default(0),
	},
	(table) => [
		uniqueIndex("users_email_normalized_unique").on(
			sql`lower(btrim(${table.email}))`,
		),
		check("email_check", sql`${table.email} LIKE '%@%'`),
		check("age_check", sql`${table.age} >= 12 AND ${table.age} <= 150`),
	],
);

export const chatsTable = pgTable("chats",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		firstUserId: integer("first_user_id").notNull().references(() => usersTable.id),
		secondUserId: integer("second_user_id").notNull().references(() => usersTable.id),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		unique("chats_users_unique").on(
			table.firstUserId,
			table.secondUserId,
		),
		check(
			"chats_users_order",
			sql`${table.firstUserId} < ${table.secondUserId}`,
		),
	],
);

export const messagesTable = pgTable(
	"messages",
	{
		id: integer().primaryKey().generatedAlwaysAsIdentity(),
		chatId: integer("chat_id").notNull().references(() => chatsTable.id),
		senderId: integer("sender_id").notNull().references(() => usersTable.id),
		body: text().notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index("messages_chat_history_idx").on(
			table.chatId,
			table.createdAt,
			table.id,
		),

		check(
			"messages_body_not_empty",
			sql`length(btrim(${table.body})) > 0`,
		),
	],
);

export const oauthAccountsTable = pgTable("oauth_accounts",{
	user_id: integer().notNull().references(()=>usersTable.id, { onDelete: "cascade" }),
	provider: varchar({ length: 255 }).notNull(),
	provider_sub: varchar({ length: 255 }).notNull(),
},
(table) => [
	unique().on(table.provider, table.provider_sub),
]);

// Both password and OAuth logins must use this same session table.
// Only the SHA-256 digest of the random browser token is stored here.
export const loginSessionsTable = pgTable("login_sessions", {
	tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
	userId: integer("user_id").notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	idleExpiresAt: timestamp("idle_expires_at", { withTimezone: true }).notNull(),
}, (table) => [
	index("login_sessions_user_idx").on(table.userId),
	index("login_sessions_expiry_idx").on(table.expiresAt),
	index("login_sessions_idle_expiry_idx").on(table.idleExpiresAt),
]);

export const oauthLoginAttemptsTable = pgTable("oauth_login_attempts",{

	token_hash: varchar({ length: 255 }).primaryKey(),
	state: text().notNull(),
	nonce: text().notNull(),
	code_verifier: text().notNull(),
	expires_at: timestamp({ withTimezone: true, mode: "date" }).notNull(),
	}
)

// A shared database counter, not a process-local Map. This also works when
// requests reach different Next.js processes using the same database.
export const loginRateLimitsTable = pgTable("login_rate_limits", {
	keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
	attempts: integer("attempts").notNull(),
	resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
}, (table) => [
	index("login_rate_limits_reset_idx").on(table.resetAt),
]);

// for heartbeat
export const userPresenceTable = pgTable("user_presence", {
	userId: integer("user_id")
		.primaryKey()
		.references(() => usersTable.id, { onDelete: "cascade" }),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

// One row represents a pending request or an accepted friendship
export const friendshipsTable = pgTable("friendships", {
	id: integer().primaryKey().generatedAlwaysAsIdentity(),

	// Store the smaller ID first so reverse requests use the same pair
	// Account deletion also removes related requests and friendships
	firstUserId: integer("first_user_id")
		.notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),

	secondUserId: integer("second_user_id")
		.notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),

	// Pair ordering does not identify who sent the request
	requestedBy: integer("requested_by")
		.notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),

	status: varchar("status", { length: 10 })
		.notNull()
		.default("pending"),

	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),

	// Filled by the server when the recipient accepts the request
	acceptedAt: timestamp("accepted_at", { withTimezone: true }),
}, (table) => [
	// Prevent duplicate relationships between the same two users
	unique("friendships_users_unique").on(
		table.firstUserId,
		table.secondUserId,
	),

	// Enforce pair ordering and prevent requests to yourself
	check(
		"friendships_users_order",
		sql`${table.firstUserId} < ${table.secondUserId}`,
	),

	// The sender must be one of the relationship participants
	check(
		"friendships_requester_is_participant",
		sql`${table.requestedBy} IN (
			${table.firstUserId},
			${table.secondUserId}
		)`,
	),

	check(
		"friendships_status_check",
		sql`${table.status} IN ('pending', 'accepted')`,
	),

	// Pending requests have no acceptance date
	// Accepted friendships must have an acceptance date
	check(
		"friendships_accepted_at_check",
		sql`(
			${table.status} = 'pending'
			AND ${table.acceptedAt} IS NULL
		) OR (
			${table.status} = 'accepted'
			AND ${table.acceptedAt} IS NOT NULL
		)`,
	),

	// The unique pair index already supports lookups by the first user
	index("friendships_second_user_idx").on(table.secondUserId),
]);

// Each user controls their own direction of a block
export const userBlocksTable = pgTable("user_blocks", {
	blockerId: integer("blocker_id")
		.notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),

	blockedId: integer("blocked_id")
		.notNull()
		.references(() => usersTable.id, { onDelete: "cascade" }),

	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
}, (table) => [
	// Prevent duplicate blocks in the same direction
	primaryKey({
		name: "user_blocks_pk",
		columns: [table.blockerId, table.blockedId],
	}),

	check(
		"user_blocks_not_self",
		sql`${table.blockerId} <> ${table.blockedId}`,
	),

	// Support lookups and cascading account deletion by the blocked user
	index("user_blocks_blocked_user_idx").on(table.blockedId),
]);
