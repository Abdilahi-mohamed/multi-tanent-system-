import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../src/app.js";

test("health reports the API as available and MongoDB as unavailable when disconnected", async (t) => {
  assert.equal(mongoose.connection.readyState, 0);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  const health = await response.json();

  assert.equal(response.status, 503);
  assert.equal(health.status, "unavailable");
  assert.deepEqual(health.checks, { api: "healthy", database: "unavailable" });
  assert.equal(typeof health.uptimeSeconds, "number");
  assert.ok(health.timestamp);
});
