const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8000/api";

export async function serverApiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  if (typeof window !== "undefined") {
    throw new Error("serverApiFetch can only be called on the server");
  }

  const headers = new Headers(options.headers);
  const apiKey = process.env.API_KEY;

  if (apiKey) headers.set("X-API-Key", apiKey);
  if (!headers.has("Content-Type") && options.body != null) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    cache: options.cache ?? "no-store",
  });

  if (!response.ok) {
    throw new Error(`API request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}