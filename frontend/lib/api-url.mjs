const localApiUrl = "http://localhost:4000/api";
const localhostNames = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function normalizeApiBaseUrl(value, production = false) {
  const configuredUrl = value?.trim();
  if (!configuredUrl) {
    if (production) {
      throw new Error("Set NEXT_PUBLIC_API_URL to the production API's absolute HTTPS URL before building.");
    }
    return localApiUrl;
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_API_URL must be a valid absolute HTTP(S) URL.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("NEXT_PUBLIC_API_URL must use HTTP or HTTPS.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("NEXT_PUBLIC_API_URL must not contain credentials, a query string, or a fragment.");
  }
  if (production && url.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_API_URL must use HTTPS in production.");
  }
  if (production && localhostNames.has(url.hostname.toLowerCase())) {
    throw new Error("NEXT_PUBLIC_API_URL cannot point to localhost in production.");
  }

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.some((segment) => segment.toLowerCase() === "api")
    && segments.at(-1)?.toLowerCase() !== "api") {
    throw new Error("NEXT_PUBLIC_API_URL must end at the API base path, not include API routes.");
  }
  while (segments.length > 1
    && segments.at(-1).toLowerCase() === "api"
    && segments.at(-2).toLowerCase() === "api") {
    segments.pop();
  }
  if (!segments.length || segments.at(-1).toLowerCase() !== "api") segments.push("api");
  segments[segments.length - 1] = "api";

  url.pathname = `/${segments.join("/")}`;
  return `${url.origin}${url.pathname}`;
}

export function normalizeApiPath(path) {
  const endpoint = (path.startsWith("/") ? path : `/${path}`).replace(/^\/api(?=\/|[?#]|$)/i, "");
  return endpoint || "/";
}
