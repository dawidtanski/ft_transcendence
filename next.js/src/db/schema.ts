import { sql } from "drizzle-orm";
import { check,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	unique,
	uniqueIndex,
	varchar, } from "drizzle-orm/pg-core";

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
