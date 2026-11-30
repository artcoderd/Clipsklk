"use client";

import { useEffect, useState } from "react";

import { Icon3D, type IconKind } from "./brand/Icon3D";

const KEY = "clipeo.welcome.v1";
const STEPS: { icon: IconKind; title: string; text: string }[] = [
  { icon: "video", title: "1 · Pega un link", text: "De YouTube, Twitch, Kick, TikTok o Facebook. Si es un canal en vivo, Clipeo lo nota solo y graba el directo." },
  { icon: "style", title: "2 · Elige una plantilla", text: "Gamer, Podcast, Noticias, Épico… pone la letra, el marco, la música y el sonido de una vez. Ves cómo queda antes de empezar." },
  { icon: "publish", title: "3 · Descarga o publica", text: "Cuando estén listos te avisamos. Descárgalos o publícalos (o prográmalos para toda la semana) en tus redes." },
];

/** First visit: three steps to the first clips. Shown once per device. */
export function Welcome() {
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setStep(0);
    } catch {}
  }, []);
  if (step === null) return null;
  const close = () => {
    try { localStorage.setItem(KEY, "1"); } catch {}
    setStep(null);
  };
  const s = STEPS[step];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Bienvenida">
      <div className="glass w-full max-w-sm rounded-3xl p-6 text-center">
        <p className="mb-4 text-sm font-semibold text-fuchsia-300">¡Bienvenido a Clipeo! 👋</p>
        <div className="mb-4 flex justify-center"><Icon3D kind={s.icon} size={72} /></div>
        <h2 className="mb-2 text-xl font-black">{s.title}</h2>
        <p className="mb-6 text-sm text-white/70">{s.text}</p>
        <div className="mb-5 flex justify-center gap-1.5" aria-hidden="true">
          {STEPS.map((_, i) => <span key={i} className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-fuchsia-400" : "w-2 bg-white/25"}`} />)}
        </div>
        <div className="flex gap-2">
          <button onClick={close} className="min-h-12 flex-1 rounded-2xl text-sm text-white/60 hover:text-white">Saltar</button>
          <button onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : close())}
                  className="accent-gradient min-h-12 flex-[2] rounded-2xl font-bold">
            {step < STEPS.length - 1 ? "Siguiente" : "¡Empezar!"}
          </button>
        </div>
      </div>
    </div>
  );
}
