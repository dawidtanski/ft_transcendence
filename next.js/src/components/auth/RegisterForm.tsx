"use client";
import styles from "./auth.module.css";
import { isAcceptableNewPassword } from "@/lib/auth/input";
import { useState, type FormEvent } from "react";
import { readJsonResponse } from "@/lib/http/response";

export default function RegisterForm() {
	const [message, setMessage] = useState("");
	const [pending, setPending] = useState(false);
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const password = data.get("password");
		if (typeof password !== "string" || !isAcceptableNewPassword(password))
		{
			setMessage("Use a password of 15–128 characters.");
			return;
		}
		setPending(true);
		setMessage("");
		try {
			const response = await fetch("/api/auth/register", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ email: data.get("email"), password }),
			});
			const result = await readJsonResponse<{ message?: unknown }>(response, "Registration is temporarily unavailable.");
			setMessage(typeof result.message === "string" ? result.message : "Registration request completed.");
			form.reset();
		} catch (error) {
			setMessage(error instanceof Error ? error.message : "Registration is temporarily unavailable.");
		} finally { setPending(false); }
	}
	return <form onSubmit={submit} className={styles.form} aria-busy={pending}>
		<fieldset className={styles.fields} disabled={pending}>
		<legend>Register with email</legend>
		<label className="block">Email
			<input name="email" type="email" autoComplete="email" required maxLength={255} />
		</label>
		<label className="block">Password
			<input name="password" type="password" autoComplete="new-password" required />
		</label>
		<p>Use 15–128 characters.</p>
		<button disabled={pending}>{pending ? "Creating account…" : "Create account"}</button>
		</fieldset>
		<p role="status">{message}</p>
	</form>;
}
