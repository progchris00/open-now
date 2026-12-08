"use client";

/**
 * UI5-4: the sign-in page's left side, a slideshow about Openow. Local
 * images only. Moves every 6 s; stops while hovered or focused, and never
 * moves by itself when the person prefers less motion. Dots and arrows
 * work by keyboard; slides off screen are hidden from screen readers.
 */
import Image from "next/image";
import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";

export const SLIDES = [
  { src: "/admin/slides/shops.svg", title: "Shops from your own town", text: "Sari-sari stores, carinderias and bakeries, open when they say they are." },
  { src: "/admin/slides/riders.svg", title: "Riders who know the barangays", text: "Local riders take each order from the counter to the door." },
  { src: "/admin/slides/cash.svg", title: "Cash on delivery", text: "Customers pay the rider at the door. Every peso is counted back." },
  { src: "/admin/slides/fair.svg", title: "You keep it fair", text: "Approvals, complaints and settings: the desk decides, and every change is recorded." },
] as const;

export const SLIDE_MS = 6000;

const prefersLessMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Slideshow() {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [still] = useState(prefersLessMotion);

  useEffect(() => {
    if (held || still) return;
    const timer = window.setInterval(() => setIndex((now) => (now + 1) % SLIDES.length), SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [held, still]);

  const go = (next: number) => setIndex((next + SLIDES.length) % SLIDES.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="About Openow"
      className="relative grid h-full grid-rows-[minmax(0,1fr)_auto] gap-6"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div className="relative min-h-0 overflow-hidden rounded-2xl">
        {SLIDES.map((slide, i) => (
          <figure
            key={slide.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SLIDES.length}: ${slide.title}`}
            aria-hidden={i !== index}
            className={cn(
              "absolute inset-0 grid grid-rows-[minmax(0,1fr)_auto] gap-5 transition-opacity duration-500",
              i === index ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <div className="relative min-h-0 overflow-hidden rounded-2xl">
              <Image src={slide.src} alt="" fill priority={i === 0} sizes="50vw" className="object-cover" />
            </div>
            <figcaption className="grid gap-1.5">
              <span className="ad-display text-[26px] leading-tight font-bold">{slide.title}</span>
              <span className="max-w-[46ch] text-[17px] text-ad-muted">{slide.text}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Previous slide" className="grid size-10 place-content-center rounded-full border border-ad-line bg-ad-surface" onClick={() => go(index - 1)}>
          <span aria-hidden="true">‹</span>
        </button>
        <div className="flex gap-2">
          {SLIDES.map((slide, i) => (
            <button
              key={slide.src}
              type="button"
              aria-label={`Show slide ${i + 1}: ${slide.title}`}
              aria-current={i === index ? "true" : undefined}
              className={cn("h-2.5 rounded-full transition-all", i === index ? "w-8 bg-ad-green" : "w-2.5 bg-ad-line")}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <button type="button" aria-label="Next slide" className="grid size-10 place-content-center rounded-full border border-ad-line bg-ad-surface" onClick={() => go(index + 1)}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </section>
  );
}
