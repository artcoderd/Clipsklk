"use client";

import { useEffect, useState } from "react";

import { WhatsAppIcon } from "@/lib/whatsapp";

/** The round WhatsApp button, shown once the visitor scrolls past the first
 *  screen (the first screen already has its own WhatsApp button). */
export function FloatingWhatsApp({ href, external }: { href: string; external: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 0.9);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <a href={href} {...(external ? { target: "_blank", rel: "noopener" } : {})} aria-label="Escríbenos por WhatsApp"
       tabIndex={show ? 0 : -1} aria-hidden={!show}
       className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30 transition duration-300 hover:bg-emerald-400 ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>
      <WhatsAppIcon className="h-7 w-7" />
    </a>
  );
}
