"use client";

import { useCallback, useEffect, useState } from "react";

import { api, type LibraryItem, type Style } from "./api";

/** The user's subtitle styles (presets + saved) and library (logos, music). */
/** `builtin`: also list Clipeo's own frames, songs and sounds (render options only). */
export function useLibrary(enabled = true, builtin = false) {
  const [styles, setStyles] = useState<Style[]>([]);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const reload = useCallback(() => {
    api<Style[]>("/styles").then(setStyles).catch(() => {});
    Promise.all([api<LibraryItem[]>("/library").catch(() => []),
                 builtin ? api<LibraryItem[]>("/library/builtin").catch(() => []) : Promise.resolve([])])
      .then(([own, ours]) => setItems([...ours, ...own]));
  }, [builtin]);
  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);
  return {
    styles,
    logos: items.filter((i) => i.kind === "logo"),
    music: items.filter((i) => i.kind === "music"),
    images: items.filter((i) => i.kind === "image"),
    sounds: items.filter((i) => i.kind === "sound"),
    frames: items.filter((i) => i.kind === "frame"),
    reload,
  };
}
