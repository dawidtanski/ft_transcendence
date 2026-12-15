"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
	useEffect,
	useId,
	useRef,
	useState,
	useTransition,
	type ChangeEvent,
	type FormEvent,
} from "react";
import {
	AVATAR_MIME_TYPES,
	MAX_AVATAR_BYTES,
	MAX_AVATAR_PIXELS,
} from "@/config/avatar";

type AvatarUploadProps = {
	avatarURL: string;
	nickname: string;
};

type Selection = {
	file: File;
	previewURL: string;
};

type Feedback = {
	kind: "success" | "error";
	message: string;
};

function formatSize(bytes: number) {
	return bytes >= 1024 * 1024
		? `${Number((bytes / 1024 / 1024).toFixed(1))} MB`
		: `${Number((bytes / 1024).toFixed(1))} KB`;
}

export default function AvatarUpload({ avatarURL, nickname }: AvatarUploadProps) {
	const router = useRouter();
	const inputId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [selection, setSelection] = useState<Selection | null>(null);
	const [previewReady, setPreviewReady] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [refreshing, startRefresh] = useTransition();
	const [feedback, setFeedback] = useState<Feedback | null>(null);
	const [savedAvatar, setSavedAvatar] = useState<{
		source: string;
		url: string;
	} | null>(null);

	const busy = uploading || refreshing;
	// Show the saved photo immediately while refreshed server props are arriving.
	const currentAvatar = savedAvatar?.source === avatarURL
		? savedAvatar.url
		: avatarURL;
	const imageURL = selection?.previewURL ?? currentAvatar;

	useEffect(() => {
		// Release local preview data when it is replaced, cancelled, or unmounted.
		return () => {
			if (selection)
			{
				URL.revokeObjectURL(selection.previewURL);
			}
		};
	}, [selection]);

	function chooseFile(event: ChangeEvent<HTMLInputElement>) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = "";
		if (!file)
		{
			return;
		}

		setSelection(null);
		setPreviewReady(false);
		setFeedback(null);

		if (!AVATAR_MIME_TYPES.includes(file.type))
		{
			setFeedback({ kind: "error", message: "Choose a JPG, PNG or WebP image." });
			return;
		}

		if (file.size === 0 || file.size > MAX_AVATAR_BYTES)
		{
			setFeedback({
				kind: "error",
				message: `Choose an image up to ${formatSize(MAX_AVATAR_BYTES)}.`,
			});
			return;
		}

		setSelection({ file, previewURL: URL.createObjectURL(file) });
	}

	function cancelSelection() {
		setSelection(null);
		setPreviewReady(false);
		setFeedback(null);
	}

	async function upload(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy || !selection || !previewReady)
		{
			return;
		}

		setUploading(true);
		setFeedback(null);

		try {
			const body = new FormData();
			body.append("avatar", selection.file);

			// The browser supplies Content-Type with the correct multipart boundary.
			const response = await fetch("/api/profile/avatar", {
				method: "POST",
				body,
			});

			if (response.status === 401)
			{
				router.replace("/sign-in");
				return;
			}

			const data = await response.json();

			if (!response.ok)
			{
				setFeedback({
					kind: "error",
					message: typeof data.error === "string"
						? data.error
						: "Could not save your photo. Please try again.",
				});
				return;
			}

			const uploadedURL = data.user?.avatarURL;

			if (typeof uploadedURL !== "string" || !uploadedURL.startsWith("/api/avatars/"))
			{
				setFeedback({ kind: "error", message: "Could not update your photo. Please try again." });
				return;
			}

			setSavedAvatar({ source: avatarURL, url: uploadedURL });
			setSelection(null);
			setPreviewReady(false);
			setFeedback({ kind: "success", message: "Profile photo updated." });
			startRefresh(() => router.refresh());
		} catch {
			setFeedback({ kind: "error", message: "Connection error. Your photo is ready to retry." });
		} finally {
			setUploading(false);
		}
	}

	return (
		<form onSubmit={upload} aria-busy={busy} className="flow-root">
			<div className="relative -mt-12 h-28 w-28">
				<Image
					key={imageURL}
					src={imageURL}
					alt={`Avatar of ${nickname}`}
					width={112}
					height={112}
					unoptimized
					loading="eager"
					onLoad={(event) => {
						if (!selection)
						{
							return;
						}
						const image = event.currentTarget;

						if (image.naturalWidth * image.naturalHeight > MAX_AVATAR_PIXELS)
						{
							setPreviewReady(false);
							setFeedback({
								kind: "error",
								message: `Choose an image up to ${MAX_AVATAR_PIXELS / 1_000_000} megapixels.`,
							});
							return;
						}

						setPreviewReady(true);
					}}
					onError={() => {
						if (!selection)
						{
							return;
						}
						setPreviewReady(false);
						setFeedback({ kind: "error", message: "Cannot preview this image. Choose a different file." });
					}}
					className="h-28 w-28 rounded-full border-4 border-white bg-purple-50 object-cover dark:border-gray-900"
				/>
				{selection && (
					<span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300">
						Preview
					</span>
				)}
			</div>

			<input
				ref={inputRef}
				id={inputId}
				name="avatar"
				type="file"
				accept={AVATAR_MIME_TYPES.join(",")}
				disabled={busy}
				onChange={chooseFile}
				hidden
			/>

			<button
				type="button"
				disabled={busy}
				aria-describedby={`${inputId}-help ${inputId}-feedback`}
				onClick={() => inputRef.current?.click()}
				className="mt-5 inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
			>
				<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
					<path d="M14 4h-4L8 7H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-4l-2-3Z" />
					<circle cx="12" cy="13" r="3" />
				</svg>
				{selection ? "Choose another" : "Change photo"}
			</button>

			<p id={`${inputId}-help`} className="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
				Static JPG, PNG or WebP · {formatSize(MAX_AVATAR_BYTES)} max · {MAX_AVATAR_PIXELS / 1_000_000} MP max
			</p>

			{selection && (
				<div className="mt-3 min-w-0 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800/50">
					<p title={selection.file.name} className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">
						{selection.file.name}
					</p>
					<p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{formatSize(selection.file.size)}</p>
					<div className="mt-3 flex flex-wrap gap-2">
						<button
							type="submit"
							disabled={busy || !previewReady}
							className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:cursor-wait disabled:opacity-50"
						>
							{busy ? "Saving…" : "Save photo"}
						</button>
						<button
							type="button"
							disabled={busy}
							onClick={cancelSelection}
							className="min-h-11 touch-manipulation rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
						>
							Cancel
						</button>
					</div>
				</div>
			)}

			<p
				id={`${inputId}-feedback`}
				role="status"
				aria-live="polite"
				className={`mt-2 text-xs leading-relaxed [overflow-wrap:anywhere] ${feedback?.kind === "error"
					? "text-red-600 dark:text-red-400"
					: "text-green-700 dark:text-green-400"}`}
			>
				{feedback?.message}
			</p>
		</form>
	);
}
