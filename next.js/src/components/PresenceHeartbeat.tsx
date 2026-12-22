"use client";

import { useEffect } from "react";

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

			const timeout = setTimeout(() => {
				currentController.abort();
			}, 10_000);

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

				if (response.status === 401 || response.status === 403)
				{
					stopped = true;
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
					}, 15_000);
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
