"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { EN, EN_PATTERNS } from "./en";

/** Spanish is the source language. English is applied to the whole page by
 * translating its visible text in place (exact phrases + a few patterns), so
 * every screen switches at once without duplicating components. */
export type Lang = "es" | "en";
const KEY = "clipeo.lang";
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);

export function translate(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const hit = EN[t];
  if (hit !== undefined) return text.replace(t, hit);
  for (const [re, fn] of EN_PATTERNS) {
    const m = t.match(re);
    if (m) return text.replace(t, fn(m));
  }
  return null;
}

const original = new WeakMap<Node, string>();          // text node -> Spanish
const originalAttr = new WeakMap<Element, Record<string, string>>();
const done = new WeakMap<Node, string>();              // text node -> what we wrote

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.hasAttribute("data-no-translate") || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function translateText(node: Text, lang: Lang) {
  const cur = node.nodeValue ?? "";
  if (lang === "es") {
    const orig = original.get(node);
    if (orig !== undefined && done.get(node) === cur) node.nodeValue = orig;
    original.delete(node);
    done.delete(node);
    return;
  }
  if (done.get(node) === cur) return;                  // already ours
  if (skipped(node.parentElement)) return;
  const en = translate(cur);
  if (en !== null && en !== cur) {
    original.set(node, cur);
    done.set(node, en);
    node.nodeValue = en;
  }
}

function translateAttrs(el: Element, lang: Lang) {
  if (skipped(el)) return;
  const saved = originalAttr.get(el) ?? {};
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v == null) continue;
    if (lang === "es") {
      if (saved[a] !== undefined) el.setAttribute(a, saved[a]);
      continue;
    }
    if (saved[a] !== undefined && v !== saved[a] && EN[saved[a].trim()] === v) continue;   // already ours
    const en = translate(v);
    if (en !== null && en !== v) {
      saved[a] = v;
      el.setAttribute(a, en);
    }
  }
  if (Object.keys(saved).length) originalAttr.set(el, saved);
}

function walk(root: Node, lang: Lang) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root as Text, lang);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName)) return;
  translateAttrs(el, lang);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n as Text, lang);
    else translateAttrs(n as Element, lang);
  }
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (es: string) => string }>({
  lang: "es", setLang: () => {}, t: (s) => s,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("es");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "en" || saved === "es") setLangState(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    walk(document.body, lang);
    if (lang === "es") return;
    let queued: Node[] = [];
    let raf = 0;
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") queued.push(m.target);
        else if (m.type === "attributes") queued.push(m.target);
        else m.addedNodes.forEach((n) => queued.push(n));
      }
      if (!raf) raf = requestAnimationFrame(() => {
        const nodes = queued;
        queued = [];
        raf = 0;
        nodes.forEach((n) => n.isConnected && walk(n, "en"));
      });
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
                                 attributeFilter: [...ATTRS] });
    return () => {
      obs.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {}
  }, []);
  const t = useCallback((es: string) => (lang === "en" ? translate(es) ?? es : es), [lang]);
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div className={`flex rounded-xl bg-white/8 p-0.5 text-xs font-bold ${className}`} data-no-translate role="group" aria-label="Idioma / Language">
      {(["es", "en"] as const).map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
                className={`rounded-lg px-2 py-1.5 uppercase transition ${lang === l ? "bg-white text-black" : "text-white/60 hover:text-white"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}
