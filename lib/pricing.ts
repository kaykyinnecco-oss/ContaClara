type CatalogRow = { monthly_cents?: unknown; annual_cents?: unknown };

function positiveCents(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0;
}

// Only cycleCents represents a charge. The equivalent is for display only.
export function solarPrices(row?: CatalogRow | null) {
  const monthly = row?.monthly_cents;
  const annual = row?.annual_cents;
  if (!positiveCents(monthly) || !positiveCents(annual)) return null;
  const fullYear = monthly * 12;
  if (
    !Number.isSafeInteger(fullYear) ||
    annual >= fullYear ||
    annual % 12 !== 0
  )
    return null;

  return {
    monthly: { id: "solar-monthly", cycleCents: monthly },
    annual: {
      id: "solar-annual",
      cycleCents: annual,
      equivalentMonthlyCents: annual / 12,
      savingsCents: fullYear - annual,
    },
  } as const;
}
