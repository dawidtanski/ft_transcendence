import "server-only"

import { db } from "@/lib/db";
import { usersTable } from "../schema";
import { and, asc, desc, ilike, ne } from "drizzle-orm";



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
	if (nickname.length < 2 || nickname.length > 50) {
		return [];
	}
	// for reserching like strandart text
	const escapedNickname = nickname.replace(/[\\%_]/g, "\\$&");

	return db
		.select({
			id: usersTable.id,
			nickname: usersTable.nickname,
			avatarURL: usersTable.avatarURL,
		})
		.from(usersTable)
		.where(
			and(
				ne(usersTable.id, currentUserId),
				ilike(usersTable.nickname, `%${escapedNickname}%`),
			),
		)
		.orderBy(asc(usersTable.nickname))
		.limit(20);
}
