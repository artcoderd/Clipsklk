import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Descargar Clipeo para PC y Mac",
  description: "La app de Clipeo para Windows y Mac (Intel y Apple M1, M2, M3, M4). Gratis, liviana y siempre al día.",
  alternates: { canonical: "/descargar" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
