import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../src/app.js";
import { Product, ProductSection, ProductType, PurchaseForm, Tenant } from "../src/models.js";

function queryResult(value) {
  const result = {
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => value
  };
  return result;
}

async function request(t, path) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return fetch(`http://127.0.0.1:${server.address().port}/api${path}`);
}

function mockTenant(t, tenant) {
  t.mock.method(Tenant, "findOne", () => ({ select: async () => tenant }));
}

test("public product types are tenant-scoped, published, and include section product counts", async (t) => {
  const tenantId = new mongoose.Types.ObjectId();
  const typeId = new mongoose.Types.ObjectId();
  const sectionId = new mongoose.Types.ObjectId();
  mockTenant(t, { _id: tenantId });

  t.mock.method(ProductType, "find", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return queryResult([{ _id: typeId, name: "Footwear", imageUrl: "https://example.test/type.png" }]);
  });
  t.mock.method(ProductSection, "find", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.deepEqual(filter.typeId, { $in: [typeId] });
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return queryResult([{ _id: sectionId, typeId }]);
  });
  t.mock.method(Product, "aggregate", async (pipeline) => {
    assert.equal(String(pipeline[0].$match.tenantId), String(tenantId));
    assert.deepEqual(pipeline[0].$match.sectionId, { $in: [sectionId] });
    return [{ _id: sectionId, count: 4 }];
  });
  t.mock.method(Product, "countDocuments", async (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    return 4;
  });

  const response = await request(t, "/store/acme/product-types");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    productCount: 4,
    items: [{
      _id: typeId.toString(),
      name: "Footwear",
      imageUrl: "https://example.test/type.png",
      sectionCount: 1,
      productCount: 4
    }]
  });
});

test("public purchase form returns only the published fields for the resolved tenant", async (t) => {
  const tenantId = new mongoose.Types.ObjectId();
  const fields = [{ key: "gift_note", label: "Gift note", type: "textarea", required: false, options: [] }];
  mockTenant(t, { _id: tenantId });
  t.mock.method(PurchaseForm, "findOne", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(filter.isPublished, true);
    return queryResult({ publishedFields: fields });
  });

  const response = await request(t, "/store/acme/purchase-form");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { fields });
});

test("section products validate tenant and parent type, then return a paginated section result", async (t) => {
  const tenantId = new mongoose.Types.ObjectId();
  const typeId = new mongoose.Types.ObjectId();
  const sectionId = new mongoose.Types.ObjectId();
  const productId = new mongoose.Types.ObjectId();
  const section = { _id: sectionId, typeId, name: "Boots", description: "Everyday footwear." };
  const product = { _id: productId, tenantId, sectionId, name: "Trail boot", price: 80 };
  mockTenant(t, { _id: tenantId });

  t.mock.method(ProductSection, "findOne", (filter) => {
    assert.equal(String(filter._id), String(sectionId));
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return queryResult(section);
  });
  t.mock.method(ProductType, "exists", async (filter) => {
    assert.equal(String(filter._id), String(typeId));
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return true;
  });
  t.mock.method(Product, "countDocuments", async (filter) => {
    assert.equal(String(filter.$and[0].tenantId), String(tenantId));
    assert.equal(String(filter.$and[1].sectionId), String(sectionId));
    assert.equal(filter.$and[0].status, "active");
    assert.deepEqual(filter.$and[0].isPublished, { $ne: false });
    assert.ok(filter.$and[2].$or[0].name instanceof RegExp);
    return 1;
  });
  t.mock.method(Product, "find", (filter) => {
    assert.equal(String(filter.$and[0].tenantId), String(tenantId));
    assert.equal(String(filter.$and[1].sectionId), String(sectionId));
    return queryResult([product]);
  });

  const response = await request(t, `/store/acme/sections/${sectionId}/products?page=2&limit=1&search=trail&sort=newest`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    section: { ...section, _id: sectionId.toString(), typeId: typeId.toString(), productCount: 1 },
    items: [{ ...product, _id: productId.toString(), tenantId: tenantId.toString(), sectionId: sectionId.toString() }],
    pagination: { page: 2, limit: 1, total: 1, pages: 1 }
  });
});

test("product type section lookup returns only published sections owned by that type and tenant", async (t) => {
  const tenantId = new mongoose.Types.ObjectId();
  const typeId = new mongoose.Types.ObjectId();
  const sectionId = new mongoose.Types.ObjectId();
  mockTenant(t, { _id: tenantId });

  t.mock.method(ProductType, "findOne", (filter) => {
    assert.equal(String(filter._id), String(typeId));
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return queryResult({ _id: typeId });
  });
  t.mock.method(ProductSection, "find", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    assert.equal(String(filter.typeId), String(typeId));
    assert.equal(filter.active, true);
    assert.deepEqual(filter.isPublished, { $ne: false });
    return queryResult([{ _id: sectionId, typeId, name: "Sneakers" }]);
  });
  t.mock.method(Product, "aggregate", async (pipeline) => {
    assert.equal(String(pipeline[0].$match.tenantId), String(tenantId));
    return [{ _id: sectionId, count: 2 }];
  });

  const response = await request(t, `/store/acme/product-types/${typeId}/sections`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    items: [{ _id: sectionId.toString(), typeId: typeId.toString(), name: "Sneakers", productCount: 2 }]
  });
});

test("public section lookup hides sections outside the current tenant", async (t) => {
  const tenantId = new mongoose.Types.ObjectId();
  const sectionId = new mongoose.Types.ObjectId();
  mockTenant(t, { _id: tenantId });
  t.mock.method(ProductSection, "findOne", (filter) => {
    assert.equal(String(filter.tenantId), String(tenantId));
    return queryResult(null);
  });

  const response = await request(t, `/store/acme/sections/${sectionId}/products`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Product section not found." });
});
