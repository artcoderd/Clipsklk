"use client";

import { useEffect, useState } from "react";

import { LogoMark } from "./LogoMark";

/** Animated 3D logo when someone enters the site (once per visit). */
export function Intro() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("clipeo.intro") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      sessionStorage.setItem("clipeo.intro", "1");
    } catch {
      return;
    }
    setShow(true);
    const t = setTimeout(() => setShow(false), 2700);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="intro" onClick={() => setShow(false)} role="presentation">
      <div className="relative flex flex-col items-center gap-6">
        <LogoMark size={132} intro />
        <div className="intro-word text-5xl sm:text-6xl" aria-label="Clipeo">
          {"Clipeo".split("").map((c, i) => (
            <span key={i} style={{ animationDelay: `${0.55 + i * 0.07}s` }}>{c}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
