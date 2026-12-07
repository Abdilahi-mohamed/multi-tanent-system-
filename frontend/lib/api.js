const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const API_URL = configuredApiUrl || (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000/api");
const inFlightGetRequests = new Map();

export function apiUrl(path) {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL must be set to the production API URL before building the frontend.");
  }

  let baseUrl;
  try {
    baseUrl = new URL(API_URL);
  } catch {
    throw new Error("NEXT_PUBLIC_API_URL must be a valid absolute HTTP(S) URL.");
  }
  if (!["http:", "https:"].includes(baseUrl.protocol)) {
    throw new Error("NEXT_PUBLIC_API_URL must use HTTP or HTTPS.");
  }
  if (process.env.NODE_ENV === "production" && ["localhost", "127.0.0.1", "::1"].includes(baseUrl.hostname)) {
    throw new Error("NEXT_PUBLIC_API_URL cannot point to localhost in production.");
  }

  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("aura-token");
}

export function setToken(token) {
  window.localStorage.setItem("aura-token", token);
}

export function clearToken() {
  if (typeof window !== "undefined") window.localStorage.removeItem("aura-token");
}

function shouldRetry(method, options, response, error) {
  if (!["GET", "HEAD"].includes(method) || options.signal || options.body) return false;
  if (response) return [502, 503, 504].includes(response.status);
  return error?.name === "TimeoutError" || error?.name === "AbortError" || error instanceof TypeError;
}

async function fetchWithRetry(url, options, method) {
  const maxRetries = 2;
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: options.signal
          ? AbortSignal.any([options.signal, AbortSignal.timeout(options.timeoutMs || 15000)])
          : AbortSignal.timeout(options.timeoutMs || 15000)
      });
      if (attempt < maxRetries && shouldRetry(method, options, response)) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, 250 * (2 ** attempt)));
        continue;
      }
      return response;
    } catch (error) {
      if (attempt >= maxRetries || !shouldRetry(method, options, null, error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250 * (2 ** attempt)));
    }
  }
}

async function sendApiRequest(url, requestOptions, method) {
  let response;
  try {
    response = await fetchWithRetry(url, requestOptions, method);
  } catch (error) {
    console.error("API connection failed.", { method, reason: error.name || "NetworkError" });
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new Error("The API request timed out. Check that the backend and database are responding.");
    }
    throw new Error("Cannot reach the API. Start the backend and check NEXT_PUBLIC_API_URL.");
  }
  let payload = {};
  try {
    payload = await response.json();
  } catch (error) {
    if (response.ok) {
      console.error("API response could not be parsed.", { method, status: response.status, reason: error.name });
      throw new Error("The API returned an invalid response. Check the backend logs.");
    }
  }
  if (!response.ok) {
    if (response.status >= 500) {
      console.error("API server returned an error.", { method, status: response.status });
    } else if (response.status >= 400) {
      console.warn("API request was rejected.", { method, status: response.status });
    }
    const error = new Error(payload.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function api(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const url = apiUrl(path);
  const headers = new Headers(options.headers || {});
  const token = getToken();
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const requestOptions = { ...options, method, headers, credentials: "include", cache: "no-store" };
  delete requestOptions.timeoutMs;
  const requestKey = method === "GET" && !options.signal && !options.body
    ? `${url}\n${[...headers.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => `${key}:${value}`).join("\n")}`
    : null;
  let request = requestKey ? inFlightGetRequests.get(requestKey) : null;
  if (!request) {
    request = sendApiRequest(url, requestOptions, method);
    if (requestKey) inFlightGetRequests.set(requestKey, request);
  }

  try {
    return await request;
  } finally {
    if (requestKey && inFlightGetRequests.get(requestKey) === request) inFlightGetRequests.delete(requestKey);
  }
}

export function money(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(value || 0));
}

export function shortDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}
