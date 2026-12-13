import UserAvatar from "@/components/UserAvatar";
import type { SearchUser } from "@/components/UserSearch";

type ChatWindowProps = {
  recipient: SearchUser;
  onBack: () => void;
};

export default function ChatWindow({ recipient, onBack }: ChatWindowProps) {
  return (
    <section
      aria-labelledby="conversation-title"
      className="flex min-h-0 flex-1 flex-col"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-gray-800 bg-gray-900/50 px-4 py-4">
        <button
          type="button"
          aria-label="Back to user search"
          onClick={onBack}
          className="flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-gray-400 hover:bg-gray-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="m14 7-5 5 5 5" />
          </svg>
        </button>

        <UserAvatar user={recipient} size={44} />

        <div className="min-w-0">
          <h3 id="conversation-title" className="text-sm font-semibold text-gray-100 [overflow-wrap:anywhere]">
            {recipient.nickname}
          </h3>
          <p className="mt-1 text-xs text-gray-400">Direct message</p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 py-10">
        <div className="max-w-60 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-purple-400/15 bg-purple-500/10 text-purple-300">
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-4.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 4H13a8.5 8.5 0 0 1 7 7v.5Z" />
              <path d="M8.5 10h7M8.5 14h4" />
            </svg>
          </div>
          <p className="text-sm font-semibold text-gray-200">Your private conversation</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            Messaging is not available yet.
          </p>
        </div>
      </div>

      <div className="shrink-0 border-t border-gray-800 bg-gray-900/40 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-end gap-3 rounded-2xl border border-gray-800 bg-gray-900 p-3">
          <textarea
            aria-label="Write a message"
            placeholder="Write a message…"
            rows={2}
            disabled
            className="min-h-11 min-w-0 flex-1 resize-none bg-transparent p-1 text-base text-gray-200 outline-none placeholder:text-gray-600 disabled:cursor-not-allowed"
          />
          <button
            type="button"
            aria-label="Send message"
            title="Message sending is not available yet"
            disabled
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21 3-7 18-4-7-7-4 18-7ZM10 14 21 3" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
