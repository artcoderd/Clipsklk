"use client";

import type { StyleConfig } from "@/lib/api";
import { SubtitlePreview } from "../SubtitlePreview";

const base = { size: 76, text_color: "#FFFFFF", outline_color: "#000000", outline: 0, shadow: 3, uppercase: true,
  words_per_line: 4, animation: "flow", position: "middle" } as const;
const LOOKS: [string, string, StyleConfig["font"], string, string][] = [
  ["flow", "Flow", "montserrat-extrabold", "#7EF0D5", "linear-gradient(160deg,#134e4a,#0b0b12 70%)"],
  ["fuego", "Fuego", "montserrat-extrabold", "#FFB020", "linear-gradient(160deg,#7c2d12,#0b0b12 70%)"],
  ["neonflow", "Neón flow", "montserrat-bold", "#FF4FD8", "linear-gradient(160deg,#581c87,#0b0b12 70%)"],
  ["caja", "Caja", "montserrat-extrabold", "#FACC15", "linear-gradient(160deg,#713f12,#0b0b12 70%)"],
  ["elegante", "Elegante", "montserrat-bold", "#FFFFFF", "linear-gradient(160deg,#3f3f46,#0b0b12 70%)"],
  ["dorado", "Dorado", "archivo-black", "#F5C542", "linear-gradient(160deg,#422006,#0b0b12 70%)"],
];

/** Landing: the «Flow» caption family, live. */
export function FlowShowcase() {
  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
      {LOOKS.map(([variant, name, font, hl, bg]) => (
        <figure key={variant} className="space-y-1.5">
          <SubtitlePreview small background={bg} text="no lo vas a creer lo que pasó"
                           style={{ ...base, font, highlight_color: hl, variant } as StyleConfig} />
          <figcaption className="text-center text-xs text-white/60" data-no-translate>{name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
