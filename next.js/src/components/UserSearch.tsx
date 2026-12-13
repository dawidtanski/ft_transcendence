"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type SearchUser = {
  id: number;
  nickname: string;
  avatarURL: string;
};

export default function UserSearch() {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const search = query.trim();

  useEffect(() => {
    if (search.length < 2) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);

      try {
        const response = await fetch(
          `/api/users/search?q=${encodeURIComponent(search)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Please sign in to search users."
              : "Could not load users.",
          );
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          setUsers(data.users);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(
            error instanceof Error ? error.message : "Search failed.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col ">
      <input
        type="search"
        aria-label="Find users"
        placeholder="Search by nickname"
        maxLength={50}
        value={query}
        onChange={(event) => {
          const value = event.target.value;

          setQuery(value);
          setUsers([]);
          setError("");
          setLoading(value.trim().length >= 2);
        }}
        className="min-h-11 w-full rounded-lg bg-gray-800 p-3 text-base outline-none"
      />

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
        <p role="status" className="text-sm text-gray-400">
          {search.length < 2
            ? "Enter at least 2 characters."
            : loading
              ? "Searching…"
              : !error && users.length === 0
                ? "No users found."
                : ""}
        </p>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        {!loading && !error && (
          <ul className="space-y-2">
            {users.map((user) => (
              <li
                key={user.id}
                className="flex items-center gap-3 rounded-lg bg-gray-800 p-3"
              >
                <Image
                  src={user.avatarURL}
                  alt=""
                  width={40}
                  height={40}
                  unoptimized
                  className="shrink-0 rounded-full bg-purple-50"
                />
                <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  {user.nickname}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
