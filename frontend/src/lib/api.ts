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
  const response = await fetch(`/api${path}`, { ...init, credentials: "same-origin", headers });
  const result = await response.json() as T & { error?: string; csrfToken?: string | null };
  if (path === "/auth/me") csrfToken = result.csrfToken || "";
  if (!response.ok) throw new Error(result.error || "The store could not complete that request.");
  return result;
}
