import path from "node:path";

if (process.env.NODE_ENV === "production") {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  let parsedApiUrl;
  try {
    parsedApiUrl = new URL(apiUrl);
  } catch {
    throw new Error("Set NEXT_PUBLIC_API_URL to the production API's absolute HTTPS URL before building.");
  }
  if (parsedApiUrl.protocol !== "https:" || ["localhost", "127.0.0.1", "::1"].includes(parsedApiUrl.hostname)) {
    throw new Error("NEXT_PUBLIC_API_URL must be a public HTTPS URL, not localhost, in production.");
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.resolve(process.cwd(), "..")
};

export default nextConfig;
