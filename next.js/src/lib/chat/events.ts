import "server-only";

import type { Notification, PoolClient } from "pg";
import { CHAT_EVENTS_CHANNEL } from "@/config/chat";
import { getMessageForEvent } from "@/db/queries/messages";
import { pool } from "@/lib/db";

type SavedMessage = NonNullable<Awaited<ReturnType<typeof getMessageForEvent>>>;

type Subscription = {
	chatId: number;
	onMessage: (message: SavedMessage) => Promise<void>;
	onDisconnect: () => void;
};

class ChatEventHub {
	private client: PoolClient | null = null;
	private connecting: Promise<void> | null = null;
	private subscriptions = new Map<number, Set<Subscription>>();

	async subscribe(subscription: Subscription) {
		await this.connect();

		if (!this.client)
		{
			throw new Error("Chat notifications are unavailable.");
		}

		let subscribers = this.subscriptions.get(subscription.chatId);

		if (!subscribers)
		{
			subscribers = new Set();
			this.subscriptions.set(subscription.chatId, subscribers);
		}

		subscribers.add(subscription);

		return () => {
			subscribers.delete(subscription);

			if (subscribers.size === 0 && this.subscriptions.get(subscription.chatId) === subscribers)
			{
				this.subscriptions.delete(subscription.chatId);
			}
		};
	}

	private async connect() {
		if (this.connecting)
		{
			return this.connecting;
		}

		if (this.client)
		{
			return;
		}

		this.connecting = this.listen().finally(() => {
			this.connecting = null;
		});

		return this.connecting;
	}

	private async listen() {
		// One LISTEN connection is shared by all browser streams in this process.
		const client = await pool.connect();
		this.client = client;

		const disconnect = () => {
			if (this.client !== client)
			{
				return;
			}

			this.client = null;
			client.release(true);

			for (const subscribers of Array.from(this.subscriptions.values()))
			{
				for (const subscription of Array.from(subscribers))
				{
					subscription.onDisconnect();
				}
			}

			this.subscriptions.clear();
		};

		client.on("error", disconnect);
		client.on("end", disconnect);
		client.on("notification", (notification: Notification) => {
			if (this.client === client)
			{
				void this.deliver(notification);
			}
		});

		try {
			await client.query(`LISTEN ${CHAT_EVENTS_CHANNEL}`);
		} catch (error) {
			disconnect();
			throw error;
		}
	}

	private async deliver(notification: Notification) {
		if (notification.channel !== CHAT_EVENTS_CHANNEL || !notification.payload)
		{
			return;
		}

		let event: { chatId: number; messageId: number };

		try {
			event = JSON.parse(notification.payload);

			if (
				!event ||
				!Number.isSafeInteger(event.chatId) || event.chatId <= 0 ||
				!Number.isSafeInteger(event.messageId) || event.messageId <= 0 ||
				event.chatId > 2_147_483_647 || event.messageId > 2_147_483_647
			) {
				return;
			}
		} catch {
			return;
		}

		const subscribers = Array.from(this.subscriptions.get(event.chatId) ?? []);

		if (subscribers.length === 0)
		{
			return;
		}

		try {
			const message = await getMessageForEvent(event.chatId, event.messageId);

			if (!message)
			{
				return;
			}

			await Promise.all(subscribers.map(async (subscription) => {
				if (this.subscriptions.get(event.chatId)?.has(subscription))
				{
					try {
						await subscription.onMessage(message);
					} catch {
						subscription.onDisconnect();
					}
				}
			}));
		} catch {
			// Reconnecting clients reload history if a notification cannot be read.
			for (const subscription of subscribers)
			{
				subscription.onDisconnect();
			}
		}
	}
}

const globalForChat = globalThis as typeof globalThis & {
	chatEventHub?: ChatEventHub;
};

const hub = globalForChat.chatEventHub ??= new ChatEventHub();

export function subscribeToChatEvents(subscription: Subscription) {
	return hub.subscribe(subscription);
}
