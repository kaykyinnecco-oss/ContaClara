import { siteOrigin } from "@/lib/auth-origin";
import { account } from "@/lib/backend";
import { reconcile, presented, reuseProfile } from "@/lib/analysis";
import municipalities from "@/lib/municipalities.json";
import {
  schema,
  readingSchema,
  ruleSchema,
  explain,
  type Bill,
  type Rule,
} from "@/lib/bill";
import { z } from "zod";
import {
  memorySchema,
  national,
  type Memory,
  type Rates,
  type Provider,
} from "@/lib/national";
import { family, rule } from "@/tests/family";
const json = Response.json.bind(Response);
const requestSchema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("remove"),
    unit: schema.shape.unit,
    month: schema.shape.month,
  }),
  z.strictObject({
    action: z.literal("analyze"),
    bill: readingSchema,
  }),
  z.strictObject({
    action: z.literal("save"),
    bill: readingSchema,
    replace: z.boolean(),
  }),
  z.strictObject({ action: z.literal("history") }),

  z.strictObject({ action: z.literal("catalog") }),
]);
const localMemory = new WeakMap<Bill, Memory>();
const localBills = new Map<string, Bill>(
  process.env.NODE_ENV === "development"
    ? family.map((b) => [b.unit + b.month, b])
    : [],
);
export async function GET() {
  const a = await account();
  if (a && !a.paid) return json({}, { status: 403 });
  return a
    ? json({
        paid: a.paid,
        id: a.paid ? a.id : undefined,
        local: a.local,
        owner: a.owner,
      })
    : json({}, { status: 401 });
}
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== siteOrigin(req.headers.get("host")) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return json({}, { status: 403 });
  const a = await account();
  if (!a?.paid) return json({}, { status: a ? 403 : 401 });
  if (Number(req.headers.get("content-length")) > 10000)
    return json({}, { status: 413 });
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({}, { status: 400 });
  const body = parsed.data,
    { db, id, local } = a;
  if (body.action === "catalog") {
    if (local) {
      const { catalog } = await import("@/tests/data/aneel.json");
      return json(
        Object.entries(catalog).map(([cnpj, { agency }]) => ({ cnpj, agency })),
      );
    }
    const { data, error } = await db
      .from("energy_catalog")
      .select("cnpj,agency");
    if (error) return json({}, { status: 503 });
    return json(
      (data as Provider[]).map(
        ({ cnpj, agency: { name, alias, legal, uf, names } }) => ({
          cnpj,
          agency: { name, alias, legal, uf, names },
        }),
      ),
    );
  }
  const memories = local ? localMemory : new WeakMap<Bill, Memory>();
  const failed = () => json({}, { status: 503 });
  if (body.action === "remove") {
    if (local) localBills.delete(body.unit + body.month);
    else if (
      (
        await db
          .from("summaries")
          .delete()
          .eq("user_id", id)
          .eq("unit_hash", body.unit)
          .eq("month", body.month + "-01")
      ).error
    )
      return failed();
  }
  let bills: Bill[] = [],
    rules: Rule[] = [];
  if (local) {
    bills = [...localBills.values()];
    rules = [rule];
  } else {
    const [history, tariffs] = await Promise.all([
      db
        .from("summaries")
        .select("fields,unit_hash,month")
        .eq("user_id", id)
        .order("month", { ascending: false }),
      db.from("tariff_rules").select("*").eq("verified", true),
    ]);
    if (history.error) return failed();
    for (const row of history.data) {
      const { calculation, ...rest } = row.fields ?? {};
      const x = schema.safeParse(rest);
      const old = memorySchema.safeParse(calculation);
      if (x.success && old.success) memories.set(x.data, old.data);
      if (
        x.success &&
        x.data.unit === row.unit_hash &&
        x.data.month + "-01" === row.month
      )
        bills.push(x.data);
    }
    for (const row of tariffs.data ?? []) {
      const x = ruleSchema.safeParse(row);
      if (x.success) rules.push(x.data);
    }
  }
  let current: Bill | undefined;
  if (body.action === "analyze" || body.action === "save") {
    const saving = body.action === "save";
    const raw = body.bill;
    if (
      !raw.cnpj &&
      !local &&
      !bills.some(
        (b) => !b.cnpj && b.unit === raw.unit && b.month === raw.month,
      )
    )
      delete raw.distributor;
    if (raw.cnpj && !raw.distributor) raw.distributor = "Distribuidora";
    const draft =
      saving || raw.rememberProfile === false ? raw : reuseProfile(raw, bills);
    const checked = readingSchema.safeParse(draft);
    if (
      !checked.success ||
      ![
        draft.total,
        draft.consumed,
        draft.injected,
        draft.offset,
        draft.cnpj,
        draft.month,
        draft.start,
        draft.end,
        draft.unit,
        draft.balance,
        draft.used,
        draft.before,
        draft.expiring,
        ...Object.values(draft.charges ?? {}),
      ].some((v) => v != null)
    )
      return json({}, { status: 400 });
    let read;
    try {
      read = reconcile(draft);
    } catch {
      return json({}, { status: 400 });
    }
    const validated = schema.safeParse(read);
    bills.sort((a, b) => b.month.localeCompare(a.month));
    const partial = () =>
      json({ history: bills.map(summarize), current: presented(read) });
    if (
      !validated.success ||
      (!read.cnpj &&
        !local &&
        !bills.some(
          (b) => b.unit === read.unit && b.month === read.month && !b.cnpj,
        ))
    ) {
      return saving ? json({}, { status: 400 }) : partial();
    }
    current = validated.data;
    if (saving && current.generation != null && current.profile !== "local")
      return json({}, { status: 400 });
    if (!local && current.unit === family[0].unit)
      return json({}, { status: 400 });
    if (local && current.unit === family[0].unit) {
      current.distributor = "Enel Rio";
      const mock = family.find((m) => m.month === body.bill.month);
      if (
        !mock ||
        !Object.entries(mock).every(
          ([k, v]) =>
            ["unit", "generation"].includes(k) ||
            JSON.stringify(v) === JSON.stringify(Reflect.get(current!, k)),
        )
      )
        return json({}, { status: 400 });
      current = {
        ...mock,
        generation: current.generation,
        profile: current.profile,
      };
    }
    if (current.cnpj && current.unit !== family[0].unit) {
      let rates: Rates | undefined;
      let cities: string[] = [];
      if (local) {
        const source = await import("@/tests/data/aneel.json");
        const cat = source.catalog[current.cnpj as keyof typeof source.catalog];
        if (!cat) return json({}, { status: 400 });
        current.distributor = cat.agency.name;
        cities = cat.agency.cities;
        rates = {
          cnpj: current.cnpj,
          version: source.version,
          b1: cat.b1,
          flags: source.flags as unknown as Rates["flags"],
        };
      } else {
        const [catalog, flags] = await Promise.all([
          db
            .from("energy_catalog")
            .select("cnpj,agency,version,b1")
            .eq("cnpj", current.cnpj)
            .single(),
          db.from("energy_flags").select("version,flags").single(),
        ]);
        if (!catalog.data)
          return json(
            {},
            { status: catalog.error?.code === "PGRST116" ? 400 : 503 },
          );
        current.distributor = catalog.data.agency.name;
        cities = catalog.data.agency.cities ?? [];
        if (flags.data && catalog.data.version === flags.data.version)
          rates = { ...catalog.data, flags: flags.data.flags };
      }
      const inArea = cities.some(
        (code) =>
          municipalities[code as keyof typeof municipalities] === current?.city,
      );
      const memory = !rates
        ? {
            version: "indisponível",
            steps: [],
            reason:
              "Sem tarifas e bandeiras atualizadas para este ciclo, só é possível estimar o consumo em kWh.",
          }
        : national(
            { ...current, city: inArea ? current.city : undefined },
            rates,
          );
      memories.set(current, memory);
    } else if (!local && !current.cnpj) {
      // Older saved accounts can still be reopened, without guessing a national tariff.
      if (
        !bills.some(
          (b) => b.unit === current!.unit && b.month === current!.month,
        )
      )
        return json({}, { status: 400 });
    }
    if (body.action === "save") {
      const b = current,
        row = bills.find((o) => o.unit === b.unit && o.month === b.month);
      if (row && (!body.replace || (row.cnpj && b.cnpj !== row.cnpj)))
        return json({}, { status: 409 });
      if (local) localBills.set(b.unit + b.month, b);
      else {
        const fields = { ...b, calculation: memories.get(b) };
        const table = db.from("summaries");
        const op = row
          ? table
              .update({ fields })
              .eq("user_id", id)
              .eq("unit_hash", b.unit)
              .eq("month", b.month + "-01")
          : table.insert({
              unit_hash: b.unit,
              month: b.month + "-01",
              fields,
            });
        const { error } = await op.select("month").single();
        if (error)
          return error.code === "23505" ? json({}, { status: 409 }) : failed();
      }
      bills = [b, ...bills.filter((i) => i !== row)];
    }
  }
  bills.sort((a, b) => b.month.localeCompare(a.month));
  function summarize(b: Bill) {
    const valid = rules.filter(
      (r) =>
        (!local || b.unit === family[0].unit) &&
        r.municipality === b.city &&
        r.distributor === b.distributor &&
        r.category === b.category &&
        r.valid_from <= b.start &&
        r.valid_until >= b.end,
    );
    return explain(
      b,
      bills.find((o) => o.unit === b.unit && o.month < b.month),
      !b.cnpj && valid.length === 1 ? valid[0] : undefined,
      memories.get(b),
    );
  }
  return json({
    history: bills.map(summarize),
    current: current ? presented(current, summarize(current)) : undefined,
  });
}
