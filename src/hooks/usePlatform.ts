import { applyOfferPrices } from "@/lib/service-offer-prices";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type Plan = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  daily_display: number;
  price: number;
  billing_period: string;
  discount_percentage: number;
  lead_limit: number;
  weekly_attempt_limit: number;
  leads_per_attempt: number;
  slot_limit: number | null;
  bank_executive_eligible: boolean;
  highlight: boolean;
  benefits: string[];
  sort_order: number;
};

export type SlotCount = {
  plan_code: string;
  slot_limit: number | null;
  occupied: number;
  remaining: number | null;
};

const FALLBACK_PLANS: Plan[] = [
  {
    id: "fallback-starter",
    code: "starter",
    name: "Starter",
    tagline: "Begin your premium access",
    daily_display: 1,
    price: 30,
    billing_period: "monthly",
    discount_percentage: 25,
    lead_limit: 10,
    weekly_attempt_limit: 1,
    leads_per_attempt: 10,
    slot_limit: null,
    bank_executive_eligible: false,
    highlight: false,
    benefits: [
      "Flat 25% discount across eligible services",
      "Access to selected subscription benefits",
      "Up to 10 lead allocations per month",
      "Member dashboard",
      "Subscription management",
      "Access to eligible opportunities",
      "Member-only offers",
    ],
    sort_order: 1,
  },
  {
    id: "fallback-business",
    code: "business",
    name: "Business",
    tagline: "Scale with data & leads",
    daily_display: 10,
    price: 300,
    billing_period: "monthly",
    discount_percentage: 50,
    lead_limit: 500,
    weekly_attempt_limit: 1,
    leads_per_attempt: 25,
    slot_limit: 500,
    bank_executive_eligible: true,
    highlight: false,
    benefits: [
      "Flat 50% discount on eligible services",
      "500 available lead/data slots",
      "Access to eligible loan profiles",
      "Access to business contacts",
      "Access to selected B2B opportunities",
      "Direct contact/action options where permitted",
      "Member dashboard",
      "Advance-month access option",
    ],
    sort_order: 2,
  },
  {
    id: "fallback-premium",
    code: "premium",
    name: "Premium",
    tagline: "Maximum access & priority",
    daily_display: 100,
    price: 3000,
    billing_period: "monthly",
    discount_percentage: 75,
    lead_limit: 2000,
    weekly_attempt_limit: 2,
    leads_per_attempt: 50,
    slot_limit: 100,
    bank_executive_eligible: true,
    highlight: true,
    benefits: [
      "Flat 75% discount on eligible services",
      "Premium loan profiles",
      "Premium business opportunities",
      "Higher-priority lead access",
      "Direct lead access where permitted",
      "Premium member dashboard",
      "Advanced lead management",
      "Premium resources",
    ],
    sort_order: 3,
  },
];

export function usePlans() {
  return useQuery({
    queryKey: ["plans"],
    refetchInterval: 15_000,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("plans")
          .select("*")
          .eq("active", true)
          .order("sort_order");
        if (error) throw error;
        return data && data.length > 0 ? (data as unknown as Plan[]) : FALLBACK_PLANS;
      } catch {
        return FALLBACK_PLANS;
      }
    },
  });
}

export function useSlots() {
  return useQuery({
    queryKey: ["slots"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("plan_slot_counts");
      if (error) throw error;
      return (data ?? []) as unknown as SlotCount[];
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("key,value");
      if (error) throw error;
      const map: Record<string, unknown> = {};
      for (const row of data ?? []) map[row.key] = row.value;
      return map;
    },
  });
}

export function useServices() {
  return useQuery({
    queryKey: ["services"],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("services").select("*").eq("active", true).order("sort_order");
      if (error) throw error;
      return applyOfferPrices(data ?? []);
    },
  });
}

export function useOffers() {
  return useQuery({
    queryKey: ["offers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("offers").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useQuote(planCode?: string) {
  return useQuery({
    queryKey: ["quote", planCode],
    enabled: !!planCode,
    queryFn: async () => {
      if (!planCode) throw new Error("Choose a plan first.");
      const { data, error } = await supabase.rpc("quote_for_plan", {
        _plan_code: planCode,
        _first_payment: true,
      });
      if (error) throw error;
      return data as Record<string, unknown>;
    },
  });
}

export function settingString(map: Record<string, unknown> | undefined, key: string, fallback: string) {
  const v = map?.[key];
  return typeof v === "string" && v ? v : fallback;
}

export function settingNumber(map: Record<string, unknown> | undefined, key: string, fallback: number) {
  const v = map?.[key];
  return typeof v === "number" ? v : fallback;
}
