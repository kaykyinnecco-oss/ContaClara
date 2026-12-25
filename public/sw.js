// No Cache API. A shared file lives in worker memory only, for at most 60 seconds.
const waiting = new Map();
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname === "/receber" && e.request.method === "POST") {
    e.respondWith(
      (async () => {
        const go = (path) => Response.redirect(new URL(path, url), 303);
        try {
          const auth = await fetch("/api/data", {
            credentials: "include",
            cache: "no-store",
          });
          const account = auth.ok ? await auth.json() : null;
          if (!account?.paid || !account.id) return go("/entrar");
          const file = (await e.request.formData()).get("fatura");
          if (!(file instanceof File) || file.size > 8388608)
            return go("/app?falha=1");
          const key = crypto.randomUUID();
          waiting.set(key, { file, id: account.id });
          setTimeout(() => waiting.delete(key), 60000);
          return go("/app?receber=" + key);
        } catch {
          return go("/app?falha=1");
        }
      })(),
    );
  } else if (e.request.mode === "navigate" && e.request.method === "GET") {
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>Conta Clara</title><body style="background:#eff5ff;color:#0b2049;font:18px system-ui;padding:3rem 1rem"><h1>Sem conexão</h1><p>Confira sua internet e recarregue a página.</p><a href="/app">Tentar de novo</a></body></html>',
            {
              headers: {
                "Content-Type": "text/html;charset=UTF-8",
                "Cache-Control": "no-store",
              },
            },
          ),
      ),
    );
  }
});
self.addEventListener("message", (e) => {
  if (e.origin !== location.origin) return;
  if (e.data?.clear) {
    waiting.clear();
    return;
  }
  if (!e.ports[0] || !e.source || new URL(e.source.url).pathname !== "/app")
    return;
  const key = e.data?.key,
    file = waiting.get(key);
  waiting.delete(key);
  e.waitUntil(
    (async () => {
      try {
        const r = await fetch("/api/data", {
          credentials: "include",
          cache: "no-store",
        });
        const account = r.ok ? await r.json() : null;
        e.ports[0].postMessage(
          file && account?.paid && file.id === account.id ? file.file : null,
        );
      } catch {
        e.ports[0].postMessage(null);
      }
    })(),
  );
});
