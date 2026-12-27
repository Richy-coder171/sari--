let csrfToken = "";
const cartKey = "sumitra-cart-id";

export function getCartSessionId() {
  let sessionId = localStorage.getItem(cartKey);
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    localStorage.setItem(cartKey, sessionId);
  }
  return sessionId;
}

export function clearCsrfToken() {
  csrfToken = "";
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  if (!csrfToken && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const identity = await fetch("/api/auth/me", { credentials: "same-origin" });
    if (identity.ok) {
      const result = await identity.json() as { csrfToken?: string | null };
      csrfToken = result.csrfToken || "";
    }
  }
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("X-Cart-Id", getCartSessionId());
  if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, credentials: "same-origin", headers, signal: init.signal ?? AbortSignal.timeout(15000) });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("The store took too long to respond. Please try again.");
    throw error;
  }
  const raw = await response.text();
  let result: T & { error?: string; csrfToken?: string | null };
  try {
    result = JSON.parse(raw) as T & { error?: string; csrfToken?: string | null };
  } catch {
    throw new Error(response.ok ? "The store sent an unexpected response. Please refresh the page." : `The store could not complete that request (${response.status}).`);
  }
  if (path === "/auth/me") csrfToken = result.csrfToken || "";
  if (!response.ok) throw new Error(result.error || "The store could not complete that request.");
  return result;
}
