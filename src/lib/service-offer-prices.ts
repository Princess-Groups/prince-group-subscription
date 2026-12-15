/** The owner's fixed Offer Price list (₹0 = FREE). Applied over whatever the connected database returns. */
export const SERVICE_OFFER_PRICES: Record<string, number> = {
  "rectification deed": 4999,
  "release deed": 4999,
  "patta & chitta": 499,
  "house loan estimate": 1499,
  "lease agreement": 999,
  "cancellation deed": 1499,
  "mortgage deed": 999,
  "partition deed": 4999,
  "document copy": 599,
  "agreement deed": 2499,
  "general power of attorney": 3999,
  "will deed": 2999,
  "encumbrance certificate": 699,
  "rental contract agreement (unregistered)": 299,
  "receipt document": 999,
  "registered rental agreement": 999,
  "home loan assistance": 0,
  "marriage registration": 2499,
  "land survey": 1499,
  "registration assistance": 999,
  "personal loan assistance": 0,
  "business loan assistance": 0,
  "vehicle loan assistance": 0,
  "education loan assistance": 0,
  "working capital support": 0,
  "msme loan assistance": 0,
};

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** Set listed services to their Offer Price and keep only the first entry of each service name. */
export function applyOfferPrices<T extends { name: string; original_price: number | null }>(
  services: readonly T[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const service of services) {
    const k = key(service.name);
    if (seen.has(k)) continue;
    seen.add(k);
    const price = SERVICE_OFFER_PRICES[k];
    out.push(
      price === undefined
        ? service
        : ({ ...service, original_price: price, ...("member_price" in service ? { member_price: price } : {}) } as T),
    );
  }
  return out;
}
