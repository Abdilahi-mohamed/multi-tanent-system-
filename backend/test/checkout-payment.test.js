import test from "node:test";
import assert from "node:assert/strict";
import {
  checkoutPaymentDetailsSchema,
  checkoutPaymentMethod,
  paymentAmountMatchesTotal
} from "../src/checkout-payment.js";

test("manual checkout requires a supported provider, sender number, and payment amount", () => {
  assert.equal(checkoutPaymentDetailsSchema.safeParse({
    provider: "zaad",
    senderPhone: "+252 63 1234567",
    paidAmount: 25
  }).success, true);
  assert.equal(checkoutPaymentDetailsSchema.safeParse({
    provider: "unknown",
    senderPhone: "+252 63 1234567",
    paidAmount: 25
  }).success, false);
  assert.equal(checkoutPaymentDetailsSchema.safeParse({
    provider: "zaad",
    senderPhone: "",
    paidAmount: 25
  }).success, false);
});

test("checkout provider selects the matching stored payment method", () => {
  assert.equal(checkoutPaymentMethod("bank_transfer"), "bank_transfer");
  assert.equal(checkoutPaymentMethod("edahab"), "mobile_money");
});

test("checkout accepts only an amount matching the server-calculated total to the cent", () => {
  assert.equal(paymentAmountMatchesTotal(25.5, 25.5), true);
  assert.equal(paymentAmountMatchesTotal(25.5001, 25.5), true);
  assert.equal(paymentAmountMatchesTotal(25.49, 25.5), false);
  assert.equal(paymentAmountMatchesTotal(Number.NaN, 25.5), false);
});
