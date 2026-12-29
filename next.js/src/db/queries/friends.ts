import "server-only";

import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
	friendshipsTable,
	userBlocksTable,
	usersTable,
	userPresenceTable,
} from "@/db/schema";
import { alias } from "drizzle-orm/pg-core";
import { isOnlineSql } from "@/db/queries/presence";
import { AuthHttpError } from "@/lib/auth/http";

export async function sendFriendRequest(
	currentUserId: number,
	otherUserId: number,
) {
	const invalidIds = [currentUserId, otherUserId].some(
		(id) => !Number.isSafeInteger(id) ||
			id <= 0 ||
			id > 2_147_483_647,
	);

	if (invalidIds)
	{
		throw new AuthHttpError(400, "Invalid user ID.");
	}

	if (currentUserId === otherUserId)
	{
		throw new AuthHttpError(400, "You cannot add yourself.");
	}

	const firstUserId = Math.min(currentUserId, otherUserId);
	const secondUserId = Math.max(currentUserId, otherUserId);

	return db.transaction(async (tx) => {
		// All friendship and block changes for this pair must use this lock
		await tx.execute(
			sql`SELECT pg_advisory_xact_lock(
				${firstUserId},
				${secondUserId}
			)`,
		);

		const [recipient] = await tx
			.select({ id: usersTable.id })
			.from(usersTable)
			.where(eq(usersTable.id, otherUserId))
			.limit(1);

		if (!recipient)
		{
			throw new AuthHttpError(404, "User not found.");
		}

		// A block in either direction prevents a new friend request
		const [block] = await tx
			.select({ blockerId: userBlocksTable.blockerId })
			.from(userBlocksTable)
			.where(
				or(
					and(
						eq(userBlocksTable.blockerId, currentUserId),
						eq(userBlocksTable.blockedId, otherUserId),
					),
					and(
						eq(userBlocksTable.blockerId, otherUserId),
						eq(userBlocksTable.blockedId, currentUserId),
					),
				),
			)
			.limit(1);

		if (block)
		{
			throw new AuthHttpError(
				403,
				"Friend requests are unavailable for this user.",
			);
		}

		const [created] = await tx
			.insert(friendshipsTable)
			.values({
				firstUserId,
				secondUserId,
				requestedBy: currentUserId,
				status: "pending",
			})
			.onConflictDoNothing({
				target: [
					friendshipsTable.firstUserId,
					friendshipsTable.secondUserId,
				],
			})
			.returning({
				id: friendshipsTable.id,
				requestedBy: friendshipsTable.requestedBy,
				status: friendshipsTable.status,
				createdAt: friendshipsTable.createdAt,
				acceptedAt: friendshipsTable.acceptedAt,
			});

		if (created)
		{
			return created;
		}

		// A conflict means this pair already has a relationship
		const [existing] = await tx
			.select({
				id: friendshipsTable.id,
				requestedBy: friendshipsTable.requestedBy,
				status: friendshipsTable.status,
				createdAt: friendshipsTable.createdAt,
				acceptedAt: friendshipsTable.acceptedAt,
			})
			.from(friendshipsTable)
			.where(
				and(
					eq(friendshipsTable.firstUserId, firstUserId),
					eq(friendshipsTable.secondUserId, secondUserId),
				),
			)
			.limit(1);

		if (!existing)
		{
			throw new Error("Could not find the friendship.");
		}

		if (existing.status === "accepted")
		{
			throw new AuthHttpError(409, "You are already friends.");
		}

		if (existing.requestedBy !== currentUserId)
		{
			throw new AuthHttpError(
				409,
				"This user has already sent you a request.",
			);
		}

		// Repeating your own pending request returns the existing record
		return existing;
	});
}

export async function getFriendLists(currentUserId: number) {
	if (
		!Number.isSafeInteger(currentUserId) ||
		currentUserId <= 0 ||
		currentUserId > 2_147_483_647
	) {
		throw new AuthHttpError(400, "Invalid user ID.");
	}

	const otherUser = alias(usersTable, "friendship_user");

	const relationships = await db
		.select({
			id: friendshipsTable.id,
			requestedBy: friendshipsTable.requestedBy,
			status: friendshipsTable.status,
			createdAt: friendshipsTable.createdAt,
			acceptedAt: friendshipsTable.acceptedAt,
			otherUser: {
				id: otherUser.id,
				nickname: otherUser.nickname,
				avatarURL: otherUser.avatarURL,
				isOnline: isOnlineSql(userPresenceTable.lastSeenAt),
			},
		})
		.from(friendshipsTable)
		.innerJoin(
			otherUser,
			eq(otherUser.id, sql<number>`case
				when ${friendshipsTable.firstUserId} = ${currentUserId}
				then ${friendshipsTable.secondUserId}
				else ${friendshipsTable.firstUserId}
			end`),
		)
		.leftJoin(
			userPresenceTable,
			eq(userPresenceTable.userId, otherUser.id),
		)
		.where(
			or(
				eq(friendshipsTable.firstUserId, currentUserId),
				eq(friendshipsTable.secondUserId, currentUserId),
			),
		)
		.orderBy(
			desc(friendshipsTable.createdAt),
			desc(friendshipsTable.id),
		);

	// Split one database snapshot into lists for the current user
	return {
		friends: relationships.filter(
			(item) => item.status === "accepted",
		),
		incoming: relationships.filter(
			(item) => item.status === "pending" &&
				item.requestedBy !== currentUserId,
		),
		outgoing: relationships.filter(
			(item) => item.status === "pending" &&
				item.requestedBy === currentUserId,
		),
	};
}

export async function acceptFriendRequest(
	currentUserId: number,
	friendshipId: number,
) {
	const invalidIds = [currentUserId, friendshipId].some(
		(id) => !Number.isSafeInteger(id) ||
			id <= 0 ||
			id > 2_147_483_647,
	);

	if (invalidIds)
	{
		throw new AuthHttpError(400, "Invalid ID.");
	}

	return db.transaction(async (tx) => {
		const participantCondition = or(
			eq(friendshipsTable.firstUserId, currentUserId),
			eq(friendshipsTable.secondUserId, currentUserId),
		);

		// Find the pair only when the current user is a participant
		const [pair] = await tx
			.select({
				firstUserId: friendshipsTable.firstUserId,
				secondUserId: friendshipsTable.secondUserId,
			})
			.from(friendshipsTable)
			.where(
				and(
					eq(friendshipsTable.id, friendshipId),
					participantCondition,
				),
			)
			.limit(1);

		if (!pair)
		{
			throw new AuthHttpError(404, "Friend request not found.");
		}

		// Use the same pair lock as friend requests and future block changes
		await tx.execute(
			sql`SELECT pg_advisory_xact_lock(
				${pair.firstUserId},
				${pair.secondUserId}
			)`,
		);

		// Read again after the lock because the request may have been removed
		const [existing] = await tx
			.select({
				id: friendshipsTable.id,
				requestedBy: friendshipsTable.requestedBy,
				status: friendshipsTable.status,
				createdAt: friendshipsTable.createdAt,
				acceptedAt: friendshipsTable.acceptedAt,
			})
			.from(friendshipsTable)
			.where(
				and(
					eq(friendshipsTable.id, friendshipId),
					participantCondition,
				),
			)
			.limit(1)
			.for("update");

		if (!existing)
		{
			throw new AuthHttpError(404, "Friend request not found.");
		}

		// Only the recipient can accept the request
		if (existing.requestedBy === currentUserId)
		{
			throw new AuthHttpError(
				403,
				"You cannot accept your own request.",
			);
		}

		const [block] = await tx
			.select({ blockerId: userBlocksTable.blockerId })
			.from(userBlocksTable)
			.where(
				or(
					and(
						eq(userBlocksTable.blockerId, pair.firstUserId),
						eq(userBlocksTable.blockedId, pair.secondUserId),
					),
					and(
						eq(userBlocksTable.blockerId, pair.secondUserId),
						eq(userBlocksTable.blockedId, pair.firstUserId),
					),
				),
			)
			.limit(1);

		if (block)
		{
			throw new AuthHttpError(
				403,
				"Friend requests are unavailable for this user.",
			);
		}

		// Repeated acceptance returns the existing friendship
		if (existing.status === "accepted")
		{
			return existing;
		}

		const [accepted] = await tx
			.update(friendshipsTable)
			.set({
				status: "accepted",
				acceptedAt: sql`now()`,
			})
			.where(
				and(
					eq(friendshipsTable.id, friendshipId),
					eq(friendshipsTable.status, "pending"),
				),
			)
			.returning({
				id: friendshipsTable.id,
				requestedBy: friendshipsTable.requestedBy,
				status: friendshipsTable.status,
				createdAt: friendshipsTable.createdAt,
				acceptedAt: friendshipsTable.acceptedAt,
			});

		if (!accepted)
		{
			throw new AuthHttpError(
				409,
				"Friend request is no longer pending.",
			);
		}

		return accepted;
	});
}

export async function removeFriendship(
	currentUserId: number,
	friendshipId: number,
) {
	const invalidIds = [currentUserId, friendshipId].some(
		(id) => !Number.isSafeInteger(id) ||
			id <= 0 ||
			id > 2_147_483_647,
	);

	if (invalidIds)
	{
		throw new AuthHttpError(400, "Invalid ID.");
	}

	return db.transaction(async (tx) => {
		const participantCondition = or(
			eq(friendshipsTable.firstUserId, currentUserId),
			eq(friendshipsTable.secondUserId, currentUserId),
		);

		// Only participants can remove this request or friendship
		const [pair] = await tx
			.select({
				firstUserId: friendshipsTable.firstUserId,
				secondUserId: friendshipsTable.secondUserId,
			})
			.from(friendshipsTable)
			.where(
				and(
					eq(friendshipsTable.id, friendshipId),
					participantCondition,
				),
			)
			.limit(1);

		if (!pair)
		{
			throw new AuthHttpError(404, "Friendship not found.");
		}

		// Serialize changes with acceptance and other pair operations
		await tx.execute(
			sql`SELECT pg_advisory_xact_lock(
				${pair.firstUserId},
				${pair.secondUserId}
			)`,
		);

		// The guarded deletion also handles removal while waiting for the lock
		const [removed] = await tx
			.delete(friendshipsTable)
			.where(
				and(
					eq(friendshipsTable.id, friendshipId),
					participantCondition,
				),
			)
			.returning({
				id: friendshipsTable.id,
			});

		if (!removed)
		{
			throw new AuthHttpError(404, "Friendship not found.");
		}

		return removed;
	});
}
