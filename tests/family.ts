import { type Bill, type Rule } from "../lib/bill";
export const rule: Rule = {
  version: "exemplo",
  verified: true,
  municipality: "EXEMPLO",
  distributor: "Enel Rio",
  category: "B1",
  valid_from: "2026-01-01",
  valid_until: "2026-12-31",
  terms: {
    model: "linear-tax-inclusive-v1",
    full: 110,
    compensated: 25,
    floorKwh: 0,
    lightingCents: 2000,
  },
};
export const family: Bill[] = [10, 11, 12].map((m, i) => ({
  distributor: "Enel Rio",
  category: "B1",
  city: "EXEMPLO",
  month: "2026-" + m,
  unit: "fc0dc9edd608bc93adfc40448c260c72b93699a520e7f2f960f2da51ec48f27e",
  start: "2026-" + String(m - 1).padStart(2, "0") + "-15",
  end: "2026-" + m + "-15",
  consumed: 300,
  generation: i ? 420 : 580,
  injected: i ? 220 : 380,
  offset: i === 2 ? 220 : 300,
  before: i === 1 ? 80 : 0,
  used: i === 1 ? 80 : 0,
  balance: i ? 0 : 80,
  total: i === 2 ? 16300 : 9500,
  charges: {
    energy: i === 2 ? 8800 : 0,
    grid: i === 2 ? 5500 : 7500,
    light: 2000,
  },
}));
