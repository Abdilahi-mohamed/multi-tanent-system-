import test from "node:test";
import assert from "node:assert/strict";
import { purchaseFormFieldsSchema, validatePurchaseFormAnswers } from "../src/purchase-form.js";

test("purchase form fields require unique keys and valid dropdown choices", () => {
  const fields = [
    { key: "delivery_method", label: "Delivery method", type: "select", required: true, options: ["Pickup", "Courier"] },
    { key: "delivery_method", label: "Other", type: "text" }
  ];
  assert.equal(purchaseFormFieldsSchema.safeParse(fields).success, false);
  assert.equal(purchaseFormFieldsSchema.safeParse([
    { key: "delivery_method", label: "Delivery method", type: "select", options: ["Pickup", "pickup"] }
  ]).success, false);
});

test("purchase form answers validate required, email, numeric, date, and dropdown values", () => {
  const fields = [
    { key: "email", label: "Contact email", type: "email", required: true, options: [] },
    { key: "quantity", label: "Quantity", type: "number", required: true, options: [] },
    { key: "delivery_date", label: "Delivery date", type: "date", required: true, options: [] },
    { key: "delivery_method", label: "Delivery method", type: "select", required: true, options: ["Pickup", "Courier"] }
  ];

  assert.equal(validatePurchaseFormAnswers(fields, {}).error, "Contact email is required.");
  assert.equal(validatePurchaseFormAnswers(fields, {
    email: "not-an-email",
    quantity: "2",
    delivery_date: "2026-12-03",
    delivery_method: "Pickup"
  }).error, "Enter a valid contact email.");
  assert.equal(validatePurchaseFormAnswers(fields, {
    email: "customer@example.com",
    quantity: "2",
    delivery_date: "2026-02-30",
    delivery_method: "Pickup"
  }).error, "Enter a valid date for delivery date.");
  assert.equal(validatePurchaseFormAnswers(fields, {
    email: "customer@example.com",
    quantity: "two",
    delivery_date: "2026-12-03",
    delivery_method: "Pickup"
  }).error, "Enter a valid number for quantity.");
  assert.equal(validatePurchaseFormAnswers(fields, {
    email: "customer@example.com",
    quantity: "2",
    delivery_date: "2026-12-03",
    delivery_method: "Drone"
  }).error, "Choose a valid option for delivery method.");
  assert.deepEqual(validatePurchaseFormAnswers(fields, {
    email: "customer@example.com",
    quantity: "2",
    delivery_date: "2026-12-03",
    delivery_method: "Pickup"
  }).values, [
    { key: "email", label: "Contact email", value: "customer@example.com" },
    { key: "quantity", label: "Quantity", value: "2" },
    { key: "delivery_date", label: "Delivery date", value: "2026-12-03" },
    { key: "delivery_method", label: "Delivery method", value: "Pickup" }
  ]);
});

test("purchase form answers reject fields not present in the published tenant form", () => {
  assert.equal(validatePurchaseFormAnswers([], { other_tenant_field: "secret" }).error,
    "The purchase form changed. Refresh the storefront and try again.");
});

test("purchase form validation treats inherited property names as absent answers", () => {
  const result = validatePurchaseFormAnswers([
    { key: "constructor", label: "Reference", type: "text", required: false, options: [] }
  ], {});
  assert.deepEqual(result.values, []);
});
