import { getApiBaseUrl } from "@/lib/env";

type RequestOptions = RequestInit & {
  searchParams?: Record<string, string | number | undefined | null>;
};

export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

export function isNotFoundError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.status === 404;
}

function readErrorMessage(payload: unknown, response: Response): string {
  const messageFromError =
    typeof payload === "object" && payload !== null && "error" in payload && payload.error && typeof payload.error === "object" && "message" in payload.error
      ? payload.error.message
      : null;

  if (typeof messageFromError === "string" && messageFromError.trim()) {
    return messageFromError;
  }

  const detail = typeof payload === "object" && payload !== null && "detail" in payload ? payload.detail : null;
  const messageFromDetailError =
    typeof detail === "object" && detail !== null && "error" in detail && detail.error && typeof detail.error === "object" && "message" in detail.error
      ? detail.error.message
      : null;

  if (typeof messageFromDetailError === "string" && messageFromDetailError.trim()) {
    return messageFromDetailError;
  }

  if (typeof detail === "string" && detail.trim()) {
    return response.status === 404 && detail === "Not Found" ? "Endpoint nicht verfügbar." : detail;
  }

  if (response.status === 404) {
    return "Endpoint nicht verfügbar.";
  }

  return response.statusText || "Request failed.";
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = new URL(path, getApiBaseUrl());
  for (const [key, value] of Object.entries(options.searchParams ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  const headers = new Headers(options.headers ?? {});
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(url.toString(), {
    ...options,
    credentials: "include",
    headers
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({
      error: { code: "UNKNOWN_ERROR", message: "Request failed." }
    }));
    throw new ApiRequestError(readErrorMessage(payload, response), response.status);
  }
  return response.json();
}

export async function uploadFetch<T>(path: string, formData: FormData): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: formData, headers: {} });
}
