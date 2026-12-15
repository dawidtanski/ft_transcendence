"use client";

import { useState } from "react";
import ChatWindow from "@/components/ChatWindow";
import UserSearch, { type SearchUser } from "@/components/UserSearch";

export default function Chat() {
  const [isOpen, setIsOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  const [activeChat, setActiveChat] = useState<{
    id: number;
    recipient: SearchUser;
  } | null>(null);

  async function openChat(recipient: SearchUser) {
    if (opening) return;

    setOpening(true);
    setError("");

    try {
      const response = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otherUserId: recipient.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Could not open the chat.");
      }

      setActiveChat({
        id: data.chat.id,
        recipient,
      });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not open the chat.",
      );
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-controls="chat-panel"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 min-h-11 min-w-11 touch-manipulation rounded-lg bg-purple-600 p-3 text-white"
      >
        Chats
      </button>

      {isOpen && (
        <aside
          id="chat-panel"
          aria-label="DM"
          className="fixed right-0 top-0 z-50 flex h-dvh w-full flex-col bg-gray-900 p-4 text-white sm:w-96"
        >
          <header className="flex shrink-0 items-center justify-between">
            <h2>Messages</h2>

            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-lg"
            >
              ✕
            </button>
          </header>

          <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden outline-none">
            {error && (
              <p role="alert" className="mb-3 shrink-0 text-sm text-red-400">
                {error}
              </p>
            )}

            {activeChat ? (
              <ChatWindow
                key={activeChat.id}
                recipient={activeChat.recipient}
                onBack={() => {
                  setActiveChat(null);
                  setError("");
                }}
              />
            ) : (
              <>
                {opening && (
                  <p role="status" className="shrink-0 text-sm text-gray-400">
                    Opening conversation…
                  </p>
                )}

                <UserSearch onSelect={openChat} disabled={opening} />
              </>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
