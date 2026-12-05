"use client";

import { useEffect, useState } from "react";

import { api } from "./api";

const TZ: Record<string, string> = {
  "Europe/Madrid": "EUR", "Atlantic/Canary": "EUR", "Africa/Ceuta": "EUR", "America/Mexico_City": "MXN", "America/Monterrey": "MXN",
  "America/Tijuana": "MXN", "America/Cancun": "MXN", "America/Merida": "MXN", "America/Chihuahua": "MXN", "America/Hermosillo": "MXN",
  "America/Mazatlan": "MXN", "America/Santo_Domingo": "DOP", "America/Bogota": "COP", "America/Lima": "PEN", "America/Santiago": "CLP",
  "America/Guatemala": "GTQ", "America/Tegucigalpa": "HNL", "America/Costa_Rica": "CRC", "America/La_Paz": "BOB",
  "America/Montevideo": "UYU", "America/Asuncion": "PYG", "America/Managua": "NIO", "Europe/London": "GBP",
};
const REGION: Record<string, string> = { ES: "EUR", MX: "MXN", DO: "DOP", CO: "COP", AR: "ARS", PE: "PEN", CL: "CLP", GT: "GTQ",
  HN: "HNL", CR: "CRC", BO: "BOB", UY: "UYU", PY: "PYG", NI: "NIO", GB: "GBP", FR: "EUR", IT: "EUR", DE: "EUR", PT: "EUR" };

/** The visitor's currency, guessed from their time zone (then their language region). */
export function localCurrency(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (TZ[tz]) return TZ[tz];
    if (tz.startsWith("America/Argentina/") || tz === "America/Buenos_Aires") return "ARS";
    const region = navigator.language.split("-")[1]?.toUpperCase();
    if (region && REGION[region]) return REGION[region];
  } catch {}
  return "USD";
}

/** "US$19/mes" -> 19 (null when the label has no dollar amount). */
export function usdAmount(label: string): number | null {
  const m = label.match(/(?:US\$|USD\s?|\$)\s?(\d+(?:[.,]\d{1,2})?)/i);
  return m ? parseFloat(m[1].replace(",", ".")) : null;
}

export function useLocalPrices() {
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [cur, setCur] = useState("USD");
  useEffect(() => {
    setCur(localCurrency());
    api<{ currency_rates?: Record<string, number> }>("/site/info").then((s) => setRates(s.currency_rates ?? null)).catch(() => {});
  }, []);
  return (label: string): string | null => {
    const usd = usdAmount(label);
    const rate = rates?.[cur];
    if (usd === null || !rate || cur === "USD") return null;
    const v = usd * rate;
    return `≈ ${new Intl.NumberFormat(navigator.language, { style: "currency", currency: cur, maximumFractionDigits: v >= 100 ? 0 : 2 }).format(v)}`;
  };
}
