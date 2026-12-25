import { salesEnabled } from "./payments";
// Billing can only be re-enabled together with the corresponding database policies.
export function accessAllowed(owner: unknown, subscribed: boolean) {
  return owner === true || (salesEnabled && subscribed);
}
const attempts = new Map<string, { count: number; until: number }>();
export function limited(key: string, now = Date.now()) {
  const old = attempts.get(key);
  if (old && old.until > now) return ++old.count > 10;
  if (attempts.size >= 3000)
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  if (attempts.size >= 3000) return true;
  attempts.set(key, { count: 1, until: now + 60000 });
  return false;
}
