// Keep the PKCE verifier and the callback on the same origin, even on deploy aliases.
export function siteOrigin(
  host: string | null,
  env: Record<string, string | undefined> = process.env,
) {
  const configured = env.CC_SITE_URL?.trim();
  if (configured) {
    const u = new URL(configured);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.pathname !== "/" ||
      u.search ||
      u.hash ||
      /^(?:localhost|.*\.localhost|127\.[\d.]+|\[::1\])$/i.test(u.hostname)
    )
      throw Error("CC_SITE_URL deve ser uma origem HTTPS pública.");
    return u.origin;
  }
  if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host))
    throw Error("Host inválido");
  const loopback = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host);
  if (env.VERCEL && (loopback || env.VERCEL_ENV === "preview"))
    throw Error("Configure CC_SITE_URL.");
  return (loopback ? "http://" : "https://") + host;
}
