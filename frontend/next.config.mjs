import path from "node:path";
import { normalizeApiBaseUrl } from "./lib/api-url.mjs";

process.env.NEXT_PUBLIC_API_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL,
  process.env.NODE_ENV === "production"
);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingRoot: path.resolve(process.cwd(), "..")
};

export default nextConfig;
