"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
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
            for (const target of [".gallery", ".chart", ".offer .plan"]) {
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
const slides = [
  ["escolha", "Escolha a fatura", "Seleção de PDF digital da Enel Rio"],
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
    touch = useRef(0);
  function move(by: number) {
    set((i) => (i + by + slides.length) % slides.length);
  }
  return (
    <div className="gallery">
      <div
        className="slides"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
        }}
      >
        {slides.map(([src, label, alt], i) => (
          <button
            key={src}
            className={index === i ? "slide active" : "slide"}
            aria-label={"Ampliar · " + label}
            onClick={() => {
              set(i);
              ref.current?.showModal();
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
      <div className="controls">
        <button aria-label="Tela anterior" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <span aria-live="polite">{index + 1} de 3</span>
        <button aria-label="Próxima tela" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <small>Exemplo fictício</small>
      <dialog
        ref={ref}
        aria-label={slides[index][1]}
        onClick={() => ref.current?.close()}
      >
        <button aria-label="Fechar imagem">
          <X />
        </button>
        <Image
          src={"/" + slides[index][0] + ".webp"}
          alt={slides[index][2]}
          width={390}
          height={770}
          unoptimized
        />
      </dialog>
    </div>
  );
}
