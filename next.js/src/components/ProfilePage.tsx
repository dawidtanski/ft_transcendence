"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/auth/LogoutButton";

type ProfileUser = {
  id: number;
  nickname: string;
  email: string;
  avatarURL: string;
  points: number;
};

export default function ProfilePage({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const [nickname, setNickname] = useState(user.nickname);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname }),
      });
      if (response.status === 401) {
        window.location.assign("/sign-in");
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Could not save changes.");
        return;
      }
      setNickname(data.user.nickname);
      setMessage("Nickname saved.");
      router.refresh();
    } catch {
      setMessage("Connection error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl space-y-6 p-6">
      <h1 className="text-3xl font-bold">User dashboard</h1>
      <Image
        src={user.avatarURL}
        alt={`Avatar of ${user.nickname}`}
        width={112}
        height={112}
        unoptimized
        className="rounded-full bg-gray-800 ring-2 ring-purple-500"
      />
      <dl className="space-y-2">
        <div><dt>Nickname</dt><dd>{user.nickname}</dd></div>
        <div><dt>Email</dt><dd>{user.email}</dd></div>
        <div><dt>Points</dt><dd>{user.points}</dd></div>
      </dl>
      <form onSubmit={save} className="space-y-3">
        <label htmlFor="nickname" className="block">New nickname</label>
        <input
          id="nickname"
          name="nickname"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          required
          minLength={3}
          maxLength={50}
          aria-describedby="nickname-help"
          disabled={busy}
          className="w-full rounded border p-3"
        />
        <p id="nickname-help">Use 3–30 characters: letters a-z, digits, or underscores. Letters will be converted to lowercase.</p>
        <button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white">
          {busy ? "Saving…" : "Save nickname"}
        </button>
        <p role="status" aria-live="polite">{message}</p>
      </form>
      <LogoutButton />
    </section>
  );
}
