import assert from "node:assert/strict";
import { test } from "node:test";
import { offerPrice } from "./format";

test("paid services show their offer price in rupees", () => {
  assert.equal(offerPrice(4999), "₹4,999");
  assert.equal(offerPrice("299"), "₹299");
});
test("free services stay at ₹0 and show FREE", () => {
  assert.equal(offerPrice(0), "FREE");
  assert.equal(offerPrice(null), "FREE");
});
