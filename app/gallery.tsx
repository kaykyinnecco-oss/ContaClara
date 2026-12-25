"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
export function Motion() {
  useEffect(() => {
    let dead = false,
      cleanup = () => {};
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      void Promise.all([import("gsap"), import("gsap/ScrollTrigger")])
        .then(([{ gsap }, { ScrollTrigger }]) => {
          if (dead) return;
          gsap.registerPlugin(ScrollTrigger);
          const media = gsap.matchMedia();
          media.add("(prefers-reduced-motion: no-preference)", () => {
            for (const target of document.querySelectorAll(
              ".home .gallery, .home .steps, .home .chart, .home .savings, .home .offer .plan, .home .faq",
            )) {
              if (target.getBoundingClientRect().top < innerHeight) continue;
              const reveal = gsap.timeline({
                scrollTrigger: {
                  trigger: target,
                  start: "top 96%",
                  once: true,
                },
              });
              reveal.from(target, {
                opacity: 0.15,
                y: 18,
                duration: 0.55,
                ease: "power2.out",
                clearProps: "opacity,transform",
              });
              const bars = target.querySelectorAll(".bars div div");
              if (bars.length)
                reveal.from(
                  bars,
                  {
                    scaleY: 0,
                    transformOrigin: "bottom",
                    duration: 0.65,
                    ease: "power2.out",
                    stagger: 0.08,
                  },
                  "<",
                );
            }
          });
          cleanup = () => media.revert();
        })
        .catch(() => {}); // The page remains usable without the optional animation bundle.
    }
    return () => {
      dead = true;
      cleanup();
    };
  }, []);
  return null;
}
const slides = [
  [
    "escolha",
    "Escolha a fatura",
    "Escolha entre a fatura digital em PDF e o preenchimento manual",
  ],
  [
    "resumo",
    "Entenda o que pagou",
    "Explicação do aumento de R$ 68 em dezembro",
  ],
  [
    "economia",
    "Confira sua economia",
    "Consumo estimado de 500 kWh e economia de R$ 407,00",
  ],
];
export function Gallery() {
  const [index, set] = useState(0),
    ref = useRef<HTMLDialogElement>(null),
    touch = useRef<{ x: number; y: number } | null>(null);
  function move(by: number) {
    if (ref.current?.open) ref.current.scrollTop = 0;
    set((i) => (i + by + slides.length) % slides.length);
  }
  const swipe = {
    onTouchStart(e: React.TouchEvent) {
      const point = e.touches[0];
      touch.current =
        e.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
    },
    onTouchEnd(e: React.TouchEvent) {
      if (!touch.current) return;
      const end = e.changedTouches[0],
        dx = end.clientX - touch.current.x,
        dy = end.clientY - touch.current.y;
      touch.current = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4)
        move(dx < 0 ? 1 : -1);
    },
  };
  function controls() {
    return (
      <div className="controls">
        <button aria-label="Tela anterior" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <span aria-live="polite" aria-atomic="true">
          {index + 1} de {slides.length}
        </span>
        <button aria-label="Próxima tela" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
    );
  }
  return (
    <div
      className="gallery"
      role="region"
      aria-roledescription="carrossel"
      aria-label="Telas do Conta Clara"
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        if (!ref.current?.open && !matchMedia("(max-width: 800px)").matches)
          return;
        e.preventDefault();
        const step = e.key === "ArrowRight" ? 1 : -1;
        if ((e.target as HTMLElement).closest(".slide"))
          (
            e.currentTarget.querySelector(
              ".controls button",
            ) as HTMLButtonElement
          )?.focus({ preventScroll: true });
        move(step);
      }}
    >
      <div className="slides" {...swipe}>
        {slides.map(([src, label, alt], i) => (
          <button
            key={src}
            className={index === i ? "slide active" : "slide"}
            aria-label={"Ampliar · " + label}
            onClick={() => {
              set(i);
              ref.current?.showModal();
              if (ref.current) ref.current.scrollTop = 0;
            }}
          >
            <span>
              <b>0{i + 1}</b>
              {label}
              <Maximize2 />
            </span>
            <Image
              src={"/" + src + ".webp"}
              width={390}
              height={770}
              unoptimized
              alt={alt}
            />
          </button>
        ))}
      </div>
      {controls()}
      <small className="galleryHint">
        <span>Toque em uma tela para ampliar</span>
        <span>Clique em uma tela para ampliar</span>
      </small>
      <dialog
        ref={ref}
        aria-label={slides[index][1]}
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        onClose={() => {
          if (matchMedia("(max-width: 800px)").matches)
            ref.current
              ?.closest(".gallery")
              ?.querySelector<HTMLButtonElement>(".slide.active")
              ?.focus({ preventScroll: true });
        }}
      >
        <div className="imageTools">
          {controls()}
          <button
            aria-label="Fechar imagem"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        <div {...swipe} className="enlarged">
          <Image
            src={"/" + slides[index][0] + ".webp"}
            alt={slides[index][2]}
            width={390}
            height={770}
            unoptimized
            loading="lazy"
          />
        </div>
      </dialog>
    </div>
  );
}
