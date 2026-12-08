import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiBaseUrl, normalizeApiPath } from "./api-url.mjs";

test("API base URL uses exactly one /api suffix", () => {
  assert.equal(normalizeApiBaseUrl("https://api.example.test", true), "https://api.example.test/api");
  assert.equal(normalizeApiBaseUrl("https://api.example.test/api/api/", true), "https://api.example.test/api");
  assert.equal(normalizeApiBaseUrl("https://api.example.test/services/api", true), "https://api.example.test/services/api");
});

test("production API URL requires an absolute public HTTPS URL", () => {
  assert.throws(() => normalizeApiBaseUrl("", true), /absolute HTTPS URL/);
  assert.throws(() => normalizeApiBaseUrl("http://api.example.test/api", true), /must use HTTPS/);
  assert.throws(() => normalizeApiBaseUrl("https://localhost/api", true), /cannot point to localhost/);
  assert.throws(() => normalizeApiBaseUrl("https://api.example.test/api/orders", true), /must end at the API base path/);
});

test("development can use the local API fallback", () => {
  assert.equal(normalizeApiBaseUrl("", false), "http://localhost:4000/api");
});

test("API endpoint paths do not add a duplicate /api prefix", () => {
  const baseUrl = normalizeApiBaseUrl("https://api.example.test/api", true);
  assert.equal(`${baseUrl}${normalizeApiPath("/health")}`, "https://api.example.test/api/health");
  assert.equal(`${baseUrl}${normalizeApiPath("/api/health")}`, "https://api.example.test/api/health");
  assert.equal(`${baseUrl}${normalizeApiPath("api/auth/login")}`, "https://api.example.test/api/auth/login");
});
