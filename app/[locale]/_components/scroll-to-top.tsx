"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { Button } from "@/components/button";

export function ScrollToTop({ label }: { label: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const scroller = document.scrollingElement ?? document.documentElement;
      const range = scroller.scrollHeight - scroller.clientHeight;
      const offset = Math.max(0, scroller.scrollTop);
      const threshold = Math.min(480, scroller.clientHeight * 0.7, range * 0.75);
      const progress = range > 0 ? Math.min(offset / range, 1) : 0;

      button.dataset.visible = String(range >= 160 && offset >= threshold);
      button.style.setProperty("--scroll-progress", String(progress));
    };

    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    const observer = typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(scheduleUpdate);
    observer?.observe(document.body);
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("pageshow", scheduleUpdate);
    scheduleUpdate();

    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("pageshow", scheduleUpdate);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const scrollUp = (event: MouseEvent<HTMLButtonElement>) => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (event.detail === 0) {
      document.getElementById("skip-to-content")?.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  };

  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="secondary"
      size="icon"
      className="site-scroll-top"
      aria-label={label}
      onClick={scrollUp}
    >
      <svg className="site-scroll-top-icon" aria-hidden="true" viewBox="0 0 48 48" fill="none">
        <circle className="site-scroll-top-track" cx="24" cy="24" r="20" />
        <circle className="site-scroll-top-progress" cx="24" cy="24" r="20" pathLength="1" />
        <circle className="site-scroll-top-marker" cx="24" cy="4" r="2" />
        <path className="site-scroll-top-rays" d="M24 13v2m0 18v2M13 24h2m18 0h2m-19-8 1.4 1.4m13.2 13.2L32 32m-16 0 1.4-1.4m13.2-13.2L32 16" />
        <path className="site-scroll-top-arrow" d="M24 29V19m-4 4 4-4 4 4" />
      </svg>
      <span className="site-scroll-top-label" aria-hidden="true">{label}</span>
    </Button>
  );
}
