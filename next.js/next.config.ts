import type { NextConfig } from "next";

// Allow client assets and HMR from the same host used for authentication.
const appHostname = process.env.APP_ORIGIN
	? new URL(process.env.APP_ORIGIN).hostname
	: undefined;

const nextConfig: NextConfig = {
	allowedDevOrigins: [
		"127.0.0.1",
		...(appHostname ? [appHostname] : []),
		...(process.env.TLS_IPS ?? "")
			.split(",")
			.map((host) => host.trim())
			.filter(Boolean),
	],
	/* config options here */
	turbopack: {
		rules: {
			"*.css": {
				loaders: ["@tailwindcss/turbopack"],
				as: "*.css",
			},
		},
	},
};

export default nextConfig;
