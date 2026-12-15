export async function readJsonResponse<T extends object = Record<string, unknown>>(
	response: Response,
	fallback: string,
): Promise<T> {
	const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
	let data: unknown = null;

	if (contentType === "application/json" || contentType?.endsWith("+json"))
	{
		try {
			data = await response.json();
		} catch {
			data = null;
		}
	}

	if (!response.ok)
	{
		if (data && typeof data === "object" && "error" in data && typeof data.error === "string")
		{
			throw new Error(data.error);
		}

		throw new Error(response.status === 413 ? "Request is too large." : fallback);
	}

	if (!data || typeof data !== "object" || Array.isArray(data))
	{
		throw new Error(fallback);
	}

	return data as T;
}
