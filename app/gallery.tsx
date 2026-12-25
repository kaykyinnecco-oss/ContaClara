"use client";

import { useEffect } from "react";
export function Motion() {
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let dead = false,
      cleanup = () => {};
    if (!media.matches)
      void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
        ([{ gsap }, { ScrollTrigger }]) => {
          if (dead || media.matches) return;
          gsap.registerPlugin(ScrollTrigger);
          const ctx = gsap.context(() => {
            for (const target of [".steps"]) {
              if (
                document.querySelector(target)!.getBoundingClientRect().top >
                innerHeight
              )
                gsap.from(target, {
                  opacity: 0,
                  y: 18,
                  duration: 0.55,
                  ease: "power2.out",
                  scrollTrigger: {
                    trigger: target,
                    start: "top 95%",
                    once: true,
                  },
                });
            }
          });
          cleanup = () => ctx.revert();
        },
      );
    return () => {
      dead = true;
      cleanup();
    };
  }, []);
  return null;
}
