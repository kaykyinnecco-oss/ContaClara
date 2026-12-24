import { account } from "@/lib/backend";
import { schema, ruleSchema, explain, type Bill, type Rule } from "@/lib/bill";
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
    bill: schema,
    save: z.boolean(),
    compatible: z.literal(true),
  }),
  z.strictObject({ action: z.literal("history") }),
  z.strictObject({ action: z.literal("example") }),
  z.strictObject({ action: z.literal("catalog") }),
]);
const localMemory = new WeakMap<Bill, Memory>();
const localBills = new Map(family.map((b) => [b.unit + b.month, b]));
export async function GET() {
  const a = await account();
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
    req.headers.get("host") !==
      new URL(req.headers.get("origin") || "https://invalid").host ||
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
  if (body.action === "example") {
    if (!a.owner && !local) return json({}, { status: 403 });
    return json({ current: explain(family[2], family[1], rule) });
  }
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
    if (history.error || tariffs.error) return failed();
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
    for (const row of tariffs.data) {
      const x = ruleSchema.safeParse(row);
      if (x.success) rules.push(x.data);
    }
  }
  let current: Bill | undefined;
  if (body.action === "analyze") {
    current = body.bill;
    if (!local && current.unit === family[0].unit)
      return json({}, { status: 400 });
    if (local && current.unit === family[0].unit) {
      const mock = family.find((m) => m.month === body.bill.month);
      if (
        !mock ||
        !Object.entries(mock).every(
          ([k, v]) =>
            ["unit", "generation"].includes(k) ||
            JSON.stringify(v) === JSON.stringify(Reflect.get(body.bill, k)),
        )
      )
        return json({}, { status: 400 });
      current = { ...mock, generation: body.bill.generation };
    }
    if (current.cnpj && current.unit !== family[0].unit) {
      let rates: Rates | undefined;
      if (local) {
        const source = await import("@/tests/data/aneel.json");
        const cat = source.catalog[current.cnpj as keyof typeof source.catalog];
        if (!cat) return json({}, { status: 400 });
        current.distributor = cat.agency.name;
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
        if (
          !catalog.data ||
          !flags.data ||
          catalog.data.version !== flags.data.version
        )
          return failed();
        current.distributor = catalog.data.agency.name;
        rates = { ...catalog.data, flags: flags.data.flags };
      }
      memories.set(current, national(current, rates));
    } else if (!local && !current.cnpj) {
      // Older saved accounts can still be reopened, without guessing a national tariff.
      if (
        !bills.some(
          (b) => b.unit === current!.unit && b.month === current!.month,
        )
      )
        return json({}, { status: 400 });
    }
    if (body.save) {
      const b = current,
        row = bills.find((o) => o.unit === b.unit && o.month === b.month);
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
        if ((await op.select("month").single()).error) return failed();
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
    current: current ? summarize(current) : undefined,
  });
}
