export async function readApiJson<T = Record<string, unknown>>(
  res: Response,
  fallbackError = "Request failed."
): Promise<T> {
  const raw = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (raw.trim()) {
    try {
      parsed = JSON.parse(raw) as T & { error?: string };
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    if (parsed && typeof parsed.error === "string" && parsed.error.trim()) {
      throw new Error(parsed.error);
    }
    if (res.status === 504) {
      throw new Error(
        "The request timed out on the server (HTTP 504). Any completed API lookups were cached, so please click Run again to retry."
      );
    }
    if (res.status === 502 || res.status === 503) {
      throw new Error(
        `The server is temporarily unavailable (HTTP ${res.status}). Please retry in a moment.`
      );
    }
    const snippet = raw
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
    throw new Error(
      snippet
        ? `${fallbackError} (HTTP ${res.status}: ${snippet})`
        : `${fallbackError} (HTTP ${res.status})`
    );
  }

  if (parsed === null) {
    throw new Error(
      `Server returned an unexpected non-JSON response (HTTP ${res.status}). Please retry.`
    );
  }

  return parsed;
}
