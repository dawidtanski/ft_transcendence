import "server-only"

import { db } from "@/lib/db";
import { usersTable, userPresenceTable } from "../schema";
import { and, asc, desc, eq, ilike, ne, sql } from "drizzle-orm";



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
			isOnline: sql<boolean>`coalesce(
				${userPresenceTable.lastSeenAt}
					> now() - interval '45 seconds',
				false
			)`,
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
