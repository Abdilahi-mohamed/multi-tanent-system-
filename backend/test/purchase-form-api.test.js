import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.js";
import { PurchaseForm, Tenant, User } from "../src/models.js";

test("company purchase form reads are scoped to the authenticated tenant", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = "purchase-form-api-test-secret-that-is-long-enough";
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const userId = new mongoose.Types.ObjectId();
  const tenantId = new mongoose.Types.ObjectId();
  const user = { _id: userId, tenantId, role: "business_owner", active: true };
  const draftFields = [{ key: "delivery_note", label: "Delivery note", type: "text", required: false, options: [] }];
  t.mock.method(User, "findById", (id) => {
    assert.equal(String(id), String(userId));
    return { lean: async () => user };
  });
  t.mock.method(Tenant, "findById", (id) => {
    assert.equal(String(id), String(tenantId));
    return { select() { return this; }, lean: async () => ({ status: "active" }) };
  });
  t.mock.method(PurchaseForm, "findOne", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    return { lean: async () => ({ draftFields, publishedFields: [], isPublished: false }) };
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const token = jwt.sign({ sub: userId.toString(), role: "business_owner" }, secret);
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/tenant/purchase-form`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { draftFields, publishedFields: [], isPublished: false });
});

test("expired access tokens return an explicit session-expired response", async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = "expired-session-test-secret-that-is-long-enough";
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  t.mock.method(User, "findById", () => {
    throw new Error("Expired tokens must be rejected before querying users.");
  });

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const token = jwt.sign({ sub: new mongoose.Types.ObjectId().toString(), role: "business_owner" }, secret, { expiresIn: -1 });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/tenant/purchase-form`, {
    headers: { Authorization: `Bearer ${token}` }
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Session expired. Please sign in again." });
});
