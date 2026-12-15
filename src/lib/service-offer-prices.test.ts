import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOfferPrices, serviceOfferPrice, SERVICE_OFFER_PRICES } from "./service-offer-prices";

test("seven loan services are FREE", () => {
  assert.equal(Object.values(SERVICE_OFFER_PRICES).filter((p) => p === 0).length, 7);
});
test("digital marketing and software services use the new prices", () => {
  const price = (name: string, old: number) =>
    serviceOfferPrice(applyOfferPrices([{ name, original_price: old }])[0]!);
  assert.equal(price("Website Development", 25000), "₹4,000");
  assert.equal(price("SEO", 15000), "₹10,000");
  assert.equal(price("Graphic Design", 8000), "₹200");
  assert.equal(price("Video Editing", 10000), "₹300");
  assert.equal(price("Reels Creation", 9000), "₹300");
  assert.equal(price("Google Ads", 14000), "₹1,000");
  assert.equal(price("Meta Ads", 13000), "₹2,000");
  assert.equal(price("WhatsApp Marketing", 6000), "₹6,000");
  assert.equal(price("Billing Software", 18000), "₹10,000");
  assert.equal(price("Accounting Software", 22000), "₹5,000");
  assert.equal(price("HR Software", 20000), "₹5,000");
  assert.equal(price("Business Management Software", 35000), "₹5,000");
});
test("starting prices read as Starts from", () => {
  const price = (name: string) => serviceOfferPrice(applyOfferPrices([{ name, original_price: 99999 }])[0]!);
  assert.equal(price("Social Media Marketing"), "Starts from ₹2,000");
  assert.equal(price("Custom Software"), "Starts from ₹10,000");
  assert.equal(price("Home Loan Assistance"), "FREE");
});
test("old database prices are replaced by the exact offer price", () => {
  const out = applyOfferPrices([
    { name: "Rectification Deed", original_price: 2500 },
    { name: "Land Survey", original_price: 7000 },
    { name: "Working Capital Support", original_price: 15000, member_price: 7500 },
    { name: "Some Other Service", original_price: 15000 },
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
