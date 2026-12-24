"use client";
import { useEffect, useState } from "react";
export function Connectivity() {
  const [offline, set] = useState(false);
  useEffect(() => {
    const update = () => set(!navigator.onLine);
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  return offline ? (
    <div role="alert" className="offline">
      Sem conexão. Reconecte-se e tente de novo.
    </div>
  ) : null;
}
