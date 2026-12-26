import "server-only"

import { db } from "@/lib/db";
import { isOnlineSql } from "@/db/queries/presence";
import { usersTable, userPresenceTable } from "../schema";
import { and, asc, desc, eq, ilike, ne } from "drizzle-orm";



export async function getBestUsers() {
	return db.select({
		id: usersTable.id,
		nickname: usersTable.nickname,
		points: usersTable.points,
	})
		.from(usersTable)
		.orderBy(desc(usersTable.points), asc(usersTable.id))
		.limit(5);
}


export async function getPublicUserProfile(userId: number) {
	if (
		!Number.isSafeInteger(userId) ||
		userId <= 0 ||
		userId > 2_147_483_647
	) {
		return null;
	}

	const [user] = await db
		.select({
			id: usersTable.id,
			nickname: usersTable.nickname,
			avatarURL: usersTable.avatarURL,
			points: usersTable.points,
			isOnline: isOnlineSql(userPresenceTable.lastSeenAt),
		})
		.from(usersTable)
		.leftJoin(
			userPresenceTable,
			eq(userPresenceTable.userId, usersTable.id),
		)
		.where(eq(usersTable.id, userId))
		.limit(1);

	return user ?? null;
}

export async function searchUsers(
	query: string,
	currentUserId: number,
) {
	const nickname = query.trim();

	if (nickname.length < 2 || nickname.length > 50)
	{
		return [];
	}

	const escapedNickname = nickname.replace(/[\\%_]/g, "\\$&");

	return db
		.select({
			id: usersTable.id,
			nickname: usersTable.nickname,
			avatarURL: usersTable.avatarURL,
			isOnline: isOnlineSql(userPresenceTable.lastSeenAt),
		})
		.from(usersTable)
		.leftJoin(
			userPresenceTable,
			eq(userPresenceTable.userId, usersTable.id),
		)
		.where(
			and(
				ne(usersTable.id, currentUserId),
				ilike(usersTable.nickname, `%${escapedNickname}%`),
			),
		)
		.orderBy(asc(usersTable.nickname))
		.limit(20);
}
