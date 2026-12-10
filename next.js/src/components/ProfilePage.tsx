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
    <section
      aria-labelledby="account-title"
      className="mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto px-4 py-6 text-gray-900 sm:px-6 lg:flex-none lg:overflow-visible lg:px-8 lg:py-10 dark:text-gray-100"
    >
      <header className="mb-6">
        <p className="mb-2 text-xs font-semibold tracking-widest text-purple-700 uppercase dark:text-purple-400">
          Player profile
        </p>
        <h1 id="account-title" className="text-3xl font-bold tracking-tight">Account</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
          Your player details and account settings.
        </p>
      </header>

      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <article
          aria-labelledby="player-name"
          className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
        >
          <div className="h-20 bg-purple-100 dark:bg-purple-950" aria-hidden="true" />
          <div className="px-6 pb-6">
            <Image
              src={user.avatarURL}
              alt={`Avatar of ${user.nickname}`}
              width={112}
              height={112}
              unoptimized
              className="relative -mt-12 rounded-full border-4 border-white bg-purple-50 dark:border-gray-900"
            />
            <h2 id="player-name" className="mt-4 text-xl font-semibold [overflow-wrap:anywhere]">
              {user.nickname}
            </h2>
            <dl className="mt-5 border-t border-gray-200 pt-5 dark:border-gray-700">
              <div>
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">Email address</dt>
                <dd className="mt-1 text-sm [overflow-wrap:anywhere]">{user.email}</dd>
              </div>
            </dl>
          </div>
        </article>

        <div className="min-w-0 space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-purple-200 bg-purple-50 p-6 dark:border-purple-900 dark:bg-purple-950/30">
            <dl>
              <dt className="text-sm font-medium text-purple-800 dark:text-purple-300">Total points</dt>
              <dd className="mt-2 text-4xl font-bold tracking-tight text-purple-900 tabular-nums [overflow-wrap:anywhere] dark:text-purple-100">
                {user.points}
              </dd>
            </dl>
          </div>

          <article
            aria-labelledby="profile-settings-title"
            className="min-w-0 rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-900"
          >
            <h2 id="profile-settings-title" className="text-lg font-semibold">Profile settings</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              Choose the nickname other players will see.
            </p>
            <form onSubmit={save} aria-busy={busy} className="mt-6 space-y-3">
              <label htmlFor="nickname" className="block text-sm font-medium">Nickname</label>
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
                className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-base outline-none focus-visible:border-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/30 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800"
              />
              <p id="nickname-help" className="text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                Use 3–30 characters: letters a-z, digits, or underscores. Letters will be converted to lowercase.
              </p>
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-11 w-full touch-manipulation rounded-lg bg-purple-600 px-5 py-2 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
                >
                  {busy ? "Saving…" : "Save nickname"}
                </button>
              </div>
              <p role="status" aria-live="polite" className="text-sm [overflow-wrap:anywhere]">{message}</p>
            </form>
          </article>

          <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-6 sm:flex-row sm:items-center sm:justify-between dark:border-gray-700 dark:bg-gray-900">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">Account session</h2>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Finished playing? Sign out here.</p>
            </div>
            <div className="sm:max-w-48 [&_button]:min-h-11 [&_button]:w-full [&_button]:touch-manipulation [&_button]:rounded-lg [&_button]:border [&_button]:border-gray-300 [&_button]:px-4 [&_button]:py-2 [&_button]:text-sm [&_button]:font-medium [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-purple-500 [&_button]:disabled:opacity-60 [&_button]:hover:bg-gray-100 [&_p]:mt-2 [&_p]:text-sm [&_p]:text-red-600 dark:[&_button]:border-gray-600 dark:[&_button]:hover:bg-gray-800 dark:[&_p]:text-red-400">
              <LogoutButton />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
