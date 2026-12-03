export interface CreditPack {
  id: "starter" | "creator" | "pro";
  name: string;
  amountInr: number;
  amountPaise: number;
  creditsSeconds: number;
  minutesLabel: string;
}

export const CREDIT_PACKS: Record<string, CreditPack> = {
  starter: {
    id: "starter",
    name: "Starter Pack",
    amountInr: 249,
    amountPaise: 24900,
    creditsSeconds: 1500,
    minutesLabel: "25 minutes",
  },
  creator: {
    id: "creator",
    name: "Creator Pack",
    amountInr: 699,
    amountPaise: 69900,
    creditsSeconds: 5400,
    minutesLabel: "90 minutes",
  },
  pro: {
    id: "pro",
    name: "Studio Pro Pack",
    amountInr: 1499,
    amountPaise: 149900,
    creditsSeconds: 15000,
    minutesLabel: "250 minutes",
  },
};
