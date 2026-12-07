function resolveBaseUrl(configuredUrl) {
  if (typeof window === "undefined") return configuredUrl;
  const host = window.location?.hostname;
  if (host === "localhost" && configuredUrl.includes("://127.0.0.1:")) {
    return configuredUrl.replace("://127.0.0.1:", "://localhost:");
  }
  if (host === "127.0.0.1" && configuredUrl.includes("://localhost:")) {
    return configuredUrl.replace("://localhost:", "://127.0.0.1:");
  }
  return configuredUrl;
}

const AUTH_URL = resolveBaseUrl(import.meta.env?.VITE_AUTH_API_URL || "http://127.0.0.1:5000");
const API_URL = resolveBaseUrl(import.meta.env?.VITE_API_URL || "http://127.0.0.1:8000");

const PUBLIC_AUTH_PATHS = new Set(["/api/auth/login", "/api/auth/me", "/api/auth/logout"]);

async function request(base, path, options = {}) {
  const headers = { "Content-Type": "application/json", ...options.headers };
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      credentials: "include",
      ...options,
      headers,
    });
  } catch {
    throw new Error("Cannot connect to the server. Check that the backend is running.");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !PUBLIC_AUTH_PATHS.has(path)) {
    window.dispatchEvent(new Event("skillhub-session-expired"));
  }
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map(issue => issue.msg).join(". ")
      : data.detail;
    throw new Error(detail || data.message || `Request failed (${response.status})`);
  }
  return data;
}
export const authApi = (path, options) => request(AUTH_URL, path, options);
export const api = (path, options) => request(API_URL, path, options);
export const postJson = (data) => ({ method: "POST", body: JSON.stringify(data) });
