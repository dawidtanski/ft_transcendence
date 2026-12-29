"use client";

import { useEffect } from "react";
import {
	PRESENCE_HEARTBEAT_MS,
	PRESENCE_REQUEST_TIMEOUT_MS,
	PRESENCE_RETRY_MS,
} from "@/config/presence";

export default function PresenceHeartbeat() {
	useEffect(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let controller: AbortController | null = null;

		async function heartbeat() {
			if (stopped || controller)
			{
				return;
			}

			const currentController = new AbortController();
			controller = currentController;
			let retryDelay = PRESENCE_RETRY_MS;

			const timeout = setTimeout(() => {
				currentController.abort();
			}, PRESENCE_REQUEST_TIMEOUT_MS);

			try {
				const response = await fetch("/api/heartbeat", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					body: "{}",
					credentials: "same-origin",
					cache: "no-store",
					signal: currentController.signal,
				});

				if (response.ok)
				{
					retryDelay = PRESENCE_HEARTBEAT_MS;
				}
			} catch {
				// Retry network failures on the next heartbeat.
			} finally {
				clearTimeout(timeout);
				controller = null;

				if (!stopped)
				{
					clearTimeout(timer);

					timer = setTimeout(() => {
						void heartbeat();
					}, retryDelay);
				}
			}
		}

		function refresh() {
			if (stopped)
			{
				return;
			}

			clearTimeout(timer);
			void heartbeat();
		}

		function handleVisibilityChange() {
			if (document.visibilityState === "visible")
			{
				refresh();
			}
		}

		void heartbeat();

		window.addEventListener("online", refresh);
		document.addEventListener("visibilitychange", handleVisibilityChange);

		return () => {
			stopped = true;
			clearTimeout(timer);
			controller?.abort();

			window.removeEventListener("online", refresh);
			document.removeEventListener("visibilitychange", handleVisibilityChange);
		};
	}, []);

	return null;
}
