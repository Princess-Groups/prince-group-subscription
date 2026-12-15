import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOfferPrices, SERVICE_OFFER_PRICES } from "./service-offer-prices";

test("the offer price list has all 26 services with seven FREE", () => {
  const prices = Object.values(SERVICE_OFFER_PRICES);
  assert.equal(prices.length, 26);
  assert.equal(prices.filter((p) => p === 0).length, 7);
});
test("old database prices are replaced by the exact offer price", () => {
  const out = applyOfferPrices([
    { name: "Rectification Deed", original_price: 2500 },
    { name: "Land Survey", original_price: 7000 },
    { name: "Working Capital Support", original_price: 15000, member_price: 7500 },
    { name: "SEO", original_price: 15000 },
  ]);
  assert.deepEqual(out.map((s) => s.original_price), [4999, 1499, 0, 15000]);
  assert.equal((out[2] as { member_price?: number }).member_price, 0);
});
test("a duplicate Home Loan Assistance entry is shown once, FREE", () => {
  const out = applyOfferPrices([
    { name: "Home Loan Assistance", original_price: 2000 },
    { name: "Home Loan Assistance", original_price: 12000 },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0]?.original_price, 0);
});
